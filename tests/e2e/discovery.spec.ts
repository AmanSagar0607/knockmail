import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page, baseURL }) => {
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL! },
    data: { name: "Discovery Test", email: `discovery-${crypto.randomUUID()}@example.org`, password: "Discovery-test-password-42!" },
  });
  expect(response.ok()).toBe(true);
});

const checkedAt = "2026-12-29T12:00:00.000Z";

test("TinyFish is opt-in, keyboard accessible and labels snippet evidence", async ({ page }) => {
  const payloads: Record<string, unknown>[] = [];
  await page.route("**/api/email-finder", route => {
    const input = route.request().postDataJSON();
    payloads.push(input);
    return route.fulfill({ json: { ...found, tinyFish: input.tinyFish ? { checked: 1, matched: 1 } : undefined,
      results: input.tinyFish ? [{ ...found.results[0], discoveryMethod: "search_snippet",
        evidence: [{ ...found.results[0].evidence[0], snippet: true, provider: "tinyfish" }] }] : found.results } });
  });
  await page.goto("/email-finder");
  await fillSearch(page);
  const option = page.getByLabel("Include TinyFish search snippets");
  await expect(option).not.toBeChecked();
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.getByRole("heading", { name: "alex.morgan@example.org" })).toBeVisible();
  expect(payloads[0].tinyFish).toBeUndefined();
  await option.focus();
  await option.press("Space");
  await expect(option).toBeChecked();
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.getByText("TinyFish search snippet - Check the original page", { exact: true })).toBeVisible();
  await expect(page.getByText("Search snippet only", { exact: true })).toBeVisible();
  expect(payloads[1]).toMatchObject({ tinyFish: true });
  expect(payloads[1].hasData).toBeUndefined();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(value => { document.documentElement.classList.remove("light", "dark"); document.documentElement.classList.add(value); }, theme);
    for (const width of [320, 1366]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
});
test("searches by company alone and requires a separate finder submission", async ({ page }) => {
  const requests: unknown[] = [];
  await page.route("**/api/email-finder", route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { checkedAt, candidates: [{
      name: "Example Company", description: "Software company", domain: "example.org",
      source: "https://www.wikidata.org/wiki/Q123#P856",
    }] } });
  });
  await page.goto("/email-finder");
  await page.getByLabel("Full name", { exact: true }).fill("Alex Morgan");
  await page.getByRole("button", { name: "Search companies" }).click();
  const input = page.getByLabel("Company name", { exact: true });
  await input.fill("Example");
  await input.press("Enter");
  const use = page.getByRole("button", { name: "Use domain example.org" });
  await expect(use).toBeVisible();
  for (const theme of ["dark", "light"]) {
    await page.evaluate(value => { document.documentElement.classList.remove("dark", "light"); document.documentElement.classList.add(value); }, theme);
    for (const width of [1366, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
  await use.press("Enter");
  await expect(page.getByLabel("Official company domain", { exact: true })).toHaveValue("example.org");
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Alex Morgan");
  expect(requests).toEqual([{ action: "companies", companyName: "Example" }]);
});
test("company lookup distinguishes service failure from no match and preserves manual entry", async ({ page }) => {
  await page.goto("/email-finder");
  await page.getByRole("button", { name: "Search companies" }).click();
  const input = page.getByLabel("Company name", { exact: true });
  await input.fill("Example");
  await page.route("**/api/email-finder", route => route.fulfill({ status: 503, json: {} }), { times: 1 });
  await input.press("Enter");
  await expect(page.getByText(/Company lookup is unavailable/)).toBeVisible();
  await expect(input).toHaveValue("Example");
  await page.route("**/api/email-finder", route => route.fulfill({ json: { checkedAt, candidates: [] } }));
  await input.press("Enter");
  await expect(page.getByText(/No matching website found/)).toBeVisible();
  await page.getByRole("button", { name: "Back to email finder" }).click();
  await expect(page.getByLabel("Official company domain", { exact: true })).toBeEditable();
});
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

test("Google snippets require selection and show separate evidence", async ({ page }) => {
  const bodies: Record<string, unknown>[] = [];
  await page.route("**/api/email-finder", route => {
    bodies.push(route.request().postDataJSON());
    const item = found.results[0];
    return route.fulfill({ json: { ...found, hasData: { checked: 3, matched: 1 }, results: [{
      ...item, discoveryMethod: "search_snippet", evidence: [{ ...item.evidence[0], snippet: true }],
    }] } });
  });
  await page.goto("/email-finder");
  await fillSearch(page);
  const toggle = page.getByRole("checkbox", { name: /Google snippets/ });
  await expect(toggle).not.toBeChecked();
  await toggle.press("Space");
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.getByText("Search snippet only")).toBeVisible();
  await expect(page.getByText("Mailbox not checked", { exact: true })).toBeVisible();
  expect(bodies).toEqual([{ fullName: "Alex Morgan", domain: "example.org", hasData: true }]);
  expect(await page.content()).not.toContain("e2e-placeholder");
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
