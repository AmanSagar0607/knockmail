import { expect, test } from "@playwright/test";

for (const width of [320, 1366]) {
  test(`privacy navigation and missing page recovery at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const theme = width === 320 ? "dark" : "light";
    await page.addInitScript(value => localStorage.setItem("theme", value), theme);
    if (width === 320) {
      await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
          value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
            if (type.startsWith("webgl")) return null;
            return Reflect.apply(original, this, [type, ...args]);
          },
        });
      });
    }

    for (const path of ["missing-page", "privacy"]) {
      const response = await page.goto("/" + path);
      expect(response?.status()).toBe(path === "privacy" ? 200 : 404);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));
      await expect(page.locator(".mailroom-companions")).toBeVisible();
      await expect(page.locator(".mailroom-companions")).toHaveAttribute("data-paused", "true");
      if (width === 320) await expect(page.locator(".mailroom-fallback")).toBeVisible();
      await expect(page.getByText(/Loading privacy contact/)).toHaveCount(0);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, image => {
          image.loading = "eager";
          return image.decode();
        }));
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: test.info().outputPath(`${path}-${width}.png`), fullPage: true });
    }

    const links = page.locator('main a[href^="#"]');
    expect(await links.count()).toBeGreaterThanOrEqual(3);
    for (const link of await links.all()) {
      const hash = await link.getAttribute("href");
      await link.press("Enter");
      await expect.poll(() => new URL(page.url()).hash).toBe(hash);
      await expect(page.locator(hash!)).toBeInViewport();
    }
    await page.goto("/missing-page");
    await page.locator('main a[href="/"]').first().click();
    await expect(page).toHaveURL(/\/waitlisted$/);
  });
}
