import {useRef, useState} from "react";
import {Ellipsis, Pencil, Trash2} from "lucide-react";
import {useLocale} from "@/components/providers/locale-provider";
import {Button} from "@/components/ui/button";
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger} from "@/components/ui/dropdown-menu";
import {nextMonday, type AgendaEntry} from "@/lib/domain/agenda";
import {calendarShift} from "@/lib/domain/recurrence";

export type BarMenuAnchor = {element: HTMLElement; x: number; y: number};
type Props = {
  entry: AgendaEntry; today: string; anchor: BarMenuAnchor | null; onCloseContext: () => void;
  onDone: (entry: AgendaEntry, done: boolean) => void; onMove: (entry: AgendaEntry, date: string) => void;
  onEdit: (entry: AgendaEntry, element: HTMLElement) => void; onDelete: (entry: AgendaEntry) => void;
};

export function TaskActions({entry, today, anchor, onCloseContext, onDone, onMove, onEdit, onDelete}: Props) {
  const {t} = useLocale();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const afterClose = useRef<(() => void) | null>(null);
  return <DropdownMenu open={!!anchor || open} onOpenChange={value => {
    setOpen(value);
    if (!value) onCloseContext();
  }}>
    <DropdownMenuTrigger asChild><Button ref={button} variant="outline" size="sm" aria-label={t("事项操作")}
      style={anchor ? {position:"fixed", left:anchor.x, top:anchor.y, width:1, height:1, minHeight:0, padding:0, opacity:0, pointerEvents:"none"} : undefined}>
      <Ellipsis/>{t("事项操作")}
    </Button></DropdownMenuTrigger>
    <DropdownMenuContent align="start" onCloseAutoFocus={event => {
      if (afterClose.current) {event.preventDefault(); afterClose.current(); afterClose.current = null;}
    }}>
      <DropdownMenuLabel className="max-w-60 truncate">{t(entry.task.title)}</DropdownMenuLabel>
      <DropdownMenuItem onSelect={() => onDone(entry, !entry.task.done)}>{t(entry.task.done ? "标为未完成" : "完成")}</DropdownMenuItem>
      <DropdownMenuSeparator/>
      <DropdownMenuLabel>{t("改期")}</DropdownMenuLabel>
      {([[t("今天"), today], [t("明天"), calendarShift(today, 1)], [t("下周一"), nextMonday(today)]] as const).map(([label, date]) =>
        <DropdownMenuItem key={label} disabled={entry.task.start === date} onSelect={() => onMove(entry, date)}>{label}</DropdownMenuItem>)}
      <DropdownMenuSeparator/>
      <DropdownMenuItem onSelect={() => {
        const element = anchor?.element ?? button.current;
        if (element) afterClose.current = () => onEdit(entry, element);
      }}><Pencil/>{t("编辑")}</DropdownMenuItem>
      <DropdownMenuItem variant="destructive" onSelect={() => {afterClose.current = () => onDelete(entry);}}><Trash2/>{t("删除")}</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
