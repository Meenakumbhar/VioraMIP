import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { csrf } from "hono/csrf";
import { secureHeaders } from "hono/secure-headers";
import type { Pool } from "pg";
import type { Auth } from "./auth.ts";
import { enquiries } from "./enquiries.ts";
import { visitor } from "./http.ts";
import type { Limit } from "./limit.ts";
import type { Send } from "./mail.ts";
import type { Storage } from "./storage.ts";
import { studio } from "./studio.ts";

interface Parts {
  auth: Auth;
  pool: Pool;
  send: Send;
  limit: Limit;
  appURL: string;
  /** Where the public site's inquiries go. */
  studioEmail: string;
  /** Without it, everything works except files. */
  storage: Storage | undefined;
}

/** All we use of the sign-in library. Its other routes stay closed: changing a name there, for one, would skip the activity log. */
const SIGN_IN = ["sign-in/social", "callback/google", "sign-out", "ok", "error"].map((p) => `/api/auth/${p}`);

export function createApp({ auth, pool, send, limit, appURL, studioEmail, storage }: Parts) {
  const app = new Hono();
  app.use(secureHeaders());
  app.use(bodyLimit({ maxSize: 256 * 1024 }));
  app.use(async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });

  // Render polls this. It stays off the database on purpose, so polling doesn't keep Neon awake.
  app.get("/api/v1/health", (c) => c.json({ status: "ok" }));

  app.route("/api/public/v1", enquiries(send, limit, studioEmail));

  app.on(["GET", "POST"], SIGN_IN, (c) => {
    // The library counts attempts by address, but only when it gets a single one. Otherwise everybody shares one count, and one person could block all sign-ins.
    const headers = new Headers(c.req.raw.headers);
    headers.set("x-forwarded-for", visitor(c));
    return auth.handler(new Request(c.req.raw, { headers }));
  });

  app.use("/api/v1/*", csrf({ origin: appURL }));
  app.route("/api/v1", studio({ pool, auth, send, appURL, storage }));
  return app;
}
