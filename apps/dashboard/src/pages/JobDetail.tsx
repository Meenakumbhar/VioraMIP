import { getRouteApi, Link } from "@tanstack/react-router";
import { can, canClientDownload, SERVICE_LABEL, type FileRef, type Job, type JobStatus, type Permission, type Proof, type Role, type ServiceCategory } from "@viora/contracts";
import { useRef, useState, type FormEvent } from "react";
import { useActivity, useCancelJob, useComments, useDesigners, useJob, useJobFiles, useMe, useMessages, usePatchJob, usePostMessage, useProofs, useTeam, useUploadFiles, useUploadProof } from "../api.ts";
import { AssignFields, local } from "../components/AssignFields.tsx";
import { NoUploads } from "../components/FilePicker.tsx";
import { ActivityFeed } from "../components/Activity.tsx";
import { ProofCheckActions, ProofDecision, ProofViewer, versionName } from "../components/ProofViewer.tsx";
import { Button } from "../components/ui/Button.tsx";
import { Dialog } from "../components/ui/Dialog.tsx";
import { SelectField, TextArea, TextField } from "../components/ui/Field.tsx";
import { Avatar, Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, FormError, Loading } from "../components/ui/States.tsx";
import { StatusBadge } from "../components/ui/StatusBadge.tsx";
import { ApiError, downloadFile } from "../lib/http.ts";
import { fmtDate, fmtDue, fmtSize, isOverdue } from "../lib/format.ts";
import { STAGE_INDEX } from "../lib/stages.ts";

const route = getRouteApi("/authed/shell/jobs/$jobId");
const TABS = ["proof", "brief", "files", "messages", "activity"] as const;
type Tab = (typeof TABS)[number];

export default function JobDetail() {
  const { jobId } = route.useParams();
  const search = route.useSearch();
  const me = useMe();
  const q = useJob(jobId);
  const proofs = useProofs(jobId);
  const files = useJobFiles(jobId);
  const messages = useMessages(jobId);
  if (q.isPending || proofs.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  if (proofs.isError) return <ErrorState error={proofs.error} retry={proofs.refetch} />;
  const j = q.data;
  const versions = proofs.data.items; // newest first
  const staff = me.role !== "client";
  const tz = me.timeZone;
  // Clients land on the proof, and so does a proofreader with one to check; the rest of the studio lands on the brief, next to its job controls.
  const tab = TABS.find((t) => t === search.tab) ?? (versions.length && (!staff || (j.status === "internal_check" && me.role === "proofreader")) ? "proof" : "brief");
  const proof = versions.find((p) => p.id === search.proof) ?? versions[0];
  const counts: Partial<Record<Tab, number>> = { files: files.data?.items.length, messages: messages.data?.items.length };
  const facts = [
    staff && j.organisation.name,
    [j.brief.quantity, j.brief.format].filter(Boolean).join(", ") || j.service.name,
    !j.assignee ? "Not yet assigned" : staff ? `Designer ${j.assignee.name}` : j.assignee.name,
    j.proofreader && `Proofreader ${j.proofreader.name}`,
  ].filter(Boolean);
  const decides = can(me.role, "proofs.decide") || can(me.role, "proofs.decideOnBehalf");
  const late = isOverdue(j.dueAt, j.status);
  const finished = ["delivered", "closed", "cancelled"].includes(j.status);

  return (
    <>
      <div className="border-b border-rule bg-white px-4 pt-5 lg:px-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="text-[1.375rem] leading-tight font-semibold tracking-tight text-navy">{j.title}</h1>
              <StatusBadge status={j.status} client={!staff} />
              {j.priority === "urgent" && <span className="text-small font-semibold text-danger">Urgent</span>}
            </div>
            <p className="mt-1.5 text-small text-muted">
              {facts.join(" · ")} ·{" "}
              <span className={late ? "font-semibold text-danger" : finished ? "" : "font-semibold text-warning"}>
                {late ? "Overdue, was due" : "Due"} {fmtDue(j.dueAt, tz)}
              </span>
            </p>
          </div>
          {/* Only beside the version it applies to: you decide on what you're looking at. */}
          {decides && tab === "proof" && proof && proof === versions[0] && !proof.decision && j.status === "proof_ready" && <ProofDecision key={proof.id} proof={proof} onBehalf={staff} />}
          {tab === "proof" && proof && proof === versions[0] && j.status === "internal_check" && can(me.role, "proofs.check") && <ProofCheckActions key={proof.id} proof={proof} />}
        </div>
        <Progress j={j} staff={staff} />
        <nav className="mt-4 -mb-px flex gap-6 overflow-x-auto overflow-y-hidden" aria-label="Job sections">
          {TABS.map((t) => (
            <Link
              key={t}
              to="/jobs/$jobId"
              params={{ jobId }}
              search={{ tab: t }}
              replace
              resetScroll={false}
              aria-current={tab === t ? "page" : undefined}
              className="border-b-2 border-transparent py-2.5 text-small whitespace-nowrap text-muted capitalize hover:text-navy aria-[current=page]:border-navy aria-[current=page]:font-semibold aria-[current=page]:text-navy"
            >
              {t}
              {counts[t] ? <span className="tabular-nums"> {counts[t]}</span> : ""}
            </Link>
          ))}
        </nav>
      </div>

      {tab === "proof" ? (
        proof && !proof.file ? (
          <PastProofs proofs={versions} tz={tz} jobId={jobId} />
        ) : proof ? (
          <ProofViewer j={j} proofs={versions} proof={proof} />
        ) : (
          <Empty title="No proofs yet">The first proof appears here when the studio uploads it.</Empty>
        )
      ) : (
        <div className="mx-auto grid w-full max-w-[90rem] items-start gap-5 p-4 lg:grid-cols-3 lg:p-7">
          <div className="min-w-0 lg:col-span-2">
            {tab === "brief" && <BriefTab j={j} />}
            {tab === "files" && <FilesTab jobId={jobId} tz={tz} canDownload={staff || canClientDownload(j.status)} closed={j.status === "closed"} />}
            {tab === "messages" && <MessagesTab jobId={jobId} myId={me.id} tz={tz} />}
            {tab === "activity" && <ActivityTab jobId={jobId} />}
          </div>
          <aside className="grid gap-5 max-lg:row-start-1" aria-label="Job actions">
            <NextStep j={j} staff={staff} />
            {(can(me.role, "jobs.manage") || (can(me.role, "jobs.work") && DESIGN_WORK.includes(j.status))) && <StaffActions j={j} manage={can(me.role, "jobs.manage")} />}
          </aside>
        </div>
      )}
    </>
  );
}

const STEPS = ["Submitted", "In design", "Review", "Approved", "Printing", "Delivered"];

function Progress({ j, staff }: { j: Job; staff: boolean }) {
  const at = STAGE_INDEX[j.status];
  if (at === undefined) return null; // on hold or cancelled: the status badge says it
  const waiting = j.nextAction?.actor === "client" && j.status !== "delivered";
  const name = (i: number) => (j.status === "internal_check" && i === 1 ? "Internal check" : i === 2 && i === at ? (staff ? "Client review" : "Your review") : STEPS[i]);
  return (
    <>
      <ol className="mt-5 flex gap-1" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1" aria-current={i === at ? "step" : undefined}>
            <span className={`block h-1 rounded-full ${i < at || at === 5 ? "bg-navy" : i > at ? "bg-rule" : waiting ? "bg-gold" : "bg-blue"}`} />
            <span className={`mt-1.5 text-xs max-md:sr-only md:block ${i === at ? "font-semibold text-navy" : i < at ? "text-charcoal" : "text-muted"}`}>
              {name(i)}
              {i < at && <span className="sr-only"> (done)</span>}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs font-semibold text-navy md:hidden" aria-hidden="true">
        Step {at + 1} of 6: {name(at)}
      </p>
    </>
  );
}

function BriefTab({ j }: { j: Job }) {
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
    </div>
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

/** A closed job keeps the record of each version, not its pages. */
function PastProofs({ proofs, tz, jobId }: { proofs: Proof[]; tz: string; jobId: string }) {
  return (
    <div className="mx-auto grid w-full max-w-[60rem] gap-5 p-4 lg:p-7">
      <p className="rounded-md border border-rule bg-white px-5 py-3 text-small text-charcoal">
        This job is closed, so its proof versions have been deleted. The{" "}
        <Link to="/jobs/$jobId" params={{ jobId }} search={{ tab: "files" }} className="font-semibold text-blue underline">
          final files
        </Link>{" "}
        are kept.
      </p>
      <Panel title="Version history" flush>
        <ul className="divide-y divide-rule">
          {proofs.map((p) => (
            <PastProof key={p.id} proof={p} tz={tz} />
          ))}
        </ul>
      </Panel>
    </div>
  );
}
function PastProof({ proof: p, tz }: { proof: Proof; tz: string }) {
  const comments = useComments(p.id).data?.items ?? [];
  const d = p.decision;
  return (
    <li className="px-5 py-4 text-small">
      <p>
        <b className="font-semibold text-navy">{versionName(p)}</b> · {fmtDate(p.createdAt, tz)}
        {d && ` · ${d.value === "approved" ? "Approved" : "Changes requested"} by ${d.by.name}, ${fmtDate(d.at, tz)}`}
      </p>
      {d?.note && <p className="mt-1 text-muted">{d.note}</p>}
      {comments.map((c) => (
        <p key={c.id} className="mt-1 text-muted">
          {c.author.name}
          {c.page ? `, page ${c.page}` : ""}: {c.body}
        </p>
      ))}
    </li>
  );
}

/** Clients see what's on file, but downloads open only once the job is printing or delivered. */
function FilesTab({ jobId, tz, canDownload, closed }: { jobId: string; tz: string; canDownload: boolean; closed: boolean }) {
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
        {closed ? <p className="p-5 text-small text-muted">Deleted when the job closed. Only the final files are kept.</p> : <FileList files={by("proof")} tz={tz} canDownload={canDownload} />}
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
function NextStep({ j, staff }: { j: Job; staff: boolean }) {
  const cancel = useCancelJob(j.id);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const na = j.nextAction;
  const mine = na && (staff ? na.actor === "staff" : na.actor === "client");
  return (
    <section className={`rounded-[10px] border p-5 ${mine ? "border-blue bg-blue-50" : "border-rule bg-white"}`} aria-label="Next step">
      <p className="text-xs font-semibold tracking-wider text-muted uppercase">Next step</p>
      <p className="mt-1.5 font-semibold text-navy">{na ? (mine ? na.label : `Waiting for ${na.actor === "client" ? "the client" : "the Viora team"}: ${na.label.toLowerCase()}`) : j.status === "on_hold" ? "This job is on hold." : "Nothing more to do on this job."}</p>
      {!staff && j.status === "proof_ready" && (
        <Link to="/jobs/$jobId" params={{ jobId: j.id }} search={{ tab: "proof" }} className="mt-4 inline-flex h-11 items-center rounded-md bg-blue px-5 font-semibold text-white hover:bg-blue-hover">
          Review proof
        </Link>
      )}
      {!staff && (j.status === "delivered" || j.status === "printing") && (
        <Link to="/jobs/$jobId" params={{ jobId: j.id }} search={{ tab: "files" }} className="mt-4 inline-flex h-11 items-center rounded-md bg-blue px-5 font-semibold text-white hover:bg-blue-hover">
          Go to final files
        </Link>
      )}
      {!staff && j.status === "submitted" && (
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

/** Stages where a designer has something to upload. */
const DESIGN_WORK: JobStatus[] = ["in_design", "changes_requested", "approved", "printing", "delivered"];

/** Designers send proofs and final files. `manage` adds starting the job, people, dates and stage changes. */
function StaffActions({ j, manage }: { j: Job; manage: boolean }) {
  const { uploads } = useMe();
  const patch = usePatchJob(j.id);
  const team = useTeam(manage);
  const proof = useUploadProof(j.id);
  const deliver = useUploadFiles(j.id, "deliverable");
  const proofInput = useRef<HTMLInputElement>(null);
  const [proofNote, setProofNote] = useState("");
  const status = (to: JobStatus) => patch.mutate({ status: to });

  /** Active people who may take the part, without whoever already has the other one. */
  const people = (action: Permission, taken: string | undefined, alsoRole?: Role) =>
    (team.data?.items ?? []).filter((m) => m.active && !m.invitedAt && m.id !== taken && (can(m.role, action) || m.role === alsoRole)).map((m) => ({ value: m.id, label: m.name }));

  return (
    <Panel title="Studio actions">
      <div className="grid gap-5">
        {manage && j.status === "submitted" && <StartDesign j={j} />}

        {manage && j.status !== "submitted" && <SelectField
          label="Service"
          value={j.service.category}
          onChange={(e) => patch.mutate({ serviceCategory: e.target.value as ServiceCategory })}
          hint="Defaults to the client's main service."
          options={Object.entries(SERVICE_LABEL).map(([value, label]) => ({ value, label }))}
        />}

        {manage && j.status !== "submitted" && team.data && (
          <>
          <SelectField
            label="Designer"
            value={j.assignee?.id ?? ""}
            onChange={(e) => e.target.value && patch.mutate({ assigneeId: e.target.value })}
            options={[{ value: "", label: "Unassigned" }, ...people("jobs.work", j.proofreader?.id)]}
          />
          <SelectField
            label="Proofreader"
            value={j.proofreader?.id ?? ""}
            onChange={(e) => e.target.value && patch.mutate({ proofreaderId: e.target.value })}
            options={[{ value: "", label: "Not set" }, ...people("jobs.manage", j.assignee?.id, "proofreader")]}
          />
          <DueDate j={j} />
          </>
        )}

        {["in_design", "changes_requested"].includes(j.status) && (
          <div className="grid gap-3 rounded-md bg-offwhite p-4">
            <p className="text-small font-semibold text-navy">Upload a proof</p>
            <p className="text-xs text-muted">{j.proofreader ? `${j.proofreader.name} checks it before the client sees it.` : "It is checked before the client sees it. No proofreader is set yet."}</p>
            {uploads ? (
            <>
            <TextField label="Note to client" value={proofNote} onChange={(e) => setProofNote(e.target.value)} placeholder="What changed in this version" />
            <input ref={proofInput} type="file" accept=".pdf,.png,.jpg,.jpeg" hidden onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // so the same file can be chosen again if it fails
              if (file) proof.mutate({ file, ...(proofNote ? { note: proofNote } : {}) }, { onSuccess: () => setProofNote("") });
            }} />
            <Button size="sm" onClick={() => proofInput.current?.click()} loading={proof.isPending}>
              Choose file &amp; send for checking
            </Button>
            <FormError error={proof.error} />
            {proof.error instanceof ApiError && proof.error.code === "no_pictures" && (
              <Button size="sm" variant="secondary" onClick={() => proof.mutate({ ...proof.variables!, withoutPages: true }, { onSuccess: () => setProofNote("") })}>
                Send it without page pictures
              </Button>
            )}
            </>
            ) : <NoUploads />}
          </div>
        )}

        {["approved", "printing", "delivered"].includes(j.status) && (
          <div className="grid gap-3 rounded-md bg-offwhite p-4">
            <p className="text-small font-semibold text-navy">Final files</p>
            {!uploads ? <NoUploads /> : <label className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border-[1.5px] border-input-border bg-white px-4 text-small font-semibold text-navy hover:border-navy">
              {deliver.isPending ? "Uploading…" : "Upload final files"}
              <input type="file" multiple className="sr-only" onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length) deliver.mutate(files);
              }} />
            </label>}
            {manage && j.status === "approved" && (
              <Button size="sm" variant="secondary" onClick={() => status("printing")} loading={patch.isPending}>
                Mark as printing (unlocks client downloads)
              </Button>
            )}
            {manage && (j.status === "approved" || j.status === "printing") && (
              <Button size="sm" variant="success" onClick={() => status("delivered")} loading={patch.isPending}>
                Mark delivered &amp; notify client
              </Button>
            )}
            <FormError error={deliver.error} />
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-rule pt-4 empty:hidden">
          {j.status === "changes_requested" && (
            <Button size="sm" variant="secondary" onClick={() => status("in_design")}>
              Back to design
            </Button>
          )}
          {manage && ["submitted", "in_design", "internal_check", "proof_ready", "changes_requested", "approved", "printing"].includes(j.status) && (
            <Button size="sm" variant="secondary" onClick={() => status("on_hold")}>
              Put on hold
            </Button>
          )}
          {manage && j.status === "on_hold" && (
            <Button size="sm" variant="secondary" onClick={() => patch.mutate({ status: "in_design" })}>
              Resume
            </Button>
          )}
          {manage && j.status === "delivered" && (
            <CloseJob j={j} />
          )}
          {manage && !["delivered", "closed", "cancelled"].includes(j.status) && (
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

/** A new request: four choices, then the designer can start. The client isn't asked anything again. */
function StartDesign({ j }: { j: Job }) {
  const patch = usePatchJob(j.id);
  const designers = useDesigners({ job: j.id });
  const [due, setDue] = useState(local(j.dueAt));
  const moved = due !== local(j.dueAt);
  if (designers.isPending) return <Loading />;
  if (designers.isError) return <ErrorState error={designers.error} retry={designers.refetch} />;

  function start(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    patch.mutate({
      status: "in_design",
      serviceCategory: fd.get("service") as ServiceCategory,
      assigneeId: String(fd.get("designer")),
      proofreaderId: String(fd.get("proofreader")),
      ...(moved ? { dueAt: new Date(due).toISOString(), dueReason: String(fd.get("reason")) } : {}),
    });
  }
  return (
    <form onSubmit={start} className="grid gap-3">
      <AssignFields choice={designers.data} service={j.service.category} designerId={j.assignee?.id} proofreaderId={j.proofreader?.id} />
      <TextField label="Due date" type="datetime-local" required value={due} onChange={(e) => setDue(e.target.value)} hint="The client's date, in this computer's time zone." />
      {moved && <TextField label="Reason for the new date" name="reason" required minLength={3} maxLength={500} hint="Seen by the studio. The client is told the date changed." />}
      <FormError error={patch.error} />
      <Button type="submit" size="sm" loading={patch.isPending}>
        Assign &amp; start design
      </Button>
    </form>
  );
}

/** Closing deletes the proof versions for good, so it says what goes and what stays first. */
function CloseJob({ j }: { j: Job }) {
  const patch = usePatchJob(j.id);
  const files = useJobFiles(j.id);
  const [open, setOpen] = useState(false);
  const of = (kind: FileRef["kind"]) => files.data?.items.filter((f) => f.kind === kind) ?? [];
  const proofs = of("proof").length;
  const close = () => {
    setOpen(false);
    patch.reset();
  };
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Close job
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`Close ${j.number}?`}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              Not yet
            </Button>
            <Button loading={patch.isPending} disabled={!files.data} onClick={() => patch.mutate({ status: "closed" })}>
              {proofs ? "Close and delete versions" : "Close job"}
            </Button>
          </>
        }
      >
        <p>
          {proofs ? `This permanently deletes ${proofs === 1 ? "the proof file" : `all ${proofs} proof files, including the approved one`}. It can't be undone.` : "There are no proof files to delete."}
        </p>
        <p className="mt-4 font-semibold text-navy">Final files that stay</p>
        <ul className="mt-1 list-disc pl-5">
          {of("deliverable").map((f) => (
            <li key={f.id} className="break-all">
              {f.name}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-small text-muted">Files the client sent, comments and approvals are kept too.</p>
        <FormError error={patch.error ?? files.error} />
      </Dialog>
    </>
  );
}

/** Moving a deadline always needs a reason: it's saved with the old date, so reports stay honest. */
function DueDate({ j }: { j: Job }) {
  const patch = usePatchJob(j.id);
  const me = useMe();
  const [open, setOpen] = useState(() => location.hash === "#due-date"); // the overview links straight to it
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    patch.mutate({ dueAt: new Date(String(fd.get("due"))).toISOString(), dueReason: String(fd.get("reason")) }, { onSuccess: () => setOpen(false) });
  }
  return (
    <div className="text-small">
      <p className="font-semibold text-navy">Due date</p>
      <p className="mt-1 flex justify-between gap-3">
        {fmtDate(j.dueAt, me.timeZone)}
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="font-semibold text-blue hover:underline">
          {open ? "Cancel" : "Change due date"}
        </button>
      </p>
      {open && (
        <form onSubmit={save} className="mt-3 grid gap-3 rounded-md bg-offwhite p-4">
          <TextField label="New due date" name="due" type="datetime-local" required defaultValue={local(j.dueAt)} hint="In this computer's time zone." />
          <TextField label="Reason" name="reason" required minLength={3} maxLength={500} hint="Seen by the studio, not the client." />
          <FormError error={patch.error} />
          <Button type="submit" size="sm" loading={patch.isPending}>
            Save due date
          </Button>
        </form>
      )}
    </div>
  );
}
