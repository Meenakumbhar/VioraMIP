/** The real database and sign-in, from the environment. Imported only by programs that need them, never by tests. */
import pg from "pg";
import { createAuth } from "./auth.ts";
import { upstash } from "./limit.ts";
import { resend } from "./mail.ts";
import { cloudRun } from "./previews.ts";
import { r2 } from "./storage.ts";

function env(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is missing. Add it to .env, or to the host's settings.`);
  return v;
}

export const pool = new pg.Pool({ connectionString: env("DATABASE_URL"), max: 5 });
// Neon closes idle connections when it sleeps. Without this, that would stop the whole server.
pool.on("error", (e) => console.warn(`Database connection closed: ${(e as { code?: string }).code ?? e.name}`));

export const auth = createAuth({
  database: pool,
  baseURL: env("APP_URL"),
  secret: env("BETTER_AUTH_SECRET"),
  google: { clientId: env("GOOGLE_CLIENT_ID"), clientSecret: env("GOOGLE_CLIENT_SECRET"), prompt: "select_account" },
  ownerEmails: process.env.OWNER_EMAILS ?? "",
  clientOpen: async (id) => (await pool.query(`select 1 from clients where id = $1 and "archivedAt" is null`, [id])).rows.length > 0,
});
export const appURL = new URL(env("APP_URL")).origin;
export const send = resend(env("RESEND_API_KEY"), env("RESEND_FROM_EMAIL"));
export const limit = upstash(env("UPSTASH_REDIS_REST_URL"), env("UPSTASH_REDIS_REST_TOKEN"));
export const studioEmail = env("STUDIO_ENQUIRIES_EMAIL");
export const storage = process.env.R2_BUCKET ? r2(env("R2_ACCOUNT_ID"), env("R2_BUCKET"), env("R2_ACCESS_KEY_ID"), env("R2_SECRET_ACCESS_KEY")) : undefined;
if (!storage) console.warn("R2_BUCKET is empty, so files can't be uploaded.");
export const draw = process.env.PREVIEW_URL ? cloudRun(env("PREVIEW_URL"), env("PREVIEW_SECRET")) : undefined;
if (!draw) console.warn("PREVIEW_URL is empty, so proofs have no page pictures.");
if (!process.env.OWNER_EMAILS) console.warn("OWNER_EMAILS is empty, so nobody new can sign in.");
