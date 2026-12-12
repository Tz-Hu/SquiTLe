import {expandEntries} from "../lib/domain/agenda.ts";
import {changeOccurrence} from "../lib/domain/recurrence.ts";
import {firstVisibleProject,projectFilterKey,taskInProjectView,toggleAllHidden,visibleProjectMap} from "../lib/domain/project-visibility.ts";
import {visibleProjectTasks,changeArchiveState} from "../lib/domain/project-archive.ts";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {indexOccurrences,projectTasksToTodo,reconcileOccurrenceTodos,reconcileTodoList,todoEntries} from '../lib/domain/todo-projection.ts';
import type {Task,Dependency} from '../lib/domain/schedule.ts';

const tasks:Task[]=[{id:'task-1',title:'实验',projectIds:['p1'],order:{p1:0},type:'实验',start:'2026-09-16',end:'2026-09-18',done:false}];
test('timeline tasks are projected into TodoList without duplicating inbox records',()=>{
  const projection=projectTasksToTodo(tasks);
  assert.deepEqual(projection[0],{id:'timeline:task-1',taskId:'task-1',text:'实验',kind:'checklist',done:false,urgency:'none',date:'2026-09-16',endDate:'2026-09-18'});
  const synced=reconcileTodoList(tasks,[],[{...projection[0],text:'更新实验',done:true,urgency:'high'}]);
  assert.equal(synced.tasks[0].title,'更新实验');
  assert.equal(synced.tasks[0].done,true);
  assert.equal(synced.tasks[0].urgency,'high');
  assert.deepEqual(synced.inbox,[]);
});
test('deleting a timeline projection deletes the same task and its relationships',()=>{
  const edges:Dependency[]=[{id:'edge',source:{taskId:'task-1',day:0,side:'bottom'},target:{taskId:'task-2',day:0,side:'top'}}];
  const result=reconcileTodoList(tasks,edges,[]);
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
  const result=reconcileTodoList(all,[edge],projectTasksToTodo(visible),new Set(visible.map(item=>item.id)));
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
  const edited=reconcileTodoList(all,[edge],projectTasksToTodo(visible),new Set(visible.map(task=>task.id)));
  assert.deepEqual(edited.tasks[0],archived);
  assert.deepEqual(edited.edges,[edge]);
  const hiddenProject=changeArchiveState(project,true);
  assert.deepEqual(visibleProjectTasks(all,[hiddenProject]),[]);
  assert.deepEqual(visibleProjectTasks(all,[changeArchiveState(hiddenProject,false)]),[sibling]);
  const restored=changeArchiveState(archived,false);
  assert.deepEqual(visibleProjectTasks([restored,sibling],[project]),[restored,sibling]);
});

test('unrelated edits preserve completion and untouched tasks',()=>{
  const originals:Task[]=[tasks[0],{...tasks[0],id:'future',start:'2027-01-01',end:'2027-01-02',done:true}];
  const items=projectTasksToTodo(originals);
  items[1]={...items[1],text:'Renamed'};
  const result=reconcileTodoList(originals,[],[...items,{id:'note',text:'Note',kind:'bullet',urgency:'none',done:false}]);
  assert.equal(result.tasks[0],originals[0]);
  assert.equal(result.tasks[1].done,true);
  assert.equal(result.tasks[1].title,'Renamed');
  const done={...originals[0],done:true};
  assert.equal(reconcileTodoList([done],[],[{...projectTasksToTodo([done])[0],done:false}]).tasks[0].done,false);
});

test('Todo recurrence uses inclusive today -7/+30 boundaries and keeps distant one-off tasks',()=>{
  const series:Task={...tasks[0],start:'2026-01-01',end:'2026-01-01',recurrence:{frequency:'daily'}};
  const entries=todoEntries([series,{...tasks[0],id:'outside'}],'2026-12-09');
  const recurring=entries.filter(e=>e.slot);
  assert.deepEqual([recurring.length,recurring[0].slot,recurring.at(-1)?.slot],[38,'2026-12-02','2027-01-08']);
  assert.equal(entries.at(-1)?.key,'outside');
  const gantt=expandEntries([series],'2027-08-01','2027-08-03');
  const lookup=indexOccurrences(gantt,entries);
  assert.equal(lookup.size,41);
  assert.ok(lookup.has(gantt[0].key));
  assert.ok(lookup.has(recurring[0].key));
});

test('completing and deleting a moved occurrence targets its original slot even on a shared display date',()=>{
  const series:Task={...tasks[0],start:'2026-11-01',end:'2026-11-01',recurrence:{frequency:'daily',
    exceptions:{'2026-11-10':{start:'2026-12-09',end:'2026-12-09'}}}};
  const entries=todoEntries([series],'2026-12-09'), lookup=indexOccurrences(entries);
  const moved=lookup.get(series.id+'@2026-11-10')!;
  const items=projectTasksToTodo(entries.map(entry=>({...entry.task,id:entry.key})));
  const completed=reconcileOccurrenceTodos([series],items.map(item=>item.taskId===moved.key?{...item,done:true}:item),lookup)[0];
  assert.deepEqual(completed.recurrence?.exceptions,{'2026-11-10':{start:'2026-12-09',end:'2026-12-09',done:true}});
  const [deleted]=changeOccurrence(completed,moved.slot,'single',null,'');
  assert.deepEqual(expandEntries([deleted],'2026-12-09','2026-12-09').map(e=>e.slot),['2026-12-09']);
});

test('project visibility chooses the first visible membership and leaves all Todo projections writable',()=>{
  const [p,q,r]=['p','q','r'].map(id=>({id,name:id,color:id+'-color'}));
  const view=visibleProjectMap([p,q,r],new Set(['p']));
  const shared={...tasks[0],projectIds:['p','r','q']};
  const hidden={...tasks[0],id:'hidden',projectIds:['p']};
  const loose={...tasks[0],id:'loose',projectIds:[]};
  assert.notEqual(projectFilterKey('A'),projectFilterKey('B'));
  assert.equal(firstVisibleProject(shared,view)?.color,r.color);
  assert.deepEqual([shared,hidden,loose].filter(task=>taskInProjectView(task,view)),[shared,loose]);
  const all=[shared,hidden,loose];
  const items=projectTasksToTodo(todoEntries(all,'2026-12-09').map(e=>e.task));
  assert.deepEqual(reconcileTodoList(all,[],items).tasks,all);
});

test('the all-projects toggle shows everything from a partial view and hides everything when all are shown',()=>{
  const projects=[{id:'a',name:'A',color:'#000'},{id:'b',name:'B',color:'#000'},{id:'old',name:'Old',color:'#000',archivedAt:'2026-01-01'}];
  assert.deepEqual([...toggleAllHidden(projects,new Set())].sort(),['a','b']);
  assert.deepEqual([...toggleAllHidden(projects,new Set(['a']))],[]);
  assert.deepEqual([...toggleAllHidden(projects,new Set(['a','b']))],[]);
  // Archived projects never count as shown.
  assert.deepEqual([...toggleAllHidden(projects,new Set(['old']))].sort(),['a','b']);
});
