import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { appURL, auth, draw, limit, pool, send, storage, studioEmail } from "./env.ts";

const server = serve({ fetch: createApp({ auth, pool, send, limit, appURL, studioEmail, storage, draw }).fetch, port: Number(process.env.PORT ?? 8787) }, ({ port }) => console.log(`API listening on ${port}`));

// Render sends SIGTERM on each deploy: finish open requests, then stop.
process.on("SIGTERM", () => server.close(() => void pool.end()));
