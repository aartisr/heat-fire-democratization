import { expect, test } from "@playwright/test";

test("live backend: thermal-only city opens directly on released evidence", async ({ page }) => {
  test.skip(!process.env.E2E_LIVE_BACKEND, "Set E2E_LIVE_BACKEND=1 to run against a live backend");

  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/cities/bengaluru?view=explore", { waitUntil: "domcontentloaded" });

  const loadAtlas = page.getByRole("button", { name: "Show the city atlas" });
  if (await loadAtlas.isVisible()) {
    const responsePromise = page.waitForResponse(
      (response) => response.url().includes("/api/v1/cities/bengaluru/map"),
      { timeout: 30_000 },
    );
    await loadAtlas.click();
    expect((await responsePromise).ok()).toBeTruthy();
  }

  await expect(page.getByText("Bengaluru observed thermal atlas")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "What does the evidence show?" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Where is help needed?" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "What could improve it?" })).toBeDisabled();
  await expect(page.locator(".maplibre-stage canvas")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Map data is not available for this city yet.")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
