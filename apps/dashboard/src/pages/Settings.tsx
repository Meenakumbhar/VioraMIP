import { Link } from "@tanstack/react-router";
import { ASK_AFTER_MONTHS, UPLOAD_LIMITS_MB, type EngagementModel, type SettingsPatch, type StudioSettings } from "@viora/contracts";
import type { FormEvent, ReactNode } from "react";
import { useLog, usePatchSettings, useSettings } from "../api.ts";
import { ActivityFeed } from "../components/Activity.tsx";
import { list, text } from "../components/ClientForms.tsx";
import { ENGAGEMENT } from "../components/OrgDetails.tsx";
import { Button } from "../components/ui/Button.tsx";
import { SelectField, TextField } from "../components/ui/Field.tsx";
import { Icon } from "../components/ui/Icon.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { ErrorState, FormError, Loading, PageHeader } from "../components/ui/States.tsx";
import { fmtLimit } from "../lib/format.ts";
import { MOCKING } from "../lib/http.ts";

/** Rules the API enforces for everyone. They are listed so nobody looks for a switch. */
const ALWAYS_ON = [
  "Every proof is checked before the client sees it. Owners and admins can skip a check, with a reason in the log",
  'Clients see "Viora studio", never team names',
  "Clients can't download anything until the job is marked printing or delivered",
  "Closing a job deletes every proof version. Only the final files, the client's own files and the history are kept",
  "Clients can ask for changes as many times as they need",
  "There is always at least one owner",
  "The activity log can't be edited or deleted",
];

/** S8: owners only. */
export default function Settings() {
  const q = useSettings();
  return (
    <>
      <PageHeader title="Settings" sub="For the whole studio. Only owners can change these." />
      {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={q.refetch} /> : <Sections s={q.data} />}
    </>
  );
}

function Sections({ s }: { s: StudioSettings }) {
  const recent = useLog({ kind: "settings", days: 0, limit: 3 });
  return (
    <div className="grid items-start gap-5 lg:grid-cols-3">
      <div className="grid gap-5 lg:col-span-2">
        <Section title="New clients start with" read={(fd) => ({ engagementModel: text(fd, "engagementModel") as EngagementModel, standardTurnaround: text(fd, "turnaround") })}>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Engagement" name="engagementModel" defaultValue={s.engagementModel} options={list(ENGAGEMENT)} />
            <TextField label="Standard turnaround" name="turnaround" required maxLength={100} defaultValue={s.standardTurnaround} />
          </div>
          <p className="text-xs text-muted">You can still change these for each client. Clients you already have keep their own agreement.</p>
        </Section>
        <Section title="Files" read={(fd) => ({ maxUploadMb: Number(fd.get("max")), askAfterMonths: Number(fd.get("ask")) })}>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Largest file someone can upload" name="max" hint="2 GB is the most the system allows." defaultValue={s.maxUploadMb} options={UPLOAD_LIMITS_MB.map((n) => ({ value: String(n), label: fmtLimit(n) }))} />
            <SelectField label="Ask about final files after" name="ask" hint="Counted from when the job closes." defaultValue={s.askAfterMonths} options={ASK_AFTER_MONTHS.map((n) => ({ value: String(n), label: `${n} months` }))} />
          </div>
          <p className="text-xs text-muted">
            When the time is up, owners are asked whether to keep or delete the final files and the files the client sent.
            {MOCKING && " In this demo the choice is saved, but nobody is asked yet."}
          </p>
        </Section>
      </div>
      <div className="grid gap-5">
        <Panel title="Always on" flush>
          <ul className="divide-y divide-rule text-small">
            {ALWAYS_ON.map((rule) => (
              <li key={rule} className="flex gap-3 px-5 py-3">
                <Icon name="check" className="mt-0.5 size-4 text-success" />
                {rule}
              </li>
            ))}
          </ul>
          <p className="border-t border-rule px-5 py-3 text-xs text-muted">These protect your clients and your records, so they have no switch.</p>
        </Panel>
        <Panel
          title="Recent changes"
          action={
            <Link to="/log" search={{ kind: "settings", days: 0 }} className="text-small font-semibold text-blue hover:underline">
              Activity log
            </Link>
          }
        >
          {recent.isPending ? <Loading /> : recent.isError ? <ErrorState error={recent.error} retry={recent.refetch} /> : <ActivityFeed items={recent.data.items} />}
        </Panel>
      </div>
    </div>
  );
}

function Section({ title, read, children }: { title: string; read: (fd: FormData) => SettingsPatch; children: ReactNode }) {
  const patch = usePatchSettings();
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    patch.mutate(read(new FormData(e.currentTarget)));
  };
  return (
    <Panel title={title}>
      <form onSubmit={save} onChange={() => patch.reset()} className="grid gap-4">
        {children}
        <FormError error={patch.error} />
        <div className="flex items-center gap-4">
          <Button type="submit" loading={patch.isPending}>
            Save<span className="sr-only"> {title.toLowerCase()}</span>
          </Button>
          <p role="status" className="text-small font-semibold text-success">
            {patch.isSuccess && "Saved"}
          </p>
        </div>
      </form>
    </Panel>
  );
}
