import type { JobStatus } from "@viora/contracts";

/** One badge per job status (lifecycle: docs/blueprint/03-site-architecture.md §3.2). Text + tint — never colour alone. */
const STATUS: Record<JobStatus, { label: string; className: string }> = {
  submitted: { label: "Submitted", className: "bg-offwhite text-muted ring-1 ring-rule" },
  in_design: { label: "In design", className: "bg-blue-50 text-blue-hover" },
  internal_check: { label: "Internal check", className: "bg-blue-50 text-plum" },
  proof_ready: { label: "Proof ready", className: "bg-warning-50 text-warning" },
  changes_requested: { label: "Changes requested", className: "bg-warning-50 text-warning ring-1 ring-warning/30" },
  approved: { label: "Approved", className: "bg-success-50 text-success" },
  printing: { label: "Printing", className: "bg-success-50 text-success" },
  delivered: { label: "Delivered", className: "bg-success-50 text-success ring-1 ring-success/30" },
  closed: { label: "Closed", className: "bg-offwhite text-muted" },
  on_hold: { label: "On hold", className: "bg-offwhite text-charcoal ring-1 ring-input-border/40" },
  cancelled: { label: "Cancelled", className: "bg-danger-50 text-danger" },
};

/** `client`: they asked for the changes, so to them it is work under way. */
export function StatusBadge({ status, client = false }: { status: JobStatus; client?: boolean }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex h-6 items-center gap-1.5 rounded-pill px-2.5 text-xs font-semibold whitespace-nowrap ${s.className}`}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {client && status === "changes_requested" ? "Changes in progress" : s.label}
    </span>
  );
}

export const STATUS_LABEL = Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.label])) as Record<JobStatus, string>;
