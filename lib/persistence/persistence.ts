export const CURRENT_DATA_VERSION = 8;
export const BACKUP_KIND = "schedule-timeline-backup";
export const DOCUMENT_KIND = "schedule-timeline-document";

// Migration code must inspect legacy keys whose shape predates the current schema.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PersistedState = Record<string, any> & {
  dataVersion: number;
  projects: unknown[];
  tasks: unknown[];
  edges: unknown[];
  tracks: unknown[];
};

export type ScheduleDocument<T extends Record<string, unknown> = PersistedState> = {
  kind: typeof DOCUMENT_KIND;
  schemaVersion: number;
  documentId: string;
  title?: string;
  temporary?: boolean;
  deletedTaskIds?: Record<string, string>;
  revision: number;
  updatedAt: string;
  updatedBy: string;
  data: T;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

export const isScheduleDocument=(value:unknown):value is ScheduleDocument=>isRecord(value)
  &&value.kind===DOCUMENT_KIND
  &&typeof value.documentId==="string"&&value.documentId.length>0
  &&(value.title===undefined||typeof value.title==="string")
  &&(value.temporary===undefined||typeof value.temporary==="boolean")
  &&(value.deletedTaskIds===undefined||(isRecord(value.deletedTaskIds)&&Object.entries(value.deletedTaskIds)
    .every(([id, at])=>id.length>0&&typeof at==="string"&&Number.isFinite(Date.parse(at)))))
  &&Number.isInteger(value.revision)&&Number(value.revision)>=0
  &&typeof value.updatedAt==="string"
  &&typeof value.updatedBy==="string"&&value.updatedBy.length>0
  &&isRecord(value.data);

// v8: three-way stored status collapses to a completion flag; phase is derived from dates.
function completionPatch(patch:Record<string,unknown>){
  const {status,...rest}=patch;
  return status===undefined||typeof rest.done==="boolean"?rest:{...rest,done:status==="已完成"};
}
export function migrateTaskCompletion(task:Record<string,unknown>){
  const next=completionPatch(task);
  if(typeof next.done!=="boolean")next.done=false;
  const recurrence=next.recurrence;
  if(isRecord(recurrence)&&isRecord(recurrence.exceptions)){
    next.recurrence={...recurrence,exceptions:Object.fromEntries(Object.entries(recurrence.exceptions).map(([slot,patch])=>[slot,isRecord(patch)?completionPatch(patch):patch]))};
  }
  return next;
}

export function migratePersistedState(input: unknown): PersistedState {
  if (!isRecord(input)) throw new Error("invalid_backup");
  const wrapped = input.kind === BACKUP_KIND && isRecord(input.data) ? input.data : input;
  if(isRecord(wrapped)&&wrapped.kind===DOCUMENT_KIND&&Number(wrapped.schemaVersion)>CURRENT_DATA_VERSION)throw new Error("future_backup");
  const candidate = isRecord(wrapped)&&wrapped.kind===DOCUMENT_KIND&&isRecord(wrapped.data)?wrapped.data:wrapped;
  const version = Number.isFinite(candidate.dataVersion) ? Number(candidate.dataVersion) : 2;
  if (version > CURRENT_DATA_VERSION) throw new Error("future_backup");
  if (!Array.isArray(candidate.projects) || !Array.isArray(candidate.tasks) || !Array.isArray(candidate.edges)) {
    throw new Error("invalid_backup");
  }

  let state: Record<string, unknown> = { ...candidate };
  if (version <= 2) {
    state = {
      ...state,
      tasks: candidate.tasks.map(task => isRecord(task)
        ? { ...task, memo: typeof task.memo === "string" ? task.memo : typeof task.note === "string" ? task.note : "" }
        : task),
      dataVersion: 3,
    };
  }
  if(version<=3){
    state={...state,tasks:(state.tasks as unknown[]).map(task=>isRecord(task)?{...task,type:task.type==="其他"?"整理":task.type}:task),dataVersion:4};
  }
  if(version<=4){
    state={
      ...state,
      tasks:(state.tasks as unknown[]).map(task=>isRecord(task)?{...task,outputs:Array.isArray(task.outputs)?task.outputs:[]}:task),
      edges:(state.edges as unknown[]).map(edge=>isRecord(edge)?{...edge,outputIds:Array.isArray(edge.outputIds)?edge.outputIds:[]}:edge),
      dataVersion:5,
    };
  }
  if(version<=5){
    const tracks=new Map<string,{id:string;title:string;type:string}>();
    for(const value of state.tasks as unknown[]){
      if(!isRecord(value)||typeof value.id!=="string")continue;
      const id=typeof value.rowId==="string"&&value.rowId?value.rowId:value.id;
      if(!tracks.has(id))tracks.set(id,{id,title:typeof value.title==="string"&&value.title.trim()?value.title:"未命名任务轨",type:typeof value.type==="string"&&value.type?value.type:"整理"});
    }
    state={...state,tracks:[...tracks.values()],dataVersion:6};
  }
  if(version<=7){
    state={...state,tasks:(state.tasks as unknown[]).map(task=>isRecord(task)?migrateTaskCompletion(task):task),dataVersion:8};
  }
  const tracks = (Array.isArray(state.tracks) ? state.tracks : []).flatMap(track => {
    if (!isRecord(track) || typeof track.id !== "string" || typeof track.title !== "string" || typeof track.type !== "string") return [];
    return [{id:track.id,title:track.title,type:track.type,
      ...(typeof track.archivedAt === "string" || track.archivedAt === null ? {archivedAt:track.archivedAt} : {}),
      ...(typeof track.archiveChangedAt === "string" ? {archiveChangedAt:track.archiveChangedAt} : {}),
    }];
  });
  state = {...state, tracks};
  return { ...state, dataVersion: CURRENT_DATA_VERSION } as PersistedState;
}

export function loadScheduleDocument(
  input:unknown,
  deviceId:string,
  createId:()=>string=()=>crypto.randomUUID(),
  now:()=>Date=()=>new Date(),
):{document:ScheduleDocument;legacy:boolean}{
  const wrapped=isRecord(input)&&input.kind===BACKUP_KIND&&isRecord(input.data)?input.data:input;
  if(isScheduleDocument(wrapped)){
    if(wrapped.schemaVersion>CURRENT_DATA_VERSION)throw new Error("future_backup");
    return {document:{...wrapped,schemaVersion:CURRENT_DATA_VERSION,data:migratePersistedState(wrapped.data)},legacy:false};
  }
  return {document:{kind:DOCUMENT_KIND,schemaVersion:CURRENT_DATA_VERSION,documentId:createId(),revision:0,updatedAt:now().toISOString(),updatedBy:deviceId,data:migratePersistedState(wrapped)},legacy:true};
}

// Only actual task edits can override a deletion. A document timestamp can
// advance because another task or a preference changed on an offline device.
function recordTaskChanges(state: Record<string, unknown>, previous: ScheduleDocument | null, updatedAt: string) {
  const deleted = new Map(Object.entries(previous?.deletedTaskIds ?? {}));
  let tasks = state.tasks;
  if (previous && Array.isArray(tasks) && tasks !== previous.data.tasks) {
    const before = new Map<string, Record<string, unknown>>();
    for (const task of previous.data.tasks) {
      if (isRecord(task) && typeof task.id === "string") before.set(task.id, task);
    }
    tasks = tasks.map(task => {
      if (!isRecord(task) || typeof task.id !== "string") return task;
      const old = before.get(task.id);
      before.delete(task.id);
      if (old === task) return task;
      if (old && JSON.stringify({...old, updatedAt: undefined}) === JSON.stringify({...task, updatedAt: undefined})) {
        return old;
      }
      // Undo can restore an ID during the same clock tick as its deletion.
      const deletion = deleted.get(task.id);
      const editTime = deletion && Date.parse(deletion) >= Date.parse(updatedAt)
        ? new Date(Date.parse(deletion) + 1).toISOString() : updatedAt;
      return {...task, updatedAt: editTime};
    });
    for (const [id, task] of before) {
      const editedAt = typeof task.updatedAt === "string" ? Date.parse(task.updatedAt) : NaN;
      const prior = Date.parse(deleted.get(id) ?? "");
      const latest = Math.max(Date.parse(updatedAt), editedAt || 0, prior || 0);
      deleted.set(id, new Date(latest).toISOString());
    }
  }
  return { tasks, deletedTaskIds: deleted.size ? Object.fromEntries(deleted) : undefined };
}

export function advanceScheduleDocument(
  state:Record<string,unknown>,
  previous:ScheduleDocument|null,
  deviceId:string,
  now:()=>Date=()=>new Date(),
  createId:()=>string=()=>crypto.randomUUID(),
):ScheduleDocument{
  const updatedAt = now().toISOString();
  const {tasks, deletedTaskIds} = recordTaskChanges(state, previous, updatedAt);
  return {
    kind:DOCUMENT_KIND,
    schemaVersion:CURRENT_DATA_VERSION,
    documentId:previous?.documentId??createId(),
    ...(previous?.title?{title:previous.title}:{}),
    ...(deletedTaskIds ? {deletedTaskIds} : {}),
    revision:(previous?.revision??0)+1,
    updatedAt,
    updatedBy:deviceId,
    data:{...state,tasks,dataVersion:CURRENT_DATA_VERSION} as PersistedState,
  };
}

export function createBackup(state: Record<string, unknown>) {
  return {
    kind: BACKUP_KIND,
    schemaVersion: CURRENT_DATA_VERSION,
    exportedAt: new Date().toISOString(),
    data: { ...state, dataVersion: CURRENT_DATA_VERSION },
  };
}

export function parseBackup(text: string): PersistedState {
  return migratePersistedState(JSON.parse(text));
}

export function backupFilename(date = new Date()) {
  const stamp = date.toISOString().slice(0, 10);
  return `squitle-${stamp}.json`;
}
