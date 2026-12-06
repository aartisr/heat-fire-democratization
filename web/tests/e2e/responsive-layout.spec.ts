import { expect, test } from "@playwright/test";

const responsiveRoutes = [
  "/", "/modes", "/cities", "/cities/boston", "/cities/new-york-city",
  "/cities/chicago", "/cities/los-angeles", "/cities/houston",
  "/scenarios?cityId=boston", "/exports", "/runs",
  "/runs/responsive-contract-probe", "/robustness", "/mitigation-lab",
  "/address-plan", "/contact", "/solution-suite",
] as const;

test.describe("all-screen responsive contract", () => {
  // Render one route at a time per device. Parallel high-DPI canvases can
  // exhaust a CI worker's GPU process and create false page-hang failures.
  test.describe.configure({ mode: "serial" });

  for (const route of responsiveRoutes) {
    test(`keeps ${route} inside the viewport`, async ({ page }) => {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("#root")).toBeVisible();
      await expect(page.locator(".app-shell")).toBeVisible();

      const metrics = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
      }));

      expect(metrics.documentWidth, `${route} document overflow`).toBeLessThanOrEqual(metrics.viewport + 1);
      expect(metrics.bodyWidth, `${route} body overflow`).toBeLessThanOrEqual(metrics.viewport + 1);
    });
  }

  test("keeps shared navigation operable without overlap", async ({ page }) => {
    await page.goto("/modes", { waitUntil: "domcontentloaded" });
    const shell = page.locator(".app-shell");
    const box = await shell.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);

    if (page.viewportSize()!.width <= 720) {
      await expect(page.locator(".app-mobile-nav")).toBeVisible();
      await expect(page.locator(".app-sidebar > .app-nav")).toBeHidden();
    }

    const journeyLinks = page.locator(".guided-journey-step a");
    for (let index = 0; index < await journeyLinks.count(); index += 1) {
      const linkBox = await journeyLinks.nth(index).boundingBox();
      expect.soft(linkBox?.height ?? 0, `journey target ${index + 1}`).toBeGreaterThanOrEqual(44);
    }
  });
});
