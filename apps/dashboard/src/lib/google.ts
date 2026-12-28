/** Signing in with Google, through the API (apps/api). */
import { DEMO_SESSION, inDemo } from "./http.ts";

export const inviteNote = () => (inDemo() ? "Demo: no real email is sent. Sign in with Google to invite real people." : "They get an email with a link, and sign in with Google using this address.");

const post = (path: string, body: object) => fetch(`/api/auth/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const googleReady = () =>
  fetch("/api/auth/ok")
    .then((r) => r.json())
    .then((d) => d?.ok === true)
    .catch(() => false);

/** Leaves for Google. People come back to the overview (or to /login?error=… if they're refused). */
export async function startGoogle() {
  const res = await post("sign-in/social", { provider: "google", callbackURL: "/", errorCallbackURL: "/login" });
  const data = (await res.json().catch(() => null)) as { url?: string } | null;
  if (!res.ok || !data?.url) throw new Error("Google sign-in isn't answering. Try again in a minute.");
  sessionStorage.removeItem(DEMO_SESSION);
  location.assign(data.url);
}

export const endGoogle = () => post("sign-out", {}).catch(() => null);

export const googleError = (code: string) =>
  ({
    not_invited: "That Google account hasn't been invited. Ask your Viora contact for an invite, or choose another account.",
    access_removed: "Your access has been removed. Contact Viora if you think that's a mistake.",
    email_not_verified: "Google hasn't verified that email address yet. Verify it with Google, then try again.",
    access_denied: "Google sign-in was cancelled.",
  })[code] ?? "Google sign-in didn't finish. Try again.";
