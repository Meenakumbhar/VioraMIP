import { getRouteApi, useNavigate } from "@tanstack/react-router";
import type { ClientRecord, ServiceCategory } from "@viora/contracts";
import { useState, type FormEvent } from "react";
import { useClients, useCreateClientJob, useDesigners } from "../api.ts";
import { AssignFields, local } from "../components/AssignFields.tsx";
import { FilePicker } from "../components/FilePicker.tsx";
import { Button } from "../components/ui/Button.tsx";
import { SelectField, TextArea, TextField } from "../components/ui/Field.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, FormError, Loading, PageHeader } from "../components/ui/States.tsx";
import { uploadFile } from "../lib/http.ts";

const route = getRouteApi("/authed/shell/jobs/new");

/** S3: work a client sent by phone or email, entered by an owner or admin. */
export default function NewClientJob() {
  const search = route.useSearch();
  const navigate = useNavigate();
  const clients = useClients();
  const create = useCreateClientJob();
  const [orgId, setOrg] = useState(search.client ?? "");
  const [now, setNow] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (clients.isPending) return <Loading />;
  if (clients.isError) return <ErrorState error={clients.error} retry={clients.refetch} />;
  const active = clients.data.items.filter((c) => !c.archivedAt);
  if (!active.length) return <Empty title="No active clients">Add a client first, then create a job for them.</Empty>;
  const org = active.find((c) => c.id === orgId);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) ?? "").trim();
    const optional = (k: string) => (get(k) ? { [k]: get(k) } : {});
    setBusy(true);
    setError(null);
    try {
      const uploadIds = [];
      for (const f of files) uploadIds.push(await uploadFile(f, "brief_asset"));
      const job = await create.mutateAsync({
        org: orgId,
        askedById: get("askedBy"),
        title: get("title"),
        brief: { description: get("description"), ...optional("format"), ...optional("quantity"), ...optional("cloudFolderUrl") },
        priority: get("priority") as "standard" | "urgent",
        dueAt: new Date(get("due")).toISOString(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        uploadIds,
        ...(now ? { start: { serviceCategory: get("service") as ServiceCategory, assigneeId: get("designer"), proofreaderId: get("proofreader") } } : {}),
      });
      navigate({ to: "/jobs/$jobId", params: { jobId: job.id } });
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  const choice = (value: boolean, label: string) => (
    <label className="flex cursor-pointer items-center gap-2.5 text-small font-semibold text-navy">
      <input type="radio" name="when" checked={now === value} onChange={() => setNow(value)} className="size-4 accent-blue" />
      {label}
    </label>
  );
  return (
    <>
      <PageHeader title="New job for a client" sub="For work a client sends by phone or email. They'll see it in their dashboard like any other job." />
      <form onSubmit={save} className="grid items-start gap-5 lg:grid-cols-3">
        <Panel title="The request" className="min-w-0 lg:col-span-2">
          <div className="grid gap-5 md:grid-cols-2">
            <SelectField label="Client" required value={org?.id ?? ""} onChange={(e) => setOrg(e.target.value)} options={[{ value: "", label: "Choose a client" }, ...active.map((c) => ({ value: c.id, label: c.name }))]} />
            <AskedBy key={org?.id} org={org} />
            <TextField className="md:col-span-2" label="Title" name="title" required minLength={3} maxLength={160} />
            <TextArea className="md:col-span-2" label="Brief" name="description" required minLength={20} maxLength={5000} hint="At least 20 characters. The client can read it." />
            <TextField label="Format / size" name="format" maxLength={200} />
            <TextField label="Pages / quantity" name="quantity" maxLength={100} />
            <SelectField label="Priority" name="priority" options={[{ value: "standard", label: "Standard" }, { value: "urgent", label: "Urgent" }]} />
            <TextField label="Shared folder link" name="cloudFolderUrl" type="url" pattern="https://.*" title="Use a secure https:// link" placeholder="https://" />
            <div className="md:col-span-2">
              <p className="mb-1.5 text-small font-semibold text-navy">Files</p>
              <FilePicker files={files} onChange={setFiles} />
            </div>
          </div>
        </Panel>
        <Panel title="Assign" className="min-w-0">
          <div className="grid gap-4">
            <fieldset className="grid gap-4">
              <legend className="sr-only">When does design start?</legend>
              {choice(true, "Assign now and start design")}
              {now && (org ? <Assign key={org.id} org={org} /> : <p className="text-small text-muted">Choose a client to see who usually designs for them.</p>)}
              {choice(false, "Leave it in the Queue and assign later")}
            </fieldset>
            <TextField label="Due date" name="due" type="datetime-local" required min={local(new Date().toISOString())} hint="In this computer's time zone." />
            <p className="text-xs text-muted">
              {now ? "Design starts at once. The designer, the proofreader and the client are notified." : "The job waits in the Queue. The client is told it was added."} The studio's history shows that you created it.
            </p>
            <FormError error={error} />
            <Button type="submit" loading={busy}>
              {now ? <>Create job &amp; start design</> : "Create job"}
            </Button>
          </div>
        </Panel>
      </form>
    </>
  );
}

function AskedBy({ org }: { org: ClientRecord | undefined }) {
  const people = org?.contacts.filter((p) => p.active) ?? [];
  return <SelectField label="Asked for by" name="askedBy" required defaultValue={people.length === 1 ? people[0]!.id : ""} {...(org && !people.length ? { hint: "This client has no contacts. Invite one on the client's page first." } : {})} options={[{ value: "", label: org ? "Choose a contact" : "Choose a client first" }, ...people.map((p) => ({ value: p.id, label: p.name }))]} />;
}

function Assign({ org }: { org: ClientRecord }) {
  const q = useDesigners({ org: org.id });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  return <AssignFields choice={q.data} service={org.mainService} />;
}
