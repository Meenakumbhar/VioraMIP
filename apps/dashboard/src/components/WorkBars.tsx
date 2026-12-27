import { Link } from "@tanstack/react-router";
import type { UserSummary, Workload } from "@viora/contracts";
import { plural } from "../lib/format.ts";

export const HOLD = "bg-[#b9c3ce]";
const PARTS = [["overdue", "bg-danger", "overdue"], ["soon", "bg-gold", "due in 48 hours"], ["later", "bg-blue", "due later"], ["held", HOLD, "on hold"]] as const;
const total = (w: Workload) => PARTS.reduce((n, [k]) => n + w[k], 0);
export const describeLoad = (w: Workload) => PARTS.filter(([k]) => w[k]).map(([k, , label]) => `${w[k]} ${label}`).join(", ");

/** One block per job, colored by how soon it is due. */
export function WorkBars({ load, className = "", block = "max-w-11 flex-1" }: { load: Workload; className?: string; block?: string }) {
  if (!total(load)) return null;
  return (
    <>
      <span className={`flex gap-0.5 ${className}`} aria-hidden="true">
        {PARTS.flatMap(([k, color]) => Array.from({ length: load[k] }, (_, i) => <span key={k + i} className={`h-2.5 rounded-[3px] ${block} ${color}`} />))}
      </span>
      <span className="sr-only">{describeLoad(load)}</span>
    </>
  );
}

/** "3 jobs" or "1 to check", opening those jobs. No person means the jobs without a designer. */
export function WorkLink({ person, load, none = "Free", className = "hover:underline hover:underline-offset-4" }: { person?: UserSummary | undefined; load: Workload; none?: string; className?: string }) {
  const n = total(load);
  if (!n) return none;
  const checks = person?.role === "proofreader";
  return (
    <Link to="/jobs" search={checks ? { proofreader: person!.id, status: ["internal_check"] } : { view: "open", assignee: person?.id ?? "none" }} className={className}>
      {checks ? `${n} to check` : plural(n, "job")}
      <span className="sr-only">, {person?.name ?? "no designer"}</span>
    </Link>
  );
}
