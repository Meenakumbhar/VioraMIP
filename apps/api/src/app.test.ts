import { expect, test } from "vitest";
import { app } from "./app.ts";

test("health answers, uncached", async () => {
  const res = await app.request("/api/v1/health");
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(await res.json()).toEqual({ status: "ok" });
});

test("nothing else is exposed", async () => {
  expect((await app.request("/")).status).toBe(404);
  expect((await app.request("/api/v1/jobs")).status).toBe(404);
});
