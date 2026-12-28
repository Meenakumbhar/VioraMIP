import { PGlite } from "@electric-sql/pglite";
import { ActivityEvent, ClientRecord, EnquiryAccepted, Job, LogEntry, Me, Message, Organisation, TeamRecord, type NewClient } from "@viora/contracts";
import type { Pool } from "pg";
import { beforeAll, beforeEach, expect, test } from "vitest";
import { createApp } from "./app.ts";
import { createAuth } from "./auth.ts";
import type { Mail } from "./mail.ts";
import type { Draw } from "./previews.ts";
import { migrate } from "./schema.ts";
import type { Storage } from "./storage.ts";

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
/** Pretend storage. Tests put the bytes in, as a browser would. */
const bucket = new Map<string, string>();
let storageWorks: boolean;
const storage: Storage = {
  begin: async (key, parts) => ({ multipart: `m:${key}`, urls: Array.from({ length: parts }, (_, i) => `${key}#${i + 1}`) }),
  finish: async (key) => (bucket.has(key) ? { size: bucket.get(key)!.length, start: bucket.get(key)!.slice(0, 8) } : null),
  link: async (key, name) => `https://storage.example.test/${key}?${name}`,
  places: async (folder, pages) => Array.from({ length: pages }, (_, i) => ({ full: `${folder}${i + 1}.jpg`, thumb: `${folder}${i + 1}s.jpg` })),
  picture: async (key) => `https://storage.example.test/${key}`,
  remove: async (key) => {
    if (!storageWorks) throw new Error("down");
    for (const k of bucket.keys()) if (k === key || (key.endsWith("/") && k.startsWith(key))) bucket.delete(k);
  },
};
/** Pretend picture maker. Two pages, unless a test says otherwise. */
let drawn: Draw;
const twoPages: Draw = async ({ pages }) => {
  for (const p of pages.slice(0, 2)) bucket.set(p.full, "jpg").set(p.thumb, "jpg");
  return { sizes: [[1800, 2400], [1800, 2400]] };
};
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
  storage,
  draw: (order) => drawn(order),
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
  await lite.exec("truncate audit_log, sessions, accounts, verifications, users, clients, removals cascade; update studio set rev = rev + 1, data = '{}'");
  google = { email: "Owner@example.test", verified: true };
  sent = [];
  used = {};
  mailWorks = true;
  storageWorks = true;
  drawn = twoPages;
  bucket.clear();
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
/** A request that must work. Returns its answer. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ok = async (method: string, path: string, cookie: string, body?: unknown): Promise<any> => {
  const res = await call(method, `/api/v1${path}`, cookie, body);
  expect(res.ok, `${method} ${path}: ${await res.clone().text()}`).toBe(true);
  return res.status === 204 ? null : res.json();
};
const whoami = async (c: string) => Me.parse((await ok("GET", "/auth/session", c)).user);
const team = async (c: string) => TeamRecord.array().parse((await ok("GET", "/team", c)).items);
const clients = async (c: string) => ClientRecord.array().parse((await ok("GET", "/organisations", c)).items);
const logOf = async (c: string) => LogEntry.array().parse((await ok("GET", "/log", c)).items);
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
  for (const [m, p] of [["GET", "/jobs"], ["GET", "/auth/session"], ["POST", "/jobs"], ["POST", "/team/invites"], ["PATCH", "/team/x"], ["POST", "/organisations"], ["PATCH", "/organisations/x"], ["POST", "/organisations/x/invites"], ["PATCH", "/organisations/x/contacts/y"]] as const)
    expect((await call(m, `/api/v1${p}`, "", m === "GET" ? undefined : {})).status, p).toBe(401);
});

test("a listed owner gets in, stays the same person, and can sign out", async () => {
  await owner();
  const c = await owner();
  const me = await whoami(c);
  expect(await team(c)).toMatchObject([{ id: me.id, email: "owner@example.test", role: "owner" }]);
  expect(await code(call("GET", "/api/v1/nothing", c))).toBe("not_found");
  expect((await call("POST", "/api/auth/sign-out", c, {})).status).toBe(200);
  expect((await call("GET", "/api/v1/auth/session", c)).status).toBe(401);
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
  expect((await team(c)).find((p) => p.id === id)?.invitedAt).toBeTruthy();
  const d = await signIn("Designer@example.test");
  await call("POST", "/api/auth/update-user", d, { role: "owner" });
  expect(await whoami(d)).toMatchObject({ id, role: "designer" });
  expect((await team(c)).find((p) => p.id === id)?.invitedAt).toBeUndefined();
  for (const path of ["/team", "/organisations", "/log", "/settings", "/reports"]) expect(await code(call("GET", `/api/v1${path}`, d)), path).toBe("forbidden");
  expect(await code(call("POST", "/api/v1/team/invites", d, { name: "X", email: "x@example.test", role: "designer" }))).toBe("forbidden");
  expect(await code(call("POST", "/api/v1/organisations", d, CLIENT))).toBe("forbidden");
});

test("only owners handle admins and owners, and the last owner stays", async () => {
  const c = await owner();
  const { id: me } = await whoami(c);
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
  expect([res.status, emailed]).toEqual([200, false]);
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
  expect((await call("GET", "/api/v1/jobs", d)).status).toBe(401);
  expect(await count("sessions")).toBe(1);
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
  const seen = Organisation.parse(await ok("GET", "/organisation", o));
  expect(seen).toMatchObject({ id, name: "Fernhill Books", contacts: [{ role: "client" }] });
  expect(JSON.stringify(seen)).not.toMatch(/secret|sam@|owner@/);
  expect(await code(call("POST", `/api/v1/organisations/${id}/invites`, o, { name: "X", email: "x@example.test" }))).toBe("forbidden");
  // A contact can't be turned into a team member
  expect((await call("PATCH", `/api/v1/team/${seen.contacts[0]!.id}`, c, { role: "admin" })).status).toBe(404);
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
  expect((await call("GET", "/api/v1/jobs", o)).status).toBe(401);
  expect(await code(google_())).toBe("access_removed");
  expect(await code(call("POST", `/api/v1/organisations/${id}/invites`, c, { name: "X", email: "x@example.test" }))).toBe("archived");
  await call("PATCH", `/api/v1/organisations/${id}`, c, { archived: false });
  await signIn("orla@example.test");
});

test("every change is in the log, and the log can't be changed", async () => {
  const c = await owner();
  const id = await addClient(c);
  const [{ contacts }] = (await clients(c)) as [ClientRecord];
  await call("PATCH", `/api/v1/organisations/${id}`, c, { country: "CA", agreement: { fileSpecs: "PDF" } });
  await call("PATCH", `/api/v1/organisations/${id}/contacts/${contacts[0]!.id}`, c, { active: false });
  await inviteTeam(c, "designer");
  const log = await logOf(c);
  expect((await clients(c))[0]!.agreement).toMatchObject({ whiteLabelNotes: "secret", fileSpecs: "PDF" });
  expect(log.map((l) => l.text).sort()).toEqual(["added the client", "changed the country from US to CA", "changed the file specifications", "invited New designer to the team as designer", "invited Orla", "removed access for Orla"]);
  await expect(lite.exec("delete from audit_log")).rejects.toThrow(/cannot be changed/);
  await expect(lite.exec("update audit_log set text = ''")).rejects.toThrow(/cannot be changed/);
});

const REQUEST = { title: "Spring catalog", brief: { description: "A 24 page catalog for the spring range.", cloudFolderUrl: "https://files.example.test/spring" }, priority: "standard", dueAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), timeZone: "America/New_York" };
/** An owner, a designer, a proofreader and a client contact, all signed in. */
async function studioOf4() {
  const own = await owner();
  const org = await addClient(own);
  const [des, pro] = [await inviteTeam(own, "designer"), await inviteTeam(own, "proofreader")];
  return { own, org, des, pro, designer: await signIn("designer@example.test"), proofreader: await signIn("proofreader@example.test"), client: await signIn("orla@example.test") };
}

const PDF = "%PDF-1.7 pages";
const upload = async (c: string, fileName: string, purpose: string, jobId?: string, bytes = PDF) => {
  const up = await ok("POST", "/uploads", c, { fileName, mimeType: "application/pdf", sizeBytes: PDF.length, purpose, jobId });
  bucket.set(up.urls[0].split("#")[0], bytes);
  await ok("POST", `/uploads/${up.uploadId}/stored`, c, { multipart: up.multipart });
  return up.uploadId as string;
};

test("a job goes from request to closed, and everything about it is saved", async () => {
  const { own, des, pro, designer, proofreader, client } = await studioOf4();

  const { id, number } = Job.parse(await ok("POST", "/jobs", client, { ...REQUEST, uploadIds: [await upload(client, "copy.docx", "brief_asset")] }));
  expect(number).toBe("JOB-0001");
  expect((await ok("GET", "/notifications", own)).items).toMatchObject([{ title: "New request — JOB-0001" }]);
  expect(await code(call("GET", `/api/v1/jobs/${id}`, designer))).toBe("not_found"); // not theirs yet
  expect(await code(call("PATCH", `/api/v1/jobs/${id}`, own, { status: "in_design" }))).toBe("validation_failed"); // nobody chosen
  await ok("PATCH", `/jobs/${id}`, own, { assigneeId: des, proofreaderId: pro, status: "in_design" });

  const later = new Date(Date.now() + 9 * 86_400_000).toISOString();
  expect(await code(call("PATCH", `/api/v1/jobs/${id}`, own, { dueAt: later }))).toBe("validation_failed"); // no reason given
  await ok("PATCH", `/jobs/${id}`, own, { dueAt: later, dueReason: "Client's photos are late" });
  expect(await code(call("PATCH", `/api/v1/jobs/${id}`, client, { dueAt: later }))).toBe("forbidden");

  // The client can't see a proof until it has been checked
  const proof = await ok("POST", `/jobs/${id}/proofs`, designer, { uploadId: await upload(designer, "v1.pdf", "proof", id) });
  expect((await ok("GET", `/jobs/${id}/proofs`, client)).items).toEqual([]);
  expect(await code(call("POST", `/api/v1/proofs/${proof.id}/check`, designer, { result: "pass" }))).toBe("forbidden");
  await ok("POST", `/proofs/${proof.id}/check`, proofreader, { result: "pass" });
  expect((await ok("GET", `/jobs/${id}/proofs`, client)).items).toHaveLength(1);
  await expect.poll(async () => (await ok("GET", `/jobs/${id}/proofs`, client)).items[0].pages).toEqual([1, 2].map((n) => ({ number: n, width: 1800, height: 2400, thumbUrl: expect.stringMatching(new RegExp(`^https://storage\\.example\\.test/pages/[\\w-]+/${n}s\\.jpg$`)), previewUrl: expect.stringMatching(new RegExp(`/${n}\\.jpg$`)) })));
  await ok("POST", `/proofs/${proof.id}/comments`, client, { body: "Logo is too small", page: 1, x: 0.5, y: 0.5 });
  await ok("POST", `/proofs/${proof.id}/decision`, client, { decision: "approve" });

  Message.parse(await ok("POST", `/jobs/${id}/messages`, designer, { body: "Thank you!\0 Files \ud800 follow." }));
  const messages = Message.array().parse((await ok("GET", `/jobs/${id}/messages`, client)).items);
  expect(messages).toMatchObject([{ author: { name: "Viora studio" } }]);

  expect(await code(call("PATCH", `/api/v1/jobs/${id}`, own, { status: "delivered" }))).toBe("no_deliverables");
  await ok("POST", `/uploads/${await upload(designer, "final.pdf", "deliverable", id)}/complete`, designer, {});
  for (const status of ["printing", "delivered", "closed"]) await ok("PATCH", `/jobs/${id}`, own, { status });

  const seen = Job.parse(await ok("GET", `/jobs/${id}`, client));
  expect(seen).toMatchObject({ status: "closed", dueAt: later, assignee: { name: "Viora studio" }, organisation: { name: "Fernhill Books" } });
  expect((await ok("GET", `/jobs/${id}/files`, own)).items.map((f: { name: string }) => f.name)).toEqual(["copy.docx", "final.pdf"]); // the proof file is gone
  const events = ActivityEvent.array().parse((await ok("GET", `/jobs/${id}/activity`, client)).items);
  expect([events[0]!.text, events.at(-1)!.text]).toEqual(["closed the job", "submitted a new request"]); // newest first
  expect(JSON.stringify([seen, events, messages])).not.toMatch(/New designer|New proofreader|photos are late/);
  expect(bucket.size).toBe(2); // and gone from storage too
  expect(await count("removals")).toBe(0);
  expect(await count("stages")).toBe(8);
  expect((await ok("GET", "/reports?weeks=12", own)).total ?? 1).toBeTruthy();
  for (const t of ["activity", "stages", "due_changes"]) await expect(lite.exec(`delete from ${t}`), t).rejects.toThrow(/cannot be changed/);
});

test("a file counts only once all of it is in storage, and only its owner can use it", async () => {
  const { own, des, pro, designer, client } = await studioOf4();
  const open = (c: string, more = {}) => ok("POST", "/uploads", c, { fileName: "a.pdf", mimeType: "", sizeBytes: PDF.length, purpose: "brief_asset", ...more });
  expect((await open(client, { sizeBytes: 2 * 1024 ** 3 })).urls).toHaveLength(128);
  expect((await call("POST", "/api/v1/uploads", client, { fileName: "a", sizeBytes: 2 * 1024 ** 3 + 1, purpose: "brief_asset" })).status).toBe(413);
  expect(await code(call("POST", "/api/v1/uploads", client, { fileName: "a", sizeBytes: 9, purpose: "proof" }))).toBe("forbidden");

  const up = await open(client);
  const key = up.urls[0].split("#")[0];
  const request = () => call("POST", "/api/v1/jobs", client, { ...REQUEST, uploadIds: [up.uploadId] });
  const say = (c: string) => call("POST", `/api/v1/uploads/${up.uploadId}/stored`, c, { multipart: up.multipart });
  expect(await code(request())).toBe("not_stored");
  expect(await code(say(client))).toBe("bad_file"); // nothing arrived
  bucket.set(key, "short");
  expect(await code(say(client))).toBe("bad_file");
  expect(bucket.has(key)).toBe(false);
  bucket.set(key, PDF);
  expect(await code(say(own))).toBe("not_found");
  expect((await say(client)).status).toBe(204);
  expect((await say(client)).status).toBe(204); // saying it twice does no harm
  const { id } = await (await request()).json() as { id: string };
  expect(await count("uploads")).toBe(1);

  await ok("PATCH", `/jobs/${id}`, own, { assigneeId: des, proofreaderId: pro, status: "in_design" });
  await expect(upload(designer, "virus.pdf", "proof", id, "MZ not a pdf!!")).rejects.toThrow(/PDF, PNG or JPEG/);
});

test("downloads stay locked for clients until printing, and a failed delete is tried again", async () => {
  const { own, des, pro, designer, proofreader, client } = await studioOf4();
  const { id } = await ok("POST", "/jobs", client, REQUEST);
  await ok("PATCH", `/jobs/${id}`, own, { assigneeId: des, proofreaderId: pro, status: "in_design" });
  const proof = await ok("POST", `/jobs/${id}/proofs`, designer, { uploadId: await upload(designer, "v1.pdf", "proof", id) });
  const get = (file: string, c: string) => call("GET", `/api/v1/files/${file}/download`, c);
  expect(await code(get(proof.file.id, client))).toBe("not_found");
  expect(((await (await get(proof.file.id, proofreader)).json()) as { url: string }).url).toMatch(/^https:\/\/storage\.example\.test\/files\/[\w-]+\?v1\.pdf$/);
  await ok("POST", `/proofs/${proof.id}/check`, proofreader, { result: "pass" });
  await ok("POST", `/proofs/${proof.id}/decision`, client, { decision: "approve" });
  const final = await ok("POST", `/uploads/${await upload(designer, "final.pdf", "deliverable", id)}/complete`, designer, {});
  expect(await code(get(final.id, client))).toBe("download_locked");
  await ok("PATCH", `/jobs/${id}`, own, { status: "printing" });
  expect((await get(final.id, client)).status).toBe(200);
  expect(await code(get(final.id, ""))).toBe("unauthenticated");

  await ok("PATCH", `/jobs/${id}`, own, { status: "delivered" });
  await expect.poll(() => bucket.size).toBe(6); // two files, and two pictures of each page
  storageWorks = false;
  await ok("PATCH", `/jobs/${id}`, own, { status: "closed" });
  expect([bucket.size, await count("removals")]).toEqual([6, 2]);
  storageWorks = true;
  await ok("POST", "/uploads", client, { fileName: "a", sizeBytes: 9, purpose: "brief_asset" });
  expect([bucket.size, await count("removals")]).toEqual([1, 0]);
});

test("page pictures: the studio is told why they failed and can try again, and closing leaves none behind", async () => {
  const { own, des, pro, designer, client } = await studioOf4();
  const { id } = await ok("POST", "/jobs", client, REQUEST);
  await ok("PATCH", `/jobs/${id}`, own, { assigneeId: des, proofreaderId: pro, status: "in_design" });
  drawn = async () => ({ bad: "This PDF needs a password." });
  const proof = await ok("POST", `/jobs/${id}/proofs`, designer, { uploadId: await upload(designer, "v1.pdf", "proof", id) });
  expect(proof.preview).toEqual({ status: "making" });
  const seen = async (c: string) => (await ok("GET", `/proofs/${proof.id}`, c)) as { preview?: object; pages: object[]; pageCount: number };
  await expect.poll(async () => (await seen(own)).preview).toEqual({ status: "failed", why: "This PDF needs a password." });
  await ok("POST", `/proofs/${proof.id}/check`, own, { result: "skip", note: "Agreed by phone" });
  expect((await seen(client)).preview).toEqual({ status: "failed" }); // the reason is the studio's business
  expect(await code(call("POST", `/api/v1/proofs/${proof.id}/pictures`, client, {}))).toBe("forbidden");

  let finish = () => {};
  drawn = async (order) => (await new Promise<void>((r) => (finish = r)), twoPages(order));
  await ok("POST", `/proofs/${proof.id}/pictures`, designer, {});
  // A name that looks like a picture's, typed by a person, never becomes a link
  await ok("POST", `/proofs/${proof.id}/comments`, client, { body: "pages/x/1.jpg" });
  expect((await ok("GET", `/proofs/${proof.id}/comments`, client)).items[0].body).toBe("pages/x/1.jpg");
  // The job closes while the pictures are still being made
  await ok("POST", `/proofs/${proof.id}/decision`, client, { decision: "approve" });
  await ok("POST", `/uploads/${await upload(designer, "final.pdf", "deliverable", id)}/complete`, designer, {});
  for (const status of ["delivered", "closed"]) await ok("PATCH", `/jobs/${id}`, own, { status });
  finish();
  await expect.poll(() => bucket.size).toBe(1);
  await new Promise((r) => setTimeout(r, 200));
  expect([bucket.size, (await seen(client)).pages]).toEqual([1, []]);
});

test("a refused change leaves nothing behind, and one client never sees another's jobs", async () => {
  const { own, org, des, client } = await studioOf4();
  await addClient(own, { ...CLIENT, name: "Other", contact: { name: "Sam", email: "sam@example.test" } });
  const { id } = await ok("POST", "/jobs", client, REQUEST);
  const saved = [await count("activity"), await count("notifications")];
  // The designer is accepted, then the same person as proofreader isn't
  expect(await code(call("PATCH", `/api/v1/jobs/${id}`, own, { assigneeId: des, proofreaderId: des }))).toBe("validation_failed");
  expect((await ok("GET", `/jobs/${id}`, own)).assignee).toBeUndefined();
  expect([await count("activity"), await count("notifications")]).toEqual(saved);

  const sam = await signIn("sam@example.test");
  expect((await ok("GET", "/jobs", sam)).items).toEqual([]);
  for (const [m, path] of [["GET", ""], ["GET", "/files"], ["POST", "/messages"], ["POST", "/cancel"]] as const) expect(await code(call(m, `/api/v1/jobs/${id}${path}`, sam, m === "POST" ? { body: "hi" } : undefined)), path).toBe("not_found");
  expect(await code(call("PATCH", `/api/v1/organisations/${org}`, own, { archived: true }))).toBe("open_jobs");
  expect((await call("POST", "/api/v1/jobs", client, { ...REQUEST, title: "x".repeat(300_000) })).status).toBe(413);
  const broken = await app.request(`${APP}/api/v1/jobs`, { method: "POST", headers: { Origin: APP, Cookie: client, "Content-Type": "application/json" }, body: "{" });
  expect(broken.status).toBe(400);
});

test("each request gets its own number", async () => {
  const { own, client } = await studioOf4();
  for (let i = 0; i < 3; i++) await ok("POST", "/jobs", client, REQUEST);
  expect((await ok("GET", "/jobs", own)).items.map((j: { number: string }) => j.number).sort()).toEqual(["JOB-0001", "JOB-0002", "JOB-0003"]);
});

test("a new name shows on their jobs, and the time zone comes from the browser once", async () => {
  const { own, des, pro, designer, client } = await studioOf4();
  const { id } = await ok("POST", "/jobs", client, REQUEST);
  await ok("PATCH", `/jobs/${id}`, own, { assigneeId: des, proofreaderId: pro, status: "in_design" });
  await ok("PATCH", "/me", designer, { name: "Dana Reed" });
  expect((await ok("GET", `/jobs/${id}`, own)).assignee.name).toBe("Dana Reed");
  expect(await code(call("PATCH", "/api/v1/me", designer, { timeZone: "Mars/Base" }))).toBe("validation_failed");
  const zone = async (tz: string) => (await ok("GET", `/auth/session?tz=${tz}`, designer)).user.timeZone;
  expect([await zone("Nope"), await zone("Asia/Kolkata"), await zone("Europe/London")]).toEqual(["America/New_York", "Asia/Kolkata", "Asia/Kolkata"]);
  await ok("PATCH", "/settings", own, { askAfterMonths: 6 });
  expect((await ok("GET", "/settings", own)).askAfterMonths).toBe(6);
  expect((await logOf(own))[0]).toMatchObject({ kind: "settings" });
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
