import {format} from "date-fns";
import {useLocale} from "@/components/providers/locale-provider";
import type {AgendaEntry, DayEntry} from "@/lib/domain/agenda";

/** Day-position wording for an entry listed under one of its days. */
export function useSpanLabel() {
  const {t} = useLocale();
  return (entry: AgendaEntry & Partial<Pick<DayEntry, "position" | "day" | "span">>) => {
    const {task} = entry;
    switch (entry.position) {
      case "single": return "";
      case "start": return t("开始 · 共 {0} 天", entry.span!);
      case "end": return t("截止");
      case "middle": return t("第 {0}/{1} 天", entry.day!, entry.span!);
      default: {
        const start = format(new Date(task.start + "T00:00:00"), "M/d");
        return task.start === task.end ? start : `${start} – ${format(new Date(task.end + "T00:00:00"), "M/d")}`;
      }
    }
  };
}
