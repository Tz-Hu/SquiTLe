"use client";
import {useEffect, useMemo, useRef, useState} from "react";
import {format} from "date-fns";
import {zhCN, enUS} from "date-fns/locale";
import {ChevronDown, Diamond, Repeat} from "lucide-react";
import {useSpanLabel} from "@/features/inbox/use-span-label";
import {useLocale} from "@/components/providers/locale-provider";
import {useEntryGestures} from "@/features/mobile/entry-gestures";
import {localDate} from "@/features/mobile/month-calendar";
import {agendaDays, expandEntries, overdueEntries, overdueNotListed, OVERDUE_EXPANDED_MAX, type AgendaEntry, type DayEntry} from "@/lib/domain/agenda";
import {calendarShift, dayDifference} from "@/lib/domain/recurrence";
import type {Task} from "@/lib/domain/schedule";

const PAGE_DAYS = 14;
const MAX_DAYS = 730;

type Props = {
  tasks: Task[]; today: string; selected: string; hideDone: boolean;
  colorOf: (task: Task) => string;
  /** The project shown as the row's trailing tag; undefined for unassigned entries. */
  projectOf: (task: Task) => {name: string; color: string} | undefined;
  onOpen: (entry: AgendaEntry, element: HTMLElement) => void;
  onMenu: (entry: AgendaEntry, element: HTMLElement) => void;
  onToggleDone: (entry: AgendaEntry, done: boolean) => void;
};

/** Days from `selected` onward, each listing every entry that runs through it; more days load as the list nears its end. */
export function AgendaView({tasks, today, selected, hideDone, colorOf, projectOf, onOpen, onMenu, onToggleDone}: Props) {
  const {t, language} = useLocale();
  const locale = language === "en" ? enUS : zhCN;
  const [span, setSpan] = useState(PAGE_DAYS);
  const [shownFor, setShownFor] = useState(selected);
  if (shownFor !== selected) {setShownFor(selected); setSpan(PAGE_DAYS);}
  const days = useMemo(() => agendaDays(expandEntries(tasks, selected, calendarShift(selected, span - 1)), selected, span, hideDone), [tasks, selected, span, hideDone]);
  const overdue = useMemo(() => selected === today ? overdueNotListed(overdueEntries(tasks, today), days) : [], [tasks, today, selected, days]);
  // null follows the default: expanded only while the section is short.
  const [overdueOpen, setOverdueOpen] = useState<boolean | null>(null);
  const overdueExpanded = overdueOpen ?? overdue.length <= OVERDUE_EXPANDED_MAX;
  const gestures = useEntryGestures<AgendaEntry>(entry => entry.key, {onOpen, onMenu});
  const spanLabel = useSpanLabel();
  const sentinel = useRef<HTMLDivElement>(null);
  const canLoad = span < MAX_DAYS;
  // Load only when the sentinel scrolls into view. A sentinel that stays visible (sparse days, short list)
  // must not chain pages, or one refresh runs all the way to MAX_DAYS.
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !canLoad || typeof IntersectionObserver === "undefined") return;
    let wasVisible: boolean | null = null;
    const observer = new IntersectionObserver(items => {
      const visible = items.some(item => item.isIntersecting);
      if (visible && wasVisible === false) setSpan(current => Math.min(MAX_DAYS, current + PAGE_DAYS));
      wasVisible = visible;
    }, {rootMargin: "320px 0px"});
    observer.observe(element);
    return () => observer.disconnect();
  }, [canLoad]);

  const dayLabel = (date: string) => {
    const label = format(localDate(date), language === "en" ? "EEE, MMM d" : "M月d日 EEE", {locale});
    if (date === today) return t("今天 · {0}", label);
    if (date === calendarShift(today, 1)) return t("明天 · {0}", label);
    if (date === calendarShift(today, -1)) return t("昨天 · {0}", label);
    return label;
  };

  const renderEntry = (entry: AgendaEntry | DayEntry) => {
    const {task} = entry;
    const lateDays = !task.done && task.end < today ? dayDifference(task.end, today) : 0;
    const title = t(task.title);
    const where = spanLabel(entry);
    const project = projectOf(task);
    return <li key={entry.key} className="m-entry" data-done={task.done || undefined} style={{"--task-color": colorOf(task)} as React.CSSProperties}>
      <label className="m-entry-check">
        <input type="checkbox" checked={task.done} aria-label={t("完成条目：{0}", title)} onChange={event => onToggleDone(entry, event.target.checked)}/>
      </label>
      <button type="button" className="m-entry-main" {...gestures(entry)}>
        <span className="m-entry-title">{task.milestone && <Diamond size={12} aria-hidden="true"/>}{title}</span>
        {/* Type, status and project each get their own visual slot instead of one dot-joined string. */}
        <span className="m-entry-meta">
          <span className="m-entry-type">{t(task.type)}</span>
          {lateDays > 0 ? <span className="m-entry-status" data-tone="overdue">{t("逾期 {0} 天", lateDays)}</span> : where && <span className="m-entry-status">{where}</span>}
          {entry.slot && <Repeat size={11} aria-label={t("重复")}/>}
        </span>
      </button>
      {project && <span className="m-entry-project" style={{"--project-color": project.color} as React.CSSProperties}>{t(project.name)}</span>}
    </li>;
  };

  const later = days.slice(1).filter(day => day.entries.length);
  return <div className="m-agenda">
    {overdue.length > 0 && <section className="m-section" data-tone="overdue">
      <h2><button type="button" className="m-section-toggle" aria-expanded={overdueExpanded} onClick={() => setOverdueOpen(!overdueExpanded)}>
        {t("已逾期 · {0}", overdue.length)}<ChevronDown size={14} aria-hidden="true"/>
      </button></h2>
      {overdueExpanded && <ul className="m-group">{overdue.map(renderEntry)}</ul>}
    </section>}
    <section className="m-section">
      <h2>{dayLabel(days[0].date)}</h2>
      {days[0].entries.length ? <ul className="m-group">{days[0].entries.map(renderEntry)}</ul> : <p className="m-group m-empty">{t("这天没有安排。")}</p>}
    </section>
    {later.map(day => <section key={day.date} className="m-section">
      <h2>{dayLabel(day.date)}</h2>
      <ul className="m-group">{day.entries.map(renderEntry)}</ul>
    </section>)}
    {canLoad ? <div ref={sentinel} className="m-more-wrap">
      <button type="button" className="m-more" onClick={() => setSpan(current => Math.min(MAX_DAYS, current + PAGE_DAYS))}>
        {t("显示到 {0}", format(localDate(calendarShift(selected, Math.min(MAX_DAYS, span + PAGE_DAYS) - 1)), language === "en" ? "MMM d" : "M月d日", {locale}))}
      </button>
    </div> : <p className="m-end">{t("已显示到 {0}", format(localDate(calendarShift(selected, span - 1)), language === "en" ? "MMM d, yyyy" : "yyyy年M月d日", {locale}))}</p>}
  </div>;
}
