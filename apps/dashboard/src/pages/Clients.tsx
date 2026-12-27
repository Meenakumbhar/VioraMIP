import { Link, useNavigate } from "@tanstack/react-router";
import type { ClientRecord } from "@viora/contracts";
import { useState } from "react";
import { useClients, useMe, type JobsFilter } from "../api.ts";
import { AddClient, countryName } from "../components/ClientForms.tsx";
import { ORG_TYPE } from "../components/OrgDetails.tsx";
import { Button } from "../components/ui/Button.tsx";
import { Dialog } from "../components/ui/Dialog.tsx";
import { Icon } from "../components/ui/Icon.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";
import { Tag, ViewButtons } from "../components/ui/Views.tsx";
import { fmtDate, fmtRelative, plural } from "../lib/format.ts";

/** S3: every client, and how the work is going. */
export default function Clients() {
  const q = useClients();
  const navigate = useNavigate();
  const [view, setView] = useState<"active" | "archived">("active");
  const [adding, setAdding] = useState(false);
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  const active = q.data.items.filter((c) => !c.archivedAt);
  const archived = q.data.items.filter((c) => c.archivedAt);
  const shown = view === "active" ? active : archived;
  return (
    <>
      <PageHeader
        title="Clients"
        sub={`${plural(active.length, "active client")}, ${plural(active.reduce((n, c) => n + c.openJobs, 0), "open job")}`}
        action={
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            <Icon name="plus" className="size-4" />
            Add client
          </Button>
        }
      />
      <ViewButtons label="Which clients" value={view} onChange={setView} options={[["active", `Active ${active.length}`], ["archived", `Archived ${archived.length}`]]} />
      <Panel flush>{shown.length ? <ClientTable clients={shown} /> : <Empty title={view === "active" ? "No clients yet" : "No archived clients"}>{view === "active" ? "Add your first client to start." : "Clients you archive are kept here, and can be restored."}</Empty>}</Panel>
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add a client">
        {adding && <AddClient close={() => setAdding(false)} onAdded={(c) => navigate({ to: "/clients/$clientId", params: { clientId: c.id } })} />}
      </Dialog>
    </>
  );
}

function ClientTable({ clients }: { clients: ClientRecord[] }) {
  const tz = useMe().timeZone;
  const cell = "px-3 py-3 first:pl-5 last:pr-5";
  const num = (c: ClientRecord, value: string | number, what: string, f: JobsFilter) => (
    <Link to="/jobs" search={{ ...f, org: c.id }} className="font-semibold text-blue-hover hover:underline">
      {value}
      <span className="sr-only">
        {" "}
        {what}, {c.name}
      </span>
    </Link>
  );
  return (
    <table className="w-full text-left text-small">
      <thead className="text-xs text-muted">
        <tr>
          <th className={`${cell} font-medium`}>Client</th>
          <th className={`${cell} hidden font-medium lg:table-cell`}>Main contact</th>
          <th className={`${cell} text-right font-medium`}>Open jobs</th>
          <th className={`${cell} hidden text-right font-medium md:table-cell`}>Delivered, 12 weeks</th>
          <th className={`${cell} hidden text-right font-medium md:table-cell`}>On time</th>
          <th className={`${cell} hidden font-medium lg:table-cell`}>Last request</th>
          <th className={`${cell} hidden sm:table-cell`}>
            <span className="sr-only">Needs attention</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {clients.map((c) => {
          const people = c.contacts.filter((p) => p.active);
          const flags = [
            ...(c.overdue ? [<Tag key="o" tone="bad">{c.overdue} overdue</Tag>] : []),
            ...(c.fewer ? [<Tag key="f" tone="warn">Fewer requests</Tag>] : []),
            ...(c.archivedAt ? [<Tag key="a" tone="plain">Archived {fmtDate(c.archivedAt, tz, false)}</Tag>] : []),
          ];
          return (
            <tr key={c.id} className="border-t border-rule">
              <td className={cell}>
                <Link to="/clients/$clientId" params={{ clientId: c.id }} className="font-semibold text-navy hover:underline">
                  {c.name}
                </Link>
                <span className="block text-xs text-muted">
                  {ORG_TYPE[c.type]} · {countryName(c.country)}
                </span>
                {flags.length > 0 && <span className="mt-1.5 flex flex-wrap gap-1 sm:hidden">{flags}</span>}
              </td>
              <td className={`${cell} hidden lg:table-cell`}>
                {people[0]?.name ?? <span className="text-muted">No contacts</span>}
                {people.length > 1 && <span className="text-muted"> +{people.length - 1}</span>}
              </td>
              <td className={`${cell} text-right`}>{num(c, c.openJobs, "open jobs", { view: "open" })}</td>
              <td className={`${cell} hidden text-right md:table-cell`}>{num(c, c.delivered, "delivered in the last 12 weeks", { report: "delivered" })}</td>
              <td className={`${cell} hidden text-right whitespace-nowrap md:table-cell`}>{c.delivered ? num(c, `${c.onTime} of ${c.delivered}`, "on time", { report: "on_time" }) : <span className="text-muted">–</span>}</td>
              <td className={`${cell} hidden text-muted lg:table-cell`}>{c.lastRequestAt ? fmtRelative(c.lastRequestAt) : "None yet"}</td>
              <td className={`${cell} hidden sm:table-cell`}>
                <span className="flex flex-wrap justify-end gap-1">{flags}</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
