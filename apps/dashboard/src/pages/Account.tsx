import { useState, type FormEvent } from "react";
import { useMe, usePatchMe } from "../api.ts";
import { Button } from "../components/ui/Button.tsx";
import { Checkbox, SelectField, TextField } from "../components/ui/Field.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { FormError, PageHeader } from "../components/ui/States.tsx";

const ZONES = Intl.supportedValuesOf("timeZone");

/** D9 Account: profile, time zone, notification preferences. Password change arrives with real auth. */
export default function Account() {
  const me = useMe();
  const patch = usePatchMe();
  const [saved, setSaved] = useState(false);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSaved(false);
    await patch.mutateAsync({ name: String(fd.get("name")), timeZone: String(fd.get("timeZone")), notificationPrefs: { email: fd.get("email") === "on" } });
    setSaved(true);
  }

  return (
    <>
      <PageHeader title="Account" />
      <Panel title="Profile" className="max-w-2xl">
        <form onSubmit={save} className="grid gap-5">
          <TextField label="Name" name="name" required defaultValue={me.name} />
          <TextField label="Email" value={me.email} disabled hint="Contact Viora to change your sign-in email." />
          <SelectField label="Time zone" name="timeZone" defaultValue={me.timeZone} hint="Deadlines and dates are shown in this zone." options={ZONES.map((z) => ({ value: z, label: z.replace(/_/g, " ") }))} />
          <Checkbox label="Email me about proofs, scopes, messages and deliveries" name="email" defaultChecked={me.notificationPrefs.email} />
          <FormError error={patch.error} />
          <div className="flex items-center gap-4">
            <Button type="submit" loading={patch.isPending}>
              Save changes
            </Button>
            {saved && (
              <p role="status" className="text-small font-semibold text-success">
                Saved
              </p>
            )}
          </div>
        </form>
      </Panel>
    </>
  );
}
