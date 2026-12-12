import type {InboxItem} from "./inbox.ts";
import type {Task, TaskType} from "./schedule.ts";
import {moveEntry, type AgendaEntry} from "./agenda.ts";
import {calendarShift, changeOccurrence, dayDifference} from "./recurrence.ts";
import {canPlaceItem, insertItemRow, moveItem, rowId} from "./rows.ts";

function standaloneTask(item: InboxItem, projectId: string, date: string, type: TaskType, order: number): Task {
  return {id: item.id, title: item.text, projectIds: [projectId], order: {[projectId]: order}, type,
    start: date, end: date, done: item.done, urgency: item.urgency, todoKind: item.kind};
}

/**
 * Turns a standalone TodoList item into a one-day task on a new track at the end of a project,
 * removing the inbox item in the same change. Items already projected from a task are left alone:
 * converting them again would duplicate the task.
 */
export function scheduleInboxAsTask(tasks: Task[], inbox: InboxItem[], itemId: string, projectId: string, date: string, type: TaskType): {tasks: Task[]; inbox: InboxItem[]} | null {
  const item = inbox.find(entry => entry.id === itemId);
  if (!item || item.taskId || tasks.some(task => task.id === item.id)) return null;
  const task = standaloneTask(item, projectId, date, type, tasks.length);
  return {tasks: insertItemRow([...tasks, task], task.id, projectId, undefined, task.id), inbox: inbox.filter(entry => entry.id !== item.id)};
}

export type RowDestination = {projectId: string; target?: Task; newRow?: {id: string; before?: string}};

export function placeTodoOnRow(tasks: Task[], item: InboxItem, entry: AgendaEntry | undefined, date: string,
  {projectId, target, newRow}: RowDestination, type: TaskType, allowOverlap: boolean, detachedId: string) {
  let next: Task[], id: string;
  const sameTrack = !!entry && !newRow && !!target && rowId(target) === rowId(entry.task) && entry.task.projectIds.includes(projectId);
  const detached = !!entry?.slot && !sameTrack;
  if (entry?.slot && detached) {
    const {seriesId, slot} = entry;
    id = detachedId;
    next = tasks.flatMap(task => task.id === seriesId ? changeOccurrence(task, slot, "single", null, "") : [task]);
    next.push({...entry.task, id, recurrence: undefined, start: date, end: calendarShift(date, dayDifference(entry.task.start, entry.task.end))});
  } else if (entry) {
    id = entry.seriesId;
    next = moveEntry(tasks, entry, date);
  } else {
    if (item.taskId || tasks.some(task => task.id === item.id)) return null;
    id = item.id;
    next = [...tasks, standaloneTask(item, projectId, date, type, tasks.length)];
  }
  if (!sameTrack) next = newRow ? insertItemRow(next, id, projectId, newRow.before, newRow.id) : moveItem(next, id, projectId, target);
  return canPlaceItem(next, id, allowOverlap) ? {tasks: next, detached} : null;
}
