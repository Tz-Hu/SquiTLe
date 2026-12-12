import test from "node:test";
import dns from "node:dns/promises";
import {handleWebDavRequest} from "../lib/sync/webdav-handler.ts";
import {MAX_DOCUMENT_BYTES,readBoundedText} from "../lib/sync/bounded-body.ts";
import assert from "node:assert/strict";
import {DOCUMENT_KIND,type ScheduleDocument} from "../lib/persistence/persistence.ts";
import {loadWebDavConnection,NUTSTORE_WEBDAV_URL,saveWebDavConnection,validateWebDavConnection,WebDavScheduleStore,webDavCheckpointScope} from "../lib/sync/webdav-sync.ts";

const document:ScheduleDocument={
  kind:DOCUMENT_KIND,schemaVersion:6,documentId:"doc-1",revision:2,
  updatedAt:"2026-09-21T00:00:00.000Z",updatedBy:"device-a",
  data:{dataVersion:6,projects:[],tasks:[],edges:[],tracks:[]},
};

class MemoryStorage{
  values=new Map<string,string>();
  getItem(key:string){return this.values.get(key)??null;}
  setItem(key:string,value:string){this.values.set(key,value);}
}

test("WebDAV configuration requires a public HTTPS file URL and app credentials",()=>{
  assert.equal(validateWebDavConnection({url:NUTSTORE_WEBDAV_URL,username:"user@example.com",password:"app-password"}),null);
  assert.equal(validateWebDavConnection({url:"http://dav.example.com/squitle.json",username:"user",password:"pw"}),"webdav_invalid_url");
  assert.equal(validateWebDavConnection({url:"https://127.0.0.1/squitle.json",username:"user",password:"pw"}),"webdav_invalid_url");
  assert.equal(validateWebDavConnection({url:"https://dav.example.com/folder/",username:"user",password:"pw"}),"webdav_file_url_required");
  assert.equal(validateWebDavConnection({url:NUTSTORE_WEBDAV_URL,username:"",password:""}),"webdav_credentials_required");
});

test("WebDAV credentials stay in device storage and endpoint scopes are stable",()=>{
  const storage=new MemoryStorage();
  const connection=saveWebDavConnection(storage,{url:` ${NUTSTORE_WEBDAV_URL} `,username:" user@example.com ",password:"pw"});
  assert.deepEqual(loadWebDavConnection(storage),connection);
  assert.equal(webDavCheckpointScope(connection),webDavCheckpointScope(connection));
  assert.notEqual(webDavCheckpointScope(connection),webDavCheckpointScope({...connection,username:"other@example.com"}));
});

test("WebDAV store sends credentials only in the same-origin request body",async()=>{
  const calls:Array<{input:string;body:Record<string,unknown>}>=[];
  const connection={url:NUTSTORE_WEBDAV_URL,username:"user@example.com",password:"app-password"};
  const snapshot={documentId:document.documentId,serverRevision:'etag:"abc"',updatedAt:document.updatedAt,document};
  const fetcher=async(input:RequestInfo|URL,init?:RequestInit)=>{
    const body=JSON.parse(String(init?.body)) as Record<string,unknown>;
    calls.push({input:String(input),body});
    return Response.json(body.action==="revision"?{revision:snapshot}:{snapshot});
  };
  const store=new WebDavScheduleStore(connection,fetcher as typeof fetch);
  assert.deepEqual(await store.load(document.documentId),snapshot);
  assert.deepEqual(await store.loadRevision(document.documentId),snapshot);
  assert.deepEqual(await store.save(document,'etag:"old"'),snapshot);
  assert.equal(calls[0].input,"/api/sync/webdav");
  assert.deepEqual(calls[0].body,{action:"inspect",connection});
  assert.deepEqual(calls[1].body,{action:"revision",connection,documentId:document.documentId});
  assert.deepEqual(calls[2].body,{action:"save",connection,document,expectedServerRevision:'etag:"old"'});
});

test("a different timeline can be inspected but cannot enter normal sync",async()=>{
  const snapshot={documentId:document.documentId,document,serverRevision:'etag:1',updatedAt:document.updatedAt};
  const store=new WebDavScheduleStore({url:NUTSTORE_WEBDAV_URL,username:"test",password:"test"},async()=>Response.json({snapshot}));
  assert.deepEqual(await store.inspectFile(),snapshot);
  const {syncScheduleDocument}=await import("../lib/sync/cloud-sync.ts");
  await assert.rejects(syncScheduleDocument({...document,documentId:"another"},null,store),/webdav_timeline_mismatch/);
});

test("WebDAV checks document identity before issuing a conditional PUT",async t=>{
  t.mock.method(dns,"lookup",async()=>[{address:"1.1.1.1",family:4}]);
  const connection={url:NUTSTORE_WEBDAV_URL,username:"test",password:"test"};
  const methods:string[]=[];
  t.mock.method(globalThis,"fetch",async (_url:unknown,init:RequestInit)=>{
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(init.redirect,"manual");
    methods.push(init.method!);
    return Response.json(document,{headers:{etag:'"v1"'}});
  });
  const request=(id:string,revision:string)=>new Request("https://example.test/api/sync/webdav",{
    method:"POST",body:JSON.stringify({action:"save",connection,document:{...document,documentId:id},expectedServerRevision:revision}),
  });
  const mismatch=await handleWebDavRequest(request("other",'etag:"v1"'));
  assert.equal(mismatch.status,409);
  assert.deepEqual(await mismatch.json(),{error:"webdav_timeline_mismatch"});
  assert.equal((await handleWebDavRequest(request(document.documentId,'etag:"stale"'))).status,409);
  assert.deepEqual(methods,["GET","GET"]);
  assert.equal((await handleWebDavRequest(request(document.documentId,'etag:"v1"'))).status,200);
  assert.deepEqual(methods,["GET","GET","GET","PUT"]);
});

test("WebDAV rejects private and special-use addresses, including alternate IP encodings",()=>{
  const check=(host:string)=>validateWebDavConnection({url:"https://"+host+"/file.json",username:"u",password:"p"});
  for(const host of [
    "0.1.2.3","127.1","10.1.1.1","100.64.0.0","100.127.255.255","169.254.169.254","172.31.0.1",
    "192.168.1.1","198.18.0.1","224.0.0.1","255.255.255.255","2130706433","0177.0.0.1","0x7f000001",
    "0x08080808","[::]","[::1]","[::ffff:127.0.0.1]","[::ffff:8.8.8.8]","[0:0:0:0:0:ffff:7f00:1]",
    "[fe80::1]","[fe90::1]","[fea0::1]","[febf::1]","[fc00::1]","[fdff::1]","[ff02::1]","[2001:db8::1]",
  ])assert.equal(check(host),"webdav_invalid_url",host);
  for(const host of ["100.63.255.255","100.128.0.0","8.8.8.8","[2606:4700:4700::1111]","fc.example.org","fd.example.org"]){
    assert.equal(check(host),null,host);
  }
});

const inspectRequest=()=>new Request("https://example.test/api/sync/webdav",{
  method:"POST",body:JSON.stringify({action:"inspect",connection:{url:NUTSTORE_WEBDAV_URL,username:"u",password:"p"}}),
});

test("a single private DNS answer blocks the whole request and DNS errors fail closed",async t=>{
  let answers=["1.1.1.1","fd00::2"];
  t.mock.method(dns,"lookup",async(_host:string,opts:{all:boolean})=>{
    assert.equal(opts.all,true);
    if(!answers.length)throw Error("ENOTFOUND");
    return answers.map(address=>({address}));
  });
  const outbound=t.mock.method(globalThis,"fetch",async()=>Response.json(document));
  for(const restricted of ["fd00::2","192.168.1.1","::ffff:10.0.0.1"]){
    answers=["1.1.1.1",restricted];
    const response=await handleWebDavRequest(inspectRequest());
    assert.equal(response.status,400);
    assert.deepEqual(await response.json(),{error:"webdav_invalid_url"});
  }
  answers=[];
  assert.equal((await handleWebDavRequest(inspectRequest())).status,502);
  assert.equal(outbound.mock.callCount(),0);
});

test("oversized incoming and upstream streams are cancelled without waiting for EOF",async t=>{
  const oversized=()=>{
    let cancelled=false;
    const stream=new ReadableStream<Uint8Array>({
      start(controller){
        controller.enqueue(new Uint8Array(MAX_DOCUMENT_BYTES));
        controller.enqueue(new Uint8Array(1));
      },
      cancel(){cancelled=true;},
    });
    return {stream,cancelled:()=>cancelled};
  };
  const incoming=oversized(),upstream=oversized();
  t.mock.method(dns,"lookup",async()=>[{address:"8.8.8.8"}]);
  const outbound=t.mock.method(globalThis,"fetch",async()=>new Response(upstream.stream));
  const request=new Request(inspectRequest().url,{method:"POST",body:incoming.stream,duplex:"half"} as RequestInit);
  const rejected=await handleWebDavRequest(request);
  assert.equal(rejected.status,413);
  assert.deepEqual(await rejected.json(),{error:"document_too_large"});
  assert.equal(incoming.cancelled(),true);
  assert.equal(outbound.mock.callCount(),0);
  const response=await handleWebDavRequest(inspectRequest());
  assert.equal(response.status,413);
  assert.deepEqual(await response.json(),{error:"document_too_large"});
  assert.equal(upstream.cancelled(),true);
});

test("stream limits count UTF-8 bytes, including a character split between chunks",async()=>{
  const data=new TextEncoder().encode("云");
  const stream=new ReadableStream<Uint8Array>({start(c){c.enqueue(data.slice(0,1));c.enqueue(data.slice(1));c.close();}});
  assert.equal(await readBoundedText(new Response(stream),3),"云");
  await assert.rejects(readBoundedText(new Response(data),2),/document_too_large/);
});
