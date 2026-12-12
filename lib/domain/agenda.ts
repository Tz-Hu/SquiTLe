import type {Task} from "./schedule.ts";
import {calendarShift, changeOccurrence, dayDifference, occurrencesInRange} from "./recurrence.ts";

/** One dated appearance of a task; recurring series contribute one entry per occurrence. */
export type AgendaEntry = {key: string; seriesId: string; slot?: string; task: Task};
/** Where a day falls within an entry's span: a one-day entry, its first, an inner, or its last day. */
export type DayPosition = "single" | "start" | "middle" | "end";
/** An entry as listed under one day, with that day's 1-based index within the span. */
export type DayEntry = AgendaEntry & {position: DayPosition; day: number; span: number};
export type AgendaDay = {date: string; entries: DayEntry[]};

export const OVERDUE_LOOKBACK_DAYS = 366;

export const entryKey = (seriesId: string, slot?: string) => slot ? seriesId + "@" + slot : seriesId;

/** Tasks and occurrences whose span intersects [from, to]. */
export function expandEntries(tasks: Task[], from: string, to: string): AgendaEntry[] {
  return tasks.flatMap(task => task.recurrence
    ? occurrencesInRange(task, from, to).map(({scheduled, task: item}) => ({key: entryKey(task.id, scheduled), seriesId: task.id, slot: scheduled, task: item}))
    : task.start <= to && task.end >= from ? [{key: task.id, seriesId: task.id, task}] : []);
}

/** Unfinished work that ended before today. A recurring series reports only its latest missed occurrence. */
export function overdueEntries(tasks: Task[], today: string): AgendaEntry[] {
  const yesterday = calendarShift(today, -1);
  const result: AgendaEntry[] = [];
  for (const task of tasks) {
    if (!task.recurrence) {
      if (!task.done && task.end < today) result.push({key: task.id, seriesId: task.id, task});
      continue;
    }
    const missed = occurrencesInRange(task, calendarShift(today, -OVERDUE_LOOKBACK_DAYS), yesterday)
      .filter(item => !item.task.done && item.task.end < today);
    const latest = missed.at(-1);
    if (latest) result.push({key: entryKey(task.id, latest.scheduled), seriesId: task.id, slot: latest.scheduled, task: latest.task});
  }
  return result.sort((a, b) => a.task.end.localeCompare(b.task.end) || a.task.title.localeCompare(b.task.title));
}

export function dayPosition(task: Task, date: string): Pick<DayEntry, "position" | "day" | "span"> {
  const span = dayDifference(task.start, task.end) + 1, day = dayDifference(task.start, date) + 1;
  const position: DayPosition = span === 1 ? "single" : day === 1 ? "start" : day === span ? "end" : "middle";
  return {position, day, span};
}

/** Milestones first, then what is due that day, what is running through it, and what starts on it. */
const POSITION_RANK: Record<DayPosition, number> = {single: 1, end: 1, middle: 2, start: 3};
const byDayPriority = (a: DayEntry, b: DayEntry) =>
  Number(a.task.done) - Number(b.task.done)
  || (a.task.milestone ? 0 : POSITION_RANK[a.position]) - (b.task.milestone ? 0 : POSITION_RANK[b.position])
  || a.task.title.localeCompare(b.task.title);

/** Groups entries by day; an entry spanning several days is listed under every day it covers. */
export function agendaDays(entries: AgendaEntry[], from: string, count: number, hideDone = false): AgendaDay[] {
  const to = calendarShift(from, count - 1);
  const days = new Map<string, DayEntry[]>();
  for (let i = 0; i < count; i++) days.set(calendarShift(from, i), []);
  for (const entry of entries) {
    const {task} = entry;
    if (hideDone && task.done) continue;
    if (task.end < from || task.start > to) continue;
    for (let date = task.start < from ? from : task.start; date <= task.end && date <= to; date = calendarShift(date, 1))
      days.get(date)!.push({...entry, ...dayPosition(task, date)});
  }
  return [...days].map(([date, items]) => ({date, entries: items.sort(byDayPriority)}));
}

/** Overdue entries not already listed under a day, so reviewing a past day shows each task once. */
export function overdueNotListed(overdue: AgendaEntry[], days: AgendaDay[]): AgendaEntry[] {
  const listed = new Set(days.flatMap(day => day.entries.map(entry => entry.key)));
  return overdue.filter(entry => !listed.has(entry.key));
}

/** The overdue section starts collapsed once it would push the selected day below the fold. */
export const OVERDUE_EXPANDED_MAX = 3;

/** Per day in [from, from+count), the first project of each unfinished entry, distinct and in listing order, at most `limit`. */
/** Up to `limit` distinct group keys (project, work type, …) per day, in agenda order. */
export function dayGroups(entries: AgendaEntry[], from: string, count: number, limit = 3, keyOf = (task: Task) => task.projectIds[0] ?? ""): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const day of agendaDays(entries, from, count, true)) {
    const ids = [...new Set(day.entries.map(entry => keyOf(entry.task)))].slice(0, limit);
    if (ids.length) result.set(day.date, ids);
  }
  return result;
}

/** First day of the week containing `date`; weekStart 0 = Sunday, 1 = Monday. */
export function weekStartOf(date: string, weekStart: 0 | 1): string {
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  return calendarShift(date, -((weekday - weekStart + 7) % 7));
}

/** Moves one entry to start on `date`, keeping its length; an occurrence of a series moves alone. */
export function moveEntry(tasks: Task[], entry: AgendaEntry, date: string): Task[] {
  const days = dayDifference(entry.task.start, date);
  if (!days) return tasks;
  const start = date, end = calendarShift(entry.task.end, days);
  return tasks.flatMap(task => task.id !== entry.seriesId ? [task]
    : entry.slot && task.recurrence ? changeOccurrence(task, entry.slot, "single", {...entry.task, start, end}, "")
    : [{...task, start, end}]);
}

/** First day of the month `months` after the month of `date`. */
export function monthStart(date: string, months = 0): string {
  const index = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + months;
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String(index % 12 + 1).padStart(2, "0")}-01`;
}

/** Start dates of the calendar weeks that cover the month of `date`. */
export function monthWeeks(date: string, weekStart: 0 | 1): string[] {
  const first = monthStart(date), last = calendarShift(monthStart(date, 1), -1);
  const weeks: string[] = [];
  for (let week = weekStartOf(first, weekStart); week <= last; week = calendarShift(week, 7)) weeks.push(week);
  return weeks;
}

/** One entry drawn across columns [from, to] of a week row; `before`/`after` mark spans cut at the week edges. */
export type WeekBar = {entry: AgendaEntry; from: number; to: number; lane: number; before: boolean; after: boolean};
/** Bars that fit in `lanes` rows, and per column how many entries did not fit. */
export type WeekLayout = {bars: WeekBar[]; hidden: number[]};

/** Packs the entries of the week starting at `week` into lanes; earlier and longer entries claim the upper lanes. */
export function weekLanes(entries: AgendaEntry[], week: string, lanes: number, hideDone = false): WeekLayout {
  const end = calendarShift(week, 6);
  const items = entries
    .filter(({task}) => !(hideDone && task.done) && task.start <= end && task.end >= week)
    .map(entry => ({entry, from: Math.max(0, dayDifference(week, entry.task.start)), to: Math.min(6, dayDifference(week, entry.task.end))}))
    .sort((a, b) => Number(a.entry.task.done) - Number(b.entry.task.done) || a.from - b.from || (b.to - b.from) - (a.to - a.from) || a.entry.task.title.localeCompare(b.entry.task.title));
  const laneEnds: number[] = [];
  const bars: WeekBar[] = [];
  const hidden = Array<number>(7).fill(0);
  for (const item of items) {
    let lane = laneEnds.findIndex(last => last < item.from);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = item.to;
    if (lane < lanes) bars.push({...item, lane, before: item.entry.task.start < week, after: item.entry.task.end > end});
    else for (let column = item.from; column <= item.to; column++) hidden[column]++;
  }
  return {bars, hidden};
}

/** The Monday after the week containing `today` (a Monday `today` yields the following Monday). */
export const nextMonday = (today: string) => calendarShift(weekStartOf(today, 1), 7);
