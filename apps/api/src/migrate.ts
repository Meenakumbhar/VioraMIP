/** `pnpm --filter @viora/api migrate`. Only adds, never deletes. */
import { auth, pool } from "./env.ts";
import { migrate } from "./schema.ts";

console.log("Sign-in tables created or changed:", (await migrate(pool, auth)).join(", ") || "none");
const { rows } = await pool.query("select table_name from information_schema.tables where table_schema = 'public' order by 1");
console.log("Tables now:", rows.map((r) => r.table_name).join(", "));
await pool.end();
