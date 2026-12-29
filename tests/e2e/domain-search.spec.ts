import { expect, test } from "@playwright/test";

const checkedAt = "2026-12-29T12:00:00.000Z";
const found = {
  status: "found", domain: "example.org", checkedAt,
  sourcesChecked: [{ url: "https://example.org/team", observedAt: checkedAt }],
  coverage: { pagesChecked: 1, pagesAttempted: 4, pageLimit: 8, resultLimit: 25, resultLimitReached: false, incomplete: true },
  limitations: ["This is a bounded search, not a complete company directory.", "No mailbox was probed."],
  results: Array.from({ length: 12 }, (_, i) => ({
    email: (i === 0 ? "support" : i === 1 ? "sales" : `person${String(i).padStart(2, "0")}`) + "@example.org",
    domain: "example.org", kind: i < 2 ? "role" : "unclassified", discoveryMethod: "publicly_found", verificationStatus: "not_checked",
    checks: { syntax: "valid", mailbox: "not_checked" }, checkedAt,
    evidence: [{ url: "https://example.org/team", observedAt: checkedAt, excerpt: "A synthetic published address for the example company." }],
    limitations: ["No person's identity or ownership has been inferred.", "Mail routing and this mailbox have not been checked."],
  })),
};
test.beforeEach(async ({ page }) => {
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: "http://localhost:3108" },
    data: { email: `domain-${crypto.randomUUID()}@example.org`, password: "Domain-search-test-42!", name: "Domain Search Test" },
  });
  expect(response.ok()).toBe(true);
});

test("requires a real session and validates domains through the real API", async ({ page, request, context }) => {
  expect((await request.post("/api/domain-search", { headers: { origin: "http://localhost:3108" }, data: { domain: "example.org" } })).status()).toBe(401);
  expect((await page.request.post("/api/domain-search", { headers: { origin: "https://other.example" }, data: { domain: "example.org" } })).status()).toBe(403);
  await page.goto("/domain-search");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Find the addresses a company publishes.");
  await expect(page.getByRole("navigation", { name: "Email tools" }).getByRole("link", { name: "Domain search" })).toHaveAttribute("aria-current", "page");
  const domain = page.getByLabel("Company domain", { exact: true });
  await domain.fill("127.0.0.1");
  await page.getByRole("button", { name: "Search domain", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Enter a domain");
  await expect(domain).toBeFocused();
  await expect(domain).toHaveValue("127.0.0.1");
  await context.clearCookies();
  await page.goto("/domain-search");
  await expect(page).toHaveURL(/\/login\?next=%2Fdomain-search$/);
  await expect(page.getByRole("link", { name: "Create an account", exact: true })).toHaveAttribute("href", "/signup?next=%2Fdomain-search");
});

test("shows evidence, real returned counts, type filters, pagination and copying", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  let requests = 0;
  await page.route("**/api/domain-search", route => { requests++; return route.fulfill({ json: found }); });
  await page.goto("/domain-search");
  await page.getByLabel("Company domain", { exact: true }).fill("example.org");
  await page.getByRole("button", { name: "Search domain", exact: true }).press("Enter");
  await expect(page.getByText("12 returned addresses", { exact: true })).toBeVisible();
  await expect(page.getByText("1 page checked", { exact: true })).toBeVisible();
  await expect(page.getByText("This search has limited coverage.", { exact: false })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(10);
  await page.getByRole("navigation", { name: "Domain result pages" }).getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(page.getByText("Page 2 of 2", { exact: true })).toBeVisible();
  await page.getByLabel("Address type").selectOption("role");
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "support@example.org", exact: true })).toBeVisible();
  await expect(page.getByText("Mailbox not checked", { exact: true })).toHaveCount(2);
  await page.getByRole("button", { name: "Copy support@example.org", exact: true }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("support@example.org");
  await expect(page.getByRole("link", { name: /example.org\/team/ }).first()).toHaveAttribute("href", "https://example.org/team");
  expect(requests).toBe(1);
  for (const theme of ["light", "dark"]) {
    await page.evaluate(value => { document.documentElement.classList.remove("light", "dark"); document.documentElement.classList.add(value); }, theme);
    for (const width of [1366, 768, 320]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: test.info().outputPath(`domain-search-${theme}-${width}.png`), fullPage: true });
    }
  }
});

test("handles empty searches and filters without confusing them with failures", async ({ page }) => {
  await page.route("**/api/domain-search", route => route.fulfill({ json: { ...found, status: "not_found", results: [] } }));
  await page.goto("/domain-search");
  await page.getByLabel("Company domain", { exact: true }).fill("example.org");
  await page.getByRole("button", { name: "Search domain", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No public email address found.", exact: true })).toBeVisible();
  await page.route("**/api/domain-search", route => route.fulfill({ json: { ...found, results: found.results.slice(0, 1) } }));
  await page.getByRole("button", { name: "Search domain", exact: true }).click();
  await page.getByLabel("Address type").selectOption("unclassified");
  await expect(page.getByRole("heading", { name: "No addresses match this filter.", exact: true })).toBeVisible();
});

test("preserves input on rejection and cancels duplicate submissions with focus recovery", async ({ page }) => {
  await page.route("**/api/domain-search", route => route.fulfill({ status: 429, json: { message: "Domain search limit reached. Try again later." } }));
  await page.goto("/domain-search");
  const domain = page.getByLabel("Company domain", { exact: true });
  await domain.fill("example.org");
  await page.getByRole("button", { name: "Search domain", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("limit reached");
  await expect(domain).toHaveValue("example.org");
  let submitted = 0;
  await page.route("**/api/domain-search", async route => {
    submitted++;
    await new Promise(resolve => setTimeout(resolve, 1000));
    await route.fulfill({ json: found }).catch(() => {});
  });
  await page.getByRole("button", { name: "Search domain", exact: true }).click();
  await expect(page.getByRole("button", { name: "Searching domain…" })).toBeDisabled();
  await page.getByRole("button", { name: "Cancel domain search" }).click();
  await expect(page.getByRole("button", { name: "Search domain", exact: true })).toBeEnabled();
  await expect(domain).toBeFocused();
  expect(submitted).toBe(1);
});

test("verifies a selected address without changing published evidence or putting it in the URL", async ({ page }) => {
  await page.route("**/api/domain-search", route => route.fulfill({ json: { ...found, results: found.results.slice(0, 1) } }));
  await page.route("**/api/email-verifier", route => route.fulfill({ json: {
    email: "support@example.org", domain: "example.org", checkedAt, verificationStatus: "not_checked",
    checks: {
      syntax: { status: "valid", detail: "Valid syntax." }, dns: { status: "mx", detail: "MX found.", records: [] },
      disposable: { status: "not_listed", detail: "Not listed.", sourceUrl: "https://github.com/disposable-email-domains/disposable-email-domains", revision: "fixture", retrievedAt: checkedAt },
      role: { status: "detected", detail: "Shared role name." }, mailbox: { status: "not_checked", detail: "Mailbox not checked." },
    }, limitations: ["Ownership and delivery have not been established."],
  } }));
  await page.goto("/domain-search");
  await page.getByLabel("Company domain", { exact: true }).fill("example.org");
  await page.getByRole("button", { name: "Search domain", exact: true }).click();
  await page.getByRole("button", { name: "Verify support@example.org", exact: true }).click();
  const inline = page.getByRole("region", { name: "Check support@example.org", exact: true });
  await expect(inline.getByLabel("Email address to verify", { exact: true })).toHaveValue("support@example.org");
  await inline.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(inline.getByRole("heading", { name: "Mailbox not checked", exact: true })).toBeVisible();
  await expect(page.getByText("Publicly found", { exact: true })).toBeVisible();
  expect(page.url()).not.toContain("support");
});

test("envelope navigation supports pointer and reduced-motion keyboard activation", async ({ page }) => {
  await page.goto("/domain-search");
  const nav = page.getByRole("navigation", { name: "Email tools" });
  const finder = nav.getByRole("link", { name: "Email finder" });
  await expect(finder.locator("canvas[data-ready]")).toHaveCount(1);
  await finder.hover();
  await finder.click();
  await expect(page).toHaveURL(/\/email-finder$/);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await nav.getByRole("link", { name: "Email verifier" }).press("Enter");
  await expect(page).toHaveURL(/\/email-verifier$/);
});
