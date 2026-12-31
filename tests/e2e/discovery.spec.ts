import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page, baseURL }) => {
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL! },
    data: { name: "Discovery Test", email: `discovery-${crypto.randomUUID()}@example.org`, password: "Discovery-test-password-42!" },
  });
  expect(response.ok()).toBe(true);
});

const checkedAt = "2026-12-29T12:00:00.000Z";

test("background search requires consent, shows preliminary evidence and completes", async ({ page }) => {
  let completed = false;
  const id = crypto.randomUUID();
  await page.route("**/api/discovery-jobs**", route => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toMatchObject({ consent: true, retentionHours: 24, input: { fullName: "Alex Morgan", domain: "example.org" } });
      return route.fulfill({ status: 202, json: { id } });
    }
    return route.fulfill({ json: { id, state: completed ? "completed" : "running",
      progress: [{ provider: "website", state: "running" }], partial: [{ email: found.results[0].email, evidence: found.results[0].evidence }],
      ...(completed ? { result: found } : {}) } });
  });
  await page.goto("/email-finder"); await fillSearch(page);
  const consent = page.getByRole("checkbox", { name: "Run in background and keep this search for 24 hours" });
  await expect(consent).not.toBeChecked(); await consent.check();
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.getByLabel("Candidates found so far")).toContainText("alex.morgan@example.org");
  await expect(page.getByLabel("Candidates found so far")).toContainText("Identity and mailbox not checked");
  completed = true;
  await expect(page.getByRole("heading", { name: "alex.morgan@example.org" })).toBeVisible();
});

test("canceling a queued background search sends an owned cancellation request", async ({ page }) => {
  const id = crypto.randomUUID(); let canceled = false;
  await page.route("**/api/discovery-jobs**", route => {
    if (route.request().method() === "POST") return route.fulfill({ status: 202, json: { id } });
    if (route.request().method() === "DELETE") { expect(route.request().postDataJSON()).toEqual({ id }); canceled = true; return route.fulfill({ json: { cancelled: true } }); }
    return route.fulfill({ json: { id, state: "queued", progress: [], partial: [] } });
  });
  await page.goto("/email-finder"); await fillSearch(page);
  await page.getByRole("checkbox", { name: "Run in background and keep this search for 24 hours" }).check();
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.getByRole("button", { name: "Cancel search" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel search" }).click();
  await expect.poll(() => canceled).toBe(true);
  await expect(page.getByRole("button", { name: "Find email", exact: true })).toBeEnabled();
});

test("retention is optional and saved data can be reviewed and erased in both themes", async ({ page }) => {
  let deleted = false;
  await page.route("**/api/email-finder", route => {
    expect(route.request().postDataJSON()).toMatchObject({ remember: true, retentionHours: 24 });
    return route.fulfill({ json: found });
  });
  await page.goto("/email-finder"); await fillSearch(page);
  const keep = page.getByRole("checkbox", { name: "Keep these results for 24 hours" });
  await expect(keep).not.toBeChecked(); await keep.check();
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.getByRole("heading", { name: "alex.morgan@example.org" })).toBeVisible();
  await page.route("**/api/discovery-data", route => {
    if (route.request().method() === "DELETE") { deleted = true; return route.fulfill({ json: { deleted: true } }); }
    return route.fulfill({ json: { jobs: [], verifications: [], contacts: deleted ? [] : [{ id: "sample", email: found.results[0].email, domain: "example.org", fullName: "Alex Morgan", expires: Date.now() + 3600000, evidence: found.results[0].evidence }] } });
  });
  await page.goto("/discovery-history");
  await expect(page.getByText("alex.morgan@example.org", { exact: true })).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(value => { document.documentElement.classList.remove("light", "dark"); document.documentElement.classList.add(value); }, theme);
    for (const width of [320, 1366]) { await page.setViewportSize({ width, height: 900 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width); }
  }
  await page.getByRole("button", { name: "Delete all my saved discovery data" }).click();
  await expect(page.getByText("No saved contacts.", { exact: true })).toBeVisible();
});

test("TinyFish is opt-in, keyboard accessible and labels snippet evidence", async ({ page }) => {
  const payloads: Record<string, unknown>[] = [];
  await page.route("**/api/email-finder", route => {
    const input = route.request().postDataJSON();
    payloads.push(input);
    return route.fulfill({ json: { ...found, tinyFish: input.tinyFish ? { checked: 1, matched: 1 } : undefined,
      results: input.tinyFish ? [{ ...found.results[0], discoveryMethod: "search_snippet",
        evidence: [{ ...found.results[0].evidence[0], url: "https://www.linkedin.com/in/alex-morgan", snippet: true, provider: "tinyfish", thirdParty: true }] }] : found.results } });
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
  await expect(page.getByText("Third-party source. Current employment and email ownership are unconfirmed.", { exact: true })).toBeVisible();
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
  expect(bodies).toEqual([{ fullName: "Alex Morgan", domain: "example.org", hasData: true, fast: true }]);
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
    status: "not_found", results: [], coverage: { checkedPages: 1, attemptedPages: 4, incomplete: true, timeBudgetReached: true, pageLimit: 5 } } }));
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No match in the pages checked." })).toBeVisible();
  await expect(page.locator("li").filter({ hasText: /GitLab.*unavailable/ })).toBeVisible();
  await expect(page.getByText(/Partial search.*Checked 1 of 4 attempted pages/)).toBeVisible();
  await expect(page.getByText("The fast search reached its time limit.")).toBeVisible();
  await page.locator(".finder-coverage summary").press("Enter");
  await expect(page.locator(".finder-coverage a").first()).toBeVisible();
  await expect(page.locator(".finder-coverage a").first()).toHaveAttribute("href", found.sourcesChecked[0].url);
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


test("keeps Bluesky separately opt-in and labels public bio evidence", async ({ page }) => {
  let selected = false;
  await page.route("**/api/email-finder", route => {
    selected = route.request().postDataJSON().bluesky === true;
    return route.fulfill({ json: { ...found, profiles: [{ provider: "Bluesky", status: "checked", checked: 1, matched: 1 }],
      results: found.results.map(item => ({ ...item, evidence: [{ url: "https://bsky.app/profile/alex.bsky.social", observedAt: found.checkedAt, excerpt: "Alex Morgan: alex.morgan@example.org", provider: "bluesky", thirdParty: true }] })) } });
  });
  await page.goto("/email-finder");
  const checkbox = page.getByLabel("Include Bluesky public profiles");
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  await fillSearch(page);
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.getByText("Bluesky public profile biography", { exact: true })).toBeVisible();
  expect(selected).toBe(true);
});


test("fast completion is visible by default and can be disabled for additional evidence", async ({ page }) => {
  const choices: boolean[] = [];
  await page.route("**/api/email-finder", route => {
    choices.push(route.request().postDataJSON().fast);
    return route.fulfill({ json: found });
  });
  await page.goto("/email-finder");
  const option = page.getByLabel("Stop after the first published candidate");
  await expect(option).toBeChecked();
  await fillSearch(page);
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect(page.locator(".finder-query")).toBeVisible();
  await option.uncheck();
  await page.getByRole("button", { name: "Find email", exact: true }).click();
  await expect.poll(() => choices.length).toBe(2);
  expect(choices).toEqual([true, false]);
});
