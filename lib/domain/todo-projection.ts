import {expandEntries, type AgendaEntry} from "./agenda.ts";
import {calendarShift, changeOccurrence} from "./recurrence.ts";
import type {InboxItem} from "./inbox";
import type {Dependency,Task} from "./schedule";

export const taskTodoId=(taskId:string)=>`timeline:${taskId}`;

export function projectTasksToTodo(tasks:Task[]):InboxItem[]{
  return tasks.map(task=>({
    id:taskTodoId(task.id),taskId:task.id,text:task.title,kind:task.todoKind??"checklist",
    done:task.done,urgency:task.urgency??"none",date:task.start,endDate:task.end,...(task.projectIds.length===0?{unclassified:true}:{}),
  }));
}

export function reconcileTodoList(tasks:Task[],edges:Dependency[],items:InboxItem[],editableIds = new Set(tasks.map(task=>task.id))){
  const projections=new Map(items.filter(item=>item.taskId).map(item=>[item.taskId!,item]));
  const removed=new Set(tasks.filter(task=>editableIds.has(task.id)&&!projections.has(task.id)).map(task=>task.id));
  const nextTasks=tasks.filter(task=>!removed.has(task.id)).map(task=>{
    if(!editableIds.has(task.id))return task;
    const item=projections.get(task.id)!;
    if (item.done === task.done && item.text === task.title && item.urgency === (task.urgency ?? "none") && item.kind === (task.todoKind ?? "checklist")) return task;
    return {...task,title:item.text,urgency:item.urgency,todoKind:item.kind,done:item.done};
  });
  return {
    tasks:nextTasks,
    edges:edges.filter(edge=>!removed.has(edge.source.taskId)&&!removed.has(edge.target.taskId)),
    inbox:items.filter(item=>!item.taskId).map(({taskId:_,endDate:__,...item})=>item),
  };
}

export function todoEntries(tasks: Task[], today: string): AgendaEntry[] {
  const from = calendarShift(today, -7), to = calendarShift(today, 30);
  return tasks.flatMap(task => task.recurrence ? expandEntries([task], from, to) : [{key: task.id, seriesId: task.id, task}]);
}

export type OccurrenceEntry = AgendaEntry & {slot: string};
export const isOccurrence = (entry: AgendaEntry): entry is OccurrenceEntry => entry.slot !== undefined;

export function indexOccurrences(...windows: AgendaEntry[][]) {
  return new Map(windows.flat().filter(isOccurrence).map(entry => [entry.key, entry]));
}

export function reconcileOccurrenceTodos(tasks: Task[], items: InboxItem[], lookup: ReadonlyMap<string, OccurrenceEntry>) {
  const seriesById = new Map(tasks.map(task => [task.id, task]));
  for (const item of items) {
    const entry = item.taskId && lookup.get(item.taskId);
    if (!entry) continue;
    const {task, slot, seriesId} = entry;
    if (task.title === item.text && task.done === item.done && (task.urgency ?? "none") === item.urgency && (task.todoKind ?? "checklist") === item.kind) continue;
    const series = seriesById.get(seriesId);
    if (series) {
      const edited = {...task, title: item.text, done: item.done};
      if ((task.urgency ?? "none") !== item.urgency) edited.urgency = item.urgency;
      if ((task.todoKind ?? "checklist") !== item.kind) edited.todoKind = item.kind;
      seriesById.set(seriesId, changeOccurrence(series, slot, "single", edited, "")[0]);
    }
  }
  return tasks.map(task => seriesById.get(task.id)!);
}
