import { SERVICE_LABEL, type Organisation } from "@viora/contracts";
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
  brand_organisation: "Brand / organisation",
  other: "Other",
};

/** Read-only agreement + contacts, shared by the client's Organisation page and the admin client detail. */
export function AgreementPanel({ org }: { org: Organisation }) {
  const a = org.agreement;
  const rows: [string, string | undefined][] = [
    ["Main service", SERVICE_LABEL[org.mainService]],
    ["Engagement model", ENGAGEMENT[a.engagementModel]],
    ["Revision rounds per job", String(a.revisionsAllowedDefault)],
    ["Standard turnaround", a.standardTurnaround],
    ["File specifications", a.fileSpecs],
    ["White-label notes", a.whiteLabelNotes],
  ];
  return (
    <Panel title="Agreement">
      <dl className="grid gap-4 text-small sm:grid-cols-2">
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
