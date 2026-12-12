"use client";
import {useMemo} from "react";
import {format} from "date-fns";
import {zhCN, enUS} from "date-fns/locale";
import {useLocale} from "@/components/providers/locale-provider";
import {useEntryGestures} from "@/features/mobile/entry-gestures";
import {localDate} from "@/features/mobile/month-calendar";
import {useDragPager} from "@/features/mobile/use-drag-pager";
import {expandEntries, monthStart, monthWeeks, weekLanes, type AgendaEntry} from "@/lib/domain/agenda";
import {calendarShift} from "@/lib/domain/recurrence";
import type {Task} from "@/lib/domain/schedule";

export const MONTH_LANES = 3;

type Props = {
  tasks: Task[]; selected: string; today: string; weekStart: 0 | 1; hideDone: boolean;
  colorOf: (task: Task) => string;
  onPickDay: (date: string) => void; onStep: (direction: 1 | -1) => void;
  onOpen: (entry: AgendaEntry, element: HTMLElement) => void;
  onMenu: (entry: AgendaEntry, element: HTMLElement) => void;
};

type PageProps = Omit<Props, "onStep" | "selected"> & {anchor: string; selected: string | null; interactive: boolean};

/** One month: multi-day entries run as continuous bars, broken at week rows. Neighbour pages are inert previews. */
function MonthBarsPage({tasks, anchor, selected, today, weekStart, hideDone, colorOf, onPickDay, onOpen, onMenu, interactive}: PageProps) {
  const {t, language} = useLocale();
  const locale = language === "en" ? enUS : zhCN;
  const gestures = useEntryGestures<AgendaEntry>(entry => entry.key, {onOpen, onMenu});
  const month = anchor.slice(0, 7);
  const weeks = useMemo(() => monthWeeks(anchor, weekStart), [anchor, weekStart]);
  const layouts = useMemo(() => {
    const entries = expandEntries(tasks, weeks[0], calendarShift(weeks.at(-1)!, 6));
    return weeks.map(week => weekLanes(entries, week, MONTH_LANES, hideDone));
  }, [tasks, weeks, hideDone]);
  return <div className="m-monthbars-page" aria-hidden={interactive ? undefined : true} inert={!interactive}>
    {weeks.map((week, row) => {
      const {bars, hidden} = layouts[row];
      return <div key={week} className="m-monthbars-week" style={{"--m-lanes": MONTH_LANES} as React.CSSProperties}>
        {Array.from({length: 7}, (_, column) => {
          const date = calendarShift(week, column);
          return <button key={date} type="button" className="m-monthbars-day" data-outside={date.slice(0, 7) !== month || undefined}
            data-today={date === today || undefined} aria-current={date === selected ? "date" : undefined} style={{gridColumn: column + 1}}
            aria-label={format(localDate(date), language === "en" ? "EEEE, MMMM d" : "M月d日 EEEE", {locale})} onClick={() => onPickDay(date)}>
            <b>{Number(date.slice(8))}</b>
            {hidden[column] > 0 && <span className="m-monthbars-more">+{hidden[column]}</span>}
          </button>;
        })}
        {bars.map(({entry, from, to, lane, before, after}) => <button key={entry.key} type="button" className="m-monthbar"
          data-done={entry.task.done || undefined} data-before={before || undefined} data-after={after || undefined}
          aria-label={t("{0}，{1}，{2}", t(entry.task.title), entry.task.start, entry.task.end)}
          style={{gridColumn: `${from + 1} / ${to + 2}`, gridRow: lane + 2, "--task-color": colorOf(entry.task)} as React.CSSProperties}
          {...(interactive ? gestures(entry) : {})}>
          <span>{t(entry.task.title)}</span>
        </button>)}
      </div>;
    })}
  </div>;
}

/** Whole-month view with finger-following paging between months; vertical drags scroll the page. */
export function MonthBars({selected, onStep, ...rest}: Props) {
  const pager = useDragPager({onStep});
  const page = (anchor: string, current: boolean) => <MonthBarsPage key={current ? "current" : anchor} {...rest} anchor={anchor}
    selected={current ? selected : null} interactive={current}/>;
  return <div className="m-monthbars" data-settling={pager.settling || undefined} {...pager.handlers}>
    <div className="m-monthbars-track" style={{transform: `translateX(calc(-100% + ${pager.offset}px))`}}>
      {page(monthStart(selected, -1), false)}{page(selected, true)}{page(monthStart(selected, 1), false)}
    </div>
  </div>;
}
