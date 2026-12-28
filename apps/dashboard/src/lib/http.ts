import type { FileKind, OpenUpload } from "@viora/contracts";
import { useSyncExternalStore } from "react";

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

let sending: { name: string; percent: number } | null = null;
const watchers = new Set<() => void>();
const report = (s: typeof sending) => {
  sending = s;
  for (const w of watchers) w();
};
const stay = (e: Event) => e.preventDefault(); // the browser asks before closing the page
/** The file being uploaded right now, for any screen that wants to show it. */
export const useSending = () =>
  useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => watchers.delete(w);
    },
    () => sending,
  );

async function sendPart(url: string, part: Blob) {
  for (let tries = 1; ; tries++) {
    const res = await fetch(url, { method: "PUT", body: part }).catch(() => null);
    if (res?.ok) return;
    if (tries === 4) throw new ApiError(0, "upload_failed", "The upload was interrupted. Check your connection, then try again.");
    await new Promise((r) => setTimeout(r, 1000 * 2 ** tries));
  }
}

/** Sends a file straight to storage, in parts, so a dropped connection repeats only one part. Returns the id to use it by. */
export async function uploadFile(file: File, purpose: FileKind, jobId?: string) {
  const up = await http<OpenUpload>("POST", "/uploads", { fileName: file.name, mimeType: file.type, sizeBytes: file.size, purpose, jobId });
  if (inDemo()) return up.uploadId;
  report({ name: file.name, percent: 0 });
  addEventListener("beforeunload", stay);
  try {
    let next = 0;
    let done = 0;
    const lane = async () => {
      while (next < up.urls.length) {
        const i = next++;
        await sendPart(up.urls[i]!, file.slice(i * up.partSize, (i + 1) * up.partSize));
        report({ name: file.name, percent: Math.round((++done / up.urls.length) * 100) });
      }
    };
    await Promise.all([lane(), lane(), lane()]);
    await http("POST", `/uploads/${up.uploadId}/stored`, { multipart: up.multipart });
    return up.uploadId;
  } finally {
    removeEventListener("beforeunload", stay);
    report(null);
  }
}

/** Download a file. Demo: produces a small placeholder file with the right name. */
export async function downloadFile(fileId: string) {
  try {
    const { name, url } = await http<{ name: string; url?: string }>("GET", `/files/${fileId}/download`);
    if (url) return location.assign(url); // storage sends it as a download, so this page stays open
    const demo = URL.createObjectURL(new Blob([`Viora demo placeholder for "${name}".\n`], { type: "text/plain" }));
    Object.assign(document.createElement("a"), { href: demo, download: `${name}.demo.txt` }).click();
    URL.revokeObjectURL(demo);
  } catch (e) {
    alert(e instanceof ApiError ? e.message : "The download didn't start. Try again.");
  }
}
