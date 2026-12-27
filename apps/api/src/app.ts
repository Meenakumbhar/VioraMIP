import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";

export const app = new Hono().basePath("/api/v1");

app.use(secureHeaders());
app.use(async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

// Render polls this. It stays off the database on purpose, so polling doesn't keep Neon awake.
app.get("/health", (c) => c.json({ status: "ok" }));
