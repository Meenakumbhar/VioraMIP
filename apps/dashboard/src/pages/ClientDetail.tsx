import { getRouteApi, Link } from "@tanstack/react-router";
import { SERVICE_LABEL, type ClientRecord, type Contact } from "@viora/contracts";
import { useState } from "react";
import { useAllFiles, useClient, useClientHistory, useJobs, useMe, usePatchClient, usePatchContact, useReport } from "../api.ts";
import { ActivityFeed } from "../components/Activity.tsx";
import { countryName, EditAgreement, EditClient, InviteContact } from "../components/ClientForms.tsx";
import { FileTable } from "../components/FileTable.tsx";
import { JobTable } from "../components/JobTable.tsx";
import { AgreementPanel, ORG_TYPE } from "../components/OrgDetails.tsx";
import { Button } from "../components/ui/Button.tsx";
import { Dialog } from "../components/ui/Dialog.tsx";
import { Avatar, Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, FormError, Loading, PageHeader } from "../components/ui/States.tsx";
import { Tag } from "../components/ui/Views.tsx";
import { fmtDate, plural } from "../lib/format.ts";
import { one } from "../lib/report.ts";
import { OPEN_STATUSES } from "../lib/stages.ts";

const route = getRouteApi("/authed/shell/clients/$clientId");
const TABS = ["overview", "jobs", "files", "history"] as const;
const more = "text-small font-semibold text-blue-hover hover:underline";
type Open = "client" | "agreement" | "invite" | "archive" | { contact: string };
const TITLE = { client: "Edit client", agreement: "Edit agreement", invite: "Invite a contact", archive: "Archive this client?" };

/** S3: everything about one client. */
export default function ClientDetail() {
  const { clientId } = route.useParams();
  const search = route.useSearch();
  const tab = TABS.find((t) => t === search.tab) ?? "overview";
  const tz = useMe().timeZone;
  const q = useClient(clientId);
  const jobs = useJobs({ org: clientId });
  const files = useAllFiles(clientId);
  const history = useClientHistory(clientId);
  const patch = usePatchClient(clientId);
  const [dialog, setDialog] = useState<Open | null>(null);

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  const c = q.data;
  const close = () => setDialog(null);
  const counts = { overview: undefined, jobs: jobs.data?.items.length, files: files.data?.items.length, history: undefined };
  const contact = typeof dialog === "object" ? c.contacts.find((p) => p.id === dialog?.contact) : undefined;

  return (
    <>
      <PageHeader
        title={c.name}
        sub={`${ORG_TYPE[c.type]} · ${countryName(c.country)} · Main service: ${SERVICE_LABEL[c.mainService]}`}
        action={
          !c.archivedAt && (
            <Button size="sm" variant="secondary" onClick={() => setDialog("client")}>
              Edit client
            </Button>
          )
        }
      />
      {c.archivedAt && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-rule bg-white px-5 py-3.5 text-small">
          <p>
            <b className="font-semibold text-navy">Archived {fmtDate(c.archivedAt, tz, false)}.</b> Contacts can't sign in. Jobs, files and reports are kept.
          </p>
          <Button size="sm" loading={patch.isPending} onClick={() => patch.mutate({ archived: false })}>
            Restore client
          </Button>
          <FormError error={patch.error} />
        </div>
      )}
      <nav className="mb-5 flex gap-6 overflow-x-auto overflow-y-hidden border-b border-rule" aria-label="Client sections">
        {TABS.map((t) => (
          <Link
            key={t}
            to="/clients/$clientId"
            params={{ clientId }}
            search={{ tab: t }}
            replace
            resetScroll={false}
            aria-current={tab === t ? "page" : undefined}
            className="-mb-px border-b-2 border-transparent py-2.5 text-small whitespace-nowrap text-muted capitalize hover:text-navy aria-[current=page]:border-navy aria-[current=page]:font-semibold aria-[current=page]:text-navy"
          >
            {t}
            {counts[t] !== undefined && <span className="tabular-nums"> {counts[t]}</span>}
          </Link>
        ))}
      </nav>

      {tab === "jobs" && <Panel flush>{jobs.isPending ? <Loading /> : jobs.isError ? <ErrorState error={jobs.error} retry={jobs.refetch} /> : <JobTable jobs={jobs.data.items} staff oneClient tz={tz} />}</Panel>}
      {tab === "files" && (
        <Panel flush>{files.isPending ? <Loading /> : files.isError ? <ErrorState error={files.error} retry={files.refetch} /> : files.data.items.length ? <FileTable files={files.data.items} tz={tz} kinds /> : <Empty title="No files yet">Files from this client's jobs appear here.</Empty>}</Panel>
      )}
      {tab === "history" && <History q={history} />}
      {tab === "overview" && (
        <>
          <Figures c={c} />
          <div className="mt-5 grid items-start gap-5 lg:grid-cols-3">
            <div className="grid min-w-0 gap-5 lg:col-span-2">
              <Panel title="Open jobs" action={<Link to="/clients/$clientId" params={{ clientId }} search={{ tab: "jobs" }} className={more}>All jobs</Link>} flush>
                {jobs.isPending ? <Loading /> : jobs.isError ? <ErrorState error={jobs.error} retry={jobs.refetch} /> : <JobTable jobs={jobs.data.items.filter((j) => OPEN_STATUSES.includes(j.status)).sort((a, b) => a.dueAt.localeCompare(b.dueAt))} staff oneClient tz={tz} empty="No open jobs" />}
              </Panel>
              <Panel title="Recent history" action={<Link to="/clients/$clientId" params={{ clientId }} search={{ tab: "history" }} className={more}>All history</Link>}>
                {history.isPending ? <Loading /> : history.isError ? <ErrorState error={history.error} retry={history.refetch} /> : <ActivityFeed items={history.data.items.slice(0, 5)} />}
              </Panel>
            </div>
            <div className="grid min-w-0 gap-5">
              <Panel title="Contacts" action={!c.archivedAt && <button type="button" onClick={() => setDialog("invite")} className={more}>Invite<span className="sr-only"> a contact</span></button>} flush>
                <Contacts c={c} manage={(id) => setDialog({ contact: id })} />
              </Panel>
              <AgreementPanel org={c} narrow action={!c.archivedAt && <button type="button" onClick={() => setDialog("agreement")} className={more}>Edit<span className="sr-only"> agreement</span></button>} />
              {!c.archivedAt && (
                <Panel title="Archive client">
                  <p className="text-small text-muted">Contacts can no longer sign in or send requests. Jobs, files and reports are kept, and you can restore the client later.</p>
                  {c.openJobs > 0 && <p className="mt-3 text-small font-semibold text-navy">Finish or cancel the {c.openJobs === 1 ? "open job" : `${c.openJobs} open jobs`} first.</p>}
                  <Button size="sm" variant="secondary" className="mt-3 text-danger!" disabled={c.openJobs > 0} onClick={() => setDialog("archive")}>
                    Archive client
                  </Button>
                </Panel>
              )}
            </div>
          </div>
        </>
      )}

      <Dialog open={dialog !== null} onClose={close} title={typeof dialog === "string" ? TITLE[dialog] : (contact?.name ?? "")}>
        {dialog === "client" && <EditClient c={c} close={close} />}
        {dialog === "agreement" && <EditAgreement c={c} close={close} />}
        {dialog === "invite" && <InviteContact c={c} close={close} />}
        {dialog === "archive" && (
          <>
            <p>
              {plural(c.contacts.filter((p) => p.active).length, "contact")} of {c.name} can't sign in until you restore the client. Nothing is deleted.
            </p>
            <FormError error={patch.error} />
            <div className="mt-5 flex justify-end gap-3">
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button variant="danger" loading={patch.isPending} onClick={() => patch.mutate({ archived: true }, { onSuccess: close })}>
                Archive client
              </Button>
            </div>
          </>
        )}
        {contact && <ManageContact orgId={c.id} p={contact} close={close} />}
      </Dialog>
    </>
  );
}

/** The report for this client over the last 12 weeks, with the 12 before underneath. */
function Figures({ c }: { c: ClientRecord }) {
  const r = useReport({ org: c.id });
  if (r.isPending) return <Loading />;
  if (r.isError) return <ErrorState error={r.error} retry={r.refetch} />;
  const { current: a, previous: b } = r.data;
  const before = (v: string | undefined) => (v ? `${v} before` : "Nothing before");
  const figures: { label: string; value: string; note: React.ReactNode }[] = [
    { label: "Open jobs now", value: String(c.openJobs), note: c.overdue ? <Link to="/jobs" search={{ view: "overdue", org: c.id }} className="font-semibold text-danger hover:underline">{c.overdue} overdue</Link> : "None overdue" },
    { label: "On time", value: a ? `${a.onTime} of ${a.delivered}` : "–", note: before(b ? `${b.onTime} of ${b.delivered}` : undefined) },
    { label: "Turnaround", value: a ? `${one(a.turnaroundDays)} days` : "–", note: before(b ? one(b.turnaroundDays) : undefined) },
    { label: "First-time approval", value: a ? `${a.firstTime} of ${a.delivered}` : "–", note: before(b ? `${b.firstTime} of ${b.delivered}` : undefined) },
    { label: "Client rounds", value: a ? one(a.revisionRounds) : "–", note: before(b ? one(b.revisionRounds) : undefined) },
  ];
  return (
    <Panel title={<>Last 12 weeks <span className="ml-2 text-xs font-normal text-muted">compared with the 12 before</span></>} action={<Link to="/reports" search={{ org: c.id }} className={more}>Full report</Link>} flush>
      <dl className="-mr-px -mb-px grid grid-cols-2 md:grid-cols-5">
        {figures.map((f) => (
          <div key={f.label} className="border-r border-b border-rule px-5 py-3.5">
            <dt className="text-small text-muted">{f.label}</dt>
            <dd>
              <span className="block text-xl font-bold tracking-tight text-navy">{f.value}</span>
              <span className="text-xs text-muted">{f.note}</span>
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

const FIRST = 50;
function History({ q }: { q: ReturnType<typeof useClientHistory> }) {
  const [all, setAll] = useState(false);
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  const { items } = q.data;
  return (
    <Panel>
      <ActivityFeed items={all ? items : items.slice(0, FIRST)} />
      {!all && items.length > FIRST && (
        <button type="button" onClick={() => setAll(true)} className={`mt-5 ${more}`}>
          Show all {items.length} entries
        </button>
      )}
    </Panel>
  );
}

function Contacts({ c, manage }: { c: ClientRecord; manage: (id: string) => void }) {
  const tz = useMe().timeZone;
  return (
    <>
      <ul className="divide-y divide-rule">
        {c.contacts.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-5 py-3 text-small">
            <Avatar name={p.name} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-navy">{p.name}</span>
              <span className="block text-xs break-all text-muted">{p.email}</span>
              {!p.active ? <Tag tone="plain">No access</Tag> : p.invitedAt && <Tag tone="warn">Invited {fmtDate(p.invitedAt, tz, false)}</Tag>}
            </span>
            {!c.archivedAt && (
              <button type="button" onClick={() => manage(p.id)} className={more}>
                Manage<span className="sr-only"> {p.name}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="border-t border-rule px-5 py-3 text-xs text-muted">Contacts can sign in, send requests and approve proofs for this client only.</p>
    </>
  );
}

function ManageContact({ orgId, p, close }: { orgId: string; p: Contact; close: () => void }) {
  const patch = usePatchContact(orgId);
  const set = (v: { active: boolean } | { resendInvite: true }) => patch.mutate({ id: p.id, ...v }, { onSuccess: close });
  return (
    <>
      <p className="text-muted">{p.email}</p>
      <p className="mt-3">{p.active ? "Removing access signs them out at once. Their past requests and approvals keep their name, and you can give access back later." : "They can't sign in. Give access back to let them send requests and approve proofs again."}</p>
      <FormError error={patch.error} />
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={close}>
          Cancel
        </Button>
        {p.active && p.invitedAt && (
          <Button variant="secondary" loading={patch.isPending} onClick={() => set({ resendInvite: true })}>
            Resend invite
          </Button>
        )}
        {p.active ? (
          <Button variant="danger" loading={patch.isPending} onClick={() => set({ active: false })}>
            Remove access
          </Button>
        ) : (
          <Button loading={patch.isPending} onClick={() => set({ active: true })}>
            Give access back
          </Button>
        )}
      </div>
    </>
  );
}
