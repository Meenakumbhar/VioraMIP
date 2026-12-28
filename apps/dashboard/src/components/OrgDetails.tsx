import { SERVICE_LABEL, type Organisation } from "@viora/contracts";
import type { ReactNode } from "react";
import { useMe } from "../api.ts";
import { Avatar, Panel } from "./ui/Panel.tsx";

export const ENGAGEMENT: Record<string, string> = { project: "Project-based", monthly: "Monthly design support", overflow_urgent: "Overflow & urgent", dedicated_white_label: "Dedicated / white-label" };
export const ORG_TYPE: Record<string, string> = {
  newspaper_publisher: "Newspaper publisher",
  magazine_publisher: "Magazine publisher",
  commercial_printer: "Commercial printer",
  book_specialist_publisher: "Book / specialist publisher",
  agency: "Agency",
  corporate_in_house: "Corporate / in-house",
  funeral_memorial: "Funeral / memorial provider",
  brand_organisation: "Brand / organization",
  other: "Other",
};

/** The agreement, on the client's own page and on the studio's page for that client. */
export function AgreementPanel({ org, action, narrow = false }: { org: Organisation; action?: ReactNode; narrow?: boolean }) {
  const a = org.agreement;
  const isStaff = useMe().role !== "client";
  const rows: [string, string | undefined][] = [
    ["Main service", SERVICE_LABEL[org.mainService]],
    ["Engagement model", ENGAGEMENT[a.engagementModel]],
    ["Standard turnaround", a.standardTurnaround],
    ["File specifications", a.fileSpecs],
    ...(isStaff ? [["White-label notes", a.whiteLabelNotes] as [string, string | undefined]] : []),
  ];
  return (
    <Panel title="Agreement" action={action}>
      <dl className={`grid gap-4 text-small ${narrow ? "" : "sm:grid-cols-2"}`}>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs font-semibold tracking-wider text-muted uppercase">{k}</dt>
            <dd className="mt-1 text-navy">{v || "—"}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export function ContactsList({ org }: { org: Organisation }) {
  return (
    <ul className="divide-y divide-rule">
      {org.contacts.map((c) => (
        <li key={c.id} className="flex items-center gap-3 px-5 py-3 text-small">
          <Avatar name={c.name} size="sm" />
          <span className="font-semibold text-navy">{c.name}</span>
          <span className="ml-auto text-muted">{c.email}</span>
        </li>
      ))}
    </ul>
  );
}
