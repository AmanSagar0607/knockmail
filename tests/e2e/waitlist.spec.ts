import { test, expect } from "@playwright/test";

test("waitlist signup, duplicate, theme, mobile reflow and closed routes", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Find emails\.\s*Open doors\./);
  await expect(page.getByRole("main").getByText("Currently building · Early access")).toBeVisible();
  await page.getByLabel("Email address").fill(`browser-${Date.now()}@example.com`);
  await page.getByLabel(/I agree to receive/).check();
  await page.getByRole("button", { name: "Join waitlist", exact: true }).click();
  await expect(page).toHaveURL(/\/waitlisted$/);
  await expect(page.locator("main").getByRole("status")).toContainText("You're on the list.");
  await expect(page.locator("main").getByRole("status")).toContainText("We'll let you know when KnockMail opens its doors.");
  const before = await page.locator("html").getAttribute("class");
  await page.getByRole("button", { name: "Switch theme" }).click();
  await expect.poll(() => page.locator("html").getAttribute("class")).not.toBe(before);
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Waitlist privacy notice");
  for (const path of ["/email-finder", "/email-verifier", "/domain-search", "/api/domain-search", "/api/mcp", "/api/email-finder", "/api/email-verifier"]) {
    expect((await request.get(path)).status()).toBe(404);
  }
  expect((await request.get("/api/admin/waitlist")).status()).toBe(401);
});

test("preserves values after server rejection", async ({ page }) => {
  await page.route("**/api/waitlist", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "Signup is temporarily unavailable. Please try again later." }) }));
  await page.goto("/");
  await page.getByLabel("Email address").fill("retry@example.com");
  await page.getByLabel(/I agree to receive/).check();
  await page.getByRole("button", { name: "Join waitlist", exact: true }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("temporarily unavailable");
  await expect(page.getByLabel("Email address")).toHaveValue("retry@example.com");
  await expect(page.getByRole("button", { name: "Join waitlist", exact: true })).toBeEnabled();
});

test("centered CTA fits desktop and shared crew supports reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/waitlisted");
  const button = page.getByRole("button", { name: "Join waitlist", exact: true });
  const box = await button.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(768);
  const formBox = await page.getByRole("region", { name: "Join the waitlist" }).locator("form").boundingBox();
  expect(Math.abs(formBox!.x + formBox!.width / 2 - 683)).toBeLessThan(2);
  const inputBox = await page.getByLabel("Email address", { exact: true }).boundingBox();
  expect(Math.abs(inputBox!.y - box!.y)).toBeLessThan(2);
  expect(Math.abs(inputBox!.height - box!.height)).toBeLessThan(2);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".hero-mail-scene")).toHaveAttribute("data-paused", "true");
  await expect(page.getByRole("button", { name: /Replay crew|Pause characters|Resume characters|Reduced motion enabled/ })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("waitlist-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 320, height: 740 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.screenshot({ path: test.info().outputPath("waitlist-mobile.png"), fullPage: true });
  await page.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(page.locator(".mailroom-companions").first()).toBeVisible();
});

test("keyboard users can correct a rejected collapsed referral", async ({ page }) => {
  await page.route("**/api/waitlist", route => route.fulfill({
    status: 400, json: { field: "referralSource", message: "Check your referral code." },
  }));
  await page.goto("/waitlisted");
  await page.locator("#email").fill("keyboard@example.com");
  await page.locator("#consent").check();
  const trigger = page.getByRole("button", { name: /Have a referral/ });
  await trigger.press("Enter");
  const code = page.locator("#referralSource");
  await expect(code).toBeFocused();
  await code.fill("ABC");
  await page.locator(".referral-back").press("Enter");
  await expect(trigger).toBeFocused();
  await page.locator(".waitlist-submit").press("Enter");
  await expect(code).toBeFocused();
  await expect(code).toHaveAccessibleDescription("Check your referral code.");
  await expect(page.locator("#consent")).not.toHaveAttribute("aria-describedby", "signup-result");
  await code.fill("DEF");
  await expect(page.locator("#signup-result")).toBeEmpty();
});

test("referral code view supports Back and preserves signup details", async ({ page }) => {
  await page.goto("/waitlisted");
  const email = `referral-${Date.now()}@example.com`;
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel(/I agree to receive/).check();
  await page.getByRole("button", { name: /Have a referral/ }).click();
  await page.getByLabel(/Referral code/).fill("FRIEND123");
  await page.getByRole("button", { name: /Back/ }).click();
  await expect(page.getByLabel("Email address", { exact: true })).toHaveValue(email);
  await expect(page.getByLabel(/I agree to receive/)).toBeChecked();
  await page.getByRole("button", { name: /Have a referral/ }).click();
  await expect(page.getByLabel(/Referral code/)).toHaveValue("FRIEND123");
  const posted = page.waitForRequest(request => request.url().endsWith("/api/waitlist") && request.method() === "POST");
  await page.getByRole("button", { name: "Join waitlist", exact: true }).click();
  expect((await posted).postDataJSON()).toMatchObject({ email, referralSource: "FRIEND123", consent: true });
  await expect(page.locator("main").getByRole("status")).toContainText("You're on the list.");
});

test("admin controls release without exposing unfinished tools", async ({ page, context, request }) => {
  await page.goto("/admin");
  await page.getByLabel("Admin token").fill("playwright-admin-32-characters-not-real");
  await page.getByRole("button", { name: "Open administration" }).click();
  await expect(page.getByRole("heading", { name: "KnockMail administration" })).toBeVisible();
  await page.getByLabel("Visitor experience").selectOption("public");
  await page.getByRole("button", { name: "Save release mode" }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("Release mode saved");
  const visitor = await context.newPage();
  await visitor.goto("/");
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(/Find emails\.\s*Open doors\./);
  await expect(visitor.getByRole("button", { name: "Join waitlist", exact: true })).toHaveCount(0);
  expect((await request.post("/api/waitlist", { headers: { origin: "http://localhost:3100" }, data: { email: "closed@example.com", consent: true } })).status()).toBe(503);
  await page.getByLabel("Visitor experience").selectOption("maintenance");
  await page.getByRole("button", { name: "Save release mode" }).click();
  await expect(page.getByText("Current mode: maintenance", { exact: false })).toBeVisible();
  await page.getByLabel("Visitor experience").selectOption("waitlist");
  await page.getByRole("button", { name: "Save release mode" }).click();
  await expect(page.getByText("Current mode: waitlist", { exact: false })).toBeVisible();
  await visitor.goto("/");
  await expect(visitor).toHaveURL(/\/waitlisted$/);
  await expect(visitor.getByRole("button", { name: "Join waitlist", exact: true })).toBeVisible();
});

test("composition at six viewport sizes in both themes", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const sizes = [[1920, 1080], [1440, 900], [1366, 768], [768, 1024], [390, 844], [320, 740]];
  for (const theme of ["light", "dark"]) {
    await page.addInitScript(value => localStorage.setItem("theme", value), theme);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.goto("/waitlisted");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Find emails\.\s*Open doors\./);
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator(".hero-mail-scene .fcf-ready")).toHaveCount(2);
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const button = await page.getByRole("button", { name: "Join waitlist", exact: true }).boundingBox();
      if (width >= 1366) expect(button!.y + button!.height).toBeLessThan(height);
      await page.screenshot({ path: test.info().outputPath(`waitlist-${theme}-${width}.png`), fullPage: true, animations: "disabled" });
    }
  }
  expect(errors).toEqual([]);
});

test("cinematic mail scene settles and keyboard interaction replays it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/waitlisted");
  const scene = page.locator(".hero-mail-scene");
  const canvas = scene.locator("canvas").first();
  await expect(canvas).toBeVisible();
  await canvas.evaluate(node => node.setAttribute("data-lifecycle-check", "original"));
  await expect(scene).toHaveAttribute("data-phase", "settled", { timeout: 6000 });
  await expect(scene).toHaveAttribute("data-paused", "true", { timeout: 6000 });
  await expect(scene.locator("canvas[data-lifecycle-check=original]")).toHaveCount(1);
  await page.getByRole("button", { name: "Animate sender mail agent" }).press("Enter");
  await expect(scene).toHaveAttribute("data-phase", /idle|searching|sending/);
  await expect(scene).toHaveAttribute("data-phase", "receiving", { timeout: 3500 });
  await expect(scene).toHaveAttribute("data-phase", "settled", { timeout: 2500 });
  await expect(scene.locator("canvas[data-lifecycle-check=original]")).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(scene).toHaveAttribute("data-paused", "true");
  await expect(page.getByRole("button", { name: "Animate sender mail agent" })).toBeDisabled();
  await expect(scene.locator("canvas[data-lifecycle-check=original]")).toHaveCount(1);
  const restore = await canvas.evaluateHandle(node => {
    const gl = (node as HTMLCanvasElement).getContext("webgl2");
    const extension = gl?.getExtension("WEBGL_lose_context");
    if (!extension) throw new Error("WebGL context-loss extension unavailable");
    extension.loseContext();
    return () => extension.restoreContext();
  });
  await expect(scene.locator(".hero-critter-fallback").first()).toBeVisible();
  await restore.evaluate(restoreContext => restoreContext());
  await expect(scene.locator(".hero-critter-fallback").first()).toBeHidden();
  await expect(scene.locator("canvas[data-lifecycle-check=original]")).toHaveCount(1);
  await restore.dispose();
});

test("waitlist stays usable when WebGL is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (this: HTMLCanvasElement, type: string, ...options: unknown[]) {
        if (type === "webgl" || type === "webgl2") return null;
        return Reflect.apply(getContext, this, [type, ...options]);
      },
    });
  });
  await page.route("**/api/waitlist", route => route.fulfill({ status: 200, json: { message: "Your signup is recorded." } }));
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/waitlisted");
  await expect(page.locator(".hero-critter")).toHaveCount(2);
  await expect(page.locator(".hero-critter-fallback").first()).toBeVisible();
  await expect(page.locator(".hero-critter-fallback").last()).toBeVisible();
  await expect(page.locator(".hero-mail-scene canvas")).toHaveCount(0);
  await page.locator("#email").fill("fallback@example.com");
  await page.locator("#consent").check();
  await page.getByRole("button", { name: "Join waitlist", exact: true }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("You're on the list.");
  await page.screenshot({ path: test.info().outputPath("waitlist-no-webgl.png"), fullPage: true });
});
