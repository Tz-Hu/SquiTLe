import type {Task} from "./schedule.ts";

export type TaskPhase="未开始"|"进行中"|"已逾期"|"已完成";

/** Display phase derived from completion and dates; never persisted. */
export function taskPhase(task:Pick<Task,"done"|"start"|"end">,today:string):TaskPhase{
  if(task.done)return "已完成";
  if(task.end<today)return "已逾期";
  return task.start>today?"未开始":"进行中";
}
