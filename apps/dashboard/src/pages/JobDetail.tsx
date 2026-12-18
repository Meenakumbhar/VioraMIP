import { getRouteApi, Link } from "@tanstack/react-router";
import { canClientDownload, SERVICE_LABEL, type FileRef, type Job, type JobStatus, type ServiceCategory } from "@viora/contracts";
import { useRef, useState, type FormEvent } from "react";
import { useAcceptScope, useActivity, useCancelJob, useJob, useJobFiles, useMe, useMessages, usePatchJob, usePostMessage, useProofs, useTeam, useUploadFiles, useUploadProof } from "../api.ts";
import { ActivityFeed } from "../components/Activity.tsx";
import { Button } from "../components/ui/Button.tsx";
import { Dialog } from "../components/ui/Dialog.tsx";
import { SelectField, TextArea, TextField } from "../components/ui/Field.tsx";
import { Avatar, Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, FormError, Loading, PageHeader } from "../components/ui/States.tsx";
import { StatusBadge } from "../components/ui/StatusBadge.tsx";
import { downloadFile } from "../lib/http.ts";
import { fmtDate, fmtRelative, fmtSize, isOverdue } from "../lib/format.ts";

const route = getRouteApi("/authed/shell/jobs/$jobId");
const TABS = ["overview", "proofs", "files", "messages", "activity"] as const;

export default function JobDetail() {
  const { jobId } = route.useParams();
  const { tab = "overview" } = route.useSearch();
  const me = useMe();
  const q = useJob(jobId);
  const proofs = useProofs(jobId);
  const messages = useMessages(jobId);
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  const j = q.data;
  const staff = me.role !== "client";
  const tz = me.timeZone;
  const counts: Partial<Record<(typeof TABS)[number], number>> = { proofs: proofs.data?.items.length ?? 0, messages: messages.data?.items.length ?? 0 };

  return (
    <>
      <PageHeader crumb={<Link to="/jobs" className="hover:underline">Jobs</Link>} title={j.title} action={<StatusBadge status={j.status} />} />
      <p className="-mt-4 mb-6 flex flex-wrap gap-x-4 gap-y-1 text-small text-muted">
        <span className="font-semibold text-navy">{j.number}</span>
        {staff && <span>{j.organisation.name}</span>}
        <span>{j.service.name}</span>
        <span className={isOverdue(j.dueAt, j.status) ? "font-semibold text-danger" : ""}>Due {fmtDate(j.dueAt, tz)}</span>
        <span>
          Revisions {j.revisions.used} of {j.revisions.allowed}
        </span>
        {j.priority === "urgent" && <span className="font-semibold text-danger">Urgent</span>}
        <span>{j.assignee ? `Assigned to ${j.assignee.name}` : "Not yet assigned"}</span>
      </p>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <nav className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-rule" aria-label="Job sections">
            {TABS.map((t) => (
              <Link
                key={t}
                to="/jobs/$jobId"
                params={{ jobId }}
                search={{ tab: t }}
                className={`border-b-2 px-4 py-2.5 text-small font-semibold whitespace-nowrap capitalize hover:text-navy ${tab === t ? "border-blue text-navy" : "border-transparent text-muted"}`}
              >
                {t}
                {counts[t] ? ` (${counts[t]})` : ""}
              </Link>
            ))}
          </nav>
          {tab === "overview" && <OverviewTab j={j} />}
          {tab === "proofs" && <ProofsTab jobId={jobId} tz={tz} />}
          {tab === "files" && <FilesTab jobId={jobId} tz={tz} canDownload={staff || canClientDownload(j.status)} />}
          {tab === "messages" && <MessagesTab jobId={jobId} myId={me.id} tz={tz} />}
          {tab === "activity" && <ActivityTab jobId={jobId} />}
        </div>
        <aside className="grid gap-6 max-lg:row-start-1">
          <NextStep j={j} latestProofId={proofs.data?.items[0]?.id} staff={staff} />
          {staff && <StaffActions j={j} isAdmin={me.role === "admin"} />}
        </aside>
      </div>
    </>
  );
}

function OverviewTab({ j }: { j: Job }) {
  const rows: [string, string | undefined][] = [
    ["Format / size", j.brief.format],
    ["Pages / quantity", j.brief.quantity],
    ["Brand guidelines", j.brief.brandGuidelines],
  ];
  return (
    <div className="grid gap-6">
      <Panel title="Brief">
        <p className="whitespace-pre-wrap">{j.brief.description}</p>
        <dl className="mt-5 grid gap-4 text-small sm:grid-cols-3">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs font-semibold tracking-wider text-muted uppercase">{k}</dt>
              <dd className="mt-1 font-semibold text-navy">{v ?? "—"}</dd>
            </div>
          ))}
        </dl>
        {j.brief.cloudFolderUrl && (
          <p className="mt-4 text-small">
            Shared folder:{" "}
            <a href={j.brief.cloudFolderUrl} target="_blank" rel="noreferrer noopener" className="font-semibold text-blue underline">
              {j.brief.cloudFolderUrl}
            </a>
          </p>
        )}
      </Panel>
      <Panel title="Scope">
        {j.scope ? (
          <>
            <p>{j.scope.summary}</p>
            <p className="mt-3 text-small text-muted">
              {j.scope.quoteRef && `Quote ${j.scope.quoteRef} · `}
              {j.revisions.allowed} revision round{j.revisions.allowed === 1 ? "" : "s"} · {j.scope.acceptedAt ? `accepted ${fmtRelative(j.scope.acceptedAt)}` : "not yet accepted"}
            </p>
          </>
        ) : (
          <p className="text-small text-muted">The Viora team will agree the scope, turnaround and revisions with you before work begins.</p>
        )}
      </Panel>
    </div>
  );
}

function ProofsTab({ jobId, tz }: { jobId: string; tz: string }) {
  const q = useProofs(jobId);
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  if (!q.data.items.length) return <Panel><Empty title="No proofs yet">The first proof appears here when the studio uploads it.</Empty></Panel>;
  return (
    <Panel flush>
      <ul className="divide-y divide-rule">
        {q.data.items.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-4 p-4">
            <img src={p.pages[0]?.previewUrl} alt="" className="h-20 w-14 rounded-sm border border-rule object-cover" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-navy">
                Proof v{p.version} · {p.pageCount} pages
              </p>
              <p className="text-xs text-muted">
                Uploaded {fmtDate(p.createdAt, tz)}
                {p.note && ` · “${p.note}”`}
              </p>
              {p.decision && (
                <p className={`mt-1 text-xs font-semibold ${p.decision.value === "approved" ? "text-success" : "text-warning"}`}>
                  {p.decision.value === "approved" ? "Approved" : "Changes requested"} by {p.decision.by.name} · {fmtRelative(p.decision.at)}
                </p>
              )}
            </div>
            <Link to="/jobs/$jobId/proofs/$proofId" params={{ jobId, proofId: p.id }} className="inline-flex h-9 items-center rounded-pill border-[1.5px] border-input-border px-4 text-small font-semibold text-navy hover:border-navy">
              {p.decision ? "View" : "Review"}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function FileList({ files, tz, canDownload }: { files: FileRef[]; tz: string; canDownload: boolean }) {
  if (!files.length) return <p className="p-5 text-small text-muted">None yet.</p>;
  return (
    <ul className="divide-y divide-rule">
      {files.map((f) => (
        <li key={f.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-small">
          <span className="grid h-8 w-10 place-items-center rounded-sm bg-offwhite text-[0.625rem] font-bold text-muted uppercase">{f.name.split(".").pop()}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-navy">{f.name}</p>
            <p className="text-xs text-muted">
              {fmtSize(f.sizeBytes)} · {f.uploadedBy.name} · {fmtDate(f.uploadedAt, tz)}
            </p>
          </div>
          {canDownload && (
            <button type="button" onClick={() => downloadFile(f.id)} className="font-semibold text-blue hover:underline">
              Download
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Clients see what's on file, but downloads open only once the job is printing or delivered. */
function FilesTab({ jobId, tz, canDownload }: { jobId: string; tz: string; canDownload: boolean }) {
  const q = useJobFiles(jobId);
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  const by = (k: FileRef["kind"]) => q.data.items.filter((f) => f.kind === k);
  return (
    <div className="grid gap-6">
      {!canDownload && <p className="rounded-md border border-rule bg-white px-5 py-3 text-small text-muted">🔒 Downloads open once the Viora team marks this job as printing or delivered. You can review proofs online in the meantime.</p>}
      <Panel title="Final files" flush>
        <FileList files={by("deliverable")} tz={tz} canDownload={canDownload} />
      </Panel>
      <Panel title="Proof files" flush>
        <FileList files={by("proof")} tz={tz} canDownload={canDownload} />
      </Panel>
      <Panel title="Brief assets" flush>
        <FileList files={[...by("brief_asset"), ...by("attachment")]} tz={tz} canDownload={canDownload} />
      </Panel>
    </div>
  );
}

function MessagesTab({ jobId, myId, tz }: { jobId: string; myId: string; tz: string }) {
  const q = useMessages(jobId);
  const post = usePostMessage(jobId);
  const [text, setText] = useState("");
  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await post.mutateAsync(text);
    setText("");
  }
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  return (
    <Panel>
      {q.data.items.length ? (
        <ol className="mb-6 grid gap-4">
          {q.data.items.map((m) => (
            <li key={m.id} className={`flex gap-3 ${m.author.id === myId ? "flex-row-reverse text-right" : ""}`}>
              <Avatar name={m.author.name} size="sm" />
              <div className={`max-w-[80%] rounded-md px-4 py-2.5 text-small ${m.author.id === myId ? "bg-blue-50" : "bg-offwhite"}`}>
                <p className="text-xs text-muted">
                  <b className="font-semibold text-navy">{m.author.name}</b> · {fmtDate(m.createdAt, tz)}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-left">{m.body}</p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <Empty title="No messages yet">Questions about this job? Ask the team here.</Empty>
      )}
      <form onSubmit={send} className="grid gap-3 border-t border-rule pt-4">
        <TextArea label="Message" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message…" rows={3} />
        <FormError error={post.error} />
        <Button type="submit" className="justify-self-end" loading={post.isPending} disabled={!text.trim()}>
          Send
        </Button>
      </form>
    </Panel>
  );
}

function ActivityTab({ jobId }: { jobId: string }) {
  const q = useActivity(jobId);
  return <Panel>{q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={q.refetch} /> : <ActivityFeed items={q.data.items} showJob={false} />}</Panel>;
}

/** The "Next step" card: what happens next, and the client's one-click action. */
function NextStep({ j, latestProofId, staff }: { j: Job; latestProofId: string | undefined; staff: boolean }) {
  const accept = useAcceptScope(j.id);
  const cancel = useCancelJob(j.id);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const na = j.nextAction;
  const mine = na && (staff ? na.actor === "staff" : na.actor === "client");
  return (
    <section className={`rounded-md border p-5 ${mine ? "border-blue bg-blue-50" : "border-rule bg-white"}`} aria-label="Next step">
      <p className="text-xs font-semibold tracking-wider text-muted uppercase">Next step</p>
      <p className="mt-1.5 font-semibold text-navy">{na ? (mine ? na.label : `Waiting for ${na.actor === "client" ? "the client" : "the Viora team"}: ${na.label.toLowerCase()}`) : j.status === "on_hold" ? "This job is on hold." : "Nothing more to do on this job."}</p>
      {!staff && j.status === "scoping" && j.scope && (
        <div className="mt-4 grid gap-2">
          <Button onClick={() => accept.mutate()} loading={accept.isPending}>
            Accept scope &amp; start design
          </Button>
          <FormError error={accept.error} />
        </div>
      )}
      {!staff && j.status === "proof_ready" && latestProofId && (
        <Link to="/jobs/$jobId/proofs/$proofId" params={{ jobId: j.id, proofId: latestProofId }} className="mt-4 inline-flex h-11 items-center rounded-pill bg-blue px-5 font-semibold text-white hover:bg-blue-hover">
          Review proof
        </Link>
      )}
      {!staff && (j.status === "delivered" || j.status === "printing") && (
        <Link to="/jobs/$jobId" params={{ jobId: j.id }} search={{ tab: "files" }} className="mt-4 inline-flex h-11 items-center rounded-pill bg-blue px-5 font-semibold text-white hover:bg-blue-hover">
          Go to final files
        </Link>
      )}
      {!staff && ["submitted", "scoping"].includes(j.status) && (
        <>
          <button type="button" onClick={() => setConfirmCancel(true)} className="mt-4 block text-small font-semibold text-danger hover:underline">
            Cancel this request
          </button>
          <Dialog
            open={confirmCancel}
            onClose={() => setConfirmCancel(false)}
            title="Cancel this request?"
            footer={
              <>
                <Button variant="secondary" onClick={() => setConfirmCancel(false)}>
                  Keep it
                </Button>
                <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate("Cancelled by client", { onSuccess: () => setConfirmCancel(false) })}>
                  Cancel request
                </Button>
              </>
            }
          >
            The Viora team will be notified. You can submit a new request at any time.
            <FormError error={cancel.error} />
          </Dialog>
        </>
      )}
    </section>
  );
}

/** Staff/admin job management (blueprint 04 D5): scope, assign, proofs, delivery, status. */
function StaffActions({ j, isAdmin }: { j: Job; isAdmin: boolean }) {
  const patch = usePatchJob(j.id);
  const team = useTeam();
  const proof = useUploadProof(j.id);
  const deliver = useUploadFiles(j.id, "deliverable");
  const proofInput = useRef<HTMLInputElement>(null);
  const [proofNote, setProofNote] = useState("");
  const status = (to: JobStatus) => patch.mutate({ status: to });

  function setScope(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    patch.mutate({ scope: { summary: String(fd.get("summary")), ...(fd.get("quoteRef") ? { quoteRef: String(fd.get("quoteRef")) } : {}) }, revisionsAllowed: Number(fd.get("revisions")) });
  }

  return (
    <Panel title="Studio actions">
      <div className="grid gap-5">
        {["submitted", "scoping"].includes(j.status) && (
          <form onSubmit={setScope} className="grid gap-3">
            <TextArea label="Scope summary" name="summary" required minLength={10} defaultValue={j.scope?.summary} rows={3} placeholder="Deliverables, turnaround and what's included" />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Quote ref" name="quoteRef" defaultValue={j.scope?.quoteRef} />
              <TextField label="Revisions" name="revisions" type="number" min={0} max={20} defaultValue={j.revisions.allowed} />
            </div>
            <Button type="submit" size="sm" loading={patch.isPending}>
              {j.scope ? "Update scope" : "Send scope to client"}
            </Button>
          </form>
        )}

        <SelectField
          label="Service"
          value={j.service.category}
          onChange={(e) => patch.mutate({ serviceCategory: e.target.value as ServiceCategory })}
          hint="Defaults to the client's main service."
          options={Object.entries(SERVICE_LABEL).map(([value, label]) => ({ value, label }))}
        />

        {team.data && (
          <SelectField
            label="Assignee"
            value={j.assignee?.id ?? ""}
            onChange={(e) => e.target.value && patch.mutate({ assigneeId: e.target.value })}
            options={[{ value: "", label: "Unassigned" }, ...team.data.items.filter((m) => m.active).map((m) => ({ value: m.id, label: m.name }))]}
          />
        )}

        {["in_design", "changes_requested"].includes(j.status) && (
          <div className="grid gap-3 rounded-md bg-offwhite p-4">
            <p className="text-small font-semibold text-navy">Send a proof to the client</p>
            <TextField label="Note to client" value={proofNote} onChange={(e) => setProofNote(e.target.value)} placeholder="What changed in this version" />
            <input ref={proofInput} type="file" accept=".pdf,image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && proof.mutate({ file: e.target.files[0], ...(proofNote ? { note: proofNote } : {}) }, { onSuccess: () => setProofNote("") })} />
            <Button size="sm" onClick={() => proofInput.current?.click()} loading={proof.isPending}>
              Choose proof file &amp; send
            </Button>
            <FormError error={proof.error} />
          </div>
        )}

        {["approved", "printing", "delivered"].includes(j.status) && (
          <div className="grid gap-3 rounded-md bg-offwhite p-4">
            <p className="text-small font-semibold text-navy">Final files</p>
            <label className="inline-flex h-9 cursor-pointer items-center justify-center rounded-pill border-[1.5px] border-input-border bg-white px-4 text-small font-semibold text-navy hover:border-navy">
              {deliver.isPending ? "Uploading…" : "Upload final files"}
              <input type="file" multiple className="sr-only" onChange={(e) => e.target.files?.length && deliver.mutate(Array.from(e.target.files))} />
            </label>
            {j.status === "approved" && (
              <Button size="sm" variant="secondary" onClick={() => status("printing")} loading={patch.isPending}>
                Mark as printing (unlocks client downloads)
              </Button>
            )}
            {(j.status === "approved" || j.status === "printing") && (
              <Button size="sm" variant="success" onClick={() => status("delivered")} loading={patch.isPending}>
                Mark delivered &amp; notify client
              </Button>
            )}
            <FormError error={deliver.error} />
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-rule pt-4">
          {j.status === "changes_requested" && (
            <Button size="sm" variant="secondary" onClick={() => status("in_design")}>
              Back to design
            </Button>
          )}
          {["submitted", "scoping", "in_design", "proof_ready", "changes_requested", "approved", "printing"].includes(j.status) && (
            <Button size="sm" variant="secondary" onClick={() => status("on_hold")}>
              Put on hold
            </Button>
          )}
          {j.status === "on_hold" && (
            <Button size="sm" variant="secondary" onClick={() => patch.mutate({ status: "in_design" })}>
              Resume
            </Button>
          )}
          {j.status === "delivered" && (
            <Button size="sm" variant="secondary" onClick={() => status("closed")}>
              Close job
            </Button>
          )}
          {isAdmin && !["delivered", "closed", "cancelled"].includes(j.status) && (
            <Button size="sm" variant="ghost" className="text-danger!" onClick={() => status("cancelled")}>
              Cancel job
            </Button>
          )}
        </div>
        <FormError error={patch.error} />
      </div>
    </Panel>
  );
}
