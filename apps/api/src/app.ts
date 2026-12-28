import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { secureHeaders } from "hono/secure-headers";
import type { Pool } from "pg";
import type { Auth } from "./auth.ts";
import { enquiries } from "./enquiries.ts";
import type { Limit } from "./limit.ts";
import type { Send } from "./mail.ts";
import type { Draw } from "./previews.ts";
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
  /** Without it, proofs can be downloaded but not seen on screen. */
  draw: Draw | undefined;
}

export function createApp({ auth, pool, send, limit, appURL, studioEmail, storage, draw }: Parts) {
  const app = new Hono();
  app.use(secureHeaders());
  app.use(async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });

  // Render polls this. It stays off the database on purpose, so polling doesn't keep Neon awake.
  app.get("/api/v1/health", (c) => c.json({ status: "ok" }));

  app.route("/api/public/v1", enquiries(send, limit, studioEmail));

  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  app.use("/api/v1/*", csrf({ origin: appURL }));
  app.route("/api/v1", studio({ pool, auth, send, appURL, storage, draw }));
  return app;
}
