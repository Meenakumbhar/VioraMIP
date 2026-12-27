/**
 * The real side of the dashboard: signing in with Google, the team and the clients. These go through the API
 * (apps/api) and the database, while jobs, files and messages still run on demo data in the browser.
 */
import { Directory } from "@viora/contracts";
import { ApiError, MOCKING } from "./http.ts";

/** Made-up people and clients have these ids; real ones never do. */
export const isDemo = (id: string) => /^(usr|org)_/.test(id);
const KEY = "viora.real"; // per tab, like the demo session: who is really signed in
export const realMe = () => sessionStorage.getItem(KEY);
export const setRealMe = (id: string | null) => (id ? sessionStorage.setItem(KEY, id) : sessionStorage.removeItem(KEY));

/** Demo sign-ins only pretend to invite. */
export const sendsEmail = () => !MOCKING || !!realMe();
export const inviteNote = () => (sendsEmail() ? "They get an email with a link, and sign in with Google using this address." : "Demo: no real email is sent. Sign in with Google to invite real people.");

const post = (path: string, body: object) => fetch(`/api/auth/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const googleReady = () =>
  fetch("/api/auth/ok")
    .then((r) => r.json())
    .then((d) => d?.ok === true)
    .catch(() => false);

/** Leaves for Google. People come back to /login?google=1 (or to /login?error=… if they're refused). */
export async function startGoogle() {
  const res = await post("sign-in/social", { provider: "google", callbackURL: MOCKING ? "/login?google=1" : "/", errorCallbackURL: "/login" });
  const data = (await res.json().catch(() => null)) as { url?: string } | null;
  if (!res.ok || !data?.url) throw new Error("Google sign-in isn't answering. Try again in a minute.");
  location.assign(data.url);
}

async function api(method: string, path: string, body?: unknown): Promise<unknown> {
  const res = await fetch(`/api/v1${path}`, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as { error?: { code: string; message: string; fields?: Record<string, string> } } | null;
  if (!res?.ok || !data) throw new ApiError(res?.status ?? 0, data?.error?.code ?? "error", data?.error?.message ?? "The server isn't answering. Try again in a minute.", data?.error?.fields);
  return data;
}
/** Null when nobody is signed in, or when their access was removed. */
export const directory = () =>
  api("GET", "/directory").then(Directory.parse, (e) => {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  });
export const changeReal = (method: "POST" | "PATCH", path: string, body: unknown) => api(method, path, body) as Promise<{ id: string; emailed: boolean }>;
export const endGoogle = () => post("sign-out", {}).catch(() => null);

export const googleError = (code: string) =>
  ({
    not_invited: "That Google account hasn't been invited. Ask your Viora contact for an invite, or choose another account.",
    access_removed: "Your access has been removed. Contact Viora if you think that's a mistake.",
    email_not_verified: "Google hasn't verified that email address yet. Verify it with Google, then try again.",
    access_denied: "Google sign-in was cancelled.",
  })[code] ?? "Google sign-in didn't finish. Try again.";
