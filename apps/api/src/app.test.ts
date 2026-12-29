import { PGlite } from "@electric-sql/pglite";
import { ActivityEvent, ClientRecord, EnquiryAccepted, Job, LogEntry, Me, Message, Organisation, TeamRecord, type NewClient } from "@viora/contracts";
import type { Pool } from "pg";
import { beforeAll, beforeEach, expect, test } from "vitest";
import { createApp } from "./app.ts";
import { createAuth } from "./auth.ts";
import type { Auth } from "./auth.ts";
import type { Mail } from "./mail.ts";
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
  count: async (folder) => [...bucket.keys()].filter((k) => k.startsWith(folder)).length,
  picture: async (key) => `https://storage.example.test/${key}`,
  remove: async (key) => {
    if (!storageWorks) throw new Error("down");
    for (const k of bucket.keys()) if (k === key || (key.endsWith("/") && k.startsWith(key))) bucket.delete(k);
  },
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
/** Proofs come with pictures of two pages, as from a designer's browser. */
const upload = async (c: string, fileName: string, purpose: string, jobId?: string, bytes = PDF) => {
  const pages = purpose === "proof" ? 2 : undefined;
  const up = await ok("POST", "/uploads", c, { fileName, mimeType: "application/pdf", sizeBytes: PDF.length, purpose, jobId, pages });
  for (const p of up.pictures) bucket.set(p.full, "jpg").set(p.thumb, "jpg");
  bucket.set(up.urls[0].split("#")[0], bytes);
  await ok("POST", `/uploads/${up.uploadId}/stored`, c, { multipart: up.multipart, ...(pages ? { pictures: [[1800, 2400], [1800, 2400]] } : {}) });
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
  expect((await ok("GET", `/jobs/${id}/proofs`, client)).items[0].pages).toEqual([1, 2].map((n) => ({ number: n, width: 1800, height: 2400, thumbUrl: expect.stringMatching(new RegExp(`^https://storage\\.example\\.test/pages/[\\w-]+/${n}s\\.jpg$`)), previewUrl: expect.stringMatching(new RegExp(`/${n}\\.jpg$`)) })));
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
  expect(await code(call("POST", "/api/v1/uploads", client, { fileName: "logo.pdf.exe", mimeType: "application/pdf", sizeBytes: 9, purpose: "brief_asset" }))).toBe("risky_file");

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
  expect(bucket.size).toBe(6); // two files, and two pictures of each page
  storageWorks = false;
  await ok("PATCH", `/jobs/${id}`, own, { status: "closed" });
  expect([bucket.size, await count("removals")]).toEqual([6, 2]);
  storageWorks = true;
  await ok("POST", "/uploads", client, { fileName: "a", sizeBytes: 9, purpose: "brief_asset" });
  expect([bucket.size, await count("removals")]).toEqual([1, 0]);
});

test("page pictures have to be there, unused ones are deleted, and typed names never become links", async () => {
  const { own, des, pro, designer, client } = await studioOf4();
  const { id } = await ok("POST", "/jobs", client, REQUEST);
  await ok("PATCH", `/jobs/${id}`, own, { assigneeId: des, proofreaderId: pro, status: "in_design" });
  const about = { fileName: "v1.pdf", sizeBytes: PDF.length, purpose: "proof", jobId: id };
  const up = await ok("POST", "/uploads", designer, { ...about, pages: 1 });
  expect((await call("POST", "/api/v1/uploads", designer, { ...about, pages: 401 })).status).toBe(422);
  bucket.set(up.urls[0].split("#")[0], PDF).set(up.pictures[0].full, "jpg");
  const say = (pictures?: unknown) => call("POST", `/api/v1/uploads/${up.uploadId}/stored`, designer, { multipart: "m", pictures });
  expect(await code(say())).toBe("bad_file"); // promised one
  expect(await code(say([[900, 1200]]))).toBe("bad_file"); // its thumbnail is missing
  expect(await code(say([["900", 1200]]))).toBe("validation_failed");
  bucket.set(up.pictures[0].thumb, "jpg");
  expect((await say([[900, 1200]])).status).toBe(204);

  // Left unused for two days: the next upload clears it away
  await lite.exec("update uploads set data = jsonb_set(data, '{at}', '\"2020-01-01T00:00:00.000Z\"'); update studio set rev = rev + 1");
  const plain = await ok("POST", "/uploads", designer, about); // no pictures this time
  expect([bucket.size, plain.pictures]).toEqual([0, []]);
  bucket.set(plain.urls[0].split("#")[0], PDF);
  await ok("POST", `/uploads/${plain.uploadId}/stored`, designer, { multipart: "m" });
  const proof = await ok("POST", `/jobs/${id}/proofs`, designer, { uploadId: plain.uploadId });
  expect(proof).toMatchObject({ pageCount: 1, pages: [] });
  await ok("POST", `/proofs/${proof.id}/comments`, own, { body: "pages/x/1.jpg" });
  expect((await ok("GET", `/proofs/${proof.id}/comments`, own)).items[0].body).toBe("pages/x/1.jpg");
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

test("attack: the sign-in library's other routes are closed, and big requests are refused everywhere", async () => {
  const c = await owner();
  expect((await call("POST", "/api/auth/update-user", c, { name: "Renamed" })).status).toBe(404); // it would skip the activity log
  expect((await whoami(c)).name).toBe("Test Person");
  for (const p of ["list-sessions", "get-session", "list-accounts", "account-info"]) expect((await call("GET", `/api/auth/${p}`, c)).status, p).toBe(404);
  for (const p of ["change-email", "delete-user", "link-social", "unlink-account", "get-access-token", "refresh-token", "sign-up/email", "sign-in/email", "request-password-reset"]) expect((await call("POST", `/api/auth/${p}`, c, {})).status, p).toBe(404);
  const big = { provider: "google", x: "x".repeat(300_000) };
  expect((await call("POST", "/api/auth/sign-in/social", "", big)).status).toBe(413);
  expect((await call("POST", "/api/v1/jobs", c, big)).status).toBe(413);
});

test("attack: sign-in attempts are counted for each visitor, not for everybody together", async () => {
  const seen: (string | null)[] = [];
  const spy = { handler: async (r: Request) => (seen.push(r.headers.get("x-forwarded-for"), ((await r.json()) as { provider: string }).provider), new Response()) } as unknown as Auth;
  const one = createApp({ auth: spy, pool, appURL: APP, studioEmail: "", storage, limit: async () => true, send: async () => {} });
  await one.request(`${APP}/api/auth/sign-in/social`, { method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.5, 10.0.0.1, 10.0.0.2" }, body: '{"provider":"google"}' });
  expect(seen).toEqual(["203.0.113.5", "google"]);
});

test("attack: a client from another company can't reach anything by its id, and nor can a designer who isn't on the job", async () => {
  const { own, org, des, pro, designer, proofreader, client } = await studioOf4();
  const other = await addClient(own, { ...CLIENT, name: "Other", contact: { name: "Sam", email: "sam@example.test" } });
  const sam = await signIn("sam@example.test");
  await inviteTeam(own, "designer", "stray@example.test");
  const stray = await signIn("stray@example.test");

  const brief = await upload(client, "copy.docx", "brief_asset");
  const waiting = await upload(client, "later.docx", "brief_asset");
  const { id } = await ok("POST", "/jobs", client, { ...REQUEST, uploadIds: [brief] });
  await ok("PATCH", `/jobs/${id}`, own, { assigneeId: des, proofreaderId: pro, status: "in_design" });
  const proof = await ok("POST", `/jobs/${id}/proofs`, designer, { uploadId: await upload(designer, "v1.pdf", "proof", id) });
  await ok("POST", `/proofs/${proof.id}/check`, proofreader, { result: "pass" });
  const note = await ok("POST", `/proofs/${proof.id}/comments`, client, { body: "Bigger logo", page: 1, x: 0.5, y: 0.5 });
  const file = `fil_${brief.slice(4)}`;

  const before = await Promise.all(["jobs", "files", "proofs", "comments", "messages", "activity", "stages", "uploads"].map(count));
  const tries: [string, string, object?][] = [
    ["GET", `/jobs/${id}`], ["GET", `/jobs/${id}/files`], ["GET", `/jobs/${id}/proofs`], ["GET", `/jobs/${id}/messages`], ["GET", `/jobs/${id}/activity`], ["GET", `/jobs/${id}/designers`],
    ["PATCH", `/jobs/${id}`, { status: "cancelled" }], ["POST", `/jobs/${id}/cancel`, {}], ["POST", `/jobs/${id}/messages`, { body: "hi" }], ["POST", `/jobs/${id}/proofs`, { uploadId: waiting }],
    ["GET", `/proofs/${proof.id}`], ["GET", `/proofs/${proof.id}/comments`], ["POST", `/proofs/${proof.id}/comments`, { body: "hi", page: 1, x: 0, y: 0 }], ["POST", `/proofs/${proof.id}/decision`, { decision: "approve" }], ["POST", `/proofs/${proof.id}/check`, { result: "pass" }],
    ["PATCH", `/proof-comments/${note.id}`, { resolved: true }], ["GET", `/files/${file}/download`], ["GET", `/files?org=${org}`],
    ["POST", "/uploads", { fileName: "a.pdf", sizeBytes: 9, purpose: "brief_asset", jobId: id }], ["POST", `/uploads/${waiting}/complete`, {}], ["POST", `/uploads/${waiting}/stored`, { multipart: "m" }],
    ["GET", `/organisations/${org}`], ["GET", `/organisations/${org}/history`], ["PATCH", `/organisations/${org}`, { name: "Mine" }], ["POST", `/organisations/${org}/invites`, { name: "Me", email: "me@example.test" }], ["PATCH", `/organisations/${org}/contacts/${des}`, { active: false }], ["POST", `/organisations/${other}/jobs`, REQUEST],
    ["GET", "/team"], ["PATCH", `/team/${des}`, { role: "owner" }], ["GET", "/settings"], ["PATCH", "/settings", {}], ["GET", "/log"], ["GET", "/reports"],
  ];
  for (const [who, c] of [["sam", sam], ["stray", stray]] as const)
    for (const [m, path, b] of tries) expect(["not_found", "forbidden"], `${who}: ${m} ${path}`).toContain(await code(call(m, `/api/v1${path}`, c, b)));
  expect(await code(call("POST", "/api/v1/jobs", sam, { ...REQUEST, uploadIds: [waiting] }))).toBe("not_found"); // someone else's file
  expect(await Promise.all(["jobs", "files", "proofs", "comments", "messages", "activity", "stages", "uploads"].map(count))).toEqual(before);

  // Extra fields in a request change nothing about the person
  await ok("PATCH", "/me", sam, { name: "Sam", role: "owner", orgId: org, clientId: org, email: "owner@example.test", active: true });
  expect(await whoami(sam)).toMatchObject({ role: "client", email: "sam@example.test", organisation: { id: other } });
  // Odd addresses and database tricks are only text
  for (const path of ["/jobs/%E0%A4%A", "/jobs/..%2Fteam", "/jobs/'%20or%201=1--", "/files/__proto__/download", "/jobs?q=%25';drop%20table%20jobs;--"]) expect((await call("GET", `/api/v1${path}`, sam)).status, path).toBeLessThan(500);
  await ok("POST", `/jobs/${id}/messages`, client, { body: "'); drop table jobs;-- <script>alert(1)</script>" });
  expect(await count("jobs")).toBe(1);
  // Links that run code are refused
  for (const cloudFolderUrl of ["javascript:alert(1)", "data:text/html,x", "http://plain.example.test"]) expect((await call("POST", "/api/v1/jobs", client, { ...REQUEST, brief: { ...REQUEST.brief, cloudFolderUrl } })).status, cloudFolderUrl).toBe(422);
  // A changed or made-up session is nobody
  for (const c of [client.replace(/.{4};?$/, "AAAA"), "better-auth.session_token=made.up"]) expect((await call("GET", "/api/v1/jobs", c)).status).toBe(401);
});

test("attack: database commands and code typed into any field, search or address stay plain text", async () => {
  const { own, org, des, client } = await studioOf4();
  await addClient(own, { ...CLIENT, name: "Hidden Rival", contact: { name: "Sam", email: "sam@example.test" } });
  await ok("POST", "/jobs", await signIn("sam@example.test"), { ...REQUEST, title: "Rival secret job" });
  const { id } = await ok("POST", "/jobs", client, REQUEST);
  const tables = ["users", "clients", "jobs", "sessions", "audit_log"];
  const roles = async () => (await lite.query(`select email, role, active from users order by email`)).rows;
  const before = [await roles(), await count("clients"), await count("jobs")];
  const EVIL = ["' OR '1'='1", "'; drop table jobs; --", "' union select email, role from users --", "1; update users set role='owner' --", "$1", '"; select pg_sleep(5); --', "%' or 1=1 --", "\\'; --", "{{7*7}}${7*7}", "<img src=x onerror=alert(1)>", "../../etc/passwd", "\u0000\r\nSet-Cookie: a=b", "__proto__"];
  const leaked = /Rival|sam@example|postgres|syntax error|pg_|stack|node_modules/i;
  const safe = async (what: string, res: Response) => {
    // What this person typed themself may come back to them
    const text = EVIL.reduce((t, x) => t.replaceAll(JSON.stringify(x).slice(1, -1), "").replaceAll(JSON.stringify(x.trim()).slice(1, -1), ""), await res.text());
    expect(res.status, `${what}: ${text}`).toBeLessThan(500);
    expect(text, what).not.toMatch(leaked);
    expect(res.headers.get("set-cookie") ?? "", what).not.toContain("a=b");
  };
  const api = (m: string, path: string, c: string, b?: unknown) => call(m, `/api/v1${path}`, c, b);
  for (const x of EVIL) {
    const q = encodeURIComponent(x);
    // Addresses and searches, as a client
    for (const path of [`/jobs?q=${q}`, `/jobs?status=${q}&view=${q}&assignee=${q}&org=${q}`, `/jobs/${q}`, `/jobs/${q}/files?kind=${q}`, `/proofs/${q}`, `/files/${q}/download`, `/files?org=${q}`, `/organisations/${q}`, `/auth/session?tz=${q}`, `/notifications?unread=${q}`]) await safe(path, await api("GET", path, client));
    // The same as an owner, on the pages only owners have. They may see every client, so only errors count
    for (const path of [`/log?q=${q}&org=${q}&kind=${q}&person=${q}&days=${q}`, `/reports?weeks=${q}&org=${q}&service=${q}`, `/organisations/${q}/history`]) expect((await api("GET", path, own)).status, path).toBeLessThan(500);
    // Every kind of form
    await safe("request", await api("POST", "/jobs", client, { ...REQUEST, title: `t ${x}`, brief: { description: `A long enough description ${x}`, format: x, quantity: x, brandGuidelines: x }, uploadIds: [] }));
    await safe("request id", await api("POST", "/jobs", client, { ...REQUEST, timeZone: x, uploadIds: [x] }));
    await safe("message", await api("POST", `/jobs/${id}/messages`, client, { body: x }));
    await safe("name", await api("PATCH", "/me", client, { name: x, timeZone: x }));
    await safe("upload", await api("POST", "/uploads", client, { fileName: x, mimeType: x, sizeBytes: 9, purpose: "brief_asset", jobId: id }));
    expect((await api("PATCH", `/organisations/${org}`, own, { name: `Fern ${x}`, agreement: { engagementModel: "project", whiteLabelNotes: x } })).status).toBeLessThan(500);
    expect((await api("PATCH", `/team/${des}`, own, { name: x })).status).toBeLessThan(500);
    await safe("quote form", await call("POST", "/api/public/v1/enquiries", "", { name: `N ${x}`, email: `a${x}@example.test`, company: x, country: x, brief: x, consent: true }, { "X-Forwarded-For": x.replace(/[^\x20-\x7e]/g, "") }));
  }
  // Lists, objects and numbers where text belongs, and fields nobody offered
  for (const odd of [{ $ne: null }, ["a", "b"], 7, true, null, { toString: "x" }, "x".repeat(6000)]) {
    for (const [m, path, b] of [["POST", "/jobs", { ...REQUEST, title: odd, uploadIds: odd }], ["POST", `/jobs/${id}/messages`, { body: odd }], ["PATCH", "/me", { name: odd, timeZone: odd, notificationPrefs: odd }], ["POST", "/uploads", { fileName: odd, sizeBytes: odd, purpose: odd }], ["POST", "/notifications/read", { ids: odd }], ["POST", `/jobs/${id}/cancel`, { reason: odd }], ["PATCH", `/jobs/${id}`, odd]] as const) await safe(`${m} ${path} ${JSON.stringify(odd)?.slice(0, 30)}`, await api(m, path, client, b));
  }
  await safe("made-up columns", await api("PATCH", `/organisations/${org}`, own, { 'name" = \'x\' --': 1, id: "org_x", createdAt: "2000-01-01", __proto__: { role: "owner" } }));
  expect(({} as { role?: string }).role).toBeUndefined();

  // Every table is still there, and nobody gained or lost anything. Titles were kept exactly as typed
  for (const t of tables) expect(await count(t), t).toBeGreaterThan(0);
  expect((await roles())).toEqual(before[0]);
  expect(await count("clients")).toBe(before[1]);
  expect((await ok("GET", "/jobs", client)).items.map((j: { title: string }) => j.title)).toContain("t '; drop table jobs; --");
}, 60_000);
