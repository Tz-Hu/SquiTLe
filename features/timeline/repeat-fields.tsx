"use client";
import { CalendarDays, Layers2, Repeat2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Task } from "@/lib/domain/schedule";
import { calendarShift, frequencyLabels, nextOccurrenceDate, type Frequency, type OccurrenceScope } from "@/lib/domain/recurrence";

type Props = {
  task: Task;
  onChange: (task: Task) => void;
  scope?: OccurrenceScope;
  isFirstOccurrence?: boolean;
  onScope: (scope: OccurrenceScope) => void;
  weekStart: number;
};

function RepeatMenu({icon: Icon, label, value, options, onChange}: {
  icon: LucideIcon;
  label: string;
  value: string;
  options: Record<string, string>;
  onChange: (value: string) => void;
}) {
  const {t} = useLocale();
  return <div className="editor-row">
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" aria-label={label}>
        <Icon aria-hidden="true"/>
        <span className="repeat-label">{label}</span>
        <SelectValue/>
      </SelectTrigger>
      <SelectContent>{Object.entries(options).map(([key, text]) =>
        <SelectItem key={key} value={key}>{t(text)}</SelectItem>)}</SelectContent>
    </Select>
  </div>;
}

export function RepeatFields({task, onChange, scope, isFirstOccurrence, onScope, weekStart}: Props) {
  const {t, language} = useLocale();
  const rule = task.recurrence;
  const weekday = new Date(task.start + "T00:00:00Z").getUTCDay();
  const formatter = new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-US", {weekday:"short", timeZone:"UTC"});
  const weekdays = Array.from({length:7}, (_, index) => (weekStart + index) % 7);
  const weekly = rule?.frequency === "weekly" || rule?.frequency === "biweekly";
  const next = rule && nextOccurrenceDate(task.start,rule);
  const cancelingSeries = !!scope && !rule;
  const showRuleDetails = !!rule && scope !== "single";

  const handleFrequencyChange = (value: string) => {
    if (value === "none") {
      onChange({...task, recurrence: undefined});
      if (scope) onScope("all");
      return;
    }
    onChange({...task, recurrence: {frequency: value as Frequency, until: rule?.until}});
    if (scope && scope !== "future") onScope("future");
  };

  return <div className="repeat-fields">
    {scope && !cancelingSeries && <RepeatMenu icon={Layers2} label={t("应用范围")} value={scope === "all" ? "future" : scope}
      options={{single:"仅此一次", future:"此次及以后"}} onChange={value=>onScope(value as OccurrenceScope)}/>}
    <RepeatMenu icon={Repeat2} label={t("重复")} value={rule?.frequency ?? "none"}
      options={{none:"不重复", ...frequencyLabels}}
      onChange={handleFrequencyChange}/>
    {cancelingSeries && (isFirstOccurrence ? (
      <p className="repeat-cancel-note">{t("保存后将取消重复，转为单次事项。")}</p>
    ) : (
      <>
        <div className="repeat-cancel-scope" role="group" aria-label={t("应用范围")}>
          <button type="button" aria-pressed={scope === "all"} onClick={() => onScope("all")}>{t("取消全部重复")}</button>
          <button type="button" aria-pressed={scope === "future"} onClick={() => onScope("future")}>{t("仅停止此次及以后")}</button>
        </div>
        <p className="repeat-cancel-note">
          {t(scope === "all" ? "仅保留本次，移除其余所有重复。" : "保留之前的记录，本次转为单次事项。")}
        </p>
      </>
    ))}
    {showRuleDetails && <>
      {weekly && <div className="repeat-days" role="group" aria-label={t("重复星期")}>{weekdays.map(index=>{
        const text = formatter.format(new Date(Date.UTC(2023,0,1+index)));
        return <button type="button" key={index} aria-label={text} aria-pressed={index===weekday} onClick={()=>{
          const shift = (index - weekStart + 7) % 7 - (weekday - weekStart + 7) % 7;
          onChange({...task, start:calendarShift(task.start,shift), end:calendarShift(task.end,shift)});
        }}>{text.replace(/^周/, "")}</button>;
      })}</div>}
      <RepeatMenu icon={CalendarDays} label={t("结束重复")} value={rule.until ? "date" : "never"}
        options={{never:"永不",date:"指定日期"}}
        onChange={value=>onChange({...task,recurrence:{...rule,until:value==="date" ? calendarShift(task.start,28) : undefined}})}/>
      {rule.until && <label className="repeat-date"><span>{t("最后日期")}</span><Input aria-label={t("最后日期")} type="date"
        min={task.start} value={rule.until} onChange={e=>{if(e.target.value)onChange({...task,recurrence:{...rule,until:e.target.value}});}}/></label>}
      {next && <p>{t("下次：{0}",next)}</p>}
    </>}
  </div>;
}
