/** Real people and clients: who may sign in, with which role, and for which client (docs/blueprint/09 §2). */
import { randomUUID } from "node:crypto";
import { can, clientChanges, ClientPatch, ContactPatch, Invite, NewClient, TeamInvite, TeamPatch, type ClientDetailsAndTerms, type Directory, type Permission, type Role } from "@viora/contracts";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Pool, PoolClient } from "pg";
import type { z } from "zod";
import type { Auth } from "./auth.ts";
import { inviteMail, type Send } from "./mail.ts";

class Refused extends HTTPException {
  constructor(status: ContentfulStatusCode, code: string, message: string, fields?: Record<string, string>) {
    super(status, { res: Response.json({ error: { code, message, ...(fields ? { fields } : {}) } }, { status }) });
  }
}
interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  invitedAt: Date | null;
  clientId: string | null;
}
type Client = ClientDetailsAndTerms & { id: string; createdAt: Date; archivedAt: Date | null };
type Db = Pick<PoolClient, "query">;

const senior = (r: Role) => r === "owner" || r === "admin";
const need = (u: User, action: Permission, message = "You don't have access to do that.") => {
  if (!can(u.role, action)) throw new Refused(403, "forbidden", message);
};
async function body<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  const r = schema.safeParse(await c.req.json().catch(() => null));
  if (r.success) return r.data;
  const fields = Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
  throw new Refused(422, "validation_failed", [...new Set(Object.values(fields))].join(". ") + ".", fields);
}
const log = (db: Db, by: User, text: string, orgId: string | null = null) => db.query(`insert into audit_log (id, "byId", text, "orgId") values ($1, $2, $3, $4)`, [randomUUID(), by.id, text, orgId]);
/** Signs them out everywhere, at once. */
const signOut = (db: Db, where: string, id: string) => db.query(`delete from sessions where "userId" in (select id from users where ${where} = $1)`, [id]);

async function addPerson(db: Db, who: Invite, role: Role, clientId: string | null = null): Promise<User> {
  const { rows } = await db.query(
    `insert into users (id, name, email, "emailVerified", "createdAt", "updatedAt", role, active, "invitedAt", "clientId") values ($1, $2, $3, false, now(), now(), $4, true, now(), $5) on conflict (email) do nothing returning *`,
    [randomUUID(), who.name, who.email.toLowerCase(), role, clientId],
  );
  if (!rows[0]) throw new Refused(422, "validation_failed", "Someone already uses this email.", { email: "Someone already uses this email." });
  return rows[0];
}
/** Access on, access off, or the invite again: the same for contacts and the team. Returns whether to send the invite. */
async function setAccess(db: Db, by: User, p: User, { active, resendInvite }: ContactPatch) {
  if (resendInvite) {
    if (!p.active || !p.invitedAt) throw new Refused(409, "not_invited", `${p.name} isn't waiting for an invite.`);
    await log(db, by, `sent ${p.name} the invite again`, p.clientId);
  }
  const changed = active !== undefined && active !== p.active;
  if (changed) {
    await db.query("update users set active = $2 where id = $1", [p.id, active]);
    if (!active) await signOut(db, "id", p.id);
    await log(db, by, `${active ? "gave access back to" : "removed access for"} ${p.name}`, p.clientId);
  }
  const invite = Boolean(resendInvite || (changed && active && p.invitedAt));
  if (invite) await db.query(`update users set "invitedAt" = now() where id = $1`, [p.id]);
  return invite;
}
async function getClient(db: Db, id: string, archivedToo = false): Promise<Client> {
  const { rows } = await db.query("select * from clients where id = $1 for update", [id]);
  if (!rows[0]) throw new Refused(404, "not_found", "Client not found.");
  if (rows[0].archivedAt && !archivedToo) throw new Refused(409, "archived", "This client is archived. Restore it first.");
  return rows[0];
}
const nameTaken = (e: unknown) => {
  if ((e as { constraint?: string }).constraint !== "clients_name") throw e;
  return new Refused(422, "validation_failed", "There is already a client with this name.", { name: "There is already a client with this name." });
};

export function people(pool: Pool, auth: Auth, send: Send, appURL: string) {
  const app = new Hono();

  /** Checked against the database every time, so losing access works at once. */
  async function me(c: Context): Promise<User> {
    const s = await auth.api.getSession({ headers: c.req.raw.headers });
    const { rows } = s ? await pool.query(`select u.* from users u left join clients c on c.id = u."clientId" where u.id = $1 and u.active and c."archivedAt" is null`, [s.user.id]) : { rows: [] };
    if (!rows[0]) throw new Refused(401, "unauthenticated", "Please sign in.");
    return rows[0];
  }
  /** All or nothing, including the log entry. */
  async function change<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    const db = await pool.connect();
    try {
      await db.query("begin");
      const r = await fn(db);
      await db.query("commit");
      return r;
    } catch (e) {
      await db.query("rollback");
      throw e;
    } finally {
      db.release();
    }
  }
  /** After saving, so a mail problem never loses the person. */
  async function invite(p: User, by: User, client?: string) {
    try {
      await send(inviteMail(p, by.name, `${appURL}/login`, client));
      return true;
    } catch (e) {
      console.error("Invitation email failed:", e instanceof Error ? e.message : e);
      return false;
    }
  }

  /** Who is signed in, and the people and clients they may know about. */
  app.get("/directory", async (c) => {
    const u = await me(c);
    const all = can(u.role, "team.manage") && can(u.role, "clients.manage");
    const [users, clients, entries] = await Promise.all([
      pool.query<User>("select * from users where $1 or id = $2 order by name", [all, u.id]),
      pool.query<Client>("select * from clients where $1 or id = $2 order by name", [all, u.clientId]),
      pool.query("select * from audit_log where $1 order by at desc", [can(u.role, "log.view")]),
    ]);
    return c.json({
      me: u.id,
      people: users.rows.map(({ id, name, email, role, active, invitedAt, clientId }) => ({ id, name, email, role, active, ...(invitedAt ? { invitedAt: invitedAt.toISOString() } : {}), ...(clientId ? { orgId: clientId } : {}) })),
      clients: clients.rows.map(({ archivedAt, createdAt, agreement, ...x }) => ({
        ...x,
        // Notes about white-label work are for the studio only
        agreement: all ? agreement : { ...agreement, whiteLabelNotes: undefined },
        createdAt: createdAt.toISOString(),
        ...(archivedAt ? { archivedAt: archivedAt.toISOString() } : {}),
      })),
      log: entries.rows.map(({ id, at, byId, text, orgId }) => ({ id, at: at.toISOString(), byId, text, ...(orgId ? { orgId } : {}) })),
    } satisfies Directory);
  });

  app.post("/team/invites", async (c) => {
    const by = await me(c);
    need(by, "team.manage");
    const { role, ...who } = await body(c, TeamInvite);
    if (senior(role)) need(by, "team.manageAdmins", "Only an owner can add admins or owners.");
    const p = await change(async (db) => {
      const p = await addPerson(db, who, role);
      await log(db, by, `invited ${p.name} to the team as ${role}`);
      return p;
    });
    return c.json({ id: p.id, emailed: await invite(p, by) }, 201);
  });

  app.patch("/team/:id", async (c) => {
    const by = await me(c);
    need(by, "team.manage");
    const patch = await body(c, TeamPatch);
    const [p, mail] = await change(async (db) => {
      // One change to the team at a time, so two owners can't remove each other at the same moment
      await db.query("lock table users in share row exclusive mode");
      const { rows } = await db.query<User>("select * from users where id = $1 and role <> 'client'", [c.req.param("id")]);
      const p = rows[0];
      if (!p) throw new Refused(404, "not_found", "Person not found.");
      const { role = p.role, active = p.active, resendInvite } = patch;
      if (senior(p.role) || senior(role)) need(by, "team.manageAdmins", "Only an owner can add, change or deactivate admins and owners.");
      if (p.role === "owner" && p.active && !p.invitedAt && (role !== "owner" || !active)) {
        // An owner who hasn't accepted the invite can't run anything yet, so they don't count
        const others = await db.query(`select 1 from users where role = 'owner' and active and "invitedAt" is null and id <> $1`, [p.id]);
        if (!others.rows.length) throw new Refused(409, "last_owner", `${p.name} is the only owner. Add a second owner first.`);
      }
      if (role !== p.role) {
        await db.query("update users set role = $2 where id = $1", [p.id, role]);
        await log(db, by, `changed ${p.name}'s role from ${p.role} to ${role}`);
      }
      return [p, await setAccess(db, by, p, { active, ...(resendInvite ? { resendInvite } : {}) })] as const;
    });
    return c.json({ id: p.id, emailed: !mail || (await invite(p, by)) });
  });

  app.post("/organisations", async (c) => {
    const by = await me(c);
    need(by, "clients.manage");
    const { contact, agreement, ...d } = await body(c, NewClient);
    const id = randomUUID();
    const p = await change(async (db) => {
      await db.query(`insert into clients (id, name, type, country, "mainService", agreement) values ($1, $2, $3, $4, $5, $6)`, [id, d.name, d.type, d.country, d.mainService, JSON.stringify(agreement)]).catch((e) => {
        throw nameTaken(e);
      });
      await log(db, by, "added the client", id);
      const p = await addPerson(db, contact, "client", id);
      await log(db, by, `invited ${p.name}`, id);
      return p;
    });
    return c.json({ id, emailed: await invite(p, by, d.name) }, 201);
  });

  app.patch("/organisations/:id", async (c) => {
    const by = await me(c);
    need(by, "clients.manage");
    const { archived, agreement, ...details } = await body(c, ClientPatch);
    const id = c.req.param("id");
    await change(async (db) => {
      const old = await getClient(db, id, archived === false);
      if (archived === false && old.archivedAt) {
        await db.query(`update clients set "archivedAt" = null where id = $1`, [id]);
        await log(db, by, "restored the client", id);
      }
      const now = { ...old, ...details, agreement: { ...old.agreement, ...agreement } };
      await db.query(`update clients set name = $2, type = $3, country = $4, "mainService" = $5, agreement = $6 where id = $1`, [id, now.name, now.type, now.country, now.mainService, JSON.stringify(now.agreement)]).catch((e) => {
        throw nameTaken(e);
      });
      for (const text of clientChanges(old, now)) await log(db, by, text, id);
      if (archived) {
        await db.query(`update clients set "archivedAt" = now() where id = $1`, [id]);
        await signOut(db, `"clientId"`, id);
        await log(db, by, "archived the client", id);
      }
    });
    return c.json({ id, emailed: true });
  });

  app.post("/organisations/:id/invites", async (c) => {
    const by = await me(c);
    need(by, "clients.manage");
    const who = await body(c, Invite);
    const [p, client] = await change(async (db) => {
      const client = await getClient(db, c.req.param("id"));
      const p = await addPerson(db, who, "client", client.id);
      await log(db, by, `invited ${p.name}`, client.id);
      return [p, client] as const;
    });
    return c.json({ id: p.id, emailed: await invite(p, by, client.name) }, 201);
  });

  app.patch("/organisations/:id/contacts/:contactId", async (c) => {
    const by = await me(c);
    need(by, "clients.manage");
    const patch = await body(c, ContactPatch);
    const [p, client, mail] = await change(async (db) => {
      const client = await getClient(db, c.req.param("id"));
      const { rows } = await db.query<User>(`select * from users where id = $1 and "clientId" = $2 for update`, [c.req.param("contactId"), client.id]);
      if (!rows[0]) throw new Refused(404, "not_found", "Contact not found.");
      return [rows[0], client, await setAccess(db, by, rows[0], patch)] as const;
    });
    return c.json({ id: p.id, emailed: !mail || (await invite(p, by, client.name)) });
  });
  return app;
}
