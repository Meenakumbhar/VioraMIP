/** The database tables. Only adds what is missing, so it's safe to run again. The sign-in tables come from Better Auth. */
import { getMigrations } from "better-auth/db/migration";
import type { Pool } from "pg";
import type { Auth } from "./auth.ts";

const CLIENTS = `
create table if not exists clients (
  id text primary key,
  name text not null,
  type text not null,
  country text not null,
  "mainService" text not null,
  agreement jsonb not null,
  "createdAt" timestamptz not null default now(),
  "archivedAt" timestamptz
);
create unique index if not exists clients_name on clients (lower(name));`;

/** Runs after the users table exists. */
const RULES = `
do $$ begin
  if not exists (select from pg_constraint where conname = 'users_client') then
    alter table users add constraint users_client foreign key ("clientId") references clients (id);
    -- A client contact always belongs to a client, and a team member never does
    alter table users add constraint users_role check (role in ('owner','admin','designer','proofreader','client') and (role = 'client') = ("clientId" is not null));
  end if;
end $$;
create table if not exists audit_log (
  id text primary key,
  at timestamptz not null default now(),
  "byId" text not null references users (id),
  text text not null,
  "orgId" text references clients (id)
);
-- Nobody can change or delete an entry, not even the API
create or replace function audit_log_is_final() returns trigger language plpgsql as $$ begin raise exception 'The activity log cannot be changed'; end $$;
create or replace trigger audit_log_final before update or delete on audit_log for each row execute function audit_log_is_final();
alter table audit_log add column if not exists settings boolean not null default false;
alter table audit_log add column if not exists seq bigint generated always as identity;
-- Null until their browser tells us
alter table users add column if not exists "timeZone" text;
alter table users add column if not exists "emailOn" boolean not null default true;`;

const history = (t: string) => `create or replace trigger ${t}_final before update or delete on ${t} for each row execute function audit_log_is_final();`;
const ofJob = (t: string) => `create table if not exists ${t} (id text primary key, seq bigint generated always as identity, "jobId" text references jobs (id), data jsonb not null);`;
const ofUser = (t: string) => `create table if not exists ${t} (id text primary key, seq bigint generated always as identity, "userId" text not null references users (id), data jsonb not null);`;
/** Each row is one item of the lists in packages/studio/src/db.ts, kept as JSON, with only the columns the database checks beside it. */
const STUDIO = `
-- One row: the settings, and a number that goes up with every change
create table if not exists studio (one boolean primary key default true check (one), rev bigint not null default 1, data jsonb not null default '{}');
insert into studio default values on conflict do nothing;
create table if not exists jobs (id text primary key, seq bigint generated always as identity, number text not null unique, "clientId" text not null references clients (id), data jsonb not null);
${["files", "proofs", "comments", "messages", "activity", "stages", "due_changes"].map(ofJob).join("\n")}
${["notifications", "uploads"].map(ofUser).join("\n")}
-- Files to delete from storage. A row goes away only once the file is really gone
create table if not exists removals (key text primary key);
create index if not exists notifications_user on notifications ("userId", seq desc);
${["activity", "stages", "due_changes"].map(history).join("\n")}`;

export async function migrate(pool: Pool, auth: Auth) {
  await pool.query(CLIENTS);
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
  await runMigrations();
  await pool.query(RULES);
  await pool.query(STUDIO);
  return [...toBeCreated, ...toBeAdded].map((t) => t.table);
}
