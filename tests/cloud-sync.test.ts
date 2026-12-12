import {test} from "node:test";
import assert from "node:assert/strict";
import {BrowserSyncCheckpointStore,checkpointFrom,documentFingerprint,remoteRevisionChanged,syncScheduleDocument,type CloudRevision,type CloudScheduleSnapshot,type CloudScheduleStore} from "../lib/sync/cloud-sync.ts";
import {DOCUMENT_KIND,type ScheduleDocument} from "../lib/persistence/persistence.ts";

const document=(revision:number,title:string,device="device-a"):ScheduleDocument=>({
  kind:DOCUMENT_KIND,
  schemaVersion:6,
  documentId:"document-1",
  revision,
  updatedAt:`2026-09-20T00:00:0${revision}.000Z`,
  updatedBy:device,
  data:{dataVersion:6,projects:[{id:"p1",title}],tasks:[],edges:[],tracks:[]},
});

class MemoryCloud implements CloudScheduleStore{
  snapshot:CloudScheduleSnapshot|null=null;
  saves=0;
  async load(){return this.snapshot;}
  async loadRevision(){return this.snapshot&&{documentId:this.snapshot.documentId,serverRevision:this.snapshot.serverRevision,updatedAt:this.snapshot.updatedAt};}
  async save(value:ScheduleDocument,expected:CloudRevision|null){
    const actual=this.snapshot?.serverRevision??null;
    if(actual!==expected)throw new Error("revision_conflict");
    this.saves+=1;
    this.snapshot={documentId:value.documentId,serverRevision:(typeof actual==="number"?actual:0)+1,updatedAt:value.updatedAt,document:value};
    return this.snapshot;
  }
}

class MemoryStorage{
  values=new Map<string,string>();
  getItem(key:string){return this.values.get(key)??null;}
  setItem(key:string,value:string){this.values.set(key,value);}
  removeItem(key:string){this.values.delete(key);}
}

test("first sync uploads the local document to an empty cloud",async()=>{
  const cloud=new MemoryCloud(),local=document(1,"Local");
  const result=await syncScheduleDocument(local,null,cloud,()=>new Date("2026-09-20T01:00:00.000Z"));
  assert.equal(result.status,"uploaded");
  assert.equal(result.checkpoint.serverRevision,1);
  assert.equal(result.checkpoint.documentFingerprint,documentFingerprint(local));
  assert.deepEqual(cloud.snapshot?.document,local);
});

test("a first connection never overwrites different cloud data",async()=>{
  const cloud=new MemoryCloud(),remote=document(2,"Cloud","device-b");
  cloud.snapshot={documentId:remote.documentId,serverRevision:4,updatedAt:remote.updatedAt,document:remote};
  const result=await syncScheduleDocument(document(3,"Local"),null,cloud);
  assert.equal(result.status,"initial-choice");
  assert.deepEqual(cloud.snapshot.document,remote);
});

test("remote-only changes download after a known checkpoint",async()=>{
  const cloud=new MemoryCloud(),base=document(1,"Base"),remote=document(2,"Cloud","device-b");
  cloud.snapshot={documentId:base.documentId,serverRevision:2,updatedAt:remote.updatedAt,document:remote};
  const result=await syncScheduleDocument(base,{documentId:base.documentId,serverRevision:1,documentFingerprint:documentFingerprint(base),syncedAt:"2026-09-20T00:00:00.000Z"},cloud);
  assert.equal(result.status,"downloaded");
  assert.deepEqual(result.document,remote);
});

test("local-only changes use compare-and-swap upload",async()=>{
  const cloud=new MemoryCloud(),base=document(1,"Base"),local=document(2,"Local");
  cloud.snapshot={documentId:base.documentId,serverRevision:3,updatedAt:base.updatedAt,document:base};
  const result=await syncScheduleDocument(local,{documentId:base.documentId,serverRevision:3,documentFingerprint:documentFingerprint(base),syncedAt:"2026-09-20T00:00:00.000Z"},cloud);
  assert.equal(result.status,"uploaded");
  assert.equal(cloud.snapshot.serverRevision,4);
  assert.deepEqual(cloud.snapshot.document,local);
});

test("concurrent local and remote changes become an explicit conflict",async()=>{
  const cloud=new MemoryCloud(),base=document(1,"Base"),local=document(2,"Local"),remote=document(2,"Cloud","device-b");
  cloud.snapshot={documentId:base.documentId,serverRevision:2,updatedAt:remote.updatedAt,document:remote};
  const result=await syncScheduleDocument(local,{documentId:base.documentId,serverRevision:1,documentFingerprint:documentFingerprint(base),syncedAt:"2026-09-20T00:00:00.000Z"},cloud);
  assert.equal(result.status,"conflict");
  assert.deepEqual(cloud.snapshot.document,remote);
});

test("lightweight revision checks only request a full sync after the cloud changes",async()=>{
  const cloud=new MemoryCloud(),base=document(1,"Base");
  cloud.snapshot={documentId:base.documentId,serverRevision:3,updatedAt:base.updatedAt,document:base};
  const checkpoint={documentId:base.documentId,serverRevision:3,documentFingerprint:documentFingerprint(base),syncedAt:"2026-09-20T00:00:00.000Z"};
  assert.equal(await remoteRevisionChanged(base.documentId,checkpoint,cloud),false);
  cloud.snapshot={...cloud.snapshot,serverRevision:4};
  assert.equal(await remoteRevisionChanged(base.documentId,checkpoint,cloud),true);
});

test("checkpoint storage is isolated by document and ignores malformed values",()=>{
  const memory=new MemoryStorage(),store=new BrowserSyncCheckpointStore(memory);
  const checkpoint={documentId:"document-1",serverRevision:2,documentFingerprint:"hash",syncedAt:"2026-09-20T00:00:00.000Z"};
  store.save(checkpoint);
  assert.deepEqual(store.load("document-1"),checkpoint);
  assert.equal(store.load("document-2"),null);
  memory.setItem("squitle-sync-checkpoint:broken","not-json");
  assert.equal(store.load("broken"),null);
});

test("checkpoint storage isolates cloud providers and accepts opaque revisions",()=>{
  const memory=new MemoryStorage();
  const sites=new BrowserSyncCheckpointStore(memory);
  const webdav=new BrowserSyncCheckpointStore(memory,"webdav:server-a");
  const checkpoint={documentId:"document-1",serverRevision:'etag:"abc"',documentFingerprint:"hash",syncedAt:"2026-09-20T00:00:00.000Z"};
  webdav.save(checkpoint);
  assert.deepEqual(webdav.load("document-1"),checkpoint);
  assert.equal(sites.load("document-1"),null);
  webdav.clear("document-1");
  assert.equal(webdav.load("document-1"),null);
});

test("sync returns remote-deleted instead of recreating when remote disappears after a checkpoint",async()=>{
  const base=document(2,"Shared");
  const cloud=new MemoryCloud();
  cloud.snapshot={documentId:base.documentId,serverRevision:2,updatedAt:base.updatedAt,document:base};
  const checkpoint=checkpointFrom(cloud.snapshot);
  cloud.snapshot=null;

  const result=await syncScheduleDocument(base,checkpoint,cloud);
  assert.equal(result.status,"remote-deleted");
  assert.equal(cloud.saves,0);
  assert.equal(cloud.snapshot,null);
});

test("a full snapshot detects body changes even under the same Last-Modified",async()=>{
  const cloud=new MemoryCloud(),base=document(1,"Base"),remote=document(2,"Changed");
  const original={documentId:base.documentId,serverRevision:"last-modified:Mon, 21 Sep 2026 10:00:00 GMT",updatedAt:base.updatedAt,document:base};
  const checkpoint=checkpointFrom(original);
  cloud.snapshot={...original,document:remote};
  assert.equal((await syncScheduleDocument(base,checkpoint,cloud)).status,"downloaded");
  assert.equal((await syncScheduleDocument(document(3,"Local"),checkpoint,cloud)).status,"conflict");
  cloud.snapshot={...original,document:{...base,deletedTaskIds:{gone:base.updatedAt}}};
  assert.equal((await syncScheduleDocument(base,checkpoint,cloud)).status,"downloaded");
  assert.equal(cloud.saves,0);
});

test("a stale tab cannot use a checkpoint advanced or cleared by another tab", async()=>{
  const local=document(1,"Local");
  const checkpoint=checkpointFrom({documentId:local.documentId,serverRevision:1,updatedAt:local.updatedAt,document:local});
  const cloud={async load(){throw Error("unexpected read")},async save(){throw Error("unexpected write")}};
  for(const current of [null,{...checkpoint,serverRevision:2},{...checkpoint,documentFingerprint:"other"}]){
    await assert.rejects(syncScheduleDocument(local,current,cloud,undefined,checkpoint),/local_checkpoint_changed/);
  }
  await assert.rejects(syncScheduleDocument(local,checkpoint,cloud,undefined,null),/local_checkpoint_changed/);
  await assert.rejects(syncScheduleDocument(local,checkpoint,cloud,undefined,{...checkpoint,syncedAt:"later"}),/unexpected read/);
});
