import type {Project} from "./project-archive.ts";
import type {Task} from "./schedule.ts";

export const projectFilterKey = (documentId: string) => "squitle-hidden-projects:" + documentId;

export function visibleProjectMap(projects: Project[], hidden: ReadonlySet<string>) {
  return new Map(projects.filter(project => !project.archivedAt && !hidden.has(project.id)).map(project => [project.id, project]));
}

export function firstVisibleProject(task: Task, projects: ReadonlyMap<string, Project>) {
  for (const id of task.projectIds) if (projects.has(id)) return projects.get(id);
}

export function taskInProjectView(task: Task, projects: ReadonlyMap<string, Project>) {
  return !task.projectIds.length || !!firstVisibleProject(task, projects);
}

/** "All projects" toggle: from any partial view it shows everything; when everything is shown it hides everything. */
export function toggleAllHidden(projects: Project[], hidden: ReadonlySet<string>): Set<string> {
  const active = projects.filter(project => !project.archivedAt);
  return active.every(project => !hidden.has(project.id)) ? new Set(active.map(project => project.id)) : new Set();
}
