/** Display helpers. Dates show in the signed-in user's own time zone (blueprint 07 §1). */
export function fmtDate(iso: string, timeZone?: string, withTime = true) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}), ...(timeZone ? { timeZone } : {}) }).format(new Date(iso));
}

const rtf = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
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

export const isOverdue = (dueAt: string, status: string) => Date.parse(dueAt) < Date.now() && ["submitted", "scoping", "in_design", "proof_ready", "changes_requested", "approved", "printing"].includes(status);

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
