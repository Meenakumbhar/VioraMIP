/** Checks that the keys in .env work: `pnpm --filter @viora/api check:services`. Reads only, apart from one Redis entry that expires in 10 seconds. Never prints a key or address. */
import { AwsClient } from "aws4fetch";
import pg from "pg";

function env(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is empty`);
  return v;
}
const get = (url: string, token: string) => fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });

const DASHBOARD = "https://dashboard.vioramemoriesinprints.com";

const checks: Record<string, () => Promise<string>> = {
  async Database() {
    const url = env("DATABASE_URL");
    const host = new URL(url).hostname;
    const db = new pg.Client({ connectionString: url, connectionTimeoutMillis: 15_000 });
    await db.connect();
    try {
      const { rows } = await db.query("select current_setting('server_version') v, (select count(*)::int from information_schema.tables where table_schema not in ('pg_catalog','information_schema')) n");
      const region = host.match(/[a-z]{2}-[a-z]+-\d/)?.[0] ?? "unknown";
      return `Postgres ${rows[0].v}, ${host.endsWith(".neon.tech") ? "Neon" : "not Neon"}, region ${region}${region === "us-east-2" ? " (Ohio)" : " (NOT Ohio, where the API runs)"}, ${rows[0].n} tables`;
    } finally {
      await db.end();
    }
  },
  async Redis() {
    const res = await get(`${env("UPSTASH_REDIS_REST_URL")}/set/check/1/ex/10`, env("UPSTASH_REDIS_REST_TOKEN"));
    if (res.status === 403) throw Object.assign(new Error(), { code: "this is the read-only token, use the standard one" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return "answers and saves";
  },
  async Resend() {
    const res = await get("https://api.resend.com/domains", env("RESEND_API_KEY"));
    const body = (await res.json()) as { name?: string; data?: { name: string; status: string }[] };
    if (body.name === "restricted_api_key") return "key works (sending only), so the domain status can't be read";
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ours = body.data?.find((d) => d.name.endsWith("vioramemoriesinprints.com"));
    return `key works, Viora domain: ${ours?.status ?? "not added"}`;
  },
  async R2() {
    const r2 = new AwsClient({ accessKeyId: env("R2_ACCESS_KEY_ID"), secretAccessKey: env("R2_SECRET_ACCESS_KEY"), service: "s3", region: "auto" });
    const res = await r2.fetch(`https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com/${env("R2_BUCKET")}?list-type=2&max-keys=1`, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const empty = !(await res.text()).includes("<Contents>");
    const asked = await fetch(`https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com/${env("R2_BUCKET")}/check`, { method: "OPTIONS", headers: { Origin: DASHBOARD, "Access-Control-Request-Method": "PUT" } });
    if (!asked.ok) throw Object.assign(new Error(), { code: `the bucket's CORS policy doesn't let ${DASHBOARD} upload (PUT)` });
    return `bucket opens and takes uploads from the dashboard, ${empty ? "empty" : "already holds files"}${process.env.R2_PUBLIC_URL ? ", R2_PUBLIC_URL is set (the bucket must stay private)" : ""}`;
  },
};

await Promise.all(
  Object.entries(checks).map(async ([name, check]) => {
    try {
      console.log(`✓ ${name}: ${await check()}`);
    } catch (e) {
      // Only the code or our own message: driver errors can include the address.
      const err = e as Error & { code?: string };
      console.log(`✗ ${name}: ${err.code ?? (/^(HTTP \d+|\w+ is empty)$/.test(err.message) ? err.message : err.name)}`);
      process.exitCode = 1;
    }
  }),
);
