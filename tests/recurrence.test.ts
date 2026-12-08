import test from "node:test";
import assert from "node:assert/strict";
import type {Task} from "../lib/domain/schedule.ts";
import {changeOccurrence, occurrencesInRange, schedulesOverlap, seriesOverlapsItself, nextOccurrenceDate, frequencyLabels, type Frequency} from "../lib/domain/recurrence.ts";
import {createBackup,parseBackup} from "../lib/persistence/persistence.ts";

const training:Task={id:"training",title:"田径训练",start:"2026-12-09",end:"2026-12-09",projectIds:["sport"],order:{sport:0},status:"未开始",type:"训练",recurrence:{frequency:"weekly"}};
const slots=(tasks:Task[],from="2026-12-01",to="2027-01-01")=>tasks.flatMap(task=>occurrencesInRange(task,from,to).map(x=>x.task.start)).sort();

test("weekly dates are inclusive, calendar-based, and expand in distant windows",()=>{
  assert.deepEqual(slots([training]),["2026-12-09","2026-12-16","2026-12-23","2026-12-30"]);
  assert.equal(slots([training],"2036-12-01","2036-12-31").length,5);
  assert.deepEqual(slots([{...training,recurrence:{frequency:"weekly",until:"2026-12-16"}}]),["2026-12-09","2026-12-16"]);
  assert.equal(slots([{...training,end:"2026-12-11"}],"2026-12-17","2026-12-17")[0],"2026-12-16");
});
test("editing one date preserves its original identity, including outside the window and after reload",()=>{
  const [series]=changeOccurrence(training,"2026-12-16","single",{...training,start:"2027-03-04",end:"2027-03-04",status:"已完成"},"unused");
  const state=parseBackup(JSON.stringify(createBackup({projects:[],tasks:[series],edges:[],tracks:[]})));
  const saved=state.tasks[0] as Task;
  assert.deepEqual(slots([saved]),["2026-12-09","2026-12-23","2026-12-30"]);
  const [moved]=occurrencesInRange(saved,"2027-03-04","2027-03-04");
  assert.equal(moved.scheduled,"2026-12-16");
  assert.equal(moved.task.status,"已完成");
  assert.deepEqual(occurrencesInRange(changeOccurrence(saved,moved.scheduled,"single",null,"unused")[0],"2027-03-04","2027-03-04"),[]);
});
test("rescheduling a series from one week preserves the past and future skipped weeks",()=>{
  const [skipped]=changeOccurrence(training,"2026-12-23","single",null,"unused");
  const result=changeOccurrence(skipped,"2026-12-16","future",{...skipped,start:"2026-12-17",end:"2026-12-17"},"next");
  assert.deepEqual(slots(result),["2026-12-09","2026-12-17","2026-12-31"]);
  assert.equal(result[1].rowId,"training");
  assert.deepEqual(slots(changeOccurrence(skipped,"2026-12-16","future",null,"unused")),["2026-12-09"]);
  assert.deepEqual(changeOccurrence(training,training.start,"future",null,"unused"),[]);
});
test("opening an occurrence without changing it keeps the original series",()=>{
  const [item]=occurrencesInRange(training,"2026-12-16","2026-12-16");
  for(const scope of ["single","future"] as const)assert.equal(changeOccurrence(training,item.scheduled,scope,item.task,"unused")[0],training);
});
test("future deletion uses the original weekly slot and preserves completed history after reload",()=>{
  const [completed]=changeOccurrence(training,training.start,"single",{...training,status:"已完成"},"");
  const [moved]=changeOccurrence(completed,"2026-12-16","single",{...training,start:"2026-12-24",end:"2026-12-24"},"");
  const [selected]=occurrencesInRange(moved,"2026-12-24","2026-12-24");
  const remaining=changeOccurrence(moved,selected.scheduled,"future",null,"");
  const saved=parseBackup(JSON.stringify(createBackup({projects:[],tasks:remaining,edges:[],tracks:[]}))).tasks as Task[];
  assert.deepEqual(slots(saved),[training.start]);
  assert.equal(occurrencesInRange(saved[0],training.start,training.start)[0].task.status,"已完成");
  assert.deepEqual(slots(saved,"2036-12-01","2036-12-31"),[]);
});
test("track overlap respects later weeks, exceptions, moved sessions, and finite series",()=>{
  const thursday={...training,id:"b",start:"2027-01-07",end:"2027-01-07"};
  assert.equal(schedulesOverlap(training,thursday),false);
  assert.equal(schedulesOverlap({...training,end:"2026-12-10"},thursday),true);
  const wed={...thursday,start:"2027-01-06",end:"2027-01-06",recurrence:undefined};
  assert.equal(schedulesOverlap(training,wed),true);
  const [moved]=changeOccurrence(training,wed.start,"single",{...training,start:thursday.start,end:thursday.end},"unused");
  assert.equal(schedulesOverlap(moved,wed),false);
  assert.equal(schedulesOverlap(moved,thursday),true);
  assert.equal(schedulesOverlap({...training,recurrence:{frequency:"weekly",until:"2026-12-31"}},wed),false);
});

test("moving onto another training session respects same-track overlap",()=>{
  const [collision]=changeOccurrence(training,"2026-12-16","single",{...training,start:"2026-12-23",end:"2026-12-23"},"");
  assert.ok(seriesOverlapsItself(collision));
  const [freed]=changeOccurrence(collision,"2026-12-23","single",null,"");
  assert.equal(seriesOverlapsItself(freed),false);
  assert.equal(seriesOverlapsItself({...training,end:"2026-12-16"}),true);
});

function repeating(frequency:Frequency, start:string, until?:string):Task {
  return {...training,start,end:start,recurrence:{frequency,until}};
}

test("all five modes agree on preview, calendar slots, inclusive cutoff, and persisted data",()=>{
  const next:Record<Frequency,string> = {daily:"2026-12-10",everyTwoDays:"2026-12-11",weekly:"2026-12-16",biweekly:"2026-12-23",monthly:"2027-01-09"};
  for(const frequency of Object.keys(frequencyLabels) as Frequency[]){
    const task=repeating(frequency,training.start,next[frequency]);
    assert.equal(nextOccurrenceDate(task.start,task.recurrence!),next[frequency]);
    const saved=parseBackup(JSON.stringify(createBackup({projects:[],tasks:[task],edges:[],tracks:[]}))).tasks as Task[];
    assert.deepEqual(slots(saved,task.start,"2027-02-01"),[task.start,next[frequency]]);
  }
});

test("monthly anchors survive short months, leap years and a future edit in February",()=>{
  const task=repeating("monthly","2028-01-31");
  assert.deepEqual(slots([task],"2028-01-01","2028-04-30"),["2028-01-31","2028-02-29","2028-03-31","2028-04-30"]);
  const [feb]=occurrencesInRange(task,"2028-02-01","2028-02-29");
  assert.equal(nextOccurrenceDate(feb.task.start,feb.task.recurrence!), "2028-03-31");
  const parts=changeOccurrence(task,feb.scheduled,"future",{...feb.task,title:"spring"},"spring");
  assert.deepEqual(slots(parts,"2028-01-01","2028-04-30"),slots([task],"2028-01-01","2028-04-30"));
  assert.deepEqual(slots([task],"2100-02-01","2100-03-31"),["2100-02-28","2100-03-31"]);
  assert.equal(nextOccurrenceDate("9999-12-31",{frequency:"monthly"}),undefined);
});

test("changing only the frequency splits the series and maps a skipped slot by occurrence number",()=>{
  const seed=repeating("weekly","2027-01-01");
  const [skipped]=changeOccurrence(seed,"2027-01-22","single",null,"");
  const [second]=occurrencesInRange(skipped,"2027-01-08","2027-01-08");
  const parts=changeOccurrence(skipped,second.scheduled,"future",{...second.task,recurrence:{frequency:"everyTwoDays"}},"second");
  assert.deepEqual(slots(parts,"2027-01-01","2027-01-14"),["2027-01-01","2027-01-08","2027-01-10","2027-01-14"]);
});

test("mixed cadences use actual occurrence dates for overlap, including exceptional months",()=>{
  const lastDay=repeating("monthly","2026-01-31","2026-04-30");
  assert.equal(schedulesOverlap(lastDay,repeating("monthly","2026-01-30","2026-04-30")),true);
  const [skipFeb]=changeOccurrence(lastDay,"2026-02-28","single",null,"");
  assert.equal(schedulesOverlap(skipFeb,repeating("monthly","2026-01-30","2026-03-31")),false);
  assert.equal(schedulesOverlap(repeating("everyTwoDays","2026-12-09"),repeating("biweekly","2026-12-10")),false);
  assert.equal(schedulesOverlap(repeating("weekly","2026-12-09"),repeating("everyTwoDays","2026-12-10")),true);
  assert.equal(seriesOverlapsItself({...lastDay,end:"2026-02-28"}),true);
  assert.equal(seriesOverlapsItself({...lastDay,end:"2026-02-27"}),false);
});

test("canceling recurrence from a later occurrence supports stopping all repeats or only future repeats",()=>{
  const [second]=occurrencesInRange(training,"2026-12-16","2026-12-16");
  const allStopped=changeOccurrence(training,second.scheduled,"all",{...second.task,recurrence:undefined},"unused");
  assert.equal(allStopped.length,1);
  assert.equal(allStopped[0].id,training.id);
  assert.equal(allStopped[0].start,"2026-12-16");
  assert.equal(allStopped[0].recurrence,undefined);

  const futureStopped=changeOccurrence(training,second.scheduled,"future",{...second.task,recurrence:undefined},"single-next");
  assert.equal(futureStopped.length,2);
  assert.deepEqual(slots([futureStopped[0]]),["2026-12-09"]);
  assert.equal(futureStopped[1].start,"2026-12-16");
  assert.equal(futureStopped[1].recurrence,undefined);
});
