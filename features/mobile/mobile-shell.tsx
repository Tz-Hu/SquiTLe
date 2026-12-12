"use client";
import {useLayoutEffect, useMemo, useRef, useState, type ReactNode} from "react";
import {format} from "date-fns";
import {zhCN, enUS} from "date-fns/locale";
import {Check, ChevronDown, ChevronLeft, ChevronRight, Cloud, Ellipsis, LayoutGrid, ListTodo, Megaphone, Pencil, Plus, Rows3, TriangleAlert} from "lucide-react";
import {useLocale} from "@/components/providers/locale-provider";
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger} from "@/components/ui/dropdown-menu";
import {AnnouncementsPopover} from "@/features/timeline/announcements-popover";
import {useSpanLabel} from "@/features/inbox/use-span-label";
import {AgendaView} from "@/features/mobile/agenda-view";
import {BottomSheet} from "@/features/mobile/bottom-sheet";
import {EntryDetail} from "@/features/mobile/entry-detail";
import {EntryMenu} from "@/features/mobile/entry-menu";
import {useDismissible} from "@/features/mobile/use-dismissible";
import {MonthBars} from "@/features/mobile/month-bars";
import {localDate, MonthCalendar, WeekdayRow} from "@/features/mobile/month-calendar";
import {dayGroups, expandEntries, monthStart, monthWeeks, type AgendaEntry} from "@/lib/domain/agenda";
import {calendarShift, dayDifference} from "@/lib/domain/recurrence";
import type {Task} from "@/lib/domain/schedule";
import type {Project} from "@/lib/domain/project-archive";

import {firstVisibleProject, taskInProjectView} from "@/lib/domain/project-visibility";
import type {useProjectVisibility} from "@/features/timeline/use-project-visibility";

export type MobileView = "split" | "month";
type TimelineItem = {documentId: string; title: string; temporary?: boolean; cloudOnly?: boolean};

type Props = {
  tasks: Task[]; projects: Project[]; fallbackColor: string;
  /** Work-type colors shared with the desktop Gantt; entries are colored by type, projects keep their dot color. */
  typeColors: Record<string, string>; today: string; weekStart: 0 | 1; hideDone: boolean;
  filter: ReturnType<typeof useProjectVisibility>;
  selected: string; onSelect: (date: string) => void;
  onToggleDone: (entry: AgendaEntry, done: boolean) => void;
  onMove: (entry: AgendaEntry, date: string) => void;
  onEdit: (entry: AgendaEntry, element: HTMLElement) => void;
  onDelete: (entry: AgendaEntry) => void;
  onCreateTask: (projectId: string, origin: HTMLElement, date: string) => void;
  onCreateProject: () => void;
  onEditProject: (project: Project) => void;
  /** Items of the ··· menu; `later` defers an action until the menu has closed and released focus. */
  menu: (later: (open: () => void) => void) => ReactNode;
  timelines: TimelineItem[]; activeTimelineId: string; onSwitchTimeline: (documentId: string) => void;
  keepTimeline?: {label: string; onKeep: () => void};
  sync: {label: string; state: string; cloud: boolean; onOpen: () => void};
  accountButton?: ReactNode;
  todoTitle: string; todoCount: number; todo: ReactNode;
};

const VIEW_KEY = "squitle-mobile-view";
const LANDSCAPE_PHONE_QUERY = "(orientation: landscape) and (max-height: 499.98px)";
const readStored = <T,>(key: string, parse: (value: string) => T, fallback: T): T => {
  try {const value = localStorage.getItem(key); return value === null ? fallback : parse(value);} catch {return fallback;}
};
const store = (key: string, value: string) => {try {localStorage.setItem(key, value);} catch {/* Keep the choice for this session only. */}};

/** Phone layout: frosted navigation bar, month calendar over a day agenda (or a full month of bars), and a bottom toolbar. */
export function MobileShell(props: Props) {
  const {tasks, projects, fallbackColor, typeColors, today, weekStart, hideDone, selected, onSelect} = props;
  const {t, language} = useLocale();
  const locale = language === "en" ? enUS : zhCN;
  const [view, setView] = useState<MobileView>(() => readStored(VIEW_KEY, value => value === "month" ? "month" : "split", "split"));
  const [landscape, setLandscape] = useState(() => typeof window !== "undefined" && window.matchMedia(LANDSCAPE_PHONE_QUERY).matches);
  const [collapsed, setCollapsed] = useState(false);
  const [sheet, setSheet] = useState<"projects" | "todo" | null>(null);
  // Both overlays stay mounted while their exit animation plays.
  const [detail, showDetail, dismissDetail] = useDismissible<{entry: AgendaEntry; element: HTMLElement}>();
  const [menu, showMenu, dismissMenu] = useDismissible<{entry: AgendaEntry; element: HTMLElement}>();
  const [announcements, setAnnouncements] = useState(false);
  // An action chosen in a menu runs once the menu has closed, so its focus restore cannot dismiss what the action opens.
  const [pending, setPending] = useState<(() => void) | null>(null);
  const later = (open: () => void) => setPending(() => open);
  const finishMenu = (event: Event) => {if (!pending) return; event.preventDefault(); setPending(null); pending();};
  const scroller = useRef<HTMLDivElement>(null);
  const agendaScroller = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const [topHeight, setTopHeight] = useState(0);
  useLayoutEffect(() => {
    const query = window.matchMedia(LANDSCAPE_PHONE_QUERY);
    const update = () => setLandscape(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useLayoutEffect(() => {
    const element = top.current;
    if (!element) return;
    const measure = () => setTopHeight(element.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const {visible: projectById, toggle: toggleProject, toggleAll: toggleAllProjects, hiddenCount} = props.filter;
  const visibleTasks = useMemo(() => tasks.filter(task => taskInProjectView(task, projectById)), [tasks, projectById]);
  const projectOf = (task: Task) => firstVisibleProject(task, projectById);
  const colorOf = (task: Task) => typeColors[task.type] ?? fallbackColor;
  const projectName = (task: Task) => {const project = projectOf(task); return project ? t(project.name) : t("未分类");};
  const spanLabel = useSpanLabel();

  // The calendar renders its neighbouring pages while dragging, so dots cover the previous through the next month.
  const indicators = useMemo(() => {
    const from = monthWeeks(monthStart(selected, -1), weekStart)[0];
    const lastWeek = monthWeeks(monthStart(selected, 1), weekStart).at(-1)!;
    const count = dayDifference(from, lastWeek) + 7;
    const result = new Map<string, string[]>();
    for (const [date, types] of dayGroups(expandEntries(visibleTasks, from, calendarShift(from, count - 1)), from, count, 3, task => task.type))
      result.set(date, types.map(type => typeColors[type] ?? fallbackColor));
    return result;
  }, [selected, weekStart, visibleTasks, typeColors, fallbackColor]);

  const select = (date: string) => {onSelect(date); scroller.current?.scrollTo({top: 0}); agendaScroller.current?.scrollTo({top: 0});};
  const step = (direction: 1 | -1) => {
    if (view === "split" && !landscape && collapsed) {select(calendarShift(selected, direction * 7)); return;}
    const target = monthStart(selected, direction);
    select(today.slice(0, 7) === target.slice(0, 7) ? today : target);
  };
  const switchView = () => {const next = view === "split" ? "month" : "split"; setView(next); store(VIEW_KEY, next);};

  const openEntry = (entry: AgendaEntry, element: HTMLElement) => showDetail({entry, element});
  const openMenu = (entry: AgendaEntry, element: HTMLElement) => showMenu({entry, element});
  const actions = (close: () => void, element: HTMLElement) => ({
    onToggleDone: (entry: AgendaEntry, done: boolean) => {close(); props.onToggleDone(entry, done);},
    onMove: (entry: AgendaEntry, date: string) => {close(); props.onMove(entry, date);},
    onEdit: (entry: AgendaEntry) => {close(); props.onEdit(entry, element);},
    onDelete: (entry: AgendaEntry) => {close(); props.onDelete(entry);},
  });

  const plusButton = (extra: React.ComponentProps<"button">) => <button type="button" className="m-toolbar-add" aria-label={t("新建事项")} {...extra}><Plus size={24} strokeWidth={2.4}/></button>;
  const moreButton = <button type="button" className="m-nav-button" aria-label={t("更多")}><Ellipsis size={22}/></button>;
  const title = format(localDate(selected), language === "en" ? "MMM yyyy" : "yyyy年M月", {locale});
  const stepLabel = view === "split" && !landscape && collapsed ? [t("上一周"), t("下一周")] : [t("上个月"), t("下个月")];
  const landscapeSplit = landscape && view === "split";

  return <div className="m-shell" data-landscape={landscape || undefined} data-view={view} style={{"--m-top-height": topHeight + "px"} as React.CSSProperties}>
    <div ref={scroller} className="m-scroll">
      <div ref={top} className="m-top">
        <nav className="m-navbar" aria-label={t("日期导航")}>
          <div className="m-navbar-lead">
            <label className="m-month-pick">
              <strong>{title}</strong><ChevronDown size={14} aria-hidden="true"/>
              <input type="date" aria-label={t("跳到日期")} value={selected} onChange={event => {if (event.target.value) select(event.target.value);}}/>
            </label>
            <button type="button" className="m-nav-button" aria-label={stepLabel[0]} onClick={() => step(-1)}><ChevronLeft size={20}/></button>
            <button type="button" className="m-today" disabled={selected === today} onClick={() => select(today)}>{t("今天")}</button>
            <button type="button" className="m-nav-button" aria-label={stepLabel[1]} onClick={() => step(1)}><ChevronRight size={20}/></button>
          </div>
          <div className="m-navbar-trail">
            <button type="button" className="m-nav-button" aria-label={view === "split" ? t("切换到整月视图") : t("切换到日程视图")} onClick={switchView}>
              {view === "split" ? <LayoutGrid size={20}/> : <Rows3 size={20}/>}
            </button>
            {props.accountButton}
            <AnnouncementsPopover open={announcements} onOpenChange={setAnnouncements} anchor={<span className="m-nav-anchor">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>{moreButton}</DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-52" onCloseAutoFocus={finishMenu}>
                  {props.menu(later)}
                  <DropdownMenuSeparator/>
                  <DropdownMenuItem onSelect={() => later(() => setAnnouncements(true))}><Megaphone/>{t("公告")}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </span>}/>
          </div>
        </nav>
        {props.keepTimeline && <div className="m-keep"><span>{t("临时 TimeLine")}</span><button type="button" onClick={props.keepTimeline.onKeep}>{props.keepTimeline.label}</button></div>}
        {!landscapeSplit && (view === "split"
          ? <MonthCalendar selected={selected} today={today} weekStart={weekStart} collapsed={collapsed} indicators={indicators}
            onSelect={select} onCollapse={setCollapsed} onStep={step}/>
          : <WeekdayRow weekStart={weekStart}/>)}
      </div>
      {landscapeSplit ? (
        <div className="m-landscape-split">
          <aside className="m-landscape-cal">
            <MonthCalendar compact selected={selected} today={today} weekStart={weekStart} collapsed={false} indicators={indicators}
              onSelect={select} onCollapse={setCollapsed} onStep={step}/>
          </aside>
          <div ref={agendaScroller} className="m-landscape-agenda">
            <AgendaView tasks={visibleTasks} today={today} selected={selected} hideDone={hideDone} colorOf={colorOf} projectOf={projectOf}
              onOpen={openEntry} onMenu={openMenu} onToggleDone={props.onToggleDone}/>
          </div>
        </div>
      ) : view === "split" ? (
        <AgendaView tasks={visibleTasks} today={today} selected={selected} hideDone={hideDone} colorOf={colorOf} projectOf={projectOf}
          onOpen={openEntry} onMenu={openMenu} onToggleDone={props.onToggleDone}/>
      ) : (
        <MonthBars tasks={visibleTasks} selected={selected} today={today} weekStart={weekStart} hideDone={hideDone} colorOf={colorOf}
          onPickDay={date => {select(date); setView("split"); store(VIEW_KEY, "split");}} onStep={step} onOpen={openEntry} onMenu={openMenu}/>
      )}
    </div>

    <nav className="m-toolbar" aria-label={t("视图")}>
      <button type="button" onClick={() => setSheet("projects")}>{t("项目")}{hiddenCount > 0 && <b className="m-toolbar-dot" aria-label={t("已隐藏部分项目")}/>}</button>
      {projects.length === 1
        ? plusButton({onClick: event => props.onCreateTask(projects[0].id, event.currentTarget, selected)})
        : <DropdownMenu>
          <DropdownMenuTrigger asChild>{plusButton({})}</DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="center" sideOffset={10} className="min-w-48" onCloseAutoFocus={finishMenu}>
            {projects.length > 0 && <><DropdownMenuLabel>{t("新建到项目")}</DropdownMenuLabel>
              {projects.map(project => <DropdownMenuItem key={project.id} onSelect={() => later(() => props.onCreateTask(project.id, scroller.current ?? document.body, selected))}>
                <span className="m-project-dot" style={{background: project.color}} aria-hidden="true"/>{t(project.name)}
              </DropdownMenuItem>)}
              <DropdownMenuSeparator/></>}
            <DropdownMenuItem onSelect={() => later(props.onCreateProject)}><Plus/>{t("新建项目")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>}
      <button type="button" onClick={() => setSheet("todo")}><ListTodo size={18} aria-hidden="true"/>{props.todoTitle}{props.todoCount > 0 && <b className="m-toolbar-count">{props.todoCount}</b>}</button>
    </nav>

    <BottomSheet title={t("项目")} open={sheet === "projects"} onClose={() => setSheet(null)}>
      {(props.sync.state === "conflict" || props.sync.state === "error") && <div className="m-group">
        <button type="button" className="m-row m-row-alert" onClick={() => {setSheet(null); props.sync.onOpen();}}>
          <TriangleAlert size={18} aria-hidden="true"/><span className="m-row-label">{props.sync.label}</span><ChevronRight size={16} className="m-weak"/>
        </button>
      </div>}
      <section className="m-sheet-section">
        <h3>{t("显示的项目")}</h3>
        <div className="m-group" role="group" aria-label={t("显示的项目")}>
          <button type="button" className="m-row" aria-pressed={hiddenCount === 0} onClick={toggleAllProjects}>
            <span className="m-row-label">{t("全部项目")}</span>{hiddenCount === 0 && <Check size={18} className="m-row-check"/>}
          </button>
          {projects.map(project => <div key={project.id} className="m-row m-row-split">
            <button type="button" className="m-row-main" aria-pressed={projectById.has(project.id)} onClick={() => toggleProject(project.id)}>
              <span className="m-project-dot" style={{background: project.color}} aria-hidden="true"/>
              <span className="m-row-label">{t(project.name)}</span>{projectById.has(project.id) && <Check size={18} className="m-row-check"/>}
            </button>
            <button type="button" className="m-row-edit" aria-label={t("编辑项目：{0}", t(project.name))} onClick={() => {setSheet(null); props.onEditProject(project);}}><Pencil size={16}/></button>
          </div>)}
        </div>
      </section>
      <section className="m-sheet-section">
        <h3>TimeLine</h3>
        <div className="m-group">
          {props.timelines.map(item => <button key={item.documentId} type="button" className="m-row" aria-current={item.documentId === props.activeTimelineId || undefined}
            onClick={() => {if (item.documentId !== props.activeTimelineId) {setSheet(null); props.onSwitchTimeline(item.documentId);}}}>
            <span className="m-row-label">{item.title}</span>
            {item.temporary ? <span className="m-weak">{t("临时")}</span> : item.cloudOnly ? <Cloud size={16} className="m-weak"/> : null}
            {item.documentId === props.activeTimelineId && <Check size={18} className="m-row-check"/>}
          </button>)}
        </div>
      </section>
      <div className="m-group">
        <button type="button" className="m-row" data-tone="tint" onClick={() => {setSheet(null); props.onCreateProject();}}><Plus size={18}/><span className="m-row-label">{t("新建项目")}</span></button>
      </div>
    </BottomSheet>

    <BottomSheet tall className="m-todo-sheet" title={<>{props.todoTitle}{props.todoCount > 0 && <span className="m-weak">{props.todoCount}</span>}</>} open={sheet === "todo"} onClose={() => setSheet(null)}>
      {props.todo}
    </BottomSheet>

    {detail && <EntryDetail open={detail.open} entry={detail.entry} project={projectOf(detail.entry.task)} color={colorOf(detail.entry.task)} today={today}
      onClose={dismissDetail} {...actions(dismissDetail, detail.element)}/>}
    {menu && <EntryMenu open={menu.open} entry={menu.entry} element={menu.element} color={colorOf(menu.entry.task)} today={today}
      meta={[projectName(menu.entry.task), spanLabel(menu.entry), t(menu.entry.task.type)].filter(Boolean).join(" · ")}
      onClose={dismissMenu} {...actions(dismissMenu, menu.element)}/>}
  </div>;
}
