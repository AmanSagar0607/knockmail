import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";

if (existsSync(".env")) process.loadEnvFile(".env");
const origin = "http://localhost:3000";
const discovery = process.argv.includes("--discovery");
const email = "local-auth-check-" + randomUUID() + "@example.com";
const password = randomBytes(24).toString("base64url");
const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
page.setDefaultTimeout(20_000);
try {
  if (discovery) {
    await page.goto(origin + "/");
    await page.waitForURL(url => url.pathname === "/login" && url.searchParams.get("next") === "/email-finder");
    const denied = await context.request.post(origin + "/api/email-finder", { headers: { origin }, data: {} });
    assert.equal(denied.status(), 401);
    console.log("PASS homepage requires login and discovery API rejects signed-out callers");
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

  await page.waitForURL(origin + "/account");
  await page.getByRole("heading", { name: "You’re in, Local Auth Check." }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "You’re in, Local Auth Check." }).waitFor();
  assert.equal((await (await context.request.get(origin + "/api/auth/get-session")).json()).user.email, email);
  console.log("PASS signup and persistent session on localhost:3000");
  if (discovery) {
    await page.getByRole("link", { name: "Open email finder →", exact: true }).waitFor();
    await page.goto(origin + "/");
    await page.waitForURL(origin + "/email-finder");
    await page.getByRole("heading", { name: "Find your next introduction." }).waitFor();
    await page.getByLabel("Full name", { exact: true }).waitFor();
    const result = await context.request.post(origin + "/api/email-finder", {
      headers: { origin }, data: { fullName: "Local Test", companyName: "Example Company" },
    });
    assert.equal(result.status(), 200);
    assert.equal((await result.json()).status, "needs_domain");
    console.log("PASS signed-in homepage opens finder and authenticated discovery accepts input without crawling");
    await page.goto(origin + "/account");
  }

  async function signOut() {
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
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
  await page.waitForURL(origin + "/account");
  await page.getByRole("heading", { name: "You’re in, Local Auth Check." }).waitFor();
  const session = await context.request.get(origin + "/api/auth/get-session");
  assert.equal((await session.json()).user.email, email);
  console.log("PASS login with keyboard submission and server-validated session");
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
