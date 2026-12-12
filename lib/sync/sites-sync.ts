import type { CloudRevision, CloudRevisionSnapshot, CloudScheduleSnapshot, CloudScheduleStore } from "./cloud-sync";
import type { ScheduleDocument } from "../persistence/persistence";

export const AUTH_TOKEN_STORAGE_KEY = "squitle-auth-token";

export type SyncAccount = {
  signedIn: true;
  email: string;
  displayName: string;
  hasPassword?: boolean;
  source?: "standalone" | "legacy_chatgpt";
};

export class SyncRequestError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function getApiBaseUrl(): string {
  let configured = "";
  try {
    configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ?? "";
  } catch {
    configured = "";
  }
  return configured ? configured.replace(/\/+$/, "") : "";
}

export function buildApiUrl(path: string, baseUrl = getApiBaseUrl()): string {
  if (/^https?:\/\//i.test(path)) return path;
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  if (!cleanBase) return path;
  return `${cleanBase}${path.startsWith("/") ? path : `/${path}`}`;
}

export function getStoredAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const token = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)?.trim();
    return token || null;
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {}
}

export async function jsonRequest<T>(
  fetcher: typeof fetch,
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<T> {
  const resolvedInput = typeof input === "string" ? buildApiUrl(input) : input;
  const token = getStoredAuthToken();
  const baseHeaders: Record<string, string> = { "content-type": "application/json" };
  if (token) baseHeaders.authorization = `Bearer ${token}`;

  const response = await fetcher(resolvedInput, {
    ...init,
    credentials: getApiBaseUrl() ? "include" : "same-origin",
    headers: { ...baseHeaders, ...(init?.headers ?? {}) },
  });
  const value = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) throw new SyncRequestError(value.error ?? "cloud_unavailable", response.status);
  return value;
}

export async function loadSyncAccount(fetcher: typeof fetch = fetch): Promise<SyncAccount | null> {
  try {
    return await jsonRequest<SyncAccount>(fetcher, "/api/sync/account");
  } catch (error) {
    if (error instanceof SyncRequestError && error.status === 401) return null;
    throw error;
  }
}

export async function updateSyncAccountDisplayName(
  displayName: string,
  fetcher: typeof fetch = fetch,
): Promise<SyncAccount> {
  return jsonRequest<SyncAccount>(fetcher, "/api/sync/account", {
    method: "PATCH",
    body: JSON.stringify({ displayName }),
  });
}

export class SitesScheduleStore implements CloudScheduleStore {
  private readonly fetcher: typeof fetch;

  constructor(fetcher: typeof fetch = fetch) {
    this.fetcher = fetcher;
  }

  async load(documentId: string): Promise<CloudScheduleSnapshot | null> {
    const value = await jsonRequest<{ snapshot: CloudScheduleSnapshot | null }>(
      this.fetcher,
      `/api/sync/document?documentId=${encodeURIComponent(documentId)}`,
    );
    return value.snapshot;
  }

  async loadRevision(documentId: string): Promise<CloudRevisionSnapshot | null> {
    const value = await jsonRequest<{ revision: CloudRevisionSnapshot | null }>(
      this.fetcher,
      `/api/sync/document?documentId=${encodeURIComponent(documentId)}&metadata=1`,
    );
    return value.revision;
  }

  async save(
    document: ScheduleDocument,
    expectedServerRevision: CloudRevision | null,
  ): Promise<CloudScheduleSnapshot> {
    if (expectedServerRevision !== null && typeof expectedServerRevision !== "number") {
      throw new SyncRequestError("invalid_revision", 400);
    }
    const value = await jsonRequest<{ snapshot: CloudScheduleSnapshot }>(
      this.fetcher,
      "/api/sync/document",
      {
        method: "PUT",
        body: JSON.stringify({ document, expectedServerRevision }),
      },
    );
    return value.snapshot;
  }
}

export type CloudTimelineEntry = { documentId: string; title: string; updatedAt: string };
export async function loadCloudTimelines(fetcher: typeof fetch = fetch) {
  return (await jsonRequest<{ timelines: CloudTimelineEntry[] }>(fetcher, "/api/sync/timelines")).timelines;
}
export async function renameCloudTimeline(documentId: string, title: string, fetcher: typeof fetch = fetch) {
  return jsonRequest<{ timeline: CloudTimelineEntry }>(fetcher, "/api/sync/timelines", {
    method: "PATCH",
    body: JSON.stringify({ documentId, title }),
  });
}
export async function deleteCloudTimeline(documentId: string, fetcher: typeof fetch = fetch) {
  return jsonRequest<{ deleted: true }>(fetcher, "/api/sync/timelines", {
    method: "DELETE",
    body: JSON.stringify({ documentId }),
  });
}
