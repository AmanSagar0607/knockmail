import { test, expect } from "@playwright/test";

test("protects pages and API against absent and forged sessions", async ({ page, request, context }) => {
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount$/);
  await page.goto("/email-finder");
  await expect(page).toHaveURL(/\/login\?next=%2Femail-finder$/);
  const denied = await request.post("/api/email-finder", { headers: {origin:"http://localhost:3104"}, data: {} });
  expect(denied.status()).toBe(401);
  await context.addCookies([{name:"better-auth.session_token",value:"forged",url:"http://localhost:3104"}]);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login/);
});

test("signup, protected navigation, signout and login retain server session rules", async ({ page }) => {
  const email = "auth-" + Date.now() + "@example.com";
  await page.goto("/signup");
  await page.getByLabel("Name", {exact:true}).fill("Taylor Morgan");
  await page.getByLabel("Email", {exact:true}).fill(email);
  await page.getByLabel("Password", {exact:true}).fill("Test-password-42!");
  await page.getByRole("button", {name:"Create account",exact:true}).click();
  await expect(page).toHaveURL(/\/email-finder$/);
  await expect(page.getByRole("heading", {name:"Find your next introduction."})).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", {name:"Find your next introduction."})).toBeVisible();
  await page.getByRole("button", {name:"Account menu",exact:true}).click();
  await page.getByRole("menuitem", {name:"My account",exact:true}).click();
  await expect(page.getByRole("heading", {name:"Account settings"})).toBeVisible();
  await page.goto("/login");
  await expect(page).toHaveURL(/\/email-finder$/);
  await page.goto("/account");
  await page.getByRole("button", {name:"Sign out",exact:true}).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/login");
  await page.getByLabel("Email", {exact:true}).fill(email);
  await page.getByLabel("Password", {exact:true}).fill("wrong-password");
  await page.getByRole("button", {name:"Log in",exact:true}).click();
  await expect(page.locator("#auth-error")).toContainText("Could not log in");
  await expect(page.getByLabel("Email", {exact:true})).toHaveValue(email);
  await page.getByLabel("Password", {exact:true}).fill("Test-password-42!");
  await page.getByRole("button", {name:"Log in",exact:true}).click();
  await expect(page).toHaveURL(/\/email-finder$/);
});

test("rejects external redirect targets and reflows auth forms in both themes", async ({ page }) => {
  await page.goto("/login?next=https://evil.example");
  await expect(page.getByRole("link", {name:"Create an account",exact:true})).toHaveAttribute("href", "/signup?next=%2Femail-finder");
  for (const route of ["login", "signup"]) {
    await page.goto("/" + route);
    for (const theme of ["light", "dark"]) {
      await page.evaluate(value => localStorage.setItem("theme",value), theme);
      await page.reload();
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));
      for (const width of [320, 1366]) {
        await page.setViewportSize({width,height:900});
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.screenshot({path:test.info().outputPath(route+"-"+theme+"-"+width+".png"),fullPage:true});
      }
    }
  }
});

test("announces connection failures and prevents duplicate submissions", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/auth/sign-in/email", async route => { attempts++; await new Promise(resolve => setTimeout(resolve,400)); await route.fulfill({status:503,json:{message:"Unavailable"}}); });
  await page.goto("/login");
  await page.getByLabel("Email", {exact:true}).fill("retry@example.com");
  await page.getByLabel("Password", {exact:true}).fill("Test-password-42!");
  await page.getByRole("button", {name:"Log in",exact:true}).click();
  await expect(page.getByRole("button", {name:"Logging in…"})).toBeDisabled();
  await expect(page.locator("#auth-error")).toContainText("Could not log in");
  expect(attempts).toBe(1);
  await expect(page.getByLabel("Email", {exact:true})).toHaveValue("retry@example.com");
});
