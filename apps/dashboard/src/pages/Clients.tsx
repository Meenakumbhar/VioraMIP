import { Link } from "@tanstack/react-router";
import { useOrganisations } from "../api.ts";
import { ENGAGEMENT, ORG_TYPE } from "../components/OrgDetails.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";

/** D8 Clients (admin). */
export default function Clients() {
  const q = useOrganisations();
  return (
    <>
      <PageHeader title="Clients" />
      <Panel flush>
        {q.isPending ? (
          <Loading />
        ) : q.isError ? (
          <ErrorState error={q.error} retry={q.refetch} />
        ) : (
          <table className="w-full text-left text-small">
            <thead className="bg-offwhite text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-5 py-3 font-semibold">Organisation</th>
                <th className="hidden px-5 py-3 font-semibold md:table-cell">Type</th>
                <th className="hidden px-5 py-3 font-semibold md:table-cell">Engagement</th>
                <th className="px-5 py-3 font-semibold">Active jobs</th>
              </tr>
            </thead>
            <tbody>
              {q.data.items.map((o) => (
                <tr key={o.id} className="border-t border-rule">
                  <td className="px-5 py-3.5">
                    <Link to="/clients/$clientId" params={{ clientId: o.id }} className="font-semibold text-navy hover:text-blue hover:underline">
                      {o.name}
                    </Link>
                    <span className="block text-xs text-muted">{o.country}</span>
                  </td>
                  <td className="hidden px-5 py-3.5 md:table-cell">{ORG_TYPE[o.type]}</td>
                  <td className="hidden px-5 py-3.5 md:table-cell">{ENGAGEMENT[o.agreement.engagementModel]}</td>
                  <td className="px-5 py-3.5 font-semibold text-navy">{o.activeJobs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}
