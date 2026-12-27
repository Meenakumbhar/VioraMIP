/**
 * The one place the dashboard talks to the API (blueprint 05 §3).
 * VITE_API_MOCKING !== "false" (the default, for the investor demo) → in-browser mock API, with realistic latency.
 * VITE_API_MOCKING=false → real fetch to same-origin /api/v1 with cookies + CSRF header; the mock code is then
 * never loaded (dynamic import behind a build-time constant, so it is dropped from the bundle).
 */
export const MOCKING = import.meta.env.VITE_API_MOCKING !== "false";
const BASE = "/api/v1";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

let csrfToken = "";
export const setCsrfToken = (t: string) => (csrfToken = t);

export async function http<T>(method: "GET" | "POST" | "PATCH", path: string, body?: unknown, dryRun = false): Promise<T> {
  if (MOCKING) {
    const { handle, HttpError } = await import("../mocks/handlers.ts");
    await new Promise((r) => setTimeout(r, 150 + Math.random() * 300));
    try {
      return structuredClone(handle(method, path, body, dryRun)) as T;
    } catch (e) {
      if (e instanceof HttpError) throw new ApiError(e.status, e.code, e.message, e.fields);
      throw e;
    }
  }
  const res = await fetch(BASE + path, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(method !== "GET" ? { "X-CSRF-Token": csrfToken } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (res.status === 204) return null as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? "error", data?.error?.message ?? "Something went wrong.", data?.error?.fields);
  return data as T;
}

/** Two-step upload contract (blueprint 07 §4.4): request a URL, PUT the bytes, mark complete. */
export async function uploadFile(file: File, purpose: "brief_asset" | "proof" | "deliverable" | "attachment", jobId?: string) {
  const up = await http<{ uploadId: string; uploadUrl: string; headers: Record<string, string> }>("POST", "/uploads", { fileName: file.name, mimeType: file.type, sizeBytes: file.size, purpose, jobId });
  if (!MOCKING) await fetch(up.uploadUrl, { method: "PUT", headers: up.headers, body: file });
  return up.uploadId;
}

/** Download a file. Demo: produces a small placeholder file with the right name. */
export async function downloadFile(fileId: string) {
  if (!MOCKING) {
    location.assign(`${BASE}/files/${fileId}/download`);
    return;
  }
  const { name } = await http<{ name: string }>("GET", `/files/${fileId}/download`);
  const url = URL.createObjectURL(new Blob([`Viora demo placeholder for "${name}". Real files arrive with the backend.\n`], { type: "text/plain" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${name}.demo.txt` });
  a.click();
  URL.revokeObjectURL(url);
}
