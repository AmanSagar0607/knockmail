import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium, expect } from "@playwright/test";

const origin = "http://localhost:3000";
const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: "reduce" });
const page = await context.newPage();
page.setDefaultTimeout(20_000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
mkdirSync(".auth-test-results", { recursive: true });
try {
  for (const theme of ["light", "dark"]) {
    await page.addInitScript(value => localStorage.setItem("theme", value), theme);
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      const response = await page.goto(origin);
      assert.equal(response.status(), 200);
      await expect(page).toHaveURL(origin + "/");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Job hunters, go straight to the recruiter.");
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));
      await expect(page.locator(".home-letters canvas[data-ready]")).toHaveCount(3);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.screenshot({ path: ".auth-test-results/home-" + theme + "-" + width + ".png", fullPage: true, animations: "disabled" });
    }
  }
  await page.getByRole("link", { name: "How it works" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: /A little research\.\s*A better introduction\./ })).toBeInViewport();
  await page.getByRole("link", { name: "Open email finder", exact: true }).first().click();
  await page.waitForURL(url => url.pathname === "/login" && url.searchParams.get("next") === "/email-finder");
  assert.deepEqual(errors, []);
  console.log("PASS public hero, three rendered envelope stacks, eight viewport/theme combinations, keyboard anchor and protected finder CTA");
  const fallback = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 320, height: 900 } });
  await fallback.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind, ...args) { return kind === "webgl" || kind === "webgl2" ? null : get.call(this, kind, ...args); };
  });
  const staticPage = await fallback.newPage();
  await staticPage.goto(origin);
  await expect(staticPage.locator(".home-letters .mail-paper")).toHaveCount(3);
  for (const sheet of await staticPage.locator(".home-letters .mail-paper").all()) await expect(sheet).toBeVisible();
  assert.equal(await staticPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await staticPage.screenshot({ path: ".auth-test-results/home-no-webgl-320.png", fullPage: true, animations: "disabled" });
  await staticPage.getByRole("link", { name: "Open email finder", exact: true }).first().click();
  await staticPage.waitForURL(url => url.pathname === "/login");
  console.log("PASS static paper fallback and login navigation without WebGL");

  await fallback.close();
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 820 }, reducedMotion: "no-preference" });
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(origin);
    const track = page.locator(".sort-track[data-sorting]");
    await expect(track).toBeVisible();
    const seek = fraction => track.evaluate((root, t) => {
      const stage = root.firstElementChild;
      const start = scrollY + root.getBoundingClientRect().top - parseFloat(getComputedStyle(stage).top);
      scrollTo({ top: start + t * (root.offsetHeight - stage.offsetHeight), behavior: "instant" });
    }, fraction);
    const marks = track.locator(".sort-sheet .mail-postmark");
    await expect(marks.first()).toHaveCSS("opacity", "0");
    await seek(.48);
    await expect(marks.nth(5)).toHaveCSS("opacity", "1");
    await expect(marks.nth(7)).toHaveCSS("opacity", "0");
    await expect(track.locator(".sort-skip")).toBeInViewport();
    const first = await track.locator(".sort-sheet").first().boundingBox();
    const second = await track.locator(".sort-sheet").nth(1).boundingBox();
    assert.ok(Math.abs(first.x - second.x) > width * .1);
    await seek(1);
    await expect(track.locator(".sort-flight")).toBeHidden();
    await seek(0);
    await expect(marks.first()).toHaveCSS("opacity", "0");
    await track.locator(".sort-skip").press("Enter");
    const letter = track.getByRole("button", { name: /Open letter 01/ });
    await expect(letter).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(letter).toHaveAttribute("aria-pressed", "true");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(track).toHaveCount(0);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("PASS desktop and mobile scroll sorting, postmarks, reverse, keyboard skip, opening and motion changes");
} finally { await browser.close(); }
