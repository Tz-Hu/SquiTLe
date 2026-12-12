"use client";
import {format} from "date-fns";
import {zhCN, enUS} from "date-fns/locale";
import {CalendarDays, Check, Diamond, Pencil, Repeat, RotateCcw, Trash2} from "lucide-react";
import {useLocale} from "@/components/providers/locale-provider";
import {BottomSheet} from "@/features/mobile/bottom-sheet";
import {nextMonday, type AgendaEntry} from "@/lib/domain/agenda";
import {calendarShift, dayDifference} from "@/lib/domain/recurrence";
import {taskPhase} from "@/lib/domain/task-phase";
import {taskOutputs} from "@/lib/domain/schedule";
import type {Project} from "@/lib/domain/project-archive";

export type EntryActions = {
  onToggleDone: (entry: AgendaEntry, done: boolean) => void;
  onMove: (entry: AgendaEntry, date: string) => void;
  onEdit: (entry: AgendaEntry) => void;
  onDelete: (entry: AgendaEntry) => void;
};

type Props = EntryActions & {open: boolean; entry: AgendaEntry; project?: Project; color: string; today: string; onClose: () => void};

const localDate = (date: string) => new Date(date + "T00:00:00");

/** Read-first details for a tapped entry, with the quick actions that do not need the full editor. */
export function EntryDetail({open, entry, project, color, today, onClose, onToggleDone, onMove, onEdit, onDelete}: Props) {
  const {t, language} = useLocale();
  const locale = language === "en" ? enUS : zhCN;
  const {task} = entry;
  const phase = taskPhase(task, today);
  const days = dayDifference(task.start, task.end) + 1;
  const dateLabel = (date: string) => format(localDate(date), language === "en" ? "EEE, MMM d" : "M月d日 EEE", {locale});
  const outputs = taskOutputs(task);
  const quickDates: [string, string][] = [[today, t("今天")], [calendarShift(today, 1), t("明天")], [nextMonday(today), t("下周一")]];
  return <BottomSheet open={open} onClose={onClose} className="m-detail" style={{"--task-color": color} as React.CSSProperties}
    title={<>{task.milestone ? <Diamond size={14} aria-hidden="true" className="m-detail-mark"/> : <span className="m-detail-mark" aria-hidden="true"/>}<span>{t(task.title)}</span></>}>
    {phase === "已逾期" ? <p className="m-detail-status" data-tone="overdue">{t("逾期 {0} 天", dayDifference(task.end, today))}</p>
      : <p className="m-detail-status" data-tone={task.done ? "done" : undefined}>{t(phase)}</p>}
    <dl className="m-group m-detail-facts">
      <div><dt>{t("所属项目")}</dt><dd>{project && <span className="m-project-dot" style={{background: project.color}} aria-hidden="true"/>}{project ? t(project.name) : t("未分类")}</dd></div>
      <div><dt>{t("日期")}</dt><dd>{task.start === task.end ? dateLabel(task.start) : `${dateLabel(task.start)} – ${dateLabel(task.end)}`}{days > 1 && <span className="m-weak">{t("共 {0} 天", days)}</span>}</dd></div>
      <div><dt>{t("类型")}</dt><dd>{t(task.type)}</dd></div>
      {entry.slot && <div><dt>{t("重复")}</dt><dd><Repeat size={13} aria-hidden="true"/>{t("改动只影响这一次")}</dd></div>}
      {outputs.length > 0 && <div><dt>{t("产出")}</dt><dd>{outputs.map(output => output.text).join("、")}</dd></div>}
    </dl>
    {task.memo?.trim() && <p className="m-group m-detail-memo">{task.memo}</p>}
    <div className="m-detail-move" role="group" aria-label={t("改期")}>
      <span>{t("改期")}</span>
      <div>
        {quickDates.map(([date, label]) => <button key={label} type="button" disabled={date === task.start} onClick={() => onMove(entry, date)}>{label}</button>)}
        <label className="m-detail-pick"><CalendarDays size={14} aria-hidden="true"/>{t("选日期")}
          <input type="date" aria-label={t("选择新的开始日期")} value={task.start} onChange={event => {if (event.target.value && event.target.value !== task.start) onMove(entry, event.target.value);}}/>
        </label>
      </div>
    </div>
    <div className="m-group m-detail-actions">
      <button type="button" onClick={() => onToggleDone(entry, !task.done)}>{task.done ? <RotateCcw size={18}/> : <Check size={18}/>}{task.done ? t("标为未完成") : t("完成")}</button>
      <button type="button" onClick={() => onEdit(entry)}><Pencil size={18}/>{t("编辑")}</button>
      <button type="button" data-tone="destructive" onClick={() => onDelete(entry)}><Trash2 size={18}/>{t("删除")}</button>
    </div>
  </BottomSheet>;
}
