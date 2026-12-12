import type {CloudRevision,CloudRevisionSnapshot,CloudScheduleSnapshot,CloudScheduleStore} from "./cloud-sync.ts";
import type {ScheduleDocument} from "../persistence/persistence.ts";
import {jsonRequest,SyncRequestError} from "./sites-sync.ts";
import type {KeyValueStorage} from "../persistence/storage.ts";

export const WEBDAV_CONFIG_KEY="squitle-webdav-config";
export const NUTSTORE_WEBDAV_URL="https://dav.jianguoyun.com/dav/squitle.json";

export type WebDavConnection={url:string;username:string;password:string};

export function normalizeWebDavConnection(value:WebDavConnection):WebDavConnection{
  return {url:value.url.trim(),username:value.username.trim(),password:value.password};
}

// URL normalizes compressed IPv6 and legacy IPv4 forms. Reuse that parser
// for resolver results (which may contain an embedded dotted IPv4 address).
export function isPublicWebDavAddress(address: string): boolean {
  if (address.includes(":")) {
    let ip: string;
    try {
      ip = new URL("https://[" + address + "]/").hostname.slice(1, -1);
    } catch {
      return false;
    }
    // Global unicast 2000::/3, excluding special use, documentation and 6to4.
    // This also rejects mapped IPv4, unspecified, link-local, ULA and multicast.
    const [first, second] = ip.split(":").map(part => parseInt(part || "0", 16));
    return first >= 0x2000 && first < 0x4000 && first !== 0x2002
      && !(first === 0x2001 && (second < 0x200 || second === 0xdb8))
      && !(first === 0x3fff && second < 0x1000);
  }
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.join(".") !== address ||
      octets.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = octets;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113));
}

export function validateWebDavConnection(value:unknown){
  if(!value||typeof value!=="object")return "webdav_credentials_required" as const;
  const raw=value as Partial<WebDavConnection>;
  if(typeof raw.url!=="string"||typeof raw.username!=="string"||typeof raw.password!=="string")return "webdav_credentials_required" as const;
  const connection=normalizeWebDavConnection(raw as WebDavConnection);
  if(!connection.username||!connection.password)return "webdav_credentials_required" as const;
  if(connection.url.length>2048||connection.username.length>320||connection.password.length>1024)return "webdav_invalid_url" as const;
  let url:URL;
  try{url=new URL(connection.url);}catch{return "webdav_invalid_url" as const;}
  if(url.protocol!=="https:"||url.username||url.password||url.hash)return "webdav_invalid_url" as const;
  const hostname=url.hostname.toLowerCase().replace(/^\[|\]$/g,"").replace(/\.$/,"");
  if(!hostname||hostname==="localhost"||hostname.endsWith(".localhost")||hostname.endsWith(".local")||hostname.endsWith(".internal"))return "webdav_invalid_url" as const;
  const ipv4 = /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
  if ((ipv4 || hostname.includes(":")) && !isPublicWebDavAddress(hostname)) return "webdav_invalid_url" as const;
  // Require ordinary dotted decimal even when a noncanonical literal resolves publicly.
  if (ipv4 && /^https:\/\/([^:/?#]+)/i.exec(connection.url)?.[1] !== hostname) return "webdav_invalid_url" as const;
  if(url.pathname.endsWith("/"))return "webdav_file_url_required" as const;
  return null;
}

export function saveWebDavConnection(storage:KeyValueStorage,value:WebDavConnection){
  const connection=normalizeWebDavConnection(value);
  storage.setItem(WEBDAV_CONFIG_KEY,JSON.stringify(connection));
  return connection;
}

export function loadWebDavConnection(storage:KeyValueStorage):WebDavConnection|null{
  const raw=storage.getItem(WEBDAV_CONFIG_KEY);if(!raw)return null;
  try{
    const value=JSON.parse(raw) as Partial<WebDavConnection>;
    const connection={url:value.url??"",username:value.username??"",password:value.password??""};
    return validateWebDavConnection(connection)===null?normalizeWebDavConnection(connection):null;
  }catch{return null;}
}

export function webDavCheckpointScope(connection:WebDavConnection){
  const text=`${connection.url}\n${connection.username}`;
  let hash=2166136261;
  for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619);}
  return `webdav:${(hash>>>0).toString(36)}`;
}

export class WebDavScheduleStore implements CloudScheduleStore{
  private readonly connection:WebDavConnection;
  private readonly fetcher:typeof fetch;

  constructor(connection:WebDavConnection,fetcher:typeof fetch=fetch){
    const error=validateWebDavConnection(connection);if(error)throw new SyncRequestError(error,400);
    this.connection=normalizeWebDavConnection(connection);this.fetcher=fetcher;
  }

  async inspectFile():Promise<CloudScheduleSnapshot|null>{
    const value=await jsonRequest<{snapshot:CloudScheduleSnapshot|null}>(this.fetcher,"/api/sync/webdav",{
      method:"POST",body:JSON.stringify({action:"inspect",connection:this.connection}),
    });
    return value.snapshot;
  }


  async load(documentId:string):Promise<CloudScheduleSnapshot|null>{
    const snapshot = await this.inspectFile();
    if (snapshot && (snapshot.documentId !== documentId || snapshot.document.documentId !== documentId)) {
      throw new SyncRequestError("webdav_timeline_mismatch", 409);
    }
    return snapshot;
  }

  async loadRevision(documentId:string):Promise<CloudRevisionSnapshot|null>{
    const value=await jsonRequest<{revision:CloudRevisionSnapshot|null}>(this.fetcher,"/api/sync/webdav",{
      method:"POST",body:JSON.stringify({action:"revision",connection:this.connection,documentId}),
    });
    return value.revision;
  }

  async save(document:ScheduleDocument,expectedServerRevision:CloudRevision|null):Promise<CloudScheduleSnapshot>{
    if(expectedServerRevision!==null&&typeof expectedServerRevision!=="string")throw new SyncRequestError("invalid_revision",400);
    const value=await jsonRequest<{snapshot:CloudScheduleSnapshot}>(this.fetcher,"/api/sync/webdav",{
      method:"POST",body:JSON.stringify({action:"save",connection:this.connection,document,expectedServerRevision}),
    });
    return value.snapshot;
  }
}
