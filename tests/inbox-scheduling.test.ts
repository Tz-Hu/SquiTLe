import test from "node:test";
import assert from "node:assert/strict";
import type {Task} from "../lib/domain/schedule.ts";
import type {InboxItem} from "../lib/domain/inbox.ts";
import {expandEntries} from "../lib/domain/agenda.ts";
import {placeTodoOnRow,scheduleInboxAsTask} from "../lib/domain/inbox-scheduling.ts";
import {rowId} from "../lib/domain/rows.ts";

const existing:Task={id:"t1",title:"已有",start:"2026-12-01",end:"2026-12-03",projectIds:["p"],order:{p:0},done:false,type:"整理"};
const item:InboxItem={id:"i1",text:"补 Fig.3 误差棒",kind:"numbered",done:false,urgency:"high"};

test("a standalone todo becomes a one-day task on its own new track and leaves the inbox",()=>{
  const result=scheduleInboxAsTask([existing],[item,{...item,id:"i2",text:"keep"}],"i1","p","2026-12-10","论文")!;
  const created=result.tasks.find(task=>task.id==="i1")!;
  assert.deepEqual({title:created.title,start:created.start,end:created.end,projectIds:created.projectIds,type:created.type,urgency:created.urgency,todoKind:created.todoKind,done:created.done},
    {title:"补 Fig.3 误差棒",start:"2026-12-10",end:"2026-12-10",projectIds:["p"],type:"论文",urgency:"high",todoKind:"numbered",done:false});
  assert.notEqual(rowId(created),rowId(existing));
  assert.ok(created.order.p>existing.order.p);
  assert.deepEqual(result.inbox.map(entry=>entry.id),["i2"]);
});

test("projected or unknown items are not converted again",()=>{
  assert.equal(scheduleInboxAsTask([existing],[{...item,taskId:"t1"}],"i1","p","2026-12-10","论文"),null);
  assert.equal(scheduleInboxAsTask([existing],[item],"missing","p","2026-12-10","论文"),null);
  assert.equal(scheduleInboxAsTask([{...existing,id:"i1"}],[item],"i1","p","2026-12-10","论文"),null);
});

const other={...existing,id:"other",rowId:"track2",projectIds:["q"],order:{q:2}};
const series:Task={...existing,recurrence:{frequency:"weekly",exceptions:{"2026-12-08":{start:"2026-12-09",end:"2026-12-12"}}}};

test("dropping an existing task on another row preserves its duration",()=>{
  const [entry]=expandEntries([existing],existing.start,existing.end);
  const moved=placeTodoOnRow([existing,other],item,entry,"2026-12-10",{projectId:"q",target:other},"type",false,"unused")!;
  assert.deepEqual(moved.tasks[0],{...existing,start:"2026-12-10",end:"2026-12-12",projectIds:["q"],order:{q:2},rowId:"track2"});
});

test("same-track occurrence drop keeps the series and writes the original slot",()=>{
  const [entry]=expandEntries([series],"2026-12-09","2026-12-09");
  const moved=placeTodoOnRow([series],item,entry,"2026-12-10",{projectId:"p",target:series},"type",false,"unused")!;
  assert.equal(moved.detached,false);
  assert.equal(moved.tasks.length,1);
  assert.deepEqual(moved.tasks[0].recurrence?.exceptions,{"2026-12-08":{start:"2026-12-10",end:"2026-12-13"}});
});

test("cross-track drop detaches only the rescheduled occurrence at its current duration",()=>{
  const [entry]=expandEntries([series],"2026-12-09","2026-12-09");
  const result=placeTodoOnRow([series,other],item,entry,"2026-12-18",{projectId:"q",target:other},"type",false,"new")!;
  assert.equal(result.detached,true);
  assert.equal(result.tasks[0].recurrence?.exceptions?.["2026-12-08"],null);
  const independent=result.tasks[2];
  assert.deepEqual([independent.id,independent.recurrence,independent.start,independent.end,rowId(independent),independent.projectIds],
    ["new",undefined,"2026-12-18","2026-12-21","track2",["q"]]);
  assert.equal(placeTodoOnRow([series,other],item,entry,other.start,{projectId:"q",target:other},"type",false,"new"),null);
});

test("standalone row placement creates one day and honors overlap policy",()=>{
  const destination={projectId:"p",target:existing};
  assert.equal(placeTodoOnRow([existing],item,undefined,existing.start,destination,"工程",false,"unused"),null);
  const result=placeTodoOnRow([existing],item,undefined,"2026-12-10",destination,"工程",false,"unused")!;
  const added=result.tasks[1];
  assert.deepEqual([added.id,added.start,added.end,rowId(added),added.todoKind],[item.id,"2026-12-10","2026-12-10",existing.id,item.kind]);
});

test("dropping an occurrence into a new track of the same project detaches it",()=>{
  const [entry]=expandEntries([series],"2026-12-09","2026-12-09");
  const result=placeTodoOnRow([series],item,entry,"2026-12-10",{projectId:"p",newRow:{id:"new-track",before:series.id}},"工程",false,"new")!;
  assert.equal(result.detached,true);
  assert.equal(rowId(result.tasks[1]),"new-track");
  assert.deepEqual([result.tasks[1].start,result.tasks[1].end],["2026-12-10","2026-12-13"]);
  assert.ok(result.tasks[1].order.p<result.tasks[0].order.p);
});
