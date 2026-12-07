import type {Task} from "./schedule";

import {rowId} from "./rows.ts";
import type {TaskTrack} from "./tracks.ts";

export type ArchiveState = {
  archivedAt?: string | null;
  archiveChangedAt?: string;
};

export type Project = ArchiveState & {
  id: string;
  name: string;
  color: string;
};

export function changeArchiveState<T extends {id: string} & ArchiveState>(item: T, archived: boolean, now = Date.now()) {
  const previous = Date.parse(item.archiveChangedAt ?? "") || 0;
  const timestamp = new Date(Math.max(now, previous + 1)).toISOString();
  return {...item, archivedAt: archived ? timestamp : null, archiveChangedAt: timestamp};
}

export function archiveStatesAfterHistory<T extends {id: string} & ArchiveState>(current: T[], next: T[]): T[] {
  const byId = new Map(current.map(item => [item.id, item]));
  return next.map(item => {
    const previous = byId.get(item.id);
    if (!previous) return item;
    if (Boolean(previous.archivedAt) !== Boolean(item.archivedAt)) {
      return changeArchiveState({...item, archiveChangedAt: previous.archiveChangedAt}, Boolean(item.archivedAt));
    }
    return previous.archiveChangedAt ? {...item, archivedAt: previous.archivedAt, archiveChangedAt: previous.archiveChangedAt} : item;
  });
}

export function mergeArchiveState(target: ArchiveState, source: ArchiveState) {
  if ((source.archiveChangedAt ?? "") > (target.archiveChangedAt ?? "")) {
    target.archivedAt = source.archivedAt;
    target.archiveChangedAt = source.archiveChangedAt;
  }
}

export function visibleProjectTasks(tasks: Task[], projects: Project[], tracks: TaskTrack[] = []) {
  const archivedTracks = new Set(tracks.filter(track => track.archivedAt).map(track => track.id));
  const archivedIds = new Set(projects.filter(project => project.archivedAt).map(project => project.id));
  return tasks.filter(task => !task.archivedAt && !archivedTracks.has(rowId(task)) && (!task.projectIds.length || task.projectIds.some(id => !archivedIds.has(id))));
}
