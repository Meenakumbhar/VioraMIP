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
create or replace trigger audit_log_final before update or delete on audit_log for each row execute function audit_log_is_final();`;

export async function migrate(pool: Pool, auth: Auth) {
  await pool.query(CLIENTS);
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
  await runMigrations();
  await pool.query(RULES);
  return [...toBeCreated, ...toBeAdded].map((t) => t.table);
}
