import {changeArchiveState,archiveStatesAfterHistory} from "../lib/domain/project-archive.ts";
import type {Task} from "../lib/domain/schedule.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {advanceScheduleDocument,DOCUMENT_KIND,type ScheduleDocument} from "../lib/persistence/persistence.ts";
import {mergeScheduleDocuments} from "../lib/sync/merge-documents.ts";

const task=(id:string,title:string,start="2026-09-23",end=start)=>({id,title,start,end,projectIds:["project-a"],order:{"project-a":0},type:"工程",done:false,memo:""});
const document=(updatedAt:string,tasks:ReturnType<typeof task>[],extra:Record<string,unknown>={}):ScheduleDocument=>({
  kind:DOCUMENT_KIND,schemaVersion:6,documentId:"document-1",revision:1,updatedAt,updatedBy:"device",
  data:{dataVersion:6,projects:[{id:"project-a",name:"Project A",color:"#123456"}],tasks,edges:[],tracks:tasks.map(item=>({id:item.id,title:item.title,type:item.type})),inbox:[],...extra},
});

test("document merge deduplicates only matching task IDs",()=>{
  const local=document("2026-09-23T10:00:00.000Z",[
    task("shared","Shared local"),
    task("local-only","Local only","2026-09-24"),
    task("duplicate-local","Same task","2026-09-25"),
  ]);
  const remote=document("2026-09-23T11:00:00.000Z",[
    task("shared","Shared remote"),
    task("remote-only","Remote only","2026-09-26"),
    task("duplicate-remote","Same task","2026-09-25"),
  ]);
  const result=mergeScheduleDocuments(local,remote,"merged-device",()=>new Date("2026-09-23T12:00:00.000Z"));
  const tasks=result.document.data.tasks as ReturnType<typeof task>[];
  assert.deepEqual(tasks.map(item=>item.title),["Shared remote","Remote only","Same task","Local only","Same task"]);
  assert.equal(tasks.filter(item=>item.title==="Same task").length,2);
  assert.deepEqual(result.stats,{totalTasks:5,addedTasks:2,deduplicatedTasks:1});
  assert.equal(result.document.documentId,local.documentId);
  assert.equal(result.document.updatedBy,"merged-device");
});

test("distinct identical-looking tasks keep their own dependencies",()=>{
  const localTasks=[task("duplicate-local","Same task"),task("local-target","Local target","2026-09-24")];
  const remoteTasks=[task("duplicate-remote","Same task"),task("remote-source","Remote source","2026-09-22")];
  const local=document("2026-09-23T10:00:00.000Z",localTasks,{edges:[{id:"local-edge",source:{taskId:"duplicate-local",day:0,side:"bottom"},target:{taskId:"local-target",day:0,side:"top"}}]});
  const remote=document("2026-09-23T11:00:00.000Z",remoteTasks,{edges:[{id:"remote-edge",source:{taskId:"remote-source",day:0,side:"bottom"},target:{taskId:"duplicate-remote",day:0,side:"top"}}]});
  const result=mergeScheduleDocuments(local,remote,"merged-device");
  const tasks=result.document.data.tasks as ReturnType<typeof task>[];
  const edges=result.document.data.edges as Array<{source:{taskId:string};target:{taskId:string}}>;
  assert.equal(tasks.filter(item=>item.title==="Same task").length,2);
  assert(edges.some(edge=>edge.source.taskId==="duplicate-local"&&edge.target.taskId==="local-target"));
  assert(edges.some(edge=>edge.source.taskId==="remote-source"&&edge.target.taskId==="duplicate-remote"));
});

test("archive and restore survive edits from a stale device in either merge direction",()=>{
  const project={id:"project-a",name:"Project A",color:"#123456"};
  const archivedAt="2026-09-23T10:00:00.000Z";
  const archived={...project,archivedAt,archiveChangedAt:archivedAt};
  const restored={...project,archivedAt:null,archiveChangedAt:"2026-09-23T10:30:00.000Z"};
  for(const [state,stale] of [[archived,project],[restored,archived]] as const){
    const first=document(state.archiveChangedAt,[task("a","Original")],{projects:[state]});
    const second=document("2026-09-23T11:00:00.000Z",[task("a","Edited")],{projects:[stale]});
    for(const [left,right] of [[first,second],[second,first]]){
      const {data}=mergeScheduleDocuments(left,right,"device").document;
      assert.deepEqual(data.projects,[state]);
      assert.equal((data.tasks[0] as ReturnType<typeof task>).title,"Edited");
    }
  }
});

test("task archive and history undo survive a newer document with stale archive state",()=>{
  const original={...task("a","Original"),archivedAt:null as string|null,archiveChangedAt:""};
  const archived=changeArchiveState(original,true);
  const [restored]=archiveStatesAfterHistory([archived],[original]);
  const [redone]=archiveStatesAfterHistory([restored],[archived]);
  assert.equal(restored.archivedAt,null);
  assert.ok(redone.archivedAt && redone.archiveChangedAt>restored.archiveChangedAt);
  for(const [latest,stale] of [[archived,original],[restored,archived],[redone,restored]] as const){
    const left=document("2026-12-03T00:00:00Z",[latest]);
    const right=document("2026-12-03T01:00:00Z",[{...stale,title:"Edited"}]);
    for(const [a,b] of [[left,right],[right,left]]){
      const [merged]=mergeScheduleDocuments(a,b,"device").document.data.tasks as Task[];
      assert.equal(merged.archivedAt,latest.archivedAt);
      assert.equal(merged.archiveChangedAt,latest.archiveChangedAt);
      assert.equal(merged.title,"Edited");
    }
  }
});

test("an edit from a stale device preserves whole-track archive and restore in either merge direction",()=>{
  const members=[{...task("a","A"),rowId:"line"},{...task("b","B"),rowId:"line"}];
  const track={id:"line",title:"Original track",type:"工程"};
  const archived=changeArchiveState(track,true);
  const restored=changeArchiveState(archived,false);
  for(const [latest,stale] of [[archived,track],[restored,archived]] as const){
    const left=document("2026-12-03T00:00:00Z",members,{tracks:[latest]});
    const right=document("2026-12-03T01:00:00Z",members,{tracks:[{...stale,title:"Edited track"}]});
    for(const [a,b] of [[left,right],[right,left]]){
      const {data}=mergeScheduleDocuments(a,b,"device").document;
      assert.deepEqual(data.tracks,[{...latest,title:"Edited track"}]);
      assert.equal(data.tasks.length,2);
    }
  }
});

test('merging moved endpoints preserves one edge per ID and task pair',()=>{
  const members=[task('a','A'),task('b','B'),task('c','C')];
  const edge=(id:string,from:string,to:string,day:number)=>({id,source:{taskId:from,day,side:'bottom'},target:{taskId:to,day:0,side:'top'}});
  const latest=edge('ab','a','b',1);
  const older=document('2026-12-01',members,{edges:[edge('ab','a','c',0),edge('old-id','a','b',0),edge('reverse','b','a',0)]});
  const newer=document('2026-12-02',members,{edges:[latest]});
  for(const [a,b] of [[older,newer],[newer,older]]){
    assert.deepEqual(mergeScheduleDocuments(a,b,'test').document.data.edges,[{...latest,outputIds:[]}]);
  }
});

test("tombstones survive stale copies, equal timestamps and unrelated document edits",()=>{
  const at="2026-09-23T11:00:00.000Z";
  const base=document("2026-09-23T10:00:00.000Z",[task("a","A"),task("b","B")],{
    edges:[{id:"ab",source:{taskId:"a",day:0,side:"bottom"},target:{taskId:"b",day:0,side:"top"}}],
  });
  const removed=advanceScheduleDocument({...base.data,tasks:[base.data.tasks[1]],edges:[]},base,"mac",()=>new Date(at));
  assert.deepEqual(removed.deletedTaskIds,{a:at});
  const stale=advanceScheduleDocument({...base.data,tasks:[base.data.tasks[0],task("b","Edited")]},base,"phone",()=>new Date("2026-09-23T12:00:00Z"));
  stale.deletedTaskIds={a:base.updatedAt,c:base.updatedAt};
  for(const editedAt of [undefined,base.updatedAt,at,"2026-09-23T11:00:01.000Z"]){
    stale.data.tasks[0]={...task("a","A"),updatedAt:editedAt};
    for(const [a,b] of [[removed,stale],[stale,removed]]){
      const merged=mergeScheduleDocuments(a,b,"dest").document;
      const keep=Boolean(editedAt && editedAt>at);
      assert.equal((merged.data.tasks as Task[]).some(t=>t.id==="a"),keep);
      assert.equal(merged.data.edges.length,keep?1:0);
      assert.deepEqual(merged.deletedTaskIds,{a:at,c:base.updatedAt});
    }
  }
  const restored=advanceScheduleDocument(base.data,removed,"mac",()=>new Date(at));
  assert.equal(mergeScheduleDocuments(restored,removed,"dest").document.data.tasks.length,2);
  const redone=advanceScheduleDocument(removed.data,restored,"mac",()=>new Date(at));
  assert.equal(mergeScheduleDocuments(redone,restored,"dest").document.data.tasks.length,1);
  assert.equal(base.deletedTaskIds,undefined);
});
