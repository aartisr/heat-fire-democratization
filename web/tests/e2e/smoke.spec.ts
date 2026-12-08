import { expect, test } from "@playwright/test";

function scenarioPreviewFixture(cityId: string, budgetUsd: number, planningMode = "best_under_budget") {
  const cityName = cityId === "new-york-city" ? "New York City" : "Boston";
  return {
    id: `preview-${cityId}-${budgetUsd}-${planningMode}`,
    label: `${cityName} $${budgetUsd.toLocaleString()} planning preview`,
    cityId,
    planningMode,
    budgetUsd,
    estimatedCostUsd: null,
    heatReductionC: null,
    equityScore: null,
    confidence: null,
    summary: "Read-only planning preview.",
    recommendedActions: [],
    allocationSummary: { totalAllocatedBudgetUsd: 0, unallocatedBudgetUsd: budgetUsd, allocationCoveragePct: 0, allocationMethod: "test" },
    evidenceSummary: { verifiedUnitCostCount: 0, rankingOnlyCount: 0, benchmarkOnlyCount: 0, readinessLabel: "Preview", explanation: "Test fixture" },
    benchmarkSummary: { wholeCityBenchmarkUsd: 1_000_000, budgetGapUsd: 1_000_000 - budgetUsd, budgetCoveragePct: budgetUsd / 1_000_000, benchmarkLabel: "Test", explanation: "Test fixture" },
    exhaustiveEstimateSummary: { available: false, estimatedCostUsd: null, fundedCostUsd: null, remainingGapUsd: null, coveragePct: null, costableActions: 0, methodology: "Test fixture" },
  };
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/cities", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        cities: [
          {
            id: "boston",
            name: "Boston",
            region: "Northeast US",
            population: "675k",
            status: "Ready",
            baselineTempC: 33.8,
            canopyCoverage: "27%",
            planningCostMultiplier: 1,
            description: "Bundled demo city",
          },
        ],
      }),
    });
  });

  await page.route("**/api/v1/runs**", async (route) => {
    if (route.request().method() === "POST") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "run-boston-001",
          cityId: "boston",
          scenario: "Baseline heat atlas",
          status: "queued",
          progress: 0,
          updatedAt: new Date().toISOString(),
          outputs: ["boston-analysis-summary.json"],
          summary: "Queued",
          outputArtifactIds: [],
          logs: [],
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });

  await page.route("**/api/v1/scenarios**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });

  await page.route("**/api/v1/city-experiences", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        {
          cityId: "boston",
          cityName: "Boston",
          bundled: true,
          summary: "Bundled Boston",
          readinessLabel: "Ready",
          defaultRunScenario: "Baseline heat atlas",
          defaultPackageId: "boston-research",
          studyGuideArtifactId: null,
          exportArtifactIds: [],
          runSeedArtifactIds: [],
          starterScenarios: [],
          studyCards: [],
          spectralAvailable: true,
          availablePackageIds: ["boston-research"],
        },
      ]),
    });
  });

  await page.route("**/api/v1/cities/**/experience", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        cityId: "boston",
        cityName: "Boston",
        bundled: true,
        summary: "Bundled Boston",
        readinessLabel: "Ready",
        defaultRunScenario: "Baseline heat atlas",
        defaultPackageId: "boston-research",
        studyGuideArtifactId: null,
        exportArtifactIds: [],
        runSeedArtifactIds: [],
        starterScenarios: [],
        studyCards: [],
        spectralAvailable: true,
        availablePackageIds: ["boston-research"],
      }),
    });
  });

  await page.route("**/api/v1/cost-sources", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });

  await page.route("**/api/v1/cities/**", async (route) => {
    const url = route.request().url();
    if (/\/api\/v1\/cities\/[^/]+$/.test(url)) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "boston",
          name: "Boston",
          region: "Northeast US",
          population: "675k",
          status: "Ready",
          baselineTempC: 33.8,
          canopyCoverage: "27%",
          planningCostMultiplier: 1,
          description: "Bundled demo city",
        }),
      });
      return;
    }
    if (url.includes("/spectral")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          cityId: "boston",
          summary: "Spectral data available",
          cheegerFeatureCount: 4,
          coolingZoneCount: 3,
          cheegerHighlights: [],
          coolingHighlights: [],
          artifactPaths: [],
        }),
      });
      return;
    }
    if (url.includes("/map")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          cityId: "boston",
          cityName: "Boston",
          viewBox: { minLng: -71.3, minLat: 42.2, maxLng: -70.9, maxLat: 42.45 },
          boundary: [],
          heatZones: [],
          accessZones: [],
          legend: [],
          highlights: [],
          artifactPaths: [],
          thermalSources: [],
          liveThermalAdapter: {
            status: "planned",
            headline: "planned",
            detail: "planned",
            providerTargets: [],
            activeSourceCount: 0,
            autoRefreshEnabled: false,
            autoRefreshAvailable: false,
            usingBackupData: false,
            backupAvailable: false,
          },
          truthMode: {
            headline: "h",
            interpretationStatus: "estimated",
            methodology: "m",
            caution: "c",
            notes: [],
          },
          layerProvenance: [],
          narrative: "n",
        }),
      });
      return;
    }
    if (url.includes("/live-thermal")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          status: "planned",
          headline: "planned",
          detail: "planned",
          providerTargets: [],
          activeSourceCount: 0,
          autoRefreshEnabled: false,
          autoRefreshAvailable: false,
          usingBackupData: false,
          backupAvailable: false,
        }),
      });
      return;
    }
    if (url.includes("/readiness")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          cityId: "boston",
          cityName: "Boston",
          bundled: true,
          readinessLabel: "Ready",
          narrative: "Ready",
          checks: [],
        }),
      });
      return;
    }
    if (url.includes("/benchmarks")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          cityId: "boston",
          cityName: "Boston",
          headline: "Benchmark snapshot",
          cases: [],
        }),
      });
      return;
    }
    if (url.includes("/planner-validation")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          cityId: "boston",
          cityName: "Boston",
          valid: true,
          errors: [],
          warnings: [],
          checks: [
            {
              id: "cost-sources",
              label: "Cost source registry",
              status: "ready",
              detail: "All required cost-source fields are populated.",
            },
          ],
        }),
      });
      return;
    }
    if (url.includes("/trust-audit")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          cityId: "boston",
          cityName: "Boston",
          generatedAt: new Date().toISOString(),
          summary: "ok",
          benchmarkProtocol: [],
          reproducibilityManifest: [],
          provenanceAudit: [],
          notes: [],
        }),
      });
      return;
    }
    if (url.includes("/data-registration")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          cityId: "boston",
          thermalInputsRegistered: true,
          artifactBundleRegistered: true,
          bottleneckOverlayRegistered: true,
          coolingOverlayRegistered: true,
          thermalInputsPath: null,
          artifactBundlePath: null,
          bottleneckOverlayPath: null,
          coolingOverlayPath: null,
          verifiedPaths: {},
          contentValid: {},
          contentLabels: {},
        }),
      });
      return;
    }
    await route.continue();
  });

  await page.route("**/api/v1/interventions", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });

  await page.route("**/api/v1/robustness/lab", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        title: "lab",
        summary: "lab",
        pValues: [],
        baselinePercolation: [],
        interventionPercolation: [],
        lambda2Baseline: 0,
        lambda2Intervention: 0,
        phiBaseline: 0,
        phiIntervention: 0,
        reliabilityBaseline: 0,
        reliabilityIntervention: 0,
        notes: [],
      }),
    });
  });

  await page.route("**/api/v1/auth/session", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        userId: "u-admin",
        displayName: "Demo Admin",
        authEnforced: false,
        activeWorkspaceId: "default",
        memberships: [
          { id: "default", role: "admin" },
          { id: "boston-lab", role: "editor" },
        ],
      }),
    });
  });

  await page.route("**/api/v1/workspaces", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        { id: "default", role: "admin" },
        { id: "boston-lab", role: "editor" },
      ]),
    });
  });
});

test("home page renders and navigates to cities", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Make heat visible. Make action possible." })).toBeVisible();

  await page.getByRole("link", { name: "Explore cities" }).click();
  await expect(page).toHaveURL(/\/cities$/);
  await expect(page.getByText("Onboard a city")).toBeVisible();
});

test("working manuscript offers three usable downloads on desktop and phone", async ({ page }) => {
  await page.goto("/");
  const journal = page.getByRole("region", { name: "The Right to Question the Map" });
  await expect(journal.getByText("Working manuscript · not peer reviewed")).toBeVisible();
  for (const extension of ["pdf", "docx", "md"]) {
    const link = journal.locator(`a[href="/journal/urban-heat-democratization.${extension}"]`);
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("download", new RegExp(`\\.${extension}$`));
    const response = await page.request.get(`/journal/urban-heat-democratization.${extension}`);
    expect(response.ok()).toBe(true);
    expect((await response.body()).length).toBeGreaterThan(10_000);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(journal.getByRole("link", { name: /Download Word/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("landing page keeps its primary path usable on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Make heat visible. Make action possible." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Explore cities" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start guided journey", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("guided journey shows the next stop and remembers only pages actually opened", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const journey = page.getByRole("navigation", { name: "Guided journey" });
  await expect(journey.getByText("0 of 5 visited")).toBeVisible();
  await expect(journey.getByLabel("Innovation in action")).toContainText("From evidence to action, in one path");
  await page.getByRole("link", { name: "Start guided journey" }).click();
  await expect(page).toHaveURL(/\/modes$/);
  await expect(journey.getByText("1 of 5 visited")).toBeVisible();
  await expect(journey.getByLabel("Innovation in action")).toContainText("A path shaped by your question");
  await journey.getByRole("link", { name: /Next: Explore a city/ }).click();
  await expect(page).toHaveURL(/\/cities$/);
  await expect(journey.getByText("2 of 5 visited")).toBeVisible();
  await expect(journey.getByLabel("Innovation in action")).toContainText("Evidence before the map");
  await page.goto("/");
  await expect(journey.getByText("2 of 5 visited")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("city Read and Audit views reflow without page-level overflow on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/cities/boston");

  const experience = page.getByRole("navigation", { name: "Boston evidence experience" });
  await expect(experience.getByRole("link", { name: /Read/ })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Start with the evidence." })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await experience.getByRole("link", { name: /Audit/ }).click();
  await expect(page).toHaveURL(/\/cities\/boston\?view=audit/);
  await expect(page.getByRole("heading", { name: "What supports the Boston story?" })).toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("secondary workflow navigation stays available on demand", async ({ page }) => {
  await page.goto("/");
  const expandButton = page.getByRole("button", { name: "Expand menu" });
  if (await expandButton.isVisible()) {
    await expandButton.click();
  }
  await page.getByText("Continue your workflow", { exact: true }).click();
  await expect(page.getByRole("link", { name: "Exports" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Run history" })).toBeVisible();
});

test("five persona journeys persist mode and route guidance", async ({ page }) => {
  const modeCases = [
    { label: "Educator", expectedNextRoute: "/cities" },
    { label: "Student", expectedNextRoute: "/cities" },
    { label: "Planner", expectedNextRoute: "/cities" },
    { label: "Researcher", expectedNextRoute: "/exports" },
    { label: "Community advocate", expectedNextRoute: "/scenarios" },
  ] as const;

  for (const modeCase of modeCases) {
    await page.goto("/modes");
    await page.locator(".modes-option").filter({ hasText: modeCase.label }).click();
    await expect(page).toHaveURL(/\/modes$/);
    const modeCard = page.locator(".modes-selection");
    const matchingRoute = modeCase.expectedNextRoute === "/cities" ? /Explore cities|Inspect (a )?city|Browse cities/i
      : modeCase.expectedNextRoute === "/exports" ? /Review exports|Download artifacts|Download exports/i
        : /Try scenarios|Open scenarios|Review scenarios/i;
    await modeCard.locator("details.persona-more-options summary").click();
    await modeCard.getByRole("link", { name: matchingRoute }).first().click();
    await expect(page).toHaveURL(new RegExp(`${modeCase.expectedNextRoute}$`));

    const storedMode = await page.evaluate(() => window.localStorage.getItem("uhd.active-persona-mode"));
    expect(storedMode).toBeTruthy();
  }
});

test("scenario defaults change with active persona mode", async ({ page }) => {
  await page.goto("/modes");
  await page.locator(".modes-option").filter({ hasText: "Researcher" }).click();
  await page.goto("/scenarios");
  await expect(page).toHaveURL(/\/scenarios$/);
  await expect(page.getByLabel("Budget USD")).toHaveValue("500000");
  await expect(page.getByLabel("Planning mode")).toHaveValue("evidence_first");

  await page.goto("/modes");
  await page.locator(".modes-option").filter({ hasText: "Community advocate" }).click();
  await page.goto("/scenarios");
  await expect(page.getByLabel("Budget USD")).toHaveValue("200000");
  await expect(page.getByLabel("Planning mode")).toHaveValue("benchmark_share");
});

test("optional evidence failures stay contextual and do not create global error toasts", async ({ page }) => {
  await page.unroute("**/api/v1/cost-sources");
  await page.route("**/api/v1/cost-sources", async (route) => {
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Cost evidence is temporarily unavailable" }),
    });
  });

  await page.goto("/scenarios");
  await page.getByText("Show advanced evidence and audit details", { exact: true }).click();
  await expect(page.getByText("Cost-source notes are temporarily unavailable.")).toBeVisible();
  await expect(page.locator(".app-toast-error")).toHaveCount(0);
});

test("a completed request from the previous city cannot revert a newer city selection", async ({ page }) => {
  await page.unroute("**/api/v1/cities");
  await page.route("**/api/v1/cities", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        cities: [
          { id: "boston", name: "Boston", region: "Northeast US", population: "675k", status: "Ready", bundled: true, baselineTempC: 33.8, canopyCoverage: "27%", planningCostMultiplier: 1, description: "Boston" },
          { id: "new-york-city", name: "New York City", region: "Northeast US", population: "8.8M", status: "Ready", bundled: true, baselineTempC: 34.2, canopyCoverage: "22%", planningCostMultiplier: 1, description: "New York City" },
        ],
      }),
    });
  });

  await page.unroute("**/api/v1/scenarios**");
  let bostonPreviewCount = 0;
  let resolveStaleGeneration!: () => void;
  const staleGenerationCompleted = new Promise<void>((resolve) => { resolveStaleGeneration = resolve; });
  await page.route("**/api/v1/scenarios**", async (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.endsWith("/v1/scenarios/preview")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
      return;
    }
    const cityId = url.searchParams.get("city_id") ?? "boston";
    const budgetUsd = Number(url.searchParams.get("budget_usd") ?? "120000");
    const planningMode = url.searchParams.get("planning_mode") ?? "best_under_budget";
    if (cityId === "boston") {
      bostonPreviewCount += 1;
      if (bostonPreviewCount > 1) await new Promise((resolve) => setTimeout(resolve, 700));
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(scenarioPreviewFixture(cityId, budgetUsd, planningMode)),
    });
    if (cityId === "boston" && bostonPreviewCount > 1) resolveStaleGeneration();
  });

  await page.goto("/scenarios");
  const citySelector = page.locator(".scenario-city-scope select");
  await expect(citySelector).toHaveValue("boston");
  await expect.poll(() => bostonPreviewCount).toBe(1);
  await page.getByRole("button", { name: "Generate what-if" }).evaluate((button: HTMLButtonElement) => button.click());
  await expect(page.locator("#scenario-generator").getByRole("button", { name: "Generating..." })).toBeDisabled();
  await citySelector.selectOption("new-york-city");
  await staleGenerationCompleted;

  await expect(citySelector).toHaveValue("new-york-city");
  await expect(page.getByRole("button", { name: "Load New York City map" })).toBeVisible();
  await expect(page.getByText(/Generated Boston/)).toHaveCount(0);
});

test("what-if generator accepts its displayed budget and sends it to the API", async ({ page }) => {
  await page.goto("/scenarios");
  const budget = page.getByLabel("Budget USD");
  await budget.fill("0");
  await page.getByRole("button", { name: "Clear session and regenerate" }).click();
  await expect(page.getByText("Enter a whole-dollar budget of at least $1.")).toBeVisible();

  await budget.fill("250000");
  await expect(budget).toHaveValue("250000");
  expect(await budget.evaluate((element: HTMLInputElement) => element.checkValidity())).toBe(true);

  const [request] = await Promise.all([
    page.waitForRequest((request) => {
      const url = new URL(request.url());
      return url.pathname.endsWith("/v1/scenarios/preview")
        && url.searchParams.get("budget_usd") === "250000"
        && request.method() === "GET";
    }),
    page.getByRole("button", { name: "Generate what-if" }).click(),
  ]);
  expect(new URL(request.url()).searchParams.get("budget_usd")).toBe("250000");
});

test("placed cooling actions keep their illustrations and names when dragged or resized", async ({ page }) => {
  await page.goto("/mitigation-lab");
  const picker = page.getByRole("toolbar", { name: "Quick intervention picker" });
  const canvas = page.locator(".mitigation-canvas-shell canvas");
  await picker.getByRole("button", { name: /Tree canopy/ }).click();
  await canvas.click({ position: { x: 150, y: 150 } });

  const marker = page.locator(".mitigation-placement-marker");
  await expect(marker).toHaveCount(1);
  await expect(marker.locator("svg")).toBeVisible();
  await expect(marker.locator(".mitigation-placement-label")).toHaveText("Tree canopy");

  const before = await marker.getAttribute("style");
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(bounds!.x + 150, bounds!.y + 150);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + 230, bounds!.y + 180, { steps: 5 });
  await page.mouse.up();
  expect(await marker.getAttribute("style")).not.toBe(before);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(marker.locator("svg")).toBeVisible();
});

test("planner persona can complete the city-detail journey", async ({ page }) => {
  await page.goto("/modes");
  await page.locator(".modes-option").filter({ hasText: "City planner" }).click();
  const modeCard = page.locator(".modes-selection");
  await modeCard.locator("details.persona-more-options summary").click();
  await modeCard.getByRole("link", { name: /Inspect city layers/i }).first().click();
  await expect(page).toHaveURL(/\/cities$/);

  await page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Boston" }) }).getByRole("link", { name: "Open city" }).click();
  await expect(page).toHaveURL(/\/cities\/boston$/);
  await expect(page.getByRole("heading", { name: "Start with the evidence." })).toBeVisible();
  await expect(page.getByRole("button", { name: "See where heat needs attention" })).toBeVisible();
  await expect(page.getByText("Planning readiness and data requirements")).toBeVisible();
  await page.getByText("More ways to work with this city").click();
  await expect(page.getByRole("button", { name: "Queue a baseline run" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByText("City Atlas")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open scenarios for this city" })).toBeVisible();
});

test("the brand mark and name return to the overview", async ({ page }) => {
  await page.goto("/cities/boston");
  const homeLink = page.getByRole("link", { name: "Urban Heat Democratization home" });
  await expect(homeLink).toBeVisible();
  await homeLink.click();
  await expect(page).toHaveURL(/\/$/);
});

test("city evidence experience preserves guided reading, audit, and shareable views", async ({ page }) => {
  await page.goto("/cities/boston");

  const experience = page.getByRole("navigation", { name: "Boston evidence experience" });
  await expect(experience.getByRole("link", { name: /Read/ })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Start with the evidence." })).toBeVisible();
  await page.getByRole("button", { name: "2. Signal" }).click();
  await expect(page.getByRole("heading", { name: /What does the current study indicate\?|How will a future city signal be explained\?/ })).toBeVisible();
  await page.getByText("Meaning and important limit").click();
  await expect(page.getByText("A derived priority is not a diagnosis of harm, a temperature measurement, or an automatic policy recommendation.")).toBeVisible();

  await experience.getByRole("link", { name: /Explore/ }).click();
  await expect(page).toHaveURL(/\/cities\/boston\?view=explore/);

  await experience.getByRole("link", { name: /Audit/ }).click();
  await expect(page).toHaveURL(/\/cities\/boston\?view=audit/);
  await expect(page.getByRole("heading", { name: "What supports the Boston story?" })).toBeVisible();
});
