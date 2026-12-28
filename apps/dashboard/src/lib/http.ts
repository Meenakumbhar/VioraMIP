/**
 * The one place the dashboard talks to the API (blueprint 05 §3).
 * Someone who signed in uses the real API at same-origin /api/v1. A demo persona from the login page uses made-up data in
 * this browser instead, for that tab only. VITE_API_MOCKING=false leaves the demo out of the build altogether.
 */
export const MOCKING = import.meta.env.VITE_API_MOCKING !== "false";
const BASE = "/api/v1";
/** Which demo persona this tab is, if any. Per tab, so a client and a staff persona can sit side by side. */
export const DEMO_SESSION = "viora.demo.session";
export const inDemo = () => MOCKING && !!sessionStorage.getItem(DEMO_SESSION);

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

export async function http<T>(method: "GET" | "POST" | "PATCH", path: string, body?: unknown): Promise<T> {
  if (MOCKING && (inDemo() || path === "/auth/login")) {
    const { handle, HttpError } = await import("../mocks/handlers.ts");
    await new Promise((r) => setTimeout(r, 150 + Math.random() * 300));
    try {
      return structuredClone(handle(method, path, body)) as T;
    } catch (e) {
      if (e instanceof HttpError) throw new ApiError(e.status, e.code, e.message, e.fields);
      throw e;
    }
  }
  const res = await fetch(BASE + path, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  }).catch(() => null);
  if (!res) throw new ApiError(0, "offline", "The server isn't answering. Try again in a minute.");
  if (res.status === 204) return null as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? "error", data?.error?.message ?? "Something went wrong.", data?.error?.fields);
  return data as T;
}

/** Two-step upload contract (blueprint 07 §4.4): request a URL, PUT the bytes, mark complete. */
export async function uploadFile(file: File, purpose: "brief_asset" | "proof" | "deliverable" | "attachment", jobId?: string) {
  const up = await http<{ uploadId: string; uploadUrl: string; headers: Record<string, string> }>("POST", "/uploads", { fileName: file.name, mimeType: file.type, sizeBytes: file.size, purpose, jobId });
  if (!inDemo()) await fetch(up.uploadUrl, { method: "PUT", headers: up.headers, body: file });
  return up.uploadId;
}

/** Download a file. Demo: produces a small placeholder file with the right name. */
export async function downloadFile(fileId: string) {
  if (!inDemo()) {
    location.assign(`${BASE}/files/${fileId}/download`);
    return;
  }
  const { name } = await http<{ name: string }>("GET", `/files/${fileId}/download`);
  const url = URL.createObjectURL(new Blob([`Viora demo placeholder for "${name}". Real files arrive with the backend.\n`], { type: "text/plain" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${name}.demo.txt` });
  a.click();
  URL.revokeObjectURL(url);
}
