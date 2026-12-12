import {projectDeletionBackup, restoreDeletedProject} from "../lib/domain/project-delete-undo.ts";
import test from 'node:test';
import assert from 'node:assert/strict';
import {deleteProjectContent,type Task,type Dependency} from '../lib/domain/schedule.ts';

const task=(id:string,projectIds:string[]):Task=>({id,title:id,projectIds,order:Object.fromEntries(projectIds.map((project,index)=>[project,index])),type:'工程',start:'2026-09-16',end:'2026-09-17',done:false});
const edges:Dependency[]=[{id:'edge',source:{taskId:'a',day:0,side:'bottom'},target:{taskId:'c',day:0,side:'top'}}];

test('deleting a project keeps its tasks and dependencies but removes project membership',()=>{
  const result=deleteProjectContent([task('a',['p1']),task('b',['p1','p2']),task('c',['p2'])],edges,'p1',false);
  assert.deepEqual(result.tasks.map(item=>item.projectIds),[[],['p2'],['p2']]);
  assert.deepEqual(result.tasks[0].order,{});
  assert.deepEqual(result.edges,edges);
  assert.equal(result.unclassifiedCount,1);
});

test('cascade deletion removes project tasks and every dependency connected to them',()=>{
  const result=deleteProjectContent([task('a',['p1']),task('c',['p2'])],edges,'p1',true);
  assert.deepEqual(result.tasks.map(item=>item.id),['c']);
  assert.deepEqual(result.edges,[]);
  assert.equal(result.affectedCount,1);
});


test('project undo is bound to its document even when ids match',()=>{
  const project={id:'p1',name:'P1',color:'#123456'};
  const before={projects:[project],tasks:[task('a',['p1'])],edges:[],tracks:[]};
  const backup=projectDeletionBackup(before,'A',project,true,false);
  const other={...before,projects:[],tasks:[task('a',[])]};
  assert.equal(restoreDeletedProject(other,backup,'B'),other);
});

test('keeping tasks restores membership and ordering while retaining later edits and deletions',()=>{
  const project={id:'p1',name:'P1',color:'#123456'};
  const before={projects:[project],tasks:[task('a',['p1','p2']),task('removed',['p1'])],edges:[],tracks:[]};
  const backup=projectDeletionBackup(before,'A',project,false,false);
  const edited={...deleteProjectContent(before.tasks,[],'p1',false).tasks[0],projectIds:['p2','p3'],
    title:'Updated',start:'2026-10-01',end:'2026-10-04',done:true,memo:'Keep',order:{p2:8,p3:2}};
  const restored=restoreDeletedProject({...before,projects:[],tasks:[edited]},backup,'A');
  assert.deepEqual(restored.tasks,[{...edited,projectIds:['p1','p2','p3'],order:{...edited.order,p1:0}}]);
  assert.deepEqual(restored.projects,[project]);
});
