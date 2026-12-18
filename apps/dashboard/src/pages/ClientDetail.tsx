import { getRouteApi, Link } from "@tanstack/react-router";
import { SERVICE_LABEL, type Agreement, type EngagementModel, type ServiceCategory } from "@viora/contracts";
import { useState, type FormEvent } from "react";
import { useInviteContact, useJobs, useMe, useOrganisation, usePatchOrg } from "../api.ts";
import { AgreementPanel, ContactsList, ENGAGEMENT, ORG_TYPE } from "../components/OrgDetails.tsx";
import { JobTable } from "../components/JobTable.tsx";
import { Button } from "../components/ui/Button.tsx";
import { SelectField, TextArea, TextField } from "../components/ui/Field.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { ErrorState, FormError, Loading, PageHeader } from "../components/ui/States.tsx";

const route = getRouteApi("/authed/shell/clients/$clientId");

/** D8 Client detail (admin): agreement (editable), contacts (invite), jobs. */
export default function ClientDetail() {
  const { clientId } = route.useParams();
  const me = useMe();
  const q = useOrganisation(clientId);
  const jobs = useJobs();
  const patch = usePatchOrg(clientId);
  const invite = useInviteContact(clientId);
  const [editing, setEditing] = useState(false);

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  const o = q.data;

  async function saveAgreement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const a: Partial<Agreement> = {
      engagementModel: fd.get("engagementModel") as EngagementModel,
      revisionsAllowedDefault: Number(fd.get("revisions")),
      standardTurnaround: String(fd.get("turnaround")),
      fileSpecs: String(fd.get("fileSpecs")),
      whiteLabelNotes: String(fd.get("whiteLabelNotes")),
    };
    await patch.mutateAsync({ agreement: a, mainService: fd.get("mainService") as ServiceCategory });
    setEditing(false);
  }
  async function sendInvite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    await invite.mutateAsync({ name: String(fd.get("name")), email: String(fd.get("email")) });
    form.reset();
  }

  return (
    <>
      <PageHeader crumb={<Link to="/clients" className="hover:underline">Clients</Link>} title={o.name} action={<span className="text-small text-muted">{ORG_TYPE[o.type]} · {o.country}</span>} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {editing ? (
          <Panel title="Edit agreement">
            <form onSubmit={saveAgreement} className="grid gap-4">
              <SelectField label="Main service" name="mainService" defaultValue={o.mainService} hint="Every new request from this client uses it." options={Object.entries(SERVICE_LABEL).map(([value, label]) => ({ value, label }))} />
              <SelectField label="Engagement model" name="engagementModel" defaultValue={o.agreement.engagementModel} options={Object.entries(ENGAGEMENT).map(([value, label]) => ({ value, label }))} />
              <div className="grid grid-cols-2 gap-4">
                <TextField label="Revision rounds per job" name="revisions" type="number" min={0} max={20} defaultValue={o.agreement.revisionsAllowedDefault} />
                <TextField label="Standard turnaround" name="turnaround" defaultValue={o.agreement.standardTurnaround} />
              </div>
              <TextArea label="File specifications" name="fileSpecs" defaultValue={o.agreement.fileSpecs} rows={2} />
              <TextArea label="White-label notes" name="whiteLabelNotes" defaultValue={o.agreement.whiteLabelNotes} rows={2} />
              <FormError error={patch.error} />
              <div className="flex gap-3">
                <Button type="submit" loading={patch.isPending}>
                  Save agreement
                </Button>
                <Button variant="secondary" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </Panel>
        ) : (
          <div className="grid gap-2">
            <AgreementPanel org={o} />
            <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setEditing(true)}>
              Edit agreement
            </Button>
          </div>
        )}
        <Panel title="Contacts" flush>
          <ContactsList org={o} />
          <form onSubmit={sendInvite} className="grid gap-3 border-t border-rule p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <TextField label="Name" name="name" required />
            <TextField label="Email" name="email" type="email" required />
            <Button type="submit" size="sm" loading={invite.isPending}>
              Invite
            </Button>
            <div className="sm:col-span-3">
              <FormError error={invite.error} />
            </div>
          </form>
        </Panel>
      </div>
      <Panel title="Jobs" flush className="mt-6">
        {jobs.isPending ? <Loading /> : <JobTable jobs={(jobs.data?.items ?? []).filter((j) => j.organisation.id === o.id)} staff tz={me.timeZone} />}
      </Panel>
    </>
  );
}
