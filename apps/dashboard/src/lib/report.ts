import type { LogEntry, LogKind, Report, ReportFigures, ReportStage } from "@viora/contracts";
import { reportBarWeeks, SERVICE_LABEL } from "@viora/contracts";
import { fmtDate } from "./format.ts";

/** One place for names and rounding, so the CSV always matches the screen. */
export const STAGE_LABEL: Record<ReportStage, string> = {
  submitted: "Waiting to be assigned",
  in_design: "In design",
  internal_check: "Internal check",
  proof_ready: "Client review",
  changes_requested: "Changes",
  approved: "Approved, final files",
  printing: "Printing",
};
export const percent = (n: number, of: number) => Math.round((n / of) * 100);
export const one = (n: number) => n.toFixed(1);

/** Quotes a cell, and stops a name such as "=1+1" from running as a formula when the file is opened in a spreadsheet. */
const cell = (v: string | number) => {
  const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

const lines = (rows: (string | number)[][]) => rows.map((r) => r.map(cell).join(",")).join("\r\n");

export const KIND_LABEL: Record<LogKind, string> = { job: "Job", proof: "Proof", client: "Client", team: "Team", settings: "Settings" };
export const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One line per change. Dates are year first, so a spreadsheet sorts them correctly. */
export function logCsv(entries: LogEntry[], timeZone: string): string {
  const day = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone });
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
  const row = (e: LogEntry) => {
    const at = new Date(e.at);
    return [day.format(at), time.format(at), e.actor.name, sentence(e.actor.role), sentence(e.text), e.note ?? "", KIND_LABEL[e.kind], e.job?.number ?? "", e.job?.title ?? "", e.organisation?.name ?? ""];
  };
  return lines([["Date", `Time (${timeZone})`, "Who", "Role", "What changed", "Detail", "Kind", "Job", "Title", "Client"], ...entries.map(row)]) + "\r\n";
}

/** Everything on the screen, one block per section. */
export function reportCsv(r: Report, filters: string[], tz: string, weeks: number): string {
  const day = (iso: string) => `${fmtDate(iso, tz, false)} ${new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: tz }).format(new Date(iso))}`;
  const head = ["Delivered", "On time", "On time %", "On time by original date", "Turnaround (days)", "First-time approval", "First-time approval %", "Client revision rounds", "Proofs checked", "Caught internally"];
  const row = (name: string, f: ReportFigures) => [name, f.delivered, f.onTime, percent(f.onTime, f.delivered), f.onTimeOriginal, one(f.turnaroundDays), f.firstTime, percent(f.firstTime, f.delivered), one(f.revisionRounds), f.checked, f.returned];
  const blocks: (string | number)[][][] = [
    [["Viora report", `${day(r.from)} to ${day(r.to)}`], ["Filters", filters.join("; ")]],
    [["Period", ...head], ...(r.current ? [row("This period", r.current)] : []), ...(r.previous ? [row("Period before", r.previous)] : [])],
    [[reportBarWeeks(weeks) > 1 ? "Two weeks from" : "Week of", "On time", "Late"], ...r.weeks.map((w) => [day(w.start), w.onTime, w.late])],
    [["Late job", "Title", "Client"], ...r.late.map((j) => [j.number, j.title, j.organisation.name])],
    [["Stage", "Average hours per job", "Waiting on"], ...r.stages.map((s) => [STAGE_LABEL[s.stage], Math.round(s.hours), s.waitingOn === "client" ? "Client" : "Us"])],
    [["Client", ...head], ...r.clients.map((c) => row(c.organisation.name, c.figures))],
    [["Service", ...head], ...r.services.map((s) => row(SERVICE_LABEL[s.service], s.figures))],
    [["Designer", ...head], ...r.designers.map((d) => row(d.person.name, d.figures))],
    [["Proofreader", "Proofs checked", "Returned", "Usual check (hours)"], ...r.proofreaders.map((p) => [p.person.name, p.checked, p.returned, p.usualHours === undefined ? "" : Math.round(p.usualHours)])],
  ];
  return blocks.map(lines).join("\r\n\r\n") + "\r\n";
}

export function saveCsv(name: string, csv: string) {
  // The mark at the start tells Excel the file is UTF-8, so accents and dashes survive.
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}
