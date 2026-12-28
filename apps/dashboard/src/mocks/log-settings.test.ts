/** Step A6: the activity log and the studio settings (docs/blueprint/09 §4). */
import { LogEntry, StudioSettings, type ClientRecord, type LogFilter, type Me } from "@viora/contracts";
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
const { logCsv } = await import("../lib/report.ts");

const seeded = JSON.stringify(db());
beforeEach(() => {
  sessionStorage.clear();
  saveDb(JSON.parse(seeded));
  as("neha");
});
const as = (name: string) => handle("POST", "/auth/login", { email: `${name}@example.test`, password: "x" });
const get = <T>(path: string) => handle("GET", path, undefined) as T;
const log = (f: Partial<LogFilter> = {}) => get<{ items: LogEntry[]; total: number }>(`/log?${new URLSearchParams(Object.entries({ days: 0, ...f }).map(([k, v]) => [k, String(v)]))}`);
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { code: string }).code;
  }
  return "allowed";
};

describe("activity log", () => {
  it("holds every job event and every other change, newest first", () => {
    const { items, total } = log();
    expect(total).toBe(db().activity.length + db().audit.length);
    expect(items).toHaveLength(total);
    for (const e of items) LogEntry.parse(e);
    expect(items.map((e) => e.at)).toEqual(items.map((e) => e.at).sort().reverse());
  });

  it("filters by period, person, client, kind and words, and shows a page at a time", () => {
    const all = log().items;
    const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
    expect(log({ days: 7 }).total).toBe(all.filter((e) => e.at >= week).length);
    expect(get<{ total: number }>("/log").total).toBe(log({ days: 30 }).total);
    expect(log({ by: "usr_vikram" }).items).toEqual(all.filter((e) => e.actor.id === "usr_vikram"));
    expect(log({ org: "org_meridian" }).items).toEqual(all.filter((e) => e.organisation?.id === "org_meridian"));
    for (const kind of ["job", "proof", "client", "team", "settings"] as const) {
      const found = log({ kind }).items;
      expect(found.length, kind).toBeGreaterThan(0);
      expect(found).toEqual(all.filter((e) => e.kind === kind));
    }
    expect(new Set(log({ q: "job-0142" }).items.map((e) => e.job?.number))).toEqual(new Set(["JOB-0142"]));
    expect(log({ limit: 50 })).toEqual({ items: all.slice(0, 50), total: all.length });
    expect(code(() => get("/log?days=5"))).toBe("validation_failed");
  });

  it("can't be changed by anyone", () => {
    const first = log().items[0]!;
    for (const method of ["POST", "PATCH", "PUT", "DELETE"]) for (const path of ["/log", `/log/${first.id}`]) expect(code(() => handle(method, path, { text: "x" }))).toBe("not_found");
    expect(log().items[0]).toEqual(first);
  });

  it("says what a due date moved from and to, and records invites accepted and account changes", () => {
    const j = db().jobs.find((x) => x.number === "JOB-0142")!;
    handle("PATCH", `/jobs/${j.id}`, { dueAt: "2030-01-15T10:00:00.000Z", dueReason: "Press slot moved" });
    expect(log().items[0]).toMatchObject({ note: "Press slot moved", kind: "job" });
    expect(log().items[0]!.text).toMatch(/^changed the due date from \w+ \d+ to Jan 15$/);
    as("dev");
    handle("PATCH", "/me", { name: "Dev R. Rao", timeZone: "Europe/London" });
    handle("PATCH", "/me", { name: "Dev R. Rao" }); // nothing changed, nothing logged
    as("neha");
    expect(log({ by: "usr_dev" }).items.map((e) => e.text).sort()).toEqual(["accepted the invite", "changed their name from Dev Rao to Dev R. Rao", "changed their time zone from Asia/Kolkata to Europe/London"]);
  });

  it("exports the same entries, with formulas made harmless", () => {
    const [e] = log({ kind: "client" }).items;
    const csv = logCsv([{ ...e!, at: "2026-12-27T11:35:00.000Z", note: '=HYPERLINK("x")' }], "Asia/Kolkata").split("\r\n");
    expect(csv).toHaveLength(3); // heading, the entry, and the end of the file
    expect(csv[1]).toMatch(/^2026-12-27,17:05,Vikram Iyer,Admin,Changed the standard turnaround from .*,"'=HYPERLINK\(""x""\)",Client,,,Meridian Funeral Care$/);
  });
});

describe("settings", () => {
  const save = (body: object) => handle("PATCH", "/settings", body);

  it("logs only what changed, and refuses values that aren't offered", () => {
    const n = log({ kind: "settings" }).total;
    const s = StudioSettings.parse(get("/settings"));
    save({ ...s, maxUploadMb: 500 });
    expect(log({ kind: "settings" })).toMatchObject({ total: n + 1, items: [{ text: "changed the largest upload from 2 GB to 500 MB", actor: { id: "usr_neha" } }, {}] });
    for (const bad of [{ maxUploadMb: 4096 }, { askAfterMonths: 1 }, { standardTurnaround: " " }, { engagementModel: "free" }]) expect(code(() => save(bad)), JSON.stringify(bad)).toBe("validation_failed");
    expect(get("/settings")).toEqual({ ...s, maxUploadMb: 500 });
  });

  it("enforces the upload limit and tells everyone what it is", () => {
    save({ maxUploadMb: 250 });
    as("priya");
    expect(get<Me>("/me").maxUploadMb).toBe(250);
    const upload = (sizeBytes: unknown) => code(() => handle("POST", "/uploads", { fileName: "a.pdf", mimeType: "application/pdf", sizeBytes, purpose: "brief_asset" }));
    expect(upload(250 * 1024 ** 2)).toBe("allowed");
    expect(upload(250 * 1024 ** 2 + 1)).toBe("too_large");
    expect(upload("not a size")).toBe("too_large");
  });

  it("refuses programs and scripts, whoever sends them", () => {
    const upload = (fileName: string, purpose = "brief_asset") => code(() => handle("POST", "/uploads", { fileName, mimeType: "application/pdf", sizeBytes: 10, purpose }));
    for (const who of ["priya", "arjun"] as const) {
      as(who);
      for (const bad of ["setup.exe", "Logo.pdf.EXE", "run.bat", "a.js", "a.vb", "a.vbs", "a.lnk", "tool.exe. .", "disk.vhd"]) expect(upload(bad), bad).toBe("risky_file");
      for (const fine of ["logo.ai", "book.indd", "photos.zip", "art.eps", "logo.svg", "list.xlsx", "exe", "my.exe notes.pdf", "a.json", "font.otf", "a.psd"]) expect(upload(fine), fine).toBe("allowed");
    }
    expect(upload("final.exe", "deliverable")).toBe("risky_file");
  });

  it("gives new clients the defaults and leaves existing agreements alone", () => {
    const agreements = () => get<{ items: ClientRecord[] }>("/organisations").items.map((c) => c.agreement);
    const before = agreements();
    save({ engagementModel: "monthly", standardTurnaround: "2 business days" });
    as("vikram"); // admins fill in the form, so they get these two and nothing else
    expect(get("/settings/new-client")).toEqual({ engagementModel: "monthly", standardTurnaround: "2 business days" });
    expect(agreements()).toEqual(before);
  });
});
