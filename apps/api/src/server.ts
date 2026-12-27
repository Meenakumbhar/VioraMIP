import { serve } from "@hono/node-server";
import { app } from "./app.ts";

const server = serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 8787) }, ({ port }) => console.log(`API listening on ${port}`));

// Render sends SIGTERM on each deploy: finish open requests, then stop.
process.on("SIGTERM", () => server.close());
