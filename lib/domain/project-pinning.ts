import {expandEntries, overdueEntries} from "./agenda.ts";
import type {Project} from "./project-archive.ts";
import type {Task} from "./schedule.ts";

export type ProjectPinTier = "today" | "overdue" | "other";

/**
 * Returns IDs of projects that have at least one unfinished task (or recurring occurrence) covering `today`.
 * Expects active (non-archived) tasks.
 */
export function projectsWithTodayTasks(tasks: Task[], today: string): Set<string> {
  const pinned = new Set<string>();
  for (const entry of expandEntries(tasks, today, today)) {
    if (entry.task.done) continue;
    for (const projectId of entry.task.projectIds) pinned.add(projectId);
  }
  return pinned;
}

/**
 * Returns IDs of projects that have at least one overdue unfinished task (or missed recurring occurrence)
 * ending strictly before `today`. Expects active (non-archived) tasks.
 */
export function projectsWithOverdueTasks(tasks: Task[], today: string): Set<string> {
  const overdue = new Set<string>();
  for (const entry of overdueEntries(tasks, today)) {
    for (const projectId of entry.task.projectIds) overdue.add(projectId);
  }
  return overdue;
}

/**
 * Classifies a project into its pinning tier: projects with unfinished tasks today come first,
 * followed by projects with overdue unfinished tasks, and finally all remaining projects.
 */
export function projectPinTier(
  projectId: string,
  todayIds: ReadonlySet<string>,
  overdueIds: ReadonlySet<string>,
): ProjectPinTier {
  if (todayIds.has(projectId)) return "today";
  if (overdueIds.has(projectId)) return "overdue";
  return "other";
}

/**
 * Stably partitions projects into three tiers: `today` -> `overdue` -> `other`,
 * preserving relative order within each tier.
 */
export function orderProjectsForToday(
  projects: Project[],
  todayIds: ReadonlySet<string>,
  overdueIds: ReadonlySet<string>,
  enabled: boolean,
): Project[] {
  if (!enabled || (!todayIds.size && !overdueIds.size)) return projects;
  const today: Project[] = [];
  const overdue: Project[] = [];
  const rest: Project[] = [];
  for (const project of projects) {
    const tier = projectPinTier(project.id, todayIds, overdueIds);
    if (tier === "today") today.push(project);
    else if (tier === "overdue") overdue.push(project);
    else rest.push(project);
  }
  const nonEmptyTiers = Number(today.length > 0) + Number(overdue.length > 0) + Number(rest.length > 0);
  return nonEmptyTiers > 1 ? [...today, ...overdue, ...rest] : projects;
}

/**
 * Reorders `projects` by placing `movingId` before or after `targetId`.
 * When `pinEnabled` is true, moves are restricted to the same tier (`today`, `overdue`, or `other`)
 * so the dragged project stays where dropped instead of snapping back across a tier boundary.
 */
export function reorderProjects(
  projects: Project[],
  movingId: string,
  targetId: string,
  after: boolean,
  todayIds: ReadonlySet<string>,
  overdueIds: ReadonlySet<string>,
  pinEnabled: boolean,
): Project[] | null {
  if (movingId === targetId) return null;
  const moving = projects.find(project => project.id === movingId);
  const target = projects.find(project => project.id === targetId);
  if (!moving || !target) return null;
  if (
    pinEnabled
    && projectPinTier(movingId, todayIds, overdueIds) !== projectPinTier(targetId, todayIds, overdueIds)
  ) {
    return null;
  }
  const remaining = projects.filter(project => project.id !== movingId);
  const targetIndex = remaining.findIndex(project => project.id === targetId);
  if (targetIndex < 0) return null;
  const insertionIndex = targetIndex + (after ? 1 : 0);
  return [...remaining.slice(0, insertionIndex), moving, ...remaining.slice(insertionIndex)];
}
