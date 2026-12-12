import {dependencyPairKey,hasCycle,type Dependency,type Task,type TaskOutput} from "../domain/schedule.ts";
import {reconcileTracks,type TaskTrack} from "../domain/tracks.ts";
import {advanceScheduleDocument,migratePersistedState,type PersistedState,type ScheduleDocument} from "../persistence/persistence.ts";

import {mergeArchiveState,type Project} from "../domain/project-archive.ts";
type InboxItem={id:string;text:string;date?:string;endDate?:string;taskId?:string;[key:string]:unknown};

export type DocumentMergeStats={totalTasks:number;addedTasks:number;deduplicatedTasks:number};
export type DocumentMergeResult={document:ScheduleDocument;stats:DocumentMergeStats};

const normalized=(value:unknown)=>typeof value==="string"?value.trim().toLocaleLowerCase():"";
const unique=<T>(values:T[])=>[...new Set(values)];
const newerDocument=(local:ScheduleDocument,remote:ScheduleDocument)=>Date.parse(remote.updatedAt)>Date.parse(local.updatedAt)?remote:local;
const inboxKey=(item:InboxItem)=>[normalized(item.text),item.date??"",item.endDate??"",item.taskId??""].join("\u001f");

function mergeOutputs(preferred:TaskOutput[]=[],other:TaskOutput[]=[],idMap:Map<string,string>){
  const result=preferred.map(output=>({...output}));
  const byId=new Map(result.map(output=>[output.id,output]));
  const byText=new Map(result.map(output=>[normalized(output.text),output]));
  for(const output of other){
    const existing=byId.get(output.id)??byText.get(normalized(output.text));
    if(existing){idMap.set(output.id,existing.id);continue;}
    const copy={...output};result.push(copy);byId.set(copy.id,copy);byText.set(normalized(copy.text),copy);idMap.set(output.id,copy.id);
  }
  return result;
}

export function mergeScheduleDocuments(
  localInput:ScheduleDocument,
  remoteInput:ScheduleDocument,
  deviceId:string,
  now:()=>Date=()=>new Date(),
):DocumentMergeResult{
  const local={...localInput,data:migratePersistedState(localInput.data)};
  const remote={...remoteInput,data:migratePersistedState(remoteInput.data)};
  const preferred=newerDocument(local,remote),other=preferred===local?remote:local;
  const preferredState=preferred.data as PersistedState,otherState=other.data as PersistedState;

  const projects=(preferredState.projects as Project[]).map(project=>({...project}));
  const projectIdMap=new Map<string,string>(projects.map(project=>[project.id,project.id]));
  const projectByName=new Map(projects.map(project=>[normalized(project.name),project]));
  for(const project of otherState.projects as Project[]){
    const existing=projects.find(item=>item.id===project.id)??projectByName.get(normalized(project.name));
    if(existing){
      mergeArchiveState(existing,project);
      projectIdMap.set(project.id,existing.id);
      continue;
    }
    const copy={...project};projects.push(copy);projectIdMap.set(copy.id,copy.id);projectByName.set(normalized(copy.name),copy);
  }

  const deletions = new Map<string, string>();
  for (const doc of [local, remote]) {
    for (const [id, at] of Object.entries(doc.deletedTaskIds ?? {})) {
      const previous = deletions.get(id);
      if (!previous || Date.parse(at) > Date.parse(previous)) deletions.set(id, at);
    }
  }
  const survives = (task: Task & { updatedAt?: string }) => {
    const deletedAt = deletions.get(task.id);
    return !deletedAt || Date.parse(task.updatedAt ?? "") > Date.parse(deletedAt);
  };
  const byId = new Map<string, Task>();
  let addedTasks=0,deduplicatedTasks=0;
  for (const task of preferredState.tasks as Task[]) {
    if (!survives(task)) continue;
    if (byId.has(task.id)) { deduplicatedTasks++; continue; }
    byId.set(task.id, {...task, projectIds:[...task.projectIds], order:{...task.order},
      outputs:(task.outputs??[]).map(output=>({...output}))});
  }
  const outputIdMaps=new Map<string,Map<string,string>>();
  for(const source of otherState.tasks as Task[]){
    if (!survives(source)) continue;
    const mappedProjects=unique(source.projectIds.map(id=>projectIdMap.get(id)??id));
    const mappedOrder=Object.fromEntries(Object.entries(source.order).map(([id,order])=>[projectIdMap.get(id)??id,order]));
    const candidate={...source,projectIds:mappedProjects,order:mappedOrder};
    const existing=byId.get(source.id);
    if(existing){
      mergeArchiveState(existing,source);
      deduplicatedTasks++;
      const outputMap=new Map<string,string>();
      existing.projectIds=unique([...existing.projectIds,...mappedProjects]);
      existing.order={...mappedOrder,...existing.order};
      existing.outputs=mergeOutputs(existing.outputs,source.outputs,outputMap);
      outputIdMaps.set(source.id,outputMap);
      continue;
    }
    const copy={...candidate,outputs:(source.outputs??[]).map(output=>({...output}))};
    byId.set(copy.id,copy);addedTasks++;
  }

  const tasks = [...byId.values()];
  const tracksById = new Map((preferredState.tracks as TaskTrack[]).map(track => [track.id,{...track}]));
  for (const track of otherState.tracks as TaskTrack[]) {
    const retained = tracksById.get(track.id);
    if (retained) mergeArchiveState(retained,track);
    else tracksById.set(track.id,{...track});
  }
  const edges:Dependency[]=[];
  const edgeKeys=new Set<string>();
  const edgeIds=new Set<string>();
  const appendEdges=(values:Dependency[],mapOther:boolean)=>{
    for(const edge of values){
      const sourceTask=edge.source.taskId;
      const targetTask=edge.target.taskId;
      if(sourceTask===targetTask||!byId.has(sourceTask)||!byId.has(targetTask))continue;
      const outputMap=mapOther?outputIdMaps.get(edge.source.taskId):undefined;
      const next={...edge,source:{...edge.source,taskId:sourceTask},target:{...edge.target,taskId:targetTask},outputIds:unique((edge.outputIds??[]).map(id=>outputMap?.get(id)??id))};
      const key=dependencyPairKey(next);if(edgeIds.has(next.id)||edgeKeys.has(key))continue;
      if(hasCycle([...edges,next]))continue;
      edges.push(next);edgeKeys.add(key);edgeIds.add(next.id);
    }
  };
  appendEdges(preferredState.edges as Dependency[],false);
  appendEdges(otherState.edges as Dependency[],true);

  const inbox=(Array.isArray(preferredState.inbox)?preferredState.inbox:[] as InboxItem[]).map((item:InboxItem)=>({...item}));
  const inboxIds=new Set(inbox.map(item=>item.id)),inboxKeys=new Set(inbox.map(inboxKey));
  for(const raw of Array.isArray(otherState.inbox)?otherState.inbox as InboxItem[]:[]){
    const item={...raw};
    const key=inboxKey(item);if(inboxIds.has(item.id)||inboxKeys.has(key))continue;
    inbox.push(item);inboxIds.add(item.id);inboxKeys.add(key);
  }

  const data={...preferredState,projects,tasks,edges,tracks:reconcileTracks(tasks,[...tracksById.values()]),inbox,dataVersion:preferredState.dataVersion};
  // Merging is not a fresh local edit of each imported task.
  const baseline = {...local, data, deletedTaskIds: Object.fromEntries(deletions)};
  const document = {
    ...advanceScheduleDocument(data, baseline, deviceId, now),
    title: preferred.title ?? local.title,
    ...(local.temporary ? {temporary:true} : {}),
  };
  return {document,stats:{totalTasks:tasks.length,addedTasks,deduplicatedTasks}};
}
