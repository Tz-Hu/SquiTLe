import type {Project} from "./project-archive.ts";
import {deleteProjectContent, uniqueDependencies, type Dependency, type Task} from "./schedule.ts";
import {rowId} from "./rows.ts";
import type {TaskTrack} from "./tracks.ts";

type Content = {projects: Project[]; tasks: Task[]; tracks: TaskTrack[]; edges: Dependency[]};

export function projectDeletionBackup(state: Content, documentId: string, project: Project, cascade: boolean, collapsed: boolean) {
  const removed = deleteProjectContent(state.tasks, state.edges, project.id, cascade);
  const tasks = state.tasks.flatMap((task, index) => task.projectIds.includes(project.id) ? [{task, index}] : []);
  const rows = new Set(tasks.map(({task}) => rowId(task)));
  const remainingEdges = new Set(removed.edges.map(edge => edge.id));
  return {documentId, project, cascade, collapsed, index: state.projects.findIndex(p => p.id === project.id), tasks,
    tracks: state.tracks.filter(track => rows.has(track.id)), edges: state.edges.filter(edge => !remainingEdges.has(edge.id))};
}

export type ProjectDeleteBackup = ReturnType<typeof projectDeletionBackup>;

export function restoreDeletedProject<T extends Content>(state: T, backup: ProjectDeleteBackup, documentId: string): T {
  const id = backup.project.id;
  if (backup.documentId !== documentId || state.projects.some(p => p.id === id)) return state;
  const projects = [...state.projects];
  projects.splice(backup.index, 0, backup.project);
  const originals = new Map(backup.tasks.map(({task}) => [task.id, task]));
  const tasks = state.tasks.map(task => {
    const original = originals.get(task.id);
    if (backup.cascade || !original || task.projectIds.includes(id)) return task;
    const projectIds = [...task.projectIds];
    projectIds.splice(original.projectIds.indexOf(id), 0, id);
    return {...task, projectIds, order: {...task.order, ...(id in original.order ? {[id]: original.order[id]} : {})}};
  });
  if (backup.cascade) {
    const existing = new Set(tasks.map(task => task.id));
    for (const {task, index} of backup.tasks) if (!existing.has(task.id)) tasks.splice(index, 0, task);
  }
  const rows = new Set(tasks.map(rowId));
  const tracks = [...state.tracks, ...backup.tracks.filter(track => rows.has(track.id) && !state.tracks.some(t => t.id === track.id))];
  const ids = new Set(tasks.map(task => task.id));
  const edges = uniqueDependencies([...state.edges, ...backup.edges.filter(edge => ids.has(edge.source.taskId) && ids.has(edge.target.taskId))]);
  return {...state, projects, tasks, tracks, edges};
}
