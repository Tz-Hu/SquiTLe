import type {Task} from "./schedule.ts";

type OccurrenceFields = Pick<Task, "start" | "end" | "title" | "status" | "type" | "memo" | "milestone" | "outputs" | "urgency" | "todoKind">;
type Exception = Partial<OccurrenceFields> | null;
export const frequencyLabels = {
  daily: "每天", everyTwoDays: "每 2 天", weekly: "每周", biweekly: "每 2 周", monthly: "每月",
} as const;
export type Frequency = keyof typeof frequencyLabels;
export type RecurrenceRule = {frequency: Frequency; monthDay?: number; until?: string; exceptions?: Record<string, Exception>};
export type OccurrenceScope = "single" | "future" | "all";
export type Occurrence = {scheduled: string; task: Task};

const DAY = 86_400_000;
const day = (iso: string) => Date.parse(iso + "T00:00:00Z") / DAY;
const date = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
export const calendarShift = (iso: string, days: number) => date(day(iso) + days);
export const dayDifference = (from: string, to: string) => day(to) - day(from);

const MAX_DAY = day("9999-12-31");
const periods = {daily:1, everyTwoDays:2, weekly:7, biweekly:14} as const;

function monthIndex(n: number) {
  const value = new Date(n * DAY);
  return value.getUTCFullYear() * 12 + value.getUTCMonth();
}

// Index directly into the requested window. Monthly slots always refer back to
// the original day, so Jan 31 → Feb 28 → Mar 31 never drifts to the 28th.
function pattern(start: string, rule: RecurrenceRule) {
  const base = day(start);
  if (rule.frequency !== "monthly") {
    const period = periods[rule.frequency];
    return {
      at: (index: number) => base + index * period,
      first: (n: number) => Math.max(0, Math.ceil((n - base) / period)),
    };
  }
  const month = monthIndex(base);
  const target = rule.monthDay ?? Number(start.slice(8));
  const at = (index: number) => {
    if (!index) return base;
    const m = month + index;
    const year = Math.floor(m / 12);
    const last = Date.UTC(year, m % 12 + 1, 0) / DAY;
    return last - Math.max(0, new Date(last * DAY).getUTCDate() - target);
  };
  return {at, first: (n: number) => {
    if (n <= base) return 0;
    const i = monthIndex(n) - month;
    return at(i) < n ? i + 1 : i;
  }};
}

function* regularDates(series: Task, from: number, to: number) {
  const rule = series.recurrence!;
  const grid = pattern(series.start, rule);
  const end = Math.min(to, rule.until ? day(rule.until) : MAX_DAY, MAX_DAY);
  for (let i = grid.first(from), n = grid.at(i); n <= end; n = grid.at(++i)) {
    if (!rule.exceptions || !Object.hasOwn(rule.exceptions, date(n))) yield n;
  }
}

export function nextOccurrenceDate(start: string, rule: RecurrenceRule): string | undefined {
  const n = pattern(start, rule).at(1);
  return n <= MAX_DAY && (!rule.until || n <= day(rule.until)) ? date(n) : undefined;
}

function instance(series: Task, scheduled: string): Task {
  const rule = series.recurrence;
  const recurrence = rule?.frequency === "monthly" ? {...rule, monthDay:rule.monthDay ?? Number(series.start.slice(8))} : rule;
  return {...series, recurrence, start: scheduled, end: date(Math.min(MAX_DAY,day(scheduled) + dayDifference(series.start, series.end)))};
}

function inSeries(series: Task, scheduled: string) {
  const rule = series.recurrence;
  if (!rule || scheduled < series.start || (rule.until && scheduled > rule.until)) return false;
  const grid = pattern(series.start, rule);
  const n = day(scheduled);
  return grid.at(grid.first(n)) === n;
}

export function occurrencesInRange(series: Task, from: string, to: string): Occurrence[] {
  const rule = series.recurrence;
  if (!rule || from > to) return [];
  const exceptions = rule.exceptions ?? {};
  const result: Occurrence[] = [];
  const length = dayDifference(series.start, series.end);
  for (const n of regularDates(series, day(from) - length, day(to))) {
    const scheduled = date(n);
    result.push({scheduled, task: instance(series, scheduled)});
  }
  // An exception can move into the window from arbitrarily far outside it.
  for (const [scheduled, patch] of Object.entries(exceptions)) {
    if (!patch || !inSeries(series, scheduled)) continue;
    const task = {...instance(series, scheduled), ...patch};
    if (task.start <= to && task.end >= from) result.push({scheduled, task});
  }
  return result.sort((a, b) => a.task.start.localeCompare(b.task.start) || a.scheduled.localeCompare(b.scheduled));
}

function editPatch(base: Task, edited: Task): Partial<OccurrenceFields> {
  const keys = ["start","end","title","status","type","memo","milestone","outputs","urgency","todoKind"] as const;
  const patch: Partial<OccurrenceFields> = Object.fromEntries(keys.filter(key => key === "outputs"
    ? JSON.stringify(base.outputs ?? []) !== JSON.stringify(edited.outputs ?? [])
    : base[key] !== edited[key]).map(key => [key, edited[key]]));
  if (patch.start || patch.end) { patch.start = edited.start; patch.end = edited.end; }
  return patch;
}

// A future edit splits the series at the original slot, including when that slot was rescheduled.
export function changeOccurrence(series: Task, scheduled: string, scope: OccurrenceScope, edited: Task | null, newId: string): Task[] {
  const rule = series.recurrence;
  if (!rule || !inSeries(series, scheduled)) return [series];
  const exceptions = {...rule.exceptions};
  const previous = {...instance(series, scheduled), ...exceptions[scheduled]};
  if (edited && !Object.keys(editPatch(previous, edited)).length &&
      (scope === "single" || (edited.recurrence && edited.recurrence.frequency === rule.frequency && edited.recurrence.until === rule.until))) return [series];
  if (scope === "single") {
    const patch = edited && editPatch(instance(series, scheduled), edited);
    if (patch && !Object.keys(patch).length) delete exceptions[scheduled];
    else exceptions[scheduled] = patch;
    return [{...series, recurrence: {...rule, exceptions}}];
  }
  if (scope === "all") {
    if (!edited) return [];
    if (!edited.recurrence) {
      return [{...edited, id: series.id, rowId: series.rowId ?? series.id, recurrence: undefined}];
    }
    const {frequency, until} = edited.recurrence;
    const recurrence: RecurrenceRule = {frequency, until};
    if (frequency === "monthly" && rule.frequency === "monthly" && scheduled === edited.start) {
      recurrence.monthDay = rule.monthDay ?? Number(series.start.slice(8));
    }
    return [{...edited, id: series.id, rowId: series.rowId ?? series.id, recurrence}];
  }
  const first = scheduled === series.start;
  const earlier = Object.fromEntries(Object.entries(exceptions).filter(([slot]) => slot < scheduled));
  const past: Task[] = first ? [] : [{...series, recurrence: {...rule, until: calendarShift(scheduled, -1), exceptions: earlier}}];
  if (!edited) return past;
  let recurrence: RecurrenceRule | undefined;
  if (edited.recurrence) {
    const {frequency, until} = edited.recurrence;
    recurrence = {frequency, until};
    if (frequency === "monthly" && rule.frequency === "monthly" && scheduled === edited.start) {
      recurrence.monthDay = rule.monthDay ?? Number(series.start.slice(8));
    }
    const oldGrid = pattern(series.start,rule), newGrid = pattern(edited.start,recurrence);
    const splitIndex = oldGrid.first(day(scheduled));
    const mapped: Record<string, Exception> = {};
    for (const [slot, patch] of Object.entries(exceptions)) {
      if (slot <= scheduled || !inSeries(series,slot)) continue;
      const n = newGrid.at(oldGrid.first(day(slot)) - splitIndex);
      if (n <= MAX_DAY && (!until || n <= day(until))) mapped[date(n)] = patch;
    }
    recurrence.exceptions = mapped;
  }
  return [...past, {...edited, id: first ? series.id : newId, rowId: series.rowId ?? series.id, recurrence}];
}

function regularOverlaps(task: Task, from: string, to: string) {
  if (!task.recurrence) return task.start <= to && task.end >= from;
  return !regularDates(task, day(from) - dayDifference(task.start, task.end), day(to)).next().done;
}

function changedInstances(task: Task) {
  return Object.entries(task.recurrence?.exceptions ?? {}).flatMap(([slot, patch]) =>
    patch && inSeries(task,slot) ? [{...instance(task,slot), ...patch}] : []);
}

export function schedulesOverlap(a: Task, b: Task): boolean {
  const aChanged = changedInstances(a).filter(item=>!item.milestone);
  const bChanged = changedInstances(b).filter(item=>!item.milestone);
  if (aChanged.some(x=>bChanged.some(y=>x.start<=y.end && x.end>=y.start))) return true;
  if (!a.milestone && bChanged.some(x=>regularOverlaps(a,x.start,x.end))) return true;
  if (!b.milestone && aChanged.some(x=>regularOverlaps(b,x.start,x.end))) return true;
  if (a.milestone || b.milestone) return false;
  if (!a.recurrence) return regularOverlaps(b,a.start,a.end);
  if (!b.recurrence) return regularOverlaps(a,b.start,b.end);

  // Iterate the less frequent series. After the last exception the relative
  // phase repeats in 14 days, or in two Gregorian 400-year cycles for months
  // paired with a 2- or 14-day period (one cycle contains an odd number of days).
  const gap = (rule: RecurrenceRule) => rule.frequency === "monthly" ? 28 : periods[rule.frequency];
  const [outer, inner] = gap(a.recurrence) >= gap(b.recurrence) ? [a,b] : [b,a];
  const duration = dayDifference(outer.start,outer.end);
  const innerDuration = dayDifference(inner.start,inner.end);
  const first = Math.max(day(outer.start),day(inner.start)-duration);
  const cycleStart = Math.max(day(a.start),day(b.start));
  const cycle = outer.recurrence!.frequency === "monthly" ? 292194 : 14;
  const lastException = (task: Task) => Object.keys(task.recurrence?.exceptions ?? {}).reduce((max,slot)=>Math.max(max,day(slot)), -Infinity);
  const end = Math.min(day(inner.recurrence?.until ?? "9999-12-31")+innerDuration,
    Math.max(cycleStart+innerDuration,lastException(outer),lastException(inner)+innerDuration)+cycle);
  for (const n of regularDates(outer,first,end)) {
    if (regularOverlaps(inner,date(n),date(Math.min(n+duration,MAX_DAY)))) return true;
  }
  return false;
}

export function seriesOverlapsItself(series: Task) {
  const rule = series.recurrence;
  if (!rule) return false;
  const changed = changedInstances(series).filter(item=>!item.milestone).sort((a,b)=>a.start.localeCompare(b.start));
  let lastEnd = "";
  for (const item of changed) {
    if (item.start <= lastEnd || (!series.milestone && regularOverlaps(series,item.start,item.end))) return true;
    lastEnd = item.end;
  }
  const duration = dayDifference(series.start,series.end);
  const frequency = rule.frequency;
  const monthly = frequency === "monthly";
  if (series.milestone || duration < (monthly ? 28 : periods[frequency])) return false;
  const lastException = Object.keys(rule.exceptions ?? {}).reduce((max,slot)=>Math.max(max,day(slot)),day(series.start));
  const limit = lastException + (monthly ? 146097+31 : 2*periods[frequency]);
  let previous = -Infinity;
  for (const n of regularDates(series,day(series.start),limit)) {
    if (n-previous<=duration) return true;
    previous = n;
  }
  return false;
}
