"use client";
import type {ReactNode} from "react";
import {Archive, ChevronLeft, ChevronRight, Cloud, HardDrive} from "lucide-react";
import {useLocale} from "@/components/providers/locale-provider";
import {Switch} from "@/components/ui/switch";
import {BottomSheet} from "@/features/mobile/bottom-sheet";
import {inboxKinds, type InboxKind} from "@/lib/domain/inbox";
import type {ThemeChoice} from "@/lib/persistence/device-prefs";

export type MobileSettingsPage = "root" | "sync";
type ArchiveKind = "project" | "track" | "task";

type Props = {
  open: boolean; onClose: () => void; page: MobileSettingsPage; onPage: (page: MobileSettingsPage) => void;
  sync: {label: string; state: string; cloud: boolean; panel: ReactNode};
  weekStart: 0 | 1; onWeekStart: (value: 0 | 1) => void;
  hideDone: boolean; onHideDone: (value: boolean) => void;
  workTypes: string[]; defaultType: string; onDefaultType: (value: string) => void;
  defaultDays: number; onDefaultDays: (value: number) => void;
  todoTitle: string; inboxKind: InboxKind; onInboxKind: (value: InboxKind) => void;
  inboxHideDone: boolean; onInboxHideDone: (value: boolean) => void;
  theme: ThemeChoice; onTheme: (value: ThemeChoice) => void;
  primaryColor: string; onPrimaryColor: (value: string) => void;
  archived: Record<ArchiveKind, number>; onArchive: (kind: ArchiveKind) => void;
};

const ACCENTS = ["#4C7EF3", "#007AFF", "#5856D6", "#AF52DE", "#34C759", "#30B0C7"];

function Segmented<T extends string | number>({label, value, options, onChange}: {label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void}) {
  return <div className="m-seg" role="radiogroup" aria-label={label}>
    {options.map(([option, text]) => <button key={String(option)} type="button" role="radio" aria-checked={option === value} onClick={() => onChange(option)}>{text}</button>)}
  </div>;
}

/** Phone settings: only what changes the phone, grouped iOS-style; sync drills into its own page. Desktop-only options stay on the desktop. */
export function MobileSettings(props: Props) {
  const {t, language, setLanguage} = useLocale();
  const {sync, archived} = props;
  const back = <button type="button" className="m-sheet-back" onClick={() => props.onPage("root")}><ChevronLeft size={20}/>{t("设置")}</button>;
  const archiveRows = ([["project", "已归档项目"], ["track", "已归档任务轨"], ["task", "已归档事项"]] as const)
    .filter(([kind]) => kind === "project" || archived[kind] > 0);

  if (props.page === "sync") return <BottomSheet tall className="m-settings" title={<>{back}<span className="m-sheet-subtitle">{t("同步与数据")}</span></>} open={props.open} onClose={props.onClose}>
    <div className="m-settings-panel">{sync.panel}</div>
  </BottomSheet>;

  return <BottomSheet tall className="m-settings" title={t("设置")} open={props.open} onClose={props.onClose}>
    <section className="m-sheet-section">
      <div className="m-group">
        <button type="button" className="m-row" onClick={() => props.onPage("sync")}>
          <span className="m-sync" data-sync={sync.state} aria-hidden="true">{sync.cloud ? <Cloud size={18}/> : <HardDrive size={18}/>}</span>
          <span className="m-row-label">{t("同步与数据")}</span><span className="m-weak m-row-value">{sync.label}</span><ChevronRight size={16} className="m-weak"/>
        </button>
      </div>
    </section>

    <section className="m-sheet-section">
      <h3>{t("日历与事项")}</h3>
      <div className="m-group">
        <div className="m-row"><span className="m-row-label">{t("每周起始日")}</span>
          <Segmented label={t("每周起始日")} value={props.weekStart} onChange={props.onWeekStart} options={[[1, t("周一")], [0, t("周日")]]}/></div>
        <label className="m-row"><span className="m-row-label">{t("隐藏已完成事项")}</span>
          <Switch checked={props.hideDone} onCheckedChange={props.onHideDone} aria-label={t("隐藏已完成事项")}/></label>
        <label className="m-row"><span className="m-row-label">{t("新事项工作类型")}</span>
          <select className="m-row-select" value={props.defaultType} onChange={event => props.onDefaultType(event.target.value)}>
            {props.workTypes.map(type => <option key={type} value={type}>{t(type)}</option>)}
          </select></label>
        <div className="m-row"><span className="m-row-label">{t("新事项天数")}</span>
          <div className="m-stepper">
            <button type="button" aria-label={t("减少一天")} disabled={props.defaultDays <= 1} onClick={() => props.onDefaultDays(Math.max(1, props.defaultDays - 1))}>−</button>
            <output aria-live="polite">{props.defaultDays}</output>
            <button type="button" aria-label={t("增加一天")} disabled={props.defaultDays >= 365} onClick={() => props.onDefaultDays(Math.min(365, props.defaultDays + 1))}>+</button>
          </div></div>
      </div>
      <p className="m-section-note">{t("隐藏已完成事项只作用于这台设备的手机视图。")}</p>
    </section>

    <section className="m-sheet-section">
      <h3>{props.todoTitle}</h3>
      <div className="m-group">
        <div className="m-row"><span className="m-row-label">{t("默认条目格式")}</span>
          <Segmented label={t("默认条目格式")} value={props.inboxKind} onChange={props.onInboxKind}
            options={inboxKinds.map(kind => [kind, t(kind === "checklist" ? "勾选" : kind === "numbered" ? "编号" : "圆点")] as const)}/></div>
        <label className="m-row"><span className="m-row-label">{t("隐藏已完成条目")}</span>
          <Switch checked={props.inboxHideDone} onCheckedChange={props.onInboxHideDone} aria-label={t("隐藏已完成条目")}/></label>
      </div>
    </section>

    <section className="m-sheet-section">
      <h3>{t("外观与语言")}</h3>
      <div className="m-group">
        <div className="m-row"><span className="m-row-label">{t("主题")}</span>
          <Segmented label={t("主题")} value={props.theme} onChange={props.onTheme} options={[["system", t("自动")], ["light", t("白天")], ["dark", t("晚上")]]}/></div>
        <div className="m-row"><span className="m-row-label">{t("强调色")}</span>
          <div className="m-swatches" role="radiogroup" aria-label={t("强调色")}>
            {ACCENTS.map(color => <button key={color} type="button" role="radio" aria-checked={props.primaryColor.toLowerCase() === color.toLowerCase()} aria-label={color}
              style={{"--swatch": color} as React.CSSProperties} onClick={() => props.onPrimaryColor(color)}/>)}
          </div></div>
        <div className="m-row"><span className="m-row-label">{t("语言")}</span>
          <Segmented label={t("语言")} value={language} onChange={setLanguage} options={[["zh", "中文"], ["en", "English"]]}/></div>
      </div>
      <p className="m-section-note">{t("主题只保存在这台设备上。")}</p>
    </section>

    <section className="m-sheet-section">
      <h3>{t("归档")}</h3>
      <div className="m-group">
        {archiveRows.map(([kind, label]) => <button key={kind} type="button" className="m-row" onClick={() => props.onArchive(kind)}>
          <Archive size={18} className="m-weak" aria-hidden="true"/><span className="m-row-label">{t(label)}</span>
          {archived[kind] > 0 && <span className="m-weak m-row-value">{archived[kind]}</span>}<ChevronRight size={16} className="m-weak"/>
        </button>)}
      </div>
      <p className="m-section-note">{t("甘特图布局、连线和配色请在电脑上调整，同步时会原样保留。")}</p>
    </section>
  </BottomSheet>;
}
