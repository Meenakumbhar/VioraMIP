/** The demo: the studio's real rules, run on made-up data in this browser. Only signing in and starting over are its own. */
import { audit, canSignIn, configure, HttpError, run, toMe } from "@viora/studio";
import { DEMO_SESSION } from "../lib/http.ts";
import { loadDb, resetDb, saveDb } from "./db.ts";
import { pagePreview } from "./pages.ts";

export { asStudio, HttpError } from "@viora/studio";
configure({ preview: pagePreview });

function login(body: { email?: unknown; password?: unknown } | undefined) {
  const db = loadDb();
  const u = db.users.find((x) => x.email.toLowerCase() === String(body?.email ?? "").trim().toLowerCase() && canSignIn(db, x));
  if (!u || !body?.password) throw new HttpError(401, "invalid_credentials", "That email and password don't match a demo account.");
  if (u.invitedAt) audit(db, u, "accepted the invite", u.orgId);
  delete u.invitedAt; // signing in accepts the invite
  sessionStorage.setItem(DEMO_SESSION, u.id);
  saveDb(db);
  return { user: toMe(db, u) };
}

/** Handle one request against the demo data. Changes are kept only if they were allowed. */
export function handle(method: string, url: string, body: unknown): unknown {
  if (method === "POST" && url === "/auth/login") return login(body as Parameters<typeof login>[0]);
  if (method === "POST" && url === "/demo/reset") return void resetDb();
  const db = loadDb();
  db.viewer = sessionStorage.getItem(DEMO_SESSION) ?? undefined;
  const result = run(db, method, url, body);
  delete db.viewer;
  if (method !== "GET") saveDb(db);
  return result;
}
