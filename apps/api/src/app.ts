import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { secureHeaders } from "hono/secure-headers";
import type { Pool } from "pg";
import type { Auth } from "./auth.ts";
import type { Send } from "./mail.ts";
import { people } from "./people.ts";

export function createApp({ auth, pool, send, appURL }: { auth: Auth; pool: Pool; send: Send; appURL: string }) {
  const app = new Hono();
  app.use(secureHeaders());
  app.use(async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });

  // Render polls this. It stays off the database on purpose, so polling doesn't keep Neon awake.
  app.get("/api/v1/health", (c) => c.json({ status: "ok" }));

  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  app.use("/api/v1/*", csrf({ origin: appURL }));
  app.route("/api/v1", people(pool, auth, send, appURL));
  return app;
}
