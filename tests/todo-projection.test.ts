import {visibleProjectTasks,changeArchiveState} from "../lib/domain/project-archive.ts";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectTasksToTodo,reconcileTodoList} from '../lib/domain/todo-projection.ts';
import type {Task,Dependency} from '../lib/domain/schedule.ts';

const tasks:Task[]=[{id:'task-1',title:'实验',projectIds:['p1'],order:{p1:0},type:'实验',start:'2026-09-16',end:'2026-09-18',status:'进行中'}];
test('timeline tasks are projected into TodoList without duplicating inbox records',()=>{
  const projection=projectTasksToTodo(tasks);
  assert.deepEqual(projection[0],{id:'timeline:task-1',taskId:'task-1',text:'实验',kind:'checklist',done:false,urgency:'none',date:'2026-09-16',endDate:'2026-09-18',status:'进行中'});
  const synced=reconcileTodoList(tasks,[],[{...projection[0],text:'更新实验',done:true,urgency:'high'}],'2026-09-16');
  assert.equal(synced.tasks[0].title,'更新实验');
  assert.equal(synced.tasks[0].status,'已完成');
  assert.equal(synced.tasks[0].urgency,'high');
  assert.deepEqual(synced.inbox,[]);
});
test('deleting a timeline projection deletes the same task and its relationships',()=>{
  const edges:Dependency[]=[{id:'edge',source:{taskId:'task-1',day:0,side:'bottom'},target:{taskId:'task-2',day:0,side:'top'}}];
  const result=reconcileTodoList(tasks,edges,[],'2026-09-16');
  assert.deepEqual(result.tasks,[]);
  assert.deepEqual(result.edges,[]);
});

test("editing visible todos preserves archived tasks and dependencies",()=>{
  const project={id:"p1",name:"Archived",color:"red",archivedAt:"2026-12-01"};
  const shared={...tasks[0],id:"shared",projectIds:["p1","active"]};
  const unclassified={...tasks[0],id:"inbox",projectIds:[]};
  const all=[...tasks,shared,unclassified];
  const visible=visibleProjectTasks(all,[project]);
  assert.deepEqual(visible,[shared,unclassified]);
  const edge:Dependency={id:"link",source:{taskId:"task-1",day:0,side:"bottom"},target:{taskId:"shared",day:0,side:"top"}};
  const result=reconcileTodoList(all,[edge],projectTasksToTodo(visible),"2026-12-02",new Set(visible.map(item=>item.id)));
  assert.deepEqual(result.tasks[0],tasks[0]);
  assert.deepEqual(result.edges,[edge]);
  assert.deepEqual(visibleProjectTasks(all,[changeArchiveState(project,false)]),all);
});

test("one task stays archived independently of its siblings and parent project",()=>{
  const project={id:"p1",name:"Project A",color:"red"};
  const archived=changeArchiveState(tasks[0],true);
  const sibling={...tasks[0],id:"sibling"};
  const all=[archived,sibling];
  const edge:Dependency={id:"link",source:{taskId:archived.id,day:0,side:"bottom"},target:{taskId:sibling.id,day:0,side:"top"}};
  const visible=visibleProjectTasks(all,[project]);
  assert.deepEqual(visible,[sibling]);
  const edited=reconcileTodoList(all,[edge],projectTasksToTodo(visible),"2026-12-03",new Set(visible.map(task=>task.id)));
  assert.deepEqual(edited.tasks[0],archived);
  assert.deepEqual(edited.edges,[edge]);
  const hiddenProject=changeArchiveState(project,true);
  assert.deepEqual(visibleProjectTasks(all,[hiddenProject]),[]);
  assert.deepEqual(visibleProjectTasks(all,[changeArchiveState(hiddenProject,false)]),[sibling]);
  const restored=changeArchiveState(archived,false);
  assert.deepEqual(visibleProjectTasks([restored,sibling],[project]),[restored,sibling]);
});

test('unrelated edits preserve manual status and untouched tasks',()=>{
  const originals:Task[]=[{...tasks[0],status:'未开始'},{...tasks[0],id:'future',start:'2027-01-01',end:'2027-01-02',status:'进行中'}];
  const items=projectTasksToTodo(originals);
  items[1]={...items[1],text:'Renamed'};
  const result=reconcileTodoList(originals,[],[...items,{id:'note',text:'Note',kind:'bullet',urgency:'none',done:false}],'2026-12-07');
  assert.equal(result.tasks[0],originals[0]);
  assert.equal(result.tasks[1].status,'进行中');
  const done={...originals[0],status:'已完成' as const};
  assert.equal(reconcileTodoList([done],[],[{...projectTasksToTodo([done])[0],done:false}],'2026-12-07').tasks[0].status,'进行中');
});
