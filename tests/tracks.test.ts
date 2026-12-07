import {buildProjectRows,trackTaskForRow} from "../features/timeline/visible-rows.ts";
import {changeArchiveState,visibleProjectTasks} from "../lib/domain/project-archive.ts";
import {createBackup,parseBackup} from "../lib/persistence/persistence.ts";
import {projectTasksToTodo,reconcileTodoList} from "../lib/domain/todo-projection.ts";
import type {Dependency} from "../lib/domain/schedule.ts";
import test from "node:test";
import assert from "node:assert/strict";
import type {Task} from "../lib/domain/schedule.ts";
import {reconcileTracks,taskTypeForTrack,tracksFromTasks} from "../lib/domain/tracks.ts";

const task=(id:string,rowId:string,title=id,type="论文"):Task=>({id,rowId,title,type,projectIds:["p"],order:{p:0},start:"2026-09-01",end:"2026-09-02",status:"未开始"});

test("one track is created for every task row",()=>{
  assert.deepEqual(tracksFromTasks([task("a","row","轨道"),task("b","row","另一事项")]),[{id:"row",title:"轨道",type:"论文"}]);
});

test("reconciliation preserves edited metadata and removes orphan tracks",()=>{
  const tasks=[task("a","row","事项")];
  assert.deepEqual(reconcileTracks(tasks,[{id:"row",title:"我的任务轨",type:"工程"},{id:"gone",title:"旧轨",type:"整理"}]),[{id:"row",title:"我的任务轨",type:"工程"}]);
});

test("a task added to a track inherits the track work type",()=>{
  const tasks=[task("a","row","事项","论文")];
  const tracks=[{id:"row",title:"我的任务轨",type:"工程"}];
  assert.equal(taskTypeForTrack(tasks,tracks,"row","整理"),"工程");
});

test("new tasks outside a track keep the global default work type",()=>{
  assert.equal(taskTypeForTrack([],[],undefined,"整理"),"整理");
  assert.equal(taskTypeForTrack([],[],"missing","论文"),"论文");
});

test("archiving a track hides every member together and preserves the other tracks and links",()=>{
  const tasks=[task("a","r1"),task("b","r1"),task("c","r2")];
  const project={id:"p",name:"Project A",color:"blue"};
  const [first,second]=tracksFromTasks(tasks);
  const archived=changeArchiveState(first,true);
  const tracks=[archived,second];
  const visible=visibleProjectTasks(tasks,[project],tracks);
  assert.deepEqual(visible,[tasks[2]]);
  const edge:Dependency={id:"edge",source:{taskId:"a",day:0,side:"bottom"},target:{taskId:"c",day:0,side:"top"}};
  const edited=reconcileTodoList(tasks,[edge],projectTasksToTodo(visible),"2026-09-01",new Set(visible.map(item=>item.id)));
  assert.deepEqual(edited.tasks.slice(0,2),tasks.slice(0,2));
  assert.deepEqual(edited.edges,[edge]);
  assert.deepEqual(visibleProjectTasks([...tasks,task("d","r1")],[project],tracks),visible);
  assert.deepEqual(visibleProjectTasks(tasks,[changeArchiveState(project,true)],tracks),[]);
  const restored=[changeArchiveState(archived,false),second];
  assert.deepEqual(visibleProjectTasks(tasks,[project],restored),tasks);
  for(const snapshot of [tracks,restored]){
    const backup=createBackup({projects:[project],tasks,tracks:snapshot,edges:[edge]});
    assert.deepEqual(parseBackup(JSON.stringify(backup)).tracks,snapshot);
  }
});

test("a collapsed track summarizes unfinished tasks independently of its project and siblings",()=>{
  const done={...task("a","row-1"),status:"已完成" as const};
  const open=task("b","row-1"),other=task("c","row-2");
  const group={project:{id:"p",name:"A",color:"blue"},tasks:[done,open,other],rows:[[done,open],[other]]};
  const collapsed=new Set(["row-1"]);
  const rows=buildProjectRows(group,false,collapsed);
  assert.deepEqual(rows.map(row=>row.kind),["summary","task","add"]);
  assert.deepEqual(rows[0],{kind:"summary",project:group.project,trackTask:done,tasks:[open]});
  assert.equal(trackTaskForRow(rows[0]),done);
  const [summary]=buildProjectRows(group,true,collapsed);
  assert.deepEqual(summary,{kind:"summary",project:group.project,tasks:[open,other]});
  assert.deepEqual(buildProjectRows(group,false,collapsed),rows);
  const finished=buildProjectRows({...group,tasks:[done],rows:[[done]]},false,collapsed);
  assert.deepEqual(finished[0],{kind:"summary",project:group.project,trackTask:done,tasks:[]});
  assert.deepEqual(buildProjectRows(group,false,new Set())[0],{kind:"task",project:group.project,task:done,tasks:[done,open]});
});
