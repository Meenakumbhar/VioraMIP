/** Shared by every route: refusing a request, and reading a checked body. */
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { z } from "zod";

/**
 * The visitor's address. Vercel puts it first; the hosts after it add their own. Someone calling the API directly can fake it,
 * so never use it to decide who may do something, only to slow down repeats.
 */
export const visitor = (c: Context) => c.req.header("x-forwarded-for")?.split(",")[0]!.trim() || "unknown";

export class Refused extends HTTPException {
  constructor(status: ContentfulStatusCode, code: string, message: string, fields?: Record<string, string>) {
    super(status, { res: Response.json({ error: { code, message, ...(fields ? { fields } : {}) } }, { status }) });
  }
}

export async function body<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  const r = schema.safeParse(await c.req.json().catch(() => null));
  if (r.success) return r.data;
  const fields = Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
  throw new Refused(422, "validation_failed", [...new Set(Object.values(fields))].join(". ") + ".", fields);
}
