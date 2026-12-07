import type {Task} from "../../lib/domain/schedule.ts";
import {rowId} from "../../lib/domain/rows.ts";
import type {Project,VisibleRow} from "./model";

type ProjectGroup = {project:Project; tasks:Task[]; rows:Task[][]};

export function buildProjectRows(group:ProjectGroup,projectCollapsed:boolean,collapsedTracks:ReadonlySet<string>):VisibleRow[] {
  const {project,tasks,rows}=group;
  if(!tasks.length)return [{kind:"empty",project}];
  if(projectCollapsed){
    const unfinished=tasks.filter(task=>task.status!=="已完成");
    return unfinished.length ? [{kind:"summary",project,tasks:unfinished}] : [{kind:"empty",project}];
  }
  const result:VisibleRow[]=rows.map(items=>{
    const task=items[0];
    if(collapsedTracks.has(rowId(task))){
      return {kind:"summary",project,trackTask:task,tasks:items.filter(item=>item.status!=="已完成")};
    }
    return {kind:"task",project,task,tasks:items};
  });
  return [...result,{kind:"add",project}];
}

export function trackTaskForRow(row?:VisibleRow) {
  return row?.kind==="task" ? row.task : row?.kind==="summary" ? row.trackTask : undefined;
}
