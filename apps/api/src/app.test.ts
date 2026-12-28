import { PGlite } from "@electric-sql/pglite";
import { Directory, EnquiryAccepted, type NewClient } from "@viora/contracts";
import type { Pool } from "pg";
import { beforeAll, beforeEach, expect, test } from "vitest";
import { createApp } from "./app.ts";
import { createAuth } from "./auth.ts";
import type { Mail } from "./mail.ts";
import { migrate } from "./schema.ts";

/** Real Postgres, in memory: the same SQL runs here and in Neon, and no test can reach Neon. */
const lite = new PGlite();
const query = async (sql: string, params?: unknown[]) => {
  if (!params?.length && sql.includes(";")) return void (await lite.exec(sql));
  const r = await lite.query(sql, params);
  return { ...r, rowCount: r.affectedRows, command: sql.trim().split(/\s/)[0]!.toUpperCase() };
};
const pool = { query, connect: async () => ({ query, release() {} }), end: async () => {} } as unknown as Pool;

const APP = "http://localhost:5173";
/** What the pretend Google says about the person signing in. */
let google: { email: string; verified: boolean };
let sent: Mail[];
let mailWorks: boolean;
let used: Record<string, number>;
const auth = createAuth({
  database: pool,
  baseURL: APP,
  secret: "test-secret-that-is-long-enough-0123456789",
  ownerEmails: " owner@example.test, second@example.test",
  clientOpen: async (id) => (await pool.query(`select 1 from clients where id = $1 and "archivedAt" is null`, [id])).rows.length > 0,
  google: {
    clientId: "id",
    clientSecret: "secret",
    verifyIdToken: async () => true,
    getUserInfo: (async () => ({ user: { id: `g-${google.email}`, name: "Test Person", email: google.email, emailVerified: google.verified }, data: { sub: `g-${google.email}` } })) as never,
  },
});
const app = createApp({
  auth,
  pool,
  appURL: APP,
  studioEmail: "studio@example.test",
  limit: async (key, max) => (used[key] = (used[key] ?? 0) + 1) <= max,
  send: async (m) => {
    if (!mailWorks) throw new Error("down");
    sent.push(m);
  },
});
beforeAll(async () => {
  await migrate(pool, auth);
  expect(await migrate(pool, auth)).toEqual([]); // safe to run again
}, 30_000); // starting Postgres is slow on a busy computer
beforeEach(async () => {
  await lite.exec("truncate audit_log, sessions, accounts, verifications, users, clients cascade");
  google = { email: "Owner@example.test", verified: true };
  sent = [];
  used = {};
  mailWorks = true;
});

const call = (method: string, path: string, cookie = "", body?: unknown, headers = {}) =>
  app.request(APP + path, { method, headers: { "Content-Type": "application/json", Origin: APP, Cookie: cookie, ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
const google_ = () => call("POST", "/api/auth/sign-in/social", "", { provider: "google", idToken: { token: "t" } });
const signIn = async (email: string) => {
  google.email = email;
  const res = await google_();
  expect(res.status, await res.clone().text()).toBe(200);
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
};
const owner = () => signIn("owner@example.test");
const directory = async (c: string) => Directory.parse(await (await call("GET", "/api/v1/directory", c)).json());
const code = async (res: Response | Promise<Response>) => {
  const d = (await (await res).json()) as { code?: string; error?: { code: string } };
  return d.error?.code ?? d.code;
};
const count = async (table: string) => (await lite.query<{ n: number }>(`select count(*)::int n from ${table}`)).rows[0]!.n;
const inviteTeam = async (c: string, role: string, email = `${role}@example.test`) => ((await (await call("POST", "/api/v1/team/invites", c, { name: `New ${role}`, email, role })).json()) as { id: string }).id;
const CLIENT: NewClient = { name: "Fernhill Books", type: "book_specialist_publisher", country: "US", mainService: "publication_design", agreement: { engagementModel: "project", whiteLabelNotes: "secret" }, contact: { name: "Orla", email: "Orla@example.test" } };
const addClient = async (c: string, v = CLIENT) => ((await (await call("POST", "/api/v1/organisations", c, v)).json()) as { id: string }).id;

test("health answers, uncached, and everything else needs a sign-in", async () => {
  const res = await call("GET", "/api/v1/health");
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  for (const [m, p] of [["GET", "/directory"], ["POST", "/team/invites"], ["PATCH", "/team/x"], ["POST", "/organisations"], ["PATCH", "/organisations/x"], ["POST", "/organisations/x/invites"], ["PATCH", "/organisations/x/contacts/y"]] as const)
    expect((await call(m, `/api/v1${p}`, "", m === "GET" ? undefined : {})).status, p).toBe(401);
  expect((await call("GET", "/api/v1/jobs")).status).toBe(404);
});

test("a listed owner gets in, stays the same person, and can sign out", async () => {
  await owner();
  const c = await owner();
  const d = await directory(c);
  expect(d.people).toMatchObject([{ id: d.me, email: "owner@example.test", role: "owner" }]);
  expect((await call("POST", "/api/auth/sign-out", c, {})).status).toBe(200);
  expect((await call("GET", "/api/v1/directory", c)).status).toBe(401);
});

test("strangers and unverified emails are refused, and nothing about them is saved", async () => {
  google.email = "stranger@example.test";
  expect(await code(google_())).toBe("not_invited");
  google = { email: "owner@example.test", verified: false };
  expect(await code(google_())).toBe("email_not_verified");
  for (const t of ["users", "accounts", "sessions"]) expect(await count(t)).toBe(0);
});

test("there's no password sign-up, and other websites can't start a sign-in or use the API", async () => {
  expect((await call("POST", "/api/auth/sign-up/email", "", { email: "a@example.test", password: "longenough1", name: "A" })).status).toBeGreaterThanOrEqual(400);
  expect((await call("POST", "/api/auth/sign-in/social", "", { provider: "google", callbackURL: "https://evil.test/" })).status).toBe(403);
  const c = await owner();
  expect((await call("POST", "/api/v1/team/invites", c, { name: "X", email: "x@example.test", role: "owner" }, { Origin: "https://evil.test", "Content-Type": "text/plain" })).status).toBe(403);
  expect(await count("users")).toBe(1);
});

test("an invited team member gets an email, signs in with their role, and can't raise it", async () => {
  const c = await owner();
  const id = await inviteTeam(c, "designer");
  expect(sent).toMatchObject([{ to: "designer@example.test" }]);
  expect(sent[0]!.text).toContain(`${APP}/login`);
  expect((await directory(c)).people.find((p) => p.id === id)?.invitedAt).toBeTruthy();
  const d = await signIn("Designer@example.test");
  await call("POST", "/api/auth/update-user", d, { role: "owner" });
  const seen = await directory(d);
  expect(seen).toMatchObject({ me: id, people: [{ role: "designer" }], clients: [], log: [] });
  expect(seen.people).toHaveLength(1); // not the rest of the team
  expect(seen.people[0]!.invitedAt).toBeUndefined();
  expect(await code(call("POST", "/api/v1/team/invites", d, { name: "X", email: "x@example.test", role: "designer" }))).toBe("forbidden");
  expect(await code(call("POST", "/api/v1/organisations", d, CLIENT))).toBe("forbidden");
});

test("only owners handle admins and owners, and the last owner stays", async () => {
  const c = await owner();
  const { me } = await directory(c);
  await inviteTeam(c, "admin");
  const other = await inviteTeam(c, "owner", "second@example.test");
  const a = await signIn("admin@example.test");
  expect(await code(call("POST", "/api/v1/team/invites", a, { name: "X", email: "x@example.test", role: "owner" }))).toBe("forbidden");
  expect(await code(call("PATCH", `/api/v1/team/${me}`, a, { active: false }))).toBe("forbidden");
  expect(await code(call("PATCH", `/api/v1/team/${me}`, c, { role: "designer" }))).toBe("last_owner"); // the other one hasn't accepted
  await signIn("second@example.test");
  expect((await call("PATCH", `/api/v1/team/${me}`, c, { role: "designer" })).status).toBe(200);
  expect(await code(call("PATCH", `/api/v1/team/${other}`, c, { active: false }))).toBe("forbidden");
});

test("an email belongs to one person, and a person is kept when the email fails", async () => {
  const c = await owner();
  mailWorks = false;
  const res = await call("POST", "/api/v1/team/invites", c, { name: "Des", email: "des@example.test", role: "designer" });
  const { id, emailed } = (await res.json()) as { id: string; emailed: boolean };
  expect([res.status, emailed]).toEqual([201, false]);
  expect(await code(call("POST", "/api/v1/team/invites", c, { name: "Des", email: "DES@example.test", role: "designer" }))).toBe("validation_failed");
  mailWorks = true;
  expect(await (await call("PATCH", `/api/v1/team/${id}`, c, { resendInvite: true })).json()).toMatchObject({ emailed: true });
  expect(sent).toHaveLength(1);
});

test("someone deactivated is out at once, can't come back, and can be let back in", async () => {
  const c = await owner();
  const id = await inviteTeam(c, "designer");
  const d = await signIn("designer@example.test");
  await call("PATCH", `/api/v1/team/${id}`, c, { active: false });
  expect((await call("GET", "/api/v1/directory", d)).status).toBe(401);
  expect(await code(google_())).toBe("access_removed");
  await call("PATCH", `/api/v1/team/${id}`, c, { active: true });
  await signIn("designer@example.test");
});

test("a client contact sees only their own client, without the studio's notes", async () => {
  const c = await owner();
  const id = await addClient(c);
  await addClient(c, { ...CLIENT, name: "Other", contact: { name: "Sam", email: "sam@example.test" } });
  expect(sent[0]!.text).toContain("Fernhill Books");
  const o = await signIn("orla@example.test");
  const seen = await directory(o);
  expect(seen.clients).toMatchObject([{ id, name: "Fernhill Books" }]);
  expect(seen.people).toMatchObject([{ role: "client", orgId: id }]);
  expect(JSON.stringify(seen)).not.toMatch(/secret|sam@|owner@/);
  expect(await code(call("POST", `/api/v1/organisations/${id}/invites`, o, { name: "X", email: "x@example.test" }))).toBe("forbidden");
  // A contact can't be turned into a team member
  expect((await call("PATCH", `/api/v1/team/${seen.me}`, c, { role: "admin" })).status).toBe(404);
});

test("adding a client is all or nothing, and names are unique", async () => {
  const c = await owner();
  expect(await code(call("POST", "/api/v1/organisations", c, { ...CLIENT, contact: { name: "Me", email: "owner@example.test" } }))).toBe("validation_failed");
  expect([await count("clients"), await count("audit_log"), sent.length]).toEqual([0, 0, 0]);
  await addClient(c);
  expect(await code(call("POST", "/api/v1/organisations", c, { ...CLIENT, name: "fernhill books", contact: { name: "N", email: "n@example.test" } }))).toBe("validation_failed");
  expect(await count("users")).toBe(2);
});

test("archiving a client locks out its contacts until it's restored", async () => {
  const c = await owner();
  const id = await addClient(c);
  const o = await signIn("orla@example.test");
  await call("PATCH", `/api/v1/organisations/${id}`, c, { archived: true });
  expect((await call("GET", "/api/v1/directory", o)).status).toBe(401);
  expect(await code(google_())).toBe("access_removed");
  expect(await code(call("POST", `/api/v1/organisations/${id}/invites`, c, { name: "X", email: "x@example.test" }))).toBe("archived");
  await call("PATCH", `/api/v1/organisations/${id}`, c, { archived: false });
  await signIn("orla@example.test");
});

test("every change is in the log, and the log can't be changed", async () => {
  const c = await owner();
  const id = await addClient(c);
  const { people } = await directory(c);
  await call("PATCH", `/api/v1/organisations/${id}`, c, { country: "CA", agreement: { fileSpecs: "PDF" } });
  await call("PATCH", `/api/v1/organisations/${id}/contacts/${people.find((p) => p.role === "client")!.id}`, c, { active: false });
  await inviteTeam(c, "designer");
  const { log, clients } = await directory(c);
  expect(clients[0]!.agreement).toMatchObject({ whiteLabelNotes: "secret", fileSpecs: "PDF" });
  expect(log.map((l) => l.text).sort()).toEqual(["added the client", "changed the country from US to CA", "changed the file specifications", "invited New designer to the team as designer", "invited Orla", "removed access for Orla"]);
  await expect(lite.exec("delete from audit_log")).rejects.toThrow(/cannot be changed/);
  await expect(lite.exec("update audit_log set text = ''")).rejects.toThrow(/cannot be changed/);
});

test("the quote form reaches the studio, and refuses spam, bad input and floods", async () => {
  const good = { name: "Ada Reed", email: "ada@example.test", company: "Reed <b>Press</b>", country: "US", organisationType: "commercial_printer", services: ["print_marketing"], engagement: "not_sure", brief: "Two brochures a month, 16 pages each.", consent: true };
  const post = (v: unknown, ip = "203.0.113.5") => call("POST", "/api/public/v1/enquiries", "", v, { Origin: "https://vioramemoriesinprints.com", "X-Forwarded-For": `${ip}, 10.0.0.1` });
  const ok = await post(good);
  expect(ok.status).toBe(202);
  expect(EnquiryAccepted.safeParse(await ok.json()).success).toBe(true);
  expect(sent[0]).toMatchObject({ to: "studio@example.test", replyTo: "ada@example.test" });
  expect(sent[0]!.text).toContain("Two brochures a month");
  expect(sent[0]!.html).not.toContain("<b>");

  expect(await code(post({ ...good, website: "spam.example" }))).toBe("validation_failed");
  expect(await code(post({ ...good, email: "nope" }))).toBe("validation_failed");
  expect((await post({ ...good, extra: "x".repeat(70_000) })).status).toBe(413);
  expect(sent).toHaveLength(1);

  for (let i = 0; i < 4; i++) expect((await post(good)).status).toBe(202);
  expect((await post(good)).status).toBe(429);
  expect((await post(good, "203.0.113.6")).status).toBe(202); // other people still get through
  used["enquiry:all"] = 50;
  expect((await post(good, "203.0.113.7")).status).toBe(429);

  used = {};
  mailWorks = false;
  expect(await code(post(good))).toBe("not_sent"); // the form then offers to send it by email
});
