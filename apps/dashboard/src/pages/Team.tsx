import { can, type Role, type TeamInvite, type TeamPatch, type TeamRecord } from "@viora/contracts";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useInviteTeam, useMe, usePatchTeam, useTeam } from "../api.ts";
import { DialogForm } from "../components/ClientForms.tsx";
import { Button } from "../components/ui/Button.tsx";
import { Dialog } from "../components/ui/Dialog.tsx";
import { SelectField, TextField } from "../components/ui/Field.tsx";
import { Icon } from "../components/ui/Icon.tsx";
import { Avatar, Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, FormError, Loading, PageHeader } from "../components/ui/States.tsx";
import { Tag, ViewButtons } from "../components/ui/Views.tsx";
import { describeLoad, WorkBars, WorkLink } from "../components/WorkBars.tsx";
import { inviteNote } from "../lib/google.ts";
import { inDemo } from "../lib/http.ts";
import { fmtDate, plural } from "../lib/format.ts";

type TeamRole = TeamInvite["role"];
const ROLES: { value: TeamRole; label: string }[] = [
  { value: "designer", label: "Designer" },
  { value: "proofreader", label: "Proofreader" },
  { value: "admin", label: "Admin" },
  { value: "owner", label: "Owner" },
];
const ROLE = Object.fromEntries(ROLES.map((r) => [r.value, r.label])) as Record<Role, string>;
const senior = (r: Role) => r === "owner" || r === "admin";
const ready = (m: TeamRecord) => m.active && !m.invitedAt;
const first = (m: TeamRecord) => m.name.split(" ")[0];
const more = "text-small font-semibold text-blue-hover hover:underline";

/** S4: who is here, what they're working on, and their access. */
export default function Team() {
  const me = useMe();
  const q = useTeam();
  const patch = usePatchTeam();
  const [view, setView] = useState<"current" | "deactivated">("current");
  const [chosen, setChosen] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  const team = q.data.items;
  const seniors = can(me.role, "team.manageAdmins");
  const current = team.filter((m) => m.active).sort((a, b) => Number(!!a.invitedAt) - Number(!!b.invitedAt)); // invited people last
  const gone = team.filter((m) => !m.active);
  const shown = view === "current" ? current : gone;
  const person = shown.find((m) => m.id === chosen);
  const owners = team.filter((m) => m.role === "owner" && ready(m));
  const invited = current.filter((m) => m.invitedAt).length;

  return (
    <>
      <PageHeader
        title="Team"
        sub={`${plural(current.length - invited, "active person", "active people")}${invited ? `, ${invited} invited` : ""}`}
        action={
          <Button size="sm" variant="secondary" onClick={() => setInviting(true)}>
            <Icon name="plus" className="size-4" />
            Invite person
          </Button>
        }
      />
      <ViewButtons label="Which people" value={view} onChange={setView} options={[["current", `Current ${current.length}`], ["deactivated", `Deactivated ${gone.length}`]]} />
      <FormError error={patch.error} />
      {patch.isSuccess && (
        <p role="status" className="mb-4 text-small font-semibold text-success">
          Invite sent again to {patch.data.name}.{inDemo() && " (The demo doesn't send real emails.)"}
        </p>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <Panel flush className={person ? "min-w-0 max-lg:order-2 lg:col-span-2" : "min-w-0 lg:col-span-3"}>
          {shown.length ? (
            <table className="w-full text-left text-small">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-3 pr-3 pl-5 font-medium">Person</th>
                  <th className="hidden px-3 py-3 font-medium sm:table-cell">Role</th>
                  <th className="hidden px-3 py-3 font-medium md:table-cell">Work now</th>
                  <th className="hidden px-3 py-3 font-medium sm:table-cell">Access</th>
                  <th className="py-3 pr-5 pl-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m) => {
                  const status = !m.active ? <Tag tone="plain">Deactivated</Tag> : m.invitedAt ? <Tag tone="warn">Invited {fmtDate(m.invitedAt, me.timeZone, false)}</Tag> : <Tag tone="good">Active</Tag>;
                  return (
                    <tr key={m.id} className={`border-t border-rule ${m.id === chosen ? "bg-blue-50 shadow-[inset_3px_0_var(--color-blue)]" : ""}`}>
                      <td className="py-3 pr-3 pl-5">
                        <div className="flex items-center gap-3">
                          <Avatar name={m.name} />
                          <div className="min-w-0">
                            <p className="font-semibold text-navy">
                              {m.name}
                              {m.id === me.id && <span className="font-normal text-muted"> (you)</span>}
                            </p>
                            <p className="text-xs break-all text-muted">{m.email}</p>
                            <p className="mt-1 flex items-center gap-2 text-xs sm:hidden">
                              {ROLE[m.role]} {status}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-3 py-3 sm:table-cell">{ROLE[m.role]}</td>
                      <td className="hidden px-3 py-3 text-muted md:table-cell">
                        {ready(m) && (
                          <span className="flex items-center gap-2.5 whitespace-nowrap">
                            <WorkBars load={m.load} block="w-4" />
                            <WorkLink person={m} load={m.load} none="No jobs" className={more} />
                          </span>
                        )}
                      </td>
                      <td className="hidden px-3 py-3 sm:table-cell">{status}</td>
                      <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap">
                        {(seniors || !senior(m.role)) && (
                          <span className="inline-flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
                          {m.active && m.invitedAt && (
                            <button type="button" disabled={patch.isPending} onClick={() => patch.mutate({ id: m.id, resendInvite: true })} className={more}>
                              Resend<span className="sr-only"> the invite to {m.name}</span>
                            </button>
                          )}
                          <button type="button" aria-expanded={m.id === chosen} onClick={() => setChosen(m.id === chosen ? null : m.id)} className={more}>
                            Manage<span className="sr-only"> {m.name}</span>
                          </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <Empty title="Nobody is deactivated">People you deactivate are listed here, and can be reactivated.</Empty>
          )}
          {view === "current" && owners.length === 1 && <p className="border-t border-rule px-5 py-3 text-xs text-muted">{owners[0]!.name} is the only owner, so this role can't be changed and the account can't be deactivated. Add a second owner first.</p>}
          {!seniors && <p className="border-t border-rule px-5 py-3 text-xs text-muted">Only an owner can manage admins and owners.</p>}
        </Panel>
        {person && <Manage key={person.id} m={person} team={team} seniors={seniors} lastOwner={owners.length === 1 && owners[0]!.id === person.id} me={me.id} close={() => setChosen(null)} />}
      </div>
      <Dialog open={inviting} onClose={() => setInviting(false)} title="Invite a person">
        {inviting && <InvitePerson seniors={seniors} close={() => setInviting(false)} />}
      </Dialog>
    </>
  );
}

function InvitePerson({ seniors, close }: { seniors: boolean; close: () => void }) {
  const invite = useInviteTeam();
  return (
    <DialogForm onSave={(fd) => invite.mutate({ name: String(fd.get("name")), email: String(fd.get("email")), role: fd.get("role") as TeamRole }, { onSuccess: close })} save="Send invite" busy={invite.isPending} error={invite.error} close={close}>
      <TextField label="Name" name="name" required maxLength={100} />
      <TextField label="Email" name="email" type="email" required />
      <SelectField label="Role" name="role" {...(seniors ? {} : { hint: "Only an owner can add admins and owners." })} options={ROLES.filter((r) => seniors || !senior(r.value))} />
      <p className="text-small text-muted">{inviteNote()}</p>
      <p className="rounded-md bg-blue-50 p-3 text-small">
        Inviting a client? Go to{" "}
        <Link to="/clients" className="font-semibold text-navy underline">
          Clients
        </Link>
        , open the client, then choose Contacts and Invite.
      </p>
    </DialogForm>
  );
}

const DOES = {
  designer: (r: Role) => can(r, "jobs.work"),
  proofreader: (r: Role) => r === "proofreader" || can(r, "jobs.manage"),
};

function Manage({ m, team, seniors, lastOwner, me, close }: { m: TeamRecord; team: TeamRecord[]; seniors: boolean; lastOwner: boolean; me: string; close: () => void }) {
  const change = usePatchTeam();
  const access = usePatchTeam();
  const [role, setRole] = useState<Role>(m.role);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => panel.current?.focus(), []); // it opens beside the list, or above it on a phone
  const parts = [["designer", m.designing], ["proofreader", m.proofreading]] as const;
  /** Everything they'd have to hand over: all of it when leaving, or only what the new role can't do. */
  const losing = (next?: Role) => parts.filter(([part, n]) => n > 0 && !(next && DOES[part](next)));

  /** Your own access just changed, so start again with what you may still see. */
  const done = m.id === me ? () => location.assign("/") : close;
  const send = (mutation: typeof change, v: TeamPatch) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const to = (k: string) => (fd.get(k) ? { [k]: String(fd.get(k)) } : {});
    mutation.mutate({ id: m.id, ...v, ...to("designerId"), ...to("proofreaderId") }, { onSuccess: done });
  };
  const handOver = (list: ReturnType<typeof losing>) =>
    list.map(([part, n]) => (
      <SelectField
        key={part}
        label={`${part === "designer" ? "New designer" : "New proofreader"} for ${plural(n, "open job")}`}
        name={`${part}Id`}
        required
        options={[
          { value: "", label: `Choose a ${part}` },
          ...team.filter((x) => x.id !== m.id && ready(x) && DOES[part](x.role)).map((x) => ({ value: x.id, label: `${x.name} (${plural(part === "designer" ? x.designing : x.proofreading, "open job")})` })),
        ]}
      />
    ));

  return (
    <section ref={panel} tabIndex={-1} aria-labelledby="manage-title" className="min-w-0 rounded-[10px] border border-rule bg-white outline-none max-lg:order-1">
      <header className="flex items-center gap-3 border-b border-rule px-5 py-3">
        <Avatar name={m.name} size="sm" />
        <h2 id="manage-title" className="font-semibold text-navy">
          {m.name}
        </h2>
        <button type="button" onClick={close} className="ml-auto text-small font-semibold text-muted hover:text-navy">
          Close
        </button>
      </header>
      <div className="grid gap-5 p-5 text-small">
        {!m.active ? (
          <form onSubmit={send(access, { active: true })} className="grid gap-3">
            <p className="text-muted">{first(m)} can't sign in. Past work keeps this name. Reactivating gives back the {ROLE[m.role].toLowerCase()} role, but not the jobs that were handed over.</p>
            <FormError error={access.error} />
            <Button type="submit" size="sm" className="justify-self-start" loading={access.isPending}>
              Reactivate {first(m)}
            </Button>
          </form>
        ) : lastOwner ? (
          <p className="text-muted">{first(m)} is the only owner. Add a second owner before changing this role or deactivating the account.</p>
        ) : (
          <>
            {m.invitedAt && <p className="text-muted">{first(m)} hasn't signed in yet, so jobs can't be assigned.</p>}
            <form onSubmit={send(change, { role: role as TeamRole })} className="grid gap-3">
              <SelectField label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)} {...(seniors ? {} : { hint: "Only an owner can make someone an admin or owner." })} options={ROLES.filter((r) => seniors || !senior(r.value))} />
              {ready(m) && (
                <p className="text-muted">
                  <b className="font-semibold text-navy">Work now:</b> {describeLoad(m.load) || "nothing"}
                </p>
              )}
              {role !== m.role && handOver(losing(role))}
              <FormError error={change.error} />
              <Button type="submit" size="sm" variant="secondary" className="justify-self-start" disabled={role === m.role} loading={change.isPending}>
                Save changes
              </Button>
            </form>
            <form onSubmit={send(access, { active: false })} className="grid gap-3 border-t border-rule pt-5">
              <h3 className="font-semibold text-navy">{m.invitedAt ? "Cancel the invite" : `Deactivate ${first(m)}`}</h3>
              <p className="text-muted">{m.invitedAt ? "The invite stops working. You can reactivate it later." : `${m.id === me ? "You are" : `${first(m)} is`} signed out at once and can't sign in. Past work keeps this name, and the account can be reactivated later.`}</p>
              {handOver(losing())}
              <FormError error={access.error} />
              <Button type="submit" size="sm" variant="secondary" className="justify-self-start text-danger!" loading={access.isPending}>
                {m.invitedAt ? "Cancel invite" : losing().length ? "Deactivate and hand over jobs" : "Deactivate"}
              </Button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
