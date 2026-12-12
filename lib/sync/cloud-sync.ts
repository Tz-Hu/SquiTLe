import {sharedState} from "./local-edit-tracker.ts";
import type {ScheduleDocument} from "../persistence/persistence";
import type {KeyValueStorage} from "../persistence/storage";

export const SYNC_CHECKPOINT_KEY_PREFIX="squitle-sync-checkpoint:";
export type CloudRevision=number|string;

export type CloudScheduleSnapshot={
  documentId:string;
  serverRevision:CloudRevision;
  updatedAt:string;
  document:ScheduleDocument;
};

export type CloudRevisionSnapshot={
  documentId:string;
  serverRevision:CloudRevision;
  updatedAt:string;
};

export type SyncCheckpoint={
  documentId:string;
  serverRevision:CloudRevision;
  documentFingerprint:string;
  syncedAt:string;
};

export type SyncResult=
  |{status:"uploaded"|"current";document:ScheduleDocument;checkpoint:SyncCheckpoint}
  |{status:"downloaded";document:ScheduleDocument;checkpoint:SyncCheckpoint}
  |{status:"remote-deleted";local:ScheduleDocument;checkpoint:SyncCheckpoint}
  |{status:"initial-choice"|"conflict";local:ScheduleDocument;remote:CloudScheduleSnapshot;checkpoint:SyncCheckpoint|null};

export interface CloudScheduleStore{
  load(documentId:string):Promise<CloudScheduleSnapshot|null>;
  loadRevision?(documentId:string):Promise<CloudRevisionSnapshot|null>;
  save(document:ScheduleDocument,expectedServerRevision:CloudRevision|null):Promise<CloudScheduleSnapshot>;
}

export async function remoteRevisionChanged(
  documentId:string,
  checkpoint:SyncCheckpoint|null,
  cloud:CloudScheduleStore,
){
  if(!checkpoint||checkpoint.documentId!==documentId||!cloud.loadRevision)return true;
  const remote=await cloud.loadRevision(documentId);
  return !remote||remote.serverRevision!==checkpoint.serverRevision;
}

export function documentFingerprint(document:ScheduleDocument){
  // Revisions/timestamps describe writes, not user edits. Sort object keys so
  // hydration/serialization order and device-only layout cannot create changes.
  return JSON.stringify({documentId:document.documentId,title:document.title??"",deletedTaskIds:document.deletedTaskIds,data:sharedState(document.data)},(_key,value)=>
    value&&typeof value==="object"&&!Array.isArray(value)
      ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])):value);
}

function checkpointFingerprint(value:string){
  try{
    const parsed=JSON.parse(value);
    if(parsed&&typeof parsed.documentId==="string"&&parsed.data)return documentFingerprint(parsed);
  }catch{}
  return value;
}

export function checkpointFrom(snapshot:CloudScheduleSnapshot,now:()=>Date=()=>new Date()):SyncCheckpoint{
  return {
    documentId:snapshot.documentId,
    serverRevision:snapshot.serverRevision,
    documentFingerprint:documentFingerprint(snapshot.document),
    syncedAt:now().toISOString(),
  };
}

export function sameSyncCheckpoint(a: SyncCheckpoint | null, b: SyncCheckpoint | null) {
  return a === b || (a !== null && b !== null && a.documentId === b.documentId &&
    a.serverRevision === b.serverRevision && a.documentFingerprint === b.documentFingerprint);
}

export async function syncScheduleDocument(
  local:ScheduleDocument,
  checkpoint:SyncCheckpoint|null,
  cloud:CloudScheduleStore,
  now:()=>Date=()=>new Date(),
  expectedLocalCheckpoint?: SyncCheckpoint | null,
):Promise<SyncResult>{
  // The caller supplies its rendered baseline separately from the freshly
  // loaded storage checkpoint. No remote read/write is safe after tab drift.
  if (expectedLocalCheckpoint !== undefined && !sameSyncCheckpoint(checkpoint, expectedLocalCheckpoint)) {
    throw new Error("local_checkpoint_changed");
  }
  const remote=await cloud.load(local.documentId);
  if(!remote){
    if(checkpoint&&checkpoint.documentId===local.documentId){
      return {status:"remote-deleted",local,checkpoint};
    }
    const uploaded=await cloud.save(local,null);
    return {status:"uploaded",document:uploaded.document,checkpoint:checkpointFrom(uploaded,now)};
  }

  const localFingerprint=documentFingerprint(local);
  const remoteFingerprint=documentFingerprint(remote.document);
  if(!checkpoint||checkpoint.documentId!==local.documentId){
    if(localFingerprint===remoteFingerprint){
      return {status:"current",document:local,checkpoint:checkpointFrom(remote,now)};
    }
    return {status:"initial-choice",local,remote,checkpoint:null};
  }

  const baseline = checkpointFingerprint(checkpoint.documentFingerprint);
  const localChanged = localFingerprint !== baseline;
  const remoteChanged = remote.serverRevision !== checkpoint.serverRevision || remoteFingerprint !== baseline;
  if(!localChanged&&!remoteChanged){
    return {status:"current",document:local,checkpoint:{...checkpoint,syncedAt:now().toISOString()}};
  }
  if(!localChanged&&remoteChanged){
    return {status:"downloaded",document:remote.document,checkpoint:checkpointFrom(remote,now)};
  }
  if(localChanged&&!remoteChanged){
    const uploaded=await cloud.save(local,checkpoint.serverRevision);
    return {status:"uploaded",document:uploaded.document,checkpoint:checkpointFrom(uploaded,now)};
  }
  if(localFingerprint===remoteFingerprint){
    return {status:"current",document:local,checkpoint:checkpointFrom(remote,now)};
  }
  return {status:"conflict",local,remote,checkpoint};
}

export class BrowserSyncCheckpointStore{
  private readonly storage:KeyValueStorage;
  private readonly scope:string;

  constructor(storage:KeyValueStorage,scope="sites"){this.storage=storage;this.scope=scope;}

  private key(documentId:string){
    return this.scope==="sites"
      ?`${SYNC_CHECKPOINT_KEY_PREFIX}${documentId}`
      :`${SYNC_CHECKPOINT_KEY_PREFIX}${this.scope}:${documentId}`;
  }

  load(documentId:string):SyncCheckpoint|null{
    const raw=this.storage.getItem(this.key(documentId));
    if(!raw)return null;
    try{
      const value=JSON.parse(raw) as Partial<SyncCheckpoint>;
      return typeof value.documentId==="string"
        &&((Number.isInteger(value.serverRevision)&&Number(value.serverRevision)>=0)||(typeof value.serverRevision==="string"&&value.serverRevision.length>0))
        &&typeof value.documentFingerprint==="string"
        &&typeof value.syncedAt==="string"
        ?value as SyncCheckpoint:null;
    }catch{return null;}
  }

  save(checkpoint:SyncCheckpoint){
    this.storage.setItem(this.key(checkpoint.documentId),JSON.stringify(checkpoint));
  }

  clear(documentId:string){
    const removable=this.storage as KeyValueStorage&{removeItem?:(key:string)=>void};
    removable.removeItem?.(this.key(documentId));
  }
}
