import { useNavigate } from "@tanstack/react-router";
import { NewJobRequest, SERVICE_LABEL } from "@viora/contracts";
import { useEffect, useState } from "react";
import { useCreateJob, useOrganisation } from "../api.ts";
import { uploadFile } from "../lib/http.ts";
import { fmtDate, fmtSize } from "../lib/format.ts";
import { Button } from "../components/ui/Button.tsx";
import { SelectField, TextArea, TextField } from "../components/ui/Field.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { ErrorState, FormError, Loading, PageHeader } from "../components/ui/States.tsx";

const STEPS = ["Brief & specs", "Files", "Review & submit"];
const DRAFT_KEY = "viora.draft.request.v2";
type Draft = { title: string; description: string; format: string; quantity: string; brandGuidelines: string; cloudFolderUrl: string; priority: "standard" | "urgent"; due: string };
const EMPTY: Draft = { title: "", description: "", format: "", quantity: "", brandGuidelines: "", cloudFolderUrl: "", priority: "standard", due: "" };
// ponytail: deadline is entered in the browser's own time zone; add a zone picker if clients book for other zones.
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** D3 New request — 3 steps (the service is the organisation's main service, set at onboarding), draft autosaved locally, validated with the shared NewJobRequest schema. */
export default function NewRequest() {
  const org = useOrganisation();
  const create = useCreateJob();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>(() => ({ ...EMPTY, ...JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}") }));
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState<unknown>(null);

  useEffect(() => localStorage.setItem(DRAFT_KEY, JSON.stringify(d)), [d]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const payload = () => ({
    title: d.title,
    brief: {
      description: d.description,
      ...(d.format ? { format: d.format } : {}),
      ...(d.quantity ? { quantity: d.quantity } : {}),
      ...(d.brandGuidelines ? { brandGuidelines: d.brandGuidelines } : {}),
      ...(d.cloudFolderUrl ? { cloudFolderUrl: d.cloudFolderUrl } : {}),
    },
    priority: d.priority,
    dueAt: d.due ? new Date(d.due).toISOString() : "",
    timeZone: TZ,
  });
  const STEP_FIELDS = [["title", "brief.description", "brief.format", "brief.quantity", "brief.brandGuidelines", "dueAt"], ["brief.cloudFolderUrl"], []];

  /** Validate the whole request, but only show (and block on) errors belonging to steps up to `upTo`. */
  function check(upTo: number) {
    const r = NewJobRequest.safeParse(payload());
    const all = r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
    const relevant = Object.fromEntries(Object.entries(all).filter(([k]) => STEP_FIELDS.slice(0, upTo + 1).flat().includes(k)));
    if (d.due && Date.parse(d.due) < Date.now()) relevant["dueAt"] = "Choose a deadline in the future";
    setErrors(relevant);
    const firstBad = STEP_FIELDS.findIndex((fs) => fs.some((f) => f in relevant));
    if (firstBad !== -1) setStep(firstBad);
    return firstBad === -1;
  }

  async function submit() {
    if (!check(2)) return;
    setBusy(true);
    setUploadError(null);
    try {
      const uploadIds = [];
      for (const f of files) uploadIds.push(await uploadFile(f, "brief_asset"));
      const job = await create.mutateAsync({ ...(payload() as NewJobRequest), uploadIds });
      localStorage.removeItem(DRAFT_KEY);
      navigate({ to: "/jobs/$jobId", params: { jobId: job.id } });
    } catch (e) {
      setUploadError(e);
    } finally {
      setBusy(false);
    }
  }

  if (org.isPending) return <Loading />;
  if (org.isError) return <ErrorState error={org.error} retry={org.refetch} />;
  const service = SERVICE_LABEL[org.data.mainService];

  return (
    <>
      <PageHeader crumb="Jobs / New request" title="New Request" action={<span className="text-small text-muted">Draft saved on this device</span>} />
      <p className="mb-5 text-small text-muted">
        Service: <b className="font-semibold text-navy">{service}</b> — your organisation's main service. The team can adjust it if this request needs something different.
      </p>
      <ol className="mb-6 grid grid-cols-3 gap-2">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={`border-t-4 pt-2 text-xs font-semibold ${i < step ? "border-success text-success" : i === step ? "border-blue text-navy" : "border-rule text-muted"}`}>
            <span className="block tracking-wider uppercase">Step {i + 1}</span>
            <span className="hidden sm:inline">{s}</span>
          </li>
        ))}
      </ol>

      <Panel>
        <div className="grid gap-5">
          {step === 0 && (
            <div className="grid gap-5 md:grid-cols-2">
              <TextField className="md:col-span-2" label="Request title" required value={d.title} onChange={(e) => set("title", e.target.value)} error={errors.title} placeholder="e.g. Weekly community paper — issue 4" />
              <TextArea className="md:col-span-2" label="Brief" required value={d.description} onChange={(e) => set("description", e.target.value)} error={errors["brief.description"]} placeholder="What you need, house style, content sources, anything we should know…" />
              <TextField label="Format / size" value={d.format} onChange={(e) => set("format", e.target.value)} placeholder="e.g. Tabloid 289×380 mm" />
              <TextField label="Pages / quantity" value={d.quantity} onChange={(e) => set("quantity", e.target.value)} placeholder="e.g. 24 pages" />
              <TextField label="Deadline" type="datetime-local" required value={d.due} onChange={(e) => set("due", e.target.value)} error={errors.dueAt} hint={`Your time zone: ${TZ}`} />
              <SelectField label="Priority" value={d.priority} onChange={(e) => set("priority", e.target.value as Draft["priority"])} options={[{ value: "standard", label: "Standard" }, { value: "urgent", label: "Urgent" }]} />
              <TextField className="md:col-span-2" label="Brand guidelines reference" value={d.brandGuidelines} onChange={(e) => set("brandGuidelines", e.target.value)} placeholder="e.g. House style v3 (in the shared folder)" />
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-5">
              <label className="grid cursor-pointer place-items-center rounded-md border-2 border-dashed border-input-border bg-offwhite p-10 text-center text-small text-muted hover:border-blue">
                <span className="font-semibold text-navy">Choose files to upload</span>
                <span className="mt-1">Content, images, logos and references · up to 2 GB per file</span>
                <input type="file" multiple className="sr-only" onChange={(e) => setFiles((f) => [...f, ...Array.from(e.target.files ?? [])])} />
              </label>
              {files.length > 0 && (
                <ul className="divide-y divide-rule rounded-md border border-rule">
                  {files.map((f, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 px-4 py-3 text-small">
                      <span className="truncate font-semibold text-navy">{f.name}</span>
                      <span className="flex items-center gap-3 text-muted">
                        {fmtSize(f.size)}
                        <button type="button" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} className="font-semibold text-danger hover:underline" aria-label={`Remove ${f.name}`}>
                          Remove
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <TextField label="Or link to a shared folder" type="url" value={d.cloudFolderUrl} onChange={(e) => set("cloudFolderUrl", e.target.value)} error={errors["brief.cloudFolderUrl"]} placeholder="https://" hint="Optional. Dropbox, Google Drive, WeTransfer…" />
            </div>
          )}

          {step === 2 && (
            <dl className="grid gap-x-8 gap-y-4 text-small md:grid-cols-2">
              {[
                ["Title", d.title || "—", 0],
                ["Deadline", d.due ? `${fmtDate(new Date(d.due).toISOString(), TZ)} (${TZ})` : "—", 0],
                ["Priority", d.priority === "urgent" ? "Urgent" : "Standard", 0],
                ["Format / quantity", [d.format, d.quantity].filter(Boolean).join(" · ") || "—", 0],
                ["Files", files.length ? `${files.length} file(s)` : d.cloudFolderUrl || "None", 1],
              ].map(([k, v, s]) => (
                <div key={k as string} className="border-b border-rule pb-3">
                  <dt className="flex justify-between text-xs font-semibold tracking-wider text-muted uppercase">
                    {k}
                    <button type="button" onClick={() => setStep(s as number)} className="tracking-normal text-blue normal-case hover:underline">
                      Edit
                    </button>
                  </dt>
                  <dd className="mt-1 font-semibold text-navy">{v}</dd>
                </div>
              ))}
              <div className="md:col-span-2">
                <dt className="text-xs font-semibold tracking-wider text-muted uppercase">Brief</dt>
                <dd className="mt-1 whitespace-pre-wrap">{d.description || "—"}</dd>
              </div>
            </dl>
          )}

          <FormError error={uploadError} />
          <div className="flex justify-between border-t border-rule pt-5">
            <Button variant="secondary" onClick={() => setStep((s) => s - 1)} disabled={step === 0}>
              Back
            </Button>
            {step < 2 ? (
              <Button onClick={() => check(step) && setStep((s) => s + 1)}>Next</Button>
            ) : (
              <Button onClick={submit} loading={busy}>
                Submit request
              </Button>
            )}
          </div>
        </div>
      </Panel>
    </>
  );
}
