import type {Task} from "./schedule";

export type Project = {
  id: string;
  name: string;
  color: string;
  archivedAt?: string | null;
  archiveChangedAt?: string;
};

export function changeArchiveState(project: Project, archived: boolean, now = Date.now()): Project {
  const previous = Date.parse(project.archiveChangedAt ?? "") || 0;
  const timestamp = new Date(Math.max(now, previous + 1)).toISOString();
  return {...project, archivedAt: archived ? timestamp : null, archiveChangedAt: timestamp};
}

export function visibleProjectTasks(tasks: Task[], projects: Project[]) {
  const archivedIds = new Set(projects.filter(project => project.archivedAt).map(project => project.id));
  return tasks.filter(task => !task.projectIds.length || task.projectIds.some(id => !archivedIds.has(id)));
}
