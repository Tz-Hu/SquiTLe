"use client";
import {useRef} from "react";
import {format} from "date-fns";
import {zhCN, enUS} from "date-fns/locale";
import {ChevronDown} from "lucide-react";
import {useLocale} from "@/components/providers/locale-provider";
import {monthStart, monthWeeks, weekStartOf} from "@/lib/domain/agenda";
import {calendarShift} from "@/lib/domain/recurrence";
import {useDragPager} from "@/features/mobile/use-drag-pager";

const SWIPE_DISTANCE = 48;

export const localDate = (date: string) => new Date(date + "T00:00:00");

/** Weekday initials in display order for the given week start. */
export function WeekdayRow({weekStart}: {weekStart: 0 | 1}) {
  const {language} = useLocale();
  const locale = language === "en" ? enUS : zhCN;
  // 2026-12-06 is a Sunday.
  return <div className="m-weekdays" aria-hidden="true">
    {Array.from({length: 7}, (_, index) => <span key={index}>{format(localDate(calendarShift("2026-12-06", weekStart + index)), "EEEEE", {locale})}</span>)}
  </div>;
}

/** Horizontal swipes step `onStep(±1)`, vertical swipes report `onVertical(up)`. */
export function useSwipe(onStep: (direction: 1 | -1) => void, onVertical?: (up: boolean) => void) {
  const start = useRef<{pointerId: number; x: number; y: number} | null>(null);
  return {
    onPointerDown: (event: React.PointerEvent) => {start.current = {pointerId: event.pointerId, x: event.clientX, y: event.clientY};},
    onPointerUp: (event: React.PointerEvent) => {
      const from = start.current; start.current = null;
      if (!from || from.pointerId !== event.pointerId) return;
      const dx = event.clientX - from.x, dy = event.clientY - from.y;
      if (Math.abs(dx) >= SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) onStep(dx < 0 ? 1 : -1);
      else if (onVertical && Math.abs(dy) >= SWIPE_DISTANCE) onVertical(dy < 0);
    },
    onPointerCancel: () => {start.current = null;},
  };
}

type Props = {
  selected: string; today: string; weekStart: 0 | 1; collapsed: boolean;
  /** Compact 34px rows with full month always open (used in landscape left pane). */
  compact?: boolean;
  /** Up to three work-type colors per busy day. */
  indicators: Map<string, string[]>;
  onSelect: (date: string) => void; onCollapse: (collapsed: boolean) => void; onStep: (direction: 1 | -1) => void;
};

const ROW = 46;
const COMPACT_ROW = 34;


/** One month grid, clipped to the anchor's week by `openness` (0 = that week only, 1 = whole month). */
function CalendarPage({anchor, selected, today, weekStart, openness, rowHeight, indicators, onSelect}: {
  anchor: string; selected: string | null; today: string; weekStart: 0 | 1; openness: number; rowHeight: number;
  indicators: Map<string, string[]>; onSelect?: (date: string) => void;
}) {
  const {t, language} = useLocale();
  const locale = language === "en" ? enUS : zhCN;
  const month = anchor.slice(0, 7);
  const weeks = monthWeeks(anchor, weekStart);
  const anchorWeek = weekStartOf(anchor, weekStart);
  const row = Math.max(0, weeks.indexOf(anchorWeek));
  return <div className="m-calendar-page" style={{transform: `translateY(${-row * rowHeight * (1 - openness)}px)`}}>
    <div className="m-calendar-grid" role={onSelect ? "group" : undefined} aria-label={onSelect ? t("选择日期") : undefined} aria-hidden={onSelect ? undefined : true}>
      {weeks.flatMap(week => Array.from({length: 7}, (_, index) => {
        const date = calendarShift(week, index);
        const outside = date.slice(0, 7) !== month;
        // The anchor week shows its neighbouring-month days while folded; they fade out as the month opens.
        if (outside && (week !== anchorWeek || openness >= 1)) return <span key={date} aria-hidden="true"/>;
        const colors = indicators.get(date) ?? [];
        return <button key={date} type="button" className="m-calendar-day" tabIndex={onSelect ? undefined : -1} aria-pressed={date === selected} data-today={date === today || undefined}
          style={outside ? {opacity: 1 - openness} : undefined}
          aria-label={format(localDate(date), language === "en" ? "EEEE, MMMM d" : "M月d日 EEEE", {locale})} onClick={onSelect ? () => onSelect(date) : undefined}>
          <b>{Number(date.slice(8))}</b>
          <span className="m-calendar-dots" aria-hidden="true">{colors.map((color, dot) => <i key={dot} style={{background: color}}/>)}</span>
        </button>;
      }))}
    </div>
  </div>;
}

/** Compact month grid that folds into the selected week. Horizontal drags page through months (weeks when folded),
 * vertical drags fold and unfold it; both follow the finger and settle by distance and velocity. */
export function MonthCalendar({selected, today, weekStart, collapsed, compact = false, indicators, onSelect, onCollapse, onStep}: Props) {
  const {t} = useLocale();
  const rows = monthWeeks(selected, weekStart).length;
  const rowHeight = compact ? COMPACT_ROW : ROW;
  const effectiveCollapsed = compact ? false : collapsed;
  const pager = useDragPager({
    onStep,
    fold: compact ? undefined : {base: effectiveCollapsed ? 0 : 1, travel: (rows - 1) * rowHeight, onCommit: open => onCollapse(!open)},
  });
  const openness = compact ? 1 : pager.progress;
  const [previous, next] = effectiveCollapsed ? [calendarShift(selected, -7), calendarShift(selected, 7)] : [monthStart(selected, -1), monthStart(selected, 1)];

  const page = (anchor: string, current: boolean) => <CalendarPage key={current ? "current" : anchor} anchor={anchor} selected={current ? selected : null} today={today}
    weekStart={weekStart} openness={openness} rowHeight={rowHeight} indicators={indicators} onSelect={current ? onSelect : undefined}/>;
  return <div className="m-calendar" data-collapsed={effectiveCollapsed || undefined} data-compact={compact || undefined} {...pager.handlers}>
    <WeekdayRow weekStart={weekStart}/>
    <div className="m-calendar-viewport" data-settling={pager.settling || undefined} data-dragging={pager.folding || undefined} style={{height: rowHeight * (1 + (rows - 1) * openness)}}>
      <div className="m-calendar-track" style={{transform: `translateX(calc(-100% + ${pager.offset}px))`}}>
        {page(previous, false)}{page(selected, true)}{page(next, false)}
      </div>
    </div>
    {!compact && <button type="button" className="m-calendar-handle" aria-expanded={!effectiveCollapsed} aria-label={effectiveCollapsed ? t("展开月历") : t("收起为周视图")} onClick={() => pager.settleFold(effectiveCollapsed)}>
      <ChevronDown size={16} aria-hidden="true"/>
    </button>}
  </div>;
}
