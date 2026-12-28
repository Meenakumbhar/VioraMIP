/** Answers a request as the API would: the studio's real rules, run on the made-up studio in world.ts. */
import { audit, canSignIn, HttpError, run } from "@viora/studio";
import { loadDb, saveDb } from "./world.ts";

/** Who is signed in. */
export const viewer: { id?: string } = {};

export function signIn(name: string) {
  const db = loadDb();
  const u = db.users.find((x) => x.email === `${name.toLowerCase()}@example.test` && canSignIn(db, x));
  if (!u) throw new HttpError(401, "refused", "They can't sign in.");
  if (u.invitedAt) audit(db, u, "accepted the invite", u.orgId);
  delete u.invitedAt; // signing in accepts the invite
  viewer.id = u.id;
  saveDb(db);
}

/** Changes are kept only if they were allowed. */
export function handle(method: string, url: string, body?: unknown): unknown {
  const db = loadDb();
  db.viewer = viewer.id;
  const result = run(db, method, url, body);
  delete db.viewer;
  if (method !== "GET") saveDb(db);
  return result;
}
