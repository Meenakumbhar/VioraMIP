/** Step A5: the rules for clients, contacts, jobs made for a client, and the team (docs/blueprint/09 §4). */
import type { ActivityEvent, ClientRecord, HistoryEvent, Job, Organisation, TeamRecord } from "@viora/contracts";
import { beforeEach, describe, expect, it } from "vitest";

class MemStorage {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
  clear = () => this.m.clear();
}
Object.assign(globalThis, { localStorage: new MemStorage(), sessionStorage: new MemStorage() });
const { handle } = await import("./handlers.ts");
const { loadDb: db, saveDb } = await import("./db.ts");

const seeded = JSON.stringify(db());
beforeEach(() => {
  sessionStorage.clear();
  saveDb(JSON.parse(seeded));
});
const as = (name: string) => handle("POST", "/auth/login", { email: `${name}@example.test`, password: "x" });
const get = <T>(path: string) => handle("GET", path, undefined) as T;
const patch = (path: string, body: object) => handle("PATCH", path, body);
const refused = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { code: string }).code;
  }
  return "allowed";
};
const DONE = ["delivered", "closed", "cancelled"];
const open = (match: (j: ReturnType<typeof db>["jobs"][number]) => boolean) => db().jobs.filter((j) => !DONE.includes(j.status) && match(j));
const soon = () => new Date(Date.now() + 9 * 86_400_000).toISOString();
const request = { title: "Phoned in", brief: { description: "A leaflet like the one from last month." }, priority: "standard", timeZone: "Europe/London" };
const start = { serviceCategory: "digital_design", assigneeId: "usr_rahul", proofreaderId: "usr_kavya" };
const client = { name: "Fernhill Books", type: "book_specialist_publisher", country: "IE", mainService: "creative_design", agreement: { engagementModel: "project" }, contact: { name: "Orla Byrne", email: "orla@example.test" } };

describe("clients", () => {
  it("can't be archived with open jobs, even one on hold; then contacts lose access and everything is kept", () => {
    as("vikram");
    expect(refused(() => patch("/organisations/org_meridian", { archived: true }))).toBe("open_jobs");
    const [last, ...rest] = open((j) => j.organisation.id === "org_meridian");
    for (const j of rest) handle("POST", `/jobs/${j.id}/cancel`, {});
    patch(`/jobs/${last!.id}`, { status: "on_hold" });
    expect(refused(() => patch("/organisations/org_meridian", { archived: true }))).toBe("open_jobs");
    handle("POST", `/jobs/${last!.id}/cancel`, {});
    const kept = [db().jobs.length, db().files.length, db().activity.length];

    as("grace");
    const session = sessionStorage.getItem("viora.demo.session")!;
    as("vikram");
    patch("/organisations/org_meridian", { archived: true });
    expect([db().jobs.length, db().files.length, db().activity.length]).toEqual(kept);
    for (const [path, body] of [["/invites", { name: "A", email: "a@example.test" }], ["/jobs", { ...request, dueAt: soon(), askedById: "usr_grace" }]] as const) expect(refused(() => handle("POST", `/organisations/org_meridian${path}`, body))).toBe("archived");
    expect(refused(() => patch("/organisations/org_meridian", { name: "New name" }))).toBe("archived");
    sessionStorage.setItem("viora.demo.session", session); // already signed in when it happened
    expect(refused(() => get("/jobs"))).toBe("unauthenticated");
    expect(refused(() => as("grace"))).toBe("invalid_credentials");

    as("vikram");
    patch("/organisations/org_meridian", { archived: false });
    expect(refused(() => as("grace"))).toBe("allowed");
  });

  it("adds a client with an invited contact, and refuses a name or email that is taken", () => {
    as("vikram");
    const c = handle("POST", "/organisations", client) as ClientRecord;
    expect(c).toMatchObject({ name: "Fernhill Books", openJobs: 0, contacts: [{ name: "Orla Byrne", active: true }] });
    expect(c.contacts[0]!.invitedAt).toBeTruthy();
    const other = { ...client, contact: { name: "Two", email: "two@example.test" } };
    expect(refused(() => handle("POST", "/organisations", { ...other, name: "fernhill books" }))).toBe("validation_failed");
    expect(refused(() => handle("POST", "/organisations", { ...other, name: "Another", contact: { name: "Two", email: "ORLA@example.test" } }))).toBe("validation_failed");
    expect(db().orgs.filter((o) => o.name === "Another")).toEqual([]); // nothing half saved
    as("orla");
    expect(get<Organisation>("/organisation").name).toBe("Fernhill Books");
    expect(get<{ items: unknown[] }>("/jobs").items).toEqual([]);
    expect(db().users.find((u) => u.email === "orla@example.test")!.invitedAt).toBeUndefined(); // signing in accepts it
  });

  it("renames a client everywhere, and says in the history what changed", () => {
    as("vikram");
    patch("/organisations/org_calder", { name: "Calder Print", agreement: { standardTurnaround: "2 business days", fileSpecs: "SECRET long text" } });
    expect(new Set(db().jobs.filter((j) => j.organisation.id === "org_calder").map((j) => j.organisation.name))).toEqual(new Set(["Calder Print"]));
    const items = get<{ items: HistoryEvent[] }>("/organisations/org_calder/history").items;
    expect(items.slice(0, 3).map((h) => h.text).sort()).toEqual(["changed the file specifications", "changed the name from Calder Print Works to Calder Print", "changed the standard turnaround from 3 business days to 2 business days"]);
    expect(items.length).toBeGreaterThan(10);
    const theirs = new Set(db().jobs.filter((j) => j.organisation.id === "org_calder").map((j) => j.id));
    expect(items.every((h) => !h.jobId || theirs.has(h.jobId))).toBe(true);
  });

  it("signs a contact out at once, and hides them from their colleagues", () => {
    as("tom");
    const session = sessionStorage.getItem("viora.demo.session")!;
    as("vikram");
    patch("/organisations/org_northshire/contacts/usr_tom", { active: false });
    expect(refused(() => patch("/organisations/org_northshire/contacts/usr_grace", { active: false }))).toBe("not_found"); // another client's
    expect(refused(() => patch("/organisations/org_northshire/contacts/usr_arjun", { active: false }))).toBe("not_found"); // not a contact at all
    sessionStorage.setItem("viora.demo.session", session);
    expect(refused(() => get("/jobs"))).toBe("unauthenticated");
    as("priya");
    expect(get<Organisation>("/organisation").contacts.map((c) => c.name)).toEqual(["Priya Shah"]);
  });

  it("counts open jobs and lists only that client's files", () => {
    as("neha");
    for (const c of get<{ items: ClientRecord[] }>("/organisations").items) {
      expect(c.openJobs).toBe(open((j) => j.organisation.id === c.id).length);
      expect(c.delivered).toBe(get<{ items: unknown[] }>(`/jobs?report=delivered&org=${c.id}`).items.length);
      expect(c.onTime).toBe(get<{ items: unknown[] }>(`/jobs?report=on_time&org=${c.id}`).items.length);
      expect(get<{ items: { job: Job }[] }>(`/files?org=${c.id}`).items.every((f) => f.job.organisation.id === c.id)).toBe(true);
    }
  });
});

describe("a job made for a client", () => {
  const make = (extra: object = {}) => handle("POST", "/organisations/org_northshire/jobs", { ...request, dueAt: soon(), askedById: "usr_tom", ...extra }) as Job;
  const told = (user: string, j: Job) => db().notifications.filter((n) => n.userId === user && n.jobId === j.id).map((n) => n.title);

  it("starts at once, tells the client once, and tells only the studio who created it", () => {
    as("vikram");
    const j = make({ start });
    expect(j).toMatchObject({ status: "in_design", service: { category: "digital_design" }, assignee: { id: "usr_rahul" }, proofreader: { id: "usr_kavya" }, revisions: { used: 0 } });
    for (const u of ["usr_priya", "usr_tom"]) expect(told(u, j)).toEqual([`Design has started — ${j.number}`]);
    expect(told("usr_rahul", j)).toHaveLength(1);
    expect(told("usr_kavya", j)).toHaveLength(1);
    expect(db().stages.filter((s) => s.jobId === j.id).map((s) => s.to)).toEqual(["submitted", "in_design"]);
    const created = () => get<{ items: ActivityEvent[] }>(`/jobs/${j.id}/activity`).items.at(-1)!;
    expect(created()).toMatchObject({ actor: { name: "Vikram Iyer" }, text: "created the job", note: "asked for by Tom Reid" });
    as("priya");
    expect(created().actor.name).toBe("Viora studio");
    expect(created().note).toBeUndefined();
  });

  it("waits in the Queue otherwise, on the client's main service", () => {
    as("vikram");
    const j = make();
    expect(j).toMatchObject({ status: "submitted", service: { category: "publication_design" } });
    for (const u of ["usr_priya", "usr_tom", "usr_neha"]) expect(told(u, j)).toEqual([`New job added — ${j.number}`]);
  });

  it("refuses a contact of another client, a past date, or an unsuitable team, and saves nothing", () => {
    as("vikram");
    const n = db().jobs.length;
    for (const bad of [{ askedById: "usr_grace" }, { dueAt: new Date(Date.now() - 1000).toISOString() }, { start: { ...start, assigneeId: "usr_kavya" } }, { start: { ...start, assigneeId: "usr_dev" } }, { start: { ...start, proofreaderId: "usr_rahul" } }, { start: { ...start, assigneeId: "usr_vikram", proofreaderId: "usr_vikram" } }]) expect(refused(() => make(bad)), JSON.stringify(bad)).toBe("validation_failed");
    expect(db().jobs).toHaveLength(n);
  });
});

describe("team", () => {
  it("deactivates someone only with their open jobs handed over", () => {
    as("sneha");
    const session = sessionStorage.getItem("viora.demo.session")!;
    as("vikram");
    const past = db().jobs.filter((j) => j.assignee?.id === "usr_sneha" && DONE.includes(j.status)).length;
    const theirs = open((j) => j.assignee?.id === "usr_sneha").map((j) => j.id);
    expect(theirs.length).toBeGreaterThan(0);
    expect(refused(() => patch("/team/usr_sneha", { active: false }))).toBe("handover_required");
    for (const designerId of ["usr_sneha", "usr_kavya", "usr_dev", "usr_priya", "nobody"]) expect(refused(() => patch("/team/usr_sneha", { active: false, designerId })), designerId).toBe("validation_failed");
    expect(db().users.find((u) => u.id === "usr_sneha")!.active).toBe(true); // refused means unchanged

    expect(patch("/team/usr_sneha", { active: false, designerId: "usr_rahul" })).toMatchObject({ active: false, designing: 0 });
    expect(theirs.every((id) => db().jobs.find((j) => j.id === id)!.assignee!.id === "usr_rahul")).toBe(true);
    expect(db().jobs.filter((j) => j.assignee?.id === "usr_sneha")).toHaveLength(past); // finished work keeps the name
    sessionStorage.setItem("viora.demo.session", session);
    expect(refused(() => get("/jobs"))).toBe("unauthenticated");
    as("vikram");
    patch("/team/usr_sneha", { active: true });
    expect(refused(() => as("sneha"))).toBe("allowed");
  });

  it("hands over checks too, and won't give both parts of a job to one person", () => {
    as("neha");
    expect(refused(() => patch("/team/usr_kavya", { active: false }))).toBe("handover_required");
    patch(`/jobs/${open((j) => j.proofreader?.id === "usr_kavya")[0]!.id}`, { assigneeId: "usr_vikram" });
    expect(refused(() => patch("/team/usr_kavya", { active: false, proofreaderId: "usr_vikram" }))).toBe("validation_failed");
    patch("/team/usr_kavya", { active: false, proofreaderId: "usr_neha" });
    expect(open((j) => j.proofreader?.id === "usr_kavya")).toEqual([]);
  });

  it("asks for a handover when a new role can't do the work, and not when it can", () => {
    as("neha");
    expect(refused(() => patch("/team/usr_arjun", { role: "proofreader" }))).toBe("handover_required");
    expect(patch("/team/usr_arjun", { role: "admin" })).toMatchObject({ role: "admin", designing: open((j) => j.assignee?.id === "usr_arjun").length });
    expect(db().audit[0]!.text).toBe("changed Arjun Mehta's role from designer to admin");
  });

  it("never loses the last owner, and doesn't count one who hasn't accepted", () => {
    as("neha");
    const tries = [{ active: false }, { role: "admin" }];
    for (const t of tries) expect(refused(() => patch("/team/usr_neha", t))).toBe("last_owner");
    handle("POST", "/team/invites", { name: "Second Owner", email: "second@example.test", role: "owner" });
    for (const t of tries) expect(refused(() => patch("/team/usr_neha", t))).toBe("last_owner");
    as("second");
    as("neha");
    expect(refused(() => patch("/team/usr_neha", { role: "admin" }))).toBe("allowed");
    expect(refused(() => patch("/team/usr_neha", { role: "owner" }))).toBe("forbidden"); // an admin now
  });

  it("doesn't let an admin touch owners or admins, or reach a client through the team", () => {
    as("vikram");
    for (const [who, body] of [["usr_neha", { active: false }], ["usr_neha", { role: "designer" }], ["usr_vikram", { role: "owner" }], ["usr_rahul", { role: "admin" }]] as const) expect(refused(() => patch(`/team/${who}`, body))).toBe("forbidden");
    expect(refused(() => patch("/team/usr_priya", { active: false }))).toBe("not_found");
    expect(refused(() => patch("/team/usr_rahul", { role: "client" }))).toBe("validation_failed");
  });

  it("keeps an invited person out of the work until they sign in, and can resend", () => {
    as("neha");
    const dev = () => get<{ items: TeamRecord[] }>("/team").items.find((m) => m.id === "usr_dev")!;
    const before = dev().invitedAt!;
    patch("/team/usr_dev", { resendInvite: true });
    expect(dev().invitedAt! > before).toBe(true);
    expect(refused(() => patch("/team/usr_rahul", { resendInvite: true }))).toBe("not_invited");
    expect(JSON.stringify(get("/organisations/org_calder/designers"))).not.toContain("usr_dev");
    as("dev");
    as("neha");
    expect(dev().invitedAt).toBeUndefined();
    expect(JSON.stringify(get("/organisations/org_calder/designers"))).toContain("usr_dev");
  });
});
