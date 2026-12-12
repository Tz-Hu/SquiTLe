"use client";
import {TaskActions, type BarMenuAnchor} from "./task-actions";
import {ProjectFilterMenu} from "./project-filter-menu";
import {useProjectVisibility} from "./use-project-visibility";
import {firstVisibleProject, taskInProjectView} from "@/lib/domain/project-visibility";
import {orderProjectsForToday, projectPinTier, projectsWithOverdueTasks, projectsWithTodayTasks, reorderProjects} from "@/lib/domain/project-pinning";
import {projectDeletionBackup, restoreDeletedProject, type ProjectDeleteBackup} from "@/lib/domain/project-delete-undo";
import {archiveStatesAfterHistory,changeArchiveState,visibleProjectTasks} from "@/lib/domain/project-archive";
import {LocalEditTracker,sharedState,sameSyncDocument} from "@/lib/sync/local-edit-tracker";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { addDays, addMonths, startOfMonth, differenceInCalendarDays, format, startOfDay } from "date-fns";
import { zhCN, enUS } from "date-fns/locale";
import {useLocale} from "@/components/providers/locale-provider";
import {visibleMonthSegment} from "@/lib/presentation/calendar-header";
import { CalendarDays, Archive, Mail, ChevronDown, ChevronLeft, ChevronRight, Cloud, Diamond, GripVertical, Link2, Pin, Plus, RefreshCw, Settings, Sun, Moon, Monitor, X, CircleHelp, Ellipsis, Globe, HardDrive, Download, Upload, ExternalLink, Copy, Pencil, Trash2, BookOpen, Check } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { dependencyPairKey, uniqueDependencies, relatedDepths, hasCycle, deleteProjectContent, dependencyIsCompleted, dependencyOutputs, pruneDependencyOutputs, taskOutputs, type Task, type TaskType, type TaskOutput, type Dependency, type Port } from "@/lib/domain/schedule";
import { historyOf, commit, undo, redo } from "@/lib/domain/history";
import { createPortal, flushSync } from "react-dom";
import { horizontalWheelDelta, panViewport, wheelBoundaryPan, windowScrollLimit } from "@/lib/presentation/pan";
import { defaultTablePalettes, migrateTablePalettes, tableColorLabels, tableTextColor, type TableColors, type TablePalettes } from "@/lib/presentation/table-colors";
import { categoryDefaults, WORK_TYPE_CATALOG_VERSION, layoutTokens, taskBounds, appearanceFields, appearancePresetValues, snapAppearanceValue, defaultAppearance, restoreAppearance, restoreCategories, migrateCategoryCatalog } from "@/lib/presentation/appearance";
import { moveRow, moveItem, insertItemRow, rowId, canPlaceItem } from "@/lib/domain/rows";
import { ManualDateField } from "@/components/shared/manual-date-field";
import { expandedInset, foldedSide, foldedSlot, portOffset, visiblePortDays, taskBarWidth } from "@/lib/presentation/task-presentation";
import { gridPointAnchor, restoreEditorMode, TaskEditorContent, type EditorMode } from "./task-editor-content";
import type { ReferenceType } from "@floating-ui/react-dom";
import { ExpandingTaskLabel } from "@/features/timeline/expanding-task-label";
import {builtInColorPresets,nextCustomPresetName,restoreCustomColorPresets,type ColorPreset} from "@/lib/presentation/color-presets";

import packageInfo from "@/package.json";
import { AnnouncementsPopover } from "./announcements-popover";
import {RepeatFields} from "./repeat-fields";
import {frequencyLabels, changeOccurrence, dayDifference, calendarShift, type OccurrenceScope} from "@/lib/domain/recurrence";
import {taskPhase} from "@/lib/domain/task-phase";
import {DailyAgenda} from "@/features/inbox/daily-agenda";
import {InboxPanel} from "@/features/inbox/inbox-panel";
import {MobileShell} from "@/features/mobile/mobile-shell";
import {MobileSettings, type MobileSettingsPage} from "@/features/mobile/mobile-settings";
import {MOBILE_HIDE_DONE_KEY,parseFlag,readDevicePref,restoreTheme,THEME_KEY,writeDevicePref} from "@/lib/persistence/device-prefs";
import {ScheduleTodoDialog} from "@/features/mobile/schedule-todo-dialog";
import {placeTodoOnRow, scheduleInboxAsTask, type RowDestination} from "@/lib/domain/inbox-scheduling";
import {entryKey as occurrenceKey, expandEntries, moveEntry, type AgendaEntry} from "@/lib/domain/agenda";
import {MOBILE_LAYOUT_QUERY,layoutFor} from "@/lib/presentation/layout-mode";
import {clampInboxGlass,DEFAULT_INBOX_GLASS,inboxGlassStyle,restoreInbox,inboxKinds,type InboxGlassLevel,type InboxItem,type InboxKind,type InboxSort} from "@/lib/domain/inbox";
import {indexOccurrences, isOccurrence, projectTasksToTodo, reconcileOccurrenceTodos, reconcileTodoList, todoEntries, type OccurrenceEntry} from "@/lib/domain/todo-projection";
import {Tooltip,TooltipProvider,TooltipTrigger,TooltipContent} from "@/components/ui/tooltip";
import {advanceScheduleDocument,backupFilename, createBackup, CURRENT_DATA_VERSION, loadScheduleDocument, parseBackup, type PersistedState,type ScheduleDocument} from "@/lib/persistence/persistence";
import {extractMemoLinks} from "@/lib/domain/memo-links";
import {clampSettingsPanelWidth,migrateInteractionDefaults,storedSettingsWidth,clampSettingsNavWidth,SETTINGS_WIDTH_DEFAULT,SETTINGS_WIDTH_MIN,SETTINGS_WIDTH_MAX,SETTINGS_NAV_DEFAULT,SETTINGS_NAV_MAX,SETTINGS_NAV_MIN} from "@/lib/presentation/settings-layout";
import {clampTaskColumnWidth,collapsedSummaryBounds,COLLAPSED_PROJECT_HEIGHT,PROJECT_COLUMN_WIDTH,TASK_COLUMN_DEFAULT,TASK_COLUMN_MAX,TASK_COLUMN_MIN} from "@/lib/presentation/timeline-layout";
import {restoreWorkTypeColors,replaceWorkType,deleteWorkType,renameWorkType,renameWorkTypeColorMap} from "@/lib/domain/work-types";
import {reconcileTracks,taskTypeForTrack,tracksFromTasks,type TaskTrack} from "@/lib/domain/tracks";
import {createBrowserScheduleStorage,createLocalId,getOrCreateDeviceId,LEGACY_DOCUMENT_BACKUP_KEY,TIMELINE_INDEX_KEY,timelineDocumentKey,type ScheduleStorage} from "@/lib/persistence/storage";
import {obstaclesNearRoute} from "@/lib/presentation/connection-routing";
import {BrowserSyncCheckpointStore,checkpointFrom,documentFingerprint,remoteRevisionChanged,SYNC_CHECKPOINT_KEY_PREFIX,syncScheduleDocument,type CloudScheduleSnapshot,type CloudRevision,type SyncCheckpoint,type SyncResult} from "@/lib/sync/cloud-sync";
import {mergeScheduleDocuments} from "@/lib/sync/merge-documents";
import {deleteCloudTimeline,loadCloudTimelines,loadSyncAccount,renameCloudTimeline,SitesScheduleStore,SyncRequestError,type SyncAccount} from "@/lib/sync/sites-sync";
import {millisecondsUntilNextTodayMarker,todayMarkerFraction,TODAY_BAND_DAYS,restoreTodayMarkerStyle,type TodayMarkerStyle} from "@/lib/presentation/today-marker";
import {loadWebDavConnection,NUTSTORE_WEBDAV_URL,saveWebDavConnection,validateWebDavConnection,WebDavScheduleStore,webDavCheckpointScope,type WebDavConnection} from "@/lib/sync/webdav-sync";
import {activeTimelineId as loadActiveTimelineId,detachCloudTimelines,loadTimelineIndex,mergeTimelineEntries,readTimelineDocument,removeTimeline,saveTimelineIndex,setActiveTimelineId as rememberActiveTimelineId,upsertTimeline,writeTimelineDocument,type TimelineEntry} from "@/lib/persistence/timeline-library";
import {copyTaskSnapshot,parseTaskClipboard,taskFromClipboard,TASK_CLIPBOARD_STORAGE_KEY,type TaskClipboardPayload} from "@/lib/domain/task-clipboard";
import {routeAroundTasks,smoothRoute,type Point} from "@/features/timeline/dependency-routing";
import {buildProjectRows,trackTaskForRow} from "./visible-rows";
import {duration,emptyTask,initialEdges,initialProjects,initialTasks,iso,nextProjectColor,portDate,projectPalette,type PasteAnchor,type Project,type RenderedConnection,type Schedule,type VisibleRow} from "@/features/timeline/model";


function DetailSummary({ label, addLabel, preview }: { label: string; addLabel: string; preview?: string }) {
  return preview?.trim() ? (
    <span className="editor-summary">
      <span className="editor-summary-label">{label}</span>
      <span className="editor-summary-text">{preview}</span>
    </span>
  ) : (
    <span className="editor-empty-field"><Plus size={14} aria-hidden="true"/>{addLabel}</span>
  );
}

const SETTINGS_WIDTH_KEY="schedule-timeline-settings-width";
const SETTINGS_NAV_WIDTH_KEY="schedule-timeline-settings-nav-width";
const TASK_COLUMN_WIDTH_KEY="schedule-timeline-task-column-width";
const SYNC_PROVIDER_KEY="squitle-sync-provider";
const SYNC_ACCOUNT_EMAIL_KEY="squitle-sync-account-email";
const SYNC_DATA_PREFERENCE_KEY="squitle-sync-data-preference";
const SYNC_CONFLICT_BACKUP_KEY="squitle-sync-conflict-backup";
const SYNC_PENDING_DIRTY_KEY="squitle-sync-pending-dirty";
const SITES_REMOTE_CHECK_INTERVAL=5_000;
const WEBDAV_REMOTE_CHECK_INTERVAL=15_000;
const FOLDED_PLACEHOLDER_FRACTION=1/4;
type SyncProvider="local"|"sites"|"webdav";
type SyncDataPreference="ask"|"merge"|"cloud"|"device";
type EdgeLevel="thin"|"regular"|"thick"|"bold";
type ArrowShape="standard"|"wide-triangle"|"wide-chevron";
const restoreArrowShape=(value:unknown):ArrowShape=>value==="wide-triangle"||value==="wide-chevron"?value:"standard";
const arrowDimensions=(shape:ArrowShape,size:number)=>({width:size*(shape==="standard"?1:shape==="wide-triangle"?1.8:2),height:size*(shape==="standard"?1:shape==="wide-triangle"?.65:.6)});
const arrowPath=(x:number,y:number,direction:number,width:number,height:number,shape:ArrowShape)=>`M ${x-width/2} ${y+direction*height} L ${x} ${y} L ${x+width/2} ${y+direction*height}${shape==="wide-chevron"?"":" Z"}`;
type ArrowLevel="small"|"regular"|"large"|"xlarge";
const edgeStrokeByLevel:Record<EdgeLevel,number>={thin:.75,regular:1,thick:1.5,bold:2};
const arrowSizeByLevel:Record<ArrowLevel,number>={small:4,regular:5,large:7,xlarge:9};
const subscribeToHydration=()=>()=>{};

type PersonalDefaults=Partial<{
  general:{editorMode?:EditorMode;hoverSpeed?:"fast"|"medium"|"slow";taskHoverHints?:boolean;insertionDelay?:number};
  timeline:{todayMarkerStyle:TodayMarkerStyle;pinTodayProjects?:boolean;weekStart:0|1;dayWidth:number;timelineRowHeight:number;weekends:boolean;weekBoundaries:boolean};
  tasks:{defaultDays:number;defaultTaskType:TaskType;allowTaskOverlap:boolean;completedMode:"fade"|"normal"|"hide";barHeight:number;barRadius:number;barFill:number;completedOpacity:number};
  links:{handleGap:number;handleWidth:number;autoConnectionSides:boolean;lineOpacity:number;edgeLevel:EdgeLevel;arrowLevel:ArrowLevel;arrowShape:ArrowShape};
  inbox:{inboxKind:InboxKind;inboxCompleted:"show"|"hide";inboxGlass?:InboxGlassLevel};
  appearance:{theme:"light"|"dark"|"system";inboxGlass?:InboxGlassLevel;primaryColor:string;collapsedProjectColor:string;collapsedOpacity:number;colors:Record<string,string>;tablePalettes:TablePalettes};
}>;
const nearestPreset=(value:number,options:readonly number[])=>options.reduce((nearest,option)=>Math.abs(option-value)<Math.abs(nearest-value)?option:nearest,options[0]);
const appearancePresetLabels:Record<keyof typeof appearancePresetValues,Array<[string,number]>>={
  barHeight:[["窄",20],["标准",24],["宽",28],["加宽",32]],
  barRadius:[["方正",0],["轻圆",4],["圆润",8]],
  barFill:[["轻淡",8],["标准",16],["醒目",24],["浓郁",32]],
  completedOpacity:[["更淡",30],["标准",55],["清晰",80]],
  collapsedOpacity:[["更淡",40],["标准",60],["清晰",80],["不透明",100]],
  lineOpacity:[["很淡",8],["标准",22],["清晰",40]],
};
function PresetTabs({value,options,onChange}:{value:string|number;options:Array<[string,string|number]>;onChange:(value:string)=>void}){
  return <Tabs className="settings-preset-control" value={String(value)} onValueChange={onChange}><TabsList>{options.map(([label,option])=><TabsTrigger key={String(option)} value={String(option)}>{label}</TabsTrigger>)}</TabsList></Tabs>;
}
const feedbackEmail = "tzhu_sh@163.com";

export function TimelineApp() {
  const hydrated=useSyncExternalStore(subscribeToHydration,()=>true,()=>false);
  if(!hydrated)return <main aria-busy="true" className="grid min-h-screen place-items-center bg-[var(--background)] text-[var(--foreground)]"><span className="toolbar-wordmark" aria-label="SquiTLe">SquiTLe</span></main>;
  return <TimelineWorkspace/>;
}

// Mount DOM-dependent effects only with the workspace, never with its loading shell.
function TimelineWorkspace() {
  const {language,setLanguage,t}=useLocale();
  const displayWorkType=(type:string)=>t(type);
  const [history, setHistory] = useState(() => {const tasks=initialTasks();return historyOf<Schedule>({ projects: initialProjects(), tasks, edges: initialEdges(), tracks:tracksFromTasks(tasks), inbox:[] });});
  const { projects, tasks, edges, tracks, inbox } = history.present;
  const activeProjects = useMemo(() => projects.filter(project => !project.archivedAt), [projects]);
  const archivedProjects = useMemo(() => projects.filter(project => project.archivedAt)
    .sort((a,b) => b.archivedAt!.localeCompare(a.archivedAt!)), [projects]);
  const activeTasks = useMemo(() => visibleProjectTasks(tasks,projects,tracks), [tasks,projects,tracks]);
  const archivedTracks = useMemo(() => tracks.filter(track => track.archivedAt)
    .sort((a,b) => b.archivedAt!.localeCompare(a.archivedAt!)), [tracks]);
  const archivedTasks = useMemo(() => tasks.filter(task => task.archivedAt)
    .sort((a,b) => b.archivedAt!.localeCompare(a.archivedAt!)), [tasks]);
  const [archiveOpen, setArchiveOpen] = useState<"project"|"track"|"task"|null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [archiveUndo, setArchiveUndo] = useState<{timelineId:string; kind:"project"|"track"; id:string; name:string} | null>(null);
  useEffect(() => {
    if (!archiveUndo) return;
    const timer = setTimeout(() => setArchiveUndo(null), 5000);
    return () => clearTimeout(timer);
  }, [archiveUndo]);
  const changeSchedule = useCallback((change: (state: Schedule) => Schedule) => setHistory(current => commit(current, state=>{const next=change(state);return {...next,tracks:reconcileTracks(next.tasks,next.tracks)};})), []);
  const [selectedTask, setSelectedTask] = useState<string | null>(null);
  const [barMenu, setBarMenu] = useState<BarMenuAnchor | null>(null);
  const [pasteAnchor,setPasteAnchor]=useState<PasteAnchor|null>(null);
  const [locatedTask,setLocatedTask]=useState<string|null>(null);
  const locateTaskTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [hoveredEdge,setHoveredEdge]=useState<{id:string;x:number;y:number;above:boolean}|null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const timeline = useRef<HTMLDivElement>(null);
  type LinkGesture = { pointerId:number; edgeId?:string; movingEnd?:"source"|"target"; source:Port; from:Point; to:Point; target:Port|null };
  const linkGesture = useRef<LinkGesture|null>(null);
  const linkMoveFrame=useRef<number|null>(null);
  const pendingLinkPointer=useRef<{clientX:number;clientY:number}|null>(null);
  const [linkPreview,setLinkPreview] = useState<{source:Port;from:Point;to:Point;target:Port|null;edgeId?:string;movingEnd?:"source"|"target"}|null>(null);
  const pan = useRef<{pointerId:number;startX:number;lastX:number;moved:boolean}|null>(null);
  const panFrame=useRef<number|null>(null);
  const pendingPanX=useRef<number|null>(null);
  const suppressPanClick = useRef(false);
  const [panning,setPanning] = useState(false);
  const [viewportWidth,setViewportWidth] = useState(1400);
  const [taskColumnWidth,setTaskColumnWidth]=useState(()=>{if(typeof window==="undefined")return TASK_COLUMN_DEFAULT;const raw=localStorage.getItem(TASK_COLUMN_WIDTH_KEY);const saved=raw===null||raw.trim()===""?NaN:Number(raw);return Number.isFinite(saved)?Math.max(TASK_COLUMN_MIN,Math.min(TASK_COLUMN_MAX,saved)):TASK_COLUMN_DEFAULT;});
  const displayedTaskColumnWidth=clampTaskColumnWidth(taskColumnWidth,viewportWidth);
  const taskColumnDrag=useRef<{pointerId:number;startX:number;startWidth:number}|null>(null);
  const [ready, setReady] = useState(false);
  const [timelines,setTimelines]=useState<TimelineEntry[]>([]);
  const [activeTimelineId,setActiveTimelineId]=useState("");
  const projectFilter = useProjectVisibility(activeTimelineId, activeProjects);
  const visibleProjects = projectFilter.visible;
  const [timelineDrafts,setTimelineDrafts]=useState<Record<string,string>>({});
  const [pendingTimelineDelete,setPendingTimelineDelete]=useState<TimelineEntry|null>(null);
  const scheduleStorageRef=useRef<ScheduleStorage<unknown>|null>(null);
  const scheduleDocumentRef=useRef<ScheduleDocument|null>(null);
  const localEditTracker=useRef(new LocalEditTracker());
  const renderedSyncState=useRef("");
  const syncContextRef=useRef("");
  const deviceIdRef=useRef("");
  const saveQueueRef=useRef<Promise<void>>(Promise.resolve());
  // Page-level baseline: the document version this tab last loaded or wrote. A stored
  // document that differs from it was written by another tab.
  const loadedBaselineRef=useRef<{documentId:string;revision:number;fingerprint:string}|null>(null);
  const checkpointBaselineRef=useRef(new Map<string,CloudRevision|null>());
  const pendingLocalSaveRef=useRef(0);
  const tabConflictRef=useRef<ScheduleDocument|null>(null);
  const [tabConflict,setTabConflict]=useState<ScheduleDocument|null>(null);
  const webDavPausedDocRef=useRef<string|null>(null);
  const adoptDocument=(document:ScheduleDocument)=>{
    scheduleDocumentRef.current=document;
    loadedBaselineRef.current={documentId:document.documentId,revision:document.revision,fingerprint:documentFingerprint(document)};
  };
  const externalDocument=():ScheduleDocument|null=>{
    const base=loadedBaselineRef.current;if(!base)return null;
    const stored=readTimelineDocument(localStorage,base.documentId);
    if(!stored||stored.documentId!==base.documentId)return null;
    return stored.revision!==base.revision||documentFingerprint(stored)!==base.fingerprint?stored:null;
  };
  const checkpointStore=(scope:string)=>{
    const store=new BrowserSyncCheckpointStore(localStorage,scope);
    const remember=(documentId:string,revision:CloudRevision|null)=>checkpointBaselineRef.current.set(`${scope}|${documentId}`,revision);
    return {
      load:(documentId:string)=>store.load(documentId),
      save:(checkpoint:SyncCheckpoint)=>{store.save(checkpoint);remember(checkpoint.documentId,checkpoint.serverRevision);},
      clear:(documentId:string)=>{store.clear(documentId);remember(documentId,null);},
      // True when another tab moved this checkpoint since this tab last read or wrote it.
      advancedElsewhere:(documentId:string)=>{
        const key=`${scope}|${documentId}`,stored=store.load(documentId)?.serverRevision??null;
        const known=checkpointBaselineRef.current.has(key);const baseline=checkpointBaselineRef.current.get(key);
        remember(documentId,stored);
        return known&&baseline!==stored;
      },
    };
  };
  const readPendingDirty=():string[]=>{try{const value=JSON.parse(localStorage.getItem(SYNC_PENDING_DIRTY_KEY)??"[]");return Array.isArray(value)?value.filter((item):item is string=>typeof item==="string"):[];}catch{return [];}};
  const markPendingDirty=(documentId:string)=>{const current=readPendingDirty();if(!current.includes(documentId))try{localStorage.setItem(SYNC_PENDING_DIRTY_KEY,JSON.stringify([...current,documentId]));}catch{}};
  const clearPendingDirty=(documentId:string)=>{const current=readPendingDirty();if(current.includes(documentId))try{localStorage.setItem(SYNC_PENDING_DIRTY_KEY,JSON.stringify(current.filter(item=>item!==documentId)));}catch{}};
  const detachCloudIndex=()=>{const next=detachCloudTimelines(loadTimelineIndex(localStorage));try{saveTimelineIndex(localStorage,next);}catch{}setTimelines(next);};
  const [zoom, setZoom] = useState<"day" | "week" | "month">("day");
  const [anchor, setAnchor] = useState(() => addDays(startOfDay(new Date()), -7));
  const [todayMarkerTime,setTodayMarkerTime]=useState(()=>new Date());
  const todayKey=iso(todayMarkerTime);
  const [todayMarkerStyle,setTodayMarkerStyle]=useState<TodayMarkerStyle>("band");
  const [pinTodayProjects,setPinTodayProjects]=useState(true);
  const [scrollOffset,setScrollOffset]=useState(0);
  const [creationMonth,setCreationMonth]=useState<string|null>(null);
  const [endingMonth,setEndingMonth]=useState("");
  const explicitEndDate = useRef(false);
  const [pendingOccurrenceDelete, setPendingOccurrenceDelete] = useState<{
    seriesId: string; slot: string; title: string; startTodoUndo?: () => void;
  } | null>(null);
  const [occurrenceEdit, setOccurrenceEdit] = useState<{seriesId: string; slot: string; scope: OccurrenceScope} | null>(null);
  const [editing, setEditing] = useState<Task | null>(null);
  const [editingEdges, setEditingEdges] = useState<Dependency[]>([]);
  const [newTaskOutput,setNewTaskOutput]=useState("");
  const [editingEdge,setEditingEdge]=useState<Dependency|null>(null);
  const [edgeSourceOutputs,setEdgeSourceOutputs]=useState<TaskOutput[]>([]);
  const [newEdgeOutput,setNewEdgeOutput]=useState("");
  const [confirmPreferenceReset,setConfirmPreferenceReset]=useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsCategory,setSettingsCategory]=useState<"general"|"sync"|"timeline"|"tasks"|"links"|"inbox"|"appearance">("general");
  const [editorMode,setEditorMode]=useState<EditorMode>("adjacent");
  const [editorAnchor, setEditorAnchor] = useState<ReferenceType | null>(null);
  const [wideScreen,setWideScreen]=useState(false);
  const [windowWidth,setWindowWidth]=useState(()=>typeof window!=="undefined"?window.innerWidth:1280);
  const [narrowScreen,setNarrowScreen]=useState(()=>typeof window!=="undefined"&&window.matchMedia(MOBILE_LAYOUT_QUERY).matches);
  const layoutMode=layoutFor(narrowScreen);
  const mobile=layoutMode==="mobile";
  const [mobileDate,setMobileDate]=useState(()=>iso(new Date()));
  const [scheduleTodo,setScheduleTodo]=useState<InboxItem|null>(null);
  const headerRef=useRef<HTMLElement>(null);
  const settingsPanelRef=useRef<HTMLDivElement>(null);
  const settingsLayoutRef=useRef<HTMLDivElement>(null);
  const [panelTop,setPanelTop]=useState(88);
  const [settingsWidth,setSettingsWidth]=useState(()=>{if(typeof window==="undefined")return SETTINGS_WIDTH_DEFAULT;return storedSettingsWidth(localStorage.getItem(SETTINGS_WIDTH_KEY),SETTINGS_WIDTH_MIN,SETTINGS_WIDTH_MAX)??SETTINGS_WIDTH_DEFAULT;});
  const [settingsNavWidth,setSettingsNavWidth]=useState(()=>{if(typeof window==="undefined")return SETTINGS_NAV_DEFAULT;return storedSettingsWidth(localStorage.getItem(SETTINGS_NAV_WIDTH_KEY),SETTINGS_NAV_MIN,SETTINGS_NAV_MAX)??SETTINGS_NAV_DEFAULT;});
  const settingsNavWidthRef=useRef(settingsNavWidth);
  const settingsPanelDrag=useRef<{pointerId:number;startX:number;startWidth:number}|null>(null);
  const settingsNavDrag=useRef<{pointerId:number}|null>(null);
  const settingsWidthRef=useRef(settingsWidth);
  const [settingsResizing,setSettingsResizing]=useState(false);
  const [dateErrors,setDateErrors]=useState<Record<string,boolean>>({});
  const [syncProvider,setSyncProvider]=useState<SyncProvider>("local");
  const [syncDataPreference,setSyncDataPreference]=useState<SyncDataPreference>(()=>{if(typeof window==="undefined")return "ask";const saved=localStorage.getItem(SYNC_DATA_PREFERENCE_KEY);return saved==="merge"||saved==="cloud"||saved==="device"?saved:"ask";});
  const [syncAccount,setSyncAccount]=useState<SyncAccount|null>(null);
  const [notice, setNotice] = useState("");
  const [syncStatus,setSyncStatus]=useState<"local"|"idle"|"syncing"|"synced"|"conflict"|"error">("local");
  const [webDavEnabled,setWebDavEnabled]=useState(false);
  const [webDavTesting,setWebDavTesting]=useState(false);
  const [webDavService,setWebDavService]=useState<"nutstore"|"custom">(()=>{if(typeof window==="undefined")return "nutstore";const saved=loadWebDavConnection(window.localStorage);return saved&&!saved.url.startsWith("https://dav.jianguoyun.com/")?"custom":"nutstore";});
  const [webDavUrl,setWebDavUrl]=useState(()=>{if(typeof window==="undefined")return NUTSTORE_WEBDAV_URL;return loadWebDavConnection(window.localStorage)?.url??NUTSTORE_WEBDAV_URL;});
  const [webDavUsername,setWebDavUsername]=useState(()=>{if(typeof window==="undefined")return "";return loadWebDavConnection(window.localStorage)?.username??"";});
  const [webDavPassword,setWebDavPassword]=useState(()=>{if(typeof window==="undefined")return "";return loadWebDavConnection(window.localStorage)?.password??"";});
  const [lastSyncedAt,setLastSyncedAt]=useState<string|null>(null);
  const [webDavScope,setWebDavScope]=useState(() => {
    const saved = typeof window !== "undefined" && loadWebDavConnection(window.localStorage);
    return saved ? webDavCheckpointScope(saved) : "";
  });
  const [webDavImport, setWebDavImport] = useState<{connection:WebDavConnection; snapshot:CloudScheduleSnapshot} | null>(null);
  const [pendingCloudChoice,setPendingCloudChoice]=useState<Extract<SyncResult,{status:"initial-choice"|"conflict"}>|null>(null);
  const cloudSyncRunning=useRef(false);
  const cloudSyncQueued=useRef(false);
  const remoteCheckRunning=useRef(false);
  const cloudSyncTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const performCloudSyncRef=useRef<(silent?:boolean)=>Promise<void>>(async()=>undefined);
  useEffect(()=>{
    let active=true;
    const storedValue=localStorage.getItem(SYNC_PROVIDER_KEY);
    // Open-source edition offers local and WebDAV only; a stored Squitle-cloud choice falls back to local.
    if(storedValue==="sites")localStorage.removeItem(SYNC_PROVIDER_KEY);
    const hasWebDav=storedValue==="webdav"&&Boolean(loadWebDavConnection(localStorage));
    const restoreProvider=()=>{if(hasWebDav){setSyncProvider("webdav");setWebDavEnabled(true);setSyncStatus("idle");}};
    void loadSyncAccount().then(account=>{
      if(!active)return;
      setSyncAccount(account);restoreProvider();
      if(!account&&loadTimelineIndex(localStorage).some(item=>item.cloudOnly||item.cloudBacked))detachCloudIndex();
    }).catch(()=>{if(active)restoreProvider();});
    return()=>{active=false;};
  },[]);
  useLayoutEffect(()=>{
    const media=window.matchMedia("(min-width: 900px)");
    const phone=window.matchMedia(MOBILE_LAYOUT_QUERY);
    const update=()=>{setWideScreen(media.matches);setNarrowScreen(phone.matches);setWindowWidth(window.innerWidth);};update();
    media.addEventListener("change",update);phone.addEventListener("change",update);window.addEventListener("resize",update);
    return ()=>{media.removeEventListener("change",update);phone.removeEventListener("change",update);window.removeEventListener("resize",update);};
  },[]);
  // The toolbar header exists only in the Gantt layout; re-measure whenever it mounts.
  useLayoutEffect(()=>{
    const header=headerRef.current;
    if(!header)return;
    const measure=()=>{const height=header.getBoundingClientRect().height;setPanelTop(height+12);document.documentElement.style.setProperty("--app-header-height",height+"px");};
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(header);
    return ()=>{observer.disconnect();document.documentElement.style.removeProperty("--app-header-height");};
  },[mobile]);
  // The mobile layout always edits in a modal sheet; anchored and side editors belong to the Gantt canvas.
  const panelMode=editorMode!=="dialog"&&wideScreen&&!mobile;
  const taskPanelMode=editorMode==="panel"&&wideScreen&&!mobile;
  const adjacentAnchor=editorMode==="adjacent"&&!mobile ? editorAnchor : null;
  const rememberSettingsWidth=useCallback((width:number)=>{const next=clampSettingsPanelWidth(width,typeof window!=="undefined"?window.innerWidth:1280);settingsWidthRef.current=next;setSettingsWidth(next);try{localStorage.setItem(SETTINGS_WIDTH_KEY,String(next));}catch{}return next;},[]);
  const captureSettingsWidth=useCallback(()=>{const element=settingsPanelRef.current;if(wideScreen&&element)rememberSettingsWidth(element.getBoundingClientRect().width);},[wideScreen,rememberSettingsWidth]);
  const startSettingsPanelResize=(event:React.PointerEvent<HTMLButtonElement>)=>{
    if(!wideScreen)return;
    event.preventDefault();event.stopPropagation();
    const startWidth=settingsPanelRef.current?.getBoundingClientRect().width??settingsWidthRef.current;
    settingsPanelDrag.current={pointerId:event.pointerId,startX:event.clientX,startWidth};
    setSettingsResizing(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveSettingsPanelResize=(event:React.PointerEvent<HTMLButtonElement>)=>{
    const active=settingsPanelDrag.current;if(!active||active.pointerId!==event.pointerId)return;
    rememberSettingsWidth(active.startWidth+(event.clientX-active.startX));
  };
  const endSettingsPanelResize=(event:React.PointerEvent<HTMLButtonElement>)=>{
    if(settingsPanelDrag.current?.pointerId!==event.pointerId)return;
    settingsPanelDrag.current=null;setSettingsResizing(false);
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const keySettingsPanelResize=(event:React.KeyboardEvent<HTMLButtonElement>)=>{
    if(event.key==="ArrowLeft"){event.preventDefault();rememberSettingsWidth(settingsWidthRef.current-24);}
    if(event.key==="ArrowRight"){event.preventDefault();rememberSettingsWidth(settingsWidthRef.current+24);}
  };
  const rememberSettingsNavWidth=useCallback((width:number,layoutWidth:number)=>{const next=clampSettingsNavWidth(width,layoutWidth);settingsNavWidthRef.current=next;setSettingsNavWidth(next);try{localStorage.setItem(SETTINGS_NAV_WIDTH_KEY,String(next));}catch{}return next;},[]);
  const resizeSettingsNav=useCallback((clientX:number)=>{const layout=settingsLayoutRef.current;if(!layout)return;const rect=layout.getBoundingClientRect();rememberSettingsNavWidth(clientX-rect.left,rect.width);},[rememberSettingsNavWidth]);
  const startSettingsNavResize=(event:React.PointerEvent<HTMLButtonElement>)=>{if(event.button!==0||!event.isPrimary)return;event.preventDefault();settingsNavDrag.current={pointerId:event.pointerId};event.currentTarget.setPointerCapture(event.pointerId);resizeSettingsNav(event.clientX);};
  const moveSettingsNavResize=(event:React.PointerEvent<HTMLButtonElement>)=>{if(settingsNavDrag.current?.pointerId!==event.pointerId)return;resizeSettingsNav(event.clientX);};
  const endSettingsNavResize=(event:React.PointerEvent<HTMLButtonElement>)=>{if(settingsNavDrag.current?.pointerId!==event.pointerId)return;settingsNavDrag.current=null;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);};
  const keySettingsNavResize=(event:React.KeyboardEvent<HTMLButtonElement>)=>{const layout=settingsLayoutRef.current;if(!layout)return;let next=settingsNavWidth;if(event.key==="ArrowLeft")next-=8;else if(event.key==="ArrowRight")next+=8;else if(event.key==="Home")next=SETTINGS_NAV_MIN;else if(event.key==="End")next=SETTINGS_NAV_MAX;else return;event.preventDefault();rememberSettingsNavWidth(next,layout.getBoundingClientRect().width);};
  const rememberTaskColumnWidth=useCallback((width:number,availableWidth=viewport.current?.clientWidth??viewportWidth)=>{const next=clampTaskColumnWidth(width,availableWidth);setTaskColumnWidth(next);try{localStorage.setItem(TASK_COLUMN_WIDTH_KEY,String(next));}catch{}return next;},[viewportWidth]);
  const startTaskColumnResize=(event:React.PointerEvent<HTMLButtonElement>)=>{if(event.button!==0||!event.isPrimary)return;event.preventDefault();event.stopPropagation();taskColumnDrag.current={pointerId:event.pointerId,startX:event.clientX,startWidth:displayedTaskColumnWidth};event.currentTarget.setPointerCapture(event.pointerId);};
  const moveTaskColumnResize=(event:React.PointerEvent<HTMLButtonElement>)=>{const active=taskColumnDrag.current;if(!active||active.pointerId!==event.pointerId)return;event.preventDefault();rememberTaskColumnWidth(active.startWidth+event.clientX-active.startX);};
  const endTaskColumnResize=(event:React.PointerEvent<HTMLButtonElement>)=>{if(taskColumnDrag.current?.pointerId!==event.pointerId)return;taskColumnDrag.current=null;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);};
  const keyTaskColumnResize=(event:React.KeyboardEvent<HTMLButtonElement>)=>{let next=displayedTaskColumnWidth;if(event.key==="ArrowLeft")next-=8;else if(event.key==="ArrowRight")next+=8;else if(event.key==="Home")next=TASK_COLUMN_MIN;else if(event.key==="End")next=TASK_COLUMN_MAX;else return;event.preventDefault();rememberTaskColumnWidth(next);};
  const sidePresentation=(active:boolean,width:number)=>({
    className:active?"side-editor":undefined,
    style:active?{top:panelTop,left:16,translate:"none",transform:"none",width,maxWidth:"calc(100vw - 32px)",maxHeight:`calc(100dvh - ${panelTop+16}px)`}:undefined,
    onInteractOutside:(event:Event)=>{if(active&&(event.target as Element)?.closest?.('button,input,select,textarea,[role="menuitem"],[role="option"],[role="button"]'))event.preventDefault();}
  });
  const editorPresentation=sidePresentation(panelMode,360);
  const [theme,setTheme]=useState<"light"|"dark"|"system">("system");
  // Phone-only view preference; the shared completedMode keeps driving the desktop Gantt.
  const [mobileHideDone,setMobileHideDone]=useState<boolean|null>(()=>typeof window==="undefined"?null:parseFlag(readDevicePref(localStorage,MOBILE_HIDE_DONE_KEY)));
  const [mobileSettingsPage,setMobileSettingsPage]=useState<MobileSettingsPage>("root");
  const [primaryColor,setPrimaryColor]=useState("#4C7EF3");
  const [collapsedProjectColor,setCollapsedProjectColor]=useState(categoryDefaults.整理);
  const [colors,setColors]=useState<Record<string,string>>(categoryDefaults);
  const workTypes=Object.keys(colors);
  const fallbackType=workTypes[0]??"整理";
  const fallbackColor=colors[fallbackType]??categoryDefaults.整理;
  const [appearance,setAppearance]=useState(defaultAppearance);
  const [categoryFilter,setCategoryFilter]=useState<string|null>(null);
  const [timelineRowHeight,setTimelineRowHeight]=useState(64);
  const [dayWidth,setDayWidth]=useState(54);
  const [weekStart,setWeekStart]=useState<0|1>(1);
  const [defaultTaskType,setDefaultTaskType]=useState<TaskType>("算法/仿真");
  const [allowTaskOverlap,setAllowTaskOverlap]=useState(false);
  const [hoverSpeed,setHoverSpeed]=useState<"fast"|"medium"|"slow">("medium");
  const [taskHoverHints,setTaskHoverHints]=useState(true);
  const [completedMode,setCompletedMode]=useState<"fade"|"normal"|"hide">("fade");
  const [insertionDelay,setInsertionDelay]=useState(300);
  const [inboxCompleted,setInboxCompleted]=useState<"show"|"hide">("show");
  const [inboxGlass,setInboxGlass]=useState<InboxGlassLevel>(DEFAULT_INBOX_GLASS);
  const [inboxSize,setInboxSize]=useState({width:320,height:280});
  const {top:barTop,bottom:barBottom}=taskBounds(appearance.barHeight,timelineRowHeight);
  const {top:summaryBarTop,bottom:summaryBarBottom,height:summaryBarHeight}=collapsedSummaryBounds(appearance.barHeight);
  useEffect(()=>{
    const root=document.documentElement;
    root.style.setProperty("--bar-height",appearance.barHeight+"px");
    root.style.setProperty("--bar-radius",appearance.barRadius+"px");
    root.style.setProperty("--bar-fill",appearance.barFill+"%");
    root.style.setProperty("--bar-hover-fill",Math.min(appearance.barFill+8,40)+"%");
    root.style.setProperty("--completed-opacity",String(appearance.completedOpacity/100));
    root.style.setProperty("--collapsed-summary-opacity",String(appearance.collapsedOpacity/100));
    root.style.setProperty("--collapsed-summary-hover-opacity",String(Math.min(100,appearance.collapsedOpacity+20)/100));
    root.style.setProperty("--line-opacity",appearance.lineOpacity+"%");
    root.style.setProperty("--task-hover-duration",{fast:160,medium:280,slow:460}[hoverSpeed]+"ms");
    root.style.setProperty("--primary",primaryColor);
    root.style.setProperty("--primary-hover",`color-mix(in srgb, ${primaryColor} 84%, black)`);
    root.style.setProperty("--category-paper",colors.论文??Object.values(colors)[0]);
    root.style.setProperty("--category-experiment",colors["算法/仿真"]??Object.values(colors)[0]);
    root.style.setProperty("--category-engineering",colors.工程??Object.values(colors)[0]);
    root.style.setProperty("--category-other",colors.整理??Object.values(colors)[0]);
  },[appearance,colors,hoverSpeed,primaryColor]);
  const [tablePalettes,setTablePalettes]=useState<TablePalettes>(defaultTablePalettes);
  const [customColorPresets,setCustomColorPresets]=useState<ColorPreset[]>([]);
  const [presetName,setPresetName]=useState("");
  const [resolvedTheme,setResolvedTheme]=useState<"light"|"dark">("light");
  const [handleGap,setHandleGap]=useState(4);
  const lastScroll=useRef(0);
  useEffect(()=>{
    const media=window.matchMedia("(prefers-color-scheme: dark)");
    const apply=()=>{const dark=theme==="dark"||(theme==="system"&&media.matches);const mode=dark?"dark":"light";const root=document.documentElement;root.dataset.theme=mode;root.classList.toggle("dark",dark);setResolvedTheme(mode);for(const [key,color] of Object.entries(tablePalettes[mode])){root.style.setProperty(`--table-${key}`,color);root.style.setProperty(`--table-${key}-text`,tableTextColor(color));}};
    apply();media.addEventListener("change",apply);return()=>media.removeEventListener("change",apply);
  },[theme,tablePalettes]);
  useEffect(()=>{
    const root=document.documentElement;
    const style=inboxGlassStyle(inboxGlass);
    root.dataset.glass=style.enabled?"on":"off";
    root.style.setProperty("--inbox-glass-alpha-light",`${style.alphaLight}%`);
    root.style.setProperty("--inbox-glass-alpha-dark",`${style.alphaDark}%`);
    root.style.setProperty("--inbox-glass-blur",`${style.blurPx}px`);
    root.style.setProperty("--inbox-glass-saturate",String(style.saturate));
    root.style.setProperty("--surface-glass-alpha-light",`${style.surfaceAlphaLight}%`);
    root.style.setProperty("--surface-glass-alpha-dark",`${style.surfaceAlphaDark}%`);
    root.style.setProperty("--surface-glass-blur",`${style.surfaceBlurPx}px`);
    root.style.setProperty("--surface-glass-saturate",String(style.surfaceSaturate));
  },[inboxGlass]);
  const [handleWidth,setHandleWidth]=useState(6);
  const [edgeLevel,setEdgeLevel]=useState<EdgeLevel>("regular");
  const [arrowShape,setArrowShape]=useState<ArrowShape>("standard");
  const [arrowLevel,setArrowLevel]=useState<ArrowLevel>("regular");
  const [personalDefaults,setPersonalDefaults]=useState<PersonalDefaults>({});
  const edgeStroke=edgeStrokeByLevel[edgeLevel],arrowSize=arrowSizeByLevel[arrowLevel];
  const {width:arrowWidth,height:arrowHeight}=arrowDimensions(arrowShape,arrowSize);
  const [autoConnectionSides,setAutoConnectionSides]=useState(true);
  const [defaultDays,setDefaultDays]=useState(4);
  const [inboxKind,setInboxKind]=useState<InboxKind>("checklist");
  const [inboxSort,setInboxSort]=useState<InboxSort>("manual");
  const [inboxCollapsed,setInboxCollapsed]=useState(false);
  const [inboxDragging,setInboxDragging]=useState<string|null>(null);
  const [inboxDrop,setInboxDrop]=useState<{left:number;top:number;height:number}|null>(null);
  const todoDeleteBackup=useRef<null|{kind:"occurrence";seriesId:string;slot:string;scope:OccurrenceScope;rule:NonNullable<Task["recurrence"]>}|{kind:"inbox";item:InboxItem;index:number}|{kind:"task";task:Task;track?:TaskTrack;index:number;edges:Dependency[]}>(null);

  const [hoveredTask, setHoveredTask] = useState<string | null>(null);
  const [taskExpansionScales,setTaskExpansionScales]=useState<Record<string,number>>({});
  const registerTaskExpansion=useCallback((id:string,scale:number)=>setTaskExpansionScales(current=>current[id]===scale?current:{...current,[id]:scale}),[]);
  const [rowPreview,setRowPreview]=useState<Task[]|null>(null);
  const rowPreviewRef=useRef<Task[]|null>(null);
  const rowGesture=useRef<{taskId:string;projectId:string;pointerId:number;startY:number;active:boolean;target:string}|null>(null);
  const ROW_MOTION_MS=220;
  const ROW_MOTION_EASING="cubic-bezier(.2,.8,.2,1)";
  const rowPositions=useRef(new Map<string,number>());
  const rowAnimations=useRef(new Map<HTMLElement,Animation>());
  const projectHeights=useRef(new Map<string,number>());
  const projectHeightAnimations=useRef(new Map<HTMLElement,Animation>());
  const projectOverlayAnimations=useRef(new Map<HTMLElement,Animation>());
  const projectEnterAnimations=useRef(new Map<HTMLElement,Animation>());
  const animatedTransitionTokens=useRef(new Map<string,number>());
  const dragCounterAnimations=useRef(new Map<HTMLElement,Animation>());
  const [rowDrag, setRowDrag] = useState<{ taskId: string; projectId: string } | null>(null);
  const [projectPreview,setProjectPreview]=useState<Project[]|null>(null);
  const projectPreviewRef=useRef<Project[]|null>(null);
  const projectGesture=useRef<{projectId:string;pointerId:number;startY:number;active:boolean;target:string}|null>(null);
  const [projectDrag,setProjectDrag]=useState<string|null>(null);
  // Only notices for a history change offer the history undo action.
  const [undoableNotice,setUndoableNotice]=useState("");
  const notifyUndoable=useCallback((message:string)=>{setNotice(message);setUndoableNotice(message);},[]);
  const importInputRef=useRef<HTMLInputElement>(null);
  const [pendingImport,setPendingImport]=useState<{name:string;state:PersistedState}|null>(null);
  const [pendingProjectDelete,setPendingProjectDelete]=useState<{project:Project;cascade:boolean}|null>(null);
  const projectDeleteBackup=useRef<ProjectDeleteBackup|null>(null);
  const [projectUndoSeconds,setProjectUndoSeconds]=useState(0);
  const [noticeHovered,setNoticeHovered]=useState(false);
  useEffect(()=>{if(notice)return;queueMicrotask(()=>setNoticeHovered(false));},[notice]);
  useEffect(()=>{if(!notice||noticeHovered||projectUndoSeconds>0)return;const timer=setTimeout(()=>setNotice(""),mobile&&notice===undoableNotice?4000:2000);return()=>clearTimeout(timer);},[notice,noticeHovered,projectUndoSeconds,mobile,undoableNotice]);
  useEffect(()=>{if(projectUndoSeconds<=0)return;const timer=setTimeout(()=>setProjectUndoSeconds(value=>Math.max(0,value-1)),1000);return()=>clearTimeout(timer);},[projectUndoSeconds]);
  useEffect(()=>{if(projectUndoSeconds===0)projectDeleteBackup.current=null;},[projectUndoSeconds]);
  const [editError, setEditError] = useState("");
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectColor, setNewProjectColor] = useState(projectPalette[0]);
  const [editingProjectId,setEditingProjectId]=useState<string|null>(null);
  const pendingMenuEditor=useRef<{key:string;open:()=>void}|null>(null);
  const projectNameComposing=useRef(false);
  const taskEditorComposing=useRef(false);
  const [customTypeOpen,setCustomTypeOpen]=useState(false);
  const [customTypeName,setCustomTypeName]=useState("");
  const [customTypeColor,setCustomTypeColor]=useState("#6B8AFD");
  const [workTypeDrafts,setWorkTypeDrafts]=useState<Record<string,string>>({});
  const [pendingWorkTypeDelete,setPendingWorkTypeDelete]=useState<string|null>(null);
  const [editingTrack,setEditingTrack]=useState<TaskTrack|null>(null);
  const [collapsedTracks,setCollapsedTracks]=useState<Set<string>>(new Set());
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(new Set());
  type ProjectTransition={
    token:number;
    mode:"collapsing"|"expanding";
    fromHeight:number;
    toHeight:number;
    exitingRows:Array<{row:VisibleRow;relTop:number;height:number}>;
  };
  const [projectTransitions,setProjectTransitions]=useState<Map<string,ProjectTransition>>(new Map());
  const projectTransitionTimers=useRef(new Map<string,ReturnType<typeof setTimeout>>());
  const projectTransitionToken=useRef(0);
  type Insertion={projectId:string;before?:string;top:number;phase:"pending"|"hint"|"ready"};
  const [insertion,setInsertion]=useState<Insertion|null>(null);
  const insertionRef=useRef<Insertion|null>(null);
  const insertionTimers=useRef<ReturnType<typeof setTimeout>[]>([]);
  const [drag, setDrag] = useState<{ id: string; startX: number; startY:number; startRowTop:number; previewY:number; previewCells: number; moved: boolean } | null>(null);
  const [resize, setResize] = useState<{ id: string; edge: "start" | "end"; startX: number; previewDays: number; moved: boolean } | null>(null);
  const clearInsertion=()=>{
    insertionTimers.current.forEach(clearTimeout);insertionTimers.current=[];insertionRef.current=null;setInsertion(null);
  };
  useEffect(()=>{
    const cancel=(event?:KeyboardEvent)=>{if(!event||event.key==="Escape"){clearInsertion();if(event)setDrag(null);}};
    const blur=()=>{clearInsertion();setDrag(null);};
    window.addEventListener("keydown",cancel);window.addEventListener("blur",blur);
    return()=>{insertionTimers.current.forEach(clearTimeout);window.removeEventListener("keydown",cancel);window.removeEventListener("blur",blur);};
  },[]);
  const dragFrame=useRef<number|null>(null);
  const pendingDragPointer=useRef<{taskId:string;clientX:number;clientY:number}|null>(null);
  const resizeFrame=useRef<number|null>(null);
  const pendingResizePointer=useRef<{taskId:string;clientX:number}|null>(null);
  const suppressEdit = useRef<string | null>(null);
  useEffect(()=>()=>{
    if(panFrame.current!==null)cancelAnimationFrame(panFrame.current);
    if(dragFrame.current!==null)cancelAnimationFrame(dragFrame.current);
    if(resizeFrame.current!==null)cancelAnimationFrame(resizeFrame.current);
    if(linkMoveFrame.current!==null)cancelAnimationFrame(linkMoveFrame.current);
  },[]);

  useEffect(()=>{const layout=settingsLayoutRef.current;if(!layout||!settingsOpen||!wideScreen)return;const observer=new ResizeObserver(()=>{const next=clampSettingsNavWidth(settingsNavWidthRef.current,layout.getBoundingClientRect().width);if(next!==settingsNavWidthRef.current)rememberSettingsNavWidth(next,layout.getBoundingClientRect().width);});observer.observe(layout);return()=>observer.disconnect();},[settingsOpen,wideScreen,rememberSettingsNavWidth]);

  const applyPersistedState=(state:PersistedState,origin:"restore"|"edit"="restore")=>{
        projectDeleteBackup.current=null;
        todoDeleteBackup.current=null;
        setProjectUndoSeconds(0);setUndoableNotice("");setNotice("");setArchiveUndo(null);
        setPendingProjectDelete(null);setPendingOccurrenceDelete(null);setScheduleTodo(null);setBarMenu(null);
        if(origin==="restore")localEditTracker.current.restore();
        const restoredTasks=state.tasks as Task[];
        const restored:Schedule = { projects: state.projects as Project[], tasks: restoredTasks, edges: uniqueDependencies(state.edges as Dependency[]), tracks:reconcileTracks(restoredTasks,state.tracks as TaskTrack[]), inbox:restoreInbox(state.inbox) };
        const restoredColors=migrateCategoryCatalog(state.categoryColors,state.workTypeCatalogVersion);
        for(const task of restored.tasks)if(task.type&&!restoredColors[task.type])restoredColors[task.type]=categoryDefaults["idea与思考"];
        for(const track of restored.tracks)if(track.type&&!restoredColors[track.type])restoredColors[track.type]=categoryDefaults["idea与思考"];
        if(inboxKinds.includes(state.inboxKind))setInboxKind(state.inboxKind);
        if(["manual","urgency","date"].includes(state.inboxSort))setInboxSort(state.inboxSort);
        setInboxCollapsed(state.inboxCollapsed===true);
        setCollapsedTracks(new Set(Array.isArray(state.collapsedTracks)?state.collapsedTracks:[]));
        setCollapsedProjects(new Set(state.collapsed ?? []));
        setEditorMode(restoreEditorMode(state.editorMode));
        setTheme(restoreTheme(readDevicePref(localStorage,THEME_KEY),state.theme));
        setTablePalettes(migrateTablePalettes(state.tablePalettes,state.paletteVersion));
        if(typeof state.primaryColor==="string"&&/^#[0-9a-f]{6}$/i.test(state.primaryColor))setPrimaryColor(state.primaryColor);
        if(typeof state.collapsedProjectColor==="string"&&/^#[0-9a-f]{6}$/i.test(state.collapsedProjectColor))setCollapsedProjectColor(state.collapsedProjectColor);
        setColors(restoredColors);
        setCustomColorPresets(restoreCustomColorPresets(state.customColorPresets));
        setAppearance(restoreAppearance(state.appearance));
        setTodayMarkerStyle(restoreTodayMarkerStyle(state.todayMarkerStyle));
        setPinTodayProjects(typeof state.pinTodayProjects==="boolean"?state.pinTodayProjects:true);
        if(Number.isFinite(state.handleGap))setHandleGap(nearestPreset(state.handleGap,[2,4,8,12]));
        if(Number.isFinite(state.handleWidth))setHandleWidth(nearestPreset(state.handleWidth,[4,6,8,10]));
        if(["thin","regular","thick","bold"].includes(state.edgeLevel))setEdgeLevel(state.edgeLevel);
        if(["small","regular","large","xlarge"].includes(state.arrowLevel))setArrowLevel(state.arrowLevel);
        setArrowShape(restoreArrowShape(state.arrowShape));
        setPersonalDefaults(migrateInteractionDefaults(state.personalDefaults??{}));
        if(typeof state.autoConnectionSides==="boolean")setAutoConnectionSides(state.autoConnectionSides);
        if(Number.isFinite(state.defaultDays))setDefaultDays(Math.max(1,Math.min(365,Math.round(state.defaultDays))));
        if(Number.isFinite(state.timelineRowHeight))setTimelineRowHeight(nearestPreset(state.timelineRowHeight,[48,64,76,88]));
        if(Number.isFinite(state.dayWidth))setDayWidth(nearestPreset(state.dayWidth,[36,54,68,80]));
        if(state.weekStart===0||state.weekStart===1)setWeekStart(state.weekStart);
        if(typeof state.defaultTaskType==="string"&&restoredColors[state.defaultTaskType])setDefaultTaskType(state.defaultTaskType);else setDefaultTaskType(Object.keys(restoredColors)[0]);
        if(typeof state.allowTaskOverlap==="boolean")setAllowTaskOverlap(state.allowTaskOverlap);
        if(["fast","medium","slow"].includes(state.hoverSpeed))setHoverSpeed(state.hoverSpeed);
        if(typeof state.taskHoverHints==="boolean")setTaskHoverHints(state.taskHoverHints);
        if(["fade","normal","hide"].includes(state.completedMode))setCompletedMode(state.completedMode);
        if(Number.isFinite(state.insertionDelay))setInsertionDelay(nearestPreset(state.insertionDelay,[150,300,600]));
        if(state.inboxCompleted==="show"||state.inboxCompleted==="hide")setInboxCompleted(state.inboxCompleted);
        if(state.inboxGlass!==undefined)setInboxGlass(clampInboxGlass(state.inboxGlass));
        {const width=storedSettingsWidth(localStorage.getItem(SETTINGS_WIDTH_KEY),SETTINGS_WIDTH_MIN,SETTINGS_WIDTH_MAX)??storedSettingsWidth(state.settingsWidth,SETTINGS_WIDTH_MIN,SETTINGS_WIDTH_MAX);if(width!==undefined){settingsWidthRef.current=width;setSettingsWidth(width);}}
        const savedSize=state.inboxSize as {width?:number;height?:number}|undefined;
        if(Number.isFinite(savedSize?.width)&&Number.isFinite(savedSize?.height))setInboxSize({width:Math.max(260,Math.min(720,savedSize!.width!)),height:Math.max(160,Math.min(720,savedSize!.height!))});
        setHistory(historyOf(restored));
  };
  useEffect(() => {
    let active=true;
    deviceIdRef.current=getOrCreateDeviceId(window.localStorage);
    void (async()=>{try {
      const library=loadTimelineIndex(localStorage);
      const requestedId=loadActiveTimelineId(localStorage);
      const localEntry=library.find(item=>item.documentId===requestedId&&!item.cloudOnly)??library.find(item=>!item.cloudOnly);
      const libraryDocument=localEntry?readTimelineDocument(localStorage,localEntry.documentId):null;
      if(libraryDocument){
        const document=loadScheduleDocument(libraryDocument,deviceIdRef.current).document;
        writeTimelineDocument(localStorage,document);
        adoptDocument(document);
        scheduleStorageRef.current=createBrowserScheduleStorage<unknown>(localStorage,timelineDocumentKey(document.documentId));
        rememberActiveTimelineId(localStorage,document.documentId);
        if(active){setTimelines(library);setActiveTimelineId(document.documentId);applyPersistedState(document.data);setReady(true);}return;
      }
      const exampleTasks=initialTasks();
      const restored: Schedule = { projects: initialProjects(), tasks: exampleTasks, edges: initialEdges(), tracks:tracksFromTasks(exampleTasks), inbox:[] };
      const legacyStorage=createBrowserScheduleStorage<unknown>(window.localStorage);
      const unified = (await legacyStorage.load()).data;
      let document:ScheduleDocument|null=null;
      if (unified) {
        const loaded=loadScheduleDocument(unified,deviceIdRef.current);
        document={...loaded.document,title:loaded.document.title||"我的 TimeLine"};
        if(loaded.legacy)try{if(!localStorage.getItem(LEGACY_DOCUMENT_BACKUP_KEY))localStorage.setItem(LEGACY_DOCUMENT_BACKUP_KEY,JSON.stringify(unified));}catch{}
      } else {
        const savedProjects = localStorage.getItem("research-gantt-projects");
        const restoredProjects: Project[] = savedProjects ? JSON.parse(savedProjects) : initialProjects();
        const savedTasks = localStorage.getItem("research-gantt-tasks");
        const legacy: Array<Partial<Task> & { projectId?: string; project?: string; dependsOn?: string; status?: string }> = savedTasks ? JSON.parse(savedTasks) : [];
        if (restoredProjects.length) restored.projects = restoredProjects;
        if (savedTasks) {
          const migrated: Task[] = legacy.map((task, i) => {
            const project = restoredProjects.some(p => p.id === task.projectId) ? task.projectId! : restoredProjects[0]?.id ?? "p1";
            return { id: task.id || createLocalId(), title: task.title || "未命名事项", projectIds: [project], order: { [project]: i },
              type: (task.type==="其他"?"整理":task.type || task.project || "整理") as TaskType, start: task.start || iso(new Date()), end: task.end || task.start || iso(new Date()), done: task.status === "已完成", milestone: task.milestone };
          });
          restored.tasks = migrated;
          restored.tracks = tracksFromTasks(migrated);
          restored.edges = legacy.flatMap(task => {
            const source = migrated.find(t => t.id === task.dependsOn); const target = migrated.find(t => t.id === task.id);
            return source && target ? [{ id: createLocalId(), source: { taskId: source.id, day: duration(source), side: "bottom" as const }, target: { taskId: target.id, day: 0, side: "top" as const } }] : [];
          });
        }
        const collapsed = localStorage.getItem("research-gantt-collapsed-projects");
        if (collapsed) setCollapsedProjects(new Set(JSON.parse(collapsed)));
      }
      if(!document){
        const state={dataVersion:CURRENT_DATA_VERSION,projects:restored.projects,tasks:restored.tasks,edges:restored.edges,tracks:restored.tracks,inbox:restored.inbox} as PersistedState;
        document={...advanceScheduleDocument(state,null,deviceIdRef.current,undefined,createLocalId),title:"我的 TimeLine"};
      }
      writeTimelineDocument(localStorage,document);
      const next=upsertTimeline(localStorage,{documentId:document.documentId,title:document.title||"我的 TimeLine",updatedAt:document.updatedAt,temporary:false});
      rememberActiveTimelineId(localStorage,document.documentId);
      adoptDocument(document);
      scheduleStorageRef.current=createBrowserScheduleStorage<unknown>(localStorage,timelineDocumentKey(document.documentId));
      if(active){setTimelines(next);setActiveTimelineId(document.documentId);applyPersistedState(document.data);}
    } catch(error) { console.error("Failed to restore saved timeline",error);if(active)setNotice(t("保存的数据未能读取，原始数据仍保留在浏览器中。")); return; }
    if(active)setReady(true);
    })();
    return()=>{active=false;};
  }, []);
  useEffect(()=>{if(ready)writeDevicePref(localStorage,THEME_KEY,theme);},[ready,theme]);
  useEffect(()=>{
    if(!ready||!syncAccount)return;
    let active=true;
    void loadCloudTimelines().then(cloud=>{if(!active)return;const merged=mergeTimelineEntries(loadTimelineIndex(localStorage),cloud);saveTimelineIndex(localStorage,merged);setTimelines(merged);}).catch(()=>undefined);
    return()=>{active=false;};
  },[ready,syncAccount]);
  const persistedState = useMemo(() => ({
    dataVersion:CURRENT_DATA_VERSION, workTypeCatalogVersion:WORK_TYPE_CATALOG_VERSION, projects,
    tasks, edges, tracks, inbox, inboxKind, inboxSort, inboxCollapsed,
    collapsed: [...collapsedProjects], collapsedTracks:[...collapsedTracks], defaultDays,
    allowTaskOverlap, autoConnectionSides, handleWidth, handleGap, edgeLevel, arrowLevel,
    arrowShape, todayMarkerStyle, pinTodayProjects, personalDefaults, primaryColor, collapsedProjectColor,
    tablePalettes, paletteVersion:2, categoryColors:colors, customColorPresets, appearance,
    editorMode, timelineRowHeight, dayWidth, weekStart, defaultTaskType, hoverSpeed,
    taskHoverHints, completedMode, insertionDelay, inboxCompleted, inboxGlass, inboxSize,
  }), [
    projects, tasks, edges, tracks, inbox, inboxKind, inboxSort, inboxCollapsed,
    collapsedProjects, collapsedTracks, defaultDays, allowTaskOverlap, autoConnectionSides,
    handleWidth, handleGap, edgeLevel, arrowLevel, arrowShape, todayMarkerStyle, pinTodayProjects,
    personalDefaults, primaryColor, collapsedProjectColor, tablePalettes, colors,
    customColorPresets, appearance, editorMode, timelineRowHeight, dayWidth, weekStart,
    defaultTaskType, hoverSpeed, taskHoverHints, completedMode, insertionDelay, inboxCompleted,
    inboxGlass, inboxSize,
  ]);
  const persistedStateRef=useRef(persistedState);
  persistedStateRef.current=persistedState;
  const stateFingerprint = useMemo(() => JSON.stringify(persistedState), [persistedState]);
  useLayoutEffect(() => { renderedSyncState.current = stateFingerprint; }, [stateFingerprint]);
  syncContextRef.current=`${syncProvider === "webdav" ? webDavScope : `${syncProvider}:${syncAccount?.email.toLowerCase() ?? ""}`}:${activeTimelineId}`;
  // Recovery copies are keyed per document and read back: callers must not overwrite data unless this returns true.
  const writeRecoveryBackup=(documentId:string,payload:Record<string,unknown>)=>{
    const key=`${SYNC_CONFLICT_BACKUP_KEY}:${documentId}`;
    try{const raw=JSON.stringify({savedAt:new Date().toISOString(),documentId,...payload});localStorage.setItem(key,raw);return localStorage.getItem(key)===raw;}catch{return false;}
  };
  const preserveConflictBackup=(document:ScheduleDocument,label:"local"|"cloud"|"tab"):boolean=>writeRecoveryBackup(document.documentId,{label,document});
  const preserveMergeBackup=(local:ScheduleDocument,cloud:ScheduleDocument):boolean=>writeRecoveryBackup(local.documentId,{label:"merge",documents:{local,cloud}});
  const BACKUP_FAILED_NOTICE="无法保存恢复副本（浏览器存储空间可能不足），已中止覆盖。请先导出 JSON 备份后重试。";
  const markCloudBacked=(documentId:string)=>{
    if(syncProvider!=="sites")return;
    const entry=loadTimelineIndex(localStorage).find(item=>item.documentId===documentId);
    if(!entry||(entry.cloudBacked&&!entry.cloudOnly))return;
    setTimelines(upsertTimeline(localStorage,{...entry,cloudOnly:false,cloudBacked:true}));
  };
  const activeCloudContext=()=>{
    if(syncProvider==="sites")return {store:new SitesScheduleStore(),scope:syncAccount?`sites:${syncAccount.email.toLowerCase()}`:"sites"};
    if(syncProvider==="webdav"){
      const connection=loadWebDavConnection(localStorage);if(!connection)return null;
      return {store:new WebDavScheduleStore(connection),scope:webDavCheckpointScope(connection)};
    }
    return null;
  };
  const verifyActiveSitesAccount=async():Promise<boolean>=>{
    if(syncProvider!=="sites"||!syncAccount)return true;
    const liveAccount=await loadSyncAccount();
    if(!liveAccount){
      localStorage.removeItem(SYNC_PROVIDER_KEY);
      setSyncAccount(null);setSyncProvider("local");setWebDavEnabled(false);setSyncStatus("local");setPendingCloudChoice(null);
      detachCloudIndex();
      setNotice(t("登录状态已失效，请重新登录后开启云同步。"));
      return false;
    }
    if(liveAccount.email.toLowerCase()!==syncAccount.email.toLowerCase()){
      localStorage.removeItem(SYNC_PROVIDER_KEY);
      setSyncAccount(liveAccount);setSyncProvider("local");setWebDavEnabled(false);setSyncStatus("local");setPendingCloudChoice(null);
      detachCloudIndex();
      setNotice(t("检测到切换为新账号，为避免误传原本地数据，请确认后在设置中手动开启云同步。"));
      return false;
    }
    return true;
  };
  const applyCloudDocument=async(document:ScheduleDocument,serverRevision:CloudRevision,expected:ScheduleDocument,rendered=renderedSyncState.current,scope=syncContextRef.current)=>{
    await saveQueueRef.current;
    if(scope!==syncContextRef.current||rendered!==renderedSyncState.current||!sameSyncDocument(expected,scheduleDocumentRef.current)||externalDocument()){
      cloudSyncQueued.current=true;
      throw new Error("local_changed_during_sync");
    }
    // Synchronous local write and state handoff: no edit can interleave here.
    writeTimelineDocument(localStorage,document);
    adoptDocument(document);
    const updated=upsertTimeline(localStorage,{documentId:document.documentId,title:document.title||"我的 TimeLine",updatedAt:document.updatedAt,temporary:false,...(syncProvider==="sites"?{cloudOnly:false,cloudBacked:true}:{})});
    setTimelines(updated);
    const context=activeCloudContext();if(!context)throw new Error("sync_provider_unavailable");
    checkpointStore(context.scope).save(checkpointFrom({documentId:document.documentId,serverRevision,updatedAt:document.updatedAt,document}));
    applyPersistedState(document.data);
    clearPendingDirty(document.documentId);
    setLastSyncedAt(new Date().toISOString());setSyncStatus("synced");
  };
  const reloadExternalDocument=(document:ScheduleDocument)=>{
    if(cloudSyncTimer.current){clearTimeout(cloudSyncTimer.current);cloudSyncTimer.current=null;}
    adoptDocument(document);
    applyPersistedState(document.data);
    setTimelines(loadTimelineIndex(localStorage));
    setNotice(t("已载入其他标签页中的最新修改。"));
  };
  const openTabConflict=(document:ScheduleDocument)=>{
    if(cloudSyncTimer.current){clearTimeout(cloudSyncTimer.current);cloudSyncTimer.current=null;}
    tabConflictRef.current=document;setTabConflict(document);setPendingCloudChoice(null);
    setNotice(t("这条 TimeLine 已在其他标签页修改，为避免覆盖，已暂停保存与同步。"));
  };
  // Another tab wrote the active document: reload when this tab has nothing unsaved, otherwise ask.
  const handleExternalDocument=(document:ScheduleDocument)=>{
    if(tabConflictRef.current||pendingLocalSaveRef.current>0)openTabConflict(document);
    else reloadExternalDocument(document);
  };
  const resolveTabConflict=async(keep:"latest"|"mine")=>{
    await saveQueueRef.current.catch(()=>undefined);
    const base=loadedBaselineRef.current,current=scheduleDocumentRef.current;
    const latest=(base&&readTimelineDocument(localStorage,base.documentId))??tabConflictRef.current;
    if(!latest||!current)return;
    const mine=advanceScheduleDocument(persistedStateRef.current,current,deviceIdRef.current,undefined,createLocalId);
    if(!preserveConflictBackup(keep==="latest"?mine:latest,"tab")){setNotice(t(BACKUP_FAILED_NOTICE));return;}
    tabConflictRef.current=null;setTabConflict(null);
    if(keep==="latest"){reloadExternalDocument(latest);return;}
    const next=advanceScheduleDocument(persistedStateRef.current,latest,deviceIdRef.current,undefined,createLocalId);
    try{writeTimelineDocument(localStorage,next);}catch{setNotice(t("浏览器未能保存，请检查存储空间。"));return;}
    adoptDocument(next);
    const entry=loadTimelineIndex(localStorage).find(item=>item.documentId===next.documentId);
    setTimelines(upsertTimeline(localStorage,{documentId:next.documentId,title:next.title||"我的 TimeLine",updatedAt:next.updatedAt,temporary:entry?.temporary??false}));
    setNotice(t("已保留此标签页的版本，另一版本已保存为恢复副本。"));
    scheduleCloudSync(150);
  };
  const reportBackupFailure=(result:Extract<SyncResult,{status:"initial-choice"|"conflict"}>,silent:boolean)=>{
    setPendingCloudChoice(result);setSyncStatus("conflict");
    if(!silent)setNotice(t(BACKUP_FAILED_NOTICE));
  };
  const performCloudSync=async(silent=false)=>{
    const providerReady=syncProvider==="webdav"?webDavEnabled:syncProvider==="sites"&&Boolean(syncAccount);
    if(!providerReady||!ready||!scheduleDocumentRef.current||tabConflictRef.current)return;
    if(syncProvider==="webdav"&&webDavPausedDocRef.current===scheduleDocumentRef.current.documentId&&silent)return;
    const liveIndex=loadTimelineIndex(localStorage);
    if(liveIndex.find(item=>item.documentId===scheduleDocumentRef.current?.documentId)?.temporary){
      setTimelines(liveIndex);
      return;
    }
    if(cloudSyncRunning.current){cloudSyncQueued.current=true;return;}
    cloudSyncRunning.current=true;if(!silent)setSyncStatus("syncing");
    try{
      await saveQueueRef.current.catch(()=>undefined);
      const local=scheduleDocumentRef.current;if(!local)return;
      // Never upload over a document or checkpoint another tab has advanced since this tab loaded it.
      const external=externalDocument();
      if(external){handleExternalDocument(external);setSyncStatus("idle");return;}
      if(!(await verifyActiveSitesAccount()))return;
      const context=activeCloudContext();if(!context)throw new Error("sync_provider_unavailable");
      const checkpoints=checkpointStore(context.scope);
      if(checkpoints.advancedElsewhere(local.documentId)){
        const moved=externalDocument();
        if(moved)handleExternalDocument(moved);else cloudSyncQueued.current=true;
        setSyncStatus("idle");return;
      }
      const rendered=renderedSyncState.current,scope=syncContextRef.current;
      const result=await syncScheduleDocument(local,checkpoints.load(local.documentId),context.store);
      await saveQueueRef.current;
      if(scope!==syncContextRef.current)return;
      if(syncProvider==="webdav")webDavPausedDocRef.current=null;
      if(result.status==="remote-deleted"){
        checkpoints.clear(local.documentId);
        const updated=upsertTimeline(localStorage,{documentId:local.documentId,title:local.title||"我的 TimeLine",updatedAt:local.updatedAt,temporary:true,cloudBacked:false});
        setTimelines(updated);
        setPendingCloudChoice(null);setSyncStatus("idle");
        setNotice(t("这条 TimeLine 已在其他设备从云端删除，当前副本已保留为本地临时文档。"));
        return;
      }
      if(rendered!==renderedSyncState.current||!sameSyncDocument(local,scheduleDocumentRef.current)){
        if(result.status==="uploaded"||result.status==="current"){checkpoints.save(result.checkpoint);markCloudBacked(local.documentId);}
        cloudSyncQueued.current=true;return;
      }
      if(result.status==="conflict"){
        preserveMergeBackup(result.local,result.remote.document);
        setPendingCloudChoice(result);setSyncStatus("conflict");return;
      }
      if(result.status==="initial-choice"){
        if(syncDataPreference==="merge"){
          if(!preserveMergeBackup(result.local,result.remote.document)){reportBackupFailure(result,silent);return;}
          const merged=mergeScheduleDocuments(result.local,result.remote.document,deviceIdRef.current);
          const snapshot=await context.store.save(merged.document,result.remote.serverRevision);
          await applyCloudDocument(snapshot.document,snapshot.serverRevision,local,rendered,scope);
          setPendingCloudChoice(null);setNotice(t("两端数据已合并：共 {0} 个事项，跳过 {1} 个重复事项。",merged.stats.totalTasks,merged.stats.deduplicatedTasks));
          return;
        }
        if(syncDataPreference==="cloud"){
          if(!preserveConflictBackup(result.local,"local")){reportBackupFailure(result,silent);return;}
          await applyCloudDocument(result.remote.document,result.remote.serverRevision,local,rendered,scope);
          setPendingCloudChoice(null);setNotice(t("检测到云端更新，已使用云端数据；此设备原版本已保存为恢复副本。"));
          return;
        }
        if(syncDataPreference==="device"){
          if(!preserveConflictBackup(result.remote.document,"cloud")){reportBackupFailure(result,silent);return;}
          const snapshot=await context.store.save(result.local,result.remote.serverRevision);
          checkpoints.save(checkpointFrom(snapshot));markCloudBacked(local.documentId);clearPendingDirty(local.documentId);
          setPendingCloudChoice(null);setLastSyncedAt(new Date().toISOString());setSyncStatus("synced");
          setNotice(t("检测到两端数据不同，已按默认设置使用此设备数据；云端原版本已保存为恢复副本。"));
          return;
        }
        setPendingCloudChoice(result);setSyncStatus("conflict");return;
      }
      const checkpoint=result.checkpoint;
      if(!checkpoint)throw new Error("sync_checkpoint_missing");
      if(result.status==="downloaded")await applyCloudDocument(result.document,checkpoint.serverRevision,local,rendered,scope);
      else{checkpoints.save(checkpoint);markCloudBacked(local.documentId);clearPendingDirty(local.documentId);setLastSyncedAt(checkpoint.syncedAt);setSyncStatus("synced");}
    }catch(error){
      if(error instanceof Error&&error.message==="local_changed_during_sync"){setSyncStatus("idle");}
      else if(error instanceof SyncRequestError&&error.status===401&&syncProvider==="sites"){setSyncAccount(null);setSyncProvider("local");setWebDavEnabled(false);localStorage.removeItem(SYNC_PROVIDER_KEY);setSyncStatus("local");setNotice(t("登录状态已失效，请重新登录后开启云同步。"));}
      else if(error instanceof SyncRequestError&&error.code==="webdav_timeline_mismatch"){
        // WebDAV holds a single timeline file: pause automatic sync for this timeline and say so once.
        setSyncStatus("error");
        const documentId=scheduleDocumentRef.current?.documentId??null;
        if(!silent||webDavPausedDocRef.current!==documentId)setNotice(t("当前 WebDAV 文件绑定的是另一条 TimeLine，已暂停此 TimeLine 的自动同步。可切回原 TimeLine，或在设置中改用其他文件地址重新连接。"));
        webDavPausedDocRef.current=documentId;
      }
      else if(!silent&&error instanceof SyncRequestError&&error.code==="webdav_auth_failed"){setSyncStatus("error");setNotice(t("WebDAV 账号或应用密码不正确。"));}
      else if(!silent&&error instanceof SyncRequestError&&error.code==="webdav_invalid_document"){setSyncStatus("error");setNotice(t("WebDAV 文件不是有效的 Squitle 数据。"));}
      else if(!silent&&error instanceof SyncRequestError&&error.code==="webdav_version_unavailable"){setSyncStatus("error");setNotice(t("这个 WebDAV 服务未提供文件版本信息，无法安全同步。"));}
      else if(!silent){setSyncStatus("error");setNotice(t(syncProvider==="webdav"?"WebDAV 暂时无法连接，本地数据已正常保存。":"云同步暂时失败，本地数据已正常保存。"));}
    }finally{
      cloudSyncRunning.current=false;
      if(cloudSyncQueued.current){cloudSyncQueued.current=false;if(cloudSyncTimer.current)clearTimeout(cloudSyncTimer.current);cloudSyncTimer.current=setTimeout(()=>{cloudSyncTimer.current=null;void performCloudSyncRef.current();},400);}
    }
  };
  performCloudSyncRef.current=performCloudSync;
  const rememberSyncDataPreference=(value:string)=>{
    const next=(value==="merge"||value==="cloud"||value==="device"?value:"ask") as SyncDataPreference;
    setSyncDataPreference(next);localStorage.setItem(SYNC_DATA_PREFERENCE_KEY,next);
  };
  const cancelScheduledCloudSync=()=>{if(cloudSyncTimer.current){clearTimeout(cloudSyncTimer.current);cloudSyncTimer.current=null;}};
  const scheduleCloudSync=(delay=1200)=>{
    const providerReady=syncProvider==="webdav"?webDavEnabled:syncProvider==="sites"&&Boolean(syncAccount);
    if(!providerReady)return;
    cancelScheduledCloudSync();
    cloudSyncTimer.current=setTimeout(()=>{cloudSyncTimer.current=null;void performCloudSyncRef.current();},delay);
  };
  const disableCloudSync=()=>{
    cancelScheduledCloudSync();
    localStorage.removeItem(SYNC_PROVIDER_KEY);setWebDavEnabled(false);setSyncProvider("local");setLastSyncedAt(null);setSyncStatus("local");setPendingCloudChoice(null);
  };
  const selectWebDav=()=>{
    cancelScheduledCloudSync();
    localStorage.removeItem(SYNC_PROVIDER_KEY);setWebDavEnabled(false);setSyncProvider("webdav");setLastSyncedAt(null);setSyncStatus("local");setPendingCloudChoice(null);
  };
  const enableWebDav = (connection:WebDavConnection) => {
    setWebDavScope(webDavCheckpointScope(connection));
    setPendingCloudChoice(null);webDavPausedDocRef.current=null;
    saveWebDavConnection(localStorage,connection);
    localStorage.setItem(SYNC_PROVIDER_KEY,"webdav");
    setSyncProvider("webdav");setWebDavEnabled(true);setSyncStatus("idle");
  };
  const connectWebDav=async()=>{
    const connection:WebDavConnection={url:webDavService==="nutstore"?NUTSTORE_WEBDAV_URL:webDavUrl,username:webDavUsername,password:webDavPassword};
    const error=validateWebDavConnection(connection);
    if(error){setNotice(t(error==="webdav_credentials_required"?"请填写 WebDAV 账号和应用密码。":error==="webdav_file_url_required"?"WebDAV 地址需要指向一个 JSON 文件。":"请输入有效的 HTTPS WebDAV 文件地址。"));return;}
    setWebDavTesting(true);setSyncStatus("syncing");
    try{
      const snapshot = await new WebDavScheduleStore(connection).inspectFile();
      if (snapshot && snapshot.documentId !== scheduleDocumentRef.current?.documentId) {
        setWebDavImport({connection,snapshot});setSyncStatus("idle");return;
      }
      enableWebDav(connection);
      setNotice(t("WebDAV 已连接，正在进行首次同步。"));
    }catch(error){
      setSyncStatus("error");
      setNotice(t(error instanceof SyncRequestError&&error.code==="webdav_auth_failed"?"WebDAV 账号或应用密码不正确。":error instanceof SyncRequestError&&error.code==="webdav_invalid_document"?"目标文件已存在，但不是有效的 Squitle 数据。":"无法连接 WebDAV，请检查地址和网络。"));
    }finally{setWebDavTesting(false);}
  };
  const chooseLocalForCloud=async()=>{
    const choice=pendingCloudChoice;if(!choice||cloudSyncRunning.current)return;
    cloudSyncRunning.current=true;
    const choiceRendered=renderedSyncState.current,choiceScope=syncContextRef.current;
    try{
      await saveQueueRef.current;
      if(choiceScope!==syncContextRef.current||choiceRendered!==renderedSyncState.current||!sameSyncDocument(choice.local,scheduleDocumentRef.current))throw new Error("stale_sync_choice");
      if(!(await verifyActiveSitesAccount()))return;
      if(!preserveConflictBackup(choice.remote.document,"cloud")){setNotice(t(BACKUP_FAILED_NOTICE));return;}
      setSyncStatus("syncing");
      const context=activeCloudContext();if(!context)throw new Error("sync_provider_unavailable");
      const snapshot=await context.store.save(choice.local,choice.remote.serverRevision);
      checkpointStore(context.scope).save(checkpointFrom(snapshot));markCloudBacked(choice.local.documentId);clearPendingDirty(choice.local.documentId);
      setPendingCloudChoice(null);setLastSyncedAt(new Date().toISOString());setSyncStatus("synced");setNotice(t("已使用此设备的数据，云端原版本保存在浏览器恢复副本中。"));
    }catch{setSyncStatus("error");setNotice(t("云端数据已变化，请重新同步后再选择。"));setPendingCloudChoice(null);}
    finally{cloudSyncRunning.current=false;if(cloudSyncQueued.current){cloudSyncQueued.current=false;scheduleCloudSync(400);}}
  };
  const chooseCloudForLocal=async()=>{
    const choice=pendingCloudChoice;if(!choice||cloudSyncRunning.current)return;
    cloudSyncRunning.current=true;
    const choiceRendered=renderedSyncState.current,choiceScope=syncContextRef.current;
    try{
      await saveQueueRef.current;
      if(choiceScope!==syncContextRef.current||choiceRendered!==renderedSyncState.current||!sameSyncDocument(choice.local,scheduleDocumentRef.current))throw new Error("stale_sync_choice");
      if(!preserveConflictBackup(choice.local,"local")){setNotice(t(BACKUP_FAILED_NOTICE));return;}
      setSyncStatus("syncing");
      await applyCloudDocument(choice.remote.document,choice.remote.serverRevision,choice.local,choiceRendered,choiceScope);
      setPendingCloudChoice(null);setNotice(t("已使用云端数据，此设备原版本保存在浏览器恢复副本中。"));
    }catch{setSyncStatus("error");setNotice(t("本地数据已变化或写入失败，请重新同步后再选择。"));setPendingCloudChoice(null);}
    finally{cloudSyncRunning.current=false;if(cloudSyncQueued.current){cloudSyncQueued.current=false;scheduleCloudSync(400);}}
  };
  const chooseMergeForCloud=async()=>{
    const choice=pendingCloudChoice;if(!choice||cloudSyncRunning.current)return;
    cloudSyncRunning.current=true;
    const choiceRendered=renderedSyncState.current,choiceScope=syncContextRef.current;
    try{
      await saveQueueRef.current;
      if(choiceScope!==syncContextRef.current||choiceRendered!==renderedSyncState.current||!sameSyncDocument(choice.local,scheduleDocumentRef.current))throw new Error("stale_sync_choice");
      if(!(await verifyActiveSitesAccount()))return;
      if(!preserveMergeBackup(choice.local,choice.remote.document)){setNotice(t(BACKUP_FAILED_NOTICE));return;}
      setSyncStatus("syncing");
      const context=activeCloudContext();if(!context)throw new Error("sync_provider_unavailable");
      const merged=mergeScheduleDocuments(choice.local,choice.remote.document,deviceIdRef.current);
      const snapshot=await context.store.save(merged.document,choice.remote.serverRevision);
      await applyCloudDocument(snapshot.document,snapshot.serverRevision,choice.local,choiceRendered,choiceScope);
      setPendingCloudChoice(null);setNotice(t("两端数据已合并：共 {0} 个事项，跳过 {1} 个重复事项。",merged.stats.totalTasks,merged.stats.deduplicatedTasks));
    }catch{setSyncStatus("error");setNotice(t("云端数据已变化，请重新同步后再选择。"));setPendingCloudChoice(null);}
    finally{cloudSyncRunning.current=false;if(cloudSyncQueued.current){cloudSyncQueued.current=false;scheduleCloudSync(400);}}
  };
  useEffect(() => {
    if (!ready) return;
    const storage=scheduleStorageRef.current;
    if(!storage)return;
    const snapshot=persistedState;
    if(!localEditTracker.current.observe(snapshot,stateFingerprint))return;
    const documentId=scheduleDocumentRef.current?.documentId;
    pendingLocalSaveRef.current+=1;
    saveQueueRef.current=saveQueueRef.current.catch(()=>undefined).then(async()=>{
      const previous=scheduleDocumentRef.current;
      if(!previous||previous.documentId!==documentId)return;
      if(JSON.stringify(sharedState(previous.data))===stateFingerprint)return;
      // Another tab wrote this document since this tab loaded it: keep both instead of overwriting.
      const external=externalDocument();
      if(external||tabConflictRef.current){openTabConflict(external??tabConflictRef.current!);return;}
      const next=advanceScheduleDocument(snapshot,previous,deviceIdRef.current,undefined,createLocalId);
      await storage.save(next,previous?String(previous.revision):undefined);
      adoptDocument(next);
      const entry={documentId:next.documentId,title:next.title||"我的 TimeLine",updatedAt:next.updatedAt,temporary:loadTimelineIndex(localStorage).find(item=>item.documentId===next.documentId)?.temporary??false};
      const updated=upsertTimeline(localStorage,entry);setTimelines(updated);
      scheduleCloudSync();
    }).catch(()=>setNotice(t("浏览器未能保存，请检查存储空间。"))).finally(()=>{pendingLocalSaveRef.current-=1;});
  }, [persistedState, stateFingerprint, ready, syncProvider, syncAccount, activeTimelineId]);
  useEffect(()=>{
    if(!ready)return;
    const onStorage=(event:StorageEvent)=>{
      if(event.storageArea!==localStorage)return;
      if(event.key===TIMELINE_INDEX_KEY){setTimelines(loadTimelineIndex(localStorage));return;}
      const documentId=scheduleDocumentRef.current?.documentId;
      if(!documentId||!event.key)return;
      const documentChanged=event.key===timelineDocumentKey(documentId);
      const checkpointChanged=event.key.startsWith(SYNC_CHECKPOINT_KEY_PREFIX)&&event.key.endsWith(documentId);
      if(!documentChanged&&!checkpointChanged)return;
      void saveQueueRef.current.catch(()=>undefined).then(()=>{
        if(scheduleDocumentRef.current?.documentId!==documentId)return;
        const external=externalDocument();
        if(external)handleExternalDocument(external);
      });
    };
    window.addEventListener("storage",onStorage);
    return()=>window.removeEventListener("storage",onStorage);
  },[ready,activeTimelineId]);
  useEffect(()=>{
    const providerReady=syncProvider==="webdav"?webDavEnabled:syncProvider==="sites"&&Boolean(syncAccount);
    if(ready&&providerReady)scheduleCloudSync(150);
    return()=>{if(cloudSyncTimer.current){clearTimeout(cloudSyncTimer.current);cloudSyncTimer.current=null;}};
  },[ready,syncProvider,syncAccount,webDavEnabled,webDavScope]);
  useEffect(()=>{
    const providerReady=syncProvider==="webdav"?webDavEnabled:syncProvider==="sites"&&Boolean(syncAccount);
    if(!ready||!providerReady)return;
    let disposed=false;
    const check=async()=>{
      if(disposed||remoteCheckRunning.current||cloudSyncRunning.current||document.visibilityState==="hidden")return;
      const context=activeCloudContext();if(!scheduleDocumentRef.current||!context)return;
      remoteCheckRunning.current=true;
      try{
        await saveQueueRef.current.catch(()=>undefined);
        const latest=scheduleDocumentRef.current;if(!latest)return;
        if(syncProvider==="webdav"&&webDavPausedDocRef.current===latest.documentId)return;
        const checkpoint=checkpointStore(context.scope).load(latest.documentId);
        // Edits left unsynced when switching away must upload even if the remote revision is unchanged.
        if(readPendingDirty().includes(latest.documentId)||await remoteRevisionChanged(latest.documentId,checkpoint,context.store))await performCloudSyncRef.current(true);
      }catch(error){if(error instanceof SyncRequestError&&error.status===401)await performCloudSyncRef.current(true);}finally{remoteCheckRunning.current=false;}
    };
    const interval=window.setInterval(()=>void check(),syncProvider==="sites"?SITES_REMOTE_CHECK_INTERVAL:WEBDAV_REMOTE_CHECK_INTERVAL);
    const onFocus=()=>void check();
    const onVisibility=()=>{if(document.visibilityState==="visible")void check();};
    const onStorage=(event:StorageEvent)=>{
      if(syncProvider!=="sites"||!syncAccount)return;
      if(event.key===SYNC_ACCOUNT_EMAIL_KEY){
        const nextEmail=(event.newValue||"").trim().toLowerCase();
        if(nextEmail&&nextEmail!==syncAccount.email.toLowerCase()){
          cancelScheduledCloudSync();
          setSyncProvider("local");setWebDavEnabled(false);setSyncStatus("local");setPendingCloudChoice(null);
          detachCloudIndex();
          setNotice(t("检测到切换为新账号，为避免误传原本地数据，请确认后在设置中手动开启云同步。"));
        }
      }else if(event.key===SYNC_PROVIDER_KEY&&event.newValue!=="sites"){
        cancelScheduledCloudSync();
        setSyncProvider("local");setWebDavEnabled(false);setSyncStatus("local");setPendingCloudChoice(null);
      }
    };
    window.addEventListener("focus",onFocus);window.addEventListener("online",onFocus);window.addEventListener("storage",onStorage);document.addEventListener("visibilitychange",onVisibility);
    void check();
    return()=>{disposed=true;window.clearInterval(interval);window.removeEventListener("focus",onFocus);window.removeEventListener("online",onFocus);window.removeEventListener("storage",onStorage);document.removeEventListener("visibilitychange",onVisibility);};
  },[ready,syncProvider,syncAccount,webDavEnabled,webDavScope,activeTimelineId]);
  useEffect(() => {
    const context = (document as unknown as { modelContext?: { registerTool: (tool: unknown, options?: { signal?: AbortSignal }) => void | Promise<void> } }).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    void Promise.resolve(context.registerTool({
      name: "create_research_task",
      title: "新建科研排期",
      description: "在当前科研甘特图中创建一个带起止日期的事项。",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string" },
          start: { type: "string", description: "YYYY-MM-DD" },
          end: { type: "string", description: "YYYY-MM-DD" },
          projectId: { type: "string", description: "项目 ID；省略时加入第一个项目" },
          type: { type: "string", enum: Object.keys(colors) },
        },
        required: ["title", "start", "end"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: false },
      execute(input: unknown) {
        const value = input as Partial<Task> & { projectId?: string };
        const projectId = value.projectId ?? activeProjects[0]?.id;
        if (!activeProjects.some(project => project.id === projectId) || !projectId) throw new Error("项目不存在");
        if (!value.title?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(value.start || "") || !/^\d{4}-\d{2}-\d{2}$/.test(value.end || "")) throw new Error("事项名称与日期格式无效");
        const normalizedEnd=value.end! < value.start! ? value.start! : value.end!;
        const task: Task = { id: createLocalId(), title: value.title.trim(), start: value.start!, end: normalizedEnd, projectIds: [projectId], order: { [projectId]: tasks.length }, type: value.type || defaultTaskType, done: false };
        changeSchedule(current => ({ ...current, tasks: [...current.tasks, task] }));
        return { id: task.id, status: "created" };
      },
    }, { signal: lifecycle.signal })).catch(() => undefined);
    return () => lifecycle.abort();
  }, [activeProjects, tasks.length, changeSchedule,defaultTaskType,colors]);

  useLayoutEffect(() => {
    const element = viewport.current; if (!element) return;
    const measure = () => {
      const width=element.clientWidth;
      if(width>0)setViewportWidth(width);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element); return () => observer.disconnect();
  }, [mobile]);
  const frozenWidth=PROJECT_COLUMN_WIDTH+displayedTaskColumnWidth;
  const cellWidth = zoom === "day" ? dayWidth : zoom==="week"?dayWidth*82/54:dayWidth/9;
  const stepDays = zoom === "week" ? 7 : 1;
  const cellCount = Math.max(zoom === "day" ? 35 : 26, Math.ceil(viewportWidth/cellWidth)+14);
  const dates = useMemo(() => Array.from({ length: cellCount }, (_, i) => addDays(anchor, i * stepDays)), [anchor, cellCount, stepDays]);
  const calendarDays=useMemo(()=>Array.from({length:cellCount*stepDays},(_,i)=>addDays(anchor,i)),[anchor,cellCount,stepDays]);
  const agendaDates = useMemo(() => calendarDays.map(iso), [calendarDays]);
  const agendaEntries = useMemo(() => expandEntries(activeTasks.filter(task => taskInProjectView(task, visibleProjects)),
    agendaDates[0], agendaDates[agendaDates.length - 1]), [activeTasks, visibleProjects, agendaDates]);
  const todoWindow = useMemo(() => todoEntries(activeTasks, todayKey), [activeTasks, todayKey]);
  const occurrenceLookup = useMemo(() => indexOccurrences(agendaEntries, todoWindow), [agendaEntries, todoWindow]);
  const visibleOccurrences = useMemo(() => {
    const bySeries = new Map<string, OccurrenceEntry[]>();
    for (const entry of agendaEntries.filter(isOccurrence)) {
      const items = bySeries.get(entry.seriesId);
      if (items) items.push(entry); else bySeries.set(entry.seriesId, [entry]);
    }
    return bySeries;
  }, [agendaEntries]);
  const selectedOccurrence = selectedTask ? occurrenceLookup.get(selectedTask) : undefined;
  const selectedSource = activeTasks.find(task => task.id === selectedTask && !task.recurrence);
  const selectedEntry = useMemo(() => selectedOccurrence ?? (selectedSource
    ? {key:selectedSource.id, seriesId:selectedSource.id, task:selectedSource} : undefined), [selectedOccurrence, selectedSource]);
  const monthGroups = useMemo(() => calendarDays.reduce<Array<{ key: string; date: Date; count: number }>>((groups, date) => {
    const key = format(date, "yyyy-MM");
    const current = groups[groups.length - 1];
    if (current?.key === key) current.count += 1;
    else groups.push({ key, date, count: 1 });
    return groups;
  }, []), [calendarDays]);
  const todayProjectIds=useMemo(()=>projectsWithTodayTasks(activeTasks,todayKey),[activeTasks,todayKey]);
  const overdueProjectIds=useMemo(()=>projectsWithOverdueTasks(activeTasks,todayKey),[activeTasks,todayKey]);
  const displayedProjects=useMemo(()=>{
    const visibleList=(projectPreview??activeProjects).filter(project=>visibleProjects.has(project.id));
    return orderProjectsForToday(visibleList,todayProjectIds,overdueProjectIds,pinTodayProjects);
  },[projectPreview,activeProjects,visibleProjects,todayProjectIds,overdueProjectIds,pinTodayProjects]);
  const visiblePinnedCount=useMemo(()=>displayedProjects.filter(project=>projectPinTier(project.id,todayProjectIds,overdueProjectIds)!=="other").length,[displayedProjects,todayProjectIds,overdueProjectIds]);
  const trackById=useMemo(()=>new Map(tracks.map(track=>[track.id,track])),[tracks]);
  const trackFor=(task:Task)=>trackById.get(rowId(task))??{id:rowId(task),title:task.title,type:task.type};
  const displayedTasks=useMemo(()=>rowPreview ? visibleProjectTasks(rowPreview,projects,tracks) : activeTasks,[rowPreview,projects,tracks,activeTasks]);
  const projectGroups=useMemo(()=>displayedProjects.map(project=>{
    const items=displayedTasks.filter(task=>task.projectIds.includes(project.id)&&(completedMode!=="hide"||task.recurrence||!task.done||task.id===locatedTask)).sort((a,b)=>(a.order[project.id]??0)-(b.order[project.id]??0));
    const groups=new Map<string,Task[]>();for(const task of items){const id=rowId(task);groups.set(id,[...(groups.get(id)??[]),task]);}
    return {project,tasks:items,rows:[...groups.values()]};
  }),[displayedProjects,displayedTasks,completedMode,locatedTask]);
  const baseRows=useMemo(()=>projectGroups.flatMap(group=>{
    const rows=buildProjectRows(group,collapsedProjects.has(group.project.id),collapsedTracks);
    return rows.map(row=>row.kind==="summary" ? {...row,tasks:row.tasks.flatMap(task=>task.recurrence
      ? (visibleOccurrences.get(task.id)??[]).map(item=>item.task).filter(item=>!item.done)
      : [task])} : row);
  }),[projectGroups,collapsedProjects,collapsedTracks,visibleOccurrences]);
  const visibleRows=useMemo<VisibleRow[]>(()=>{
    if(!insertion||insertion.phase==="pending")return baseRows;
    const index=baseRows.findIndex(row=>row.project.id===insertion.projectId&&(insertion.before?trackTaskForRow(row)?.id===insertion.before:row.kind==="add"));
    if(index<0)return baseRows;
    return [...baseRows.slice(0,index),{kind:"insert",project:baseRows[index].project,phase:insertion.phase},...baseRows.slice(index)];
  },[baseRows,insertion]);
  const rowHeight=(row:VisibleRow)=>row.kind==="insert"?(row.phase==="hint"?timelineRowHeight/4:timelineRowHeight):row.kind==="add"?layoutTokens.addRowHeight:row.kind==="summary"||(row.kind==="empty"&&collapsedProjects.has(row.project.id))?COLLAPSED_PROJECT_HEIGHT:timelineRowHeight;
  const rowTops=useMemo(()=>visibleRows.reduce<{tops:number[];next:number}>((result,row)=>({tops:[...result.tops,result.next],next:result.next+rowHeight(row)}),{tops:[],next:0}).tops,[visibleRows,timelineRowHeight]);
  const rowsHeight=visibleRows.reduce((sum,row)=>sum+rowHeight(row),0);
  const projectBounds=useMemo(()=>{
    const map=new Map<string,{top:number;height:number}>();
    let cursor=0;
    for(const group of projectGroups){
      const height=visibleRows.filter(row=>row.project.id===group.project.id).reduce((sum,row)=>sum+rowHeight(row),0);
      map.set(group.project.id,{top:cursor,height});
      cursor+=height;
    }
    return map;
  },[projectGroups,visibleRows,timelineRowHeight,collapsedProjects]);
  const rowAtY=(y:number)=>visibleRows.findIndex((row,index)=>y>=rowTops[index]&&y<rowTops[index]+rowHeight(row));
  const dragOffset=(id:string)=>{
    if(!drag||drag.id!==id)return 0;
    const index=visibleRows.findIndex(row=>row.kind==="task"&&row.tasks.some(task=>task.id===id));
    return drag.previewY+drag.startRowTop-(rowTops[index]??drag.startRowTop);
  };
  const trackInsertion=(clientY:number)=>{
    if(!timeline.current)return;
    const y=clientY-timeline.current.getBoundingClientRect().top;
    const active=insertionRef.current;
    if(active){
      const height=active.phase==="ready"?timelineRowHeight:active.phase==="hint"?timelineRowHeight/4:0;
      if(y>=active.top-10&&y<=active.top+height+10)return;
      clearInsertion();return;
    }
    const index=visibleRows.findIndex((row,i)=>i>0&&trackTaskForRow(visibleRows[i-1])&&(trackTaskForRow(row)||row.kind==="add")&&row.project.id===visibleRows[i-1].project.id&&Math.abs(y-rowTops[i])<=10);
    if(index<0)return;
    const row=visibleRows[index];
    const candidate:Insertion={projectId:row.project.id,before:trackTaskForRow(row)?.id,top:rowTops[index],phase:"pending"};
    insertionRef.current=candidate;
    insertionTimers.current.push(setTimeout(()=>{
      if(insertionRef.current!==candidate)return;
      candidate.phase="hint";setInsertion({...candidate});
      insertionTimers.current.push(setTimeout(()=>{
        if(insertionRef.current!==candidate)return;
        candidate.phase="ready";setInsertion({...candidate});
      },insertionDelay));
    },insertionDelay));
  };
  useLayoutEffect(()=>{
    const next=new Map<string,number>();
    if(!drag){for(const animation of dragCounterAnimations.current.values())animation.cancel();dragCounterAnimations.current.clear();}
    const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelectorAll<HTMLElement>("[data-row-key]").forEach(element=>{
      const key=element.dataset.rowKey!;const top=element.offsetTop;next.set(key,top);
      const previous=rowPositions.current.get(key);
      if(previous!==undefined&&previous!==top){
        // The DOM has its new layout position, but an interrupted animation still
        // holds the old visual offset. Preserve that screen position before retargeting.
        const transform=getComputedStyle(element).transform;
        const visualOffset=transform==="none"?0:new DOMMatrixReadOnly(transform).m42;
        const offset=previous+visualOffset-top;
        rowAnimations.current.get(element)?.cancel();
        rowAnimations.current.delete(element);
        if(!reducedMotion&&Math.abs(offset)>.1){
          const animation=element.animate([{transform:`translateY(${offset}px)`},{transform:"translateY(0)"}],{duration:ROW_MOTION_MS,easing:ROW_MOTION_EASING});
          rowAnimations.current.set(element,animation);
          // Keep the grabbed block under the pointer while its source row makes room.
          if(drag)element.querySelectorAll<HTMLElement>("[data-task-motion]").forEach(child=>{
            if(child.dataset.taskMotion!==drag.id)return;
            dragCounterAnimations.current.get(child)?.cancel();
            const counter=child.animate([{transform:`translateY(${-offset}px)`},{transform:"translateY(0)"}],{duration:ROW_MOTION_MS,easing:ROW_MOTION_EASING});
            dragCounterAnimations.current.set(child,counter);
            counter.onfinish=()=>{if(dragCounterAnimations.current.get(child)===counter)dragCounterAnimations.current.delete(child);};
          });
          animation.onfinish=()=>{if(rowAnimations.current.get(element)===animation)rowAnimations.current.delete(element);};
        }
      }
    });
    const nextHeights=new Map<string,number>();
    document.querySelectorAll<HTMLElement>("[data-project-card]").forEach(element=>{
      const id=element.dataset.projectCard!;
      const targetHeight=Number(element.dataset.projectHeight ?? element.offsetHeight);
      nextHeights.set(id,targetHeight);
      const prevHeight=projectHeights.current.get(id);
      if(prevHeight!==undefined&&prevHeight!==targetHeight){
        const visualHeight=element.getBoundingClientRect().height;
        projectHeightAnimations.current.get(element)?.cancel();
        projectHeightAnimations.current.delete(element);
        if(!reducedMotion&&Math.abs(visualHeight-targetHeight)>.5){
          const animation=element.animate([{height:`${visualHeight}px`},{height:`${targetHeight}px`}],{duration:ROW_MOTION_MS,easing:ROW_MOTION_EASING});
          projectHeightAnimations.current.set(element,animation);
          animation.onfinish=()=>{if(projectHeightAnimations.current.get(element)===animation)projectHeightAnimations.current.delete(element);};
        }
      }
    });
    projectHeights.current=nextHeights;
    if(!reducedMotion&&projectTransitions.size>0){
      for(const [projectId,transition] of projectTransitions){
        if(animatedTransitionTokens.current.get(projectId)===transition.token)continue;
        animatedTransitionTokens.current.set(projectId,transition.token);
        const escapedId=CSS.escape(projectId);
        document.querySelectorAll<HTMLElement>(`[data-project-transition="${escapedId}"]`).forEach(overlay=>{
          projectOverlayAnimations.current.get(overlay)?.cancel();
          const inner=overlay.querySelector<HTMLElement>("[data-project-transition-inner]");
          if(transition.mode==="collapsing"){
            const heightAnim=overlay.animate([{height:`${transition.fromHeight}px`},{height:`${transition.toHeight}px`}],{duration:ROW_MOTION_MS,easing:ROW_MOTION_EASING,fill:"forwards"});
            projectOverlayAnimations.current.set(overlay,heightAnim);
            heightAnim.onfinish=()=>{if(projectOverlayAnimations.current.get(overlay)===heightAnim)projectOverlayAnimations.current.delete(overlay);};
            if(inner){
              inner.animate([{opacity:1,transform:"translateY(0)"},{opacity:0,transform:"translateY(-6px)"}],{duration:Math.round(ROW_MOTION_MS*.78),easing:"ease-out",fill:"forwards"});
            }
          }else{
            const fadeAnim=overlay.animate([{opacity:1},{opacity:0}],{duration:Math.round(ROW_MOTION_MS*.65),easing:"ease-out",fill:"forwards"});
            projectOverlayAnimations.current.set(overlay,fadeAnim);
            fadeAnim.onfinish=()=>{if(projectOverlayAnimations.current.get(overlay)===fadeAnim)projectOverlayAnimations.current.delete(overlay);};
          }
        });
        document.querySelectorAll<HTMLElement>(`[data-row-project="${escapedId}"]`).forEach(rowEl=>{
          projectEnterAnimations.current.get(rowEl)?.cancel();
          if(transition.mode==="collapsing"){
            const fadeIn=rowEl.animate([{opacity:0},{opacity:1}],{duration:ROW_MOTION_MS,easing:"ease-out"});
            projectEnterAnimations.current.set(rowEl,fadeIn);
            fadeIn.onfinish=()=>{if(projectEnterAnimations.current.get(rowEl)===fadeIn)projectEnterAnimations.current.delete(rowEl);};
          }else{
            const relTop=Number(rowEl.dataset.rowRelTop??0);
            const rowH=Number(rowEl.dataset.rowHeight??rowEl.offsetHeight);
            const clipBottom=Math.max(0,rowH-transition.fromHeight);
            const enterAnim=rowEl.animate([
              {transform:`translateY(${-relTop}px)`,clipPath:`inset(0 0 ${clipBottom}px 0)`,opacity:0},
              {transform:"translateY(0)",clipPath:"inset(0 0 0px 0)",opacity:1},
            ],{duration:ROW_MOTION_MS,easing:ROW_MOTION_EASING});
            projectEnterAnimations.current.set(rowEl,enterAnim);
            enterAnim.onfinish=()=>{if(projectEnterAnimations.current.get(rowEl)===enterAnim)projectEnterAnimations.current.delete(rowEl);};
          }
        });
      }
    }
    for(const key of animatedTransitionTokens.current.keys()){if(!projectTransitions.has(key))animatedTransitionTokens.current.delete(key);}
    for(const [element,animation] of rowAnimations.current)if(!element.isConnected){animation.cancel();rowAnimations.current.delete(element);}
    for(const [element,animation] of projectHeightAnimations.current)if(!element.isConnected){animation.cancel();projectHeightAnimations.current.delete(element);}
    for(const [element,animation] of projectOverlayAnimations.current)if(!element.isConnected){animation.cancel();projectOverlayAnimations.current.delete(element);}
    for(const [element,animation] of projectEnterAnimations.current)if(!element.isConnected){animation.cancel();projectEnterAnimations.current.delete(element);}
    rowPositions.current=next;
  },[visibleRows,drag?.id,projectTransitions]);
  useEffect(()=>()=>{
    for(const timer of projectTransitionTimers.current.values())clearTimeout(timer);
    projectTransitionTimers.current.clear();
    for(const animation of [
      ...rowAnimations.current.values(),
      ...projectHeightAnimations.current.values(),
      ...projectOverlayAnimations.current.values(),
      ...projectEnterAnimations.current.values(),
      ...dragCounterAnimations.current.values(),
    ])animation.cancel();
    rowAnimations.current.clear();projectHeightAnimations.current.clear();projectOverlayAnimations.current.clear();projectEnterAnimations.current.clear();dragCounterAnimations.current.clear();
  },[]);
  useEffect(()=>{
    const element=viewport.current;if(!element)return;
    const onWheel=(event:WheelEvent)=>{
      if(event.ctrlKey||event.defaultPrevented||!event.cancelable)return;
      const delta=horizontalWheelDelta(event.deltaX,event.deltaY,event.shiftKey,event.deltaMode,element.clientWidth-frozenWidth);
      const next=wheelBoundaryPan(element.scrollLeft,delta,windowScrollLimit(cellCount*cellWidth,element.clientWidth,frozenWidth),cellWidth);
      // Let the browser handle ordinary motion (including diagonal motion and
      // inertia). Only consume overshoot that a finite native scrollbar would lose.
      if(!next)return;
      event.preventDefault();
      lastScroll.current=next.scrollLeft;
      flushSync(()=>{if(next.columns)setAnchor(current=>addDays(current,next.columns*stepDays));setScrollOffset(next.scrollLeft);});
      element.scrollLeft=next.scrollLeft;
    };
    element.addEventListener("wheel",onWheel,{passive:false});
    return()=>element.removeEventListener("wheel",onWheel);
  },[cellCount,cellWidth,frozenWidth,stepDays,mobile]);
  const startPan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || (event.target as Element).closest('button,input,select,textarea,[role="button"],[role="separator"]')) return;
    event.preventDefault(); suppressPanClick.current = false;
    pan.current = { pointerId:event.pointerId,startX:event.clientX,lastX:event.clientX,moved:false };
    pendingPanX.current=null;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const applyPanPosition=(clientX:number)=>{
    const active = pan.current; const element = viewport.current;
    if (!active || !element) return;
    if (!active.moved && Math.abs(clientX-active.startX)<4) return;
    active.moved = true; setPanning(true); setHoveredTask(null);
    const next = panViewport(element.scrollLeft,clientX-active.lastX,windowScrollLimit(cellCount*cellWidth,element.clientWidth,frozenWidth),cellWidth);
    active.lastX = clientX;
    lastScroll.current=next.scrollLeft;
    flushSync(()=>{if(next.columns)setAnchor(current=>addDays(current,next.columns*stepDays));setScrollOffset(next.scrollLeft);});
    element.scrollLeft = next.scrollLeft;
  };
  const movePan = (event: React.PointerEvent<HTMLDivElement>) => {
    const active = pan.current;
    if (!active || active.pointerId !== event.pointerId || !viewport.current) return;
    if (!active.moved && Math.abs(event.clientX-active.startX)<4) return;
    event.preventDefault();pendingPanX.current=event.clientX;
    if(panFrame.current!==null)return;
    panFrame.current=requestAnimationFrame(()=>{panFrame.current=null;const x=pendingPanX.current;pendingPanX.current=null;if(x!==null)applyPanPosition(x);});
  };
  const scrollViewport=(event:React.UIEvent<HTMLDivElement>)=>{
    const element=event.currentTarget,left=element.scrollLeft,previous=lastScroll.current;
    lastScroll.current=left;
    const max=windowScrollLimit(cellCount*cellWidth,element.clientWidth,frozenWidth);
    const columns=Math.min(7,Math.floor(max/cellWidth/2));
    if(!pan.current&&columns>0&&left!==previous){
      const direction=left>previous&&left>=max-1?1:left<previous&&left<=1?-1:0;
      if(direction){
        const next=left-direction*columns*cellWidth;
        lastScroll.current=next;
        flushSync(()=>{setAnchor(current=>addDays(current,direction*columns*stepDays));setScrollOffset(next);});
        element.scrollLeft=next;return;
      }
    }
    setScrollOffset(left);
  };
  const endPan = (event: React.PointerEvent<HTMLDivElement>) => {
    const active = pan.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if(panFrame.current!==null){cancelAnimationFrame(panFrame.current);panFrame.current=null;}
    pendingPanX.current=null;applyPanPosition(event.clientX);
    suppressPanClick.current = active.moved;
    pan.current = null; setPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    window.setTimeout(()=>{suppressPanClick.current=false;},0);
  };
  const totalWidth = cellCount * cellWidth;
  const focusDate=(date:Date,leadingDays=0)=>{
    lastScroll.current=0;
    flushSync(()=>{setAnchor(addDays(startOfDay(date),-leadingDays));setScrollOffset(0);});
    if(viewport.current)viewport.current.scrollLeft=0;
  };
  const locateTaskFromAgenda=(entry:AgendaEntry)=>{
    const task=entry.task;
    setSelectedTask(null);setSelectedEdge(null);setHoveredTask(null);setHoveredEdge(null);
    setCollapsedProjects(current=>{const next=new Set(current);for(const projectId of task.projectIds)next.delete(projectId);return next;});
    expandTrack(rowId(task));
    setLocatedTask(entry.key);
    focusDate(new Date(task.start+"T00:00:00"),zoom==="month"?0:2);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const root=viewport.current;
      const target=[...document.querySelectorAll<HTMLElement>("button.task-body[data-task-motion]")].find(element=>element.dataset.taskMotion===entry.key);
      if(!root||!target)return;
      const rootRect=root.getBoundingClientRect(),targetRect=target.getBoundingClientRect();
      const tokens=getComputedStyle(document.documentElement);
      const stickyHeight=(Number.parseFloat(tokens.getPropertyValue("--timeline-head-height"))||0)+(Number.parseFloat(tokens.getPropertyValue("--agenda-height"))||0);
      const availableHeight=Math.max(0,root.clientHeight-stickyHeight);
      const top=root.scrollTop+targetRect.top-rootRect.top-stickyHeight-Math.max(0,(availableHeight-targetRect.height)/2);
      root.scrollTo({top:Math.max(0,top),behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
    }));
    if(locateTaskTimer.current)clearTimeout(locateTaskTimer.current);
    locateTaskTimer.current=setTimeout(()=>setLocatedTask(current=>current===entry.key?null:current),1400);
  };
  useEffect(()=>()=>{if(locateTaskTimer.current)clearTimeout(locateTaskTimer.current);},[]);
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>|null=null;
    const refresh=()=>{
      const now=new Date();
      setTodayMarkerTime(now);
      if(timer)clearTimeout(timer);
      timer=setTimeout(refresh,millisecondsUntilNextTodayMarker(now)+25);
    };
    const refreshWhenVisible=()=>{if(document.visibilityState==="visible")refresh();};
    refresh();
    document.addEventListener("visibilitychange",refreshWhenVisible);
    return()=>{if(timer)clearTimeout(timer);document.removeEventListener("visibilitychange",refreshWhenVisible);};
  },[]);
  const todayOffset = (differenceInCalendarDays(startOfDay(todayMarkerTime), anchor) + todayMarkerFraction(todayMarkerTime)) / stepDays;
  const taskGeometry=(task:Task)=>{
    const start=differenceInCalendarDays(new Date(task.start+"T00:00:00"),anchor)/stepDays;
    const end=(differenceInCalendarDays(new Date(task.end+"T00:00:00"),anchor)+1)/stepDays;
    const right=scrollOffset+Math.max(0,viewportWidth-frozenWidth);
    const side=foldedSide(start*cellWidth,end*cellWidth,scrollOffset,right,task.done,!!task.milestone);
    if(side){
      const row=visibleRows.find(row=>row.kind==="task"&&row.tasks.some(item=>item.id===task.id));
      const span=(item:Task)=>[differenceInCalendarDays(new Date(item.start+"T00:00:00"),anchor)*cellWidth/stepDays,(differenceInCalendarDays(new Date(item.end+"T00:00:00"),anchor)+1)*cellWidth/stepDays] as const;
      // Farthest-first so slot 0 hugs the viewport edge and nearer tasks sit inward.
      const hidden=(row?.kind==="task"?row.tasks.filter(item=>{const [a,b]=span(item);return foldedSide(a,b,scrollOffset,right,item.done,!!item.milestone)===side;}):[])
        .sort((a,b)=>side==="future"?b.start.localeCompare(a.start)||a.id.localeCompare(b.id):a.end.localeCompare(b.end)||a.id.localeCompare(b.id));
      const {slot,overflow,lead}=foldedSlot(Math.max(0,hidden.findIndex(item=>item.id===task.id)),hidden.length);
      const width=cellWidth/stepDays*FOLDED_PLACEHOLDER_FRACTION;
      const merged=overflow?hidden.slice(0,overflow):[];
      return {left:side==="past"?scrollOffset+slot*width:right-(slot+1)*width,width,placeholder:side,overflow,lead,merged};
    }
    return {left:start*cellWidth,width:task.milestone?28:taskBarWidth((end-start)*stepDays,cellWidth/stepDays),placeholder:null,overflow:0,lead:true,merged:[] as Task[]};
  };
  const saveOnEnter = (event:React.KeyboardEvent<HTMLElement>,save:()=>void) => {
    if(event.key!=="Enter"||event.defaultPrevented||event.repeat||event.nativeEvent.isComposing||event.nativeEvent.keyCode===229||event.shiftKey||event.ctrlKey||event.altKey||event.metaKey)return;
    const target=event.target as HTMLElement;
    if(!event.currentTarget.contains(target)||target.closest('select,summary,[data-enter-action="local"],[role="combobox"],[role="listbox"],[contenteditable="true"]'))return;
    // Actual action buttons retain Enter. Radio/checkbox tiles use Space for
    // selection, so Enter remains the editor-wide save shortcut after a choice.
    const button=target.closest("button");
    if(button&&!button.matches('[role="radio"],[role="checkbox"]'))return;
    event.preventDefault();event.stopPropagation();save();
  };
  const finishSettings=()=>{captureSettingsWidth();setSettingsOpen(false);};
  const saveTask = () => {
    if(dateErrors.start||dateErrors.end||editingEdges.some(edge=>dateErrors[edge.id+"-source"]||dateErrors[edge.id+"-target"])){setEditError("请修正日期输入后再保存。");return;}
    if (!editing || !editing.start || !editing.end) { setEditError("请填写事项名称和起止日期。"); return; }
    const outputs=taskOutputs(editing).map(output=>({...output,text:output.text.trim()}));
    const normalized = { ...editing, outputs, title: editing.title.trim() || t("未命名"), end: editing.end < editing.start ? editing.start : editing.end };
    if (normalized.recurrence?.until && normalized.recurrence.until < normalized.start && occurrenceEdit?.scope !== "single") {
      setEditError("结束重复日期应在开始日期当天或之后。"); return;
    }
    if (occurrenceEdit && occurrenceEdit.seriesId === normalized.id) {
      const series = tasks.find(task=>task.id===normalized.id);
      if (!series?.recurrence) { setEditing(null); return; }
      const replacement = changeOccurrence(series, occurrenceEdit.slot, occurrenceEdit.scope, normalized, createLocalId());
      if (replacement.length===1 && replacement[0]===series) { setEditing(null); setEditingEdges([]); setEditError(""); return; }
      if (!allowTaskOverlap && replacement.some(part=>!canPlaceItem([...tasks.filter(item=>item.id!==series.id),...replacement],part.id,false))) {
        setEditError("该事项与同轨道中的其他事项时间重叠。"); return;
      }
      changeSchedule(current=>({...current,tasks:current.tasks.flatMap(item=>item.id===series.id ? replacement : [item])}));
      if (replacement.length === 1 && !replacement[0].recurrence) setSelectedTask(replacement[0].id);
      setEditing(null); setEditingEdges([]); setEditError(""); return;
    }
    const allEdges = pruneDependencyOutputs([...edges.filter(edge => edge.source.taskId !== editing.id && edge.target.taskId !== editing.id), ...editingEdges],editing.id,outputs);
    if (hasCycle(allEdges)) { setEditError("这些关系会形成循环依赖，请调整前置或后接任务。"); return; }
    const previous=tasks.find(task=>task.id===normalized.id);
    const nextTasks=previous?tasks.map(task=>task.id===normalized.id?normalized:task):[...tasks,normalized];
    const placementChanged=!previous||previous.start!==normalized.start||previous.end!==normalized.end||rowId(previous)!==rowId(normalized)||JSON.stringify(previous.projectIds)!==JSON.stringify(normalized.projectIds);
    if((placementChanged||!!normalized.recurrence)&&!canPlaceItem(nextTasks,normalized.id,allowTaskOverlap)){setEditError("该事项与同轨道中的其他事项时间重叠。");return;}
    changeSchedule(current => ({ ...current, tasks: nextTasks, edges: allEdges }));
    setEditing(null); setEditingEdges([]); setNewTaskOutput(""); setEditError("");
  };
  const saveProject = () => {
    const name = newProjectName.trim();
    if (!name || projects.some(project => project.id!==editingProjectId&&project.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return;
    if(editingProjectId){changeSchedule(current=>({...current,projects:current.projects.map(project=>project.id===editingProjectId?{...project,name,color:newProjectColor}:project)}));setEditingProjectId(null);setNewProjectName("");setNewProjectOpen(false);return;}
    const projectId = createLocalId();
    changeSchedule(current => ({ ...current, projects: [...current.projects, { id: projectId, name, color: newProjectColor }] }));
    setNewProjectName("");
    setNewProjectOpen(false);
  };
  const openNewProject=()=>{setEditingProjectId(null);setNewProjectName("");setNewProjectColor(nextProjectColor(projects.length));setEditing(null);setSettingsOpen(false);setNewProjectOpen(true);};
  const openRenameProject=(project:Project)=>{setEditingProjectId(project.id);setNewProjectName(project.name);setNewProjectColor(project.color);setEditing(null);setSettingsOpen(false);setNewProjectOpen(true);};
  const openTrackEditor=(track:TaskTrack)=>{setEditingTrack({...track});setEditing(null);setSettingsOpen(false);setNewProjectOpen(false);};
  const commitTrack=(target:TaskTrack,archive:boolean)=>{
    const title=target.title.trim()||t("未命名任务轨");
    changeSchedule(current=>({...current,tracks:current.tracks.map(track=>{
      if(track.id!==target.id)return track;
      const edited={...track,title,type:target.type};
      return archive ? changeArchiveState(edited,true) : edited;
    })}));
    if(archive){
      setArchiveUndo({timelineId:activeTimelineId,kind:"track",id:target.id,name:title});
      setEditing(null); setSelectedTask(null); setSelectedEdge(null); setHoveredTask(null);  setPasteAnchor(null);
    }
    setEditingTrack(null);
  };
  const saveTrack=(archive=false)=>{if(editingTrack)commitTrack(editingTrack,archive);};
  const openSyncSettings=()=>{setSettingsCategory("sync");setMobileSettingsPage("sync");setEditing(null);setNewProjectOpen(false);setSettingsOpen(true);};
  const openSettingsAfterMenu=(key:string)=>{
    pendingMenuEditor.current={key,open:()=>{setEditing(null);setNewProjectOpen(false);setSettingsOpen(true);}};
  };
  const finishMenuClose=(event:Event,key:string)=>{
    const pending=pendingMenuEditor.current;
    if(pending?.key!==key)return;
    // Radix restores focus only after its close animation. Opening the editor here
    // keeps that restore from being interpreted as an outside interaction.
    event.preventDefault();pendingMenuEditor.current=null;pending.open();
  };
  const requestProjectDelete=(project:Project)=>setPendingProjectDelete({project,cascade:false});
  const confirmProjectDelete=()=>{
    if(!pendingProjectDelete)return;
    const {project,cascade}=pendingProjectDelete;
    const result=deleteProjectContent(tasks,edges,project.id,cascade);
    projectDeleteBackup.current=projectDeletionBackup(history.present,activeTimelineId,project,cascade,collapsedProjects.has(project.id));
    changeSchedule(current=>{const next=deleteProjectContent(current.tasks,current.edges,project.id,cascade);return {...current,projects:current.projects.filter(item=>item.id!==project.id),tasks:next.tasks,edges:next.edges};});
    setCollapsedProjects(current=>{const next=new Set(current);next.delete(project.id);return next;});
    setSelectedTask(null);setSelectedEdge(null);setPendingProjectDelete(null);setProjectUndoSeconds(5);
    setNotice(cascade?t("已删除“{0}”及其中 {1} 个事项。",project.name,result.affectedCount):t("已删除“{0}”，{1} 个事项已移至未分类。",project.name,result.unclassifiedCount));
  };
  const undoProjectDelete=()=>{
    const backup=projectDeleteBackup.current;
    if(!backup || backup.documentId!==activeTimelineId)return;
    changeSchedule(current=>restoreDeletedProject(current,backup,activeTimelineId));
    if(backup.collapsed)setCollapsedProjects(current=>new Set(current).add(backup.project.id));
    projectDeleteBackup.current=null;setProjectUndoSeconds(0);setNotice(t("已撤回项目删除。"));
  };
  const shiftTask = (task: Task, days: number) => ({ ...task, start: iso(addDays(new Date(task.start + "T00:00:00"), days)), end: iso(addDays(new Date(task.end + "T00:00:00"), days)) });
  const startTaskDrag = (event:React.PointerEvent<HTMLElement>,task:Task)=>{
    if(event.button!==0||!event.isPrimary)return;
    clearInsertion();
    if(dragFrame.current!==null){cancelAnimationFrame(dragFrame.current);dragFrame.current=null;}
    event.currentTarget.setPointerCapture(event.pointerId);
    pendingDragPointer.current=null;
    setDrag({id:task.id,startX:event.clientX,startY:event.clientY,startRowTop:(event.currentTarget.closest(".schedule-row") as HTMLElement)?.offsetTop??0,previewY:0,previewCells:0,moved:false});
  };
  const moveDrag = (event: React.PointerEvent, task: Task) => {
    if (!drag || drag.id !== task.id) return;
    pendingDragPointer.current={taskId:task.id,clientX:event.clientX,clientY:event.clientY};
    if(dragFrame.current!==null)return;
    dragFrame.current=requestAnimationFrame(()=>{
      dragFrame.current=null;const pointer=pendingDragPointer.current;pendingDragPointer.current=null;if(!pointer)return;
      trackInsertion(pointer.clientY);
      setDrag(current=>{if(!current||current.id!==pointer.taskId)return current;const distance=pointer.clientX-current.startX;return {...current,previewCells:Math.round(distance/cellWidth),previewY:pointer.clientY-current.startY,moved:current.moved||Math.abs(distance)>4||Math.abs(pointer.clientY-current.startY)>4};});
    });
  };
  const finishDrag = (event: React.PointerEvent, task: Task) => {
    if (!drag || drag.id !== task.id) return;
    if(dragFrame.current!==null){cancelAnimationFrame(dragFrame.current);dragFrame.current=null;}
    pendingDragPointer.current=null;
    const distance = event.clientX - drag.startX;
    const cells = Math.round(distance / cellWidth);
    const slot=insertionRef.current;
    const y=event.clientY-(timeline.current?.getBoundingClientRect().top??0);
    const targetRow=visibleRows[rowAtY(y)];
    let items=tasks;
    if(slot?.phase==="ready"){
      items=insertItemRow(items,task.id,slot.projectId,slot.before,createLocalId());
    } else if(targetRow&&targetRow.kind!=="insert"&&(Math.abs(event.clientY-drag.startY)>12)){
      items=moveItem(items,task.id,targetRow.project.id,trackTaskForRow(targetRow));
    }
    if(cells)items=items.map(t=>t.id===task.id?shiftTask(t,cells*stepDays):t);
    if(items!==tasks){
      if(!canPlaceItem(items,task.id,allowTaskOverlap))setNotice(t("该位置与其他事项重叠，已回到原位。"));
      else changeSchedule(current=>({...current,tasks:items}));
    }
    clearInsertion();
    if (drag.moved || Math.abs(distance) > 4) {
      suppressEdit.current = task.id;
      window.setTimeout(() => { if (suppressEdit.current === task.id) suppressEdit.current = null; }, 0);
    }
    setDrag(null);
  };
  const cancelTaskDrag=()=>{if(dragFrame.current!==null){cancelAnimationFrame(dragFrame.current);dragFrame.current=null;}pendingDragPointer.current=null;clearInsertion();setDrag(null);};
  const moveResize = (event: React.PointerEvent, task: Task) => {
    if (!resize || resize.id !== task.id) return;
    pendingResizePointer.current={taskId:task.id,clientX:event.clientX};
    if(resizeFrame.current!==null)return;
    resizeFrame.current=requestAnimationFrame(()=>{
      resizeFrame.current=null;const pointer=pendingResizePointer.current;pendingResizePointer.current=null;if(!pointer)return;
      setResize(current=>{if(!current||current.id!==pointer.taskId)return current;const distance=pointer.clientX-current.startX;const snappedDays=Math.round(distance/cellWidth)*stepDays;const durationDays=differenceInCalendarDays(new Date(task.end+"T00:00:00"),new Date(task.start+"T00:00:00"));const previewDays=current.edge==="start"?Math.min(snappedDays,durationDays):Math.max(snappedDays,-durationDays);return {...current,previewDays,moved:current.moved||Math.abs(distance)>4};});
    });
  };
  const finishResize = (event: React.PointerEvent, task: Task) => {
    if (!resize || resize.id !== task.id) return;
    if(resizeFrame.current!==null){cancelAnimationFrame(resizeFrame.current);resizeFrame.current=null;}
    pendingResizePointer.current=null;
    const distance = event.clientX - resize.startX;
    const snappedDays = Math.round(distance / cellWidth) * stepDays;
    const durationDays = differenceInCalendarDays(new Date(task.end + "T00:00:00"), new Date(task.start + "T00:00:00"));
    const days = resize.edge === "start" ? Math.min(snappedDays, durationDays) : Math.max(snappedDays, -durationDays);
    if(days){
      const nextTasks=tasks.map(item=>item.id!==task.id?item:resize.edge==="start"?{...item,start:iso(addDays(new Date(item.start+"T00:00:00"),days))}:{...item,end:iso(addDays(new Date(item.end+"T00:00:00"),days))});
      if(!canPlaceItem(nextTasks,task.id,allowTaskOverlap))setNotice(t("该位置与其他事项重叠，已回到原位。"));
      else changeSchedule(current=>({...current,tasks:nextTasks}));
    }
    if (resize.moved || Math.abs(distance) > 4) {
      suppressEdit.current = task.id;
      window.setTimeout(() => { if (suppressEdit.current === task.id) suppressEdit.current = null; }, 0);
    }
    setResize(null);
  };
  const cancelTaskResize=()=>{if(resizeFrame.current!==null){cancelAnimationFrame(resizeFrame.current);resizeFrame.current=null;}pendingResizePointer.current=null;setResize(null);};
  const selectTask = (event: React.MouseEvent, id: string) => {
    event.stopPropagation();
    if (suppressEdit.current === id || rowDrag || drag?.moved || resize?.moved) return;
    setSelectedTask(id); setSelectedEdge(null);setPasteAnchor(null);
  };
  const removeOccurrence = useCallback((seriesId: string, slot: string, scope: OccurrenceScope) => {
    changeSchedule(current => {
      const series = current.tasks.find(task => task.id === seriesId);
      if (!series?.recurrence) return current;
      const remaining = changeOccurrence(series, slot, scope, null, "");
      return {...current,
        tasks: current.tasks.flatMap(task => task.id === seriesId ? remaining : [task]),
        edges: remaining.length ? current.edges : current.edges.filter(edge => edge.source.taskId !== seriesId && edge.target.taskId !== seriesId),
      };
    });
    setSelectedTask(null); setHoveredTask(null);
  }, [changeSchedule]);
  const deleteTask = useCallback((id: string) => {
    changeSchedule(current => ({...current, tasks: current.tasks.filter(task => task.id !== id),
      edges: current.edges.filter(edge => edge.source.taskId !== id && edge.target.taskId !== id)}));
    setSelectedTask(null); setHoveredTask(null);
    notifyUndoable("事项及其关系已删除。");
  }, [changeSchedule, notifyUndoable]);
  const requestOccurrenceDelete = useCallback((id: string, startTodoUndo?: () => void) => {
    const entry = occurrenceLookup.get(id);
    if (!entry) return false;
    setPendingOccurrenceDelete({seriesId: entry.seriesId, slot: entry.slot, title: entry.task.title, startTodoUndo});
    return true;
  }, [occurrenceLookup, setPendingOccurrenceDelete]);
  const confirmOccurrenceDelete = (scope: OccurrenceScope) => {
    if (!pendingOccurrenceDelete) return;
    const {seriesId, slot, startTodoUndo} = pendingOccurrenceDelete;
    const index = tasks.findIndex(task => task.id === seriesId);
    const series = tasks[index];
    if (!series?.recurrence) return;
    if (startTodoUndo) {
      todoDeleteBackup.current = scope === "future" && slot === series.start
        ? {kind:"task",task:series,index,track:trackById.get(rowId(series)),edges:edges.filter(edge=>edge.source.taskId===seriesId||edge.target.taskId===seriesId)}
        : {kind:"occurrence",seriesId,slot,scope,rule:series.recurrence};
      startTodoUndo();
    }
    removeOccurrence(seriesId, slot, scope);
    setEditing(null); setEditingEdges([]);
    notifyUndoable(scope === "single" ? "已删除本次。" : "已删除本次及以后。");
  };
  const taskClipboardRef=useRef<TaskClipboardPayload|null>(null);
  const rememberTaskClipboard=useCallback((payload:TaskClipboardPayload|null)=>{
    taskClipboardRef.current=payload;
    try{if(payload)sessionStorage.setItem(TASK_CLIPBOARD_STORAGE_KEY,JSON.stringify(payload));else sessionStorage.removeItem(TASK_CLIPBOARD_STORAGE_KEY);}catch{}
  },[]);
  const readTaskClipboard=useCallback(()=>{
    if(taskClipboardRef.current)return taskClipboardRef.current;
    let payload:TaskClipboardPayload|null=null;
    try{payload=parseTaskClipboard(sessionStorage.getItem(TASK_CLIPBOARD_STORAGE_KEY));}catch{}
    taskClipboardRef.current=payload;
    return payload;
  },[]);
  const copySelectedTask=useCallback((kind:"copy"|"cut")=>{
    const occurrence=selectedTask ? occurrenceLookup.get(selectedTask) : undefined;
    const task=occurrence ? {...occurrence.task,id:createLocalId(),recurrence:undefined,rowId:rowId(occurrence.task)} : tasks.find(item=>item.id===selectedTask);
    if(!task || !selectedTask)return;
    rememberTaskClipboard({version:1,kind,sourceDocumentId:activeTimelineId,task:copyTaskSnapshot(task),edges:kind==="cut"?edges.filter(edge=>edge.source.taskId===task.id||edge.target.taskId===task.id).map(edge=>({...edge,source:{...edge.source},target:{...edge.target},outputIds:edge.outputIds?[...edge.outputIds]:undefined})):undefined});
    if(kind==="cut"){
      if (occurrence) removeOccurrence(occurrence.task.id, occurrence.slot, "single");
      else deleteTask(selectedTask);
      setNotice(t("已剪切事项“{0}”，可切换 TimeLine 后粘贴。",t(task.title)));
    }else setNotice(t("已复制事项“{0}”。",t(task.title)));
  },[activeTimelineId,deleteTask,removeOccurrence,edges,rememberTaskClipboard,selectedTask,t,tasks,occurrenceLookup]);
  const pasteTaskClipboard=useCallback(()=>{
    const payload=readTaskClipboard();
    if(!payload){setNotice(t("没有可粘贴的事项。"));return;}
    const activeAnchor=pasteAnchor?.documentId===activeTimelineId&&activeProjects.some(project=>project.id===pasteAnchor.projectId)?pasteAnchor:null;
    const selected=selectedEntry?.task;
    const projectId=activeAnchor?.projectId??selected?.projectIds.find(id=>activeProjects.some(project=>project.id===id))??payload.task.projectIds.find(id=>activeProjects.some(project=>project.id===id))??activeProjects[0]?.id;
    if(!projectId){setNotice(t("请先创建项目，再粘贴事项。"));return;}
    const pasted=taskFromClipboard({payload,tasks,selectedTask:selected,anchor:activeAnchor?{start:activeAnchor.date,rowId:activeAnchor.rowId,order:activeAnchor.order}:undefined,projectId,currentDocumentId:activeTimelineId,allowOverlap:allowTaskOverlap,createId:createLocalId});
    if(!canPlaceItem([...tasks,pasted],pasted.id,allowTaskOverlap)){setNotice(t("该事项与同轨道中的其他事项时间重叠。"));return;}
    changeSchedule(current=>{
      const nextTasks=[...current.tasks,pasted];
      const taskIds=new Set(nextTasks.map(task=>task.id));
      const restoredEdges=payload.kind==="cut"&&payload.sourceDocumentId===activeTimelineId&&pasted.id===payload.task.id?(payload.edges??[]).filter(edge=>taskIds.has(edge.source.taskId)&&taskIds.has(edge.target.taskId)&&!current.edges.some(currentEdge=>currentEdge.id===edge.id)):[];
      return {...current,tasks:nextTasks,edges:uniqueDependencies([...current.edges,...restoredEdges])};
    });
    if(payload.kind==="cut")rememberTaskClipboard(null);
    setSelectedTask(pasted.id);setSelectedEdge(null);setHoveredTask(null);setPasteAnchor(null);
    setNotice(activeAnchor&&pasted.start!==activeAnchor.date?t("点击位置有重叠，已从 {0} 开始粘贴“{1}”。",pasted.start,t(pasted.title)):t("已粘贴事项“{0}”。",t(pasted.title)));
  },[activeTimelineId,allowTaskOverlap,changeSchedule,pasteAnchor,activeProjects,readTaskClipboard,rememberTaskClipboard,t,tasks,selectedEntry]);
  const stepHistory = useCallback((direction: "undo" | "redo") => {
    setHistory(current => {
      const next = direction === "redo" ? redo(current) : undo(current);
      if(next === current) return current;
      return {...next,present:{...next.present,
        projects:archiveStatesAfterHistory(current.present.projects,next.present.projects),
        tracks:archiveStatesAfterHistory(current.present.tracks,next.present.tracks),
        tasks:archiveStatesAfterHistory(current.present.tasks,next.present.tasks),
      }};
    });
    setSelectedTask(null); setSelectedEdge(null); setHoveredTask(null);  setNotice("");
  }, []);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (event.defaultPrevented || event.isComposing || target?.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="dialog"],[role="menu"],[role="listbox"]') || editing || pendingOccurrenceDelete || newProjectOpen || settingsOpen || !ready) return;
      if (drag || resize || rowDrag || pan.current || linkGesture.current) return;
      const key = event.key.toLowerCase();
      if(target?.closest(".inbox-panel")&&(key==="delete"||key==="backspace"))return;
      if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === "z" || key === "y")) {
        event.preventDefault();
        stepHistory(key === "y" || event.shiftKey ? "redo" : "undo");
      } else if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && !event.repeat && (key === "c" || key === "x") && selectedTask) {
        event.preventDefault();copySelectedTask(key==="x"?"cut":"copy");
      } else if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && !event.repeat && key === "v") {
        event.preventDefault();pasteTaskClipboard();
      } else if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && (key === "delete" || key === "backspace") && (selectedTask || selectedEdge)) {
        event.preventDefault();
        if (!event.repeat) {
          if (selectedEdge) { changeSchedule(current=>({...current,edges:current.edges.filter(edge=>edge.id!==selectedEdge)})); setSelectedEdge(null); notifyUndoable("连线已删除。"); }
          else if (selectedTask && !requestOccurrenceDelete(selectedTask)) deleteTask(selectedTask);
        }
      } else if (key === "escape") { setSelectedTask(null); setSelectedEdge(null); setPasteAnchor(null);  }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedTask, selectedEdge, changeSchedule, deleteTask, requestOccurrenceDelete, stepHistory, notifyUndoable, pendingOccurrenceDelete, copySelectedTask, pasteTaskClipboard, editing, newProjectOpen, settingsOpen, ready, drag, resize, rowDrag]);
  const openTask = (task: Task, anchorElement: HTMLElement, slot?: string) => {
    if (suppressEdit.current === task.id) { suppressEdit.current = null; return; }
    setOccurrenceEdit(slot ? {seriesId:task.id, slot, scope:"single"} : null);
    setEditorAnchor(anchorElement);
    setSelectedTask(slot ? occurrenceKey(task.id,slot) : task.id); setSelectedEdge(null);setCreationMonth(null);setDateErrors({});setCustomTypeOpen(false);setSettingsOpen(false);setNewProjectOpen(false);
    setEditing({ ...task, outputs:taskOutputs(task).map(output=>({...output})) });
    setNewTaskOutput("");
    setEditingEdges(edges.filter(edge => edge.source.taskId === task.id || edge.target.taskId === task.id)); setEditError("");
  };
  const openAgendaEntry=(entry:AgendaEntry,element:HTMLElement)=>openTask(entry.task,element,entry.slot);
  const setAgendaEntryDone=(entry:AgendaEntry,done:boolean)=>{
    changeSchedule(current=>({...current,tasks:current.tasks.flatMap(task=>{
      if(task.id!==entry.seriesId)return [task];
      return entry.slot&&task.recurrence ? changeOccurrence(task,entry.slot,"single",{...entry.task,done},"") : [{...task,done}];
    })}));
    notifyUndoable(t(done?"已完成「{0}」":"已改为未完成「{0}」",t(entry.task.title)));
  };
  const deleteAgendaEntry=(entry:AgendaEntry)=>{
    if(entry.slot)setPendingOccurrenceDelete({seriesId:entry.seriesId,slot:entry.slot,title:entry.task.title});
    else deleteTask(entry.seriesId);
  };
  const moveAgendaEntry=(entry:AgendaEntry,date:string)=>{
    const nextTasks=moveEntry(tasks,entry,date);
    if(nextTasks===tasks)return;
    if(!canPlaceItem(nextTasks,entry.seriesId,allowTaskOverlap)){setNotice(t("该事项与同轨道中的其他事项时间重叠。"));return;}
    changeSchedule(current=>({...current,tasks:nextTasks}));
    notifyUndoable(t("已改到 {0}。",format(new Date(date+"T00:00:00"),language==="en"?"MMM d":"M月d日",{locale:language==="zh"?zhCN:enUS})));
  };
  const confirmScheduleTodo=(projectId:string,date:string)=>{
    const id=scheduleTodo?.id;setScheduleTodo(null);if(!id)return;
    changeSchedule(current=>{const next=scheduleInboxAsTask(current.tasks,current.inbox,id,projectId,date,defaultTaskType);return next?{...current,...next}:current;});
    setNotice(t("已排进日程。"));
  };
  const openEdgeEditor=(edge:Dependency)=>{
    const source=tasks.find(task=>task.id===edge.source.taskId);
    if(!source)return;
    setSelectedEdge(edge.id);setSelectedTask(null);setHoveredTask(null);setEditing(null);setSettingsOpen(false);setNewProjectOpen(false);
    setEditingEdge({...edge,outputIds:[...new Set(edge.outputIds??[])]});
    setEdgeSourceOutputs(taskOutputs(source).map(output=>({...output})));
    setNewEdgeOutput("");
  };
  const addTaskOutput=()=>{
    const text=newTaskOutput.trim();
    if(!editing||!text)return;
    setEditing({...editing,outputs:[...taskOutputs(editing),{id:createLocalId(),text}]});
    setNewTaskOutput("");
  };
  const addEdgeOutput=()=>{
    const text=newEdgeOutput.trim();
    if(!editingEdge||!text)return;
    const output={id:createLocalId(),text};
    setEdgeSourceOutputs(current=>[...current,output]);
    setEditingEdge(current=>current?{...current,outputIds:[...new Set([...(current.outputIds??[]),output.id])]}:current);
    setNewEdgeOutput("");
  };
  const saveEdge=()=>{
    if(!editingEdge)return;
    const outputIds=new Set(editingEdge.outputIds??[]);
    const normalizedOutputs=edgeSourceOutputs.map(output=>({...output,text:output.text.trim()})).filter(output=>output.text);
    const validIds=new Set(normalizedOutputs.map(output=>output.id));
    const normalizedEdge={...editingEdge,outputIds:[...outputIds].filter(id=>validIds.has(id))};
    changeSchedule(current=>({
      ...current,
      tasks:current.tasks.map(task=>task.id===normalizedEdge.source.taskId?{...task,outputs:normalizedOutputs}:task),
      edges:current.edges.map(edge=>edge.id===normalizedEdge.id?normalizedEdge:edge),
    }));
    setEditingEdge(null);setEdgeSourceOutputs([]);setNewEdgeOutput("");
  };
  const monthRange=(month:string,endMonth="")=>{
    const base=new Date(month+"-01T00:00:00");
    const sixteenth=addDays(base,15),today=startOfDay(new Date());
    const endBase=endMonth?new Date(endMonth+"-01T00:00:00"):addMonths(base,1);
    return {start:iso(today<sixteenth?today:sixteenth),end:iso(addDays(endBase,14))};
  };
  const addTaskToProject = (projectId: string, editorOrigin: ReferenceType, start=iso(zoom==="month"?addDays(anchor,Math.floor(scrollOffset/cellWidth)):new Date()), targetRowId?:string, exact=false) => {
    setCollapsedProjects(current => { const next = new Set(current); next.delete(projectId); return next; });
    explicitEndDate.current=false;
    setOccurrenceEdit(null);
    setEditorAnchor(editorOrigin);
    if(targetRowId)expandTrack(targetRowId);
    setDateErrors({});setCustomTypeOpen(false);setSettingsOpen(false);setNewProjectOpen(false);
    const month=start.slice(0,7);
    setCreationMonth(zoom==="month"&&!exact?month:null);setEndingMonth("");
    const range=zoom==="month"&&!exact?monthRange(month):{start,end:iso(addDays(new Date(start+"T00:00:00"),defaultDays-1))};
    setEditing({ ...emptyTask(projectId), ...range, type:taskTypeForTrack(tasks,tracks,targetRowId,defaultTaskType), done:false, rowId:targetRowId, id: createLocalId(), order: { [projectId]:targetRowId?(tasks.find(task=>rowId(task)===targetRowId)?.order[projectId]??tasks.length):tasks.length } }); setNewTaskOutput(""); setEditError("");
    setEditingEdges([]);
  };
  const createAtPoint=(event:React.MouseEvent<HTMLDivElement>)=>{
    if((event.target as Element).closest('button,input,select,textarea,[role="button"],[role="separator"]')||suppressPanClick.current||linkGesture.current)return;
    const rect=event.currentTarget.getBoundingClientRect();
    const index=rowAtY(event.clientY-rect.top);
    const projectId=visibleRows[index]?.project.id??visibleRows.at(-1)?.project.id??activeProjects[0]?.id;
    if(!projectId)return;
    event.preventDefault();event.stopPropagation();
    setPasteAnchor(null);
    const day=Math.floor((event.clientX-rect.left)/cellWidth*stepDays);
    const targetTask=trackTaskForRow(visibleRows[index]);
    addTaskToProject(projectId,gridPointAnchor(event.currentTarget,event.clientX,event.clientY),iso(addDays(anchor,day)),targetTask?rowId(targetTask):undefined,true);
  };
  const choosePasteAnchor=(event:React.MouseEvent<HTMLDivElement>)=>{
    if((event.target as Element).closest('button,input,select,textarea,[role="button"],[role="separator"]')||suppressPanClick.current||linkGesture.current)return;
    const rect=event.currentTarget.getBoundingClientRect(),index=rowAtY(event.clientY-rect.top),row=visibleRows[index];
    if(!row||row.kind==="insert"||row.kind==="summary")return;
    const day=Math.floor((event.clientX-rect.left)/cellWidth*stepDays);
    setPasteAnchor({documentId:activeTimelineId,projectId:row.project.id,rowId:row.kind==="task"?rowId(row.task):undefined,order:row.kind==="task"?row.task.order[row.project.id]:undefined,rowKind:row.kind,date:iso(addDays(anchor,day))});
    setSelectedTask(null);setSelectedEdge(null);setHoveredTask(null);setHoveredEdge(null);
  };
  function expandTrack(id:string){
    setCollapsedTracks(current=>{
      if(!current.has(id))return current;
      const next=new Set(current);next.delete(id);return next;
    });
  }
  function toggleTrack(id:string){
    setCollapsedTracks(current=>{
      const next=new Set(current);
      if(next.has(id))next.delete(id);else next.add(id);
      return next;
    });
    setSelectedTask(null);setSelectedEdge(null);setHoveredTask(null);setPasteAnchor(null);
  }
  const toggleProject = (projectId: string) => {
    const willCollapse = !collapsedProjects.has(projectId);
    const reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const bounds = projectBounds.get(projectId);
    if (!reducedMotion && bounds) {
      const existingTimer = projectTransitionTimers.current.get(projectId);
      if (existingTimer) clearTimeout(existingTimer);
      const exitingRows = visibleRows
        .map((row, index) => ({ row, relTop: rowTops[index] - bounds.top, height: rowHeight(row) }))
        .filter(item => item.row.project.id === projectId);
      const group = projectGroups.find(item => item.project.id === projectId);
      const nextRows = group ? buildProjectRows(group, willCollapse, collapsedTracks) : [];
      const nextHeight = nextRows.reduce(
        (sum, row) => sum + (row.kind === "add" ? layoutTokens.addRowHeight : row.kind === "summary" || (row.kind === "empty" && willCollapse) ? COLLAPSED_PROJECT_HEIGHT : timelineRowHeight),
        0,
      );
      if (bounds.height !== nextHeight) {
        const token = ++projectTransitionToken.current;
        setProjectTransitions(current => {
          const next = new Map(current);
          next.set(projectId, {
            token,
            mode: willCollapse ? "collapsing" : "expanding",
            fromHeight: bounds.height,
            toHeight: nextHeight,
            exitingRows,
          });
          return next;
        });
        const timer = setTimeout(() => {
          projectTransitionTimers.current.delete(projectId);
          setProjectTransitions(current => {
            if (current.get(projectId)?.token !== token) return current;
            const next = new Map(current);
            next.delete(projectId);
            return next;
          });
        }, ROW_MOTION_MS);
        projectTransitionTimers.current.set(projectId, timer);
      }
    }
    setCollapsedProjects(current => {
      const next = new Set(current);
      if (next.has(projectId)) next.delete(projectId); else next.add(projectId);
      return next;
    });
    setSelectedTask(null);setSelectedEdge(null);setHoveredTask(null);setPasteAnchor(null);
  };
  const switchTimeline=async(documentId:string)=>{
    if(documentId===activeTimelineId)return;
    try{
      await saveQueueRef.current.catch(()=>undefined);
      // A delayed or in-flight sync for the timeline being left would be dropped by the scope change: remember it.
      const leaving=scheduleDocumentRef.current?.documentId;
      // Edits held back by an unresolved tab conflict are kept as a recovery copy before leaving.
      if(tabConflictRef.current&&scheduleDocumentRef.current&&!preserveConflictBackup(advanceScheduleDocument(persistedStateRef.current,scheduleDocumentRef.current,deviceIdRef.current,undefined,createLocalId),"tab")){setNotice(t(BACKUP_FAILED_NOTICE));return;}
      if(leaving&&(cloudSyncTimer.current!==null||cloudSyncRunning.current||cloudSyncQueued.current)){cancelScheduledCloudSync();cloudSyncQueued.current=false;markPendingDirty(leaving);}
      let document=readTimelineDocument(localStorage,documentId);
      let cloudRevision:CloudRevision|null=null;
      if(!document&&syncAccount){const snapshot=await new SitesScheduleStore().load(documentId);if(snapshot){document=snapshot.document;cloudRevision=snapshot.serverRevision;writeTimelineDocument(localStorage,document);}}
      if(!document){setNotice(t("这个 TimeLine 暂时无法打开。"));return;}
      rememberActiveTimelineId(localStorage,documentId);scheduleStorageRef.current=createBrowserScheduleStorage<unknown>(localStorage,timelineDocumentKey(documentId));adoptDocument(document);
      tabConflictRef.current=null;setTabConflict(null);
      const selected=loadTimelineIndex(localStorage).find(item=>item.documentId===documentId);const updated=selected?upsertTimeline(localStorage,{...selected,title:document.title||selected.title,updatedAt:document.updatedAt,cloudOnly:false,cloudBacked:selected.cloudBacked||cloudRevision!==null}):loadTimelineIndex(localStorage);
      setActiveTimelineId(documentId);setTimelines(updated);applyPersistedState(document.data);
      if(cloudRevision!==null&&syncAccount)checkpointStore(`sites:${syncAccount.email.toLowerCase()}`).save(checkpointFrom({documentId,serverRevision:cloudRevision,updatedAt:document.updatedAt,document}));
      setSelectedTask(null);setSelectedEdge(null);setPasteAnchor(null);setEditing(null);setNotice(t("已打开“{0}”。",document.title||t("我的 TimeLine")));
      if(readPendingDirty().includes(documentId))scheduleCloudSync(150);
    }catch{setNotice(t("这个 TimeLine 暂时无法打开。"));}
  };
  const openWebDavTimeline = async () => {
    if (!webDavImport) return;
    const {snapshot,connection} = webDavImport;
    setWebDavImport(null);
    try {
      const id = snapshot.documentId;
      const localDocument = readTimelineDocument(localStorage,id);
      if (!localDocument) {
        const document = loadScheduleDocument(snapshot.document,deviceIdRef.current).document;
        writeTimelineDocument(localStorage,document);
        checkpointStore(webDavCheckpointScope(connection)).save(checkpointFrom(snapshot));
      }
      const entry = localDocument ?? snapshot.document;
      upsertTimeline(localStorage,{documentId:id,title:entry.title || "我的 TimeLine",updatedAt:entry.updatedAt,temporary:false,cloudOnly:false});
      await switchTimeline(id);
      if (scheduleDocumentRef.current?.documentId === id) enableWebDav(connection);
    } catch { setNotice(t("这个 TimeLine 暂时无法打开。")); }
  };
  const openExample=async()=>{
    await saveQueueRef.current.catch(()=>undefined);
    if(tabConflictRef.current&&scheduleDocumentRef.current&&!preserveConflictBackup(advanceScheduleDocument(persistedStateRef.current,scheduleDocumentRef.current,deviceIdRef.current,undefined,createLocalId),"tab")){setNotice(t(BACKUP_FAILED_NOTICE));return;}
    const freshTasks=initialTasks();
    const state={...persistedState,collapsed:[],collapsedTracks:[],projects:initialProjects(),tasks:freshTasks,edges:initialEdges(),tracks:tracksFromTasks(freshTasks),inbox:[]} as PersistedState;
    const document={...advanceScheduleDocument(state,null,deviceIdRef.current,undefined,createLocalId),title:"示例 TimeLine"};
    writeTimelineDocument(localStorage,document);const next=upsertTimeline(localStorage,{documentId:document.documentId,title:document.title,updatedAt:document.updatedAt,temporary:true});rememberActiveTimelineId(localStorage,document.documentId);
    if(cloudSyncTimer.current!==null||cloudSyncRunning.current||cloudSyncQueued.current){const leaving=scheduleDocumentRef.current?.documentId;cancelScheduledCloudSync();cloudSyncQueued.current=false;if(leaving)markPendingDirty(leaving);}
    scheduleStorageRef.current=createBrowserScheduleStorage<unknown>(localStorage,timelineDocumentKey(document.documentId));adoptDocument(document);tabConflictRef.current=null;setTabConflict(null);setTimelines(next);setActiveTimelineId(document.documentId);applyPersistedState(document.data);setSelectedTask(null);setSelectedEdge(null);setPasteAnchor(null);setEditing(null);setNotice(t("已打开新的示例 TimeLine，原数据未受影响。"));
  };
  // Open-source edition: keeping a temporary timeline promotes it locally; WebDAV then syncs it as usual.
  const keepCurrentTimeline=async()=>{
    await saveQueueRef.current.catch(()=>undefined);const document=scheduleDocumentRef.current;if(!document)return;
    const entry=loadTimelineIndex(localStorage).find(item=>item.documentId===document.documentId);
    setTimelines(upsertTimeline(localStorage,{documentId:document.documentId,title:entry?.title||document.title||"示例 TimeLine",updatedAt:document.updatedAt,temporary:false}));
    setNotice(t(syncProvider==="webdav"?"已保留此 TimeLine，将按当前 WebDAV 设置同步。":"已保留此 TimeLine，数据保存在此浏览器。"));
    if(syncProvider==="webdav")scheduleCloudSync(150);
  };
  const commitTimelineRename=async(entry:TimelineEntry)=>{
    const title=(timelineDrafts[entry.documentId]??entry.title).trim().slice(0,80);
    if(!title){setNotice(t("TimeLine 名称不能为空。"));return;}
    if(timelines.some(item=>item.documentId!==entry.documentId&&item.title.toLocaleLowerCase()===title.toLocaleLowerCase())){setNotice(t("这个 TimeLine 名称已经存在。"));return;}
    try{
      await saveQueueRef.current.catch(()=>undefined);
      let updatedAt=new Date().toISOString();
      if(syncAccount&&entry.cloudBacked){const result=await renameCloudTimeline(entry.documentId,title);updatedAt=result.timeline.updatedAt;}
      await saveQueueRef.current;
      const document=readTimelineDocument(localStorage,entry.documentId);
      if(document){
        const renamed={...document,title};
        writeTimelineDocument(localStorage,renamed);
        if(scheduleDocumentRef.current?.documentId===entry.documentId)adoptDocument(renamed);
      }
      const updated=upsertTimeline(localStorage,{...entry,title,updatedAt});setTimelines(updated);setTimelineDrafts(current=>{const next={...current};delete next[entry.documentId];return next;});
      if(entry.documentId===activeTimelineId&&syncProvider==="sites")scheduleCloudSync(100);
      setNotice(t("TimeLine 已重命名。"));
    }catch{setNotice(t("暂时无法重命名这个 TimeLine。"));}
  };
  const confirmTimelineDelete=async()=>{
    const entry=pendingTimelineDelete;if(!entry)return;
    if(timelines.length<=1){setPendingTimelineDelete(null);setNotice(t("至少需要保留一个 TimeLine。"));return;}
    try{
      cancelScheduledCloudSync();
      await saveQueueRef.current.catch(()=>undefined);
      if(syncAccount&&entry.cloudBacked)await deleteCloudTimeline(entry.documentId);
      clearPendingDirty(entry.documentId);
      const remaining=removeTimeline(localStorage,entry.documentId);localStorage.removeItem(timelineDocumentKey(entry.documentId));setTimelines(remaining);setPendingTimelineDelete(null);
      setTimelineDrafts(current=>{const next={...current};delete next[entry.documentId];return next;});
      if(entry.documentId===activeTimelineId&&remaining[0])await switchTimeline(remaining[0].documentId);
      setNotice(t("已删除“{0}”。",entry.title));
    }catch(error){setPendingTimelineDelete(null);setNotice(t(error instanceof SyncRequestError&&error.code==="last_timeline"?"云端至少需要保留一个 TimeLine。":"暂时无法删除这个 TimeLine。"));}
  };
  const displayGeometry = (task: Task) => {
    const activeResize = resize?.id === task.id ? resize : null;
    const previewTask = activeResize ? activeResize.edge === "start"
      ? { ...task, start: iso(addDays(new Date(task.start + "T00:00:00"), activeResize.previewDays)) }
      : { ...task, end: iso(addDays(new Date(task.end + "T00:00:00"), activeResize.previewDays)) }
      : task;
    return taskGeometry(drag?.id===task.id?shiftTask(previewTask,drag.previewCells*stepDays):previewTask);
  };
  const summaryTask = (row: Extract<VisibleRow, { kind: "summary" }>): Task => ({
    id: `summary-${row.project.id}-${row.trackTask?rowId(row.trackTask):"project"}`, title: row.trackTask?trackFor(row.trackTask).title:row.project.name, projectIds: [row.project.id], order: {}, type: fallbackType,
    start: row.tasks.reduce((earliest, task) => task.start < earliest ? task.start : earliest, row.tasks[0].start),
    end: row.tasks.reduce((latest, task) => task.end > latest ? task.end : latest, row.tasks[0].end),
    done: false,
  });
  const connectionCache=useRef(new Map<string,RenderedConnection>());
  const connections = useMemo(() => {
    const geometry = (row: VisibleRow, taskId?:string) => row.kind === "task" ? displayGeometry(row.tasks.find(task=>task.id===taskId)??row.task) : row.kind === "summary" ? taskGeometry(summaryTask(row)) : { left: 0, width: 0 };
    const clearance = layoutTokens.routeClearance;
    const obstacles=visibleRows.flatMap((row,i)=>row.kind==="task"?row.tasks.map(task=>{const g=displayGeometry(task);return {left:g.left-clearance,right:g.left+g.width+clearance,top:rowTops[i]+barTop-clearance+dragOffset(task.id),bottom:rowTops[i]+barBottom+clearance+dragOffset(task.id)};}):row.kind==="summary"&&row.tasks.length?[{left:geometry(row).left-clearance,right:geometry(row).left+geometry(row).width+clearance,top:rowTops[i]+summaryBarTop-clearance,bottom:rowTops[i]+summaryBarBottom+clearance}]:[]);
    const rowsFor = (id: string) => visibleRows.flatMap((row, i) => (row.kind === "task" ? row.tasks.some(task=>task.id===id) : row.kind === "summary" && row.tasks.some(t => t.id === id)) ? [i] : []);
    const pointFor = (port: Port, rowIndex: number) => {
      const row = visibleRows[rowIndex]; const g = geometry(row,port.taskId);
      const task = row.kind === "task" ? row.tasks.find(task=>task.id===port.taskId) : row.kind === "summary" ? summaryTask(row) : undefined;
      const original = tasks.find(t => t.id === port.taskId);
      const days = task && original ? differenceInCalendarDays(new Date(portDate(port, original) + "T00:00:00"), new Date(task.start + "T00:00:00")) : 0;
      const x = g.left + portOffset(days,cellWidth/stepDays,g.width,task?.milestone);
      const bounds=row.kind==="summary"?{top:summaryBarTop,bottom:summaryBarBottom}:{top:barTop,bottom:barBottom};
      const y = rowTops[rowIndex] + bounds[port.side]+dragOffset(port.taskId);
      return { x, y };
    };
    const previousCache=connectionCache.current;
    const nextCache=new Map<string,RenderedConnection>();
    const renderedConnections=edges.flatMap(edge => {
      const sources = rowsFor(edge.source.taskId); const targets = rowsFor(edge.target.taskId);
      const source = tasks.find(t => t.id === edge.source.taskId); const target = tasks.find(t => t.id === edge.target.taskId);
      if (!source || !target) return [];
      const pairs = new Map<string, [number, number]>();
      const nearest = (i: number, options: number[]) => [...options].sort((a,b) => Number(visibleRows[b].project.id === visibleRows[i].project.id) - Number(visibleRows[a].project.id === visibleRows[i].project.id) || Math.abs(a-i)-Math.abs(b-i))[0];
      sources.forEach(i => { const j = nearest(i,targets); if(j !== undefined) pairs.set(i+"-"+j,[i,j]); });
      targets.forEach(j => { const i = nearest(j,sources); if(i !== undefined) pairs.set(i+"-"+j,[i,j]); });
      return [...pairs].filter(([, [i,j]])=>i!==j||visibleRows[i].kind!=="summary").map(([key,[i,j]]) => {
        const renderKey=edge.id+"-"+key;
        const activeTaskId=drag?.id??resize?.id;
        if(activeTaskId&&edge.source.taskId!==activeTaskId&&edge.target.taskId!==activeTaskId){
          const cached=previousCache.get(renderKey);
          if(cached){nextCache.set(renderKey,cached);return cached;}
        }
        // Presentation-only routing: preserve manually stored ports when the option is disabled.
        const displayedEdge:Dependency=autoConnectionSides?{...edge,source:{...edge.source,side:j>i?"bottom":"top"},target:{...edge.target,side:j>=i?"top":"bottom"}}:edge;
        const routedEdge=displayedEdge;
        const from = pointFor(routedEdge.source,i); const to = pointFor(routedEdge.target,j);
        const outsideFrom = { x: from.x, y: from.y + (routedEdge.source.side === "top" ? -clearance : clearance) };
        const outsideTo = { x: to.x, y: to.y + (routedEdge.target.side === "top" ? -clearance : clearance) };
        const nearbyObstacles=obstaclesNearRoute(outsideFrom,outsideTo,obstacles,Math.max(cellWidth*2,timelineRowHeight*2));
        const route = routeAroundTasks(outsideFrom,outsideTo,nearbyObstacles);
        const rendered:RenderedConnection={ key:renderKey, edge:displayedEdge, from, to, path: smoothRoute([from,...route,to],layoutTokens.cornerRadius,arrowSize), conflicts: portDate(edge.target,target) < portDate(edge.source,source) };
        nextCache.set(renderKey,rendered);
        return rendered;
      });
    });
    connectionCache.current=nextCache;
    return renderedConnections;
  }, [visibleRows, tasks, edges, drag, resize, anchor, cellWidth, stepDays, autoConnectionSides, scrollOffset, barTop, barBottom, summaryBarTop, summaryBarBottom, rowTops, arrowSize, timelineRowHeight]);
  const focusTask=hoveredTask??selectedTask;
  const depths = useMemo(() => relatedDepths(focusTask, edges), [focusTask, edges]);
  const highlight = (id: string) => {
    const task=tasks.find(task=>task.id===id);
    return { opacity:(task?.done&&completedMode==="fade"?appearance.completedOpacity/100:1)*(categoryFilter&&task?.type!==categoryFilter? .2:1) };
  };
  const startRowDrag=(event:React.PointerEvent,task:Task,projectId:string)=>{
    if(event.button!==0)return;event.preventDefault();event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    rowGesture.current={taskId:task.id,projectId,pointerId:event.pointerId,startY:event.clientY,active:false,target:""};
    setRowDrag({taskId:task.id,projectId});rowPreviewRef.current=null;
  };
  useEffect(()=>{
    const move=(event:PointerEvent)=>{
      const gesture=rowGesture.current;if(!gesture||gesture.pointerId!==event.pointerId||!timeline.current)return;
      if(!gesture.active&&Math.abs(event.clientY-gesture.startY)<5)return;
      gesture.active=true;event.preventDefault();
      const index=rowAtY(event.clientY-timeline.current.getBoundingClientRect().top);const target=visibleRows[index];if(!target)return;
      const source=tasks.find(task=>task.id===gesture.taskId),targetTask=trackTaskForRow(target);if(targetTask&&source&&rowId(targetTask)===rowId(source))return;
      const after=event.clientY-timeline.current.getBoundingClientRect().top>rowTops[index]+rowHeight(target)/2;
      let before=targetTask?.id;
      if(after&&targetTask)before=visibleRows[index+1]?.project.id===target.project.id?trackTaskForRow(visibleRows[index+1])?.id:undefined;
      const beforeTask=tasks.find(task=>task.id===before);if(source&&beforeTask&&rowId(beforeTask)===rowId(source))return;
      const key=target.project.id+":"+before;if(key===gesture.target)return;gesture.target=key;
      const next=moveRow(tasks,gesture.taskId,gesture.projectId,target.project.id,before);rowPreviewRef.current=next;setRowPreview(next);
    };
    const finish=()=>{const gesture=rowGesture.current;if(!gesture)return;if(gesture.active&&rowPreviewRef.current){const items=rowPreviewRef.current;changeSchedule(current=>({...current,tasks:items}));suppressEdit.current=gesture.taskId;window.setTimeout(()=>{suppressEdit.current=null;},0);}rowGesture.current=null;rowPreviewRef.current=null;setRowPreview(null);setRowDrag(null);};
    const cancel=()=>{rowGesture.current=null;rowPreviewRef.current=null;setRowPreview(null);setRowDrag(null);};
    const key=(event:KeyboardEvent)=>{if(event.key==="Escape")cancel();};
    window.addEventListener("pointermove",move,{passive:false});window.addEventListener("pointerup",finish);window.addEventListener("pointercancel",cancel);window.addEventListener("blur",cancel);window.addEventListener("keydown",key);
    return()=>{window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",finish);window.removeEventListener("pointercancel",cancel);window.removeEventListener("blur",cancel);window.removeEventListener("keydown",key);};
  },[tasks,visibleRows,rowTops,changeSchedule]);
  const startProjectDrag=(event:React.PointerEvent,projectId:string)=>{
    if(event.button!==0||!event.isPrimary)return;
    event.preventDefault();event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    projectGesture.current={projectId,pointerId:event.pointerId,startY:event.clientY,active:false,target:""};
    projectPreviewRef.current=null;setProjectDrag(projectId);
  };
  useEffect(()=>{
    const move=(event:PointerEvent)=>{
      const gesture=projectGesture.current;
      if(!gesture||gesture.pointerId!==event.pointerId)return;
      if(!gesture.active&&Math.abs(event.clientY-gesture.startY)<5)return;
      gesture.active=true;event.preventDefault();
      const movingTier=projectPinTier(gesture.projectId,todayProjectIds,overdueProjectIds);
      const cards=Array.from(document.querySelectorAll<HTMLElement>("[data-project-card]")).filter(card=>!pinTodayProjects||(card.dataset.pinTier??"other")===movingTier);
      const target=cards.find(card=>{const rect=card.getBoundingClientRect();return event.clientY>=rect.top&&event.clientY<=rect.bottom;})
        ??cards.reduce<HTMLElement|null>((nearest,card)=>!nearest||Math.abs(card.getBoundingClientRect().top+card.offsetHeight/2-event.clientY)<Math.abs(nearest.getBoundingClientRect().top+nearest.offsetHeight/2-event.clientY)?card:nearest,null);
      const targetId=target?.dataset.projectCard;
      if(!targetId||targetId===gesture.projectId)return;
      const rect=target.getBoundingClientRect(),after=event.clientY>rect.top+rect.height/2;
      const targetKey=`${targetId}:${after}`;
      if(targetKey===gesture.target)return;
      gesture.target=targetKey;
      const current=projectPreviewRef.current??projects;
      const next=reorderProjects(current,gesture.projectId,targetId,after,todayProjectIds,overdueProjectIds,pinTodayProjects);
      if(!next)return;
      projectPreviewRef.current=next;setProjectPreview(next);
    };
    const finish=()=>{
      const gesture=projectGesture.current;if(!gesture)return;
      const preview=projectPreviewRef.current;
      if(gesture.active&&preview){
        const order=new Map(preview.map((project,index)=>[project.id,index]));
        changeSchedule(current=>({...current,projects:[...current.projects].sort((a,b)=>(order.get(a.id)??Number.MAX_SAFE_INTEGER)-(order.get(b.id)??Number.MAX_SAFE_INTEGER))}));
      }
      projectGesture.current=null;projectPreviewRef.current=null;setProjectPreview(null);setProjectDrag(null);
    };
    const cancel=()=>{projectGesture.current=null;projectPreviewRef.current=null;setProjectPreview(null);setProjectDrag(null);};
    const key=(event:KeyboardEvent)=>{if(event.key==="Escape")cancel();};
    window.addEventListener("pointermove",move,{passive:false});window.addEventListener("pointerup",finish);window.addEventListener("pointercancel",cancel);window.addEventListener("blur",cancel);window.addEventListener("keydown",key);
    return()=>{window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",finish);window.removeEventListener("pointercancel",cancel);window.removeEventListener("blur",cancel);window.removeEventListener("keydown",key);};
  },[projects,changeSchedule,todayProjectIds,overdueProjectIds,pinTodayProjects]);
  const linkPortAt = (element:HTMLElement, task:Task, side:Port["side"]) => {
    const rect=element.getBoundingClientRect(), canvas=timeline.current!.getBoundingClientRect();
    const day=Number(element.dataset.linkDay);
    return { port:{taskId:task.id,day,side}, point:{x:rect.left-canvas.left+rect.width/2,y:rect.top-canvas.top+(side==="top"?rect.height+handleGap:-handleGap)} };
  };
  const startLink = (event:React.PointerEvent<HTMLElement>,task:Task,side:Port["side"]) => {
    if(event.button!==0||!event.isPrimary)return;
    event.stopPropagation(); event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const {port,point}=linkPortAt(event.currentTarget,task,side);
    const gesture:LinkGesture={pointerId:event.pointerId,source:port,from:point,to:point,target:null};
    linkGesture.current=gesture;setHoveredTask(null);setLinkPreview({...gesture});
  };
  const startEndpoint = (event:React.PointerEvent<SVGCircleElement>, connection:(typeof connections)[number], movingEnd:"source"|"target") => {
    if(event.button!==0||!event.isPrimary)return;
    event.preventDefault();event.stopPropagation();event.currentTarget.setPointerCapture(event.pointerId);
    const fixedEnd=movingEnd==="source"?"target":"source";
    const gesture:LinkGesture={pointerId:event.pointerId,edgeId:connection.edge.id,movingEnd,source:connection.edge[fixedEnd],from:movingEnd==="source"?connection.to:connection.from,to:movingEnd==="source"?connection.from:connection.to,target:connection.edge[movingEnd]};
    linkGesture.current=gesture;setHoveredTask(null);setLinkPreview({...gesture});
  };
  useEffect(()=>{
    const cancel=()=>{
      if(linkMoveFrame.current!==null){cancelAnimationFrame(linkMoveFrame.current);linkMoveFrame.current=null;}
      pendingLinkPointer.current=null;
      linkGesture.current=null; setLinkPreview(null);
    };
    const update=(clientX:number,clientY:number)=>{
      const current=linkGesture.current;
      if(!current||!timeline.current)return;
      const canvas=timeline.current.getBoundingClientRect();
      current.to={x:clientX-canvas.left,y:clientY-canvas.top}; current.target=null;
      let nearest=20;
      for(const element of Array.from(timeline.current.querySelectorAll<HTMLElement>("[data-link-task]"))){
        const task=tasks.find(item=>item.id===element.dataset.linkTask);
        if(!task||task.id===current.source.taskId)continue;
        const side=element.dataset.linkSide as Port["side"];
        const {port,point}=linkPortAt(element,task,side);
        const distance=Math.hypot(point.x-current.to.x,point.y-current.to.y);
        if(distance<nearest){nearest=distance;current.target=port;}
      }
      if(current.target){
        const target=current.target;
        const candidates=Array.from(timeline.current.querySelectorAll<HTMLElement>("[data-link-task]")).filter(el=>el.dataset.linkTask===target.taskId&&el.dataset.linkSide===target.side&&Number(el.dataset.linkDay)===target.day);
        const task=tasks.find(t=>t.id===target.taskId)!;
        const points=candidates.map(el=>linkPortAt(el,task,target.side).point);
        current.to=points.sort((a,b)=>Math.hypot(a.x-current.to.x,a.y-current.to.y)-Math.hypot(b.x-current.to.x,b.y-current.to.y))[0];
      }
      setLinkPreview({...current});
    };
    const move=(event:PointerEvent)=>{
      const current=linkGesture.current;
      if(!current||current.pointerId!==event.pointerId||!timeline.current)return;
      event.preventDefault();pendingLinkPointer.current={clientX:event.clientX,clientY:event.clientY};
      if(linkMoveFrame.current!==null)return;
      linkMoveFrame.current=requestAnimationFrame(()=>{linkMoveFrame.current=null;const pointer=pendingLinkPointer.current;pendingLinkPointer.current=null;if(pointer)update(pointer.clientX,pointer.clientY);});
    };
    const finish=(event:PointerEvent)=>{
      const current=linkGesture.current;if(!current||current.pointerId!==event.pointerId)return;
      if(linkMoveFrame.current!==null){cancelAnimationFrame(linkMoveFrame.current);linkMoveFrame.current=null;}
      pendingLinkPointer.current=null;update(event.clientX,event.clientY);
      if(current.target){
        const previousEdge=edges.find(item=>item.id===current.edgeId);
        const source=current.movingEnd==="source"?current.target:current.source;
        const edge:Dependency={id:current.edgeId??createLocalId(),source,target:current.movingEnd==="source"?current.source:current.target,outputIds:previousEdge?.source.taskId===source.taskId?[...(previousEdge.outputIds??[])]:[]};
        const otherEdges=edges.filter(item=>item.id!==current.edgeId);
        if(hasCycle([...otherEdges,edge]))setNotice(t("这条连线会形成循环依赖，请选择其他事项。"));
        else if(otherEdges.some(item=>dependencyPairKey(item)===dependencyPairKey(edge)))setNotice(t("这两个节点已经连接。"));
        else {changeSchedule(state=>{
          if(current.edgeId){
            const existing=state.edges.find(item=>item.id===current.edgeId);
            if(JSON.stringify(existing)===JSON.stringify(edge))return state;
            return {...state,edges:state.edges.map(item=>item.id===current.edgeId?edge:item)};
          }
          return {...state,edges:[...state.edges,edge]};
        });setSelectedEdge(edge.id);setSelectedTask(null);setNotice("");}
      }
      cancel();
    };
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"&&linkGesture.current){event.preventDefault();cancel();}};
    window.addEventListener("pointermove",move,{passive:false});window.addEventListener("pointerup",finish);window.addEventListener("pointercancel",cancel);window.addEventListener("blur",cancel);window.addEventListener("keydown",escape);
    return ()=>{window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",finish);window.removeEventListener("pointercancel",cancel);window.removeEventListener("blur",cancel);window.removeEventListener("keydown",escape);};
  },[tasks,edges,anchor,cellWidth,stepDays,changeSchedule,handleWidth,handleGap]);
  const previewPath = useMemo(()=>{
    if(!linkPreview)return "";
    const {from,to,source,target}=linkPreview;
    const clearance=layoutTokens.routeClearance;
    const outsideFrom={x:from.x,y:from.y+(source.side==="top"?-clearance:clearance)};
    const outsideTo=target?{x:to.x,y:to.y+(target.side==="top"?-clearance:clearance)}:to;
    const obstacles=visibleRows.flatMap((row,i)=>{
      const items=row.kind==="task"?row.tasks:row.kind==="summary"&&row.tasks.length?[summaryTask(row)]:[];
      const bounds=row.kind==="summary"?{top:summaryBarTop,bottom:summaryBarBottom}:{top:barTop,bottom:barBottom};
      return items.map(task=>{const g=taskGeometry(task);return {left:g.left-clearance,right:g.left+g.width+clearance,top:rowTops[i]+bounds.top-clearance,bottom:rowTops[i]+bounds.bottom+clearance};});
    });
    const nearbyObstacles=obstaclesNearRoute(outsideFrom,outsideTo,obstacles,Math.max(cellWidth*2,timelineRowHeight*2));
    return smoothRoute([from,...routeAroundTasks(outsideFrom,outsideTo,nearbyObstacles),to],layoutTokens.cornerRadius,arrowSize);
  },[linkPreview,visibleRows,anchor,cellWidth,stepDays,barTop,barBottom,summaryBarTop,summaryBarBottom,arrowSize,rowTops,timelineRowHeight]);

  const dateRangeFormatter = useMemo(() => new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-US", {
    year: "numeric", month: "short", day: "numeric",
  }), [language]);
  const editorDateLabel = (task: Task) => {
    const start = new Date(task.start + "T00:00:00");
    const end = new Date(task.end + "T00:00:00");
    return start <= end
      ? dateRangeFormatter.formatRange(start, end)
      : task.start + " – " + task.end;
  };

  const relationEditor = (direction: "source" | "target") => {
    if (!editing) return null;
    const own = direction === "source" ? "target" : "source";
    const linked = new Set(editingEdges.flatMap(edge => [edge.source.taskId, edge.target.taskId]));
    const selected = editingEdges.filter(edge => edge[own].taskId === editing.id);
    return <div className="grid gap-2"><Label>{direction === "source" ? t("前置任务（多选）") : t("后接任务（多选）")}</Label>
      <Select value="" onValueChange={id => {
        const other = tasks.find(task => task.id === id)!;
        const source = direction === "source" ? other : editing; const target = direction === "source" ? editing : other;
        setEditingEdges(current => [...current,{ id: createLocalId(),source: {taskId:source.id,day:duration(source),side:"bottom"},target:{taskId:target.id,day:0,side:"top"} }]);
      }}><SelectTrigger><SelectValue placeholder={t("＋ 添加关联任务")} /></SelectTrigger><SelectContent>{activeTasks.filter(task => task.id !== editing.id && !linked.has(task.id)).map(task => <SelectItem key={task.id} value={task.id} className="choice-tile my-1 rounded-md" style={{"--choice-color":colors[task.type]||fallbackColor} as React.CSSProperties}><span className="mr-2 inline-block size-2 rounded-full" style={{background:colors[task.type]||fallbackColor}}/>{t(task.title)}</SelectItem>)}</SelectContent></Select>
      {selected.map(edge => <div key={edge.id} className="choice-tile rounded-lg border p-3 text-sm" style={{"--choice-color":colors[tasks.find(task=>task.id===edge[direction].taskId)?.type||fallbackType]||fallbackColor} as React.CSSProperties}>
        <div className="mb-2 flex items-center justify-between"><span>{t(tasks.find(task => task.id === edge[direction].taskId)?.title??"")}</span><button aria-label={t("移除关系")} onClick={() => setEditingEdges(current => current.filter(item => item.id !== edge.id))}><X size={15}/></button></div>
        {(["source","target"] as const).map(end => { const task = edge[end].taskId === editing.id ? editing : tasks.find(t => t.id === edge[end].taskId); if(!task) return null; return <div key={end} className="mb-2 grid grid-cols-[64px_minmax(0,1fr)] items-start gap-2">
          <span className="pt-2 text-sm">{end === "source" ? t("输出时间") : t("输入时间")}</span>
          <ManualDateField label={end==="source" ? t("输出时间") : t("输入时间")} min={task.start} max={task.end} value={portDate(edge[end],task)} onInvalid={invalid=>setDateErrors(current=>({...current,[edge.id+"-"+end]:invalid}))} onValid={value=>{const day=differenceInCalendarDays(new Date(value+"T00:00:00"),new Date(task.start+"T00:00:00"));setEditingEdges(current=>current.map(item=>item.id===edge.id?{...item,[end]:{...item[end],day}}:item));}}/>
        </div>; })}
      </div>)}
    </div>;
  };

  const openBarMenu = (event: React.MouseEvent<HTMLButtonElement>, id: string) => {
    event.preventDefault();event.stopPropagation();
    setSelectedTask(id);setSelectedEdge(null);setHoveredTask(null);
    setBarMenu({element:event.currentTarget, x:event.clientX, y:event.clientY});
  };
  const taskBarInteractions = (task: Task, slot?: string) => ({
    onContextMenu: (event: React.MouseEvent<HTMLButtonElement>) => openBarMenu(event, occurrenceKey(task.id,slot)),
    onClick: (event: React.MouseEvent<HTMLButtonElement>) =>
      selectTask(event, slot ? occurrenceKey(task.id, slot) : task.id),
    onDoubleClick: (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      openTask(task, event.currentTarget, slot);
    },
  });
  const renderOccurrence = (series:Task, {slot:scheduled,task}:OccurrenceEntry) => {
    const key = occurrenceKey(series.id,scheduled);
    if (completedMode==="hide" && task.done && locatedTask!==key) return null;
    const pixelsPerDay = cellWidth / stepDays;
    const left = dayDifference(agendaDates[0],task.start) * pixelsPerDay;
    const width = taskBarWidth(dayDifference(task.start,task.end)+1,pixelsPerDay);
    const compact = width <= 80;
    const expanding = hoveredTask===key && editing?.id!==series.id && !drag && !resize && !linkPreview;
    const label = t(task.title);
    return <button type="button" key={key} aria-pressed={selectedTask===key} data-task-motion={key} data-occurrence={scheduled} data-overdue={taskPhase(task,todayKey)==="已逾期"||undefined}
      data-located={locatedTask===key||undefined} aria-label={t("{0}，{1}，{2}",label,t(frequencyLabels[series.recurrence!.frequency]),task.start)}
      title={label+" · "+task.start+" · "+t(frequencyLabels[series.recurrence!.frequency])}
      onMouseEnter={()=>setHoveredTask(key)} onMouseLeave={()=>setHoveredTask(null)}
      className={`task-body absolute flex cursor-pointer select-none items-center text-left ${compact?"px-[3px]":"px-2"}`}
      style={{left,width,top:barTop,height:appearance.barHeight,zIndex:expanding?40:20,"--task-color":colors[task.type]||fallbackColor,
        opacity:task.done&&completedMode==="fade"?appearance.completedOpacity/100:1} as React.CSSProperties}
      {...taskBarInteractions(task, scheduled)}>
        <ExpandingTaskLabel compact={compact} title={compact?label:`↻ ${label}`} expandedTitle={`↻ ${label}`} width={width} height={appearance.barHeight} active={expanding} completed={task.done}/>
        {compact && <span aria-hidden="true" className="task-repeat-corner" style={{opacity:expanding?0:undefined}}>↻</span>}
      </button>;
  };
  const renderTask=(task:Task)=>{
    const g=displayGeometry(task);
    const activeDrag=drag?.id===task.id?drag:null;
    const color=colors[task.type]||fallbackColor;
    const taskStyle={"--task-color":color,left:g.left,top:barTop,width:g.width,height:appearance.barHeight,...highlight(task.id)} as React.CSSProperties;
    if(g.placeholder&&!activeDrag&&!g.lead)return null;
    if(g.placeholder&&!activeDrag&&g.overflow){
      const names=g.merged.map(item=>t(item.title)).join("、");
      return <button data-task-motion={task.id} className="task-body task-placeholder absolute overflow-hidden" data-overflow="true" aria-label={t(g.placeholder==="future"?"另有 {0} 项晚于当前视图：{1}":"另有 {0} 项早于当前视图：{1}",g.overflow,names)} title={names} aria-pressed={g.merged.some(item=>item.id===selectedTask)} style={{...taskStyle,"--task-color":"var(--muted-foreground)",zIndex:20} as React.CSSProperties} onClick={event=>{event.stopPropagation();focusDate(new Date(task.start+"T00:00:00"));}}>+{g.overflow}</button>;
    }
    if(g.placeholder&&!activeDrag)return <button data-task-motion={task.id} data-located={locatedTask===task.id||undefined} onContextMenu={event=>openBarMenu(event,task.id)} className="task-body task-placeholder absolute overflow-hidden" aria-label={t(g.placeholder==="future"?"{0}，晚于当前视图":"{0}，早于当前视图", t(task.title))} title={t(task.title)+" · "+task.start+"—"+task.end} aria-pressed={selectedTask===task.id} style={{...taskStyle,zIndex:task.milestone?45:20}} onClick={event=>selectTask(event,task.id)} onDoubleClick={event=>{event.stopPropagation();focusDate(new Date(task.start+"T00:00:00"));setSelectedTask(task.id);}} onMouseEnter={()=>setHoveredTask(task.id)} onMouseLeave={()=>setHoveredTask(null)}>{g.placeholder==="future"?"›":"‹"}</button>;
    const milestoneSize=appearance.barHeight/Math.SQRT2;
    const pixelsPerDay=cellWidth/stepDays;
    const nodeWidth=Math.min(pixelsPerDay,Math.max(handleWidth,8));
    const nodeDays=task.milestone?[0]:visiblePortDays(duration(task),g.left,pixelsPerDay,scrollOffset,scrollOffset+Math.max(0,viewportWidth-frozenWidth));
    const expanding=hoveredTask===task.id&&editing?.id!==task.id&&!drag&&!resize&&!linkPreview;
    const expansionScale=expanding?(task.milestone?1.3:Math.max(taskExpansionScales[task.id]??1,1.06)):1;
    const expansionX=expandedInset(task.milestone?milestoneSize:g.width,expansionScale);
    const expansionY=expandedInset(task.milestone?milestoneSize:appearance.barHeight,expansionScale);
    const baseTop=task.milestone?(timelineRowHeight-milestoneSize)/2:barTop;
    const baseBottom=task.milestone?baseTop+milestoneSize:barBottom;
    return <TooltipProvider><Tooltip open={taskHoverHints&&!editing&&hoveredTask===task.id&&!drag&&!resize&&!linkPreview}><TooltipTrigger asChild>
      <button data-task-motion={task.id} data-located={locatedTask===task.id||undefined} data-overdue={taskPhase(task,todayKey)==="已逾期"||undefined} aria-label={t(task.title)} aria-pressed={selectedTask===task.id}
        onPointerDown={event=>startTaskDrag(event,task)} onPointerMove={event=>moveDrag(event,task)} onPointerUp={event=>finishDrag(event,task)}
        onPointerCancel={cancelTaskDrag} onMouseEnter={()=>setHoveredTask(task.id)} onMouseLeave={()=>setHoveredTask(null)}
        {...taskBarInteractions(task)}
        className={`task-body absolute flex touch-none select-none items-center text-left ${task.milestone?"milestone justify-center rotate-45":g.width<=80?"px-[3px]":"px-2"} ${activeDrag?"cursor-grabbing":"cursor-grab"}`}
        style={{...taskStyle,scale:task.milestone&&expanding?1.3:1,...(task.milestone?{width:milestoneSize,height:milestoneSize,left:g.left+(g.width-milestoneSize)/2,top:(timelineRowHeight-milestoneSize)/2}:{}),translate:activeDrag?`0 ${dragOffset(task.id)}px`:undefined,zIndex:task.milestone?45:hoveredTask===task.id&&!linkPreview?40:20}}>
        {task.milestone ? <Diamond size={layoutTokens.arrowSize*2} className="-rotate-45"/> : <>
          <ExpandingTaskLabel compact={g.width<=80} title={t(task.title)} width={g.width} height={appearance.barHeight} active={expanding} completed={task.done} onScaleChange={scale=>registerTaskExpansion(task.id,scale)}/>
          {(["start","end"] as const).map(edge=><span key={edge} role="separator" aria-label={t("调整{0}的{1}日期", t(task.title), edge==="start" ? t("开始") : t("结束"))}
            onClick={event=>event.stopPropagation()} onPointerDown={event=>{if(event.button!==0)return;event.stopPropagation();if(resizeFrame.current!==null){cancelAnimationFrame(resizeFrame.current);resizeFrame.current=null;}pendingResizePointer.current=null;event.currentTarget.setPointerCapture(event.pointerId);setResize({id:task.id,edge,startX:event.clientX,previewDays:0,moved:false});}}
            onPointerMove={event=>moveResize(event,task)} onPointerUp={event=>finishResize(event,task)} onPointerCancel={cancelTaskResize}
            className="task-resize-edge absolute inset-y-0 z-10 cursor-ew-resize touch-none" style={{[edge==="start"?"left":"right"]:-expansionX-5,width:10}}/>)}
        </>}
      </button></TooltipTrigger><TooltipContent side="top" sideOffset={12} className="task-action-tip">
        {task.milestone&&<div className="task-tip-milestone"><span className="meta">{t("里程碑")}</span><strong>{t(task.title)}</strong><span className="meta">{task.start}</span></div>}
        <div className="task-tip-title">{t("可执行操作")}</div>
        <div className="task-tip-actions">
          <span><kbd>{t("单击")}</kbd>{t("选中事项")}</span>
          <span><kbd>{t("双击")}</kbd>{t("编辑事项")}</span>
          <span><kbd>{t("拖动事项")}</kbd>{t("移动日期或换行")}</span>
          {!task.milestone&&<span><kbd>{t("左右边缘")}</kbd>{t("调整起止日期")}</span>}
          <span><kbd>{t("上下节点")}</kbd>{t("拖动建立连线")}</span>
        </div>
        <span className="task-tip-setting">{t("可在设置中关闭此提示")}</span>
      </TooltipContent>
      {(["top","bottom"] as const).flatMap(side=>nodeDays.map(day=><span key={side+"-"+day} data-task-motion={task.id} role="button" tabIndex={-1}
        aria-label={t("{0} {1}{2}连接点", t(task.title), iso(addDays(new Date(task.start+"T00:00:00"),day)), (side==="top"?t("顶部"):t("底部")))}
        data-link-task={task.id} data-link-side={side} data-link-day={day} title={t("{0} · 拖动建立连线", iso(addDays(new Date(task.start+"T00:00:00"),day)))}
        onPointerDown={event=>startLink(event,task,side)} onClick={event=>{event.preventDefault();event.stopPropagation();}}
        className="date-node absolute z-50 cursor-crosshair"
        data-connecting={!!linkPreview}
        style={{left:g.left+portOffset(day,pixelsPerDay,g.width,task.milestone)-nodeWidth/2,width:nodeWidth,top:(side==="top"?baseTop-expansionY-handleGap-handleWidth:baseBottom+expansionY+handleGap)+dragOffset(task.id),height:handleWidth,"--node-size":Math.min(handleWidth,pixelsPerDay*.6)+"px"} as React.CSSProperties}/>))}

    </Tooltip></TooltipProvider>;
  };
  const inboxTarget=(event:React.DragEvent)=>{
    if(!inboxDragging||!timeline.current||!viewport.current)return null;
    const rect=timeline.current.getBoundingClientRect(),view=viewport.current.getBoundingClientRect();
    if(event.clientX<view.left+frozenWidth||event.clientX>view.right||event.clientY<view.top||event.clientY>view.bottom)return null;
    const index=rowAtY(event.clientY-rect.top),row=visibleRows[index];
    const day=Math.floor((event.clientX-rect.left)/cellWidth*stepDays);
    return {day,left:day*cellWidth/stepDays,top:row?rowTops[index]:0,height:row?rowHeight(row):timelineRowHeight,row};
  };
  function setProjectArchived(project: Project, archived: boolean) {
    changeSchedule(current => ({...current, projects: current.projects.map(item =>
      item.id === project.id ? changeArchiveState(item, archived) : item)}));
    setArchiveUndo(archived ? {timelineId:activeTimelineId,kind:"project",id:project.id,name:project.name} : null);
    setSelectedTask(null);
    setSelectedEdge(null);
  }
  function restoreArchivedItem(kind: "task"|"project"|"track", id: string) {
    if (kind === "project") {
      const project = projects.find(item => item.id === id);
      if (project) setProjectArchived(project,false);
    } else if (kind === "track") {
      changeSchedule(current=>({...current,tracks:current.tracks.map(track=>
        track.id===id ? changeArchiveState(track,false) : track)}));
      setArchiveUndo(null);
    } else {
      changeSchedule(current => ({...current,tasks:current.tasks.map(task =>
        task.id === id ? changeArchiveState(task,false) : task)}));
      setArchiveUndo(null);
    }
  }
  const todoItems=useMemo(()=>[...inbox,...projectTasksToTodo(todoWindow.map(entry=>({...entry.task,id:entry.key})))],[inbox,todoWindow]);
  const entryForTodo=(item:InboxItem):AgendaEntry|undefined=>{
    if(!item.taskId)return;
    return occurrenceLookup.get(item.taskId) ?? todoWindow.find(entry=>entry.key===item.taskId);
  };
  const scheduleInbox=(date:string)=>{
    const id=inboxDragging;
    setInboxDrop(null);setInboxDragging(null);clearInsertion();
    if(!id)return;
    const item=todoItems.find(entry=>entry.id===id);if(!item)return;
    const entry=entryForTodo(item);
    if((entry?.task.start??item.date)===date)return;
    if(entry){
      const nextTasks=moveEntry(tasks,entry,date);
      if(!canPlaceItem(nextTasks,entry.seriesId,allowTaskOverlap)){setNotice(t("该位置与其他事项重叠，已回到原位。"));return;}
      changeSchedule(current=>({...current,tasks:nextTasks}));
    }else changeSchedule(current=>({...current,inbox:current.inbox.map(entry=>entry.id===id?{...entry,date}:entry)}));
    notifyUndoable("已加入当日待办。");
  };
  const placeTodoInTimeline=(id:string,date:string,destination:RowDestination)=>{
    const item=todoItems.find(entry=>entry.id===id);if(!item)return;
    const result=placeTodoOnRow(tasks,item,entryForTodo(item),date,destination,defaultTaskType,allowTaskOverlap,createLocalId());
    if(!result){setNotice(t("该位置与其他事项重叠，已回到原位。"));return;}
    if(result.tasks===tasks)return;
    changeSchedule(current=>({...current,tasks:result.tasks,inbox:item.taskId?current.inbox:current.inbox.filter(entry=>entry.id!==id)}));
    notifyUndoable(result.detached?"已从重复系列拆为独立事项并移动到新行。":item.taskId?"已移动事项。":"已在该行建立一日事项。");
  };
  const dropInbox=(event:React.DragEvent)=>{
    const target=inboxTarget(event);
    if(!target)return;
    event.preventDefault();event.stopPropagation();
    const id=inboxDragging,date=iso(addDays(anchor,target.day)),slot=insertionRef.current;
    setInboxDrop(null);setInboxDragging(null);
    if(id && slot?.phase==="ready")placeTodoInTimeline(id,date,{projectId:slot.projectId,newRow:{id:createLocalId(),before:slot.before}});
    else if(id && target.row)placeTodoInTimeline(id,date,{projectId:target.row.project.id,target:trackTaskForRow(target.row)});
    clearInsertion();
  };
  const updateTodoItems=(items:InboxItem[])=>changeSchedule(current=>{
    const editableIds=new Set(visibleProjectTasks(current.tasks,current.projects,current.tracks).filter(task=>!task.recurrence).map(task=>task.id));
    const next=reconcileTodoList(current.tasks,current.edges,items,editableIds);
    return {...current,...next,tasks:reconcileOccurrenceTodos(next.tasks,items,occurrenceLookup)};
  });
  const deleteTodoItem=(item:InboxItem)=>{
    if(item.taskId){
      const index=tasks.findIndex(task=>task.id===item.taskId),task=tasks[index];if(!task)return;
      todoDeleteBackup.current={kind:"task",task,track:trackById.get(rowId(task)),index,edges:edges.filter(edge=>edge.source.taskId===task.id||edge.target.taskId===task.id)};
      changeSchedule(current=>({...current,tasks:current.tasks.filter(entry=>entry.id!==task.id),edges:current.edges.filter(edge=>edge.source.taskId!==task.id&&edge.target.taskId!==task.id)}));
      if(selectedTask===task.id)setSelectedTask(null);if(hoveredTask===task.id)setHoveredTask(null);
    }else{
      const index=inbox.findIndex(entry=>entry.id===item.id),source=inbox[index];if(!source)return;
      todoDeleteBackup.current={kind:"inbox",item:source,index};
      changeSchedule(current=>({...current,inbox:current.inbox.filter(entry=>entry.id!==source.id)}));
    }
  };
  const undoTodoDelete=()=>{
    const backup=todoDeleteBackup.current;if(!backup)return;todoDeleteBackup.current=null;
    changeSchedule(current=>{
      if(backup.kind==="occurrence"){
        return {...current,tasks:current.tasks.map(task=>{
          if(task.id!==backup.seriesId || !task.recurrence)return task;
          const exceptions={...task.recurrence.exceptions};
          if(backup.scope==="future"){
            if(task.recurrence.until!==calendarShift(backup.slot,-1))return task;
            const restored=Object.entries(backup.rule.exceptions??{}).filter(([slot])=>slot>=backup.slot);
            return {...task,recurrence:{...task.recurrence,until:backup.rule.until,exceptions:{...exceptions,...Object.fromEntries(restored)}}};
          }
          if(exceptions[backup.slot]!==null)return task;
          const previous=backup.rule.exceptions?.[backup.slot];
          if(previous===undefined)delete exceptions[backup.slot];else exceptions[backup.slot]=previous;
          return {...task,recurrence:{...task.recurrence,exceptions}};
        })};
      }
      if(backup.kind==="inbox"){
        if(current.inbox.some(item=>item.id===backup.item.id))return current;
        const next=[...current.inbox];next.splice(Math.min(backup.index,next.length),0,backup.item);return {...current,inbox:next};
      }
      if(current.tasks.some(task=>task.id===backup.task.id))return current;
      const next=[...current.tasks];next.splice(Math.min(backup.index,next.length),0,backup.task);
      const trackIds=new Set(current.tracks.map(track=>track.id));return {...current,tasks:next,tracks:backup.track&&!trackIds.has(backup.track.id)?[...current.tracks,backup.track]:current.tracks,edges:uniqueDependencies([...current.edges,...backup.edges])};
    });
    setNotice(t("已撤回删除。"));
  };
  const timelineTitle="TimeLine";
  const currentTimeline=timelines.find(item=>item.documentId===activeTimelineId);
  const inboxTitle="TodoList";
  const addWorkType=(selectForEditing=false)=>{
    const name=customTypeName.trim().slice(0,24);if(!name){setNotice(t("请输入工作类型名称。"));return;}
    if(colors[name]){setNotice(t("这个工作类型已经存在。"));return;}
    setColors(current=>({...current,[name]:customTypeColor}));
    if(selectForEditing&&editing)setEditing({...editing,type:name});
    setCustomTypeName("");setCustomTypeOpen(false);setNotice(t("工作类型已添加。"));
  };
  const commitWorkTypeRename=(from:string,requestedName:string)=>{
    const result=renameWorkType(colors,from,requestedName);
    setWorkTypeDrafts(current=>{const next={...current};delete next[from];return next;});
    if(result.error==="empty"){setNotice(t("工作类型名称不能为空。"));return;}
    if(result.error==="duplicate"){setNotice(t("这个工作类型已经存在。"));return;}
    if(!result.renamed)return;
    const name=result.name;
    changeSchedule(current=>({...current,tasks:replaceWorkType(current.tasks,from,name),tracks:replaceWorkType(current.tracks,from,name)}));
    setColors(result.colors);
    if(defaultTaskType===from)setDefaultTaskType(name);
    if(categoryFilter===from)setCategoryFilter(name);
    if(editing?.type===from)setEditing({...editing,type:name});
    if(editingTrack?.type===from)setEditingTrack({...editingTrack,type:name});
    setPersonalDefaults(current=>({
      ...current,
      tasks:current.tasks?{...current.tasks,defaultTaskType:current.tasks.defaultTaskType===from?name:current.tasks.defaultTaskType}:current.tasks,
      appearance:current.appearance?{...current.appearance,colors:renameWorkTypeColorMap(current.appearance.colors,from,name)}:current.appearance,
    }));
    setCustomColorPresets(current=>current.map(preset=>({...preset,categories:renameWorkTypeColorMap(preset.categories,from,name)})));
    setNotice(t("工作类型名称已更新。"));
  };
  const confirmWorkTypeDelete=()=>{
    const name=pendingWorkTypeDelete;if(!name)return;
    const result=deleteWorkType(colors,name),replacement=result.replacement;
    if(!replacement){setPendingWorkTypeDelete(null);return;}
    changeSchedule(current=>({...current,tasks:replaceWorkType(current.tasks,name,replacement),tracks:replaceWorkType(current.tracks,name,replacement)}));
    setColors(result.colors);
    if(defaultTaskType===name)setDefaultTaskType(replacement);
    if(categoryFilter===name)setCategoryFilter(null);
    if(editing?.type===name)setEditing({...editing,type:replacement});
    if(editingTrack?.type===name)setEditingTrack({...editingTrack,type:replacement});
    setPendingWorkTypeDelete(null);setNotice(t("工作类型已删除，相关事项已转入“{0}”。",t(replacement)));
  };
  const resetSettings=(category= settingsCategory)=>{
    if(category==="general"){const d=personalDefaults.general;setEditorMode(restoreEditorMode(d?.editorMode));setHoverSpeed(d?.hoverSpeed??"medium");setTaskHoverHints(d?.taskHoverHints??true);setInsertionDelay(nearestPreset(d?.insertionDelay??300,[150,300,600]));}
    if(category==="timeline"){const d=personalDefaults.timeline;setTodayMarkerStyle(restoreTodayMarkerStyle(d?.todayMarkerStyle));setPinTodayProjects(d?.pinTodayProjects??true);setWeekStart(d?.weekStart??1);setDayWidth(nearestPreset(d?.dayWidth??54,[36,54,68,80]));setTimelineRowHeight(nearestPreset(d?.timelineRowHeight??64,[48,64,76,88]));setAppearance(current=>({...current,weekends:d?.weekends??true,weekBoundaries:d?.weekBoundaries??true}));}
    if(category==="tasks"){const d=personalDefaults.tasks;setDefaultDays(d?.defaultDays??4);setDefaultTaskType(d?.defaultTaskType&&colors[d.defaultTaskType]?d.defaultTaskType:fallbackType);setAllowTaskOverlap(d?.allowTaskOverlap??false);setCompletedMode(d?.completedMode??"fade");setAppearance(current=>({...current,barHeight:snapAppearanceValue("barHeight",d?.barHeight??24),barRadius:snapAppearanceValue("barRadius",d?.barRadius??4),barFill:snapAppearanceValue("barFill",d?.barFill??16),completedOpacity:snapAppearanceValue("completedOpacity",d?.completedOpacity??55)}));}
    if(category==="links"){const d=personalDefaults.links;setHandleGap(nearestPreset(d?.handleGap??4,[2,4,8,12]));setHandleWidth(nearestPreset(d?.handleWidth??6,[4,6,8,10]));setAutoConnectionSides(d?.autoConnectionSides??true);setEdgeLevel(d?.edgeLevel??"regular");setArrowLevel(d?.arrowLevel??"regular");setArrowShape(restoreArrowShape(d?.arrowShape));setAppearance(current=>({...current,lineOpacity:snapAppearanceValue("lineOpacity",d?.lineOpacity??22)}));}
    if(category==="inbox"){const d=personalDefaults.inbox;setInboxKind(d?.inboxKind??"checklist");setInboxCompleted(d?.inboxCompleted??"show");}
    if(category==="appearance"){const d=personalDefaults.appearance;setTheme(d?.theme??"system");setInboxGlass(clampInboxGlass(d?.inboxGlass??personalDefaults.inbox?.inboxGlass,DEFAULT_INBOX_GLASS));setPrimaryColor(d?.primaryColor??"#4C7EF3");setCollapsedProjectColor(d?.collapsedProjectColor??categoryDefaults.整理);setAppearance(current=>({...current,collapsedOpacity:snapAppearanceValue("collapsedOpacity",d?.collapsedOpacity??60)}));setColors(current=>restoreWorkTypeColors(current,d?.colors?restoreCategories(d.colors):categoryDefaults));setTablePalettes(d?.tablePalettes?migrateTablePalettes(d.tablePalettes,2):defaultTablePalettes);}
  };
  const saveCategoryDefault=()=>{
    const value=settingsCategory==="general"?{editorMode,hoverSpeed,taskHoverHints,insertionDelay}:settingsCategory==="timeline"?{todayMarkerStyle,pinTodayProjects,weekStart,dayWidth,timelineRowHeight,weekends:appearance.weekends,weekBoundaries:appearance.weekBoundaries}:settingsCategory==="tasks"?{defaultDays,defaultTaskType,allowTaskOverlap,completedMode,barHeight:appearance.barHeight,barRadius:appearance.barRadius,barFill:appearance.barFill,completedOpacity:appearance.completedOpacity}:settingsCategory==="links"?{handleGap,handleWidth,autoConnectionSides,lineOpacity:appearance.lineOpacity,edgeLevel,arrowLevel,arrowShape}:settingsCategory==="inbox"?{inboxKind,inboxCompleted}:{theme,inboxGlass,primaryColor,collapsedProjectColor,collapsedOpacity:appearance.collapsedOpacity,colors:{...colors},tablePalettes:structuredClone(tablePalettes)};
    setPersonalDefaults(current=>({...current,[settingsCategory]:value} as PersonalDefaults));setNotice(t("当前选项已设为个人默认。"));
  };
  const applyColorPreset=(preset:ColorPreset)=>{setPrimaryColor(preset.primary);setColors(current=>{const palette=Object.values(preset.categories);return Object.fromEntries(Object.keys(current).map((name,index)=>[name,preset.categories[name]??palette[index%palette.length]??fallbackColor]));});setTablePalettes(current=>({...current,[preset.mode]:{...preset.table}}));if(theme!==preset.mode)setTheme(preset.mode);};
  const saveColorPreset=()=>{
    const requestedName=presetName.trim();
    setCustomColorPresets(current=>{const name=requestedName||nextCustomPresetName(current,language==="zh"?"自定义":"Custom");const existing=current.find(item=>item.mode===resolvedTheme&&item.name.toLocaleLowerCase()===name.toLocaleLowerCase());const saved:ColorPreset={id:existing?.id??createLocalId(),name,mode:resolvedTheme,primary:primaryColor,categories:{...colors},table:{...tablePalettes[resolvedTheme]}};return existing?current.map(item=>item.id===existing.id?saved:item):[...current,saved];});
    setPresetName("");setNotice(t("颜色预设已保存。"));
  };
  const exportJson=()=>{
    const contents=JSON.stringify(createBackup(persistedState),null,2);
    const blob=new Blob([contents],{type:"application/json"});
    const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=backupFilename();link.click();URL.revokeObjectURL(url);
    setNotice(t("JSON 备份已导出。"));
  };
  const chooseJsonImport=()=>importInputRef.current?.click();
  const readJsonImport=async(event:React.ChangeEvent<HTMLInputElement>)=>{
    const file=event.target.files?.[0];event.target.value="";if(!file)return;
    try{
      const text=await file.text();
      setPendingImport({name:file.name,state:parseBackup(text)});
    }
    catch(error){setNotice(t(error instanceof Error&&error.message==="future_backup"?"备份版本高于当前应用，请先更新应用。":"无法读取这个备份文件。"));}
  };
  const confirmJsonImport=()=>{
    if(!pendingImport)return;
    try{localStorage.setItem("research-gantt-before-import",JSON.stringify(createBackup(persistedState)));}catch{}
    applyPersistedState(pendingImport.state,"edit");setPendingImport(null);setSelectedTask(null);setSelectedEdge(null);setEditing(null);setNotice(t("数据已导入并迁移到最新版本。"));
  };
  const resetAllSettings=()=>{(["general","timeline","tasks","links","inbox","appearance"] as const).forEach(resetSettings);};
  const onInboxSizeChange=useCallback((size:{width:number;height:number})=>setInboxSize(size),[]);
  const effectiveSettingsWidth=clampSettingsPanelWidth(settingsWidth,windowWidth);
  const settingsPresentation=sidePresentation(wideScreen,effectiveSettingsWidth);
  const workspaceInset=wideScreen&&settingsOpen?`${effectiveSettingsWidth+16}px`:
    (taskPanelMode&&editing)||(panelMode&&newProjectOpen)?"376px":"0px";
  const syncSettingsPanel=<>
            <div className="setting-row"><div><strong>{t("同步方式")}</strong><p>{t("本地保存始终开启；启用云端后，修改会自动同步到自己的其他设备。")}</p></div><Tabs value={syncProvider} onValueChange={value=>value==="webdav"?selectWebDav():disableCloudSync()}><TabsList><TabsTrigger value="local">{t("仅本地")}</TabsTrigger><TabsTrigger value="webdav">{t("WebDAV / 坚果云")}</TabsTrigger></TabsList></Tabs></div>
            {syncProvider!=="local"&&<div className="setting-row"><div><strong>{t("默认数据源")}</strong><p>{t("首次连接时按此选项处理；两端同时修改时会保留双方版本并询问，避免覆盖新编辑。")}</p></div><Tabs value={syncDataPreference} onValueChange={rememberSyncDataPreference}><TabsList><TabsTrigger value="ask">{t("每次询问")}</TabsTrigger><TabsTrigger value="merge">{t("自动合并")}</TabsTrigger><TabsTrigger value="cloud">{t("优先云端")}</TabsTrigger><TabsTrigger value="device">{t("优先此设备")}</TabsTrigger></TabsList></Tabs></div>}
            {syncProvider==="webdav"&&<fieldset className="settings-section"><legend>{t("WebDAV 连接")}</legend>
              <div className="setting-row"><div><strong>{t("服务")}</strong></div><Tabs value={webDavService} onValueChange={value=>{const service=value as typeof webDavService;setWebDavService(service);if(service==="nutstore")setWebDavUrl(NUTSTORE_WEBDAV_URL);}}><TabsList><TabsTrigger value="nutstore">{t("坚果云")}</TabsTrigger><TabsTrigger value="custom">{t("其他 WebDAV")}</TabsTrigger></TabsList></Tabs></div>
              <div className="setting-row"><div><strong>{t("文件地址")}</strong><p>{t(webDavService==="nutstore"?"坚果云地址已自动设置，数据保存为根目录下的 squitle.json。":"请输入指向 JSON 文件的完整 HTTPS 地址。")}</p></div><Input data-enter-action="local" className="max-w-sm" value={webDavService==="nutstore"?NUTSTORE_WEBDAV_URL:webDavUrl} disabled={webDavService==="nutstore"} inputMode="url" autoCapitalize="none" spellCheck={false} onChange={event=>setWebDavUrl(event.target.value)} placeholder="https://example.com/dav/squitle.json"/></div>
              <div className="setting-row"><div><strong>{t("账号")}</strong><p>{t(webDavService==="nutstore"?"填写坚果云登录邮箱。":"填写 WebDAV 用户名。")}</p></div><Input data-enter-action="local" className="max-w-xs" value={webDavUsername} autoCapitalize="none" spellCheck={false} onChange={event=>setWebDavUsername(event.target.value)}/></div>
              <div className="setting-row"><div><strong>{t("应用密码")}</strong><p>{t(webDavService==="nutstore"?"请使用坚果云第三方应用密码，不要填写账户登录密码。":"请使用专门为 Squitle 创建的应用密码。")}</p></div><Input data-enter-action="local" className="max-w-xs" type="password" value={webDavPassword} autoComplete="off" onChange={event=>setWebDavPassword(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing){event.preventDefault();void connectWebDav();}}}/></div>
              <div className="setting-row"><p className="meta">{t("连接信息只保存在当前浏览器，不写入 Squitle 云数据库。同步请求由 Squitle 后端临时转发。")}</p><Button variant="outline" disabled={webDavTesting} onClick={()=>void connectWebDav()}>{webDavTesting?<RefreshCw className="size-4 animate-spin"/>:<Link2 className="size-4"/>}{t(webDavEnabled?"重新连接":"连接并启用")}</Button></div>
            </fieldset>}
            {syncProvider==="webdav"&&!webDavEnabled&&<p className="meta">{t("无需登录 Squitle 账号，填写连接信息后点击“连接并启用”即可同步；WebDAV 数据由你的 WebDAV 账号控制。")}</p>}
            {((syncProvider==="webdav"&&webDavEnabled)||(syncProvider==="sites"&&Boolean(syncAccount)))&&<div className="setting-row"><div><strong>{t("同步状态")}</strong><p>{lastSyncedAt?t("上次同步：{0}",new Date(lastSyncedAt).toLocaleString(language==="zh"?"zh-CN":"en-US")):t("尚未完成首次同步")}</p></div><Button variant="outline" disabled={syncStatus==="syncing"} onClick={()=>void performCloudSync()}><RefreshCw className={`size-4 ${syncStatus==="syncing"?"animate-spin":""}`}/>{t(syncStatus==="syncing"?"正在同步":"立即同步")}</Button></div>}
            <div className="setting-row"><div><strong>{t("数据存储")}</strong><p>{t("导出或导入当前排期的 JSON 备份文件。")}</p></div><div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={chooseJsonImport}><Upload className="size-4"/>{t("导入 JSON")}</Button><Button variant="outline" onClick={exportJson}><Download className="size-4"/>{t("导出当前")}</Button></div></div>
            <fieldset className="settings-section"><legend>{t("TimeLine 管理")}</legend><div className="timeline-manager-list">{timelines.map(entry=><div key={entry.documentId} className="timeline-manager-row" data-active={entry.documentId===activeTimelineId||undefined}><Button type="button" size="sm" variant={entry.documentId===activeTimelineId?"secondary":"outline"} onClick={()=>void switchTimeline(entry.documentId)} disabled={entry.documentId===activeTimelineId}>{t(entry.documentId===activeTimelineId?"当前":"打开")}</Button><Input data-enter-action="local" maxLength={80} value={timelineDrafts[entry.documentId]??entry.title} onChange={event=>setTimelineDrafts(current=>({...current,[entry.documentId]:event.target.value}))} onKeyDown={event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing){event.preventDefault();void commitTimelineRename(entry);}}} aria-label={t("TimeLine 名称")}/><Button type="button" size="icon" variant="ghost" aria-label={t("保存名称")} onClick={()=>void commitTimelineRename(entry)}><Check className="size-4"/></Button><Button type="button" size="icon" variant="ghost" className="text-[var(--destructive)]" aria-label={t("删除 TimeLine：{0}",entry.title)} disabled={timelines.length<=1} onClick={()=>setPendingTimelineDelete(entry)}><Trash2 className="size-4"/></Button></div>)}</div><p className="meta">{t("选择要编辑的 TimeLine；名称会随云同步保存。至少保留一个 TimeLine。")}</p></fieldset>
  </>;
  const settingsPages=([['general',t('交互')],['timeline',timelineTitle],['tasks',t('事项')],['links',t('连线')],['inbox',inboxTitle],['appearance',t('外观与颜色')],['sync',t('数据与同步')]] as const);
  const syncStatusLabel=syncProvider==="local"?t("数据保存在此浏览器"):t(syncStatus==="syncing"?"正在同步":syncStatus==="synced"?"云端已同步":syncStatus==="conflict"?"同步需要处理":"云同步未完成");
  const taskColumnDivider=(tabIndex=-1)=><button type="button" role="separator" aria-orientation="vertical" aria-label={t("拖动调整事项列宽度")} aria-valuemin={TASK_COLUMN_MIN} aria-valuemax={TASK_COLUMN_MAX} aria-valuenow={displayedTaskColumnWidth} tabIndex={tabIndex} className="timeline-column-divider" onPointerDown={startTaskColumnResize} onPointerMove={moveTaskColumnResize} onPointerUp={endTaskColumnResize} onPointerCancel={endTaskColumnResize} onLostPointerCapture={endTaskColumnResize} onKeyDown={keyTaskColumnResize}/>;
  const hoveredDependency=hoveredEdge?edges.find(edge=>edge.id===hoveredEdge.id):undefined;
  const hoveredSource=hoveredDependency?tasks.find(task=>task.id===hoveredDependency.source.taskId):undefined;
  const hoveredTarget=hoveredDependency?tasks.find(task=>task.id===hoveredDependency.target.taskId):undefined;
  const hoveredOutputs=hoveredDependency&&hoveredSource?dependencyOutputs(hoveredDependency,hoveredSource):[];
  return <main onClick={event => { if (!(event.target as Element).closest("button,input,select,textarea,[role]")) {setSelectedTask(null);setSelectedEdge(null);if(!(event.target as Element).closest("[data-timeline-canvas]"))setPasteAnchor(null);} }} className="min-h-screen bg-[var(--background)] text-[var(--foreground)]" data-layout={layoutMode}>
    <input ref={importInputRef} className="sr-only" type="file" accept="application/json,.json" onChange={readJsonImport}/>
    {archiveUndo?.timelineId===activeTimelineId && (archiveUndo.kind==="project"?archivedProjects:archivedTracks).some(item=>item.id===archiveUndo.id) &&
      <div role="status" className="app-toast fixed bottom-4 left-1/2 z-[150] flex -translate-x-1/2 items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg">
        {t("已归档「{0}」", t(archiveUndo.name))}
        <button className="toast-undo" onClick={()=>restoreArchivedItem(archiveUndo.kind,archiveUndo.id)}>{t("撤回")}</button>
      </div>}
    {notice&&mobile&&<div role="status" className="m-toast"><span>{t(notice)}</span>{notice===undoableNotice&&<button type="button" onClick={()=>stepHistory("undo")}>{t("撤回")}</button>}{projectUndoSeconds>0&&<button type="button" onClick={undoProjectDelete}>{t("撤回")} {projectUndoSeconds}s</button>}</div>}
    {notice&&!mobile&&<div role="status" style={{top:panelTop}} className="app-toast fixed left-1/2 z-[150] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg" onMouseEnter={()=>setNoticeHovered(true)} onMouseLeave={()=>setNoticeHovered(false)} onFocusCapture={()=>setNoticeHovered(true)} onBlurCapture={()=>setNoticeHovered(false)}><span>{t(notice)}{notice===undoableNotice&&" "+t("Ctrl+Z 可撤销。")}</span>{notice===undoableNotice&&<button className="toast-undo" onClick={()=>stepHistory("undo")}>{t("撤回")}</button>}{projectUndoSeconds>0&&<button className="toast-undo" onClick={undoProjectDelete}>{t("撤回")} <span>{projectUndoSeconds}s</span></button>}<button aria-label={t("关闭提示")} onClick={()=>{setNotice("");setNoticeHovered(false);projectDeleteBackup.current=null;setProjectUndoSeconds(0);}}><X size={15}/></button></div>}
    {!mobile&&<header ref={headerRef} className="toolbar border-b border-[var(--border)] bg-[var(--card)]">
      <div className="toolbar-brand">
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="squitle-menu" aria-label={t("展开菜单")} title="Squitle"><img src="/brand/squitle-pixel.png" alt="" /></Button></DropdownMenuTrigger><DropdownMenuContent align="start" onCloseAutoFocus={event=>finishMenuClose(event,"main-settings")}>
          <DropdownMenuItem onSelect={()=>{pendingMenuEditor.current={key:"main-settings",open:openSyncSettings};}}>{syncProvider==="sites"?<Cloud/>:<HardDrive/>}{syncStatusLabel}</DropdownMenuItem>
          <DropdownMenuItem onSelect={()=>openSettingsAfterMenu("main-settings")}><Settings/>{t("设置")}</DropdownMenuItem>
          <DropdownMenuSeparator/>
          <DropdownMenuItem onSelect={()=>setArchiveOpen("project")}><Archive/>{t("已归档项目")}</DropdownMenuItem>
          <DropdownMenuItem onSelect={()=>setArchiveOpen("track")}><Archive/>{t("已归档任务轨")}</DropdownMenuItem>
          {archivedTasks.length>0 && <DropdownMenuItem onSelect={()=>setArchiveOpen("task")}><Archive/>{t("已归档事项")}</DropdownMenuItem>}
          <DropdownMenuSeparator/>
          <DropdownMenuItem onSelect={chooseJsonImport}><Upload/>{t("导入 JSON")}</DropdownMenuItem>
          <DropdownMenuItem onSelect={exportJson}><Download/>{t("导出 JSON")}</DropdownMenuItem>
          <DropdownMenuItem onSelect={()=>void openExample()}><BookOpen/>{t("打开示例")}</DropdownMenuItem>
          <DropdownMenuSeparator/>
          <DropdownMenuItem onSelect={()=>{pendingMenuEditor.current={key:"main-settings",open:()=>setFeedbackOpen(true)};}}><Mail/>{t("意见反馈")}</DropdownMenuItem>
        </DropdownMenuContent></DropdownMenu>
        <span className="toolbar-wordmark" aria-label="SquiTLe">SquiTLe</span>
        <Tabs className="zoom-control" value={theme} onValueChange={value=>setTheme(value as "light"|"dark"|"system")} aria-label={t("主题切换")}><TabsList>{([["light","白天",Sun],["dark","晚上",Moon],["system","跟随系统",Monitor]] as const).map(([value,label,Icon])=><TabsTrigger key={value} value={value} aria-label={t(label)} title={t(label)}><Icon className="size-4"/></TabsTrigger>)}</TabsList></Tabs>
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={t("切换语言")} title={t("切换语言")}><Globe className="size-4"/></Button></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuItem onSelect={()=>setLanguage("zh")}>中文<span className="ml-auto">{language==="zh"?"✓":""}</span></DropdownMenuItem><DropdownMenuItem onSelect={()=>setLanguage("en")}>English<span className="ml-auto">{language==="en"?"✓":""}</span></DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        <span className="toolbar-divider hidden sm:block" aria-hidden="true"/>
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" className="max-w-52 gap-1 px-2 font-semibold"><span className="truncate">{currentTimeline?.title||"TimeLine"}</span><ChevronDown className="size-4 shrink-0"/></Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="min-w-56">{timelines.map(item=><DropdownMenuItem key={item.documentId} disabled={item.documentId===activeTimelineId} onSelect={()=>void switchTimeline(item.documentId)}><span className="min-w-0 flex-1 truncate">{item.title}</span>{item.temporary?<span className="meta">{t("临时")}</span>:item.cloudOnly?<Cloud className="size-3.5"/>:item.documentId===activeTimelineId?<Check className="size-3.5"/>:null}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
        <button type="button" className="toolbar-sync-status hidden xl:inline-flex" data-state={syncStatus==="conflict"||syncStatus==="error"?"warning":undefined} data-sync={syncProvider==="local"?"local":syncStatus} aria-label={syncStatusLabel} title={syncProvider==="local"?t("项目、事项和设置保存在当前浏览器；更换设备不会自动同步。"):syncProvider==="webdav"?(webDavUsername||"WebDAV"):syncAccount?.email} onClick={openSyncSettings}>{syncProvider==="sites"?<Cloud className="size-3.5"/>:<HardDrive className="size-3.5"/>}<span>{syncStatusLabel}</span></button>
      </div>
      <div className="toolbar-actions flex-wrap">
        {selectedEntry && taskInProjectView(selectedEntry.task,visibleProjects) && !editing &&
          <TaskActions key={selectedEntry.key} entry={selectedEntry} today={todayKey} anchor={barMenu} onCloseContext={()=>setBarMenu(null)}
            onDone={setAgendaEntryDone} onMove={moveAgendaEntry} onEdit={(entry,element)=>openAgendaEntry(entry,element.matches(".task-body") ? element :
              viewport.current?.querySelector<HTMLElement>(`button[data-task-motion="${CSS.escape(entry.key)}"]`)??element)} onDelete={deleteAgendaEntry}/>}
        <Button variant="outline" size="sm" className="pin-today-toggle" aria-pressed={pinTodayProjects} title={t("将当日有未完成事项的项目置顶，其次为含逾期未完成事项的项目")} onClick={()=>setPinTodayProjects(value=>!value)}>
          <Pin className="size-3.5" aria-hidden="true"/>{t("今日置顶")}{pinTodayProjects && visiblePinnedCount > 0 && <span className="rounded-full bg-accent px-1.5">{visiblePinnedCount}</span>}
        </Button>
        <ProjectFilterMenu projects={activeProjects} filter={projectFilter} onToggle={id=>{
          projectFilter.toggle(id);setSelectedTask(null);setSelectedEdge(null);setPasteAnchor(null);
        }} onToggleAll={()=>{projectFilter.toggleAll();setSelectedTask(null);setSelectedEdge(null);setPasteAnchor(null);}}/>
        {currentTimeline?.temporary&&<Button size="sm" variant="outline" onClick={()=>void keepCurrentTimeline()}>{t("保留此 TimeLine")}</Button>}
        <div className="date-navigation" role="group" aria-label={t("日期导航")}>
          <Button variant="ghost" size="icon" onClick={()=>setAnchor(addDays(anchor,zoom==="day"?-7:-28))} aria-label={t("上一段")}><ChevronLeft/></Button>
          <Button variant="ghost" onClick={()=>focusDate(new Date(),7)}>{t("今天")}</Button>
          <label className="desktop-date-picker" title={t("跳到日期")}><CalendarDays size={16}/><input type="date" aria-label={t("跳到日期")} min="1000-01-01" max="9999-12-31" value={iso(anchor)} onChange={event=>{if(event.target.value && event.target.validity.valid)focusDate(new Date(event.target.value+"T00:00:00"));}}/></label>
          <Button variant="ghost" size="icon" onClick={()=>setAnchor(addDays(anchor,zoom==="day"?7:28))} aria-label={t("下一段")}><ChevronRight/></Button>
        </div>
        <Tabs className="zoom-control" value={zoom} onValueChange={v=>{const visibleDate=addDays(anchor,Math.floor(scrollOffset/cellWidth*stepDays));setAnchor(v==="month"?startOfMonth(visibleDate):visibleDate);setZoom(v as "day"|"week"|"month");setScrollOffset(0);lastScroll.current=0;if(viewport.current)viewport.current.scrollLeft=0;}}><TabsList><TabsTrigger value="day">{t("日")}</TabsTrigger><TabsTrigger value="week">{t("周")}</TabsTrigger><TabsTrigger value="month">{t("月")}</TabsTrigger></TabsList></Tabs>
        <span className="toolbar-divider hidden sm:block" aria-hidden="true"/>
        <div className="toolbar-utilities">
          <AnnouncementsPopover/>
          <Popover><PopoverTrigger asChild><Button variant="ghost" size="icon" aria-label={t("操作帮助")} title={t("操作帮助")}><CircleHelp/></Button></PopoverTrigger><PopoverContent align="end"><div className="help-list"><strong>{t("操作帮助")}</strong>{["拖动事项边缘：调整日期或拉出连线","拖动空白处：平移时间","单击事项或连线：选中","双击事项：编辑；双击空白：新建","Ctrl / ⌘ + C：复制选中事项","Ctrl / ⌘ + X：剪切选中事项","单击空白日期后 Ctrl / ⌘ + V：从该处粘贴","Delete / Backspace：删除选中项","Ctrl / ⌘ + Z：撤销","编辑和设置中 Enter：保存"].map(item=><p key={item}>{t(item)}</p>)}</div></PopoverContent></Popover>
        </div>
      </div>
    </header>}
    {mobile&&ready&&<MobileShell key={activeTimelineId} filter={projectFilter} tasks={activeTasks} projects={activeProjects} fallbackColor={fallbackColor} typeColors={colors} today={todayKey} weekStart={weekStart} hideDone={mobileHideDone??completedMode==="hide"}
      selected={mobileDate} onSelect={setMobileDate} onToggleDone={setAgendaEntryDone} onMove={moveAgendaEntry} onEdit={openAgendaEntry} onDelete={deleteAgendaEntry}
      onCreateTask={(projectId,origin,date)=>addTaskToProject(projectId,origin,date,undefined,true)} onCreateProject={openNewProject} onEditProject={openRenameProject}
      timelines={timelines} activeTimelineId={activeTimelineId} onSwitchTimeline={documentId=>void switchTimeline(documentId)}
      keepTimeline={currentTimeline?.temporary?{label:t("保留此 TimeLine"),onKeep:()=>void keepCurrentTimeline()}:undefined}
      sync={{label:syncStatusLabel,state:syncProvider==="local"?"local":syncStatus,cloud:syncProvider==="sites",onOpen:openSyncSettings}}
      todoTitle={inboxTitle} todoCount={todoItems.filter(item=>!item.done).length}
      todo={<InboxPanel key={activeTimelineId} today={todayKey} embedded onSchedule={setScheduleTodo} items={todoItems} defaultKind={inboxKind} sort={inboxSort} collapsed={false} title={inboxTitle} size={inboxSize} glass={inboxGlass} completedVisibility={inboxCompleted} onSortChange={setInboxSort} onCollapse={setInboxCollapsed} onSizeChange={onInboxSizeChange} onChange={updateTodoItems} onDelete={deleteTodoItem} onRequestOccurrenceDelete={requestOccurrenceDelete} onUndoDelete={undoTodoDelete} onDrag={()=>undefined}/>}
      menu={later=><>
        <DropdownMenuItem onSelect={()=>later(()=>{setEditing(null);setNewProjectOpen(false);setMobileSettingsPage("root");setSettingsOpen(true);})}><Settings/>{t("设置")}{syncProvider!=="local"&&(syncStatus==="conflict"||syncStatus==="error")&&<b className="m-menu-alert" aria-label={syncStatusLabel}/>}</DropdownMenuItem>
        <DropdownMenuItem onSelect={()=>void openExample()}><BookOpen/>{t("打开示例")}</DropdownMenuItem>
        <DropdownMenuItem onSelect={()=>later(()=>setFeedbackOpen(true))}><Mail/>{t("意见反馈")}</DropdownMenuItem>
      </>}/>}
    {scheduleTodo&&<ScheduleTodoDialog item={scheduleTodo} projects={activeProjects} today={todayKey} defaultDate={scheduleTodo.date??(mobile&&mobileDate>todayKey?mobileDate:todayKey)} onConfirm={confirmScheduleTodo} onClose={()=>setScheduleTodo(null)}/>}
    {!mobile&&<section className={`workspace-shell px-4 py-4 duration-200 motion-reduce:transition-none lg:px-6 ${settingsResizing?"transition-none":"transition-[margin,width]"}`} style={{"--workspace-inset":workspaceInset} as React.CSSProperties}>

      <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--card)]"><div ref={viewport} onDragOver={event=>{const target=inboxTarget(event);if(target){event.preventDefault();event.dataTransfer.dropEffect="link";trackInsertion(event.clientY);setInboxDrop({left:target.left,top:target.top,height:target.height});}else{setInboxDrop(null);clearInsertion();}}} onDragLeave={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node)){setInboxDrop(null);clearInsertion();}}} onDrop={dropInbox} onScroll={scrollViewport} className="overflow-auto timeline-viewport" style={{overflowAnchor:"none",overscrollBehaviorX:"contain"}}><div className="grid min-w-max" style={{ gridTemplateColumns: `${PROJECT_COLUMN_WIDTH}px ${displayedTaskColumnWidth}px ${totalWidth}px` }}>
        <div className="sticky top-0 left-0 z-[95] flex h-[88px] items-end border-b border-r border-[var(--border)] table-project bg-[var(--table-project)] px-4 pb-2 text-sm font-semibold">{t("项目")}</div>
        <div className="sticky top-0 z-[95] flex h-[88px] items-end border-b border-r border-[var(--border)] table-task bg-[var(--table-task)] px-4 pb-2 text-sm font-semibold" style={{left:PROJECT_COLUMN_WIDTH}}>{t("任务轨")}{taskColumnDivider(0)}</div>
        <div className="sticky top-0 z-[70] h-[88px] overflow-clip border-b border-[var(--border)] table-date bg-[var(--table-date)] date-header">
          <div className="flex h-8 border-b border-[var(--border)] table-month bg-[var(--table-month)]">
            {monthGroups.map((group,index)=>{const width=group.count*cellWidth/stepDays;const start=monthGroups.slice(0,index).reduce((sum,item)=>sum+item.count*cellWidth/stepDays,0);const segment=visibleMonthSegment(start,width,scrollOffset,viewportWidth-frozenWidth);return <div key={group.key} className="relative shrink-0 border-r border-[var(--border)]" style={{width}}><span className="month-label" style={segment}>{format(group.date,language==="zh"?"yyyy年M月":"MMMM yyyy",{locale:language==="zh"?zhCN:enUS})}</span></div>;})}
          </div>
          <div className="flex h-14">{dates.map(date=><div key={date.toISOString()} className="relative shrink-0 px-2 py-1.5" style={{width:cellWidth}}>
            <div className="weekday-label">{zoom==="month" ? "" : zoom==="day" ? format(date,"EEE",{locale:language==="zh"?zhCN:enUS}) : t("周")}</div>
            {zoom!=="month" ? <span className="date-number" data-today={iso(date)===iso(new Date())}>{zoom==="day"?format(date,"d"):format(date,"M/d")}</span> : (date.getDate()===1||date.getDate()===16)&&<span className="date-number absolute left-0">{date.getDate()}</span>}
          </div>)}</div>
        </div>
        <button className="daily-label new-project-cell sticky left-0" style={{gridColumn:1,gridRow:2}} onClick={openNewProject}><Plus size={14}/><span>{t("新建项目")}</span></button>
        <div data-timeline-corner className="daily-label sticky" style={{gridColumn:2,gridRow:2,left:PROJECT_COLUMN_WIDTH}}>{t("当日待办")}{taskColumnDivider()}</div>
        <div className="daily-header" style={{gridColumn:3,gridRow:2}}><DailyAgenda today={todayKey} dates={agendaDates} width={cellWidth/stepDays} entries={agendaEntries} inbox={inbox} hideDone={completedMode==="hide"} colorOf={task=>firstVisibleProject(task,visibleProjects)?.color||colors[task.type]||fallbackColor} onLocate={locateTaskFromAgenda} onComplete={(id,done)=>changeSchedule(current=>({...current,inbox:current.inbox.map(item=>item.id===id?{...item,done}:item)}))} onReturn={id=>changeSchedule(current=>({...current,inbox:current.inbox.map(item=>item.id===id?{...item,date:undefined}:item)}))} dragging={!!inboxDragging} onDrop={scheduleInbox}/></div>
        <div className="sticky left-0 z-[90] relative timeline-height-track table-project bg-[var(--table-project)]" style={{gridColumn:1,gridRow:3,height:rowsHeight}}>{projectGroups.map(group=>{
          const bounds=projectBounds.get(group.project.id)??{top:0,height:COLLAPSED_PROJECT_HEIGHT};
          const pinTier=pinTodayProjects?projectPinTier(group.project.id,todayProjectIds,overdueProjectIds):"other";
          const isCollapsed=collapsedProjects.has(group.project.id);
          return <div key={group.project.id} data-row-key={`project-${group.project.id}`} data-project-card={group.project.id} data-project-height={bounds.height} data-pin-tier={pinTier!=="other"?pinTier:undefined} data-dragging={projectDrag===group.project.id||undefined} data-empty={group.tasks.length===0||undefined} data-collapsed={isCollapsed||undefined} className="project-card absolute left-0 w-full border-b border-r border-[var(--border)] table-project bg-[var(--table-project)] px-2 py-3" style={{top:bounds.top,height:bounds.height,borderBottomColor:"var(--table-projectLine)"}}>
            <div className="flex min-w-0 items-start gap-1 pr-7">
              <button aria-label={t("拖动整行：{0}",t(group.project.name))} onPointerDown={event=>startProjectDrag(event,group.project.id)} onClick={event=>event.stopPropagation()} className="project-handle grid h-8 w-4 shrink-0 cursor-grab touch-none place-items-center text-slate-400"><GripVertical size={15}/></button>
              <button onClick={()=>toggleProject(group.project.id)} className="flex min-w-0 flex-1 items-start gap-1.5 text-left"><ChevronDown size={15} className={`project-chevron shrink-0 ${isCollapsed ? "rotate-[-90deg]" : ""}`}/><span className="min-w-0"><span className="project-name block">{t(group.project.name)}</span><span className="project-meta meta mt-1 flex flex-wrap items-center gap-1.5" aria-hidden={isCollapsed||undefined}><span>{group.tasks.length} {t("项")}</span>{pinTier==="today"&&<span className="project-today-badge"><Pin size={10} aria-hidden="true"/>{t("今日")}</span>}{pinTier==="overdue"&&<span className="project-overdue-badge"><Pin size={10} aria-hidden="true"/>{t("逾期")}</span>}</span></span></button>
            </div>
            <DropdownMenu><DropdownMenuTrigger asChild><button className="project-actions absolute right-1 top-3 grid size-8 place-items-center rounded-lg" aria-label={t("{0}项目操作",t(group.project.name))}><Ellipsis size={17}/></button></DropdownMenuTrigger><DropdownMenuContent align="start" onCloseAutoFocus={event=>finishMenuClose(event,"project-"+group.project.id)}><DropdownMenuItem onSelect={()=>{pendingMenuEditor.current={key:"project-"+group.project.id,open:()=>openRenameProject(group.project)};}}><Pencil/>{t("编辑项目")}</DropdownMenuItem><DropdownMenuItem onSelect={()=>setProjectArchived(group.project,true)}><Archive/>{t("归档")}</DropdownMenuItem><DropdownMenuItem className="border-t text-[var(--destructive)]" onSelect={()=>requestProjectDelete(group.project)}><Trash2/>{t("删除项目")}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          </div>;
        })}</div>
        <div className="sticky z-[80] timeline-height-track table-task bg-[var(--table-task)]" style={{gridColumn:2,gridRow:3,height:rowsHeight,left:PROJECT_COLUMN_WIDTH}}>
          {visibleRows.map((row,index)=>{
            const trackTask=trackTaskForRow(row);
            const key=trackTask?rowId(trackTask):row.kind+row.project.id;
            const projectEnd=visibleRows[index+1]?.project.id!==row.project.id;
            const height=rowHeight(row);
            const relTop=rowTops[index]-(projectBounds.get(row.project.id)?.top??0);
            return <div key={row.project.id+key} data-row-key={"label-"+key} data-row-project={row.project.id} data-row-rel-top={relTop} data-row-height={height} data-row-kind={row.kind} data-track-collapsed={row.kind==="summary"&&!!trackTask||undefined} className="schedule-row absolute left-0 w-full border-b border-r border-[var(--border)] table-task bg-[var(--table-task)]" style={{opacity:row.kind==="task"&&row.tasks.every(task=>task.done)&&completedMode==="fade"?appearance.completedOpacity/100:1,top:rowTops[index],height,transition:`height ${ROW_MOTION_MS}ms ${ROW_MOTION_EASING}`,backgroundColor:row.kind==="add"?"var(--table-add)":row.kind==="task"&&rowDrag&&rowId(row.task)===rowId(tasks.find(task=>task.id===rowDrag.taskId)??row.task)?"var(--accent)":undefined,color:row.kind==="add"?"var(--table-add-text)":undefined,borderBottomColor:projectEnd?"var(--table-projectLine)":undefined}}>
              {row.kind==="insert" ? <div className="insertion-slot flex h-full items-center overflow-hidden px-4 text-xs text-blue-700">{row.phase==="ready" ? t("松开放入新行") : ""}</div> : trackTask && (row.kind==="task"||row.kind==="summary") ? (()=>{const track=trackFor(trackTask);return <div className="flex h-full items-center gap-1 pl-1.5 pr-2.5">
                <button aria-label={t("拖动整行：{0}", t(track.title))} onPointerDown={event=>startRowDrag(event,trackTask,row.project.id)} onClick={event=>event.stopPropagation()} className="row-handle grid h-10 w-4 shrink-0 cursor-grab touch-none place-items-center text-slate-400"><GripVertical size={15}/></button>
                <button type="button" className="track-collapse grid size-4 shrink-0 place-items-center" aria-expanded={row.kind==="task"} aria-label={t(row.kind==="task"?"折叠任务轨：{0}":"展开任务轨：{0}",t(track.title))} onClick={()=>toggleTrack(track.id)}><ChevronDown size={14}/></button>
                <button onDoubleClick={()=>openTrackEditor(track)} className="min-w-0 flex-1 text-left" title={t("双击编辑任务轨")}><span className="task-row-name block truncate">{t(track.title)}</span><span className="row-details"><span className="category-dot" title={t(track.type)} style={{"--task-color":colors[track.type]??fallbackColor} as React.CSSProperties}/><span className="meta track-type">{t(track.type)}</span></span></button>
                <span className="track-row-side">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className="track-actions grid size-5 place-items-center" aria-label={t("任务轨操作：{0}",t(track.title))}><Ellipsis size={17}/></button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" onCloseAutoFocus={event=>finishMenuClose(event,"track-"+track.id)}>
                      <DropdownMenuItem onSelect={()=>{pendingMenuEditor.current={key:"track-"+track.id,open:()=>openTrackEditor(track)};}}><Pencil/>{t("重命名")}</DropdownMenuItem>
                      <DropdownMenuItem onSelect={()=>commitTrack(track,true)}><Archive/>{t("归档")}</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <span className="meta track-count">{row.tasks.length} {" "}{t("项")}</span>
                </span>
              </div>;})() : row.kind==="summary" ? <button className="h-full w-full px-4 text-left text-sm" onClick={()=>toggleProject(row.project.id)}>{t("项目摘要 ·")}{" "}{row.tasks.length} {" "}{t("项")}</button> : row.kind==="empty"&&collapsedProjects.has(row.project.id)?null:<button className="add-task-link flex h-full w-full items-center gap-2 px-4 text-left text-xs" onClick={event=>addTaskToProject(row.project.id,event.currentTarget)}><Plus size={14}/>{row.kind==="add" ? t("新事项") : t("添加第一个事项")}</button>}
            </div>;
          })}
          {[...projectTransitions.entries()].map(([projectId,transition])=>{
            const bounds=projectBounds.get(projectId);
            if(!bounds)return null;
            return <div key={`exiting-label-${projectId}-${transition.token}`} data-project-transition={projectId} aria-hidden="true" className="pointer-events-none absolute left-0 z-[5] w-full overflow-hidden" style={{top:bounds.top,height:transition.mode==="collapsing"?transition.fromHeight:transition.fromHeight}}>
              <div data-project-transition-inner className="relative w-full" style={{height:transition.fromHeight}}>
                {transition.exitingRows.map((item,idx)=>{
                  const row=item.row;
                  const trackTask=trackTaskForRow(row);
                  const last=idx===transition.exitingRows.length-1;
                  return <div key={`exiting-l-${idx}`} className="schedule-row absolute left-0 w-full border-b border-r border-[var(--border)] table-task bg-[var(--table-task)]" style={{top:item.relTop,height:item.height,opacity:row.kind==="task"&&row.tasks.every(task=>task.done)&&completedMode==="fade"?appearance.completedOpacity/100:1,backgroundColor:row.kind==="add"?"var(--table-add)":undefined,color:row.kind==="add"?"var(--table-add-text)":undefined,borderBottomColor:last?"var(--table-projectLine)":undefined}}>
                    {trackTask&&(row.kind==="task"||row.kind==="summary")?(()=>{const track=trackFor(trackTask);return <div className="flex h-full items-center gap-1 pl-1.5 pr-2.5">
                      <span className="row-handle grid h-10 w-4 shrink-0 place-items-center text-slate-400"><GripVertical size={15}/></span>
                      <span className="track-collapse grid size-4 shrink-0 place-items-center"><ChevronDown size={14} className={row.kind==="summary"?"rotate-[-90deg]":undefined}/></span>
                      <span className="min-w-0 flex-1 text-left"><span className="task-row-name block truncate">{t(track.title)}</span>{row.kind==="task"&&<span className="row-details"><span className="category-dot" style={{"--task-color":colors[track.type]??fallbackColor} as React.CSSProperties}/><span className="meta track-type">{t(track.type)}</span></span>}</span>
                      {row.kind==="task"&&<span className="track-row-side"><span className="meta track-count">{row.tasks.length} {" "}{t("项")}</span></span>}
                    </div>;})():row.kind==="summary"?<div className="flex h-full w-full items-center px-4 text-left text-sm">{t("项目摘要 ·")}{" "}{row.tasks.length} {" "}{t("项")}</div>:row.kind==="add"||row.kind==="empty"?<div className="add-task-link flex h-full w-full items-center gap-2 px-4 text-left text-xs"><Plus size={14}/>{row.kind==="add"?t("新事项"):t("添加第一个事项")}</div>:null}
                  </div>;
                })}
              </div>
            </div>;
          })}
          {taskColumnDivider()}
        </div>
<div ref={timeline} data-timeline-canvas onDoubleClick={createAtPoint} onClick={choosePasteAnchor} className={`relative timeline-height-track select-none ${panning ? "cursor-grabbing" : "cursor-grab"}`} style={{ gridColumn:3,gridRow:3,backgroundColor:"var(--table-canvas)",width: totalWidth, height:rowsHeight, touchAction:"pan-y",isolation:"isolate",overflow:"clip",zIndex:0,clipPath:`inset(0 0 0 ${scrollOffset}px)` }} onPointerDown={startPan} onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan} onLostPointerCapture={endPan} onClickCapture={event=>{if(suppressPanClick.current){event.preventDefault();event.stopPropagation();suppressPanClick.current=false;}}}>
          <div className="calendar-grid" aria-hidden="true">{calendarDays.map(date=><div key={date.toISOString()} className="calendar-column" style={{width:cellWidth/stepDays}} data-week={appearance.weekBoundaries&&date.getDay()===weekStart} data-month={date.getDate()===1} data-weekend={appearance.weekends&&(date.getDay()===0||date.getDay()===6)}/>)}</div>
          {todayOffset+TODAY_BAND_DAYS/stepDays>0&&todayOffset<cellCount&&<div aria-hidden="true" className={todayMarkerStyle==="band"?"today-band":"today-line"} style={{left:todayOffset*cellWidth,...(todayMarkerStyle==="band"?{width:TODAY_BAND_DAYS*cellWidth/stepDays}:{})}}/>}
          {pasteAnchor?.documentId===activeTimelineId&&(()=>{const day=differenceInCalendarDays(new Date(pasteAnchor.date+"T00:00:00"),anchor),index=visibleRows.findIndex(row=>row.project.id===pasteAnchor.projectId&&(pasteAnchor.rowKind==="task"?row.kind==="task"&&rowId(row.task)===pasteAnchor.rowId:row.kind===pasteAnchor.rowKind));if(index<0||day<0||day>=cellCount*stepDays)return null;return <div aria-hidden="true" className="pointer-events-none absolute z-[18] rounded-sm border border-dashed border-[var(--primary)]" style={{left:day*cellWidth/stepDays,top:rowTops[index],width:cellWidth/stepDays,height:rowHeight(visibleRows[index]),backgroundColor:"color-mix(in srgb, var(--primary) 12%, transparent)"}}/>;})()}
          {linkPreview&&<svg className="pointer-events-none absolute inset-0 z-50 h-full w-full overflow-visible" aria-hidden="true">
            <path d={previewPath} fill="none" stroke="var(--primary)" strokeWidth={edgeStroke} strokeLinecap="round"/>
            <circle cx={linkPreview.from.x} cy={linkPreview.from.y} r="4" fill="var(--card)" stroke="var(--primary)" strokeWidth="2"/>
            <circle cx={linkPreview.to.x} cy={linkPreview.to.y} r={linkPreview.target ? 7 : 4} fill={linkPreview.target ? "var(--accent)" : "var(--card)"} stroke="var(--primary)" strokeWidth="2"/>
            {linkPreview.target&&<text x={linkPreview.to.x+12} y={linkPreview.to.y-12} fill="var(--muted-foreground)" fontSize="12">{t("松开建立链接")}</text>}
          </svg>}
          {selectedEdge&&<svg className="dependency-layer pointer-events-none absolute inset-0 z-[60] h-full w-full overflow-visible" data-transitioning={projectTransitions.size>0||undefined} aria-label={t("调整连线端点")}>
            {connections.filter(connection=>connection.edge.id===selectedEdge).map(connection=><g key={connection.key}>
              {(["source","target"] as const).map(end=>{const point=end==="source"?connection.from:connection.to;return <g key={end}>
                <circle cx={point.x} cy={point.y} r="5" opacity={linkPreview ? 0 : 1} fill="var(--card)" stroke="var(--muted-foreground)" strokeWidth="1.8"/>
                <circle cx={point.x} cy={point.y} r="11" fill="transparent" pointerEvents={linkPreview ? "none" : "all"} role="button" aria-label={end==="source" ? t("拖动修改连线起点") : t("拖动修改连线终点")} className="cursor-grab touch-none"
                  onPointerDown={event=>startEndpoint(event,connection,end)} onClick={event=>{event.preventDefault();event.stopPropagation();}}/>
              </g>;})}
            </g>)}
          </svg>}
          {inboxDrop&&<div className="inbox-drop" style={{left:inboxDrop.left,top:inboxDrop.top,width:cellWidth/stepDays,height:inboxDrop.height}}/>}
          <svg className="dependency-layer pointer-events-none absolute inset-0 z-[25] h-full w-full overflow-visible" data-transitioning={projectTransitions.size>0||undefined} aria-label={t("事项依赖关系")}>
            {[...connections].sort((a,b)=>Number(a.edge.id===selectedEdge)-Number(b.edge.id===selectedEdge)).map(connection=>{
              const related=!!focusTask&&depths.has(connection.edge.source.taskId)&&depths.has(connection.edge.target.taskId);
              const isSelected=selectedEdge===connection.edge.id;
              const isHovered=hoveredEdge?.id===connection.edge.id;
              const focused=tasks.find(task=>task.id===(focusTask??connection.edge.source.taskId));
              const stroke=related||isSelected||isHovered?(colors[focused?.type??fallbackType]??fallbackColor):"var(--dependency-color)";
              const direction=connection.edge.target.side==="top"?-1:1;
              const filtered=categoryFilter&&!([connection.edge.source.taskId,connection.edge.target.taskId].some(id=>tasks.find(task=>task.id===id)?.type===categoryFilter));
              const completed=dependencyIsCompleted(connection.edge,tasks);
              return <g key={connection.key} style={{visibility:linkPreview?.edgeId===connection.edge.id?"hidden":undefined}} opacity={filtered?.2:completed&&!isSelected&&!isHovered?appearance.completedOpacity/100:1}>
                <path d={connection.path} fill="none" stroke="var(--table-canvas)" strokeWidth={edgeStroke+2} strokeLinecap="round" strokeLinejoin="round"/>
                <path className="dependency-stroke" d={connection.path} fill="none" stroke={stroke} strokeWidth={edgeStroke} strokeLinecap="round" strokeLinejoin="round"/>
                <path d={arrowPath(connection.to.x,connection.to.y,direction,arrowWidth,arrowHeight,arrowShape)} fill={arrowShape==="wide-chevron"?"none":stroke} stroke={arrowShape==="wide-chevron"?stroke:undefined} strokeWidth={Math.max(edgeStroke,arrowSize*.18)} strokeLinecap="round" strokeLinejoin="round"/>
                <path d={connection.path} fill="none" stroke="transparent" strokeWidth={layoutTokens.edgeHit} pointerEvents="stroke" className="cursor-pointer" role="button" tabIndex={0} aria-label={t("双击编辑连接线")} aria-pressed={isSelected}
                  onPointerEnter={event=>setHoveredEdge({id:connection.edge.id,x:event.clientX,y:event.clientY,above:event.clientY>window.innerHeight-180})}
                  onPointerLeave={()=>setHoveredEdge(current=>current?.id===connection.edge.id?null:current)}
                  onClick={event=>{event.stopPropagation();setSelectedEdge(connection.edge.id);setSelectedTask(null);setHoveredTask(null);setHoveredEdge(null);}}
                  onDoubleClick={event=>{event.preventDefault();event.stopPropagation();setHoveredEdge(null);openEdgeEditor(connection.edge);}}
                  onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();isSelected?openEdgeEditor(connection.edge):(setSelectedEdge(connection.edge.id),setSelectedTask(null),setHoveredTask(null));}else if(event.key===" "){event.preventDefault();setSelectedEdge(connection.edge.id);setSelectedTask(null);setHoveredTask(null);}}}/>
              </g>;
            })}
          </svg>
          {typeof document!=="undefined"&&hoveredEdge&&hoveredDependency&&hoveredSource&&hoveredTarget&&createPortal(<div role="tooltip" className="dependency-output-preview" style={{left:Math.max(8,Math.min(hoveredEdge.x+12,window.innerWidth-292)),top:hoveredEdge.above?hoveredEdge.y-12:hoveredEdge.y+12,transform:hoveredEdge.above?"translateY(-100%)":undefined}}><strong>{t("输出")}</strong><span className="meta">{t(hoveredSource.title)} → {t(hoveredTarget.title)}</span>{hoveredOutputs.length?<ol>{hoveredOutputs.map(output=><li key={output.id}><span>{output.number}.</span><span>{output.text}</span></li>)}</ol>:<p>{t("尚未选择要传递的输出")}</p>}</div>,document.body)}
          {visibleRows.map((row,index)=>{
            const trackTask=trackTaskForRow(row);
            const key=trackTask?rowId(trackTask):row.kind+row.project.id;
            const projectEnd=visibleRows[index+1]?.project.id!==row.project.id;
            const height=rowHeight(row);
            const relTop=rowTops[index]-(projectBounds.get(row.project.id)?.top??0);
            return <div key={row.project.id+key} data-row-key={"timeline-"+key} data-row-project={row.project.id} data-row-rel-top={relTop} data-row-height={height} onDoubleClick={event=>{if(row.kind==="add")event.stopPropagation();}} className="schedule-row task-interaction-row absolute left-0 w-full border-b border-[var(--border)]" style={{top:rowTops[index],height,transition:`height ${ROW_MOTION_MS}ms ${ROW_MOTION_EASING}`,backgroundColor:row.kind==="add"?"var(--table-add)":row.kind==="task"&&rowDrag&&rowId(row.task)===rowId(tasks.find(task=>task.id===rowDrag.taskId)??row.task)?"var(--accent)":undefined,borderBottomColor:projectEnd?"var(--table-projectLine)":undefined}}>
              {row.kind==="insert" ? <div className="insertion-slot h-full" aria-label={row.phase==="ready" ? t("松开放入新行") : t("正在展开新行")}/> : row.kind==="task" ? row.tasks.map(task=><div key={task.id} className="task-instance contents">{task.recurrence ? visibleOccurrences.get(task.id)?.map(item=>renderOccurrence(task,item)) : renderTask(task)}</div>) : row.kind==="summary" && row.tasks.length>0 ? (()=>{const task=summaryTask(row),g=taskGeometry(task);return <button onClick={()=>row.trackTask?toggleTrack(rowId(row.trackTask)):toggleProject(row.project.id)} className="task-body collapsed-summary-task absolute overflow-hidden whitespace-nowrap px-2" style={{left:g.left,width:g.width,top:summaryBarTop,height:summaryBarHeight,"--task-color":collapsedProjectColor} as React.CSSProperties}>{t(task.title)} · {row.tasks.length} {" "}{t("项")}</button>;})() : null}
            </div>;
          })}
          {[...projectTransitions.entries()].map(([projectId,transition])=>{
            const bounds=projectBounds.get(projectId);
            if(!bounds)return null;
            const pixelsPerDay=cellWidth/stepDays;
            const milestoneSize=appearance.barHeight/Math.SQRT2;
            return <div key={`exiting-timeline-${projectId}-${transition.token}`} data-project-transition={projectId} aria-hidden="true" className="pointer-events-none absolute left-0 z-[15] w-full overflow-hidden" style={{top:bounds.top,height:transition.fromHeight}}>
              <div data-project-transition-inner className="relative w-full" style={{height:transition.fromHeight}}>
                {transition.exitingRows.map((item,idx)=>{
                  const row=item.row;
                  const last=idx===transition.exitingRows.length-1;
                  return <div key={`exiting-t-${idx}`} className="schedule-row absolute left-0 w-full border-b border-[var(--border)]" style={{top:item.relTop,height:item.height,backgroundColor:row.kind==="add"?"var(--table-add)":undefined,borderBottomColor:last?"var(--table-projectLine)":undefined}}>
                    {row.kind==="task"?row.tasks.flatMap(task=>{
                      if(task.recurrence){
                        return (visibleOccurrences.get(task.id)??[]).filter(occ=>!(completedMode==="hide"&&occ.task.done)).map(occ=>{
                          const left=dayDifference(agendaDates[0],occ.task.start)*pixelsPerDay;
                          const width=taskBarWidth(dayDifference(occ.task.start,occ.task.end)+1,pixelsPerDay);
                          return <div key={`${task.id}-${occ.slot}`} className="task-body absolute flex items-center overflow-hidden whitespace-nowrap px-2" style={{left,width,top:barTop,height:appearance.barHeight,"--task-color":colors[occ.task.type]||fallbackColor,opacity:occ.task.done&&completedMode==="fade"?appearance.completedOpacity/100:1} as React.CSSProperties}><span className="truncate">{t(occ.task.title)}</span></div>;
                        });
                      }
                      const g=displayGeometry(task);
                      if(g.placeholder&&!g.lead)return [];
                      const color=colors[task.type]||fallbackColor;
                      const opacity=task.done&&completedMode==="fade"?appearance.completedOpacity/100:1;
                      if(g.placeholder)return [<div key={task.id} className="task-body task-placeholder absolute overflow-hidden" style={{left:g.left,top:barTop,width:g.width,height:appearance.barHeight,"--task-color":g.overflow?"var(--muted-foreground)":color,opacity} as React.CSSProperties}>{g.overflow?`+${g.overflow}`:g.placeholder==="future"?"›":"‹"}</div>];
                      if(task.milestone)return [<div key={task.id} className="task-body milestone absolute flex rotate-45 items-center justify-center" style={{left:g.left+(g.width-milestoneSize)/2,top:(timelineRowHeight-milestoneSize)/2,width:milestoneSize,height:milestoneSize,"--task-color":color,opacity} as React.CSSProperties}><Diamond size={layoutTokens.arrowSize*2} className="-rotate-45"/></div>];
                      return [<div key={task.id} className={`task-body absolute flex items-center overflow-hidden whitespace-nowrap ${g.width<=80?"px-[3px]":"px-2"}`} style={{left:g.left,width:g.width,top:barTop,height:appearance.barHeight,"--task-color":color,opacity} as React.CSSProperties}><span className="truncate">{t(task.title)}</span></div>];
                    }):row.kind==="summary"&&row.tasks.length>0?(()=>{const task=summaryTask(row),g=taskGeometry(task);return <div className="task-body collapsed-summary-task absolute overflow-hidden whitespace-nowrap px-2" style={{left:g.left,width:g.width,top:summaryBarTop,height:summaryBarHeight,"--task-color":collapsedProjectColor} as React.CSSProperties}>{t(task.title)} · {row.tasks.length} {" "}{t("项")}</div>;})():null}
                  </div>;
                })}
              </div>
            </div>;
          })}

        </div>
      </div></div></div>
      <div className="legend-filters" role="group" aria-label={t("按工作类型筛选")}>{Object.entries(colors).map(([name,color])=><button key={name} aria-pressed={categoryFilter===name} onClick={()=>setCategoryFilter(current=>current===name?null:name)} style={{"--task-color":color} as React.CSSProperties}><span className="category-dot"/>{t(name)}</button>)}{categoryFilter&&<button onClick={()=>setCategoryFilter(null)}>{t("显示全部")}</button>}</div>
    </section>}
    {editing && !pendingOccurrenceDelete && <Dialog key={editing.id} modal={mobile||(editorMode!=="adjacent"&&!taskPanelMode)} open onOpenChange={open => { if (!open&&editing) saveTask(); }}><TaskEditorContent toolbarBottom={panelTop} anchor={adjacentAnchor} onCompositionStartCapture={()=>{taskEditorComposing.current=true;}} onCompositionEndCapture={()=>{window.setTimeout(()=>{taskEditorComposing.current=false;},0);}} onKeyDownCapture={event=>{if(taskEditorComposing.current||event.nativeEvent.isComposing||event.nativeEvent.keyCode===229)return;saveOnEnter(event,saveTask);}} {...(taskPanelMode ? editorPresentation : {})} data-panel={taskPanelMode ? "true" : undefined} data-language={language} aria-describedby={undefined}
      className={mobile?"task-editor mobile-sheet":"task-editor"}
      onOpenAutoFocus={event => {
        // Existing tasks open without focusing the title: anchored editors keep the canvas in view,
        // and on phones a focused field would raise the keyboard and push the sheet up the screen.
        if ((adjacentAnchor || mobile) && tasks.some(task => task.id === editing.id) && event.target instanceof HTMLElement) {
          event.preventDefault();
          event.target.focus({ preventScroll: true });
        }
      }}
      style={{ ...(taskPanelMode ? editorPresentation.style : {}), "--editor-color": colors[editing?.type ?? fallbackType] ?? fallbackColor } as React.CSSProperties}>
      <DialogTitle className="sr-only">{tasks.some(task => task.id === editing?.id) ? t("编辑事项") : t("新建科研事项")}</DialogTitle>
      {editing && <div key={editing.id} className="editor-fields">
        <div className="editor-heading">
          <Input id="title" autoFocus={(!adjacentAnchor && !mobile) || !tasks.some(task => task.id === editing.id)} aria-label={t("事项名称")} placeholder={t("事项名称")} value={editing.title}
            onChange={event => setEditing({ ...editing, title: event.target.value })} />
          <Collapsible defaultOpen={!!creationMonth || !!occurrenceEdit}>
            <CollapsibleTrigger className="editor-date-summary">
              <CalendarDays aria-hidden="true" size={15}/><span className="editor-date-label">{t("日期")}</span><span className="editor-date-value">{editorDateLabel(editing)}</span><ChevronDown size={14}/>
            </CollapsibleTrigger>
            <CollapsibleContent forceMount className="editor-dates grid gap-3 data-[state=closed]:hidden">
      {creationMonth&&<div className="grid grid-cols-2 gap-3 "><div className="grid gap-2"><Label htmlFor="creation-month">{t("起始月份")}</Label><Input id="creation-month" type="month" value={creationMonth} onChange={e=>{if(!e.target.value)return;const value=e.target.value;setCreationMonth(value);const end=endingMonth&&endingMonth>value?endingMonth:"";setEndingMonth(end);setEditing({...editing,...monthRange(value,end)});}}/></div><div className="grid gap-2"><Label htmlFor="ending-month">{t("结束月份（可选）")}</Label><Input id="ending-month" type="month" min={format(addMonths(new Date(creationMonth+"-01T00:00:00"),1),"yyyy-MM")} value={endingMonth} onChange={e=>{const value=e.target.value;if(value&&value<=creationMonth)return;setEndingMonth(value);setEditing({...editing,...monthRange(creationMonth,value)});}}/></div><p className="col-span-2 text-xs text-[var(--muted-foreground)]">{t("起点取今天与指定月 16 日中较早的一天；终点为结束月份 15 日，留空默认次月。")}</p></div>}
      <div className="grid grid-cols-2 gap-3"><div className="grid gap-2"><Label>{t("开始时间")}</Label><ManualDateField label={t("开始时间")} value={editing.start} min="1000-01-01" max="9999-12-31" onInvalid={invalid=>setDateErrors(current=>({...current,start:invalid}))} onValid={value=>setEditing({...editing,start:value,recurrence:editing.recurrence?.frequency==="monthly" && value!==editing.start ? {...editing.recurrence,monthDay:undefined} : editing.recurrence,end:editing.recurrence ? calendarShift(value,dayDifference(editing.start,editing.end)) : editing.end})}/></div><div className="grid gap-2"><Label>{t("结束时间")}</Label><ManualDateField label={t("结束时间")} value={editing.end} min={editing.start} max="9999-12-31" onInvalid={invalid=>setDateErrors(current=>({...current,end:invalid}))} onValid={value=>{explicitEndDate.current=true;setEditing({...editing,end:value});}}/></div></div>
            </CollapsibleContent>
          </Collapsible>
          <RepeatFields task={editing} onChange={next=>{
            const newRepeating=next.recurrence && !editing.recurrence && !explicitEndDate.current && !tasks.some(task=>task.id===editing.id);
            if(newRepeating)setCreationMonth(null);
            setEditing(newRepeating ? {...next,end:next.start} : next);
          }} scope={occurrenceEdit?.scope}
            isFirstOccurrence={!!occurrenceEdit && tasks.find(task=>task.id===occurrenceEdit.seriesId)?.start === occurrenceEdit.slot}
            weekStart={weekStart} onScope={scope=>setOccurrenceEdit(current=>current && {...current,scope})}/>
        </div>
        <div className="editor-group editor-properties">
          <div className="editor-row">
            <Select value={editing.type} onValueChange={type => setEditing({ ...editing, type })}>
              <SelectTrigger size="sm" aria-label={t("工作类型")}>
                <span className="editor-select-label">{t("工作类型")}</span>
                <SelectValue/>
              </SelectTrigger>
              <SelectContent>{Object.entries(colors).map(([type, color]) =>
                <SelectItem key={type} value={type}><span className="editor-type-value"><i style={{background: color}}/><span>{t(type)}</span></span></SelectItem>
              )}</SelectContent>
            </Select>
            <button type="button" className="editor-add-type" aria-label={t("＋ 自定义")} title={t("＋ 自定义")} aria-expanded={customTypeOpen}
              onClick={() => setCustomTypeOpen(open => !open)}><Plus size={15}/></button>
          </div>
          {customTypeOpen&&<div className="custom-type-editor"><Input data-enter-action="local" autoFocus maxLength={24} value={customTypeName} onChange={event=>setCustomTypeName(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing&&event.nativeEvent.keyCode!==229){event.preventDefault();addWorkType(true);}}} placeholder={t("工作类型名称")}/><input type="color" value={customTypeColor} aria-label={t("自定义工作类型颜色")} onChange={event=>setCustomTypeColor(event.target.value)}/><Button type="button" variant="outline" onClick={()=>addWorkType(true)}>{t("添加")}</Button></div>}
          <div className="editor-row">
            <label className="editor-done-row">
              <span className="editor-select-label">{t("状态")}</span>
              <span className="editor-phase" data-phase={taskPhase(editing,todayKey)}>{t(taskPhase(editing,todayKey))}</span>
              <Switch checked={editing.done} aria-label={t("标记为已完成")} onCheckedChange={done=>setEditing({ ...editing, done })}/>
            </label>
          </div>
        </div>
        <div className="editor-group">
      <Collapsible key={editing.id||"new"} defaultOpen={false} className="editor-detail group">
        <div className="flex items-center px-3"><CollapsibleTrigger className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left">{adjacentAnchor ? (
            <DetailSummary label={t("备忘")} addLabel={t("添加备忘")} preview={editing.memo}/>
          ) : <><span className="text-sm font-medium">{t("备忘")}</span><span className="editor-detail-preview">{editing.memo}</span></>}<ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180"/></CollapsibleTrigger><TooltipProvider><Tooltip><TooltipTrigger asChild><button type="button" className="memo-info size-7" aria-label={t("备忘填写说明")}><CircleHelp className="size-4"/></button></TooltipTrigger><TooltipContent className="memo-help"><strong>{t("需要做什么/怎么样算结束/交付是什么？")}</strong><span>{t("可粘贴网页链接或本地文件路径；本地跳转受浏览器权限限制，无法打开时可复制路径。")}</span></TooltipContent></Tooltip></TooltipProvider></div>
        <CollapsibleContent className="overflow-hidden px-3 pb-3 data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
          <Textarea value={editing.memo??""} onChange={event=>setEditing({...editing,memo:event.target.value})} placeholder={t("输入备忘…")} className="min-h-28 resize-y"/>
          {extractMemoLinks(editing.memo??"").length>0&&<div className="mt-2 grid gap-1">{extractMemoLinks(editing.memo??"").map(link=><div key={link.href} className="flex min-w-0 items-center gap-1.5 text-xs"><a href={link.href} target="_blank" rel="noreferrer" className="min-w-0 truncate text-[var(--primary)] underline-offset-2 hover:underline"><ExternalLink className="mr-1 inline size-3"/>{link.label}</a>{link.local&&<Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" title={t("复制路径")} onClick={async()=>{await navigator.clipboard.writeText(link.label);setNotice(t("已复制路径。"));}}><Copy className="size-3"/></Button>}</div>)}</div>}
        </CollapsibleContent>
      </Collapsible>
      <Collapsible key={`${editing.id||"new"}-outputs`} defaultOpen={false} className="editor-detail group">
        <div className="flex items-center px-3"><CollapsibleTrigger className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left">{adjacentAnchor ? (
            <DetailSummary label={t("输出")} addLabel={t("添加输出")} preview={editing.outputs?.map(output => output.text).filter(Boolean).join(" · ")}/>
          ) : <><span className="text-sm font-medium">{t("输出是什么")}</span><span className="editor-detail-preview">{editing.outputs?.length || ""}</span></>}<ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180"/></CollapsibleTrigger><TooltipProvider><Tooltip><TooltipTrigger asChild><button type="button" className="memo-info size-7" aria-label={t("输出填写说明")}><CircleHelp className="size-4"/></button></TooltipTrigger><TooltipContent className="memo-help"><strong>{t("列出完成此事项后可交付或复用的结果。")}</strong><span>{t("连接线可按编号引用这些输出；修改此处后，引用内容会同步更新。")}</span></TooltipContent></Tooltip></TooltipProvider></div>
        <CollapsibleContent className="overflow-hidden px-3 pb-3 data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
          <ol className="grid gap-2">
            {(editing.outputs??[]).map((output,index)=><li key={output.id} className="grid grid-cols-[24px_minmax(0,1fr)_32px] items-center gap-2"><span className="text-right text-xs tabular-nums text-[var(--muted-foreground)]">{index+1}.</span><Input data-enter-action="local" value={output.text} onChange={event=>setEditing({...editing,outputs:(editing.outputs??[]).map(item=>item.id===output.id?{...item,text:event.target.value}:item)})} placeholder={t("例如：可复用的数据集、图表或结论")}/><Button type="button" variant="ghost" size="icon" className="size-8" aria-label={t("删除输出 {0}",index+1)} onClick={()=>{const outputs=(editing.outputs??[]).filter(item=>item.id!==output.id);setEditing({...editing,outputs});setEditingEdges(current=>pruneDependencyOutputs(current,editing.id,outputs));}}><X className="size-4"/></Button></li>)}
          </ol>
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2"><Input data-enter-action="local" value={newTaskOutput} onChange={event=>setNewTaskOutput(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing&&event.nativeEvent.keyCode!==229){event.preventDefault();addTaskOutput();}}} placeholder={t("添加一项输出…")}/><Button type="button" variant="outline" onClick={addTaskOutput} disabled={!newTaskOutput.trim()}><Plus className="size-4"/>{t("添加")}</Button></div>
        </CollapsibleContent>
      </Collapsible>
          {!occurrenceEdit && <Collapsible className="editor-detail group">
            <CollapsibleTrigger className="editor-relation-trigger">
              {adjacentAnchor && <Link2 size={15} aria-hidden="true"/>}<span>{t("关联任务")}</span><span className="editor-detail-preview">{editingEdges.length || ""}</span>
              <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180"/>
            </CollapsibleTrigger>
            <CollapsibleContent forceMount className="px-3 pb-3 data-[state=closed]:hidden">
      <div className="grid gap-4">{relationEditor("source")}{relationEditor("target")}</div>
            </CollapsibleContent>
          </Collapsible>}
        </div>
      <label className="editor-milestone"><input type="checkbox" checked={!!editing.milestone} onChange={e => setEditing({ ...editing, milestone: e.target.checked, end: editing.start })} className="size-4 accent-[var(--primary)]" />{t("设为里程碑")}</label>
      {editError&&<p role="alert" className="text-sm text-[var(--destructive)]">{t(editError)}</p>}
    </div>}<DialogFooter>{tasks.some(task=>task.id===editing?.id) && <Button variant="ghost" className="mr-auto text-[var(--destructive)] hover:bg-[var(--accent)] hover:text-[var(--destructive)]" onClick={() => { if(!editing)return;
        if(occurrenceEdit){
          setPendingOccurrenceDelete({seriesId:occurrenceEdit.seriesId,slot:occurrenceEdit.slot,title:editing.title});
          return;
        }
        deleteTask(editing.id); setEditing(null); setEditingEdges([]); }}>{t("删除事项")}</Button>}<Button variant="secondary" onClick={() => { setEditing(null); setEditingEdges([]); setNewTaskOutput(""); }}>{t("取消")}</Button><Button onClick={()=>saveTask()} >{t("保存")}</Button></DialogFooter></TaskEditorContent></Dialog>}
    <Dialog open={!!editingEdge} onOpenChange={open=>{if(!open&&editingEdge)saveEdge();}}><DialogContent onKeyDownCapture={event=>saveOnEnter(event,saveEdge)} className="border-[var(--border)] bg-[var(--card)] sm:max-w-[560px]"><DialogHeader><DialogTitle>{t("编辑连接线")}</DialogTitle><DialogDescription>{editingEdge?t("{0} → {1}",t(tasks.find(task=>task.id===editingEdge.source.taskId)?.title??""),t(tasks.find(task=>task.id===editingEdge.target.taskId)?.title??"")):""}</DialogDescription></DialogHeader>{editingEdge&&<div className="grid gap-4 py-2">
      <div className="grid gap-2"><div className="flex items-center gap-1.5"><Label>{t("连接线备忘")}</Label><TooltipProvider><Tooltip><TooltipTrigger asChild><button type="button" className="memo-info size-7" aria-label={t("连接线输出说明")}><CircleHelp className="size-4"/></button></TooltipTrigger><TooltipContent className="memo-help"><strong>{t("选择前置事项要交付给后置事项的输出。")}</strong><span>{t("这里引用的是前置事项中的原始内容，不会生成重复副本。")}</span></TooltipContent></Tooltip></TooltipProvider></div><p className="text-xs text-[var(--muted-foreground)]">{t("从前置事项的编号输出中选择。")}</p>
        {edgeSourceOutputs.length?<ol className="grid gap-2">{edgeSourceOutputs.map((output,index)=><li key={output.id}><label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] px-3 py-2.5 text-sm hover:bg-[var(--accent)]"><Checkbox checked={(editingEdge.outputIds??[]).includes(output.id)} onCheckedChange={checked=>setEditingEdge(current=>current?{...current,outputIds:checked?[...new Set([...(current.outputIds??[]),output.id])]:(current.outputIds??[]).filter(id=>id!==output.id)}:current)}/><span className="min-w-0"><span className="mr-2 tabular-nums text-[var(--muted-foreground)]">{index+1}.</span><span className="break-words">{output.text}</span></span></label></li>)}</ol>:<p className="rounded-lg border border-dashed border-[var(--border)] px-3 py-4 text-sm text-[var(--muted-foreground)]">{t("前置事项还没有输出，可在下方直接新增。")}</p>}
      </div>
      <div className="grid gap-2"><Label>{t("新增备忘并传递")}</Label><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><Input data-enter-action="local" value={newEdgeOutput} onChange={event=>setNewEdgeOutput(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing&&event.nativeEvent.keyCode!==229){event.preventDefault();addEdgeOutput();}}} placeholder={t("输入新的输出内容…")}/><Button type="button" variant="outline" onClick={addEdgeOutput} disabled={!newEdgeOutput.trim()}><Plus className="size-4"/>{t("添加")}</Button></div><p className="text-xs text-[var(--muted-foreground)]">{t("保存后，这一项也会加入前置事项的编号输出。")}</p></div>
    </div>}<DialogFooter><Button variant="outline" onClick={()=>{setEditingEdge(null);setEdgeSourceOutputs([]);setNewEdgeOutput("");}}>{t("取消")}</Button><Button onClick={saveEdge} className="bg-[var(--secondary)] text-[var(--foreground)] hover:bg-[var(--accent)]">{t("保存")}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!editingTrack} onOpenChange={open=>{if(!open&&editingTrack)saveTrack();}}><DialogContent onKeyDownCapture={event=>saveOnEnter(event,saveTrack)} className="border-[var(--border)] bg-[var(--card)] sm:max-w-[480px]"><DialogHeader><DialogTitle>{t("编辑任务轨")}</DialogTitle><DialogDescription>{t("任务轨用于组织同一行中的一个或多个事项。")}</DialogDescription></DialogHeader>{editingTrack&&<div className="grid gap-4 py-2"><div className="grid gap-2"><Label htmlFor="track-title">{t("任务轨名称")}</Label><Input id="track-title" autoFocus value={editingTrack.title} onChange={event=>setEditingTrack({...editingTrack,title:event.target.value})}/></div><div className="grid gap-2"><Label>{t("工作分类")}</Label><RadioGroup className="task-choice-list" value={editingTrack.type} onValueChange={value=>setEditingTrack({...editingTrack,type:value})}>{Object.entries(colors).map(([type,color])=><label key={type} className="choice-tile flex min-w-0 cursor-pointer items-center justify-center rounded-lg border px-3 py-2 text-center text-sm" data-active={editingTrack.type===type} style={{"--choice-color":color} as React.CSSProperties}><RadioGroupItem className="sr-only" value={type}/><span>{t(type)}</span></label>)}</RadioGroup></div></div>}<DialogFooter><Button variant="outline" className="sm:mr-auto" onClick={()=>saveTrack(true)}><Archive/>{t("归档整条任务轨")}</Button><Button variant="outline" onClick={()=>setEditingTrack(null)}>{t("取消")}</Button><Button onClick={()=>saveTrack()}>{t("保存")}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={archiveOpen!==null} onOpenChange={open=>{if(!open)setArchiveOpen(null);}}>
      <DialogContent className="max-h-[82vh] overflow-y-auto sm:max-w-[600px]">
        <DialogHeader><DialogTitle>{t(archiveOpen==="track"?"已归档任务轨":archiveOpen==="task"?"已归档事项":"已归档项目")}</DialogTitle>
          <DialogDescription>{t("当前时间线：{0}",currentTimeline?.title ?? "TimeLine")}</DialogDescription>
        </DialogHeader>
        {archiveOpen==="track" && archivedTracks.length===0 && <p className="meta">{t("这条时间线还没有已归档任务轨。")}</p>}
        {archiveOpen==="track" && archivedTracks.map(track=>{
          const members=tasks.filter(task=>rowId(task)===track.id);
          const projectNames=projects.filter(project=>members.some(task=>task.projectIds.includes(project.id))).map(project=>t(project.name));
          return <section key={track.id} className="rounded-lg border p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0"><strong className="break-words">{t(track.title)}</strong>
                <p className="meta">{projectNames.join(" · ")||t("未分类")} · {members.length} {t("项")}</p>
              </div>
              <Button variant="outline" size="sm" onClick={()=>restoreArchivedItem("track",track.id)}>{t("恢复任务轨")}</Button>
            </div>
            <details className="mt-2 text-sm"><summary className="cursor-pointer">{t("查看事项")}</summary>
              <ul>{members.map(task=><li key={task.id} className="mt-2 border-t pt-2">{t(task.title)} · {task.start}</li>)}</ul>
            </details>
          </section>;
        })}
        {archiveOpen==="task" && archivedTasks.length===0 && <p className="meta">{t("这条时间线还没有已归档事项。")}</p>}
        {archiveOpen==="task" && archivedTasks.map(task => <section key={task.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <div className="min-w-0"><strong className="break-words">{t(task.title)}</strong>
            <p className="meta">{projects.filter(project=>task.projectIds.includes(project.id)).map(project=>t(project.name)).join(" · ") || t("未分类")} · {task.start}{task.end!==task.start && " – "+task.end} · {t(taskPhase(task,todayKey))}</p>
          </div>
          <Button variant="outline" size="sm" onClick={()=>restoreArchivedItem("task",task.id)}>{t("恢复事项")}</Button>
        </section>)}
        {archiveOpen==="project" && archivedProjects.length===0 && <p className="meta">{t("这条时间线还没有已归档项目。")}</p>}
        {archiveOpen==="project" && archivedProjects.map(project=>{
          const items=tasks.filter(task=>task.projectIds.includes(project.id)).sort((a,b)=>a.start.localeCompare(b.start));
          return <section key={project.id} className="rounded-lg border p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0"><strong className="break-words">{t(project.name)}</strong>
                <p className="meta">{t("{0}/{1} 项已完成",items.filter(task=>task.done).length,items.length)} · {t("{0} 归档",new Date(project.archivedAt!).toLocaleDateString(language==="zh"?"zh-CN":"en-US"))}</p>
              </div>
              <Button variant="outline" size="sm" onClick={()=>setProjectArchived(project,false)}>{t("恢复项目")}</Button>
            </div>
            <details className="mt-2 text-sm"><summary className="cursor-pointer">{t("查看事项")}</summary>
              {items.length===0 && <p className="meta">{t("项目中没有事项。")}</p>}
              <ul>{items.map(task=><li key={task.id} className="mt-2 border-t pt-2"><span>{t(task.title)}</span>
                <p className="meta">{task.start}{task.end!==task.start && " – "+task.end} · {t(taskPhase(task,todayKey))}</p></li>)}</ul>
            </details>
          </section>;
        })}
      </DialogContent>
    </Dialog>
    <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
      <DialogContent className="border-[var(--border)] bg-[var(--card)] sm:max-w-[380px]">
        <DialogHeader>
          <DialogTitle>{t("意见反馈")}</DialogTitle>
          <DialogDescription>{t("欢迎通过邮件反馈使用问题或功能建议。")}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm">
          <a href={`mailto:${feedbackEmail}`} className="select-text truncate font-medium text-[var(--foreground)] underline-offset-4 hover:underline">{feedbackEmail}</a>
          <Button type="button" size="sm" variant="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(feedbackEmail);setNotice(t("已复制反馈邮箱。"));}catch{setNotice(t("复制失败，请手动选中复制。"));}}}><Copy className="size-3.5"/>{t("复制邮箱")}</Button>
        </div>
      </DialogContent>
    </Dialog>
    <Dialog modal={!panelMode} open={newProjectOpen} onOpenChange={open => { setNewProjectOpen(open); if (!open) {setNewProjectName("");setEditingProjectId(null);} }}><DialogContent {...editorPresentation} data-panel={panelMode ? "true" : undefined} className="border-[var(--border)] bg-[var(--card)] sm:max-w-[420px]"><DialogHeader><DialogTitle>{t(editingProjectId?"编辑项目":"添加项目")}</DialogTitle><DialogDescription>{t(editingProjectId?"修改项目名称和颜色，不会影响其中的事项。":"新项目会立即出现在项目列表中。")}</DialogDescription></DialogHeader><div className="grid gap-2 py-2"><Label htmlFor="project-name">{t("项目名称")}</Label><Input id="project-name" autoFocus={!(mobile&&editingProjectId)} value={newProjectName} onChange={e => setNewProjectName(e.target.value)} onCompositionStart={()=>{projectNameComposing.current=true;}} onCompositionEnd={()=>{window.setTimeout(()=>{projectNameComposing.current=false;},0);}} onKeyDown={e=>{if(projectNameComposing.current||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;saveOnEnter(e,saveProject);}} placeholder={t("例如：研究项目 A")} /></div><div className="grid gap-2 pb-2"><Label>{t("项目颜色")}</Label><div className="project-color-picker" role="radiogroup" aria-label={t("项目颜色")}>{projectPalette.map(color=><button key={color} type="button" role="radio" aria-checked={newProjectColor.toLowerCase()===color.toLowerCase()} aria-label={color} style={{"--swatch":color} as React.CSSProperties} onClick={()=>setNewProjectColor(color)}/>)}<label className="project-color-custom" aria-checked={!projectPalette.some(color=>color.toLowerCase()===newProjectColor.toLowerCase())} style={{"--swatch":newProjectColor} as React.CSSProperties}><input type="color" value={newProjectColor} aria-label={t("自定义项目颜色")} onChange={event=>setNewProjectColor(event.target.value)}/></label></div></div><DialogFooter><Button variant="outline" onClick={() => setNewProjectOpen(false)}>{t("取消")}</Button><Button onClick={saveProject} disabled={!newProjectName.trim() || projects.some(project => project.id!==editingProjectId&&project.name.toLocaleLowerCase() === newProjectName.trim().toLocaleLowerCase())} className="bg-[var(--secondary)] text-[var(--foreground)] hover:bg-[var(--accent)]">{t(editingProjectId?"保存":"添加项目")}</Button></DialogFooter></DialogContent></Dialog>
    {mobile&&<MobileSettings open={settingsOpen} page={mobileSettingsPage} onPage={setMobileSettingsPage} onClose={()=>setSettingsOpen(false)}
      sync={{label:syncStatusLabel,state:syncProvider==="local"?"local":syncStatus,cloud:syncProvider==="sites",panel:syncSettingsPanel}}
      weekStart={weekStart} onWeekStart={setWeekStart}
      hideDone={mobileHideDone??completedMode==="hide"} onHideDone={value=>{setMobileHideDone(value);writeDevicePref(localStorage,MOBILE_HIDE_DONE_KEY,value?"1":"0");}}
      workTypes={workTypes} defaultType={defaultTaskType} onDefaultType={value=>setDefaultTaskType(value as TaskType)} defaultDays={defaultDays} onDefaultDays={setDefaultDays}
      todoTitle={inboxTitle} inboxKind={inboxKind} onInboxKind={setInboxKind} inboxHideDone={inboxCompleted==="hide"} onInboxHideDone={value=>setInboxCompleted(value?"hide":"show")}
      theme={theme} onTheme={setTheme} primaryColor={primaryColor} onPrimaryColor={setPrimaryColor}
      archived={{project:archivedProjects.length,track:archivedTracks.length,task:archivedTasks.length}} onArchive={kind=>{setSettingsOpen(false);setArchiveOpen(kind);}}/>}
    <Dialog modal={!wideScreen} open={settingsOpen&&!mobile} onOpenChange={open=>{if(!open)captureSettingsWidth();setSettingsOpen(open);}}><DialogContent ref={settingsPanelRef} onKeyDown={event=>saveOnEnter(event,finishSettings)} {...settingsPresentation} data-panel={wideScreen ? "true" : undefined} className={`settings-window max-h-[90vh] bg-[var(--card)] sm:max-w-[900px] ${wideScreen?"settings-resizable":""}`}>{wideScreen&&<button type="button" role="separator" aria-orientation="vertical" aria-label={t("拖动调整设置面板宽度")} aria-valuemin={SETTINGS_WIDTH_MIN} aria-valuemax={SETTINGS_WIDTH_MAX} aria-valuenow={effectiveSettingsWidth} data-active={settingsResizing||undefined} className="settings-panel-resizer" onPointerDown={startSettingsPanelResize} onPointerMove={moveSettingsPanelResize} onPointerUp={endSettingsPanelResize} onPointerCancel={endSettingsPanelResize} onLostPointerCapture={endSettingsPanelResize} onKeyDown={keySettingsPanelResize}/>}<DialogHeader><DialogTitle>{t("设置")}</DialogTitle><DialogDescription>{t("按类别调整 TimeLine、事项和 TodoList。")}</DialogDescription></DialogHeader>
      <div ref={settingsLayoutRef} className="settings-layout" style={{"--settings-nav-width":`${settingsNavWidth}px`} as React.CSSProperties}>
        <nav className="settings-nav" aria-label={t("设置分类")}>{settingsPages.map(([value,label])=><button key={value} aria-current={settingsCategory===value?"page":undefined} onClick={()=>setSettingsCategory(value)}>{label}</button>)}</nav>
        <button type="button" className="settings-nav-divider" role="separator" aria-orientation="vertical" aria-label={t("拖动调整设置导航宽度")} aria-valuemin={SETTINGS_NAV_MIN} aria-valuemax={SETTINGS_NAV_MAX} aria-valuenow={settingsNavWidth} title={t("拖动调整设置导航宽度")} onPointerDown={startSettingsNavResize} onPointerMove={moveSettingsNavResize} onPointerUp={endSettingsNavResize} onPointerCancel={endSettingsNavResize} onLostPointerCapture={endSettingsNavResize} onKeyDown={keySettingsNavResize}/>
        <div className="settings-detail" key={settingsCategory}>
          <div className="flex items-center justify-between gap-3">
            <h3>{settingsPages.find(([key])=>key===settingsCategory)?.[1]}</h3>
            {settingsCategory!=="sync"&&<DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={t("本页选项")}><Ellipsis size={18}/></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end"><DropdownMenuItem onSelect={saveCategoryDefault}>{t("设为本页默认")}</DropdownMenuItem><DropdownMenuItem onSelect={()=>resetSettings()}>{t("恢复本页默认")}</DropdownMenuItem></DropdownMenuContent>
            </DropdownMenu>}
          </div>
          {settingsCategory==="general"&&<>
            <div className="setting-row" data-disabled={mobile||undefined}><div><strong>{t("编辑展示方式")}</strong><p>{t("选择编辑事项和新建内容的展示方式。")}</p></div><Tabs value={editorMode} onValueChange={value=>setEditorMode(restoreEditorMode(value))}><TabsList><TabsTrigger value="adjacent">{t("事项旁浮窗")}</TabsTrigger><TabsTrigger value="panel">{t("左侧展开")}</TabsTrigger><TabsTrigger value="dialog">{t("弹窗")}</TabsTrigger></TabsList></Tabs></div>
            <div className="setting-row"><div><strong>{t("事项悬停操作提示")}</strong><p>{t("悬停事项时显示可执行操作。")}</p></div><Switch checked={taskHoverHints} onCheckedChange={setTaskHoverHints} aria-label={t("事项悬停操作提示")}/></div>
            <details className="settings-disclosure"><summary>{t("高级")}</summary><div className="settings-disclosure-body">
              <div className="setting-row"><div><strong>{t("悬停扩张速度")}</strong></div><Tabs value={hoverSpeed} onValueChange={value=>setHoverSpeed(value as typeof hoverSpeed)}><TabsList><TabsTrigger value="fast">{t("快")}</TabsTrigger><TabsTrigger value="medium">{t("中")}</TabsTrigger><TabsTrigger value="slow">{t("慢")}</TabsTrigger></TabsList></Tabs></div>
              <div className="setting-row"><div><strong>{t("插入新行等待时间")}</strong><p>{t("事项停在两行之间后，提示和完整行依次展开。")}</p></div><PresetTabs value={insertionDelay} onChange={value=>setInsertionDelay(Number(value))} options={[[t("快"),150],[t("中"),300],[t("慢"),600]]}/></div>
            </div></details>
          </>}
          {settingsCategory==="sync"&&syncSettingsPanel}
          {settingsCategory==="timeline"&&<>
            <div className="setting-row"><div><strong>{t("置顶今日项目")}</strong><p>{t("将当日有未完成事项的项目排在最上方，其后为含逾期未完成事项的项目，其余保持原有顺序。")}</p></div><Switch checked={pinTodayProjects} onCheckedChange={setPinTodayProjects} aria-label={t("置顶今日项目")}/></div>
            <div className="setting-row"><div><strong>{t("每周起始日")}</strong></div><Tabs value={String(weekStart)} onValueChange={value=>setWeekStart(Number(value) as 0|1)}><TabsList><TabsTrigger value="1">{t("周一")}</TabsTrigger><TabsTrigger value="0">{t("周日")}</TabsTrigger></TabsList></Tabs></div>
            <div className="setting-row"><div><strong>{t("当前时间标记")}</strong><p>{t("每小时更新；条状覆盖当前整点起的 2 小时。")}</p></div><Tabs value={todayMarkerStyle} onValueChange={value=>setTodayMarkerStyle(restoreTodayMarkerStyle(value))}><TabsList><TabsTrigger value="line">{t("线状")}</TabsTrigger><TabsTrigger value="band">{t("条状")}</TabsTrigger></TabsList></Tabs></div>
            <div className="setting-row"><div><strong>{t("日期显示密度")}</strong><p>{t("调整每天在时间轴上的宽度。")}</p></div><PresetTabs value={dayWidth} onChange={value=>setDayWidth(Number(value))} options={[[t("紧凑"),36],[t("标准"),54],[t("宽松"),68],[t("宽敞"),80]]}/></div>
            <div className="setting-row"><div><strong>{t("事项行高")}</strong></div><PresetTabs value={timelineRowHeight} onChange={value=>setTimelineRowHeight(Number(value))} options={[[t("紧凑"),48],[t("标准"),64],[t("宽松"),76],[t("宽敞"),88]]}/></div>
            <div className="setting-row"><div><strong>{t("时间结构")}</strong></div><div className="grid gap-2"><label className="flex items-center gap-2"><Checkbox checked={appearance.weekends} onCheckedChange={value=>setAppearance(current=>({...current,weekends:value===true}))}/>{t("周末列底色")}</label><label className="flex items-center gap-2"><Checkbox checked={appearance.weekBoundaries} onCheckedChange={value=>setAppearance(current=>({...current,weekBoundaries:value===true}))}/>{t("加重每周起始日分隔线")}</label></div></div>
          </>}
          {settingsCategory==="tasks"&&<>
            <div className="setting-row"><div><strong>{t("新事项默认工作类型")}</strong></div><Select value={defaultTaskType} onValueChange={value=>setDefaultTaskType(value as TaskType)}><SelectTrigger className="w-40"><SelectValue/></SelectTrigger><SelectContent>{workTypes.map(type=><SelectItem key={type} value={type}>{t(type)}</SelectItem>)}</SelectContent></Select></div>
            <div className="setting-row"><div><strong>{t("新事项默认长度（天）")}</strong></div><Input className="w-28" type="number" min={1} max={365} value={defaultDays} onChange={event=>setDefaultDays(Math.max(1,Math.min(365,Number(event.target.value)||1)))}/></div>
            <div className="setting-row"><div><strong>{t("允许同轨事项时间重叠")}</strong><p>{t("统一控制新建、编辑日期、拖动、缩放和从 TodoList 放入时间线。")}</p></div><Switch checked={allowTaskOverlap} onCheckedChange={setAllowTaskOverlap} aria-label={t("允许同轨事项时间重叠")}/></div>
            <div className="setting-row"><div><strong>{t("已完成事项显示")}</strong></div><Tabs value={completedMode} onValueChange={value=>setCompletedMode(value as typeof completedMode)}><TabsList><TabsTrigger value="fade">{t("淡化")}</TabsTrigger><TabsTrigger value="normal">{t("正常显示")}</TabsTrigger><TabsTrigger value="hide">{t("隐藏")}</TabsTrigger></TabsList></Tabs></div>
            <details className="settings-disclosure"><summary>{t("管理工作类型（{0}）",workTypes.length)}</summary><div className="settings-disclosure-body">
<div className="work-type-list">{Object.entries(colors).map(([type,color])=><div key={type} className="work-type-item"><input className="work-type-name" maxLength={24} value={workTypeDrafts[type]??displayWorkType(type)} aria-label={t("编辑工作类型名称：{0}",t(type))} onChange={event=>setWorkTypeDrafts(current=>({...current,[type]:event.target.value}))} onBlur={()=>{const draft=workTypeDrafts[type];if(draft!==undefined)commitWorkTypeRename(type,draft);}} onKeyDown={event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing&&event.nativeEvent.keyCode!==229){event.preventDefault();event.currentTarget.blur();}else if(event.key==="Escape"){event.preventDefault();setWorkTypeDrafts(current=>{const next={...current};delete next[type];return next;});event.currentTarget.blur();}}}/><label className="work-type-color"><input type="color" value={color} aria-label={t("{0}分类色",t(type))} onChange={event=>setColors(current=>({...current,[type]:event.target.value}))}/><span aria-hidden="true">{color.toUpperCase()}</span></label><button type="button" disabled={workTypes.length<=1} aria-label={t("删除工作类型：{0}",t(type))} onClick={()=>setPendingWorkTypeDelete(type)}><X size={14}/></button></div>)}</div><div className="custom-type-editor"><Input maxLength={24} value={customTypeName} onChange={event=>setCustomTypeName(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing&&event.nativeEvent.keyCode!==229){event.preventDefault();addWorkType();}}} placeholder={t("工作类型名称")}/><input type="color" value={customTypeColor} aria-label={t("自定义工作类型颜色")} onChange={event=>setCustomTypeColor(event.target.value)}/><Button type="button" variant="outline" onClick={()=>addWorkType()}>{t("添加")}</Button></div>
            </div></details>
            <details className="settings-disclosure"><summary>{t("事项条样式")}</summary><div className="settings-disclosure-body">
            {Object.entries(appearanceFields).filter(([key])=>["barHeight","barRadius","barFill","completedOpacity"].includes(key)).map(([key,field])=>{const name=key as keyof typeof appearancePresetValues;const inactive=name==="completedOpacity"&&completedMode!=="fade";return <div key={key} className="setting-row" data-disabled={inactive||undefined}><div><strong>{t(field.label)}</strong>{inactive&&<p>{t("仅在“淡化”模式下生效。")}</p>}</div><PresetTabs value={appearance[name]} onChange={value=>{if(!inactive)setAppearance(current=>({...current,[name]:Number(value)}));}} options={appearancePresetLabels[name].map(([label,value])=>[t(label),value])}/></div>;})}
            </div></details>
          </>}
          {settingsCategory==="links"&&<>
            <div className="setting-row"><div><strong>{t("自动选择连接边缘")}</strong><p>{t("按事项相对位置选择更自然的连接边缘。")}</p></div><Switch checked={autoConnectionSides} onCheckedChange={setAutoConnectionSides} aria-label={t("自动选择连接边缘")}/></div>
            <div className="setting-row"><div><strong>{t("默认连线不透明度")}</strong></div><PresetTabs value={appearance.lineOpacity} onChange={value=>setAppearance(current=>({...current,lineOpacity:Number(value)}))} options={appearancePresetLabels.lineOpacity.map(([label,value])=>[t(label),value])}/></div>
            <details className="settings-disclosure"><summary>{t("高级")}</summary><div className="settings-disclosure-body">
              <div className="setting-row"><div><strong>{t("连接点与事项边缘距离")}</strong><p>{t("控制上下日期连接点与悬停展开后事项边缘的距离。")}</p></div><PresetTabs value={handleGap} onChange={value=>setHandleGap(Number(value))} options={[[t("近"),2],[t("标准"),4],[t("远"),8],[t("最远"),12]]}/></div>
              <div className="setting-row"><div><strong>{t("连接点大小")}</strong></div><PresetTabs value={handleWidth} onChange={value=>setHandleWidth(Number(value))} options={[[t("小"),4],[t("标准"),6],[t("大"),8],[t("特大"),10]]}/></div>
              <div className="setting-row"><div><strong>{t("连线粗细")}</strong></div><Tabs value={edgeLevel} onValueChange={value=>setEdgeLevel(value as EdgeLevel)}><TabsList>{([['thin','细'],['regular','标准'],['thick','粗'],['bold','加粗']] as const).map(([value,label])=><TabsTrigger key={value} value={value}>{t(label)}</TabsTrigger>)}</TabsList></Tabs></div>
              <div className="setting-row"><div><strong>{t("箭头大小")}</strong></div><Tabs value={arrowLevel} onValueChange={value=>setArrowLevel(value as ArrowLevel)}><TabsList>{([['small','小'],['regular','标准'],['large','大'],['xlarge','特大']] as const).map(([value,label])=><TabsTrigger key={value} value={value}>{t(label)}</TabsTrigger>)}</TabsList></Tabs></div>
              <div className="setting-row"><div><strong>{t("箭头形状")}</strong></div><Tabs value={arrowShape} onValueChange={value=>setArrowShape(restoreArrowShape(value))}><TabsList>{([['standard','标准三角'],['wide-triangle','宽扁实心'],['wide-chevron','宽扁折线']] as const).map(([value,label])=>{const size=arrowDimensions(value,9);return <TabsTrigger key={value} value={value}><svg width="24" height="18" viewBox="0 0 24 18" aria-hidden="true"><path d={arrowPath(12,14,-1,size.width,size.height,value)} fill={value==="wide-chevron"?"none":"currentColor"} stroke={value==="wide-chevron"?"currentColor":undefined} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>{t(label)}</TabsTrigger>;})}</TabsList></Tabs></div>
            </div></details>
          </>}
          {settingsCategory==="inbox"&&<>
            <div className="setting-row"><div><strong>{t("默认条目格式")}</strong></div><Tabs value={inboxKind} onValueChange={value=>setInboxKind(value as InboxKind)}><TabsList>{inboxKinds.map(kind=><TabsTrigger key={kind} value={kind}>{t(kind==="checklist"?"勾选":kind==="numbered"?"编号":"圆点")}</TabsTrigger>)}</TabsList></Tabs></div>
            <div className="setting-row"><div><strong>{t("已完成条目")}</strong><p>{t("已完成条目始终移动到底部。")}</p></div><Tabs value={inboxCompleted} onValueChange={value=>setInboxCompleted(value as typeof inboxCompleted)}><TabsList><TabsTrigger value="show">{t("显示保留")}</TabsTrigger><TabsTrigger value="hide">{t("隐藏")}</TabsTrigger></TabsList></Tabs></div>
          </>}
          {settingsCategory==="appearance"&&<>
            <div className="setting-row"><div><strong>{t("主题")}</strong></div><Tabs value={theme} onValueChange={value=>setTheme(value as typeof theme)}><TabsList><TabsTrigger value="light">{t("白天")}</TabsTrigger><TabsTrigger value="dark">{t("晚上")}</TabsTrigger><TabsTrigger value="system">{t("跟随系统")}</TabsTrigger></TabsList></Tabs></div>
            <div className="setting-row"><div><strong>{t("界面毛玻璃强度")}</strong><p>{t("调节 TodoList、菜单与弹窗的毛玻璃效果，“无”为纯实心。")}</p></div><PresetTabs value={inboxGlass} onChange={value=>setInboxGlass(clampInboxGlass(Number(value)))} options={[[t("无"),0],[t("低"),50],[t("中"),100],[t("高"),150]]}/></div>
            <fieldset className="settings-section"><legend>{resolvedTheme==="light"?t("白天颜色预设"):t("晚上颜色预设")}</legend><div className="preset-grid">{[...builtInColorPresets,...customColorPresets].filter(preset=>preset.mode===resolvedTheme).map(preset=><div key={preset.id} className="color-preset-card"><button onClick={()=>applyColorPreset(preset)}><span>{preset.builtin?t(preset.name):preset.name}</span><span className="preset-swatches" aria-hidden="true"><i style={{background:preset.primary}}/><i style={{background:preset.table.canvas}}/><i style={{background:preset.table.project}}/>{Object.values(preset.categories).map((color,index)=><i key={index} style={{background:color}}/>)}</span></button>{!preset.builtin&&<button className="preset-delete" aria-label={t("删除颜色预设：{0}",preset.name)} onClick={()=>setCustomColorPresets(current=>current.filter(item=>item.id!==preset.id))}><X size={14}/></button>}</div>)}</div>
              <div className="flex items-center gap-2"><Input value={presetName} maxLength={40} onChange={event=>setPresetName(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();saveColorPreset();}}} placeholder={t("预设名称（可选）")}/><Button variant="outline" onClick={saveColorPreset}>{t("保存当前配色")}</Button></div><p className="meta">{t("留空时自动命名为“自定义#编号”；同名预设会更新。")}</p>
            </fieldset>
            <details className="settings-disclosure"><summary>{t("自定义配色")}</summary><div className="settings-disclosure-body">
            <div className="setting-row"><div><strong>{t("折叠项目摘要颜色")}</strong><p>{t("用于项目折叠后右侧的摘要事项条。")}</p></div><label className="flex items-center gap-2"><span className="meta font-mono">{collapsedProjectColor.toUpperCase()}</span><input type="color" value={collapsedProjectColor} aria-label={t("折叠项目摘要颜色")} onChange={event=>setCollapsedProjectColor(event.target.value)}/></label></div>
            <div className="setting-row"><div><strong>{t("折叠事项不透明度")}</strong><p>{t("控制项目折叠后右侧摘要事项条的透明程度。")}</p></div><PresetTabs value={appearance.collapsedOpacity} onChange={value=>setAppearance(current=>({...current,collapsedOpacity:Number(value)}))} options={appearancePresetLabels.collapsedOpacity.map(([label,value])=>[t(label),value])}/></div>
            <fieldset className="settings-section"><legend>{t("主题强调色")}</legend><label className="flex items-center justify-between gap-3"><span>{t("强调色")}</span><span className="flex items-center gap-2"><span className="meta font-mono">{primaryColor.toUpperCase()}</span><input type="color" value={primaryColor} aria-label={t("主题强调色")} onChange={event=>setPrimaryColor(event.target.value)}/></span></label></fieldset>
            <fieldset className="settings-section"><legend>{t("表格颜色")}</legend><p className="meta">{t("当前调整")}{resolvedTheme==="light"?t("白天"):t("晚上")}{t("配色，实时预览并自动保存。两种模式分别记忆。")}</p>{(Object.entries(tableColorLabels) as [keyof TableColors,string][]).map(([key,label])=><label key={key} className="flex items-center justify-between gap-3"><span>{t(label)}</span><span className="flex items-center gap-2"><span className="meta font-mono">{tablePalettes[resolvedTheme][key].toUpperCase()}</span><input type="color" value={tablePalettes[resolvedTheme][key]} aria-label={t("{0}颜色",t(label))} onChange={event=>{const color=event.target.value;setTablePalettes(current=>({...current,[resolvedTheme]:{...current[resolvedTheme],[key]:color}}));}}/></span></label>)}</fieldset>
            </div></details>
          </>}
        </div>
    </div>
      <DialogFooter className="flex-row flex-wrap items-center justify-between gap-2 sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="ghost" size="sm" className="text-[var(--muted-foreground)]" onClick={()=>setConfirmPreferenceReset(true)}>{t("恢复所有偏好…")}</Button>
          <a href="https://github.com/Tz-Hu/SquiTLe" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)] underline-offset-4 hover:text-[var(--foreground)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4" aria-label={t("GitHub 仓库（在新标签页打开）")}>SquiTLe v{packageInfo.version}<ExternalLink className="size-3" aria-hidden="true"/></a>
        </div>
        <Button variant="secondary" onClick={finishSettings}>{t("完成")}</Button>
      </DialogFooter>
    </DialogContent></Dialog>
    <AlertDialog open={confirmPreferenceReset} onOpenChange={setConfirmPreferenceReset}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("恢复所有偏好？")}</AlertDialogTitle>
        <AlertDialogDescription>{t("各页将使用你保存的个人默认值，其余选项使用内置默认值。排期、工作类型列表和同步连接都会保留。")}</AlertDialogDescription>
      </AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("取消")}</AlertDialogCancel><AlertDialogAction onClick={resetAllSettings}>{t("恢复偏好")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
    <AlertDialog open={!!webDavImport} onOpenChange={open=>{if(!open)setWebDavImport(null);}}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("打开另一条 TimeLine？")}</AlertDialogTitle>
        <AlertDialogDescription>{t("这个 WebDAV 文件属于“{0}”。打开后将在该 TimeLine 中继续同步，当前排期会保留。",webDavImport?.snapshot.document.title || t("我的 TimeLine"))}</AlertDialogDescription>
      </AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("取消")}</AlertDialogCancel>
        <AlertDialogAction onClick={()=>void openWebDavTimeline()}>{t("打开 TimeLine")}</AlertDialogAction>
      </AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
    <AlertDialog open={!!pendingCloudChoice} onOpenChange={open=>{if(!open)setPendingCloudChoice(null);}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t(pendingCloudChoice?.status==="conflict"?"检测到两端都发生了修改":"选择首次同步使用的数据")}</AlertDialogTitle><AlertDialogDescription>{t(pendingCloudChoice?.status==="conflict"?"此设备和云端从上次同步后都发生了变化。你可以合并两端，或选择保留一个版本；合并前的两份数据都会保存在当前浏览器中。":"云端已有另一份数据。你可以合并两端，或用其中一个版本覆盖另一个；合并会跳过重复事项并保存两份原始数据。")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("稍后处理")}</AlertDialogCancel><Button variant="outline" onClick={()=>void chooseMergeForCloud()}>{t("合并两端数据")}</Button><Button variant="outline" onClick={()=>void chooseCloudForLocal()}>{t("使用云端数据")}</Button><AlertDialogAction onClick={()=>void chooseLocalForCloud()}>{t("使用此设备数据")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={!!tabConflict}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("这条 TimeLine 已在其他标签页修改")}</AlertDialogTitle><AlertDialogDescription>{t("为避免互相覆盖，此标签页已暂停保存与同步。请选择保留的版本，另一版本会保存为浏览器恢复副本。")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><Button variant="outline" onClick={()=>void resolveTabConflict("mine")}>{t("保留此标签页的修改")}</Button><AlertDialogAction onClick={()=>void resolveTabConflict("latest")}>{t("载入最新版本")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={!!pendingTimelineDelete} onOpenChange={open=>{if(!open)setPendingTimelineDelete(null);}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("删除 TimeLine“{0}”？",pendingTimelineDelete?.title??"")}</AlertDialogTitle><AlertDialogDescription>{t("其中的项目、事项、连线和 TodoList 内容都会删除；若已保存到账号，也会从云端删除。此操作无法撤回。")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("取消")}</AlertDialogCancel><AlertDialogAction className="bg-[var(--destructive)] text-white hover:bg-[var(--destructive)]/90" onClick={()=>void confirmTimelineDelete()}>{t("确认删除")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={!!pendingImport} onOpenChange={open=>{if(!open)setPendingImport(null);}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("导入并覆盖当前数据？")}</AlertDialogTitle><AlertDialogDescription>{t("将使用 {0} 中的项目、事项和设置覆盖当前浏览器数据。导入前会在此浏览器保留一份临时恢复副本。",pendingImport?.name??"")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("取消")}</AlertDialogCancel><AlertDialogAction onClick={confirmJsonImport}>{t("继续导入")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={!!pendingWorkTypeDelete} onOpenChange={open=>{if(!open)setPendingWorkTypeDelete(null);}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("删除工作类型“{0}”？",t(pendingWorkTypeDelete??""))}</AlertDialogTitle><AlertDialogDescription>{t("使用此类型的事项将统一改为“{0}”，日期、状态和关系保持不变。",t(workTypes.find(type=>type!==pendingWorkTypeDelete)??fallbackType))}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("取消")}</AlertDialogCancel><AlertDialogAction className="bg-[var(--destructive)] text-white hover:bg-[var(--destructive)]/90" onClick={confirmWorkTypeDelete}>{t("删除工作类型")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={!!pendingOccurrenceDelete} onOpenChange={open=>{if(!open)setPendingOccurrenceDelete(null);}}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{t("删除重复事项")}</AlertDialogTitle>
          <AlertDialogDescription>{pendingOccurrenceDelete && t("“{0}” · 原定于 {1}",t(pendingOccurrenceDelete.title),pendingOccurrenceDelete.slot)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("取消")}</AlertDialogCancel>
          <AlertDialogAction variant="outline" onClick={()=>confirmOccurrenceDelete("single")}>{t("仅删除本次")}</AlertDialogAction>
          <AlertDialogAction variant="destructive" onClick={()=>confirmOccurrenceDelete("future")}>{t("删除本次及以后")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <AlertDialog open={!!pendingProjectDelete} onOpenChange={open=>{if(!open)setPendingProjectDelete(null);}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("删除项目“{0}”？",pendingProjectDelete?.project.name??"")}</AlertDialogTitle><AlertDialogDescription>{pendingProjectDelete?.cascade?t("该项目及其中的事项、里程碑和相关连线将被删除。删除后可在 5 秒内撤回。") : t("项目中的事项将移至未分类，日期、状态、备忘和任务关系都会保留。")}</AlertDialogDescription></AlertDialogHeader><label className="flex items-start gap-3 rounded-lg border border-[var(--border)] p-3"><Checkbox checked={pendingProjectDelete?.cascade??false} onCheckedChange={value=>setPendingProjectDelete(current=>current?{...current,cascade:value===true}:null)}/><span><strong>{t("同时永久删除项目中的全部事项")}</strong><span className="meta mt-1 block">{t("这会一并删除里程碑和与这些事项相连的依赖关系。")}</span></span></label><AlertDialogFooter><AlertDialogCancel>{t("取消")}</AlertDialogCancel><AlertDialogAction className="bg-[var(--destructive)] text-white hover:bg-[var(--destructive)]/90" onClick={confirmProjectDelete}>{t(pendingProjectDelete?.cascade?"确认全部删除":"删除项目")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    {ready&&!mobile&&(
      <InboxPanel key={activeTimelineId} today={todayKey} onSchedule={setScheduleTodo} items={todoItems} defaultKind={inboxKind} sort={inboxSort} collapsed={inboxCollapsed} title={inboxTitle} size={inboxSize} glass={inboxGlass} completedVisibility={inboxCompleted} onSortChange={setInboxSort} onCollapse={setInboxCollapsed} onSizeChange={onInboxSizeChange} onChange={updateTodoItems} onDelete={deleteTodoItem} onRequestOccurrenceDelete={requestOccurrenceDelete} onUndoDelete={undoTodoDelete} onDrag={id=>{setInboxDragging(id);if(!id){setInboxDrop(null);clearInsertion();}}}/>
    )}
  </main>;
}
