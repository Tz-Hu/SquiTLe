"use client";
import {useState} from "react";
import {useLocale} from "@/components/providers/locale-provider";
import {Button} from "@/components/ui/button";
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from "@/components/ui/dialog";
import {calendarShift} from "@/lib/domain/recurrence";
import type {InboxItem} from "@/lib/domain/inbox";
import type {Project} from "@/lib/domain/project-archive";

type Props = {
  item: InboxItem; projects: Project[]; today: string; defaultDate: string;
  onConfirm: (projectId: string, date: string) => void; onClose: () => void;
};

/** Picks a day and a project for a standalone TodoList item on phones, where dragging onto the timeline is unavailable. */
export function ScheduleTodoDialog({item, projects, today, defaultDate, onConfirm, onClose}: Props) {
  const {t} = useLocale();
  const [date, setDate] = useState(defaultDate);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const tomorrow = calendarShift(today, 1);
  return <Dialog open onOpenChange={open => {if (!open) onClose();}}>
    <DialogContent className="schedule-todo bg-[var(--card)] sm:max-w-[420px]">
      <DialogHeader><DialogTitle>{t("排进日程")}</DialogTitle><DialogDescription>{t(item.text)}</DialogDescription></DialogHeader>
      <div className="schedule-todo-field" role="group" aria-label={t("日期")}>
        <strong>{t("日期")}</strong>
        <div className="schedule-todo-chips">
          {([[today, t("今天")], [tomorrow, t("明天")]] as const).map(([value, label]) =>
            <button key={value} type="button" aria-pressed={date === value} onClick={() => setDate(value)}>{label}</button>)}
          <input type="date" aria-label={t("选择日期")} value={date} onChange={event => {if (event.target.value) setDate(event.target.value);}}/>
        </div>
      </div>
      <div className="schedule-todo-field" role="radiogroup" aria-label={t("项目")}>
        <strong>{t("项目")}</strong>
        {projects.length ? <div className="schedule-todo-projects">{projects.map(project =>
          <button key={project.id} type="button" role="radio" aria-checked={projectId === project.id} onClick={() => setProjectId(project.id)}>
            <span className="m-project-dot" style={{background: project.color}} aria-hidden="true"/>{t(project.name)}
          </button>)}</div> : <p>{t("还没有项目，请先新建项目。")}</p>}
      </div>
      <DialogFooter className="flex-row justify-end">
        <Button variant="secondary" onClick={onClose}>{t("取消")}</Button>
        <Button disabled={!projectId || !date} onClick={() => onConfirm(projectId, date)}>{t("排进日程")}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
