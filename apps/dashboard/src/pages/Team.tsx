import type { FormEvent } from "react";
import { useInviteTeam, useTeam } from "../api.ts";
import { Button } from "../components/ui/Button.tsx";
import { SelectField, TextField } from "../components/ui/Field.tsx";
import { Avatar, Panel } from "../components/ui/Panel.tsx";
import { ErrorState, FormError, Loading, PageHeader } from "../components/ui/States.tsx";

/** Team (admin): Viora staff and admins, plus invites. */
export default function Team() {
  const q = useTeam();
  const invite = useInviteTeam();
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    await invite.mutateAsync({ name: String(fd.get("name")), email: String(fd.get("email")), role: fd.get("role") as "staff" | "admin" });
    form.reset();
  }
  return (
    <>
      <PageHeader title="Team" />
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Panel flush className="lg:col-span-2">
          {q.isPending ? (
            <Loading />
          ) : q.isError ? (
            <ErrorState error={q.error} retry={q.refetch} />
          ) : (
            <ul className="divide-y divide-rule">
              {q.data.items.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-5 py-3.5 text-small">
                  <Avatar name={m.name} />
                  <div className="flex-1">
                    <p className="font-semibold text-navy">{m.name}</p>
                    <p className="text-xs text-muted">{m.email}</p>
                  </div>
                  <span className="rounded-pill bg-offwhite px-2.5 py-0.5 text-xs font-semibold text-navy capitalize">{m.role}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Invite a team member">
          <form onSubmit={send} className="grid gap-4">
            <TextField label="Name" name="name" required />
            <TextField label="Email" name="email" type="email" required />
            <SelectField label="Role" name="role" options={[{ value: "staff", label: "Staff" }, { value: "admin", label: "Admin" }]} />
            <FormError error={invite.error} />
            <Button type="submit" loading={invite.isPending}>
              Send invite
            </Button>
          </form>
        </Panel>
      </div>
    </>
  );
}
