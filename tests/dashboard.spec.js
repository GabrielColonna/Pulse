const { test, expect } = require("@playwright/test");

const categoryModel = {
  income: [
    { name: "Income", subcategories: [{ name: "", keywords: [] }] }
  ],
  expense: [
    { name: "Expenses", subcategories: [{ name: "Bills", keywords: [] }] }
  ]
};

async function mockDashboardApi(page, { needsOnboarding, trips = [] }) {
  let onboardingRequired = needsOnboarding;
  const today = new Date();
  let transactions = [{
    id: "tx-1",
    description: "Test groceries",
    amount: 25,
    date: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
    type: "expense",
    parentCategory: "Expenses",
    category: "Bills",
    createdAt: 1
  }];

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    let body;
    let status = 200;

    if (url.pathname === "/api/me") {
      body = {
        displayName: "Test User",
        isAdmin: false,
        needsOnboarding: onboardingRequired
      };
    } else if (url.pathname === "/api/login") {
      body = { displayName: "Test User" };
    } else if (url.pathname === "/api/category-model" && method === "GET") {
      body = categoryModel;
    } else if (url.pathname === "/api/category-model" && method === "PUT") {
      onboardingRequired = false;
      body = JSON.parse(request.postData() || "{}").model;
    } else if (url.pathname === "/api/trips") {
      body = trips;
    } else if (url.pathname === "/api/transactions/search" && method === "GET") {
      body = transactions;
    } else if (url.pathname === "/api/transactions" && method === "GET") {
      body = transactions;
    } else if (url.pathname === "/api/transactions" && method === "POST") {
      const payload = JSON.parse(request.postData() || "{}");
      body = { id: `tx-${transactions.length + 1}`, ...payload };
      transactions.unshift(body);
    } else if (url.pathname.startsWith("/api/transactions/")) {
      const id = url.pathname.split("/").pop();
      if (method === "PUT") {
        const transaction = transactions.find((item) => item.id === id);
        if (transaction) {
          Object.assign(transaction, JSON.parse(request.postData() || "{}"));
          body = transaction;
        } else {
          status = 404;
          body = { error: "Transaction Not Found" };
        }
      } else if (method === "DELETE") {
        transactions = transactions.filter((item) => item.id !== id);
        body = { ok: true };
      }
    } else {
      body = {};
    }

    await route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body)
    });
  });
}

async function unlockPrivacyGate(page, { needsOnboarding }) {
  const digits = page.locator(".privacy-pin-digit");
  if (await digits.count() === 0) {
    await expect(page.locator(needsOnboarding ? "#onboardingScreen" : ".app-shell")).toBeVisible();
    return;
  }
  await digits.nth(0).fill("0");
  await digits.nth(1).fill("3");
  await digits.nth(2).fill("0");
  await digits.nth(3).fill("7");
  await expect(page.locator("#privacyGate")).toBeHidden();
  await expect(page.locator(".app-shell")).toBeVisible();
}

test("onboarding enforces income before expenses and hides mobile navigation", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: true });

  const nav = page.locator("#mobileBottomNav");
  await expect(page.locator("#onboardingScreen")).toBeVisible();
  await expect(page.locator("[data-onboarding-type='income']")).toBeEnabled();
  await expect(page.locator("[data-onboarding-type='expense']")).toBeDisabled();
  await expect(page.locator("#finishOnboardingSetupButton")).toHaveText("Next: Expenses");
  await expect(nav).toHaveClass(/is-hidden/);

  await page.locator("[data-onboarding-sub-name='0:0']").fill("");
  await page.locator("#finishOnboardingSetupButton").click();
  await expect(page.locator("#onboardingSetupMessage")).toContainText("Add a name");
  await expect(page.locator("[data-onboarding-sub-name='0:0']")).toBeFocused();

  await page.locator("[data-onboarding-sub-name='0:0']").fill("Salary");
  await page.locator("#finishOnboardingSetupButton").click();
  await expect(page.locator("[data-onboarding-type='expense']")).toBeEnabled();
  await expect(page.locator("#onboardingScreenStep")).toHaveText("Expense setup");
  await expect(page.locator("#finishOnboardingSetupButton")).toHaveText("Save & Enter Pulse");

  await page.locator("#finishOnboardingSetupButton").click();
  await expect(page.locator("#dashboardTour")).toBeVisible();
  await expect(nav).toHaveClass(/is-hidden/);
  await page.locator("#dashboardTourSkipButton").click();
  await expect(nav).not.toHaveClass(/is-hidden/);
});

test("mobile Quick Add hides the bottom navigation and restores it on close", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  const nav = page.locator("#mobileBottomNav");
  await expect(nav).toBeVisible();
  await expect(page.locator("#mobileHomeButton")).toHaveClass(/is-active/);
  const highlight = await nav.evaluate((element) => ({
    left: Number.parseFloat(element.style.getPropertyValue("--mobile-active-left")),
    width: Number.parseFloat(element.style.getPropertyValue("--mobile-active-width"))
  }));
  expect(highlight.left).toBeGreaterThanOrEqual(0);
  expect(highlight.width).toBeGreaterThan(0);
  await page.locator("#mobileQuickAddButton").click();
  await expect(page.locator(".app-shell")).toHaveClass(/quick-add-open/);
  await expect(nav).toHaveClass(/is-hidden/);
  await page.locator("#closeQuickAddButton").click();
  await expect(page.locator(".app-shell")).not.toHaveClass(/quick-add-open/);
  await expect(nav).not.toHaveClass(/is-hidden/);
});

test("mobile yearly insights label metrics, divide them, and expand spending details", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });
  await page.locator("#mobileInsightsButton").click();

  const insights = page.locator("#mobilePageView");
  await expect(insights.locator(".mobile-hero-card p")).toHaveText("NET");
  await expect(insights.locator(".mobile-insight-standard-stats")).not.toContainText("Year");
  await expect(insights.locator(".mobile-insight-stats")).toContainText("Avg. expense");
  const secondaryMetricsStyle = await insights.locator(".mobile-insight-stats").evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      borderTopStyle: style.borderTopStyle,
      backgroundImage: style.backgroundImage
    };
  });
  expect(secondaryMetricsStyle.borderTopStyle).toBe("solid");
  expect(secondaryMetricsStyle.backgroundImage).toBe("none");

  await insights.locator(".mobile-insight-group > summary").click();
  const hierarchy = await insights.evaluate((element) => {
    const category = getComputedStyle(element.querySelector(".mobile-insight-group > summary > span"));
    const subcategory = getComputedStyle(element.querySelector(".mobile-insight-subcategory summary > div > strong"));
    return {
      categorySize: Number.parseFloat(category.fontSize),
      categoryWeight: Number.parseInt(category.fontWeight, 10),
      subcategorySize: Number.parseFloat(subcategory.fontSize),
      subcategoryWeight: Number.parseInt(subcategory.fontWeight, 10)
    };
  });
  expect(hierarchy.categorySize).toBeGreaterThan(hierarchy.subcategorySize);
  expect(hierarchy.categoryWeight).toBeGreaterThan(hierarchy.subcategoryWeight);
  const headerBackgrounds = await insights.evaluate((element) => ({
    category: getComputedStyle(element.querySelector(".mobile-insight-group > summary")).backgroundColor,
    subcategory: getComputedStyle(element.querySelector(".mobile-insight-subcategory summary")).backgroundColor
  }));
  expect(headerBackgrounds.category).not.toBe(headerBackgrounds.subcategory);
  await insights.locator(".mobile-insight-subcategory summary").click();
  await expect(insights.locator(".mobile-merchant-row")).toContainText("Test groceries");
});

test("Quick Add amount shifts digits around a fixed decimal", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  const amount = page.locator("#amount");
  await expect(amount).toHaveValue("0.00");
  await amount.fill("");
  await amount.pressSequentially("8430");
  await expect(amount).toHaveValue("84.30");
});

test("mobile Quick Add shows validation beside the form", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  await page.locator("#mobileQuickAddButton").click();
  await page.locator("#description").fill("Test transaction");
  await page.locator("#amount").fill("0.00");
  await page.locator("#submitButton").click();

  await expect(page.locator("#formMessage")).toHaveText("Amount Must Be Greater Than 0.");
  await expect(page.locator("#formMessage")).toHaveClass(/status-error/);
  await expect(page.locator("#importMessage")).toBeHidden();
});

test("mobile recent transactions can open an existing transaction for editing", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  await page.locator("[data-mobile-action='edit-transaction']").click();
  await expect(page.locator(".app-shell")).toHaveClass(/quick-add-open/);
  await expect(page.locator("#submitButton")).toHaveText("Update Transaction");
  await expect(page.locator("#description")).toHaveValue("Test groceries");
  await expect(page.locator("#amount")).toHaveValue("25.00");
});

test("mobile recent transactions can open the active month calendar", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const recentTransactions = page.locator(".mobile-page-card").filter({ has: page.getByRole("heading", { name: "Recent transactions" }) });
  await recentTransactions.getByRole("button", { name: "Show all" }).click();
  await expect(page.locator(".mobile-page-kicker")).toHaveText("Calendar");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator(".mobile-calendar-day")).toContainText("Test groceries");
});

test("mobile recent transactions can be deleted", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  await page.locator("[data-mobile-action='delete-transaction']").click();
  await expect(page.locator("#appDialogTitle")).toHaveText("Delete Transaction");
  await page.locator("#appDialogConfirmButton").click();
  await expect(page.locator(".mobile-transaction-row")).toHaveCount(0);

  const status = page.locator("#importMessage");
  await expect(status).toHaveText("Transaction Deleted.");
  await expect(status).toHaveCSS("position", "fixed");
  const [statusBounds, navBounds] = await Promise.all([
    status.boundingBox(),
    page.locator("#mobileBottomNav").boundingBox()
  ]);
  expect(statusBounds.y + statusBounds.height).toBeLessThan(navBounds.y);
  await expect(status).toBeHidden({ timeout: 5000 });
});

test("mobile status toast fits above navigation on a compact screen", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  await page.locator("[data-mobile-action='delete-transaction']").click();
  await expect(page.locator("#appDialogTitle")).toHaveText("Delete Transaction");
  await page.locator("#appDialogConfirmButton").click();

  const status = page.locator("#importMessage");
  await expect(status).toHaveText("Transaction Deleted.");
  const [statusBounds, navBounds] = await Promise.all([
    status.boundingBox(),
    page.locator("#mobileBottomNav").boundingBox()
  ]);
  expect(statusBounds.x).toBeGreaterThanOrEqual(0);
  expect(statusBounds.x + statusBounds.width).toBeLessThanOrEqual(320);
  expect(statusBounds.y + statusBounds.height).toBeLessThan(navBounds.y);
});

test("mobile calendar opens the monthly log for searching that month", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  await page.locator("#mobileCalendarButton").click();
  await page.locator("[data-mobile-action='month-log']").click();
  await expect(page.locator("#monthLogModal")).toBeVisible();
  const transactionActions = page.locator(".mobile-transaction-actions");
  const editBounds = await transactionActions.locator("[data-mobile-action='edit-transaction']").boundingBox();
  const deleteBounds = await transactionActions.locator("[data-mobile-action='delete-transaction']").boundingBox();
  expect(editBounds.y).toBe(deleteBounds.y);
  expect(deleteBounds.x).toBeGreaterThan(editBounds.x);
  await page.locator("#monthLogFilterDetails summary").click();
  await page.locator("#monthLogSearch").fill("Test groceries");
  await expect(page.locator("#monthLogBody tr")).toContainText("Test groceries");
  await expect(page.locator("#monthLogSubtitle")).toContainText("Transactions For");
});

test("month log can assign selected transactions to a trip and show trip analytics", async ({ page }) => {
  await mockDashboardApi(page, {
    needsOnboarding: false,
    trips: [{ id: "trip-1", name: "Coast Weekend" }]
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  await page.locator("#mobileCalendarButton").click();
  await page.locator("[data-mobile-action='month-log']").click();
  await page.locator("#monthLogSelectionModeButton").evaluate((button) => button.click());
  await expect(page.locator("#monthLogSelectedCount")).toHaveText("0 of 1 transactions selected");
  await expect(page.locator("#monthLogAssignTripButton")).toBeDisabled();
  await page.locator("[data-log-select-id='tx-1']").check();
  await expect(page.locator("#monthLogSelectedCount")).toHaveText("1 of 1 transactions selected");
  await page.locator("#monthLogTripSelect").selectOption("trip-1");
  await expect(page.locator("#monthLogAssignTripButton")).toBeEnabled();
  await page.locator("#monthLogAssignTripButton").click();
  await expect(page.locator(".mobile-trip-badge")).toContainText("Coast Weekend");

  await page.locator("#closeMonthLogButton").click();
  await page.locator("#mobileSettingsButton").click();
  await page.locator("[data-mobile-action='settings-travel']").click();
  await page.locator("[data-mobile-action='trip-summary']").click();
  await expect(page.locator("#tripSummaryModal")).toBeVisible();
  await expect(page.locator("#tripSummaryTripFilter")).toHaveValue("");
  await expect(page.locator("#tripSummaryTotals")).not.toContainText("Spending by month");
  await expect(page.locator("#tripSummaryTotals")).not.toContainText("Average expense");
  await page.locator("#tripSummaryTripFilter").selectOption("trip-1");
  await expect(page.locator("#tripSummaryTotals")).toContainText("Total spending");
  await expect(page.locator("#tripSummaryTotals")).not.toContainText("Total income");
  await expect(page.locator("#tripSummaryTotals")).not.toContainText("Net trip cost");
  await expect(page.locator("#tripSummaryTotals")).toContainText("Spending by category");
  await expect(page.locator("#tripSummaryTotals")).toContainText("Bills");
  const tripCards = page.locator("#tripSummaryTotals .trip-summary-kpis article");
  await expect(tripCards).toHaveCount(2);
  const cardBounds = await tripCards.evaluateAll((cards) => cards.map((card) => {
    const rect = card.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  }));
  expect(cardBounds[0].y).toBe(cardBounds[1].y);
  expect(Math.abs(cardBounds[0].width - cardBounds[1].width)).toBeLessThan(1);
});

test("mobile transaction search modal fits results and supports edit and delete", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 390, height: 667 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  await page.locator("#mobilePageView [data-mobile-action='search']").click();
  const modal = page.locator("#globalSearchModal .modal-card");
  await expect(modal).toBeVisible();
  const bounds = await modal.boundingBox();
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(667);
  const searchInputBounds = await page.locator("#globalSearchInput").boundingBox();
  const sortBounds = await page.locator("#globalSearchSortFilter").boundingBox();
  const searchButtonBounds = await page.locator("#runGlobalSearchButton").boundingBox();
  expect(searchInputBounds.width).toBeGreaterThan(0);
  expect(searchButtonBounds.x + searchButtonBounds.width).toBeLessThanOrEqual(searchInputBounds.x);
  expect(searchButtonBounds.y).toBe(searchInputBounds.y);
  expect(searchButtonBounds.height).toBe(searchInputBounds.height);
  expect(sortBounds.y).toBeGreaterThanOrEqual(searchInputBounds.y + searchInputBounds.height);
  expect(searchButtonBounds.x + searchButtonBounds.width).toBeLessThanOrEqual(bounds.x + bounds.width);
  await page.locator("#globalSearchInput").fill("Test groceries");
  await page.locator("#runGlobalSearchButton").click();
  const actions = page.locator("#globalSearchBody .global-search-actions");
  await expect(actions).toBeVisible();
  const editBounds = await actions.locator("[data-action='edit']").boundingBox();
  const deleteBounds = await actions.locator("[data-action='delete']").boundingBox();
  expect(editBounds.y).toBe(deleteBounds.y);
  expect(deleteBounds.x).toBeGreaterThan(editBounds.x);
  await expect(page.locator("#globalSearchModal th").last()).toHaveText("");
  await actions.locator("[data-action='delete']").click();
  await page.locator("#appDialogConfirmButton").click();
  await expect(page.locator("#globalSearchBody .global-search-actions")).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 568 });
  const compactModalBounds = await modal.boundingBox();
  const compactInputBounds = await page.locator("#globalSearchInput").boundingBox();
  const compactSortBounds = await page.locator("#globalSearchSortFilter").boundingBox();
  const compactButtonBounds = await page.locator("#runGlobalSearchButton").boundingBox();
  expect(compactModalBounds.x).toBeGreaterThanOrEqual(0);
  expect(compactModalBounds.x + compactModalBounds.width).toBeLessThanOrEqual(320);
  expect(compactModalBounds.y + compactModalBounds.height).toBeLessThanOrEqual(568);
  expect(compactButtonBounds.x + compactButtonBounds.width).toBeLessThanOrEqual(compactInputBounds.x);
  expect(compactButtonBounds.y).toBe(compactInputBounds.y);
  expect(compactSortBounds.y).toBeGreaterThanOrEqual(compactInputBounds.y + compactInputBounds.height);
});

test("month log filters start collapsed and selection actions stay hidden on mobile", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 390, height: 667 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  await page.locator("#mobileCalendarButton").click();
  await page.locator("[data-mobile-action='month-log']").click();
  const selectionButton = page.locator("#monthLogSelectionModeButton");
  await expect(selectionButton).toBeHidden();
  const filterSummaryBounds = await page.locator("#monthLogFilterDetails summary").boundingBox();
  const closeButtonBounds = await page.locator("#closeMonthLogButton").boundingBox();
  const modalBounds = await page.locator("#monthLogModal .modal-card").boundingBox();
  await expect(page.locator("#monthLogFilterDetails")).toHaveJSProperty("open", false);
  expect(filterSummaryBounds.x).toBeGreaterThanOrEqual(modalBounds.x);
  expect(filterSummaryBounds.x + filterSummaryBounds.width).toBeLessThanOrEqual(modalBounds.x + modalBounds.width);
  expect(closeButtonBounds.x + closeButtonBounds.width).toBeLessThanOrEqual(modalBounds.x + modalBounds.width);
  await page.setViewportSize({ width: 320, height: 568 });
  const monthModalBounds = await page.locator("#monthLogModal .modal-card").boundingBox();
  const compactSummaryBounds = await page.locator("#monthLogFilterDetails summary").boundingBox();
  const compactCloseBounds = await page.locator("#closeMonthLogButton").boundingBox();
  await expect(selectionButton).toBeHidden();
  expect(compactSummaryBounds.x).toBeGreaterThanOrEqual(monthModalBounds.x);
  expect(compactSummaryBounds.x + compactSummaryBounds.width).toBeLessThanOrEqual(monthModalBounds.x + monthModalBounds.width);
  expect(compactCloseBounds.x + compactCloseBounds.width).toBeLessThanOrEqual(monthModalBounds.x + monthModalBounds.width);
  const bulkActions = page.locator("#monthLogBulkActions");
  await expect(bulkActions).toBeHidden();
  const monthFilterBounds = await page.locator("#monthLogFilterDetails .log-filter-field").evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.x, right: rect.right };
    })
  );
  for (const field of monthFilterBounds) {
    expect(field.x).toBeGreaterThanOrEqual(monthModalBounds.x);
    expect(field.right).toBeLessThanOrEqual(monthModalBounds.x + monthModalBounds.width);
  }
  await page.locator("#monthLogFilterDetails summary").click();
  await expect(page.locator("#monthLogFilterDetails")).toHaveJSProperty("open", true);
});

test("trip picklists preserve trip creation order", async ({ page }) => {
  await mockDashboardApi(page, {
    needsOnboarding: false,
    trips: [
      { id: "trip-older", name: "Zulu Adventure", createdAt: 1 },
      { id: "trip-newer", name: "Alpha Weekend", createdAt: 2 }
    ]
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });

  expect(await page.locator("#tripSelect option").allTextContents()).toEqual([
    "No Trip",
    "Zulu Adventure",
    "Alpha Weekend"
  ]);
  await page.locator("#mobileCalendarButton").click();
  await page.locator("[data-mobile-action='month-log']").click();
  expect(await page.locator("#monthLogTripSelect option").allTextContents()).toEqual([
    "Choose a trip",
    "Remove Trip",
    "Zulu Adventure",
    "Alpha Weekend"
  ]);
});

test("mobile user profile fits the screen with readable PIN fields", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 390, height: 667 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });
  await page.locator("#mobileProfileButton").click();

  const modal = page.locator("#userProfileModal .modal-card");
  await expect(modal).toBeVisible();
  const modalBounds = await modal.boundingBox();
  expect(modalBounds.x).toBeGreaterThanOrEqual(0);
  expect(modalBounds.y).toBeGreaterThanOrEqual(0);
  expect(modalBounds.x + modalBounds.width).toBeLessThanOrEqual(390);
  expect(modalBounds.y + modalBounds.height).toBeLessThanOrEqual(667);

  const fields = page.locator("#userProfileModal .log-filter-field");
  const fieldBounds = await fields.evaluateAll((elements) => elements.map((element) => {
    const rect = element.getBoundingClientRect();
    return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom };
  }));
  expect(fieldBounds).toHaveLength(3);
  for (const field of fieldBounds) {
    expect(field.x).toBeGreaterThanOrEqual(modalBounds.x);
    expect(field.right).toBeLessThanOrEqual(modalBounds.x + modalBounds.width);
    expect(field.y).toBeGreaterThanOrEqual(modalBounds.y);
    expect(field.bottom).toBeLessThanOrEqual(modalBounds.y + modalBounds.height);
  }
  await expect(page.locator("#openOnboardingFromProfileButton")).toBeVisible();
  await expect(page.locator("#saveUserProfilePinButton")).toBeVisible();

  await page.setViewportSize({ width: 320, height: 568 });
  const compactModalBounds = await modal.boundingBox();
  expect(compactModalBounds.x).toBeGreaterThanOrEqual(0);
  expect(compactModalBounds.y).toBeGreaterThanOrEqual(0);
  expect(compactModalBounds.x + compactModalBounds.width).toBeLessThanOrEqual(320);
  expect(compactModalBounds.y + compactModalBounds.height).toBeLessThanOrEqual(568);
  await expect(page.locator("#openOnboardingFromProfileButton")).toBeVisible();
  await expect(page.locator("#saveUserProfilePinButton")).toBeVisible();
});

test("mobile Quick Add stays centered, compact, and resets after Add & New", async ({ page }) => {
  await mockDashboardApi(page, { needsOnboarding: false });
  await page.setViewportSize({ width: 390, height: 667 });
  await page.goto("/dashboard");
  await unlockPrivacyGate(page, { needsOnboarding: false });
  await page.locator("#mobileQuickAddButton").click();

  const card = page.locator(".app-shell.quick-add-open .widget-card");
  const viewport = page.viewportSize();
  await expect.poll(async () => {
    const bounds = await card.boundingBox();
    return Math.abs(bounds.y + bounds.height / 2 - viewport.height / 2);
  }).toBeLessThan(30);
  await expect(card).toHaveJSProperty("scrollHeight", await card.evaluate((element) => element.clientHeight));
  const optionalSummary = page.locator(".optional-fields-accordion > summary");
  const summaryFontSize = await optionalSummary.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  const labelFontSize = await page.locator("#entryForm > label").first().evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  expect(summaryFontSize).toBeLessThanOrEqual(labelFontSize);
  const tripSummary = page.locator(".trip-accordion > summary");
  const recurrenceSummary = page.locator(".recurrence-accordion > summary");
  const nestedFieldLabel = page.locator(".trip-accordion-field").first();
  for (const element of [tripSummary, recurrenceSummary, nestedFieldLabel]) {
    const fontSize = await element.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    expect(fontSize).toBeLessThanOrEqual(labelFontSize);
  }

  await optionalSummary.click();
  await tripSummary.click();
  await expect(page.locator("#tripSelect")).toBeVisible();
  const expandedBounds = await card.boundingBox();
  expect(expandedBounds.y).toBeGreaterThanOrEqual(0);
  expect(expandedBounds.y + expandedBounds.height).toBeLessThanOrEqual(viewport.height);
  await expect(card).toHaveJSProperty("scrollHeight", await card.evaluate((element) => element.clientHeight));

  await page.locator("#description").fill("Quick add test");
  await page.locator("#amount").fill("25.00");
  await page.locator("#addAndNewButton").click();
  await expect(page.locator(".app-shell")).toHaveClass(/quick-add-open/);
  await expect(page.locator("#description")).toHaveValue("");
  await expect(page.locator(".optional-fields-accordion")).toHaveJSProperty("open", false);
  const resetBounds = await card.boundingBox();
  expect(resetBounds.y).toBeGreaterThanOrEqual(0);
  expect(resetBounds.y + resetBounds.height).toBeLessThanOrEqual(viewport.height);

  await page.setViewportSize({ width: 320, height: 568 });
  const compactSummaryFontSize = await optionalSummary.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  const compactLabelFontSize = await page.locator("#entryForm > label").first().evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  expect(compactSummaryFontSize).toBeLessThanOrEqual(compactLabelFontSize);
  for (const element of [tripSummary, recurrenceSummary, nestedFieldLabel]) {
    const fontSize = await element.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    expect(fontSize).toBeLessThanOrEqual(compactLabelFontSize);
  }
  await optionalSummary.click();
  await tripSummary.click();
  const compactBounds = await card.boundingBox();
  expect(compactBounds.y).toBeGreaterThanOrEqual(0);
  expect(compactBounds.y + compactBounds.height).toBeLessThanOrEqual(568);
  await expect(card).toHaveJSProperty("scrollHeight", await card.evaluate((element) => element.clientHeight));
});

test("mobile login keeps the PIN form visible without scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 667 });
  await page.goto("/login.html");

  const pin = page.locator("#loginPinDigit1");
  await expect(pin).toBeVisible();
  const bounds = await pin.boundingBox();
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(667);
  await expect(page.locator(".login-intro-copy")).toBeHidden();
});
