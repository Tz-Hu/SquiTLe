import type {CloudScheduleSnapshot} from "./cloud-sync.ts";
import {CURRENT_DATA_VERSION,isScheduleDocument,type ScheduleDocument} from "../persistence/persistence.ts";
import {DocumentTooLarge, MAX_DOCUMENT_BYTES, readBoundedText} from "./bounded-body.ts";
import {isPublicWebDavAddress,normalizeWebDavConnection,validateWebDavConnection,type WebDavConnection} from "./webdav-sync.ts";

const JSON_HEADERS={"cache-control":"no-store"};

const responseError=(error:string,status:number)=>Response.json({error},{status,headers:JSON_HEADERS});

function basicAuthorization(username:string,password:string){
  const bytes=new TextEncoder().encode(`${username}:${password}`);
  let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);
  return `Basic ${btoa(binary)}`;
}

async function checkResolvedAddresses(hostname: string) {
  // Literal addresses have already been checked by validateWebDavConnection.
  if (hostname.startsWith("[") || /^\d+\.\d+\.\d+\.\d+$/.test(hostname)) return;
  // Workers may expose a nodejs_compat stub without a system resolver.
  if (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers") return;
  const dns = await import("node:dns/promises").then(module => module.default).catch(() => null);
  if (!dns?.lookup) return;
  // Resolver failures in Node fail closed. Check every returned family.
  const addresses = await dns.lookup(hostname, { all: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicWebDavAddress(address))) {
    throw new Error("webdav_invalid_url");
  }
}

async function requestWebDav(connection:WebDavConnection,init:RequestInit){
  await checkResolvedAddresses(new URL(connection.url).hostname);
  const response=await fetch(connection.url,{
    signal:AbortSignal.timeout(15_000),
    ...init,
    redirect:"manual",
    headers:{authorization:basicAuthorization(connection.username,connection.password),...(init.headers??{})},
  });
  if(response.status>=300&&response.status<400){
    void response.body?.cancel().catch(()=>undefined);
    throw new Error("webdav_redirect_not_allowed");
  }
  const text = init.method === "HEAD" ? "" : await readBoundedText(response);
  return {response, text};
}

function revisionFrom(response:Response){
  const etag=response.headers.get("etag");if(etag)return `etag:${etag}`;
  const modified=response.headers.get("last-modified");if(modified)return `last-modified:${modified}`;
  return null;
}

async function loadSnapshot(connection:WebDavConnection):Promise<CloudScheduleSnapshot|null>{
  const {response,text}=await requestWebDav(connection,{method:"GET",headers:{accept:"application/json"}});
  if(response.status===404)return null;
  if(response.status===401||response.status===403)throw new Error("webdav_auth_failed");
  if(!response.ok)throw new Error("webdav_unavailable");
  let document:unknown;try{document=JSON.parse(text);}catch{throw new Error("webdav_invalid_document");}
  if(!isScheduleDocument(document)||document.schemaVersion>CURRENT_DATA_VERSION)throw new Error("webdav_invalid_document");
  const serverRevision=revisionFrom(response);if(!serverRevision)throw new Error("webdav_version_unavailable");
  return {documentId:document.documentId,serverRevision,updatedAt:document.updatedAt,document};
}

async function loadRevision(connection:WebDavConnection,documentId:string){
  let {response}=await requestWebDav(connection,{method:"HEAD"});
  if(response.status===405||response.status===501)({response}=await requestWebDav(connection,{method:"GET",headers:{accept:"application/json"}}));
  if(response.status===404)return null;
  if(response.status===401||response.status===403)throw new Error("webdav_auth_failed");
  if(!response.ok)throw new Error("webdav_unavailable");
  const serverRevision=revisionFrom(response);if(!serverRevision)throw new Error("webdav_version_unavailable");
  return {documentId,serverRevision,updatedAt:response.headers.get("last-modified")??new Date().toISOString()};
}

function statusFor(error:unknown){
  const code=error instanceof Error?error.message:"webdav_unavailable";
  if(code==="document_too_large")return {code,status:413};
  if(code==="webdav_auth_failed"||code==="webdav_invalid_document"||code==="webdav_version_unavailable")return {code,status:422};
  if(code==="webdav_redirect_not_allowed"||code==="webdav_invalid_url")return {code,status:400};
  return {code:"webdav_unavailable",status:502};
}

export async function handleWebDavRequest(request:Request){
  let body:{action?:unknown;connection?:unknown;documentId?:unknown;document?:unknown;expectedServerRevision?:unknown};
  try {
    body = JSON.parse(await readBoundedText(request));
  } catch (error) {
    return error instanceof DocumentTooLarge ? responseError("document_too_large",413) : responseError("invalid_request",400);
  }
  if (!body || typeof body !== "object") return responseError("invalid_request",400);
  const connection=body.connection as WebDavConnection;
  const validation=validateWebDavConnection(connection);if(validation)return responseError(validation,400);
  const normalized=normalizeWebDavConnection(connection);
  try{
    if(body.action==="inspect")return Response.json({snapshot:await loadSnapshot(normalized)},{headers:JSON_HEADERS});
    if(body.action==="revision"&&typeof body.documentId==="string")return Response.json({revision:await loadRevision(normalized,body.documentId)},{headers:JSON_HEADERS});
    if(body.action!=="save"||!isScheduleDocument(body.document)||body.document.schemaVersion>CURRENT_DATA_VERSION)return responseError("invalid_request",400);
    const expected=body.expectedServerRevision;
    if(expected!==null&&typeof expected!=="string")return responseError("invalid_revision",400);
    const headers:Record<string,string>={"content-type":"application/json"};
    if(expected===null)headers["if-none-match"]="*";
    else if(expected.startsWith("etag:"))headers["if-match"]=expected.slice(5);
    else if(expected.startsWith("last-modified:"))headers["if-unmodified-since"]=expected.slice(14);
    else return responseError("invalid_revision",400);
    if (expected !== null) {
      const current = await loadSnapshot(normalized);
      if (!current || current.serverRevision !== expected) return responseError("revision_conflict",409);
      if (current.documentId !== body.document.documentId) return responseError("webdav_timeline_mismatch",409);
    }
    const contents=JSON.stringify(body.document as ScheduleDocument);
    if(new TextEncoder().encode(contents).byteLength>MAX_DOCUMENT_BYTES)return responseError("document_too_large",413);
    const {response:saved}=await requestWebDav(normalized,{method:"PUT",headers,body:contents});
    if(saved.status===409||saved.status===412)return responseError("revision_conflict",409);
    if(saved.status===401||saved.status===403)throw new Error("webdav_auth_failed");
    if(!saved.ok)throw new Error("webdav_unavailable");
    const revision = revisionFrom(saved);
    const snapshot = revision ? {documentId:body.document.documentId, document:body.document, serverRevision:revision, updatedAt:body.document.updatedAt} : await loadSnapshot(normalized);
    if (!snapshot || JSON.stringify(snapshot.document) !== contents) return responseError("revision_conflict",409);
    return Response.json({snapshot},{headers:JSON_HEADERS});
  }catch(error){const failure=statusFor(error);return responseError(failure.code,failure.status);}
}
