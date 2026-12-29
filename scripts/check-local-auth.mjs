import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { chromium, expect } from "@playwright/test";

if (existsSync(".env")) process.loadEnvFile(".env");
const origin = "http://localhost:3000";
const discovery = process.argv.includes("--discovery");
const accountMenu = process.argv.includes("--account-menu");
let checkSignoutFailure = accountMenu;
const email = "local-auth-check-" + randomUUID() + "@example.com";
const password = randomBytes(24).toString("base64url");
const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
page.setDefaultTimeout(20_000);
try {
  if (discovery) {
    await page.goto(origin + "/");
    await page.getByRole("link", { name: "Open email finder", exact: true }).first().click();
    await page.waitForURL(url => url.pathname === "/login" && url.searchParams.get("next") === "/email-finder");
    const denied = await context.request.post(origin + "/api/email-finder", { headers: { origin }, data: {} });
    assert.equal(denied.status(), 401);
    console.log("PASS hero CTA requires login and discovery API rejects signed-out callers");
  }
  await page.goto(origin + "/account");
  await page.waitForURL(url => url.pathname === "/login");
  console.log("PASS protected account redirects signed-out visitors to local login");

  await page.goto(origin + "/signup");
  await page.getByLabel("Name", { exact: true }).fill("Local Auth Check");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const signupResponse = page.waitForResponse(response => response.url() === origin + "/api/auth/sign-up/email" && response.request().method() === "POST");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  const signup = await signupResponse;
  assert.equal(signup.status(), 200, "Local signup must succeed");

  await page.waitForURL(origin + "/email-finder");
  await page.getByRole("heading", { name: "Find your next introduction." }).waitFor();
  if (accountMenu) {
    const trigger = page.getByRole("button", { name: "Account menu", exact: true });
    await trigger.focus();
    await trigger.press("Enter");
    await page.getByRole("menuitem", { name: "My account", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    mkdirSync(".auth-test-results", { recursive: true });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(value => localStorage.setItem("theme", value), theme);
      await page.reload();
      await page.waitForFunction(value => document.documentElement.classList.contains(value), theme);
      for (const width of [320, 1366]) {
        await page.setViewportSize({ width, height: 900 });
        await trigger.click();
        await page.getByRole("menuitem", { name: "My account", exact: true }).waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await page.screenshot({ path: ".auth-test-results/account-menu-" + theme + "-" + width + ".png", fullPage: true, animations: "disabled" });
        await page.keyboard.press("Escape");
      }
    }
    await trigger.press("Enter");
    await page.getByRole("menuitem", { name: "My account", exact: true }).press("Enter");
    await page.waitForURL(origin + "/account");
    console.log("PASS account menu keyboard navigation, focus return, account link and both-theme mobile reflow");
  }
  await page.goto(origin + "/account");
  await page.getByRole("heading", { name: "Account settings" }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "Account settings" }).waitFor();
  assert.equal((await (await context.request.get(origin + "/api/auth/get-session")).json()).user.email, email);
  console.log("PASS signup redirects to finder and session persists on localhost:3000");
  if (discovery) {
    await page.getByRole("link", { name: "Open email finder →", exact: true }).waitFor();
    await page.goto(origin + "/");
    await page.getByRole("link", { name: "Open email finder", exact: true }).first().click();
    await page.waitForURL(origin + "/email-finder");
    await page.getByRole("heading", { name: "Find your next introduction." }).waitFor();
    await page.getByLabel("Full name", { exact: true }).waitFor();
    const result = await context.request.post(origin + "/api/email-finder", {
      headers: { origin }, data: { fullName: "Local Test", companyName: "Example Company" },
    });
    assert.equal(result.status(), 200);
    assert.equal((await result.json()).status, "needs_domain");
    console.log("PASS signed-in hero CTA opens finder and authenticated discovery accepts input without crawling");
    await page.goto(origin + "/account");
  }

  async function signOut() {
    if (accountMenu) {
      await page.goto(origin + "/email-finder");
      await page.getByRole("button", { name: "Account menu", exact: true }).click();
      if (checkSignoutFailure) {
        let attempts = 0;
        await page.route("**/api/auth/sign-out", async route => {
          attempts++;
          await new Promise(resolve => setTimeout(resolve, 400));
          await route.fulfill({ status: 503, json: { message: "Temporarily unavailable" } });
        });
        await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
        const pending = page.getByRole("menuitem", { name: "Signing out…", exact: true });
        await pending.waitFor();
        assert.equal(await pending.getAttribute("aria-disabled"), "true");
        await page.getByRole("alert").filter({ hasText: "Could not sign out" }).waitFor();
        assert.equal(attempts, 1);
        await page.unroute("**/api/auth/sign-out");
        checkSignoutFailure = false;
        console.log("PASS header signout pending state, duplicate protection and failure recovery");
      }
      await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    } else await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL(origin + "/login");
    const session = await context.request.get(origin + "/api/auth/get-session");
    assert.equal(await session.json(), null, "Signout must invalidate session");
  }
  await signOut();
  console.log("PASS signout invalidates the session");

  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("incorrect-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.locator("#auth-error").filter({ hasText: "Could not log in" }).waitFor();
  console.log("PASS incorrect password rejected");

  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Password", { exact: true }).press("Enter");
  await page.waitForURL(origin + "/email-finder");
  await page.getByRole("heading", { name: "Find your next introduction." }).waitFor();
  await page.goto(origin + "/account");
  await page.getByRole("heading", { name: "Account settings" }).waitFor();
  const session = await context.request.get(origin + "/api/auth/get-session");
  assert.equal((await session.json()).user.email, email);
  console.log("PASS login redirects to finder with keyboard submission and server-validated session");
  await signOut();
  await page.goto(origin + "/account");
  await page.waitForURL(url => url.pathname === "/login");
  console.log("PASS final signout and protected account denial");
  assert.equal(new URL(page.url()).origin, origin);
} finally {
  await browser.close();
  // Remove only the uniquely named account created by this run.
  {
    const db = new DatabaseSync(process.env.WAITLIST_DB_PATH || "./data/knockmail.sqlite", { timeout: 2000 });
    try {
      const row = db.prepare('SELECT id FROM "user" WHERE email = ? AND name = ?').get(email, "Local Auth Check");
      if (row) {
        const userId = row.id;
        db.exec("BEGIN IMMEDIATE");
        try {
          db.prepare('DELETE FROM "session" WHERE userId = ?').run(userId);
          db.prepare('DELETE FROM "account" WHERE userId = ?').run(userId);
          db.prepare('DELETE FROM "user" WHERE id = ? AND email = ?').run(userId, email);
          db.exec("COMMIT");
          console.log("Removed the temporary local test account and its auth records.");
        } catch (error) { db.exec("ROLLBACK"); throw error; }
      } else { console.log("Test account was not found in the configured local database; no records changed."); }
    } finally { db.close(); }
  }
}
