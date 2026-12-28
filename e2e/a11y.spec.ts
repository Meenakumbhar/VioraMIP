import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { handle, signIn as startAs, viewer } from "../apps/dashboard/test/handle.ts";
import { resetDb } from "../apps/dashboard/test/world.ts";
import { EnquiryRequest } from "../packages/contracts/src/enquiry.ts";
import { HttpError } from "../packages/studio/src/rules.ts";

const SITE = "http://localhost:4400";
const DASH = "http://localhost:5400";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function scan(page: Page, label: string) {
  await page.waitForLoadState("networkidle");
  // Off-screen sections skip rendering (content-visibility), and axe sometimes read them before they were styled.
  await page.addStyleTag({ content: "main > section { content-visibility: visible !important; }" });
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const report = violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} — ${n.failureSummary?.split("\n").pop()?.trim()} — ${n.html.slice(0, 120)}`).join("\n    ")}`);
  expect(report, `${label} has axe violations`).toEqual([]);
}

test.describe("public site", () => {
  for (const path of ["/", "/services", "/services/publication-design", "/white-label", "/industries", "/how-we-work", "/about", "/contact", "/contact/thank-you", "/legal/privacy", "/legal/terms", "/legal/cookies", "/no-such-page"]) {
    test(path, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" }); // reveal animations off, so axe sees final colours
      await page.goto(SITE + path);
      await scan(page, path);
    });
  }
});

test("home: the newspaper pages fan out as you scroll, and are all there without motion", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto(SITE);
  const last = page.locator(".page-2");
  const opacity = () => last.evaluate((e) => Number(getComputedStyle(e).opacity));
  await page.locator("#np-title").evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - innerHeight * 0.8, behavior: "instant" }));
  await expect.poll(opacity).toBe(0);
  await page.locator("#np-title").evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 140, behavior: "instant" }));
  await expect.poll(opacity).toBe(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(opacity).toBe(1);
});

test("pictures: scroll inside their box to show the cropped part, and stay still without motion", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const path of ["/", "/services", "/white-label"]) {
    await page.goto(SITE + path);
    const pictures = page.locator("img.pan");
    for (let i = 0; i < (await pictures.count()); i++) {
      const picture = pictures.nth(i);
      const at = async (edge: "enter" | "leave") => {
        // Twice: sections above get their real height only once they have been near the screen.
        for (let n = 0; n < 2; n++) {
          await picture.evaluate((e, edge) => { const r = e.getBoundingClientRect(); scrollBy({ top: edge === "enter" ? r.bottom - innerHeight : r.top - 88, behavior: "instant" }); }, edge);
          await page.waitForTimeout(80);
        }
      };
      const y = () => picture.evaluate((e) => parseFloat(getComputedStyle(e).objectPosition.split(" ")[1]!));
      await expect.poll(async () => (await at("enter"), y()), `${path} picture ${i} starts near the top`).toBeLessThan(25);
      await expect.poll(async () => (await at("leave"), y()), `${path} picture ${i} ends lower down`).toBeGreaterThan(48);
    }
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await page.locator("img.pan").first().evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
});

test("quote form: sends the answers, and offers email when sending fails", async ({ page }) => {
  let status = 500;
  let got: Record<string, unknown> = {};
  await page.route("**/api/public/v1/enquiries", (r) => {
    got = r.request().postDataJSON();
    return r.fulfill({ status, json: { id: "1", receivedAt: new Date().toISOString() } });
  });
  await page.goto(SITE + "/contact");
  await page.getByLabel(/^Full name/).fill("Ada Reed");
  await page.getByLabel(/^Work email/).fill("ada@example.test");
  await page.getByRole("textbox", { name: /^Company/ }).fill("Reed Press");
  await page.getByLabel(/^Country/).selectOption("US");
  await page.locator("input[name=organisationType][value=commercial_printer]").check({ force: true });
  await page.locator("input[name=services][value=print_marketing]").check({ force: true });
  await page.getByLabel(/^Tell us about the work/).fill("Two brochures a month, 16 pages each.");
  await page.locator("input[name=consent]").check();
  const send = page.getByRole("button", { name: "Send inquiry" });
  await send.click();
  await expect(page.getByRole("link", { name: "send it by email" })).toHaveAttribute("href", /^mailto:.*Two%20brochures/);
  await scan(page, "quote form after a failure");
  status = 202;
  await send.click();
  await page.waitForURL("**/contact/thank-you");
  expect(EnquiryRequest.safeParse(got).success).toBe(true);
});

/** Signs in as someone in the made-up studio (apps/dashboard/test). The API's part is played here, on the studio's real rules. */
const signIn = async (page: Page, name: string) => {
  startAs(name);
  const { id } = viewer;
  await page.route("**/pages/*/*.jpg", (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1100"><rect width="100%" height="100%" fill="#fff"/></svg>' }));
  await page.route("**/storage/**", (r) => r.fulfill({ body: "x", headers: { "content-disposition": `attachment; filename="${new URL(r.request().url()).pathname.split("/").pop()}"` } }));
  await page.route("**/api/v1/**", (r) => {
    const { pathname, search } = new URL(r.request().url());
    const path = pathname.slice("/api/v1".length);
    if (path.endsWith("/stored")) return r.fulfill({ status: 204 });
    viewer.id = id;
    try {
      const said = handle(r.request().method(), path + search, r.request().postDataJSON() ?? undefined) as Record<string, unknown> | undefined;
      if (path === "/uploads") Object.assign(said!, { multipart: "m1", partSize: 1024 ** 2, urls: ["/storage/part"], pictures: [] });
      if (path.endsWith("/download")) said!.url = `/storage/${said!.name}`;
      return said ? r.fulfill({ json: said }) : r.fulfill({ status: 204 });
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      return r.fulfill({ status: e.status, json: { error: { code: e.code, message: e.message, fields: e.fields } } });
    }
  });
  await page.goto(DASH + "/");
};
test.beforeEach(resetDb);

test("banner videos: play, pause, fit the phone, and wait for people who want less motion", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => r.url().endsWith(".mp4") && asked.push(r.url()));
  const playing = () => page.locator(".hero-video video").evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0);
  for (const path of ["/", "/industries", "/how-we-work"]) {
    await page.goto(SITE + path);
    await page.locator(".hero-video button").scrollIntoViewIfNeeded();
    await expect.poll(playing, path).toBe(true);
    await page.getByRole("button", { name: "Pause video" }).click();
    await expect(page.getByRole("button", { name: "Play video" })).toBeVisible();
    expect(await playing()).toBe(false);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(SITE + "/");
  await page.locator(".hero-video button").scrollIntoViewIfNeeded();
  await expect.poll(playing).toBe(true);
  expect(asked.at(-1)).toContain("home-tall");

  asked.length = 0;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(SITE + "/industries");
  await page.locator(".hero-video button").scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
  await page.getByRole("button", { name: "Play video" }).click();
  await expect.poll(playing).toBe(true);
});

test("dashboard login", async ({ page }) => {
  await page.goto(DASH + "/login");
  await scan(page, "/login");
});

test("sign in with Google: no answer, refused, then let in, then out", async ({ page }) => {
  await page.goto(DASH + "/login");
  const button = page.getByRole("button", { name: "Sign in with Google" });
  await expect(page.locator("input")).toHaveCount(0); // no passwords, no sample accounts
  await page.route("**/api/auth/sign-in/social", (r) => r.abort());
  await button.click();
  await expect(page.getByRole("alert")).toContainText("isn't answering");

  let signedOut = false;
  await page.route("**/api/auth/ok", (r) => r.fulfill({ json: { ok: true } }));
  await page.route("**/api/auth/sign-out", (r) => ((signedOut = true), r.fulfill({ json: { success: true } })));
  // A new studio: one owner, no jobs, and file storage not connected
  const person = (id: string, name: string, role: string, more = {}) => ({ id, name, email: `${id}@owner.test`, role, active: true, load: { overdue: 0, soon: 0, later: 0, held: 0 }, designing: 0, proofreading: 0, ...more });
  const team = [person("real1", "Rowan Test", "owner")];
  let signedIn = false;
  const answers: Record<string, () => object> = {
    "/auth/session": () => ({ user: { ...person("real1", "Rowan Test", "owner"), timeZone: "America/New_York", notificationPrefs: { email: true }, maxUploadMb: 2048, uploads: false } }),
    "/notifications": () => ({ items: [], nextCursor: null, unreadCount: 0 }),
    "/jobs": () => ({ items: [], nextCursor: null }),
    "/organisations": () => ({ items: [{ id: "org1", name: "Reed Press", type: "agency", country: "US", mainService: "publication_design", contacts: [], agreement: { engagementModel: "project" }, openJobs: 0, createdAt: new Date().toISOString(), overdue: 0, fewer: false, delivered: 0, onTime: 0 }], nextCursor: null }),
    "/overview": () => ({ at: new Date().toISOString(), counts: { open: 0, attention: 0, onTrack: 0, onHold: 0 }, attention: [], workload: [], stages: [], schedule: [], clients: [], performance: { current: null, previous: null } }),
    "/team": () => ({ items: team }),
  };
  await page.route("**/api/v1/**", (r) => {
    const answer = answers[new URL(r.request().url()).pathname.slice("/api/v1".length)];
    return signedIn && answer ? r.fulfill({ json: answer() }) : r.fulfill({ status: signedIn ? 404 : 401, json: { error: { code: "refused", message: "Refused." } } });
  });
  await page.route("**/api/v1/team/invites", (r) => {
    const { name, role } = r.request().postDataJSON();
    team.push(person("real2", name, role, { invitedAt: new Date().toISOString() }));
    return r.fulfill({ json: { ...team[1], emailed: false } });
  });
  await page.route("**/api/auth/sign-in/social", (r) => ((signedIn = true), r.fulfill({ json: { url: DASH + "/", redirect: true } })));
  await page.goto(DASH + "/login?error=not_invited");
  await expect(page.getByRole("alert")).toContainText("hasn't been invited");
  await scan(page, "/login with Google");
  await button.click();
  await page.waitForURL(DASH + "/");
  await scan(page, "a new studio with no jobs");
  await page.goto(DASH + "/jobs/new");
  await expect(page.getByText("Files can't be uploaded right now")).toBeVisible();

  // An invite goes to the API, and the person is kept when their email fails
  await page.goto(DASH + "/team");
  await page.getByRole("button", { name: "Invite" }).first().click();
  const box = page.getByRole("dialog");
  await expect(box.getByText("Inviting a client?")).toBeVisible();
  await box.getByLabel(/^Name/).fill("Robin Real");
  await box.getByLabel(/^Email/).fill("real2@owner.test");
  await box.getByLabel(/^Role/).selectOption("designer");
  await scan(page, "invite a person");
  await box.getByRole("button", { name: "Send invite" }).click();
  await expect(box.getByRole("alert")).toContainText("couldn't be sent");
  await box.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Resend the invite to Robin Real" })).toBeVisible();
  await page.getByText("Rowan Test").first().click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/);
  expect(signedOut).toBe(true);
});

test("real files: a proof goes to storage in parts, with pictures of its pages, or without them", async ({ page }) => {
  test.setTimeout(60_000);
  // The live site's security header, because drawing pages needs parts of it
  const csp = (JSON.parse(readFileSync("apps/dashboard/vercel.json", "utf8")).headers[0].headers as { key: string; value: string }[]).find((h) => h.key === "Content-Security-Policy")!.value;
  await page.route(DASH + "/**", async (r) => {
    const res = await r.fetch();
    await r.fulfill({ response: res, headers: { ...res.headers(), "content-security-policy": csp } });
  });
  const blocked: string[] = [];
  page.on("console", (m) => /Content Security Policy/i.test(m.text()) && blocked.push(m.text()));
  const at = new Date().toISOString();
  const des = { id: "d1", name: "Dana Reed", role: "designer" };
  const job = { id: "j1", number: "JOB-0001", title: "Spring catalog", status: "in_design", version: 2, organisation: { id: "o1", name: "Reed Press" }, service: { category: "publication_design", name: "Publication design" }, brief: { description: "A 24 page catalog." }, priority: "standard", dueAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), timeZone: "America/New_York", revisions: { used: 0 }, assignee: des, createdAt: at, updatedAt: at, nextAction: { actor: "staff", label: "Upload the first proof" } };
  const file = { id: "fil_1", name: "catalog.pdf", sizeBytes: 25, mimeType: "application/pdf", kind: "proof", uploadedBy: des, uploadedAt: at };
  const proofs: Record<string, unknown>[] = [];
  const parts: Record<string, Buffer> = {};
  let tries = 0;
  let finished: unknown;
  let opened: { sizeBytes: number; pages?: number } | undefined;
  await page.route("https://bucket.r2.cloudflarestorage.com/**", (r) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "PUT" };
    if (r.request().method() === "PUT" && ++tries === 1) return r.fulfill({ status: 500, headers: cors }); // the line drops once
    if (r.request().method() === "PUT") parts[new URL(r.request().url()).pathname] = r.request().postDataBuffer()!;
    return r.fulfill({ status: 200, headers: cors });
  });
  await page.route("**/api/v1/**", (r) => {
    const path = new URL(r.request().url()).pathname.slice("/api/v1".length);
    const json = (v: unknown) => r.fulfill({ json: v });
    if (path === "/auth/session") return json({ user: { ...des, email: "d1@example.test", timeZone: "America/New_York", notificationPrefs: { email: true }, maxUploadMb: 2048, uploads: true } });
    if (path === "/uploads") {
      const at = (name: string | number) => `https://bucket.r2.cloudflarestorage.com/${name}`;
      opened = r.request().postDataJSON();
      return json({ uploadId: "upl_1", multipart: "m1", partSize: 200, urls: Array.from({ length: Math.ceil(opened!.sizeBytes / 200) }, (_, i) => at(i + 1)), pictures: Array.from({ length: opened!.pages ?? 0 }, (_, i) => ({ full: at(`p${i + 1}`), thumb: at(`p${i + 1}s`) })) });
    }
    if (path === "/uploads/upl_1/stored") return (finished = r.request().postDataJSON()), r.fulfill({ status: 204 });
    if (path === "/jobs/j1/proofs" && r.request().method() === "POST") {
      proofs.push({ id: "p1", jobId: "j1", version: 1, attempt: 1, check: { status: "waiting" }, pageCount: 1, createdAt: at, file, pages: [] });
      Object.assign(job, { status: "internal_check", nextAction: { actor: "staff", label: "Choose a proofreader for proof v1" } });
      return json(proofs[0]);
    }
    if (path === "/jobs/j1") return json(job);
    if (path === "/jobs/j1/proofs") return json({ items: proofs });
    return json({ items: [], nextCursor: null, unreadCount: 0 });
  });
  await page.goto(DASH + "/jobs/j1?tab=brief");
  const send = (name: string, buffer: Buffer) => page.locator("input[type=file]").first().setInputFiles({ name, mimeType: "application/pdf", buffer });
  await send("broken.pdf", Buffer.from("%PDF-1.7 nothing in here"));
  await expect(page.getByRole("alert")).toContainText("This PDF is damaged");
  await expect(page.getByRole("button", { name: "Send it without page pictures" })).toBeVisible();
  await scan(page, "a proof that can't be drawn");
  expect(opened).toBeUndefined(); // nothing was sent

  const box = (w: number, h: number, more = "") => `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]${more}>>`;
  const text = "BT /F 60 Tf 60 600 Td (Proof) Tj ET";
  const pdf = Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>endobj\n3 0 obj${box(600, 800, "/Contents 5 0 R/Resources<</Font<</F<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>")}endobj\n4 0 obj${box(800, 400)}endobj\n5 0 obj<</Length ${text.length}>>stream\n${text}\nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF`);
  await send("catalog.pdf", pdf);
  await expect(page.getByRole("progressbar", { name: /catalog\.pdf/ })).toBeVisible();
  await expect.poll(() => proofs.length, { timeout: 15_000 }).toBe(1);
  expect(opened!.pages).toBe(2);
  expect(Buffer.concat(Array.from({ length: Math.ceil(pdf.length / 200) }, (_, i) => parts[`/${i + 1}`]!)).equals(pdf)).toBe(true);
  expect(finished).toEqual({ multipart: "m1", pictures: [[1800, 2400], [2400, 1200]] });
  for (const p of ["/p1", "/p1s", "/p2", "/p2s"]) expect(parts[p]!.subarray(0, 3).toString("hex"), p).toBe("ffd8ff");
  expect(parts["/p1"]!.length).toBeGreaterThan(parts["/p2"]!.length); // the text is on page 1
  expect(blocked).toEqual([]);
  await expect(page.getByRole("progressbar", { name: /catalog/ })).toHaveCount(0);

  await page.goto(DASH + "/jobs/j1?tab=proof");
  await expect(page.getByRole("button", { name: "Download proof" })).toBeVisible();
  await scan(page, "a proof without page pictures");
});

// Small groups: each test has 30 seconds, and a scan of a busy page takes a few.
const pages = (name: string, paths: string[]) =>
  test(`dashboard as ${name}: ${paths.join(" ")}`, async ({ page }) => {
    await signIn(page, name);
    for (const path of paths) {
      await page.goto(DASH + path);
      await scan(page, path);
    }
  });
pages("Priya", ["/", "/jobs", "/files"]);
pages("Priya", ["/requests/new", "/notifications", "/account", "/organisation"]);
pages("Neha", ["/", "/queue", "/board"]);
pages("Neha", ["/jobs", "/clients", "/team"]);
pages("Neha", ["/log", "/settings"]);
pages("Neha", ["/jobs/new?client=org_meridian", "/clients/org_meridian", "/clients/org_meridian?tab=files", "/clients/org_meridian?tab=history"]);

test("add a client, then archive and restore it", async ({ page }) => {
  await signIn(page, "Neha");
  await page.goto(DASH + "/clients");
  await page.getByRole("button", { name: "Add client" }).click();
  const box = page.getByRole("dialog");
  await box.getByLabel(/^Client name/).fill("Fernhill Books");
  await box.getByLabel(/^Type of business/).selectOption({ label: "Book / specialist publisher" });
  await box.getByLabel(/^Country/).selectOption({ label: "Ireland" });
  await box.getByLabel(/^Main service/).selectOption({ index: 1 });
  await box.getByLabel(/^Main contact/).fill("Orla Byrne");
  await box.getByLabel(/^Contact's email/).fill("grace@example.test");
  await box.getByRole("button", { name: "Add client" }).click();
  await expect(box.getByRole("alert")).toContainText("Someone already uses this email");
  await scan(page, "add client");
  await box.getByLabel(/^Contact's email/).fill("orla@example.test");
  await box.getByRole("button", { name: "Add client" }).click();
  await expect(page.getByRole("heading", { name: "Fernhill Books" })).toBeVisible();
  await expect(page.getByText(/^Invited /).first()).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Client sections" });
  await tabs.getByRole("link", { name: /^history/i }).click();
  await expect(page.getByText("added the client")).toBeVisible();
  await expect(tabs.locator("[aria-current=page]")).toHaveCount(1);
  await tabs.getByRole("link", { name: /^overview/i }).click();
  await page.getByRole("button", { name: "Archive client" }).click();
  await scan(page, "archive client");
  await box.getByRole("button", { name: "Archive client" }).click();
  await page.getByRole("button", { name: "Restore client" }).click();
  await expect(page.getByRole("button", { name: "Edit client" })).toBeVisible();
});

test("a job for a client starts at once", async ({ page }) => {
  await signIn(page, "Vikram");
  await page.goto(DASH + "/clients/org_meridian");
  await page.getByRole("link", { name: "New job" }).click();
  const main = page.getByRole("main");
  await expect(main.getByText(/^Suggested: /)).toBeVisible();
  await main.getByLabel(/^Title/).fill("Acknowledgment cards");
  await main.getByLabel(/^Brief/).fill("Same design as the spring range, with new wording.");
  await main.getByLabel(/^Designer/).selectOption({ index: 1 });
  await main.getByLabel(/^Proofreader/).selectOption({ label: "Kavya Menon" });
  await main.getByLabel(/^Due date/).fill("2030-01-15T10:00");
  await main.locator("input[type=file]").setInputFiles(["wording.pdf", "setup.exe"].map((name) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("x") })));
  await expect(main.getByRole("alert")).toContainText("“setup.exe” can't be uploaded");
  await expect(main.getByRole("button", { name: /^Remove / })).toHaveCount(1); // the other file is kept
  await main.getByRole("button", { name: "Create job & start design" }).click();
  await expect(page.getByRole("heading", { name: "Acknowledgment cards" })).toBeVisible();
  await expect(main.getByText("In design").first()).toBeVisible();
  await main.getByRole("link", { name: /^activity/i }).click();
  await expect(main.getByText(/created the job.*asked for by Grace Okafor/)).toBeVisible();
});

test("deactivating someone hands over their jobs and signs them out", async ({ page, context }) => {
  await signIn(page, "Neha");
  const theirs = await context.newPage(); // a second tab, with its own sign-in
  await signIn(theirs, "Arjun");
  await page.goto(DASH + "/team");
  await page.getByRole("button", { name: "Manage Neha Patel" }).click();
  await expect(page.getByRole("button", { name: /^Deactivate( |$)/ })).toHaveCount(0); // the only owner
  await page.getByRole("button", { name: "Manage Arjun Mehta" }).click();
  await scan(page, "manage a person");
  await page.getByLabel(/^New designer for/).selectOption({ index: 1 });
  await page.getByRole("button", { name: "Deactivate and hand over jobs" }).click();
  await expect(page.getByRole("button", { name: "Deactivated 1" })).toBeVisible();
  await theirs.getByRole("link", { name: /^My jobs/ }).click();
  await expect(theirs).toHaveURL(DASH + "/login");
});

test("clients and team on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "Neha");
  for (const path of ["/clients", "/clients/org_meridian", "/team", "/jobs/new"]) {
    await page.goto(DASH + path);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await scan(page, `${path}, phone`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390);
  }
});

const openJob = async (page: Page) => {
  await signIn(page, "Priya");
  await page.goto(DASH + "/jobs");
  await page.getByRole("link", { name: /JOB-0142|Weekly community paper, issue 2/ }).first().click();
};

test("job page as a client", async ({ page }) => {
  await openJob(page);
  await scan(page, "job detail");
  for (const tab of ["Brief", "Files", "Messages", "Activity", "Proof"]) {
    await page.getByRole("main").getByRole("link", { name: new RegExp(`^${tab}`, "i") }).click();
    await scan(page, `job detail · ${tab}`);
  }
});

test("proof review as a client", async ({ page }) => {
  await openJob(page);
  await page.getByRole("main").getByRole("link", { name: /^Proof/i }).first().click();
  await page.getByRole("button", { name: "Compare" }).click();
  await scan(page, "proof · compare");
  await page.getByRole("button", { name: "Compare" }).click();
  await page.getByRole("img", { name: /Proof v2, page 1/ }).click({ position: { x: 60, y: 60 } });
  await page.getByLabel(/New comment, pinned on page 1/).fill("Move this up a little.");
  await scan(page, "proof · new comment");
  await page.locator("form").getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText("3 open, 2 fixed")).toBeVisible();
  await page.getByRole("button", { name: "Request changes" }).click();
  await scan(page, "proof · request changes");
  await page.getByRole("dialog").getByRole("button", { name: "Request changes" }).click();
  await expect(page.getByText(/Changes requested by Priya Shah/)).toBeVisible();
});

for (const [name, hidden] of [["Arjun", "/queue"], ["Kavya", "/board"], ["Vikram", null]] as const) {
  test(`dashboard as ${name}`, async ({ page }) => {
    await signIn(page, name);
    await scan(page, `${name} overview`);
    await page.goto(DASH + "/jobs");
    await scan(page, `${name} jobs`);
    await page.getByRole("link", { name: /JOB-0142|Weekly community paper, issue 2/ }).first().click();
    await scan(page, `${name} job`);
    if (!hidden) {
      await page.getByRole("link", { name: /^Proof/i }).first().click();
      await page.getByRole("button", { name: "Record approval" }).click();
      await scan(page, "record approval on behalf");
      await expect(page.getByRole("dialog").getByRole("button", { name: "Record approval" })).toBeDisabled();
      return;
    }
    await page.goto(DASH + hidden);
    await expect(page).toHaveURL(DASH + "/"); // typing the address doesn't get you in
  });
}

test("client and job details as the owner", async ({ page }) => {
  await signIn(page, "Neha");
  await page.goto(DASH + "/clients");
  await page.getByRole("link", { name: /Northshire/ }).first().click();
  await scan(page, "client detail");
  await page.goto(DASH + "/jobs");
  await page.getByRole("link", { name: /Annual report/ }).first().click();
  await scan(page, "job detail (staff)");
});

test("internal check: return, then the designer sees why", async ({ page }) => {
  await signIn(page, "Kavya");
  await page.getByRole("main").getByRole("link", { name: "Spring catalog refresh" }).first().click();
  await page.getByRole("button", { name: "Return" }).waitFor();
  await scan(page, "check screen");
  await page.getByRole("img", { name: /Proof v1, page 1/ }).click({ position: { x: 60, y: 60 } });
  await page.getByLabel(/New comment, pinned on page 1/).fill("Price is missing here.");
  await page.locator("form").getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText("1 open, 0 fixed")).toBeVisible();
  await page.getByRole("button", { name: "Return" }).click();
  await scan(page, "return dialog");
  await page.getByRole("dialog").getByRole("button", { name: "Return to designer" }).click();
  await expect(page.getByText(/Returned to the designer by Kavya Menon/)).toBeVisible();
  await scan(page, "returned proof");
});

test("internal check: the client sees only design work", async ({ page }) => {
  await signIn(page, "Priya");
  await page.goto(DASH + "/jobs");
  await page.getByRole("link", { name: "Spring catalog refresh" }).first().click();
  await expect(page.getByText("In design").first()).toBeVisible();
  await expect(page.getByText(/internal check/i)).toHaveCount(0);
  await page.getByRole("main").getByRole("link", { name: /^Proof/i }).first().click();
  await expect(page.getByText("No proofs yet")).toBeVisible();
});

test("owner overview: numbers open the jobs behind them", async ({ page }) => {
  await signIn(page, "Neha");
  await page.getByRole("button", { name: /^Show \d+ more/ }).click();
  await scan(page, "owner overview, all shown");
  const link = page.getByRole("link", { name: /jobs need a decision/ });
  const n = Number((await link.textContent())!.match(/\d+/)![0]);
  await link.click();
  await expect(page.getByText("Showing: needs a decision")).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(n);
  await scan(page, "filtered jobs");
  await page.goto(DASH + "/");
  await page.getByRole("link", { name: /^Change due date/ }).click();
  await expect(page.getByLabel("New due date")).toBeVisible();
});

test("owner overview on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "Vikram");
  await scan(page, "owner overview, phone");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("reports: filters, numbers and the CSV", async ({ page }) => {
  await signIn(page, "Neha");
  await page.goto(DASH + "/reports");
  await page.getByRole("heading", { name: "By client" }).waitFor();
  await scan(page, "reports");
  await page.getByLabel("Client", { exact: true }).selectOption({ label: "Northshire Press" });
  await expect(page).toHaveURL(/org=org_northshire/);
  const cell = page.getByRole("row", { name: /^Northshire Press/ }).getByRole("link").first();
  await expect(page.getByRole("region", { name: "Figures by client" }).locator("tbody tr")).toHaveCount(1);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV" }).click()]);
  expect(file.suggestedFilename()).toMatch(/^viora-report-.*\.csv$/);
  const n = Number(await cell.textContent());
  await cell.click();
  await expect(page.getByText(/Showing: Northshire Press, delivered in the last 12 weeks/)).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(n);
});

test("reports on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "Vikram");
  await page.goto(DASH + "/reports?weeks=26");
  await page.getByRole("heading", { name: "By client" }).waitFor();
  await scan(page, "reports, phone");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("a new request: assign it and design starts", async ({ page }) => {
  await signIn(page, "Vikram");
  await page.goto(DASH + "/queue");
  await page.getByRole("link", { name: "Order of Service template set" }).first().click();
  await page.getByRole("link", { name: /^brief$/i }).click();
  await expect(page.getByText(/^Suggested: /)).toBeVisible();
  const start = page.getByRole("button", { name: "Assign & start design" });
  await start.click();
  await expect(start).toBeVisible(); // the browser asks for the people first
  const main = page.getByRole("main");
  await main.getByLabel(/^Designer/).selectOption({ index: 1 });
  await main.getByLabel(/^Proofreader/).selectOption({ label: "Kavya Menon" });
  await main.getByLabel(/^Due date/).fill("2030-01-15T10:00");
  await main.getByLabel(/^Reason for the new date/).fill("Agreed by phone");
  await scan(page, "start design form");
  await start.click();
  await expect(start).toHaveCount(0);
  await expect(main.getByText("In design").first()).toBeVisible();
});

test("closing a job deletes its proof versions and keeps the final file", async ({ page }) => {
  await signIn(page, "Vikram");
  await page.goto(DASH + "/jobs");
  await page.getByRole("link", { name: "Annual report 2026" }).first().click();
  await page.getByRole("link", { name: /^brief$/i }).click();
  await page.locator('input[type="file"][multiple]').setInputFiles({ name: "annual-report-final.pdf", mimeType: "application/pdf", buffer: Buffer.from("x") });
  await expect(page.getByRole("link", { name: /^files 4$/i })).toBeVisible();
  await page.getByRole("button", { name: "Mark delivered & notify client" }).click();
  await page.getByRole("button", { name: "Close job" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("all 3 proof files");
  await expect(dialog).toContainText("annual-report-final.pdf");
  await scan(page, "close job dialog");
  await dialog.getByRole("button", { name: "Close and delete versions" }).click();
  await page.getByRole("link", { name: /^proof$/i }).click();
  await expect(page.getByText("its proof versions have been deleted")).toBeVisible();
  await expect(page.getByText(/^v\d · /)).toHaveCount(3);
  await scan(page, "closed job, past versions");
  await page.getByRole("link", { name: "final files" }).click();
  await expect(page.getByText("annual-report-final.pdf")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download" })).toHaveCount(1);
});

test("settings: a change is saved, used and logged", async ({ page }) => {
  await signIn(page, "Neha");
  await page.goto(DASH + "/settings");
  await page.getByLabel("Standard turnaround").fill("4 business days");
  await page.getByRole("button", { name: "Save new clients start with" }).click();
  await expect(page.getByText("Saved")).toBeVisible();
  await page.getByLabel(/^Largest file/).selectOption("500 MB");
  await page.getByRole("button", { name: "Save files" }).click();
  await expect(page.getByText("changed the largest upload from 2 GB to 500 MB")).toBeVisible();

  await page.getByRole("main").getByRole("link", { name: "Activity log" }).click();
  await expect(page.getByLabel("Kind of change")).toHaveValue("settings");
  await expect(page.getByText("Changed the default turnaround from 3 business days to 4 business days")).toBeVisible();

  await page.getByRole("link", { name: "Clients", exact: true }).click();
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page.getByLabel("Standard turnaround")).toHaveValue("4 business days");
  await page.goto(DASH + "/jobs/new?client=org_meridian");
  await expect(page.getByText("up to 500 MB per file")).toBeVisible();
});

test("activity log: search, filters, more and the CSV", async ({ page }) => {
  await signIn(page, "Vikram"); // an admin sees the log but not the settings
  await page.goto(DASH + "/settings");
  await expect(page).toHaveURL(DASH + "/");
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Activity log" }).click();
  const rows = page.locator("tbody tr:has(td)");
  await expect(rows).toHaveCount(50);
  await page.getByRole("button", { name: "Show 50 more" }).click();
  await expect(rows).toHaveCount(100);
  await page.getByLabel("Client", { exact: true }).selectOption({ label: "Meridian Funeral Care" });
  await page.getByLabel("Search the log").fill("thank-you");
  await expect(page).toHaveURL(/org=org_meridian.*q=thank-you|q=thank-you.*org=org_meridian/);
  await expect(rows).toHaveCount(2);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV" }).click()]);
  expect(file.suggestedFilename()).toMatch(/^viora-activity-\d{4}-\d\d-\d\d\.csv$/);
  await rows.first().getByRole("link", { name: "JOB-0138" }).locator("visible=true").click();
  await expect(page.getByRole("heading", { name: "Thank-you cards, spring range" })).toBeVisible();
});

test("activity log and settings on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "Neha");
  for (const path of ["/log", "/settings"]) {
    await page.goto(DASH + path);
    await expect(page.getByText("changed the default turnaround").or(page.getByText("Changed the default turnaround")).first()).toBeVisible();
    await scan(page, `${path}, phone`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
});

test("client overview: finished files, not the studio's figures", async ({ page }) => {
  await signIn(page, "Priya");
  const ready = page.locator("section", { has: page.getByRole("heading", { name: "Ready to download" }) });
  await expect(ready.getByRole("listitem")).toHaveCount(5);
  await expect(page.getByText(/Delivery performance|Turnaround/)).toHaveCount(0);
  const [file] = await Promise.all([page.waitForEvent("download"), ready.getByRole("button", { name: /^Download/ }).first().click()]);
  expect(file.suggestedFilename()).toBe("social-pack-jan.zip");
  await ready.getByRole("link", { name: /^All \d+ files$/ }).click();
  await expect(page).toHaveURL(DASH + "/files");
});
