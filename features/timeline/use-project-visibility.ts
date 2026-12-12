import {useEffect, useMemo, useState} from "react";
import {projectFilterKey, toggleAllHidden, visibleProjectMap} from "@/lib/domain/project-visibility";
import type {Project} from "@/lib/domain/project-archive";

const legacyKey = "squitle-mobile-hidden-projects";

function readFilter(documentId: string) {
  const hidden = new Set<string>();
  let legacy = false;
  try {
    if (documentId) {
      const scoped = localStorage.getItem(projectFilterKey(documentId));
      const raw = scoped ?? localStorage.getItem(legacyKey);
      legacy = scoped === null && raw !== null;
      const ids: unknown = JSON.parse(raw ?? "[]");
      if (Array.isArray(ids)) for (const id of ids) if (typeof id === "string") hidden.add(id);
    }
  } catch { /* Local storage can be unavailable. */ }
  return {documentId, hidden, legacy};
}

export function useProjectVisibility(documentId: string, projects: Project[]) {
  const [saved, setSaved] = useState(() => readFilter(documentId));
  if (saved.documentId !== documentId) setSaved(readFilter(documentId));
  useEffect(() => {
    if (!saved.legacy) return;
    try {
      localStorage.setItem(projectFilterKey(saved.documentId), JSON.stringify([...saved.hidden]));
      localStorage.removeItem(legacyKey);
    } catch { /* Keep the session choice. */ }
  }, [saved]);
  const visible = useMemo(() => visibleProjectMap(projects, saved.hidden), [projects, saved.hidden]);
  const save = (hidden: Set<string>) => {
    setSaved({documentId, hidden, legacy:false});
    try {localStorage.setItem(projectFilterKey(documentId), JSON.stringify([...hidden]));} catch { /* Keep the session choice. */ }
  };
  const toggle = (id: string) => {
    const next = new Set(saved.hidden);
    if (next.has(id)) next.delete(id); else next.add(id);
    save(next);
  };
  return {visible, toggle, toggleAll: () => save(toggleAllHidden(projects, saved.hidden)), hiddenCount: projects.length - visible.size};
}
