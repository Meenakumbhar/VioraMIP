import type { Agreement, ClientRecord, EngagementModel, NewClient, OrganisationType, ServiceCategory } from "@viora/contracts";
import type { FormEvent, ReactNode } from "react";
import { useAddClient, useInviteContact, useNewClientDefaults, usePatchClient } from "../api.ts";
import { inviteNote } from "../lib/google.ts";
import { SERVICES } from "./AssignFields.tsx";
import { ENGAGEMENT, ORG_TYPE } from "./OrgDetails.tsx";
import { Button } from "./ui/Button.tsx";
import { SelectField, TextArea, TextField } from "./ui/Field.tsx";
import { ErrorState, FormError, Loading } from "./ui/States.tsx";

const names = new Intl.DisplayNames("en-US", { type: "region" });
export const countryName = (code: string) => names.of(code) ?? code;
// ponytail: the countries we expect to work with. Add a code here when a client comes from somewhere else.
const COUNTRIES = "AE AT AU BE BG CA CH CY CZ DE DK EE ES FI FR GB GR HK HR HU IE IL IN IS IT JP LT LU LV MT MY NL NO NZ PH PL PT RO SA SE SG SI SK US ZA"
  .split(" ")
  .map((value) => ({ value, label: countryName(value) }))
  .sort((a, b) => a.label.localeCompare(b.label));
export const list = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
const choose = (label: string) => ({ value: "", label });
export const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** A form inside a dialog. Errors from the server show above the buttons. */
export function DialogForm({ onSave, save, busy, error, close, children }: { onSave: (fd: FormData) => void; save: string; busy: boolean; error: unknown; close: () => void; children: ReactNode }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSave(new FormData(e.currentTarget));
  };
  return (
    <form onSubmit={submit} className="grid gap-4">
      {children}
      <FormError error={error} />
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          {save}
        </Button>
      </div>
    </form>
  );
}

function DetailFields({ c }: { c?: ClientRecord }) {
  return (
    <>
      <TextField label="Client name" name="name" required minLength={2} maxLength={120} defaultValue={c?.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Type of business" name="type" required defaultValue={c?.type ?? ""} options={[choose("Choose a type"), ...list(ORG_TYPE)]} />
        <SelectField label="Country" name="country" required defaultValue={c?.country ?? ""} options={[choose("Choose a country"), ...COUNTRIES]} />
      </div>
      <SelectField label="Main service" name="mainService" required defaultValue={c?.mainService ?? ""} hint="Every new request from this client uses it." options={[choose("Choose a service"), ...SERVICES]} />
    </>
  );
}
const details = (fd: FormData) => ({ name: text(fd, "name"), type: text(fd, "type") as OrganisationType, country: text(fd, "country"), mainService: text(fd, "mainService") as ServiceCategory });

function TermsFields({ a }: { a: Agreement }) {
  return (
    <>
      <SelectField label="Engagement" name="engagementModel" defaultValue={a.engagementModel} options={list(ENGAGEMENT)} />
      <TextField label="Standard turnaround" name="turnaround" maxLength={100} defaultValue={a.standardTurnaround} placeholder="e.g. 3 business days" />
    </>
  );
}
const terms = (fd: FormData) => ({ engagementModel: text(fd, "engagementModel") as EngagementModel, standardTurnaround: text(fd, "turnaround") });

export function AddClient({ close, onAdded }: { close: () => void; onAdded: (c: ClientRecord) => void }) {
  const add = useAddClient();
  const defaults = useNewClientDefaults();
  const save = (fd: FormData) => add.mutate({ ...details(fd), agreement: terms(fd), contact: { name: text(fd, "contactName"), email: text(fd, "email") } } satisfies NewClient, { onSuccess: onAdded });
  if (defaults.isPending) return <Loading />;
  if (defaults.isError) return <ErrorState error={defaults.error} retry={defaults.refetch} />;
  return (
    <DialogForm onSave={save} save="Add client" busy={add.isPending} error={add.error} close={close}>
      <DetailFields />
      <TermsFields a={defaults.data} />
      <div className="grid gap-4 border-t border-rule pt-4 sm:grid-cols-2">
        <TextField label="Main contact" name="contactName" required maxLength={100} />
        <TextField label="Contact's email" name="email" type="email" required />
      </div>
      <p className="text-xs text-muted">The contact is invited to sign in. You can invite more people later. {inviteNote()}</p>
    </DialogForm>
  );
}

export function EditClient({ c, close }: { c: ClientRecord; close: () => void }) {
  const patch = usePatchClient(c.id);
  return (
    <DialogForm onSave={(fd) => patch.mutate(details(fd), { onSuccess: close })} save="Save client" busy={patch.isPending} error={patch.error} close={close}>
      <DetailFields c={c} />
    </DialogForm>
  );
}

export function EditAgreement({ c, close }: { c: ClientRecord; close: () => void }) {
  const patch = usePatchClient(c.id);
  const save = (fd: FormData) => patch.mutate({ agreement: { ...terms(fd), fileSpecs: text(fd, "fileSpecs"), whiteLabelNotes: text(fd, "whiteLabelNotes") } }, { onSuccess: close });
  return (
    <DialogForm onSave={save} save="Save agreement" busy={patch.isPending} error={patch.error} close={close}>
      <TermsFields a={c.agreement} />
      <TextArea label="File specifications" name="fileSpecs" maxLength={2000} defaultValue={c.agreement.fileSpecs} rows={2} />
      <TextArea label="White-label notes" name="whiteLabelNotes" maxLength={2000} defaultValue={c.agreement.whiteLabelNotes} rows={2} />
    </DialogForm>
  );
}

export function InviteContact({ c, close }: { c: ClientRecord; close: () => void }) {
  const invite = useInviteContact(c.id);
  return (
    <DialogForm onSave={(fd) => invite.mutate({ name: text(fd, "name"), email: text(fd, "email") }, { onSuccess: close })} save="Send invite" busy={invite.isPending} error={invite.error} close={close}>
      <TextField label="Name" name="name" required maxLength={100} />
      <TextField label="Email" name="email" type="email" required />
      <p className="text-small text-muted">{inviteNote()}</p>
    </DialogForm>
  );
}
