import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: "http://localhost:3102" },
    data: { name: "Discovery Test", email: `discovery-${crypto.randomUUID()}@example.org`, password: "Discovery-test-password-42!" },
  });
  expect(response.ok()).toBe(true);
});

const checkedAt = "2026-12-29T12:00:00.000Z";
const found = {
  status: "found", query: { fullName: "Alex Morgan", domain: "example.org" }, checkedAt,
  sourcesChecked: [{ url: "https://example.org/team/alex", observedAt: checkedAt }],
  limitations: ["Only a small set of public company pages was checked.", "Mailbox ownership and deliverability have not been checked."],
  results: [{
    email: "alex.morgan@example.org", domain: "example.org", discoveryMethod: "publicly_found",
    verificationStatus: "not_checked", checkedAt, checks: { syntax: "valid", mx: "present", mailbox: "not_checked" },
    evidence: [{ url: "https://example.org/team/alex", observedAt: checkedAt, excerpt: "Alex Morgan — Product team — alex.morgan@example.org" }],
    limitations: ["Review the source to confirm this person's identity.", "No email was sent and no mailbox probe was performed."],
  }],
};
async function fillSearch(page: import("@playwright/test").Page) {
  await page.getByLabel("Full name", { exact: true }).fill("Alex Morgan");
  await page.getByLabel("Official company domain", { exact: true }).fill("example.org");
}

test("real route asks for a company domain and the homepage opens the finder", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Open email finder", exact: true }).first().click();
  await expect(page).toHaveURL(/\/email-finder$/);
  await page.getByLabel("Full name", { exact: true }).fill("Alex Morgan");
  await page.getByLabel("Company information").selectOption("company");
  await page.getByLabel("Company name", { exact: true }).fill("Example Co");
  await page.getByRole("button", { name: "Confirm company" }).click();
  await expect(page.getByRole("heading", { name: "Let’s confirm the right company." })).toBeVisible();
  await expect(page.getByLabel("Confirm the official domain")).toBeFocused();
  const foreign = await request.post("/api/email-finder", { headers: { origin: "https://other.example" }, data: { fullName: "Alex Morgan", companyName: "Example Co" } });
  expect(foreign.status()).toBe(403);
});

test("shows evidence and separate checks, supports copy, and reflows in both themes", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.route("**/api/email-finder", route => route.fulfill({ json: found }));
  await page.goto("/email-finder");
  await fillSearch(page);
  await page.getByRole("button", { name: "Find email", exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "alex.morgan@example.org" })).toBeVisible();
  await expect(page.getByText("Publicly found", { exact: true })).toBeVisible();
  await expect(page.getByText("Mailbox not checked", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /example.org\/team\/alex/ }).first()).toHaveAttribute("href", "https://example.org/team/alex");
  await page.getByRole("button", { name: "Copy alex.morgan@example.org" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("alex.morgan@example.org");
  for (const theme of ["light", "dark"]) {
    await page.evaluate(value => {
      localStorage.setItem("theme", value);
      document.documentElement.classList.remove("light", "dark");
      document.documentElement.classList.add(value);
    }, theme);
    for (const width of [1366, 768, 320]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: test.info().outputPath(`finder-${theme}-${width}.png`), fullPage: true });
    }
  }
});

test("preserves inputs on failure and handles empty results without claiming verification", async ({ page }) => {
  await page.route("**/api/email-finder", route => route.fulfill({ status: 503, json: { message: "Public company pages could not be checked. Try again later." } }));
  await page.goto("/email-finder");
  await fillSearch(page);
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("could not be checked");
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Alex Morgan");
  await expect(page.getByLabel("Official company domain", { exact: true })).toHaveValue("example.org");
  await page.getByLabel("Include public developer profiles").check();
  await page.route("**/api/email-finder", route => route.fulfill({ json: { ...found,
    profiles: route.request().postDataJSON().publicProfiles ? [{ provider: "GitLab", status: "unavailable", checked: 0, matched: 0 }] : [],
    status: "not_found", results: [], coverage: { checkedPages: 1, attemptedPages: 4, incomplete: true, pageLimit: 5 } } }));
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No match in the pages checked." })).toBeVisible();
  await expect(page.locator("li").filter({ hasText: /GitLab.*unavailable/ })).toBeVisible();
  await expect(page.getByText(/Partial search.*Checked 1 of 4 attempted pages/)).toBeVisible();
  await expect(page.getByText("Publicly found", { exact: true })).toHaveCount(0);
});

test("prevents repeated submits and supports cancellation and field errors", async ({ page }) => {
  let submitted = 0;
  await page.route("**/api/email-finder", async route => {
    submitted++;
    await new Promise(resolve => setTimeout(resolve, 1200));
    await route.fulfill({ json: found }).catch(() => {});
  });
  await page.goto("/email-finder");
  await fillSearch(page);
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.getByRole("button", { name: "Searching public pages…" })).toBeDisabled();
  await page.getByRole("button", { name: "Cancel search" }).click();
  await expect(page.getByRole("button", { name: "Find email", exact: true })).toBeEnabled();
  expect(submitted).toBe(1);
  await page.route("**/api/email-finder", route => route.fulfill({ status: 400, json: { message: "Enter an official domain.", field: "domain" } }));
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.getByLabel("Official company domain", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Official company domain", { exact: true })).toHaveAccessibleDescription("Enter an official domain.");
});
