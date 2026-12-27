import type { JobStatus } from "@viora/contracts";

/** Submitted → design → review → approved → printing/delivered. The single source for progress bars and meters. */
export const STAGE_INDEX: Partial<Record<JobStatus, number>> = { submitted: 0, in_design: 1, internal_check: 1, changes_requested: 1, proof_ready: 2, approved: 3, printing: 4, delivered: 5, closed: 5 };

export const OPEN_STATUSES: JobStatus[] = ["submitted", "in_design", "internal_check", "proof_ready", "changes_requested", "approved", "printing", "on_hold"];
