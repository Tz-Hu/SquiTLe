import test from "node:test";
import assert from "node:assert/strict";
import type {Task} from "../lib/domain/schedule.ts";
import {agendaDays, dayPosition, dayGroups, expandEntries, monthStart, monthWeeks, moveEntry, nextMonday, overdueEntries, overdueNotListed, weekLanes, weekStartOf} from "../lib/domain/agenda.ts";

const task=(id:string,start:string,end=start,extra:Partial<Task>={}):Task=>({id,title:id,start,end,projectIds:["p"],order:{p:0},done:false,type:"整理",...extra});
const keys=(items:{key:string}[])=>items.map(item=>item.key);

test("expandEntries keeps intersecting tasks and expands recurring occurrences",()=>{
  const tasks=[task("past","2026-12-01","2026-12-03"),task("span","2026-12-05","2026-12-12"),task("later","2026-12-20"),
    task("weekly","2026-12-02","2026-12-02",{recurrence:{frequency:"weekly"}})];
  const entries=expandEntries(tasks,"2026-12-08","2026-12-14");
  assert.deepEqual(keys(entries),["span","weekly@2026-12-09"]);
  assert.equal(entries[1].seriesId,"weekly");
  assert.equal(entries[1].slot,"2026-12-09");
  assert.equal(entries[1].task.start,"2026-12-09");
});

test("a spanning entry is listed under every day it covers, with its position in the span",()=>{
  const entries=expandEntries([task("running","2026-12-01","2026-12-11"),task("today","2026-12-10"),task("tomorrow","2026-12-11","2026-12-13"),
    task("milestone","2026-12-12","2026-12-12",{milestone:true})],"2026-12-10","2026-12-16");
  const days=agendaDays(entries,"2026-12-10",7);
  assert.equal(days.length,7);
  assert.deepEqual(days.map(day=>keys(day.entries)),[["today","running"],["running","tomorrow"],["milestone","tomorrow"],["tomorrow"],[],[],[]]);
  assert.deepEqual(days[0].entries.map(({position,day,span})=>[position,day,span]),[["single",1,1],["middle",10,11]]);
  assert.deepEqual(days[1].entries.map(entry=>entry.position),["end","start"]);
  assert.deepEqual(days[3].entries.map(({position,day,span})=>[position,day,span]),[["end",3,3]]);
});

test("within a day: milestones, then due, running and starting entries, then by title",()=>{
  const entries=expandEntries([task("starts","2026-12-10","2026-12-12"),task("b-running","2026-12-09","2026-12-11"),task("a-running","2026-12-08","2026-12-12"),
    task("due","2026-12-08","2026-12-10"),task("single","2026-12-10"),task("ms","2026-12-10","2026-12-10",{milestone:true}),task("done","2026-12-10","2026-12-10",{done:true})],"2026-12-10","2026-12-10");
  assert.deepEqual(keys(agendaDays(entries,"2026-12-10",1)[0].entries),["ms","due","single","a-running","b-running","starts","done"]);
});

test("day position covers single, start, middle and end days",()=>{
  assert.deepEqual(dayPosition(task("x","2026-12-10"),"2026-12-10"),{position:"single",day:1,span:1});
  const span=task("y","2026-12-10","2026-12-13");
  assert.deepEqual(["2026-12-10","2026-12-11","2026-12-13"].map(date=>dayPosition(span,date).position),["start","middle","end"]);
});

test("completed entries sort last and can be hidden",()=>{
  const entries=expandEntries([task("done","2026-12-10","2026-12-10",{done:true}),task("open","2026-12-10")],"2026-12-10","2026-12-10");
  assert.deepEqual(keys(agendaDays(entries,"2026-12-10",1)[0].entries),["open","done"]);
  assert.deepEqual(keys(agendaDays(entries,"2026-12-10",1,true)[0].entries),["open"]);
});

test("overdue lists unfinished past work and only the latest missed occurrence of a series",()=>{
  const tasks=[task("late","2026-12-01","2026-12-05"),task("finished","2026-12-01","2026-12-05",{done:true}),task("ends-today","2026-12-08","2026-12-10"),
    task("daily","2026-12-01","2026-12-01",{recurrence:{frequency:"daily",exceptions:{"2026-12-09":{done:true}}}})];
  const overdue=overdueEntries(tasks,"2026-12-10");
  assert.deepEqual(keys(overdue),["late","daily@2026-12-08"]);
  assert.equal(overdue[1].slot,"2026-12-08");
  assert.deepEqual(keys(overdueEntries([task("daily","2026-12-01","2026-12-01",{recurrence:{frequency:"daily",until:"2026-12-02"},done:true})],"2026-12-10")),[]);
});

test("day projects list distinct projects of unfinished entries on every covered day",()=>{
  const entries=expandEntries([task("a","2026-12-06","2026-12-08"),task("b","2026-12-11","2026-12-11",{done:true}),task("c","2026-12-08","2026-12-08",{projectIds:["q"]}),
    task("d","2026-12-08","2026-12-08"),task("e","2026-12-08","2026-12-08",{projectIds:["r"]}),task("f","2026-12-08","2026-12-08",{projectIds:["s"]})],"2026-12-07","2026-12-13");
  const result=dayGroups(entries,"2026-12-07",7);
  assert.deepEqual([...result.keys()],["2026-12-07","2026-12-08"]);
  assert.deepEqual(result.get("2026-12-07"),["p"]);
  assert.equal(result.get("2026-12-08")!.length,3);
  assert.deepEqual(new Set(result.get("2026-12-08")).size,3);
});

test("month weeks cover the whole month, including a December that ends the year",()=>{
  assert.deepEqual(monthStart("2026-12-09"),"2026-12-01");
  assert.deepEqual(monthStart("2026-12-09",1),"2027-01-01");
  assert.deepEqual(monthStart("2026-01-31",-1),"2025-12-01");
  assert.deepEqual(monthWeeks("2026-12-09",1),["2026-11-30","2026-12-07","2026-12-14","2026-12-21","2026-12-28"]);
  assert.deepEqual(monthWeeks("2026-02-10",0),["2026-02-01","2026-02-08","2026-02-15","2026-02-22"]);
  assert.equal(monthWeeks("2026-08-01",1).length,6);
});

test("week lanes break spans at week edges and count entries beyond the lane limit",()=>{
  const week="2026-12-07";
  const entries=expandEntries([task("long","2026-12-01","2026-12-09"),task("next","2026-12-10","2026-12-20"),task("short","2026-12-08","2026-12-08"),
    task("mid","2026-12-08","2026-12-10"),task("extra","2026-12-08","2026-12-09"),task("done","2026-12-07","2026-12-07",{done:true})],week,"2026-12-13");
  const {bars,hidden}=weekLanes(entries,week,3);
  const bar=(key:string)=>bars.find(item=>item.entry.key===key);
  assert.deepEqual(bar("long"),{...bar("long")!,from:0,to:2,lane:0,before:true,after:false});
  assert.deepEqual([bar("next")!.from,bar("next")!.to,bar("next")!.lane,bar("next")!.before,bar("next")!.after],[3,6,0,false,true]);
  assert.deepEqual([bar("mid")!.lane,bar("extra")!.lane],[1,2]);
  assert.equal(bar("short"),undefined);
  assert.equal(bar("done"),undefined);
  assert.deepEqual(hidden,[1,1,0,0,0,0,0]);
  assert.deepEqual(weekLanes(entries,week,3,true).hidden,[0,1,0,0,0,0,0]);
});

test("week start honours Monday and Sunday weeks",()=>{
  assert.equal(weekStartOf("2026-12-10",1),"2026-12-07");
  assert.equal(weekStartOf("2026-12-07",1),"2026-12-07");
  assert.equal(weekStartOf("2026-12-13",1),"2026-12-07");
  assert.equal(weekStartOf("2026-12-10",0),"2026-12-06");
  assert.equal(weekStartOf("2026-12-06",0),"2026-12-06");
  assert.equal(nextMonday("2026-12-09"),"2026-12-14");
  assert.equal(nextMonday("2026-12-07"),"2026-12-14");
  assert.equal(nextMonday("2026-12-13"),"2026-12-14");
});

test("an overdue task listed under the selected past day is not repeated in the overdue section",()=>{
  const tasks=[task("late","2026-12-06","2026-12-08"),task("older","2026-12-01","2026-12-02"),
    task("daily","2026-12-01","2026-12-01",{recurrence:{frequency:"daily"}})];
  const overdue=overdueEntries(tasks,"2026-12-09");
  assert.deepEqual(keys(overdue),["older","daily@2026-12-08","late"]);
  const pastDay=agendaDays(expandEntries(tasks,"2026-12-08","2026-12-21"),"2026-12-08",14);
  assert.deepEqual(keys(overdueNotListed(overdue,pastDay)),["older"]);
  const today=agendaDays(expandEntries(tasks,"2026-12-09","2026-12-22"),"2026-12-09",14);
  assert.deepEqual(keys(overdueNotListed(overdue,today)),["older","daily@2026-12-08","late"]);
});

test("moving an entry keeps its length and moves a single occurrence only",()=>{
  const tasks=[task("span","2026-12-01","2026-12-03"),task("weekly","2026-12-02","2026-12-02",{recurrence:{frequency:"weekly"}}),task("other","2026-12-05")];
  const moved=moveEntry(tasks,expandEntries(tasks,"2026-12-01","2026-12-01")[0],"2026-12-10");
  assert.deepEqual([moved[0].start,moved[0].end],["2026-12-10","2026-12-12"]);
  assert.equal(moved[2],tasks[2]);
  const occurrence=expandEntries(tasks,"2026-12-09","2026-12-09").find(entry=>entry.seriesId==="weekly")!;
  const series=moveEntry(tasks,occurrence,"2026-12-11");
  assert.equal(series.length,3);
  assert.deepEqual(keys(expandEntries(series,"2026-12-08","2026-12-17").filter(entry=>entry.seriesId==="weekly")).sort(),["weekly@2026-12-09","weekly@2026-12-16"]);
  const shifted=expandEntries(series,"2026-12-11","2026-12-11").find(entry=>entry.seriesId==="weekly")!;
  assert.deepEqual([shifted.slot,shifted.task.start],["2026-12-09","2026-12-11"]);
  assert.equal(moveEntry(tasks,occurrence,"2026-12-09"),tasks);
});
