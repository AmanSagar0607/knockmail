import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { chromium, expect } from "@playwright/test";

if (existsSync(".env")) process.loadEnvFile(".env");
const origin = "http://localhost:3000";
const email = "local-account-check-" + randomUUID() + "@example.com";
const password = randomBytes(24).toString("base64url");
const nextPassword = randomBytes(24).toString("base64url");
const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: "reduce" });
const other = await browser.newContext();
const page = await context.newPage();
page.setDefaultTimeout(20_000);
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));
try {
  const anonymous = await other.request.post(origin + "/api/auth/update-user", { headers: { origin }, data: { name: "Not allowed" } });
  assert.equal(anonymous.status(), 401);
  const anonymousPassword = await other.request.post(origin + "/api/auth/change-password", { headers: { origin }, data: { currentPassword: password, newPassword: nextPassword } });
  assert.equal(anonymousPassword.status(), 401);
  console.log("PASS account mutations reject unsigned requests");
  const signup = await context.request.post(origin + "/api/auth/sign-up/email", { headers: { origin }, data: { name: "Account Settings Check", email, password } });
  assert.equal(signup.status(), 200);
  const secondLogin = await other.request.post(origin + "/api/auth/sign-in/email", { headers: { origin }, data: { email, password } });
  assert.equal(secondLogin.status(), 200);
  await page.goto(origin + "/account");
  await expect(page.getByRole("heading", { name: "Account settings", exact: true })).toBeVisible();
  await expect(page.getByLabel("Email address", { exact: true })).toHaveAttribute("readonly", "");
  const name = page.getByLabel("Name", { exact: true });
  const save = page.getByRole("button", { name: "Save changes", exact: true });
  await expect(save).toBeDisabled();
  await name.fill("   ");
  await expect(save).toBeDisabled();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(name).toHaveValue("Account Settings Check");
  let attempts = 0;
  await page.route("**/api/auth/update-user", async route => { attempts++; await new Promise(resolve => setTimeout(resolve, 400)); await route.fulfill({ status: 503, json: { message: "Unavailable" } }); });
  await name.fill("Account Settings Updated");
  await save.click();
  await expect(page.getByRole("button", { name: "Saving…", exact: true })).toBeDisabled();
  await expect(page.locator("#name-error")).toContainText("Could not save");
  await expect(name).toHaveValue("Account Settings Updated");
  assert.equal(attempts, 1);
  await page.unroute("**/api/auth/update-user");
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "Your name has been updated." })).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue("Account Settings Updated");
  await page.getByRole("button", { name: "Account menu", exact: true }).click();
  await expect(page.getByRole("menu")).toContainText("Account Settings Updated");
  await page.keyboard.press("Escape");
  console.log("PASS name validation, cancel, failure recovery, duplicate protection, persistence and header refresh");

  mkdirSync(".auth-test-results", { recursive: true });
  for (const theme of ["light", "dark"]) {
    await page.evaluate(value => localStorage.setItem("theme", value), theme);
    await page.reload();
    await page.waitForFunction(value => document.documentElement.classList.contains(value), theme);
    for (const width of [320, 1366]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.screenshot({ path: ".auth-test-results/account-settings-" + theme + "-" + width + ".png", fullPage: true, animations: "disabled" });
    }
  }
  console.log("PASS settings reflow at 320/1366px in both themes with reduced motion");
  const current = page.getByLabel("Current password", { exact: true });
  const next = page.getByLabel("New password", { exact: true });
  const confirm = page.getByLabel("Confirm new password", { exact: true });
  const change = page.getByRole("button", { name: "Change password", exact: true });
  await current.fill(password);
  await next.fill(nextPassword);
  await confirm.fill(nextPassword + "-different");
  await change.click();
  await expect(page.getByRole("alert").filter({ hasText: "Passwords do not match" })).toBeVisible();
  await expect(confirm).toBeFocused();
  await confirm.fill(nextPassword);
  await current.fill("incorrect-password");
  await change.click();
  await expect(page.getByRole("alert").filter({ hasText: "Your current password is incorrect" })).toBeVisible();
  await expect(current).toBeFocused();
  await current.fill(password);
  await page.getByRole("button", { name: "Show new password", exact: true }).click();
  await expect(next).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide new password", exact: true }).click();
  await expect(next).toHaveAttribute("type", "password");
  await confirm.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Password changed." })).toBeVisible();
  await expect(current).toHaveValue(""); await expect(next).toHaveValue(""); await expect(confirm).toHaveValue("");
  const stillSignedIn = await context.request.get(origin + "/api/auth/get-session");
  assert.equal((await stillSignedIn.json()).user.email, email);
  const revoked = await other.request.get(origin + "/api/auth/get-session");
  assert.equal(await revoked.json(), null);
  const oldLogin = await other.request.post(origin + "/api/auth/sign-in/email", { headers: { origin }, data: { email, password } });
  assert.equal(oldLogin.status(), 401);
  const newLogin = await other.request.post(origin + "/api/auth/sign-in/email", { headers: { origin }, data: { email, password: nextPassword } });
  assert.equal(newLogin.status(), 200);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Account settings", exact: true })).toBeVisible();
  assert.deepEqual(pageErrors, [], "Account page must not raise browser runtime errors");
  console.log("PASS password mismatch, wrong current password, visibility toggle, keyboard submit, changed credentials and other-session revocation");
} finally {
  await browser.close();
  const db = new DatabaseSync(process.env.WAITLIST_DB_PATH || "./data/knockmail.sqlite", { timeout: 2000 });
  try {
    const row = db.prepare('SELECT id FROM "user" WHERE email = ?').get(email);
    if (row) {
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare('DELETE FROM "session" WHERE userId = ?').run(row.id);
        db.prepare('DELETE FROM "account" WHERE userId = ?').run(row.id);
        db.prepare('DELETE FROM "user" WHERE id = ? AND email = ?').run(row.id, email);
        db.exec("COMMIT");
        console.log("Removed only the temporary account-settings fixture and its auth records.");
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    }
  } finally { db.close(); }
}
