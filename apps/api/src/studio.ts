/**
 * The real studio. Loads the lists from Postgres, runs the shared rules (packages/studio) on them, and saves what changed.
 * Changes run one at a time in a transaction, so a refused change leaves nothing behind and two people can't undo each other's work.
 */
import { randomUUID } from "node:crypto";
import { canSignIn, configure, DEFAULT_SETTINGS, HttpError, isTimeZone, run, summary, type Db, type DbOrg, type DbUser } from "@viora/studio";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Pool, PoolClient } from "pg";
import type { Auth } from "./auth.ts";
import { Refused } from "./http.ts";
import { inviteMail, type Send } from "./mail.ts";

type Sql = Pick<PoolClient, "query">;
type Row = Record<string, unknown>;
type Lists = Omit<Db, "viewer" | "settings" | "users" | "orgs" | "notifications" | "seq">;
type List = keyof Lists | "users" | "orgs" | "notifications";

interface Table {
  name: string;
  /** The item as database columns. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  row: (item: any, db: Db) => Row;
  /** Extra columns for a new row. */
  added?: () => Row;
  newestFirst?: true;
}
const json = (v: unknown) => JSON.stringify(v);
const ofJob = (name: string, more: Partial<Table> = {}): Table => ({ name, row: (x) => ({ id: x.id, jobId: x.jobId ?? null, data: json(x) }), ...more });
const unnamed = (name: string): Table => ({ name, row: (x) => ({ jobId: x.jobId, data: json(x) }), added: () => ({ id: randomUUID() }) });
/** In the order they are saved, because later ones refer to earlier ones. */
const TABLES: Record<List, Table> = {
  orgs: { name: "clients", row: ({ agreement, archivedAt, ...o }: DbOrg) => ({ ...o, agreement: json(agreement), archivedAt: archivedAt ?? null }) },
  users: {
    name: "users",
    row: (u: DbUser) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, invitedAt: u.invitedAt ?? null, clientId: u.orgId ?? null, timeZone: u.timeZone, emailOn: u.notificationPrefs.email }),
    added: () => ({ timeZone: null, emailVerified: false, createdAt: new Date(), updatedAt: new Date() }), // the time zone comes from their browser when they sign in
  },
  audit: { name: "audit_log", row: ({ id, at, byId, text, orgId = null, settings = false }) => ({ id, at, byId, text, orgId, settings }), newestFirst: true },
  jobs: { name: "jobs", row: (j) => ({ id: j.id, number: j.number, clientId: j.organisation.id, data: json(j) }), newestFirst: true },
  files: ofJob("files"),
  proofs: ofJob("proofs"),
  comments: { name: "comments", row: (c, db) => ({ id: c.id, jobId: db.proofs.find((p) => p.id === c.proofId)!.jobId, data: json(c) }) },
  messages: ofJob("messages"),
  activity: ofJob("activity", { newestFirst: true }),
  stages: unnamed("stages"),
  dueChanges: unnamed("due_changes"),
  uploads: { name: "uploads", row: (u) => ({ id: u.id, userId: u.byId, data: json(u) }) },
  notifications: { name: "notifications", row: ({ userId, ...n }) => ({ id: n.id, userId, data: json({ userId, ...n }) }), newestFirst: true },
};
const KEYS = Object.keys(TABLES) as List[];
const NONE = (): Lists => ({ audit: [], jobs: [], files: [], proofs: [], comments: [], messages: [], activity: [], stages: [], dueChanges: [], uploads: [] });

const all = (from: string, order: string, what = "data") => `coalesce((select jsonb_agg(${what} order by ${order}) from ${from}), '[]')`;
/** One statement, so everything in it is from the same moment. `$2` is the version of the lists we already have, or null to leave them out. */
const LOAD = `select s.rev::int, s.data as settings,
  ${all("users u", `"createdAt", id`, "to_jsonb(u)")} as users,
  ${all("clients c", `"createdAt", id`, "to_jsonb(c)")} as orgs,
  ${all(`(select * from notifications where "userId" = $1 order by seq desc limit 100) n`, "seq desc")} as notifications,
  case when s.rev <> $2::bigint then jsonb_build_object(${KEYS.filter((k) => k in NONE()).map((k) => `'${k}', ${all(`${TABLES[k].name} t`, `seq${TABLES[k].newestFirst ? " desc" : ""}`, k === "audit" ? "to_jsonb(t)" : "data")}`).join(", ")}) end as lists
  from studio s`;

const iso = (v: string) => new Date(v).toISOString();
const toUser = (u: Row & { timeZone: string | null }): DbUser =>
  ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, ...(u.invitedAt ? { invitedAt: iso(u.invitedAt as string) } : {}), ...(u.clientId ? { orgId: u.clientId } : {}), timeZone: u.timeZone ?? "America/New_York", notificationPrefs: { email: u.emailOn } }) as DbUser;
const toOrg = ({ createdAt, archivedAt, ...o }: Row) => ({ ...o, createdAt: iso(createdAt as string), ...(archivedAt ? { archivedAt: iso(archivedAt as string) } : {}) }) as DbOrg;

export function studio({ pool, auth, send, appURL, uploads }: { pool: Pool; auth: Auth; send: Send; appURL: string; uploads: boolean }) {
  configure({ uploads });
  const app = new Hono();
  /**
   * ponytail: every job is held in memory and read again only after a change. Good for a few thousand jobs on one server.
   * Beyond that, load only what each route needs. After editing the database by hand, run `update studio set rev = rev + 1`.
   */
  let cache: { rev: number; lists: Lists } | undefined;

  async function load(sql: Sql, viewer: string, light: boolean): Promise<Db> {
    const have = cache; // another request may replace it while this one waits
    const { rows } = await sql.query(LOAD, [viewer, light ? null : (have?.rev ?? -1)]);
    const r = rows[0];
    if (!r) throw new Error("The studio table is empty. Run the migrate command.");
    const users: DbUser[] = r.users.map(toUser);
    const orgs: DbOrg[] = r.orgs.map(toOrg);
    let lists = light ? NONE() : have?.lists;
    if (r.lists) {
      const fresh: Lists = r.lists;
      fresh.audit = r.lists.audit.map(({ id, at, byId, text, orgId, settings }: Row) => ({ id, at: iso(at as string), byId, text, ...(orgId ? { orgId } : {}), ...(settings ? { settings } : {}) }));
      // Jobs show people and clients by their current names
      const person = new Map(users.map((u) => [u.id, summary(u)]));
      const client = new Map(orgs.map((o) => [o.id, { id: o.id, name: o.name }]));
      for (const j of fresh.jobs) {
        j.organisation = client.get(j.organisation.id)!;
        if (j.assignee) j.assignee = person.get(j.assignee.id)!;
        if (j.proofreader) j.proofreader = person.get(j.proofreader.id)!;
      }
      cache = { rev: r.rev, lists: fresh };
      lists = fresh;
    }
    const seq = Math.max(0, ...lists!.jobs.map((j) => Number(j.number.slice(4))));
    return { ...lists!, viewer, settings: { ...DEFAULT_SETTINGS, ...r.settings }, users, orgs, notifications: r.notifications, seq };
  }

  const rowsOf = (db: Db) => new Map(KEYS.map((k) => [k, new Map((db[k] as object[]).map((x) => [x, TABLES[k].row(x, db)]))]));

  async function save(sql: Sql, before: ReturnType<typeof rowsOf>, settingsBefore: string, db: Db) {
    const after = rowsOf(db);
    let changed = json(db.settings) !== settingsBefore;
    for (const k of KEYS) {
      const { name, added, newestFirst } = TABLES[k];
      const [old, now] = [before.get(k)!, [...after.get(k)!]];
      for (const [item, row] of newestFirst ? now.reverse() : now) {
        const was = old.get(item);
        old.delete(item);
        const cols = Object.entries(was ? row : { ...row, ...added?.() }).filter(([c, v]) => !was || v !== was[c]);
        if (!cols.length) continue;
        if (k !== "notifications") changed = true;
        const names = cols.map(([c]) => `"${c}"`);
        const values = cols.map(([, v]) => v);
        if (was) await sql.query(`update ${name} set ${names.map((c, i) => `${c} = $${i + 1}`).join(", ")} where id = $${values.length + 1}`, [...values, row.id]);
        else await sql.query(`insert into ${name} (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")})`, values);
      }
      for (const gone of old.values()) {
        changed = true;
        await sql.query(`delete from ${name} where id = $1`, [gone.id]);
      }
    }
    if (changed) await sql.query("update studio set rev = rev + 1, data = $1", [json(db.settings)]);
    // Whoever has no access any more is signed out everywhere
    const out = changed ? db.users.filter((u) => !canSignIn(db, u)).map((u) => u.id) : [];
    if (out.length) await sql.query(`delete from sessions where "userId" = any($1)`, [out]);
  }

  /** All or nothing, including the log entry. */
  async function change(viewer: string, light: boolean, act: (db: Db) => unknown) {
    const sql = await pool.connect();
    try {
      await sql.query("begin");
      await sql.query("select pg_advisory_xact_lock(1)"); // one change at a time
      const loaded = await load(sql, viewer, light);
      const db = structuredClone(loaded); // the copy in memory is shared with everyone who is only reading
      const invited = new Map(db.users.map((u) => [u.id, u.invitedAt]));
      const [before, settings] = [rowsOf(db), json(db.settings)];
      const result = act(db);
      await save(sql, before, settings, db);
      await sql.query("commit");
      return { db, result, invites: db.users.filter((u) => u.invitedAt && u.active && u.invitedAt !== invited.get(u.id)) };
    } catch (e) {
      await sql.query("rollback");
      throw e;
    } finally {
      sql.release();
    }
  }

  /** After saving, so a mail problem never loses the person. */
  async function invite(db: Db, p: DbUser) {
    try {
      await send(inviteMail(p, db.users.find((u) => u.id === db.viewer)!.name, `${appURL}/login`, db.orgs.find((o) => o.id === p.orgId)?.name));
      return true;
    } catch (e) {
      console.error("Invitation email failed:", e instanceof Error ? e.message : e);
      return false;
    }
  }

  app.use(bodyLimit({ maxSize: 256 * 1024 }));
  app.all("*", async (c) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) throw new Refused(401, "unauthenticated", "Please sign in.");
    const viewer = session.user.id;
    const { pathname, search, searchParams } = new URL(c.req.url);
    const path = pathname.slice("/api/v1".length);
    const light = /^\/(auth\/session|me|notifications)(\/|$)/.test(path); // asked for often, and needs no jobs
    const { method } = c.req;
    try {
      if (method === "GET") {
        const tz = path === "/auth/session" && searchParams.get("tz");
        if (tz && isTimeZone(tz)) await pool.query(`update users set "timeZone" = $2 where id = $1 and "timeZone" is null`, [viewer, tz]);
        return c.json(run(await load(pool, viewer, light), method, path + search, undefined) as object);
      }
      // Postgres can't store these characters, and nobody types them
      const body = JSON.parse((await c.req.text()) || "{}", (_, v) => (typeof v === "string" ? v.replaceAll("\0", "").toWellFormed() : v));
      const { db, result, invites } = await change(viewer, light, (db) => run(db, method, path + search, body));
      if (result === null || result === undefined) return c.body(null, 204);
      const sent = await Promise.all(invites.map((p) => invite(db, p)));
      return c.json({ ...(result as object), ...(sent.length ? { emailed: sent.every(Boolean) } : {}) });
    } catch (e) {
      if (e instanceof HttpError) throw new Refused(e.status as 400, e.code, e.message, e.fields);
      if (e instanceof SyntaxError) throw new Refused(400, "bad_request", "That request couldn't be read.");
      throw e;
    }
  });
  return app;
}
