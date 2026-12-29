import { expect, test } from "@playwright/test";

const checkedAt = "2026-12-29T12:00:00.000Z";
const baseline = {
  email: "alex@example.org", domain: "example.org", verificationStatus: "not_checked", checkedAt,
  checks: {
    syntax: { status: "valid", detail: "The address has valid syntax. This does not establish a mailbox." },
    dns: { status: "mx", detail: "The domain publishes public mail hosts.", records: [{ exchange: "mx.example.org", priority: 10 }] },
    disposable: { status: "not_listed", sourceUrl: "https://github.com/disposable-email-domains/disposable-email-domains", revision: "5eb01f8b3f0a3b350f0a6100a70e99347e38e656", retrievedAt: checkedAt, detail: "Absent from this snapshot. This does not establish permanence." },
    role: { status: "not_detected", detail: "No common role name detected. Ownership is not established." },
    mailbox: { status: "not_checked", detail: "Mailbox probing is disabled by this operator. Mail records alone cannot confirm this mailbox." },
  },
  limitations: ["No email message is sent.", "Ownership and final delivery have not been established."],
};
test.beforeEach(async ({ page }) => {
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: "http://localhost:3106" },
    data: { email: `verifier-${crypto.randomUUID()}@example.org`, password: "Verifier-test-password-42!", name: "Verifier Test" },
  });
  expect(response.ok()).toBe(true);
});

test("protects verification with real sessions and processes malformed addresses through the real API", async ({ page, request, context }) => {
  const denied = await request.post("/api/email-verifier", { headers: { origin: "http://localhost:3106" }, data: { email: "bad-format" } });
  expect(denied.status()).toBe(401);
  const foreign = await page.request.post("/api/email-verifier", { headers: { origin: "https://other.example" }, data: { email: "bad-format" } });
  expect(foreign.status()).toBe(403);
  await page.goto("/email-verifier");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Know what an address can tell you.");
  await page.getByLabel("Email address to verify", { exact: true }).fill("bad-format");
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Invalid", exact: true })).toBeVisible();
  await expect(page.getByLabel("Email address to verify", { exact: true })).toHaveValue("bad-format");
  await expect(page.getByLabel("Include a mailbox check", { exact: true })).toBeDisabled();
  await context.clearCookies();
  await page.goto("/email-verifier");
  await expect(page).toHaveURL(/\/login\?next=%2Femail-verifier$/);
  await expect(page.getByRole("link", { name: "Create an account", exact: true })).toHaveAttribute("href", "/signup?next=%2Femail-verifier");
});

test("keeps domain and mailbox findings separate and reflows in both themes", async ({ page }) => {
  await page.route("**/api/email-verifier", route => route.fulfill({ json: baseline }));
  await page.goto("/email-verifier");
  await page.getByLabel("Email address to verify", { exact: true }).fill(baseline.email);
  await page.getByRole("button", { name: "Verify email", exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "Mailbox not checked", exact: true })).toBeVisible();
  await expect(page.getByText("MX records found", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Accepted by mail server", exact: true })).toHaveCount(0);
  for (const theme of ["light", "dark"]) {
    await page.evaluate(value => {
      localStorage.setItem("theme", value);
      document.documentElement.classList.remove("light", "dark");
      document.documentElement.classList.add(value);
    }, theme);
    for (const width of [1366, 768, 320]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: test.info().outputPath(`verifier-${theme}-${width}.png`), fullPage: true });
    }
  }
});

test("displays invalid, accept-all and unknown outcomes without false verified claims", async ({ page }) => {
  await page.goto("/email-verifier");
  await page.getByLabel("Email address to verify", { exact: true }).fill(baseline.email);
  for (const [status, mailbox, heading] of [
    ["invalid", "rejected", "Invalid"], ["accept_all", "accept_all", "Accept-all domain"], ["unknown", "unknown", "Could not determine"], ["verified", "accepted", "Accepted by mail server"],
  ]) {
    await page.route("**/api/email-verifier", route => route.fulfill({ json: { ...baseline, verificationStatus: status,
      checks: { ...baseline.checks, mailbox: { status: mailbox, detail: "Ownership and delivery remain unconfirmed.", server: "mx.example.org", smtpCode: status === "invalid" ? 550 : 250, tls: true } } } }));
    await page.getByRole("button", { name: "Verify email", exact: true }).click();
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await expect(page.getByText("Ownership and final delivery have not been established.", { exact: true })).toBeVisible();
  }
});

test("preserves input after failures, associates field errors and cancels repeated submissions", async ({ page }) => {
  await page.route("**/api/email-verifier", route => route.fulfill({ status: 503, json: { message: "Verification is temporarily unavailable." } }));
  await page.goto("/email-verifier");
  const email = page.getByLabel("Email address to verify", { exact: true });
  await email.fill("alex@example.org");
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("temporarily unavailable");
  await expect(email).toHaveValue("alex@example.org");
  await page.route("**/api/email-verifier", route => route.fulfill({ status: 400, json: { message: "Check this address.", field: "email" } }));
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription("Check this address.");
  let submitted = 0;
  await page.route("**/api/email-verifier", async route => {
    submitted++;
    await new Promise(resolve => setTimeout(resolve, 1000));
    await route.fulfill({ json: baseline }).catch(() => {});
  });
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(page.getByRole("button", { name: "Checking address…" })).toBeDisabled();
  await page.getByRole("button", { name: "Cancel verification" }).click();
  await expect(page.getByRole("button", { name: "Verify email", exact: true })).toBeEnabled();
  expect(submitted).toBe(1);
  await expect(email).toHaveValue("alex@example.org");
  await expect(email).toBeFocused();
});

test("verifies a discovery result inline without putting the address in URLs or changing its source evidence", async ({ page }) => {
  await page.route("**/api/email-finder", route => route.fulfill({ json: {
    status: "found", query: { fullName: "Alex Morgan", domain: "example.org" }, checkedAt, sourcesChecked: [{ url: "https://example.org/team", observedAt: checkedAt }], limitations: ["Review the public source."],
    results: [{ email: baseline.email, domain: "example.org", discoveryMethod: "publicly_found", verificationStatus: "not_checked",
      checks: { syntax: "valid", mx: "present", mailbox: "not_checked" }, checkedAt,
      evidence: [{ url: "https://example.org/team", observedAt: checkedAt, excerpt: "Alex Morgan alex@example.org" }], limitations: ["Published identity requires review."] }],
  } }));
  await page.route("**/api/email-verifier", route => route.fulfill({ json: baseline }));
  await page.goto("/email-finder");
  await page.getByLabel("Full name", { exact: true }).fill("Alex Morgan");
  await page.getByLabel("Official company domain", { exact: true }).fill("example.org");
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await page.getByRole("button", { name: "Verify address", exact: true }).click();
  const inline = page.getByRole("region", { name: "Check discovered address" });
  await expect(inline.getByLabel("Email address to verify", { exact: true })).toHaveValue(baseline.email);
  await expect(inline.getByLabel("Email address to verify", { exact: true })).toBeFocused();
  await inline.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(inline.getByRole("heading", { name: "Mailbox not checked", exact: true })).toBeVisible();
  await expect(page.getByText("Publicly found", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /example.org\/team/ }).first()).toHaveAttribute("href", "https://example.org/team");
  expect(page.url()).not.toContain("alex");
});
