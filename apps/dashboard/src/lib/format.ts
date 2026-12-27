/** Display helpers. Dates show in the signed-in user's own time zone (blueprint 07 §1). */
export function fmtDate(iso: string, timeZone?: string, withTime = true) {
  return new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}), ...(timeZone ? { timeZone } : {}) }).format(new Date(iso));
}

/** Whole calendar days from today to `iso`, as seen in `timeZone` (0 = today, negative = past). */
export function dayDiff(iso: string, timeZone?: string, from: number = Date.now()) {
  const day = (t: number) => Date.parse(new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(t));
  return Math.round((day(Date.parse(iso)) - day(from)) / 86_400_000);
}

/** "today, 10:55 PM", "tomorrow, 10:55 PM", or the date. */
export function fmtDue(iso: string, timeZone?: string) {
  const d = dayDiff(iso, timeZone);
  if (d !== 0 && d !== 1) return fmtDate(iso, timeZone);
  return `${d ? "tomorrow" : "today"}, ${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(iso))}`;
}

const rtf = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });
export function fmtRelative(iso: string) {
  const mins = Math.round((Date.parse(iso) - Date.now()) / 60_000);
  const abs = Math.abs(mins);
  if (abs < 60) return rtf.format(mins, "minute");
  if (abs < 60 * 24) return rtf.format(Math.round(mins / 60), "hour");
  return rtf.format(Math.round(mins / 1440), "day");
}

export function fmtSize(bytes: number) {
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n < 10 && i ? n.toFixed(1) : Math.round(n)} ${units[i]}`;
}

/** An upload limit in whole units. */
export const fmtLimit = (mb: number) => (mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`);

export const isOverdue = (dueAt: string, status: string) => Date.parse(dueAt) < Date.now() && ["submitted", "in_design", "internal_check", "proof_ready", "changes_requested", "approved", "printing"].includes(status);

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Two days or more reads better in days. */
export const fmtHours = (h: number) => (h < 1 ? "under an hour" : Math.round(h) < 48 ? plural(Math.round(h), "hour") : plural(Math.round(h / 24), "day"));

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
