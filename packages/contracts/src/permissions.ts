import type { Role } from "./enums.ts";

/**
 * Who may do what (docs/blueprint/09 §2). The API enforces this list; the screens use it to hide what would be refused.
 * "Assigned" and "own organisation" limits are about which jobs a person can see at all, so they sit on top of this.
 */
export const PERMISSIONS = {
  /** See every job. Everyone else sees assigned jobs, or their own organisation's. */
  "jobs.viewAll": ["owner", "admin"],
  /** Starting jobs, people, deadlines, service, stage changes, cancelling. */
  "jobs.manage": ["owner", "admin"],
  /** Upload proofs and final files, mark comments fixed. */
  "jobs.work": ["owner", "admin", "designer"],
  "jobs.request": ["client"],
  "proofs.comment": ["owner", "admin", "designer", "client"],
  /** Pass or return a proof before the client sees it. Never on a proof you uploaded yourself. */
  "proofs.check": ["owner", "admin", "proofreader"],
  /** Send a proof straight to the client. Always needs a reason. */
  "proofs.skipCheck": ["owner", "admin"],
  "proofs.decide": ["client"],
  /** Record a decision the client gave by phone or email. Always needs a reason. */
  "proofs.decideOnBehalf": ["owner", "admin"],
  /** Work reports for the whole studio. */
  "reports.view": ["owner", "admin"],
  /** Who changed what. Nobody may change the log itself. */
  "log.view": ["owner", "admin"],
  "settings.manage": ["owner"],
  "clients.manage": ["owner", "admin"],
  "team.manage": ["owner", "admin"],
  /** Add, change or remove owners and admins. */
  "team.manageAdmins": ["owner"],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof PERMISSIONS;

export const can = (role: Role, action: Permission) => (PERMISSIONS[action] as readonly Role[]).includes(role);
