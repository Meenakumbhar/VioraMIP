import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const SITE = "http://localhost:4400";
const DASH = "http://localhost:5400";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function scan(page: Page, label: string) {
  await page.waitForLoadState("networkidle");
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const report = violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} — ${n.failureSummary?.split("\n").pop()?.trim()} — ${n.html.slice(0, 120)}`).join("\n    ")}`);
  expect(report, `${label} has axe violations`).toEqual([]);
}

test.describe("public site", () => {
  for (const path of ["/", "/services", "/services/publication-design", "/white-label", "/industries", "/how-we-work", "/about", "/contact", "/contact/thank-you", "/legal/privacy", "/no-such-page"]) {
    test(path, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" }); // reveal animations off, so axe sees final colours
      await page.goto(SITE + path);
      await scan(page, path);
    });
  }
});

const signIn = async (page: Page, name: string) => {
  await page.goto(DASH + "/login");
  await scan(page, "/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL(DASH + "/");
};

test("dashboard as a client", async ({ page }) => {
  await signIn(page, "Priya");
  for (const path of ["/", "/jobs", "/requests/new", "/files", "/notifications", "/account", "/organisation"]) {
    await page.goto(DASH + path);
    await scan(page, path);
  }
  await page.goto(DASH + "/jobs");
  await page.getByRole("link", { name: /JOB-0142|Weekly community paper/ }).first().click();
  await scan(page, "job detail");
  for (const tab of ["Proofs", "Files", "Messages", "Activity"]) {
    await page.getByRole("main").getByRole("link", { name: new RegExp(`^${tab}`, "i") }).click();
    await scan(page, `job detail · ${tab}`);
  }
  await page.getByRole("link", { name: /review/i }).first().click();
  await page.waitForURL(/\/proofs\//);
  await scan(page, "proof review");
});

test("dashboard as staff and admin", async ({ page }) => {
  await signIn(page, "Neha");
  for (const path of ["/", "/queue", "/board", "/jobs", "/clients", "/team"]) {
    await page.goto(DASH + path);
    await scan(page, path);
  }
  await page.goto(DASH + "/clients");
  await page.getByRole("link", { name: /Northshire/ }).first().click();
  await scan(page, "client detail");
  await page.goto(DASH + "/jobs");
  await page.getByRole("link", { name: /Annual report/ }).first().click();
  await scan(page, "job detail (staff)");
});
