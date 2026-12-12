"use client";
import {useState} from "react";
import {Dialog as DialogPrimitive} from "radix-ui";
import {CalendarArrowUp, CalendarClock, Check, Pencil, RotateCcw, Trash2} from "lucide-react";
import {useLocale} from "@/components/providers/locale-provider";
import {nextMonday, type AgendaEntry} from "@/lib/domain/agenda";
import {calendarShift} from "@/lib/domain/recurrence";
import type {EntryActions} from "@/features/mobile/entry-detail";

type Props = EntryActions & {open: boolean; entry: AgendaEntry; element: HTMLElement; color: string; meta: string; today: string; onClose: () => void};

/** Keeps the lifted preview over the pressed row: grows down from rows in the upper half, up from the lower half. */
function placement(element: HTMLElement): React.CSSProperties {
  const rect = element.getBoundingClientRect();
  return rect.top + rect.height / 2 < window.innerHeight / 2
    ? {top: Math.max(12, rect.top)}
    : {bottom: Math.max(12, window.innerHeight - rect.bottom)};
}

/** iOS-style context menu for a long-pressed entry. */
export function EntryMenu({open, entry, element, color, meta, today, onClose, onToggleDone, onMove, onEdit, onDelete}: Props) {
  const {t} = useLocale();
  const [style] = useState(() => placement(element));
  const {task} = entry;
  const tomorrow = calendarShift(today, 1), monday = nextMonday(today);
  const items: [string, typeof Check, () => void, boolean?, boolean?][] = [
    [task.done ? t("标为未完成") : t("完成"), task.done ? RotateCcw : Check, () => onToggleDone(entry, !task.done)],
    [t("移到明天"), CalendarClock, () => onMove(entry, tomorrow), task.start === tomorrow],
    [t("移到下周一"), CalendarArrowUp, () => onMove(entry, monday), task.start === monday],
    [t("编辑"), Pencil, () => onEdit(entry)],
    [t("删除"), Trash2, () => onDelete(entry), false, true],
  ];
  return <DialogPrimitive.Root open={open} onOpenChange={open => {if (!open) onClose();}}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="m-menu-backdrop"/>
      <DialogPrimitive.Content className="m-menu" data-side={"top" in style ? "below" : "above"} style={{...style, "--task-color": color} as React.CSSProperties}
        aria-describedby={undefined} onCloseAutoFocus={event => event.preventDefault()}>
        <div className="m-menu-preview">
          <DialogPrimitive.Title className="m-menu-title">{t(task.title)}</DialogPrimitive.Title>
          <p>{meta}</p>
        </div>
        <div className="m-menu-list" role="menu">
          {items.map(([label, Icon, run, disabled, destructive]) => <button key={label} type="button" role="menuitem" disabled={disabled}
            data-tone={destructive ? "destructive" : undefined} onClick={run}>
            <span>{label}</span><Icon size={18} aria-hidden="true"/>
          </button>)}
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
