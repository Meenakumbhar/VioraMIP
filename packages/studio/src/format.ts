/** The two formats that also appear in saved history. */
export function fmtDate(iso: string, timeZone?: string, withTime = true) {
  return new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}), ...(timeZone ? { timeZone } : {}) }).format(new Date(iso));
}

/** An upload limit in whole units. */
export const fmtLimit = (mb: number) => (mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`);
