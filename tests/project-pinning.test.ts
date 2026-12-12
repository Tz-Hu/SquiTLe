import test from "node:test";
import assert from "node:assert/strict";
import {
  orderProjectsForToday,
  projectPinTier,
  projectsWithOverdueTasks,
  projectsWithTodayTasks,
  reorderProjects,
} from "../lib/domain/project-pinning.ts";
import type {Project} from "../lib/domain/project-archive.ts";
import type {Task} from "../lib/domain/schedule.ts";

const makeProject = (id: string): Project => ({id, name: id, color: "#4C7EF3"});
const makeTask = (id: string, projectId: string, start: string, end: string, extra: Partial<Task> = {}): Task => ({
  id,
  title: id,
  projectIds: [projectId],
  order: {},
  type: "工程",
  start,
  end,
  done: false,
  ...extra,
});

test("projectsWithTodayTasks includes unfinished tasks covering today and excludes completed or out-of-range tasks", () => {
  const today = "2026-12-10";
  const tasks: Task[] = [
    makeTask("past", "p1", "2026-12-01", "2026-12-09"),
    makeTask("done-today", "p1", "2026-12-09", "2026-12-11", {done: true}),
    makeTask("active-span", "p2", "2026-12-08", "2026-12-12"),
    makeTask("future", "p3", "2026-12-11", "2026-12-15"),
    makeTask("single-day", "p4", "2026-12-10", "2026-12-10"),
  ];
  assert.deepEqual([...projectsWithTodayTasks(tasks, today)].sort(), ["p2", "p4"]);
});

test("projectsWithTodayTasks handles recurring occurrences including completed/skipped exceptions", () => {
  const today = "2026-12-10"; // Thursday
  const tasks: Task[] = [
    makeTask("daily-active", "p1", "2026-12-08", "2026-12-08", {
      recurrence: {frequency: "daily"},
    }),
    makeTask("daily-done-today", "p2", "2026-12-08", "2026-12-08", {
      recurrence: {frequency: "daily", exceptions: {"2026-12-10": {done: true}}},
    }),
    makeTask("daily-deleted-today", "p3", "2026-12-08", "2026-12-08", {
      recurrence: {frequency: "daily", exceptions: {"2026-12-10": null}},
    }),
    makeTask("weekly-other-day", "p4", "2026-12-07", "2026-12-07", {
      recurrence: {frequency: "weekly"}, // Mondays only
    }),
  ];
  assert.deepEqual([...projectsWithTodayTasks(tasks, today)], ["p1"]);
});

test("projectsWithOverdueTasks includes unfinished tasks ending before today and missed recurring occurrences", () => {
  const today = "2026-12-10";
  const tasks: Task[] = [
    makeTask("overdue", "p1", "2026-12-01", "2026-12-09"),
    makeTask("past-done", "p2", "2026-12-01", "2026-12-09", {done: true}),
    makeTask("today-span", "p3", "2026-12-08", "2026-12-10"),
    makeTask("future", "p4", "2026-12-11", "2026-12-12"),
    makeTask("missed-recur", "p5", "2026-12-08", "2026-12-08", {
      recurrence: {frequency: "daily", exceptions: {"2026-12-08": {done: true}}},
    }),
    makeTask("all-past-done-recur", "p6", "2026-12-08", "2026-12-08", {
      recurrence: {
        frequency: "daily",
        exceptions: {
          "2026-12-08": {done: true},
          "2026-12-09": {done: true},
        },
      },
    }),
  ];
  assert.deepEqual([...projectsWithOverdueTasks(tasks, today)].sort(), ["p1", "p5"]);
});

test("orderProjectsForToday stably orders today -> overdue -> other when enabled and preserves original order when disabled", () => {
  const projects = [
    makeProject("p1"),
    makeProject("p2"),
    makeProject("p3"),
    makeProject("p4"),
    makeProject("p5"),
    makeProject("p6"),
  ];
  // p4 has both today and overdue -> belongs to today tier (no duplicate).
  const todayIds = new Set(["p2", "p4"]);
  const overdueIds = new Set(["p3", "p4", "p6"]);

  assert.equal(projectPinTier("p4", todayIds, overdueIds), "today");
  assert.equal(projectPinTier("p3", todayIds, overdueIds), "overdue");
  assert.equal(projectPinTier("p1", todayIds, overdueIds), "other");

  assert.deepEqual(
    orderProjectsForToday(projects, todayIds, overdueIds, true).map(p => p.id),
    ["p2", "p4", "p3", "p6", "p1", "p5"],
  );
  assert.deepEqual(
    orderProjectsForToday(projects, todayIds, overdueIds, false).map(p => p.id),
    ["p1", "p2", "p3", "p4", "p5", "p6"],
  );
  assert.deepEqual(
    orderProjectsForToday(projects, new Set(), overdueIds, true).map(p => p.id),
    ["p3", "p4", "p6", "p1", "p2", "p5"],
  );
  assert.deepEqual(
    orderProjectsForToday(projects, new Set(), new Set(), true).map(p => p.id),
    ["p1", "p2", "p3", "p4", "p5", "p6"],
  );
});

test("reorderProjects restricts cross-tier moves when pinning is enabled and allows any move when disabled", () => {
  const projects = [
    makeProject("p1"),
    makeProject("p2"),
    makeProject("p3"),
    makeProject("p4"),
    makeProject("p5"),
    makeProject("p6"),
  ];
  const todayIds = new Set(["p2", "p4"]);
  const overdueIds = new Set(["p3", "p6"]);

  // Within today tier: move p4 before p2.
  const movedToday = reorderProjects(projects, "p4", "p2", false, todayIds, overdueIds, true);
  assert.deepEqual(
    orderProjectsForToday(movedToday!, todayIds, overdueIds, true).map(p => p.id),
    ["p4", "p2", "p3", "p6", "p1", "p5"],
  );

  // Within overdue tier: move p6 before p3.
  const movedOverdue = reorderProjects(projects, "p6", "p3", false, todayIds, overdueIds, true);
  assert.deepEqual(
    orderProjectsForToday(movedOverdue!, todayIds, overdueIds, true).map(p => p.id),
    ["p2", "p4", "p6", "p3", "p1", "p5"],
  );

  // Cross-tier while enabled: rejected (today <-> overdue, overdue <-> other, today <-> other).
  assert.equal(reorderProjects(projects, "p2", "p3", true, todayIds, overdueIds, true), null);
  assert.equal(reorderProjects(projects, "p3", "p1", true, todayIds, overdueIds, true), null);
  assert.equal(reorderProjects(projects, "p2", "p5", true, todayIds, overdueIds, true), null);

  // Cross-tier while disabled: allowed.
  const movedFreely = reorderProjects(projects, "p2", "p3", true, todayIds, overdueIds, false);
  assert.deepEqual(movedFreely?.map(p => p.id), ["p1", "p3", "p2", "p4", "p5", "p6"]);
});
