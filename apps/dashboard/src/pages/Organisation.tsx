import { useOrganisation } from "../api.ts";
import { AgreementPanel, ContactsList, ORG_TYPE } from "../components/OrgDetails.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { plural } from "../lib/format.ts";
import { ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";

/** Client's own organisation (read-only for now). */
export default function Organisation() {
  const q = useOrganisation();
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  const o = q.data;
  return (
    <>
      <PageHeader title={o.name} crumb={`${ORG_TYPE[o.type]} · ${plural(o.openJobs, "open job")}`} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <AgreementPanel org={o} />
        <Panel title="Colleagues" flush>
          <ContactsList org={o} />
          <p className="border-t border-rule px-5 py-3 text-xs text-muted">To add a colleague, ask your Viora contact.</p>
        </Panel>
      </div>
    </>
  );
}
