import {test} from "node:test";
import assert from "node:assert/strict";
import {taskPhase} from "../lib/domain/task-phase.ts";

test("task phase derives from completion and dates",()=>{
  const task={done:false,start:"2026-12-08",end:"2026-12-10"};
  assert.equal(taskPhase(task,"2026-12-07"),"未开始");
  assert.equal(taskPhase(task,"2026-12-08"),"进行中");
  assert.equal(taskPhase(task,"2026-12-10"),"进行中");
  assert.equal(taskPhase(task,"2026-12-11"),"已逾期");
  assert.equal(taskPhase({...task,done:true},"2026-12-11"),"已完成");
  assert.equal(taskPhase({...task,done:true},"2026-12-07"),"已完成");
});
