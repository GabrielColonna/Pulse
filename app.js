const DEFAULT_CATEGORY_MODEL = {
  income: [
    {
      name: "Income",
      subcategories: [
        { name: "Salary", keywords: ["paycheck", "salary"] },
        { name: "Gambling", keywords: ["gamble", "casino", "fliff", "underdog", "hard rock", "prize picks", "prizepicks"] },
        { name: "Reselling", keywords: ["resell", "marketplace", "ebay", "jersey", "stockx"] },
        { name: "Financial Aid", keywords: ["financial aid", "grant", "scholarship", "fafsa"] },
        { name: "Other Income", keywords: ["bonus", "refund", "reimbursement", "cashback"] }
      ]
    }
  ],
  expense: [
    {
      name: "Personal",
      subcategories: [
        { name: "Entertainment / Activities", keywords: ["entertainment", "movie", "netflix", "amc", "top golf", "miami heat", "poker", "tequila", "drinks", "heat tickets"] },
        { name: "Food", keywords: ["chipotle", "cfa", "shake shack", "mcd", "mcdonalds", "flanigans", "pubsub", "burger king", "bk", "rcg vending"] },
        { name: "Haircut", keywords: ["haircut", "barber", "salon"] },
        { name: "Soccer", keywords: ["soccer", "stadio", "fut5ive", "futbol", "la redonda", "ags"] },
        { name: "Gaming", keywords: ["psn", "playstation", "gaming", "sony", "marvel rivals", "nba2k", "steam"] },
        { name: "Shopping", keywords: ["shopping", "amazon", "clothes", "amz", "zara", "souvenir"] },
        { name: "Other", keywords: ["other", "misc"] }
      ]
    },
    {
      name: "Expenses",
      subcategories: [
        { name: "Memberships", keywords: ["membership", "subscription", "gym", "icloud", "planet fitness", "coursera", "microsoft 365", "pf monthly", "annual fee"] },
        { name: "Car Payments", keywords: ["car payment", "auto loan", "pay off car"] },
        { name: "Insurance", keywords: ["insurance", "geico"] },
        { name: "Necessities", keywords: ["doctor", "dentist", "dental", "medicine", "medication", "prescription", "pharmacy", "glasses", "contacts", "vision", "optometrist", "clinic", "hospital", "urgent care", "copay", "therapy", "health"] },
        { name: "Groceries", keywords: ["grocery", "walmart", "costco", "aldi", "target", "publix", "trader joe", "walgreens", "xeela"] },
        { name: "Investments", keywords: ["investment", "stock", "crypto", "savings", "wealthfront", "xrp"] },
        { name: "Losses", keywords: ["loss", "chargeback", "parking ticket", "parking citation"] }
      ]
    },
    {
      name: "Car",
      subcategories: [
        { name: "Gas", keywords: ["gas", "fuel", "shell", "chevron"] },
        { name: "Oil Changes", keywords: ["oil change", "tire kingdom"] },
        { name: "Repairs", keywords: ["repair", "maintenance", "mechanic", "car tow", "tow", "brake", "registration renewal"] },
        { name: "Tolls", keywords: ["toll", "tolls"] },
        { name: "Parking", keywords: ["parking"] },
        { name: "Other Car", keywords: ["registration", "dmv"] }
      ]
    },
    {
      name: "Travel",
      subcategories: [
        { name: "Hotel", keywords: ["hotel", "airbnb", "bnb", "hostel"] },
        { name: "Flights", keywords: ["flight", "airfare", "spirit", "checked bag", "seatbid", "flight to", "san fran flights"] },
        { name: "Transportation", keywords: ["lyft", "uber"] },
        { name: "Activities", keywords: ["activity"] }
      ]
    },
    {
      name: "Girlfriend",
      subcategories: [
        { name: "Gifts", keywords: ["flowers", "vday", "valentines"] },
        { name: "Dates", keywords: ["date night", "olive garden", "divieto", "north italia", "wood one ramen"] },
        { name: "Other", keywords: ["gabby", "publix stuff"] }
      ]
    }
  ]
};

let CATEGORY_MODEL = JSON.parse(JSON.stringify(DEFAULT_CATEGORY_MODEL));

const CHART_COLORS = ["#b400ff", "#ff2bd6", "#35ff86", "#ff4766", "#7f5cff", "#00f0ff"];
const SAVINGS_GOAL_STORAGE_KEY = "pulse.savingsGoal";
const PRIVACY_GATE_ENABLED = true;
const API_BASE = normalizeApiBase(window.__PULSE_API_BASE__ || "");
const DEBUG_TRANSACTION_LOAD = true;

function logTransactionLoad(message, details) {
  if (!DEBUG_TRANSACTION_LOAD) {
    return;
  }

  if (details !== undefined) {
    console.log(`[Pulse Debug] ${message}`, details);
    return;
  }

  console.log(`[Pulse Debug] ${message}`);
}

function normalizeApiBase(rawBase) {
  const base = String(rawBase || "").trim();
  if (!base) {
    return "";
  }

  return base.endsWith("/") ? base.slice(0, -1) : base;
}

function buildApiUrl(pathname) {
  const path = String(pathname || "");
  if (/^https?:\/\//i.test(path) || !API_BASE) {
    return path;
  }

  return path.startsWith("/") ? `${API_BASE}${path}` : `${API_BASE}/${path}`;
}

function apiFetch(pathname, options) {
  return fetch(buildApiUrl(pathname), { credentials: "include", ...options });
}

const state = {
  transactions: [],
  trips: [],
  editingId: null,
  currentUser: {
    displayName: "",
    isAdmin: false,
    needsOnboarding: false
  },
  monthOffset: 0,
  insightsYearOffset: 0,
  monthLogSelectionMode: false,
  monthLogFiltersOpen: false,
  monthLogSelectedIds: new Set(),
  monthLogTripId: "__choose__",
  savingsGoal: {
    name: "",
    targetAmount: 0,
    bufferMonths: 2
  },
  tripSummaryFilter: {
    trip: ""
  },
  globalSearch: {
    query: "",
    results: [],
    hasSearched: false,
    isSearching: false,
    sortBy: "date-desc"
  },
  importPreview: null,
  monthLogFilters: {
    query: "",
    type: "all",
    parent: "all",
    subcategory: "all",
    sortBy: "date-desc"
  },
  charts: {
    expenseCategory: null
  }
};

let formMessageTimeoutId = null;
let importMessageTimeoutId = null;
let appDialogResolver = null;
let appDialogMode = "confirm";
let hasInitializedDashboard = false;
let isPrivacyUnlocking = false;
let keepQuickAddOpenAfterSubmit = false;
const settingsState = {
  type: "expense",
  parentName: "",
  subcategoryName: "",
  draftModel: null
};

const mobileNavMediaQuery = window.matchMedia("(max-width: 640px)");
const focusableOverlaySelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])"
].join(",");

const els = {
  privacyGate: document.getElementById("privacyGate"),
  loadingScreen: document.getElementById("loadingScreen"),
  privacyPinInput: document.getElementById("privacyPinInput"),
  privacyPinDigits: Array.from(document.querySelectorAll(".privacy-pin-digit")),
  privacyUnlockButton: document.getElementById("privacyUnlockButton"),
  privacyError: document.getElementById("privacyError"),
  appShell: document.querySelector(".app-shell"),
  currentUserGreeting: document.getElementById("currentUserGreeting"),
  logoutButton: document.getElementById("logoutButton"),
  sidebarToggleButton: document.getElementById("sidebarToggleButton"),
  mobileNavToggleButton: document.getElementById("mobileNavToggleButton"),
  openQuickAddButton: document.getElementById("openQuickAddButton"),
  mobileProfileButton: document.getElementById("mobileProfileButton"),
  mobileHomeButton: document.getElementById("mobileHomeButton"),
  mobileInsightsButton: document.getElementById("mobileInsightsButton"),
  mobileQuickAddButton: document.getElementById("mobileQuickAddButton"),
  mobileCalendarButton: document.getElementById("mobileCalendarButton"),
  mobileSettingsButton: document.getElementById("mobileSettingsButton"),
  mobileBottomNav: document.getElementById("mobileBottomNav"),
  mobilePageView: document.getElementById("mobilePageView"),
  closeQuickAddButton: document.getElementById("closeQuickAddButton"),
  workspaceTools: document.querySelector(".workspace-tools"),
  openUserProfileButton: document.getElementById("openUserProfileButton"),
  userProfileModal: document.getElementById("userProfileModal"),
  closeUserProfileButton: document.getElementById("closeUserProfileButton"),
  userProfileDisplayName: document.getElementById("userProfileDisplayName"),
  userProfileCurrentPin: document.getElementById("userProfileCurrentPin"),
  userProfileNewPin: document.getElementById("userProfileNewPin"),
  userProfileConfirmPin: document.getElementById("userProfileConfirmPin"),
  saveUserProfilePinButton: document.getElementById("saveUserProfilePinButton"),
  openOnboardingFromProfileButton: document.getElementById("openOnboardingFromProfileButton"),
  userProfileMessage: document.getElementById("userProfileMessage"),
  openUserManagementButton: document.getElementById("openUserManagementButton"),
  userManagementModal: document.getElementById("userManagementModal"),
  closeUserManagementButton: document.getElementById("closeUserManagementButton"),
  userManagementBody: document.getElementById("userManagementBody"),
  newUserDisplayName: document.getElementById("newUserDisplayName"),
  newUserPin: document.getElementById("newUserPin"),
  createUserButton: document.getElementById("createUserButton"),
  userManagementMessage: document.getElementById("userManagementMessage"),
  openSettingsButton: document.getElementById("openSettingsButton"),
  settingsModal: document.getElementById("settingsModal"),
  closeSettingsButton: document.getElementById("closeSettingsButton"),
  settingsTypeSelect: document.getElementById("settingsTypeSelect"),
  settingsParentSelect: document.getElementById("settingsParentSelect"),
  settingsSubcategorySelect: document.getElementById("settingsSubcategorySelect"),
  addParentButton: document.getElementById("addParentButton"),
  renameParentButton: document.getElementById("renameParentButton"),
  deleteParentButton: document.getElementById("deleteParentButton"),
  addSubcategoryButton: document.getElementById("addSubcategoryButton"),
  renameSubcategoryButton: document.getElementById("renameSubcategoryButton"),
  deleteSubcategoryButton: document.getElementById("deleteSubcategoryButton"),
  newKeywordInput: document.getElementById("newKeywordInput"),
  addKeywordButton: document.getElementById("addKeywordButton"),
  settingsKeywordsList: document.getElementById("settingsKeywordsList"),
  settingsModelTableBody: document.getElementById("settingsModelTableBody"),
  saveCategoryModelButton: document.getElementById("saveCategoryModelButton"),
  resetCategoryModelButton: document.getElementById("resetCategoryModelButton"),
  onboardingScreen: document.getElementById("onboardingScreen"),
  onboardingScreenStep: document.getElementById("onboardingScreenStep"),
  onboardingBuilder: document.getElementById("onboardingBuilder"),
  onboardingSetupStatus: document.getElementById("onboardingSetupStatus"),
  onboardingSetupMessage: document.getElementById("onboardingSetupMessage"),
  addOnboardingParentButton: document.getElementById("addOnboardingParentButton"),
  finishOnboardingSetupButton: document.getElementById("finishOnboardingSetupButton"),
  dashboardTour: document.getElementById("dashboardTour"),
  dashboardTourStepLabel: document.getElementById("dashboardTourStepLabel"),
  dashboardTourContent: document.getElementById("dashboardTourContent"),
  dashboardTourSkipButton: document.getElementById("dashboardTourSkipButton"),
  dashboardTourNextButton: document.getElementById("dashboardTourNextButton"),
  form: document.getElementById("entryForm"),
  description: document.getElementById("description"),
  amount: document.getElementById("amount"),
  entryDate: document.getElementById("entryDate"),
  entryType: document.getElementById("entryType"),
  parentCategorySelect: document.getElementById("parentCategorySelect"),
  subcategorySelect: document.getElementById("subcategorySelect"),
  tripAccordion: document.querySelector(".trip-accordion"),
  recurrenceAccordion: document.querySelector(".recurrence-accordion"),
  tripSelect: document.getElementById("tripSelect"),
  recurrenceFrequency: document.getElementById("recurrenceFrequency"),
  recurrenceCount: document.getElementById("recurrenceCount"),
  openSavingsButton: document.getElementById("openSavingsButton"),
  openGlobalSearchButton: document.getElementById("openGlobalSearchButton"),
  createTripButton: document.getElementById("createTripButton"),
  openTripSummaryButton: document.getElementById("openTripSummaryButton"),
  openManageTripsButton: document.getElementById("openManageTripsButton"),
  submitButton: document.getElementById("submitButton"),
  addAndNewButton: document.getElementById("addAndNewButton"),
  cancelEditButton: document.getElementById("cancelEditButton"),
  formMessage: document.getElementById("formMessage"),
  balanceValue: document.getElementById("balanceValue"),
  incomeValue: document.getElementById("incomeValue"),
  expenseValue: document.getElementById("expenseValue"),
  savingsRateValue: document.getElementById("savingsRateValue"),
  yearNetValue: document.getElementById("yearNetValue"),
  yearIncomeValue: document.getElementById("yearIncomeValue"),
  yearSpendingValue: document.getElementById("yearSpendingValue"),
  yearSavingsRateValue: document.getElementById("yearSavingsRateValue"),
  expenseCategoryChart: document.getElementById("expenseCategoryChart"),
  recentEntries: document.getElementById("recentEntries"),
  parentTotalsGrid: document.getElementById("parentTotalsGrid"),
  prevMonthButton: document.getElementById("prevMonthButton"),
  nextMonthButton: document.getElementById("nextMonthButton"),
  activeMonthLabel: document.getElementById("activeMonthLabel"),
  monthSpendingValue: document.getElementById("monthSpendingValue"),
  monthNetValue: document.getElementById("monthNetValue"),
  netMetricCard: document.getElementById("netMetricCard"),
  openMonthLogButton: document.getElementById("openMonthLogButton"),
  monthLogModal: document.getElementById("monthLogModal"),
  closeMonthLogButton: document.getElementById("closeMonthLogButton"),
  monthLogSelectionModeButton: document.getElementById("monthLogSelectionModeButton"),
  monthLogFilterDetails: document.getElementById("monthLogFilterDetails"),
  monthLogBulkActions: document.getElementById("monthLogBulkActions"),
  monthLogSelectedCount: document.getElementById("monthLogSelectedCount"),
  monthLogSelectAllButton: document.getElementById("monthLogSelectAllButton"),
  monthLogDeselectAllButton: document.getElementById("monthLogDeselectAllButton"),
  monthLogTripSelect: document.getElementById("monthLogTripSelect"),
  monthLogAssignTripButton: document.getElementById("monthLogAssignTripButton"),
  monthLogDeleteSelectedButton: document.getElementById("monthLogDeleteSelectedButton"),
  monthLogSelectHeader: document.getElementById("monthLogSelectHeader"),
  monthLogSubtitle: document.getElementById("monthLogSubtitle"),
  monthLogBody: document.getElementById("monthLogBody"),
  monthLogTotals: document.getElementById("monthLogTotals"),
  monthLogSearch: document.getElementById("monthLogSearch"),
  monthLogTypeFilter: document.getElementById("monthLogTypeFilter"),
  monthLogParentFilter: document.getElementById("monthLogParentFilter"),
  monthLogSubcategoryFilter: document.getElementById("monthLogSubcategoryFilter"),
  monthLogSortFilter: document.getElementById("monthLogSortFilter"),
  tripSummaryModal: document.getElementById("tripSummaryModal"),
  closeTripSummaryButton: document.getElementById("closeTripSummaryButton"),
  tripSummaryTripFilter: document.getElementById("tripSummaryTripFilter"),
  tripSummarySubtitle: document.getElementById("tripSummarySubtitle"),
  tripSummaryBody: document.getElementById("tripSummaryBody"),
  tripSummaryTotals: document.getElementById("tripSummaryTotals"),
  globalSearchModal: document.getElementById("globalSearchModal"),
  closeGlobalSearchButton: document.getElementById("closeGlobalSearchButton"),
  globalSearchInput: document.getElementById("globalSearchInput"),
  globalSearchSortFilter: document.getElementById("globalSearchSortFilter"),
  runGlobalSearchButton: document.getElementById("runGlobalSearchButton"),
  globalSearchSubtitle: document.getElementById("globalSearchSubtitle"),
  globalSearchBody: document.getElementById("globalSearchBody"),
  globalSearchTotals: document.getElementById("globalSearchTotals"),
  manageTripsModal: document.getElementById("manageTripsModal"),
  closeManageTripsButton: document.getElementById("closeManageTripsButton"),
  manageTripsBody: document.getElementById("manageTripsBody"),
  importPreviewModal: document.getElementById("importPreviewModal"),
  closeImportPreviewButton: document.getElementById("closeImportPreviewButton"),
  cancelImportPreviewButton: document.getElementById("cancelImportPreviewButton"),
  confirmImportButton: document.getElementById("confirmImportButton"),
  importPreviewSubtitle: document.getElementById("importPreviewSubtitle"),
  importPreviewSummary: document.getElementById("importPreviewSummary"),
  importPreviewBody: document.getElementById("importPreviewBody"),
  importMapDate: document.getElementById("importMapDate"),
  importMapDescription: document.getElementById("importMapDescription"),
  importMapAmount: document.getElementById("importMapAmount"),
  importMapType: document.getElementById("importMapType"),
  importMapParentCategory: document.getElementById("importMapParentCategory"),
  importMapCategory: document.getElementById("importMapCategory"),
  importMapTrip: document.getElementById("importMapTrip"),
  importSkipDuplicates: document.getElementById("importSkipDuplicates"),
  appDialogModal: document.getElementById("appDialogModal"),
  appDialogTitle: document.getElementById("appDialogTitle"),
  appDialogMessage: document.getElementById("appDialogMessage"),
  appDialogInputWrap: document.getElementById("appDialogInputWrap"),
  appDialogInput: document.getElementById("appDialogInput"),
  appDialogConfirmButton: document.getElementById("appDialogConfirmButton"),
  appDialogCancelButton: document.getElementById("appDialogCancelButton"),
  savingsModal: document.getElementById("savingsModal"),
  closeSavingsButton: document.getElementById("closeSavingsButton"),
  savingsGoalName: document.getElementById("savingsGoalName"),
  savingsGoalAmount: document.getElementById("savingsGoalAmount"),
  savingsBufferMonths: document.getElementById("savingsBufferMonths"),
  savingsProgressTitle: document.getElementById("savingsProgressTitle"),
  savingsProgressPercent: document.getElementById("savingsProgressPercent"),
  savingsProgressBar: document.getElementById("savingsProgressBar"),
  savingsProgressStatus: document.getElementById("savingsProgressStatus"),
  savingsProgressPace: document.getElementById("savingsProgressPace"),
  saveSavingsGoalButton: document.getElementById("saveSavingsGoalButton"),
  savingsSummaryCards: document.getElementById("savingsSummaryCards"),
  savingsInsightsList: document.getElementById("savingsInsightsList"),
  resetMonthLogFilters: document.getElementById("resetMonthLogFilters"),
  clearButton: document.getElementById("clearButton"),
  exportButton: document.getElementById("exportButton"),
  backupButton: document.getElementById("backupButton"),
  excelFile: document.getElementById("excelFile"),
  importButton: document.getElementById("importButton"),
  importMessage: document.getElementById("importMessage"),
  monthlySummarySection: document.getElementById("monthlySummarySection")
};

async function init() {
  let response;
  try {
    response = await apiFetch("/api/me");
  } catch {
    window.location.replace("/login.html");
    return;
  }
  if (!response.ok) {
    window.location.replace("/login.html");
    return;
  }

  const dashboardLoadingStartedAt = performance.now();
  if (els.loadingScreen) {
    els.loadingScreen.hidden = false;
  }

  await initializeDashboard();

  const minimumLoadingDuration = 1100;
  const loadingElapsed = performance.now() - dashboardLoadingStartedAt;
  if (loadingElapsed < minimumLoadingDuration) {
    await waitFor(minimumLoadingDuration - loadingElapsed);
  }

  if (els.loadingScreen) {
    els.loadingScreen.classList.add("dashboard-wave-scatter");
    els.loadingScreen.classList.add("dashboard-loading-done");
    await waitFor(900);
    els.loadingScreen.hidden = true;
  }
  if (els.appShell && !state.currentUser.needsOnboarding) {
    els.appShell.hidden = false;
  }
  setMobileDashboardStartPosition();
}

function initializePrivacyGate() {
  const hasPinInput = Boolean(els.privacyPinInput) || getPrivacyPinDigits().length > 0;
  if (!els.privacyGate || !els.appShell || !hasPinInput || !els.privacyUnlockButton) {
    return true;
  }

  if (!PRIVACY_GATE_ENABLED) {
    els.privacyGate.hidden = true;
    els.appShell.hidden = false;
    return true;
  }

  els.privacyGate.hidden = false;
  els.appShell.hidden = true;

  const pinDigits = els.privacyPinDigits || [];
  if (pinDigits.length) {
    pinDigits.forEach((digit) => {
      digit.value = "";
      digit.disabled = false;
      digit.addEventListener("input", onPrivacyPinDigitInput);
      digit.addEventListener("keydown", onPrivacyPinDigitKeydown);
      digit.addEventListener("paste", onPrivacyPinDigitPaste);
      digit.addEventListener("focus", onPrivacyPinDigitFocus);
    });
    pinDigits[0].focus();
  } else if (els.privacyPinInput) {
    els.privacyPinInput.value = "";
    els.privacyPinInput.focus();
  }

  els.privacyUnlockButton.addEventListener("click", onPrivacyUnlockAttempt);
  if (els.privacyPinInput) {
    els.privacyPinInput.addEventListener("keydown", onPrivacyPinKeydown);
  }
  return false;
}

function getPrivacyPinDigits() {
  return els.privacyPinDigits || [];
}

function setPrivacyPinDigitsFrom(index, rawValue) {
  const pinDigits = getPrivacyPinDigits();
  const characters = String(rawValue || "").replace(/\D+/g, "").slice(0, 4);
  let writeIndex = index;

  for (const character of characters) {
    if (!pinDigits[writeIndex]) {
      break;
    }
    pinDigits[writeIndex].value = character;
    writeIndex += 1;
  }

  const nextField = pinDigits[Math.min(writeIndex, pinDigits.length - 1)] || pinDigits[pinDigits.length - 1];
  if (nextField) {
    nextField.focus();
    nextField.select();
  }
}

function getEnteredPrivacyPin() {
  const pinDigits = getPrivacyPinDigits();
  if (pinDigits.length) {
    return pinDigits.map((digit) => String(digit.value || "").replace(/\D+/g, "").slice(0, 1)).join("");
  }

  return String(els.privacyPinInput?.value || "").replace(/\D+/g, "").slice(0, 4);
}

function clearPrivacyPinEntry() {
  const pinDigits = getPrivacyPinDigits();
  if (pinDigits.length) {
    pinDigits.forEach((digit) => {
      digit.value = "";
    });
    pinDigits[0].focus();
    return;
  }

  if (els.privacyPinInput) {
    els.privacyPinInput.value = "";
    els.privacyPinInput.focus();
  }
}

function onPrivacyPinDigitFocus(event) {
  event.target.select();
}

function onPrivacyPinDigitInput(event) {
  const input = event.target.closest(".privacy-pin-digit");
  if (!input) {
    return;
  }

  const pinDigits = getPrivacyPinDigits();
  const index = Number(input.dataset.pinIndex || 0);
  const digitsOnly = String(input.value || "").replace(/\D+/g, "");

  if (digitsOnly.length > 1) {
    input.value = "";
    setPrivacyPinDigitsFrom(index, digitsOnly);
  } else {
    input.value = digitsOnly.slice(0, 1);
    if (input.value && index < pinDigits.length - 1) {
      pinDigits[index + 1].focus();
      pinDigits[index + 1].select();
    }
  }

  const enteredPin = getEnteredPrivacyPin();
  if (enteredPin.length === 4) {
    onPrivacyUnlockAttempt();
  }
}

function onPrivacyPinDigitPaste(event) {
  event.preventDefault();
  const input = event.target.closest(".privacy-pin-digit");
  if (!input) {
    return;
  }

  const index = Number(input.dataset.pinIndex || 0);
  const pastedText = event.clipboardData?.getData("text") || "";
  setPrivacyPinDigitsFrom(index, pastedText);

  const enteredPin = getEnteredPrivacyPin();
  if (enteredPin.length === 4) {
    onPrivacyUnlockAttempt();
  }
}

function onPrivacyPinDigitKeydown(event) {
  const input = event.target.closest(".privacy-pin-digit");
  if (!input) {
    return;
  }

  const pinDigits = getPrivacyPinDigits();
  const index = Number(input.dataset.pinIndex || 0);
  const isDigit = /^[0-9]$/.test(event.key);
  const allowKeys = ["Tab", "Shift", "Control", "Alt", "Meta", "ArrowLeft", "ArrowRight", "Delete", "Backspace", "Enter"];

  if (event.key === "Enter") {
    event.preventDefault();
    onPrivacyUnlockAttempt();
    return;
  }

  if (event.key === "Backspace") {
    if (input.value) {
      input.value = "";
      return;
    }

    if (index > 0) {
      event.preventDefault();
      pinDigits[index - 1].focus();
      pinDigits[index - 1].select();
    }
    return;
  }

  if (allowKeys.includes(event.key) || isDigit) {
    return;
  }

  event.preventDefault();
}

function onPrivacyPinKeydown(event) {
  if (event.key === "Enter") {
    event.preventDefault();
    onPrivacyUnlockAttempt();
  }
}

function waitFor(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function onPrivacyUnlockAttempt() {
  if (isPrivacyUnlocking) {
    return;
  }

  const inputPin = getEnteredPrivacyPin();
  if (inputPin.length !== 4) {
    return;
  }

  isPrivacyUnlocking = true;
  els.privacyUnlockButton.disabled = true;

  let response;
  try {
    response = await apiFetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: inputPin })
    });
  } catch {
    response = null;
  }

  if (!response || !response.ok) {
    if (els.privacyError) {
      els.privacyError.textContent = response && response.status === 429
        ? "Too Many Attempts. Try Again Later."
        : "Incorrect PIN. Try Again.";
      els.privacyError.style.color = "#ff4766";
    }
    clearPrivacyPinEntry();
    els.privacyUnlockButton.disabled = false;
    isPrivacyUnlocking = false;
    return;
  }

  if (els.privacyError) {
    els.privacyError.textContent = "Access Granted.";
    els.privacyError.style.color = "#86ffb8";
  }

  if (els.privacyPinInput) {
    els.privacyPinInput.disabled = true;
  }
  for (const digit of getPrivacyPinDigits()) {
    digit.disabled = true;
  }
  els.privacyGate.classList.add("privacy-unlock-success");

  await waitFor(1000);

  els.privacyGate.hidden = true;
  if (els.loadingScreen) {
    els.loadingScreen.hidden = false;
  }
  await initializeDashboard();

  if (els.loadingScreen) {
    els.loadingScreen.classList.add("loading-done");
    await waitFor(420);
    els.loadingScreen.hidden = true;
  }
  els.appShell.hidden = false;
  setMobileDashboardStartPosition();
}

function setMobileDashboardStartPosition() {
  if (!isMobileAppView() || !els.monthlySummarySection) {
    return;
  }

  window.requestAnimationFrame(() => {
    const topbar = document.querySelector(".topbar");
    const topbarHeight = topbar ? topbar.getBoundingClientRect().height : 0;
    const targetTop = els.monthlySummarySection.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({
      top: Math.max(0, targetTop - topbarHeight - 8),
      left: 0,
      behavior: "auto"
    });
  });
}

async function initializeDashboard() {
  if (hasInitializedDashboard) {
    return;
  }

  logTransactionLoad("initializeDashboard() start", { apiBase: API_BASE || "same-origin" });

  hasInitializedDashboard = true;
  hydrateSidebarState();
  await hydrateCategoryModel();
  hydrateSavingsGoal();
  els.amount.value = "0.00";
  setDefaultDate();
  populateParentCategories("expense");
  if (els.tripAccordion) {
    els.tripAccordion.open = false;
  }
  if (els.recurrenceAccordion) {
    els.recurrenceAccordion.open = false;
  }
  await refreshCurrentUser();
  await refreshTrips();
  logTransactionLoad("Trips loaded for dashboard", { trips: state.trips.length });
  wireEvents();
  suggestCategoryFromDescription();
  await refreshTransactions();
  if (state.currentUser.needsOnboarding) {
    openOnboardingScreen();
  }

  logTransactionLoad("initializeDashboard() complete", {
    transactionsInState: state.transactions.length,
    activeMonthTransactions: getTransactionsForActiveMonth().length
  });
}

function wireEvents() {
  document.addEventListener("keydown", keepFocusInsideMobileOverlay);
  document.addEventListener("focusin", keepFocusInsideMobileOverlayOnFocus);
  const overlayObserver = new MutationObserver(updateMobileOverlayState);
  overlayObserver.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["hidden"]
  });
  updateMobileOverlayState();
  syncMobileBottomNavActive();
  window.requestAnimationFrame(syncMobileBottomNavActive);
  window.addEventListener("resize", syncMobileBottomNavActive);

  if (els.sidebarToggleButton) {
    els.sidebarToggleButton.addEventListener("click", toggleSidebarCollapsed);
  }
  if (els.mobileNavToggleButton) {
    els.mobileNavToggleButton.addEventListener("click", toggleMobileNav);
  }
  if (els.openQuickAddButton) {
    els.openQuickAddButton.addEventListener("click", openQuickAddModal);
  }
  if (els.mobileProfileButton) {
    els.mobileProfileButton.addEventListener("click", onOpenUserProfile);
  }
  if (els.mobileHomeButton) {
    els.mobileHomeButton.addEventListener("click", () => setMobilePage("home"));
  }
  if (els.mobileInsightsButton) {
    els.mobileInsightsButton.addEventListener("click", () => setMobilePage("insights"));
  }
  if (els.mobileQuickAddButton) {
    els.mobileQuickAddButton.addEventListener("click", () => {
      els.mobileQuickAddButton.classList.remove("is-pressed");
      void els.mobileQuickAddButton.offsetWidth;
      els.mobileQuickAddButton.classList.add("is-pressed");
      window.setTimeout(() => els.mobileQuickAddButton.classList.remove("is-pressed"), 220);
      openQuickAddModal();
    });
  }
  if (els.mobileCalendarButton) {
    els.mobileCalendarButton.addEventListener("click", () => setMobilePage("calendar"));
  }
  if (els.mobileSettingsButton) {
    els.mobileSettingsButton.addEventListener("click", () => setMobilePage("settings"));
  }
  if (els.closeQuickAddButton) {
    els.closeQuickAddButton.addEventListener("click", closeQuickAddModal);
  }
  if (els.workspaceTools) {
    els.workspaceTools.addEventListener("click", onQuickAddBackdropClick);
  }
  if (els.openUserProfileButton) {
    els.openUserProfileButton.addEventListener("click", onOpenUserProfile);
  }
  if (els.logoutButton) {
    els.logoutButton.addEventListener("click", onLogout);
  }
  if (els.closeUserProfileButton) {
    els.closeUserProfileButton.addEventListener("click", closeUserProfileModal);
  }

  async function onLogout() {
    if (els.logoutButton) {
      els.logoutButton.disabled = true;
    }

    try {
      const response = await apiFetch("/api/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error("Logout failed");
      }
      window.location.replace("/login.html");
    } catch (error) {
      if (els.logoutButton) {
        els.logoutButton.disabled = false;
      }
      setImportMessage(error.message || "Unable to log out. Try again.", true);
    }
  }
  if (els.saveUserProfilePinButton) {
    els.saveUserProfilePinButton.addEventListener("click", onSaveUserProfilePin);
  }
  if (els.openOnboardingFromProfileButton) {
    els.openOnboardingFromProfileButton.addEventListener("click", () => {
      closeUserProfileModal();
      openOnboardingScreen();
    });
  }
  if (els.openUserManagementButton) {
    els.openUserManagementButton.addEventListener("click", openUserManagementModal);
  }
  if (els.closeUserManagementButton) {
    els.closeUserManagementButton.addEventListener("click", closeUserManagementModal);
  }
  if (els.createUserButton) {
    els.createUserButton.addEventListener("click", onCreateUser);
  }
  if (els.userManagementBody) {
    els.userManagementBody.addEventListener("click", onUserManagementAction);
  }
  if (els.openSettingsButton) {
    els.openSettingsButton.addEventListener("click", onOpenSettings);
  }
  if (els.closeSettingsButton) {
    els.closeSettingsButton.addEventListener("click", closeSettingsModal);
  }
  if (els.addOnboardingParentButton) {
    els.addOnboardingParentButton.addEventListener("click", addOnboardingParent);
  }
  if (els.finishOnboardingSetupButton) {
    els.finishOnboardingSetupButton.addEventListener("click", finishOnboardingSetup);
  }
  if (els.dashboardTourNextButton) {
    els.dashboardTourNextButton.addEventListener("click", advanceDashboardTour);
  }
  if (els.dashboardTourSkipButton) {
    els.dashboardTourSkipButton.addEventListener("click", closeDashboardTour);
  }
  if (els.onboardingBuilder) {
    els.onboardingBuilder.addEventListener("input", onOnboardingBuilderInput);
    els.onboardingBuilder.addEventListener("click", onOnboardingBuilderAction);
  }
  document.querySelectorAll("[data-onboarding-type]").forEach((button) => {
    button.addEventListener("click", () => {
      onboardingActiveType = button.dataset.onboardingType === "income" ? "income" : "expense";
      renderOnboardingBuilder();
    });
  });
  if (els.settingsTypeSelect) {
    els.settingsTypeSelect.addEventListener("change", onSettingsTypeChange);
  }
  if (els.settingsParentSelect) {
    els.settingsParentSelect.addEventListener("change", onSettingsParentChange);
  }
  if (els.settingsSubcategorySelect) {
    els.settingsSubcategorySelect.addEventListener("change", onSettingsSubcategoryChange);
  }
  if (els.addParentButton) {
    els.addParentButton.addEventListener("click", onAddParentCategory);
  }
  if (els.renameParentButton) {
    els.renameParentButton.addEventListener("click", onRenameParentCategory);
  }
  if (els.deleteParentButton) {
    els.deleteParentButton.addEventListener("click", onDeleteParentCategory);
  }
  if (els.addSubcategoryButton) {
    els.addSubcategoryButton.addEventListener("click", onAddSubcategory);
  }
  if (els.renameSubcategoryButton) {
    els.renameSubcategoryButton.addEventListener("click", onRenameSubcategory);
  }
  if (els.deleteSubcategoryButton) {
    els.deleteSubcategoryButton.addEventListener("click", onDeleteSubcategory);
  }
  if (els.addKeywordButton) {
    els.addKeywordButton.addEventListener("click", onAddKeyword);
  }
  if (els.settingsKeywordsList) {
    els.settingsKeywordsList.addEventListener("click", onSettingsKeywordAction);
  }
  if (els.saveCategoryModelButton) {
    els.saveCategoryModelButton.addEventListener("click", saveCategoryModelFromUi);
  }
  if (els.resetCategoryModelButton) {
    els.resetCategoryModelButton.addEventListener("click", resetCategoryModelToDefault);
  }
  if (els.openSavingsButton) {
    els.openSavingsButton.addEventListener("click", openSavingsModal);
  }
  if (els.openGlobalSearchButton) {
    els.openGlobalSearchButton.addEventListener("click", openGlobalSearchModal);
  }

  // Setup nav menu toggle functionality
  wireNavMenuToggles();

  // Close menus when clicking outside
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".nav-menu") && !event.target.closest(".nav-trigger")) {
      document.querySelectorAll(".nav-menu.nav-open").forEach((menu) => {
        menu.classList.remove("nav-open");
      });
    }
  });

  els.description.addEventListener("input", suggestCategoryFromDescription);
  els.amount.addEventListener("input", onAmountInput);
  els.entryType.addEventListener("change", onTypeChange);
  els.parentCategorySelect.addEventListener("change", onParentCategoryChange);
  els.recurrenceFrequency.addEventListener("change", onRecurrenceFrequencyChanged);
  els.createTripButton.addEventListener("click", onCreateTrip);
  els.form.addEventListener("submit", onSubmitEntry);
  if (els.addAndNewButton) {
    els.addAndNewButton.addEventListener("click", () => {
      if (state.editingId) {
        return;
      }

      keepQuickAddOpenAfterSubmit = true;
      els.form.requestSubmit();
    });
  }
  els.cancelEditButton.addEventListener("click", exitEditMode);
  els.clearButton.addEventListener("click", clearAllData);
  els.exportButton.addEventListener("click", exportToCsv);
  els.backupButton.addEventListener("click", exportBackupCsv);
  els.importButton.addEventListener("click", openImportFilePicker);
  els.excelFile.addEventListener("change", importFromFile);
  els.recentEntries.addEventListener("click", onRecentAction);
  els.prevMonthButton.addEventListener("click", () => shiftMonth(1));
  els.nextMonthButton.addEventListener("click", () => shiftMonth(-1));
  els.openMonthLogButton.addEventListener("click", openMonthLogModal);
  els.openTripSummaryButton.addEventListener("click", openTripSummaryModal);
  if (els.openManageTripsButton) {
    els.openManageTripsButton.addEventListener("click", openManageTripsModal);
  }
  els.closeMonthLogButton.addEventListener("click", closeMonthLogModal);
  els.monthLogSelectionModeButton.addEventListener("click", toggleMonthLogSelectionMode);
  els.monthLogFilterDetails.addEventListener("toggle", () => {
    state.monthLogFiltersOpen = els.monthLogFilterDetails.open;
  });
  els.monthLogSelectAllButton.addEventListener("click", selectAllMonthLogRows);
  els.monthLogDeselectAllButton.addEventListener("click", deselectAllMonthLogRows);
  els.monthLogTripSelect.addEventListener("change", () => {
    state.monthLogTripId = els.monthLogTripSelect.value;
    updateMonthLogBulkUi(getOrderedMonthLogTransactions(getFilteredMonthTransactions(getTransactionsForActiveMonth())));
  });
  els.monthLogAssignTripButton.addEventListener("click", assignSelectedMonthLogRowsToTrip);
  els.monthLogDeleteSelectedButton.addEventListener("click", deleteSelectedMonthLogRows);
  els.closeTripSummaryButton.addEventListener("click", closeTripSummaryModal);
  if (els.closeGlobalSearchButton) {
    els.closeGlobalSearchButton.addEventListener("click", closeGlobalSearchModal);
  }
  if (els.closeManageTripsButton) {
    els.closeManageTripsButton.addEventListener("click", closeManageTripsModal);
  }
  els.monthLogModal.addEventListener("click", onModalBackdropClick);
  els.tripSummaryModal.addEventListener("click", onModalBackdropClick);
  if (els.globalSearchModal) {
    els.globalSearchModal.addEventListener("click", onModalBackdropClick);
  }
  if (els.manageTripsModal) {
    els.manageTripsModal.addEventListener("click", onModalBackdropClick);
  }
  if (els.settingsModal) {
    els.settingsModal.addEventListener("click", onModalBackdropClick);
  }
  els.importPreviewModal.addEventListener("click", onModalBackdropClick);
  els.appDialogModal.addEventListener("click", onModalBackdropClick);
  if (els.savingsModal) {
    els.savingsModal.addEventListener("click", onModalBackdropClick);
  }
  els.closeImportPreviewButton.addEventListener("click", closeImportPreviewModal);
  els.cancelImportPreviewButton.addEventListener("click", closeImportPreviewModal);
  if (els.closeSavingsButton) {
    els.closeSavingsButton.addEventListener("click", closeSavingsModal);
  }
  if (els.saveSavingsGoalButton) {
    els.saveSavingsGoalButton.addEventListener("click", saveSavingsGoal);
  }
  els.appDialogConfirmButton.addEventListener("click", onAppDialogConfirm);
  els.appDialogCancelButton.addEventListener("click", onAppDialogCancel);
  els.appDialogInput.addEventListener("keydown", onAppDialogInputKeydown);
  els.confirmImportButton.addEventListener("click", commitImportPreview);
  if (els.importPreviewBody) {
    els.importPreviewBody.addEventListener("change", onImportPreviewRowFieldChange);
  }
  els.importMapDate.addEventListener("change", onImportMappingChanged);
  els.importMapDescription.addEventListener("change", onImportMappingChanged);
  els.importMapAmount.addEventListener("change", onImportMappingChanged);
  els.importMapType.addEventListener("change", onImportMappingChanged);
  els.importMapParentCategory.addEventListener("change", onImportMappingChanged);
  els.importMapCategory.addEventListener("change", onImportMappingChanged);
  els.importMapTrip.addEventListener("change", onImportMappingChanged);
  els.monthLogSearch.addEventListener("input", onMonthLogFiltersChanged);
  els.monthLogTypeFilter.addEventListener("change", onMonthLogFiltersChanged);
  els.monthLogParentFilter.addEventListener("change", onMonthLogFiltersChanged);
  els.monthLogSubcategoryFilter.addEventListener("change", onMonthLogFiltersChanged);
  if (els.monthLogSortFilter) {
    els.monthLogSortFilter.addEventListener("change", onMonthLogFiltersChanged);
  }
  els.tripSummaryTripFilter.addEventListener("change", onTripSummaryFilterChanged);
  if (els.globalSearchInput) {
    els.globalSearchInput.addEventListener("keydown", onGlobalSearchInputKeydown);
  }
  if (els.globalSearchSortFilter) {
    els.globalSearchSortFilter.addEventListener("change", onGlobalSearchSortChanged);
  }
  if (els.runGlobalSearchButton) {
    els.runGlobalSearchButton.addEventListener("click", runGlobalSearch);
  }
  if (els.globalSearchBody) {
    els.globalSearchBody.addEventListener("click", onGlobalSearchAction);
  }
  els.resetMonthLogFilters.addEventListener("click", resetMonthLogFilters);
  els.monthLogBody.addEventListener("click", onMonthLogAction);
  els.monthLogBody.addEventListener("change", onMonthLogSelectionChanged);
  if (els.manageTripsBody) {
    els.manageTripsBody.addEventListener("click", onManageTripsAction);
  }
}

function wireNavMenuToggles() {
  const navMenus = document.querySelectorAll(".nav-menu");
  
  navMenus.forEach((menu) => {
    const trigger = menu.querySelector(".nav-trigger");
    if (!trigger) return;
    
    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      
      // Close all other open menus
      navMenus.forEach((otherMenu) => {
        if (otherMenu !== menu) {
          otherMenu.classList.remove("nav-open");
        }
      });
      
      // Toggle current menu
      menu.classList.toggle("nav-open");
    });
  });
}

function isMobileAppView() {
  return mobileNavMediaQuery.matches;
}

function setMobileNavOpen(isOpen) {
  if (!els.appShell || !els.mobileNavToggleButton) {
    return;
  }

  if (!isOpen) {
    document.querySelectorAll(".nav-menu.nav-open").forEach((menu) => {
      menu.classList.remove("nav-open");
    });
  }

  els.appShell.classList.toggle("mobile-nav-open", isOpen);
  els.mobileNavToggleButton.setAttribute("aria-expanded", isOpen ? "true" : "false");
  els.mobileNavToggleButton.textContent = isOpen ? "Close" : "Menu";
}

function renderMobileTransactionRow(transaction) {
  const tripName = getTripNameById(transaction.tripId);
  return `<div class="mobile-transaction-row">
    <div>
      <strong>${escapeHtml(transaction.description)}</strong>
      <span>${escapeHtml(transaction.category || "Uncategorized")} · ${formatDateForDisplay(transaction.date)}</span>
    </div>
    <div class="mobile-transaction-meta">
      ${tripName ? `<span class="mobile-trip-badge" title="Trip: ${escapeHtml(tripName)}" aria-label="Trip: ${escapeHtml(tripName)}">✈ ${escapeHtml(tripName)}</span>` : ""}
      <b class="${transaction.type === "income" ? "positive" : ""}">${transaction.type === "income" ? "+" : "-"}${formatMoney(transaction.amount)}</b>
      <div class="mobile-transaction-actions">
        <button class="mobile-transaction-edit" type="button" data-mobile-action="edit-transaction" data-id="${escapeHtml(transaction.id)}">Edit</button>
        <button class="mobile-transaction-delete" type="button" data-mobile-action="delete-transaction" data-id="${escapeHtml(transaction.id)}">Delete</button>
      </div>
    </div>
  </div>`;
}

function renderMobileCalendarGroups(transactions) {
  const groupedTransactions = new Map();
  for (const transaction of transactions) {
    const dateKey = String(transaction.date || "").slice(0, 10);
    if (!groupedTransactions.has(dateKey)) {
      groupedTransactions.set(dateKey, []);
    }
    groupedTransactions.get(dateKey).push(transaction);
  }

  return Array.from(groupedTransactions.entries())
    .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
    .map(([date, dailyTransactions]) => `
      <section class="mobile-calendar-day">
        <div class="mobile-calendar-day-heading">
          <h4>${escapeHtml(formatDateForDisplay(date))}</h4>
          <span>${dailyTransactions.length}</span>
        </div>
        <div class="mobile-calendar-day-transactions">
          ${dailyTransactions.map(renderMobileTransactionRow).join("")}
        </div>
      </section>
    `)
    .join("");
}

let mobilePage = "home";
let mobileSettingsView = "root";
let mobilePageTransition = "";

function getMobileMerchantKey(description) {
  const normalized = String(description || "")
    .toLowerCase()
    .replace(/\b(transaction|purchase|payment|pos|online|www)\b/g, " ")
    .replace(/[#*]/g, " ")
    .replace(/\b\d{2,}\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  return normalized || "uncategorized";
}

function getMobileInsightGroups(transactions) {
  const groups = new Map();
  for (const transaction of transactions) {
    if (transaction.type === "income") {
      continue;
    }

    const parentName = normalizeLegacyParentCategory(transaction.parentCategory) || "Expenses";
    const subcategoryName = normalizeLegacyCategoryLabel(transaction.category) || "Other";
    const amount = Number(transaction.amount || 0);
    if (!Number.isFinite(amount)) {
      continue;
    }

    if (!groups.has(parentName)) {
      groups.set(parentName, { name: parentName, total: 0, subcategories: new Map() });
    }
    const group = groups.get(parentName);
    group.total += amount;
    if (!group.subcategories.has(subcategoryName)) {
      group.subcategories.set(subcategoryName, { name: subcategoryName, total: 0, count: 0, merchants: new Map() });
    }
    const subcategory = group.subcategories.get(subcategoryName);
    subcategory.total += amount;
    subcategory.count += 1;

    const merchantKey = getMobileMerchantKey(transaction.description);
    if (!subcategory.merchants.has(merchantKey)) {
      subcategory.merchants.set(merchantKey, {
        name: String(transaction.description || "Uncategorized").trim() || "Uncategorized",
        total: 0,
        count: 0
      });
    }
    const merchant = subcategory.merchants.get(merchantKey);
    merchant.total += amount;
    merchant.count += 1;
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      subcategories: [...group.subcategories.values()]
        .map((subcategory) => ({
          ...subcategory,
          merchants: [...subcategory.merchants.values()].sort((a, b) => b.total - a.total)
        }))
        .sort((a, b) => b.total - a.total)
    }))
    .sort((a, b) => b.total - a.total);
}

function setMobilePage(page) {
  mobilePage = page;
  mobilePageTransition = "forward";
  if (page === "settings") {
    mobileSettingsView = "root";
  }
  syncMobileBottomNavActive();
  const activeButton = document.getElementById(`mobile${page[0].toUpperCase()}${page.slice(1)}Button`);
  if (activeButton) {
    activeButton.classList.remove("is-pressed");
    void activeButton.offsetWidth;
    activeButton.classList.add("is-pressed");
    window.setTimeout(() => activeButton.classList.remove("is-pressed"), 220);
  }
  renderMobilePage();
  if (page === "calendar") {
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    });
  }
}

function syncMobileBottomNavActive() {
  const activeButton = document.getElementById(`mobile${mobilePage[0].toUpperCase()}${mobilePage.slice(1)}Button`);
  document.querySelectorAll(".mobile-bottom-nav-item").forEach((button) => {
    button.classList.toggle("is-active", button === activeButton);
  });
  const bottomNav = activeButton?.closest(".mobile-bottom-nav");
  if (bottomNav) {
    bottomNav.style.setProperty("--mobile-active-left", `${activeButton.offsetLeft}px`);
    bottomNav.style.setProperty("--mobile-active-width", `${activeButton.offsetWidth}px`);
  }
}

function renderMobilePage() {
  if (!els.mobilePageView) {
    return;
  }

  const monthTransactions = getTransactionsForActiveMonth();
  const { start } = getActiveMonthRange();
  const monthName = start.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const insightsYear = new Date(new Date().getFullYear() - state.insightsYearOffset, 0, 1);
  const yearTransactions = getYearToDateTransactions(insightsYear);
  const yearIncome = yearTransactions.filter((tx) => tx.type === "income").reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  const yearSpending = yearTransactions.filter((tx) => tx.type !== "income").reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  const yearNet = yearIncome - yearSpending;
  const { totals } = getParentTotals(monthTransactions.filter((tx) => tx.type !== "income"));
  const yearExpenses = yearTransactions.filter((tx) => tx.type !== "income");
  const insightGroups = getMobileInsightGroups(yearTransactions);
  const largestExpense = yearExpenses.reduce((largest, tx) => Number(tx.amount || 0) > Number(largest?.amount || 0) ? tx : largest, null);
  const averageExpense = yearExpenses.length ? yearSpending / yearExpenses.length : 0;
  const topMerchant = insightGroups
    .flatMap((group) => group.subcategories.flatMap((subcategory) => subcategory.merchants))
    .sort((a, b) => b.total - a.total)[0];
  const recentTransactions = state.transactions
    .slice()
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0) || String(b.date).localeCompare(String(a.date)))
    .slice(0, 5);

  if (mobilePage === "home") {
    els.mobilePageView.innerHTML = `
      <div class="mobile-month-switcher">
        <div><p class="mobile-page-kicker">Overview</p><strong>${escapeHtml(monthName)}</strong></div>
        <button class="mobile-icon-button" data-mobile-action="search" aria-label="Search transactions"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg></button>
        <button class="mobile-month-button" data-mobile-action="previous-month" aria-label="Previous month"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7"/></svg></button>
        <button class="mobile-month-button" data-mobile-action="next-month" aria-label="Next month" ${state.monthOffset === 0 ? "disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      </div>
      <div class="mobile-animated-content">
      <section class="mobile-hero-card">
        <p>MONTHLY NET</p><strong>${els.balanceValue.textContent}</strong>
      </section>
      <section class="mobile-summary-grid">
        <article><span>Income</span><strong>${els.incomeValue.textContent}</strong></article>
        <article><span>Spending</span><strong>${els.expenseValue.textContent}</strong></article>
        <article><span>Transactions</span><strong>${monthTransactions.length}</strong></article>
        <article><span>Savings rate</span><strong>${els.savingsRateValue.textContent}</strong></article>
      </section>
      <section class="mobile-page-card"><div class="mobile-section-title"><h3>Top categories</h3><span>${monthTransactions.length} entries</span></div>
        ${Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, total]) => `
          <div class="mobile-category-row"><span>${escapeHtml(name)}</span><strong>${formatMoney(total)}</strong><i><b style="width:${Math.min(100, (total / Math.max(...Object.values(totals), 1)) * 100)}%"></b></i></div>
        `).join("") || '<p class="mobile-empty">No spending recorded for this month.</p>'}
      </section>
      <section class="mobile-page-card"><div class="mobile-section-title"><h3>Recent transactions</h3><button type="button" data-mobile-action="calendar">Show all</button></div>
        ${recentTransactions.map(renderMobileTransactionRow).join("") || '<p class="mobile-empty">No transactions recorded yet.</p>'}
      </section>
      </div>
    `;
  } else if (mobilePage === "insights") {
    els.mobilePageView.innerHTML = `
      <header class="mobile-page-header"><div><p class="mobile-page-kicker">Insights</p><h2>${insightsYear.getFullYear()} summary</h2></div>
        <div class="mobile-year-switcher">
          <button class="mobile-month-button" data-mobile-action="previous-year" aria-label="Previous year"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7"/></svg></button>
          <button class="mobile-month-button" data-mobile-action="next-year" aria-label="Next year" ${state.insightsYearOffset === 0 ? "disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
        </div>
      </header>
      <div class="mobile-animated-content">
      <section class="mobile-hero-card"><p>NET</p><strong>${formatMoney(yearNet)}</strong></section>
      <section class="mobile-summary-grid mobile-insight-standard-stats"><article><span>Income</span><strong>${formatMoney(yearIncome)}</strong></article><article><span>Spending</span><strong>${formatMoney(yearSpending)}</strong></article><article><span>Transactions</span><strong>${yearTransactions.length}</strong></article><article><span>Savings rate</span><strong>${yearIncome > 0 ? Math.round((yearNet / yearIncome) * 100) : 0}%</strong></article></section>
      <section class="mobile-summary-grid mobile-insight-stats">
        <article><span>Avg. expense</span><strong>${formatMoney(averageExpense)}</strong></article>
        <article><span>Largest expense</span><strong>${largestExpense ? formatMoney(largestExpense.amount) : "-"}</strong></article>
        <article><span>Top merchant</span><strong>${topMerchant ? escapeHtml(topMerchant.name) : "-"}</strong></article>
        <article><span>Merchant total</span><strong>${topMerchant ? formatMoney(topMerchant.total) : "-"}</strong></article>
      </section>
      <section class="mobile-page-card mobile-spending-breakdown"><div class="mobile-section-title"><h3>Spending breakdown</h3><span>${yearTransactions.filter((tx) => tx.type !== "income").length} expenses</span></div>
        ${insightGroups.map((group) => `
          <details class="mobile-insight-group">
            <summary><span>${escapeHtml(group.name)}</span><strong>${formatMoney(group.total)}</strong><svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></summary>
            <div class="mobile-insight-group-body">
              ${group.subcategories.map((subcategory) => `
                <details class="mobile-insight-subcategory">
                  <summary><div><strong>${escapeHtml(subcategory.name)}</strong><span>${subcategory.count} transactions</span></div><b>${formatMoney(subcategory.total)}</b><svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></summary>
                  <div class="mobile-insight-merchant-list">
                    ${subcategory.merchants.slice(0, 5).map((merchant) => `<div class="mobile-merchant-row"><span>${escapeHtml(merchant.name)} <small>×${merchant.count}</small></span><strong>${formatMoney(merchant.total)}</strong></div>`).join("")}
                  </div>
                </details>
              `).join("")}
            </div>
          </details>
        `).join("") || '<p class="mobile-empty">Add expense transactions to see category insights.</p>'}
      </section>
      <section class="mobile-page-card"><div class="mobile-section-title"><h3>Monthly snapshot</h3><button data-mobile-action="calendar">View calendar</button></div><p class="mobile-insight-copy">Use the calendar page to move through each month and review the transactions behind these totals.</p></section>
      </div>
    `;
  } else if (mobilePage === "calendar") {
    els.mobilePageView.innerHTML = `
      <div class="mobile-month-switcher">
        <div><p class="mobile-page-kicker">Calendar</p><strong>${escapeHtml(monthName)}</strong></div>
        <button class="mobile-month-button" data-mobile-action="previous-month" aria-label="Previous month"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7"/></svg></button>
        <button class="mobile-month-button" data-mobile-action="next-month" aria-label="Next month" ${state.monthOffset === 0 ? "disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      </div>
      <div class="mobile-animated-content">
      <section class="mobile-summary-grid"><article><span>Spending</span><strong>${els.monthSpendingValue.textContent}</strong></article><article><span>Net</span><strong>${els.monthNetValue.textContent}</strong></article></section>
      <section class="mobile-page-card"><div class="mobile-section-title"><h3>Transactions</h3><span>${monthTransactions.length}</span></div>
        <button class="primary-btn mobile-month-log-button" data-mobile-action="month-log" type="button">Open Monthly Transaction Log</button>
        ${renderMobileCalendarGroups(monthTransactions) || '<p class="mobile-empty">No transactions for this month.</p>'}
      </section>
      </div>
    `;
  } else {
    const settingsView = mobileSettingsView;
    const settingsContent = settingsView === "root" ? `
      <button data-mobile-action="settings-general">General <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      <button data-mobile-action="settings-data">Data <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      <button data-mobile-action="settings-travel">Travel <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      <button data-mobile-action="open-savings">Savings <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      <button class="mobile-settings-logout" data-mobile-action="logout">Log out <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
    ` : settingsView === "general" ? `
      <button class="mobile-settings-back" data-mobile-action="settings-back"><svg class="mobile-menu-chevron mobile-menu-chevron-back" viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7"/></svg> General</button>
      <button data-mobile-action="open-settings">Category Management <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      <button class="mobile-settings-disabled" type="button" disabled>Link Financials <small>Coming soon</small></button>
      ${state.currentUser?.isAdmin ? `
        <button data-mobile-action="open-user-management">User Management <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      ` : ""}
    ` : settingsView === "data" ? `
      <button class="mobile-settings-back" data-mobile-action="settings-back"><svg class="mobile-menu-chevron mobile-menu-chevron-back" viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7"/></svg> Data</button>
      <button data-mobile-action="import-data">Import data <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      <button data-mobile-action="export-data">Export data <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      <button data-mobile-action="backup-data">Backup data <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
    ` : `
      <button class="mobile-settings-back" data-mobile-action="settings-back"><svg class="mobile-menu-chevron mobile-menu-chevron-back" viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7"/></svg> Travel</button>
      <button data-mobile-action="create-trip">Create new trip <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      <button data-mobile-action="open-trips">Trip management <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
      <button data-mobile-action="trip-summary">Trip summary <svg class="mobile-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>
    `;
    els.mobilePageView.innerHTML = `
      <header class="mobile-page-header"><div><p class="mobile-page-kicker">Pulse</p><h2>Settings</h2></div></header>
      <section class="mobile-page-card mobile-settings-list mobile-settings-panel ${settingsView !== "root" ? "is-subview" : ""}">${settingsContent}</section>
    `;
  }

  if (mobilePageTransition) {
    const animatedContent = els.mobilePageView.querySelector(".mobile-animated-content") || els.mobilePageView;
    animatedContent.classList.remove("mobile-swipe-forward", "mobile-swipe-back");
    void animatedContent.offsetWidth;
    animatedContent.classList.add(mobilePageTransition === "back" ? "mobile-swipe-back" : "mobile-swipe-forward");
    mobilePageTransition = "";
  }

  els.mobilePageView.querySelectorAll("[data-mobile-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.mobileAction;
      button.classList.remove("is-pressed");
      void button.offsetWidth;
      button.classList.add("is-pressed");
      window.setTimeout(() => button.classList.remove("is-pressed"), 220);
      if (action === "previous-month") {
        state.monthOffset += 1;
        mobilePageTransition = "back";
      }
      if (action === "next-month") {
        state.monthOffset = Math.max(0, state.monthOffset - 1);
        mobilePageTransition = "forward";
      }
      if (["previous-month", "next-month"].includes(action)) render();
      if (action === "previous-year") {
        state.insightsYearOffset += 1;
        mobilePageTransition = "back";
        renderMobilePage();
      }
      if (action === "next-year" && state.insightsYearOffset > 0) {
        state.insightsYearOffset -= 1;
        mobilePageTransition = "forward";
        renderMobilePage();
      }
      if (action === "search") openGlobalSearchModal();
      if (action === "edit-transaction") {
        const transaction = state.transactions.find((tx) => tx.id === button.dataset.id);
        if (transaction) {
          enterEditMode(transaction);
          focusQuickAddWidget();
        }
      }
      if (action === "delete-transaction") {
        deleteMobileTransaction(button.dataset.id);
      }
      if (action === "month-log") openMonthLogModal();
      if (action === "calendar") setMobilePage("calendar");
      if (action === "open-settings") openSettingsModal();
      if (action === "open-savings") openSavingsModal();
      if (action === "open-trips") openManageTripsModal();
      if (action === "open-user-management" && state.currentUser?.isAdmin) openUserManagementModal();
      if (action === "settings-general" || action === "settings-data" || action === "settings-travel") {
        mobileSettingsView = action.replace("settings-", "");
        renderMobilePage();
      }
      if (action === "settings-back") {
        mobileSettingsView = "root";
        renderMobilePage();
      }
      if (action === "create-trip") onCreateTrip();
      if (action === "trip-summary") openTripSummaryModal();
      if (action === "import-data") openImportFilePicker();
      if (action === "export-data") exportToCsv();
      if (action === "backup-data") exportBackupCsv();
      if (action === "logout") els.logoutButton?.click();
    });
  });
}

function toggleMobileNav() {
  if (!isMobileAppView() || !els.appShell) {
    return;
  }

  setMobileNavOpen(!els.appShell.classList.contains("mobile-nav-open"));
}

function closeMobileNav() {
  if (!els.appShell) {
    return;
  }

  setMobileNavOpen(false);
}

function setQuickAddOpen(isOpen) {
  if (!els.appShell || !els.workspaceTools) {
    return;
  }

  els.appShell.classList.toggle("quick-add-open", isOpen);
  updateMobileOverlayState();
  syncMobileBottomNavVisibility();
}

function openQuickAddModal() {
  if (!els.appShell || !els.workspaceTools) {
    return;
  }

  setQuickAddOpen(true);
  closeMobileNav();
  if (!isMobileAppView()) {
    requestAnimationFrame(() => {
      els.description?.focus();
    });
  }
}

function closeQuickAddModal() {
  if (!els.appShell || !els.workspaceTools) {
    return;
  }

  setQuickAddOpen(false);
}

function getOpenMobileOverlay() {
  if (!isMobileAppView()) {
    return null;
  }

  if (els.appShell?.classList.contains("quick-add-open")) {
    return els.workspaceTools;
  }

  const openModals = Array.from(document.querySelectorAll(".modal-backdrop:not([hidden])"));
  return openModals[openModals.length - 1] || null;
}

function updateMobileOverlayState() {
  const overlay = getOpenMobileOverlay();
  document.body.classList.toggle("mobile-overlay-open", Boolean(overlay));
  if (overlay && !overlay.contains(document.activeElement)) {
    overlay.querySelector(focusableOverlaySelector)?.focus();
  }
}

function keepFocusInsideMobileOverlayOnFocus(event) {
  const overlay = getOpenMobileOverlay();
  if (overlay && !overlay.contains(event.target)) {
    overlay.querySelector(focusableOverlaySelector)?.focus();
  }
}

function keepFocusInsideMobileOverlay(event) {
  const overlay = getOpenMobileOverlay();
  if (!overlay) {
    return;
  }

  if (!overlay.contains(document.activeElement)) {
    event.preventDefault();
    overlay.querySelector(focusableOverlaySelector)?.focus();
    return;
  }

  if (event.key !== "Tab") {
    return;
  }

  const focusableElements = Array.from(overlay.querySelectorAll(focusableOverlaySelector));
  if (!focusableElements.length) {
    event.preventDefault();
    overlay.focus();
    return;
  }

  const firstFocusable = focusableElements[0];
  const lastFocusable = focusableElements[focusableElements.length - 1];
  if (event.shiftKey && document.activeElement === firstFocusable) {
    event.preventDefault();
    lastFocusable.focus();
  } else if (!event.shiftKey && document.activeElement === lastFocusable) {
    event.preventDefault();
    firstFocusable.focus();
  }
}

function resetMobileDashboardView() {
  if (!isMobileAppView()) {
    return;
  }

  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    });
  });
}

function onQuickAddBackdropClick(event) {
  if (!isMobileAppView() || !els.appShell?.classList.contains("quick-add-open")) {
    return;
  }

  if (event.target !== els.workspaceTools) {
    return;
  }

  closeQuickAddModal();
}

function hydrateSidebarState() {
  if (!els.appShell || !els.sidebarToggleButton) {
    return;
  }

  const isCollapsed = window.localStorage.getItem("pulse.sidebarCollapsed") === "true";
  setSidebarCollapsed(isCollapsed);
}

function setSidebarCollapsed(isCollapsed) {
  if (!els.appShell || !els.sidebarToggleButton) {
    return;
  }

  els.appShell.classList.toggle("sidebar-collapsed", isCollapsed);
  els.sidebarToggleButton.textContent = isCollapsed ? "Expand" : "Collapse";
  els.sidebarToggleButton.setAttribute("aria-expanded", isCollapsed ? "false" : "true");
  els.sidebarToggleButton.setAttribute("aria-label", isCollapsed ? "Expand Sidebar" : "Collapse Sidebar");
}

function toggleSidebarCollapsed() {
  if (!els.appShell) {
    return;
  }

  const isCollapsed = !els.appShell.classList.contains("sidebar-collapsed");
  setSidebarCollapsed(isCollapsed);
  window.localStorage.setItem("pulse.sidebarCollapsed", String(isCollapsed));
}

function onOpenUserProfile() {
  openUserProfileModal();
}

function openUserProfileModal() {
  if (!els.userProfileModal) {
    return;
  }

  if (els.userProfileDisplayName) {
    els.userProfileDisplayName.textContent = state.currentUser.displayName || "-";
  }
  if (els.userProfileCurrentPin) {
    els.userProfileCurrentPin.value = "";
  }
  if (els.userProfileNewPin) {
    els.userProfileNewPin.value = "";
  }
  if (els.userProfileConfirmPin) {
    els.userProfileConfirmPin.value = "";
  }
  if (els.userProfileMessage) {
    els.userProfileMessage.textContent = "";
  }

  els.userProfileModal.hidden = false;
}

function closeUserProfileModal() {
  if (!els.userProfileModal) {
    return;
  }
  els.userProfileModal.hidden = true;
}

async function onSaveUserProfilePin() {
  const currentPin = String(els.userProfileCurrentPin?.value || "").trim();
  const newPin = String(els.userProfileNewPin?.value || "").trim();
  const confirmPin = String(els.userProfileConfirmPin?.value || "").trim();

  if (!/^\d{4}$/.test(newPin)) {
    setUserProfileMessage("New PIN Must Be 4 Digits.", true);
    return;
  }

  if (newPin !== confirmPin) {
    setUserProfileMessage("New PIN And Confirmation Do Not Match.", true);
    return;
  }

  try {
    const response = await apiFetch("/api/me/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPin, newPin })
    });

    if (!response.ok) {
      throw new Error(await getErrorMessage(response, "Could Not Update PIN"));
    }

    setUserProfileMessage("PIN Updated Successfully.", false);
    if (els.userProfileCurrentPin) {
      els.userProfileCurrentPin.value = "";
    }
    if (els.userProfileNewPin) {
      els.userProfileNewPin.value = "";
    }
    if (els.userProfileConfirmPin) {
      els.userProfileConfirmPin.value = "";
    }
  } catch (error) {
    setUserProfileMessage(error.message || "Could Not Update PIN.", true);
  }
}

function setUserProfileMessage(message, isError) {
  if (!els.userProfileMessage) {
    return;
  }
  els.userProfileMessage.textContent = message;
  els.userProfileMessage.style.color = isError ? "#ff4766" : "#35ff86";
}

function openUserManagementModal() {
  if (!els.userManagementModal) {
    return;
  }

  if (els.newUserDisplayName) {
    els.newUserDisplayName.value = "";
  }
  if (els.newUserPin) {
    els.newUserPin.value = "";
  }
  if (els.userManagementMessage) {
    els.userManagementMessage.textContent = "";
  }

  els.userManagementModal.hidden = false;
  refreshUserManagementList();
}

function closeUserManagementModal() {
  if (!els.userManagementModal) {
    return;
  }
  els.userManagementModal.hidden = true;
}

async function refreshUserManagementList() {
  if (!els.userManagementBody) {
    return;
  }

  els.userManagementBody.innerHTML = '<tr><td colspan="4" class="empty-state">Loading...</td></tr>';

  try {
    const response = await apiFetch("/api/users");
    if (!response.ok) {
      throw new Error(await getErrorMessage(response, "Could Not Load Users"));
    }

    const users = await response.json();
    if (!Array.isArray(users) || !users.length) {
      els.userManagementBody.innerHTML = '<tr><td colspan="4" class="empty-state">No Users Found.</td></tr>';
      return;
    }

    els.userManagementBody.innerHTML = users
      .map((user) => `
        <tr>
          <td>${escapeHtml(user.displayName)}</td>
          <td>${user.isAdmin ? "Admin" : "Member"}</td>
          <td>${formatDateForDisplay(new Date(Number(user.createdAt)).toISOString().slice(0, 10))}</td>
          <td class="user-management-actions">
            <button class="mini-btn icon-action-btn" type="button" data-action="reset-onboarding" data-user-id="${escapeHtml(user.id)}" aria-label="Reset setup tour for ${escapeHtml(user.displayName)}" title="Reset setup tour">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 11a8 8 0 1 0 2 5.3"/><path d="M20 4v7h-7"/></svg>
            </button>
            <button class="mini-btn icon-action-btn delete-action-btn" type="button" data-action="delete-user" data-user-id="${escapeHtml(user.id)}" data-user-name="${escapeHtml(user.displayName)}" aria-label="Delete ${escapeHtml(user.displayName)}" title="Delete user">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>
            </button>
          </td>
        </tr>
      `)
      .join("");
  } catch (error) {
    els.userManagementBody.innerHTML = `<tr><td colspan="4" class="empty-state">${escapeHtml(error.message || "Could Not Load Users.")}</td></tr>`;
  }
}

async function onUserManagementAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  if (button.dataset.action === "delete-user") {
    const userName = button.dataset.userName || "this user";
    if (!window.confirm(`Delete ${userName}? Their transactions, trips, and category setup will also be deleted.`)) {
      return;
    }
  }

  button.disabled = true;
  try {
    const isDelete = button.dataset.action === "delete-user";
    const response = await apiFetch(
      isDelete
        ? `/api/users/${encodeURIComponent(button.dataset.userId)}`
        : `/api/users/${encodeURIComponent(button.dataset.userId)}/onboarding-reset`,
      { method: isDelete ? "DELETE" : "POST" }
    );
    if (!response.ok) {
      throw new Error(await getErrorMessage(response, isDelete ? "Could Not Delete User" : "Could Not Reset Onboarding"));
    }
    setUserManagementMessage(isDelete ? "User Deleted." : "Setup Tour Reset For User.", false);
    await refreshUserManagementList();
  } catch (error) {
    setUserManagementMessage(error.message || "Could Not Complete User Action.", true);
    button.disabled = false;
  }
}

async function onCreateUser() {
  const displayName = String(els.newUserDisplayName?.value || "").trim();
  const pin = String(els.newUserPin?.value || "").trim();

  if (!displayName) {
    setUserManagementMessage("Display Name Is Required.", true);
    return;
  }

  if (!/^\d{4}$/.test(pin)) {
    setUserManagementMessage("PIN Must Be 4 Digits.", true);
    return;
  }

  try {
    const response = await apiFetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName, pin })
    });

    if (!response.ok) {
      throw new Error(await getErrorMessage(response, "Could Not Create User"));
    }

    setUserManagementMessage(`User Created: ${displayName}`, false);
    if (els.newUserDisplayName) {
      els.newUserDisplayName.value = "";
    }
    if (els.newUserPin) {
      els.newUserPin.value = "";
    }
    refreshUserManagementList();
  } catch (error) {
    setUserManagementMessage(error.message || "Could Not Create User.", true);
  }
}

function setUserManagementMessage(message, isError) {
  if (!els.userManagementMessage) {
    return;
  }
  els.userManagementMessage.textContent = message;
  els.userManagementMessage.style.color = isError ? "#ff4766" : "#35ff86";
}

async function refreshCurrentUser() {
  try {
    const response = await apiFetch("/api/me");
    if (!response.ok) {
      return;
    }

    const data = await response.json();
    state.currentUser.displayName = data.displayName || "";
    state.currentUser.isAdmin = Boolean(data.isAdmin);
    state.currentUser.needsOnboarding = Boolean(data.needsOnboarding);
    if (els.currentUserGreeting) {
      const firstName = state.currentUser.displayName.trim().split(/\s+/)[0] || "";
      els.currentUserGreeting.textContent = firstName ? `Welcome back, ${firstName}` : "";
    }
  } catch {
    // Leave currentUser at its defaults if this fails; UI simply won't show admin-only controls.
  }

  if (els.openUserManagementButton) {
    els.openUserManagementButton.hidden = !state.currentUser.isAdmin;
  }
}

let onboardingModel = null;
let onboardingActiveType = "income";
let onboardingStep = "income";

function syncMobileBottomNavVisibility() {
  if (!els.mobileBottomNav) {
    return;
  }

  const hiddenByScreen = els.onboardingScreen && !els.onboardingScreen.hidden;
  const hiddenByTour = els.dashboardTour && !els.dashboardTour.hidden;
  const hiddenByQuickAdd = els.appShell?.classList.contains("quick-add-open");
  els.mobileBottomNav.classList.toggle("is-hidden", Boolean(hiddenByScreen || hiddenByTour || hiddenByQuickAdd));
}

function openOnboardingScreen() {
  if (!els.onboardingScreen) {
    return;
  }

  onboardingModel = JSON.parse(JSON.stringify(CATEGORY_MODEL));
  for (const type of ["income", "expense"]) {
    for (const group of onboardingModel[type] || []) {
      for (const subcategory of group.subcategories || []) {
        subcategory.keywords = [];
      }
    }
  }
  onboardingActiveType = "income";
  onboardingStep = "income";
  els.appShell.hidden = true;
  els.onboardingScreen.hidden = false;
  syncMobileBottomNavVisibility();
  renderOnboardingBuilder();
}

function renderOnboardingBuilder() {
  if (!els.onboardingBuilder || !onboardingModel) {
    return;
  }

  document.querySelectorAll("[data-onboarding-type]").forEach((button) => {
    const active = button.dataset.onboardingType === onboardingActiveType;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", active ? "true" : "false");
    button.disabled = button.dataset.onboardingType !== onboardingActiveType;
  });
  els.onboardingBuilder.innerHTML = (onboardingModel[onboardingActiveType] || []).map((group, groupIndex) => `
    <article class="onboarding-builder-card">
      <div class="onboarding-builder-card-header">
        <label class="onboarding-field onboarding-parent-field">
          <span class="onboarding-field-label"><strong>Category</strong></span>
          <input type="text" data-onboarding-parent-name="${groupIndex}" value="${escapeHtml(group.name)}" placeholder="e.g. Home">
        </label>
        <button class="danger-btn" type="button" data-onboarding-action="delete-parent" data-group-index="${groupIndex}">Delete parent</button>
      </div>
      <div class="onboarding-subcategory-heading">
        <span><strong>Subcategories</strong></span>
      </div>
      <div class="onboarding-subcategory-list">
        ${(group.subcategories || []).map((sub, subIndex) => `
          <div class="onboarding-subcategory-row">
            <label class="onboarding-field">
              <span class="onboarding-field-label"><strong>Subcategory name</strong></span>
              <input type="text" data-onboarding-sub-name="${groupIndex}:${subIndex}" value="${escapeHtml(sub.name)}" placeholder="e.g. Rent">
            </label>
            <button class="ghost-btn onboarding-delete-subcategory" type="button" data-onboarding-action="delete-subcategory" data-group-index="${groupIndex}" data-sub-index="${subIndex}" aria-label="Delete subcategory">Remove</button>
          </div>
        `).join("")}
      </div>
      <button class="ghost-btn onboarding-add-subcategory" type="button" data-onboarding-action="add-subcategory" data-group-index="${groupIndex}">+ Add subcategory</button>
    </article>
  `).join("") || '<p class="onboarding-empty-state">No parent categories yet. Add one below to get started.</p>';

  if (els.onboardingScreenStep) {
    els.onboardingScreenStep.textContent = onboardingStep === "income"
      ? "Income setup"
      : "Expense setup";
  }
  if (els.finishOnboardingSetupButton) {
    els.finishOnboardingSetupButton.textContent = onboardingStep === "income"
      ? "Next: Expenses"
      : "Save & Enter Pulse";
  }
}

function onOnboardingBuilderInput(event) {
  const input = event.target;
  if (input.matches("[data-onboarding-parent-name]")) {
    onboardingModel[onboardingActiveType][Number(input.dataset.onboardingParentName)].name = input.value;
    return;
  }
  const subMatch = input.dataset.onboardingSubName?.split(":");
  if (subMatch) {
    onboardingModel[onboardingActiveType][Number(subMatch[0])].subcategories[Number(subMatch[1])].name = input.value;
  }
}

function onOnboardingBuilderAction(event) {
  const button = event.target.closest("[data-onboarding-action]");
  if (!button) {
    return;
  }
  const groups = onboardingModel[onboardingActiveType];
  const groupIndex = Number(button.dataset.groupIndex);
  if (button.dataset.onboardingAction === "delete-parent") {
    groups.splice(groupIndex, 1);
  } else if (button.dataset.onboardingAction === "add-subcategory") {
    groups[groupIndex].subcategories.push({ name: "", keywords: [] });
  } else if (button.dataset.onboardingAction === "delete-subcategory") {
    groups[groupIndex].subcategories.splice(Number(button.dataset.subIndex), 1);
  }
  renderOnboardingBuilder();
}

function addOnboardingParent() {
  onboardingModel[onboardingActiveType].push({
    name: "",
    subcategories: [{ name: "", keywords: [] }]
  });
  renderOnboardingBuilder();
  requestAnimationFrame(() => {
    els.onboardingBuilder.querySelector("[data-onboarding-parent-name]:last-of-type")?.focus();
  });
}

async function finishOnboardingSetup() {
  if (!els.finishOnboardingSetupButton || els.finishOnboardingSetupButton.disabled) {
    return;
  }

  const selectedModel = normalizeCategoryModelShape(onboardingModel || {});
  const missingField = findFirstInvalidOnboardingField(onboardingActiveType);
  if (missingField) {
    setOnboardingSetupMessage(`Add a name for this ${onboardingActiveType} category.`, true);
    focusOnboardingField(missingField);
    return;
  }

  if (onboardingStep === "income") {
    onboardingStep = "expense";
    onboardingActiveType = "expense";
    setOnboardingSetupMessage("", false);
    renderOnboardingBuilder();
    requestAnimationFrame(() => els.onboardingBuilder?.querySelector("input")?.focus());
    return;
  }

  if (!isValidCategoryModel(selectedModel)) {
    setOnboardingSetupMessage("Add at least one named parent and one named subcategory for both Expenses and Income.", true);
    onboardingActiveType = selectedModel.income.some((group) => group.name && group.subcategories.some((sub) => sub.name))
      ? "expense"
      : "income";
    onboardingStep = onboardingActiveType;
    renderOnboardingBuilder();
    focusOnboardingField(findFirstInvalidOnboardingField(onboardingActiveType));
    return;
  }

  els.finishOnboardingSetupButton.disabled = true;
  setOnboardingSetupMessage("Saving your personal setup…", false);
  try {
    const response = await apiFetch("/api/category-model", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: selectedModel })
    });
    if (!response.ok) {
      throw new Error(await getErrorMessage(response, "Could Not Save Categories"));
    }
    CATEGORY_MODEL = normalizeCategoryModelShape(await response.json());
    state.currentUser.needsOnboarding = false;
    els.onboardingScreen.hidden = true;
    els.appShell.hidden = false;
    syncMobileBottomNavVisibility();
    populateParentCategories(els.entryType?.value || "expense");
    suggestCategoryFromDescription();
    setOnboardingSetupMessage("", false);
    openDashboardTour();
  } catch (error) {
    setOnboardingSetupMessage(error.message || "Could Not Save Categories.", true);
  } finally {
    els.finishOnboardingSetupButton.disabled = false;
  }
}

function setOnboardingSetupMessage(message, isError) {
  if (!els.onboardingSetupMessage) {
    return;
  }
  els.onboardingSetupMessage.textContent = message;
  els.onboardingSetupMessage.style.color = isError ? "#ff4766" : "#86ffb8";
}

function findFirstInvalidOnboardingField(type) {
  const groups = onboardingModel?.[type] || [];
  for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
    const group = groups[groupIndex];
    if (!String(group.name || "").trim()) {
      return `[data-onboarding-parent-name="${groupIndex}"]`;
    }
    if (!(group.subcategories || []).length) {
      return `[data-onboarding-action="add-subcategory"][data-group-index="${groupIndex}"]`;
    }
    for (let subIndex = 0; subIndex < (group.subcategories || []).length; subIndex += 1) {
      if (!String(group.subcategories[subIndex].name || "").trim()) {
        return `[data-onboarding-sub-name="${groupIndex}:${subIndex}"]`;
      }
    }
  }
  return groups.length ? null : "#addOnboardingParentButton";
}

function focusOnboardingField(selector) {
  if (!selector || !els.onboardingBuilder) {
    return;
  }
  requestAnimationFrame(() => {
    const field = els.onboardingBuilder.querySelector(selector) || document.querySelector(selector);
    if (!field) {
      return;
    }
    field.scrollIntoView({ behavior: "smooth", block: "center" });
    field.focus();
  });
}

const dashboardTourSteps = [
  {
    title: "Start with Quick Add",
    body: "Use Quick Add to record income or expenses. Pulse will use the categories you just chose, and you can add keywords later when you are ready."
  },
  {
    title: "Watch your rhythm",
    body: "The summary cards and charts show your income, spending, net balance, and savings rate for the current month and year."
  },
  {
    title: "Find anything quickly",
    body: "Use the transaction log, search, filters, and edit actions to keep your records accurate. Data also includes import, export, and backup tools."
  },
  {
    title: "Make it yours over time",
    body: "Settings is where you can rename categories, add more subcategories, and teach Pulse keywords for automatic suggestions."
  }
];
let dashboardTourStepIndex = 0;

function openDashboardTour() {
  if (!els.dashboardTour) {
    return;
  }

  dashboardTourStepIndex = 0;
  renderDashboardTourStep();
  els.dashboardTour.hidden = false;
  syncMobileBottomNavVisibility();
}

function renderDashboardTourStep() {
  const step = dashboardTourSteps[dashboardTourStepIndex];
  if (!step || !els.dashboardTourContent || !els.dashboardTourStepLabel || !els.dashboardTourNextButton) {
    return;
  }

  els.dashboardTourStepLabel.textContent = `${dashboardTourStepIndex + 1} of ${dashboardTourSteps.length}`;
  els.dashboardTourContent.innerHTML = `
    <h2>${escapeHtml(step.title)}</h2>
    <p>${escapeHtml(step.body)}</p>
  `;
  els.dashboardTourNextButton.textContent = dashboardTourStepIndex === dashboardTourSteps.length - 1
    ? "Start Using Pulse"
    : "Next";
}

function advanceDashboardTour() {
  if (dashboardTourStepIndex >= dashboardTourSteps.length - 1) {
    closeDashboardTour();
    return;
  }

  dashboardTourStepIndex += 1;
  renderDashboardTourStep();
}

function closeDashboardTour() {
  if (els.dashboardTour) {
    els.dashboardTour.hidden = true;
  }
  syncMobileBottomNavVisibility();
}

function onOpenSettings() {
  openSettingsModal();
}

function isValidCategoryModel(model) {
  if (!model || typeof model !== "object") {
    return false;
  }

  for (const type of ["income", "expense"]) {
    if (!Array.isArray(model[type]) || !model[type].length) {
      return false;
    }

    for (const group of model[type]) {
      if (!group || typeof group !== "object" || !String(group.name || "").trim()) {
        return false;
      }

      if (!Array.isArray(group.subcategories) || !group.subcategories.length) {
        return false;
      }

      for (const sub of group.subcategories) {
        if (!sub || typeof sub !== "object" || !String(sub.name || "").trim()) {
          return false;
        }
        if (!Array.isArray(sub.keywords)) {
          return false;
        }
      }
    }
  }

  return true;
}

function normalizeCategoryModelShape(model) {
  return {
    income: (model.income || []).map((group) => ({
      name: String(group.name || "").trim(),
      subcategories: (group.subcategories || []).map((sub) => ({
        name: String(sub.name || "").trim(),
        keywords: (sub.keywords || []).map((keyword) => String(keyword || "").trim()).filter(Boolean)
      }))
    })),
    expense: (model.expense || []).map((group) => ({
      name: String(group.name || "").trim(),
      subcategories: (group.subcategories || []).map((sub) => ({
        name: String(sub.name || "").trim(),
        keywords: (sub.keywords || []).map((keyword) => String(keyword || "").trim()).filter(Boolean)
      }))
    }))
  };
}

function migrateCategoryModelLabels(model) {
  if (!model || typeof model !== "object") {
    return model;
  }

  const copy = JSON.parse(JSON.stringify(model));
  const expenseGroups = Array.isArray(copy.expense) ? copy.expense : [];

  for (const group of expenseGroups) {
    if (!Array.isArray(group?.subcategories)) {
      continue;
    }

    if (group.name === "Car") {
      group.subcategories = group.subcategories.map((sub) => (
        sub.name === "Other" ? { ...sub, name: "Other Car" } : sub
      ));
    }

    if (group.name === "Travel") {
      group.subcategories = group.subcategories.map((sub) => (
        sub.name === "Rental" ? { ...sub, name: "Transportation" } : sub
      ));
    }
  }

  return copy;
}

async function hydrateCategoryModel() {
  try {
    const response = await apiFetch("/api/category-model");
    if (response.ok) {
      const parsed = normalizeCategoryModelShape(migrateCategoryModelLabels(await response.json()));
      if (isValidCategoryModel(parsed)) {
        CATEGORY_MODEL = parsed;
        return;
      }
    }
  } catch {
    // Use the default model when the category endpoint is temporarily unavailable.
  }

  CATEGORY_MODEL = JSON.parse(JSON.stringify(DEFAULT_CATEGORY_MODEL));
}

function openSettingsModal() {
  if (!els.settingsModal) {
    return;
  }

  settingsState.draftModel = JSON.parse(JSON.stringify(CATEGORY_MODEL));
  settingsState.type = settingsState.draftModel.expense?.length ? "expense" : "income";
  settingsState.parentName = "";
  settingsState.subcategoryName = "";

  renderSettingsEditor();
  els.settingsModal.hidden = false;
}

function closeSettingsModal() {
  if (!els.settingsModal) {
    return;
  }

  els.settingsModal.hidden = true;
}

function getSettingsGroups(type) {
  return settingsState.draftModel?.[type] || [];
}

function syncSettingsSelections() {
  const groups = getSettingsGroups(settingsState.type);
  if (!groups.length) {
    settingsState.parentName = "";
    settingsState.subcategoryName = "";
    return;
  }

  if (!groups.some((group) => group.name === settingsState.parentName)) {
    settingsState.parentName = groups[0].name;
  }

  const group = groups.find((item) => item.name === settingsState.parentName);
  const subs = group?.subcategories || [];
  if (!subs.length) {
    settingsState.subcategoryName = "";
    return;
  }

  if (!subs.some((sub) => sub.name === settingsState.subcategoryName)) {
    settingsState.subcategoryName = subs[0].name;
  }
}

function getSelectedSettingsGroup() {
  const groups = getSettingsGroups(settingsState.type);
  return groups.find((group) => group.name === settingsState.parentName) || null;
}

function getSelectedSettingsSubcategory() {
  const group = getSelectedSettingsGroup();
  if (!group) {
    return null;
  }

  return group.subcategories.find((sub) => sub.name === settingsState.subcategoryName) || null;
}

function renderSettingsSelectors() {
  if (!els.settingsTypeSelect || !els.settingsParentSelect || !els.settingsSubcategorySelect) {
    return;
  }

  els.settingsTypeSelect.value = settingsState.type;
  const groups = getSettingsGroups(settingsState.type);

  els.settingsParentSelect.innerHTML = groups
    .map((group) => `<option value="${escapeHtml(group.name)}">${escapeHtml(group.name)}</option>`)
    .join("");
  els.settingsParentSelect.value = settingsState.parentName;

  const selectedGroup = getSelectedSettingsGroup();
  const subcategories = selectedGroup?.subcategories || [];
  els.settingsSubcategorySelect.innerHTML = subcategories
    .map((sub) => `<option value="${escapeHtml(sub.name)}">${escapeHtml(sub.name)}</option>`)
    .join("");
  els.settingsSubcategorySelect.value = settingsState.subcategoryName;
}

function renderSettingsKeywords() {
  if (!els.settingsKeywordsList) {
    return;
  }

  const selectedSub = getSelectedSettingsSubcategory();
  if (!selectedSub) {
    els.settingsKeywordsList.innerHTML = '<span class="empty-state">Select A Subcategory To Manage Keywords.</span>';
    return;
  }

  const keywords = selectedSub.keywords || [];
  if (!keywords.length) {
    els.settingsKeywordsList.innerHTML = '<span class="empty-state">No Keywords Yet.</span>';
    return;
  }

  els.settingsKeywordsList.innerHTML = keywords
    .map((keyword) => `<span class="settings-keyword-chip">${escapeHtml(keyword)}<button type="button" data-action="remove-keyword" data-keyword="${escapeHtml(keyword)}">x</button></span>`)
    .join("");
}

function renderSettingsVariablesTable() {
  if (!els.settingsModelTableBody) {
    return;
  }

  const rows = [];
  for (const type of ["income", "expense"]) {
    for (const group of getSettingsGroups(type)) {
      for (const sub of group.subcategories) {
        rows.push(`
          <tr>
            <td>${escapeHtml(toTitleCase(type))}</td>
            <td>${escapeHtml(group.name)}</td>
            <td>${escapeHtml(sub.name)}</td>
            <td class="settings-keyword-cell">${escapeHtml((sub.keywords || []).join(", ") || "-")}</td>
          </tr>
        `);
      }
    }
  }

  els.settingsModelTableBody.innerHTML = rows.length
    ? rows.join("")
    : '<tr><td colspan="4" class="empty-state">No Variables Configured.</td></tr>';
}

function renderSettingsEditor() {
  if (!settingsState.draftModel) {
    return;
  }

  syncSettingsSelections();
  renderSettingsSelectors();
  renderSettingsKeywords();
  renderSettingsVariablesTable();
}

function onSettingsTypeChange() {
  settingsState.type = els.settingsTypeSelect?.value === "income" ? "income" : "expense";
  settingsState.parentName = "";
  settingsState.subcategoryName = "";
  renderSettingsEditor();
}

function onSettingsParentChange() {
  settingsState.parentName = String(els.settingsParentSelect?.value || "");
  settingsState.subcategoryName = "";
  renderSettingsEditor();
}

function onSettingsSubcategoryChange() {
  settingsState.subcategoryName = String(els.settingsSubcategorySelect?.value || "");
  renderSettingsKeywords();
}

async function onAddParentCategory() {
  const rawName = await requestPrompt({
    title: "Add Parent Category",
    message: "Enter Parent Category Name:",
    confirmText: "Add",
    cancelText: "Cancel",
    initialValue: ""
  });

  const name = String(rawName || "").trim();
  if (!name) {
    return;
  }

  const groups = getSettingsGroups(settingsState.type);
  if (groups.some((group) => group.name.toLowerCase() === name.toLowerCase())) {
    setImportMessage("Parent Category Already Exists.", true);
    return;
  }

  groups.push({ name, subcategories: [{ name: "Other", keywords: [] }] });
  settingsState.parentName = name;
  settingsState.subcategoryName = "Other";
  renderSettingsEditor();
}

async function onRenameParentCategory() {
  const group = getSelectedSettingsGroup();
  if (!group) {
    return;
  }

  const rawName = await requestPrompt({
    title: "Rename Parent Category",
    message: "Enter New Parent Category Name:",
    confirmText: "Save",
    cancelText: "Cancel",
    initialValue: group.name
  });

  const nextName = String(rawName || "").trim();
  if (!nextName || nextName === group.name) {
    return;
  }

  const groups = getSettingsGroups(settingsState.type);
  if (groups.some((item) => item !== group && item.name.toLowerCase() === nextName.toLowerCase())) {
    setImportMessage("Parent Category Already Exists.", true);
    return;
  }

  group.name = nextName;
  settingsState.parentName = nextName;
  renderSettingsEditor();
}

async function onDeleteParentCategory() {
  const groups = getSettingsGroups(settingsState.type);
  const group = getSelectedSettingsGroup();
  if (!group) {
    return;
  }

  if (groups.length <= 1) {
    setImportMessage("At Least One Parent Category Is Required Per Type.", true);
    return;
  }

  const confirmed = await requestConfirm({
    title: "Delete Parent Category",
    message: `Delete ${group.name} And All Its Subcategories?`,
    confirmText: "Delete",
    tone: "danger"
  });

  if (!confirmed) {
    return;
  }

  settingsState.draftModel[settingsState.type] = groups.filter((item) => item !== group);
  settingsState.parentName = "";
  settingsState.subcategoryName = "";
  renderSettingsEditor();
}

async function onAddSubcategory() {
  const group = getSelectedSettingsGroup();
  if (!group) {
    return;
  }

  const rawName = await requestPrompt({
    title: "Add Subcategory",
    message: "Enter Subcategory Name:",
    confirmText: "Add",
    cancelText: "Cancel",
    initialValue: ""
  });

  const name = String(rawName || "").trim();
  if (!name) {
    return;
  }

  if (group.subcategories.some((sub) => sub.name.toLowerCase() === name.toLowerCase())) {
    setImportMessage("Subcategory Already Exists In This Parent.", true);
    return;
  }

  group.subcategories.push({ name, keywords: [] });
  settingsState.subcategoryName = name;
  renderSettingsEditor();
}

async function onRenameSubcategory() {
  const group = getSelectedSettingsGroup();
  const sub = getSelectedSettingsSubcategory();
  if (!group || !sub) {
    return;
  }

  const rawName = await requestPrompt({
    title: "Rename Subcategory",
    message: "Enter New Subcategory Name:",
    confirmText: "Save",
    cancelText: "Cancel",
    initialValue: sub.name
  });

  const nextName = String(rawName || "").trim();
  if (!nextName || nextName === sub.name) {
    return;
  }

  if (group.subcategories.some((item) => item !== sub && item.name.toLowerCase() === nextName.toLowerCase())) {
    setImportMessage("Subcategory Already Exists In This Parent.", true);
    return;
  }

  sub.name = nextName;
  settingsState.subcategoryName = nextName;
  renderSettingsEditor();
}

async function onDeleteSubcategory() {
  const group = getSelectedSettingsGroup();
  const sub = getSelectedSettingsSubcategory();
  if (!group || !sub) {
    return;
  }

  if (group.subcategories.length <= 1) {
    setImportMessage("At Least One Subcategory Is Required Per Parent.", true);
    return;
  }

  const confirmed = await requestConfirm({
    title: "Delete Subcategory",
    message: `Delete ${sub.name}?`,
    confirmText: "Delete",
    tone: "danger"
  });

  if (!confirmed) {
    return;
  }

  group.subcategories = group.subcategories.filter((item) => item !== sub);
  settingsState.subcategoryName = "";
  renderSettingsEditor();
}

function onAddKeyword() {
  const sub = getSelectedSettingsSubcategory();
  if (!sub || !els.newKeywordInput) {
    return;
  }

  const keyword = String(els.newKeywordInput.value || "").trim().toLowerCase();
  if (!keyword) {
    return;
  }

  if (sub.keywords.some((item) => item.toLowerCase() === keyword)) {
    setImportMessage("Keyword Already Exists For This Subcategory.", true);
    return;
  }

  sub.keywords.push(keyword);
  els.newKeywordInput.value = "";
  renderSettingsEditor();
}

function onSettingsKeywordAction(event) {
  const button = event.target.closest("button[data-action='remove-keyword']");
  if (!button) {
    return;
  }

  const keyword = String(button.dataset.keyword || "").trim().toLowerCase();
  if (!keyword) {
    return;
  }

  const sub = getSelectedSettingsSubcategory();
  if (!sub) {
    return;
  }

  sub.keywords = sub.keywords.filter((item) => item.toLowerCase() !== keyword);
  renderSettingsEditor();
}

async function saveCategoryModelFromUi() {
  const parsed = normalizeCategoryModelShape(settingsState.draftModel || {});

  if (!isValidCategoryModel(parsed)) {
    setImportMessage("Category Model Must Include Income/Expense Groups With Named Subcategories.", true);
    return;
  }

  try {
    const response = await apiFetch("/api/category-model", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: parsed })
    });
    if (!response.ok) {
      throw new Error(await getErrorMessage(response, "Could Not Save Category Settings"));
    }
    CATEGORY_MODEL = normalizeCategoryModelShape(await response.json());
  } catch (error) {
    setImportMessage(error.message || "Could Not Save Category Settings.", true);
    return;
  }

  const activeType = els.entryType?.value || "expense";
  const selectedParent = els.parentCategorySelect?.value;
  populateParentCategories(activeType, selectedParent);
  suggestCategoryFromDescription();
  render();

  closeSettingsModal();
  setImportMessage("Category Settings Saved.", false);
}

async function resetCategoryModelToDefault() {
  try {
    const response = await apiFetch("/api/category-model", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: DEFAULT_CATEGORY_MODEL })
    });
    if (!response.ok) {
      throw new Error(await getErrorMessage(response, "Could Not Reset Category Settings"));
    }
    CATEGORY_MODEL = normalizeCategoryModelShape(await response.json());
  } catch (error) {
    setImportMessage(error.message || "Could Not Reset Category Settings.", true);
    return;
  }

  settingsState.draftModel = JSON.parse(JSON.stringify(CATEGORY_MODEL));
  settingsState.parentName = "";
  settingsState.subcategoryName = "";
  if (!settingsState.type) {
    settingsState.type = "expense";
  }

  if (els.settingsModal && !els.settingsModal.hidden) {
    renderSettingsEditor();
  }

  const activeType = els.entryType?.value || "expense";
  populateParentCategories(activeType);
  suggestCategoryFromDescription();
  render();
  setImportMessage("Category Settings Reset To Default.", false);
}

function hydrateSavingsGoal() {
  try {
    const raw = window.localStorage.getItem(SAVINGS_GOAL_STORAGE_KEY);
    if (!raw) {
      return;
    }

    const parsed = JSON.parse(raw);
    const name = String(parsed?.name || "").trim();
    const targetAmount = Number(parsed?.targetAmount || 0);
    const bufferMonths = Number.isFinite(Number(parsed?.bufferMonths)) ? Number(parsed?.bufferMonths) : 2;
    if (!name || !Number.isFinite(targetAmount) || targetAmount <= 0) {
      return;
    }

    state.savingsGoal = {
      name,
      targetAmount,
      bufferMonths: Math.max(0, Math.min(24, Math.round(bufferMonths)))
    };
  } catch {
    // Ignore malformed saved state and keep defaults.
  }
}

function persistSavingsGoal() {
  if (!state.savingsGoal.name || state.savingsGoal.targetAmount <= 0) {
    window.localStorage.removeItem(SAVINGS_GOAL_STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(SAVINGS_GOAL_STORAGE_KEY, JSON.stringify(state.savingsGoal));
}

function openSavingsModal() {
  if (!els.savingsModal) {
    return;
  }

  els.savingsGoalName.value = state.savingsGoal.name;
  els.savingsGoalAmount.value = state.savingsGoal.targetAmount > 0 ? String(state.savingsGoal.targetAmount) : "";
  els.savingsBufferMonths.value = String(Math.max(0, Math.min(24, Math.round(state.savingsGoal.bufferMonths || 2))));
  renderSavingsInsights();
  els.savingsModal.hidden = false;
}

function closeSavingsModal() {
  if (!els.savingsModal) {
    return;
  }

  els.savingsModal.hidden = true;
}

function saveSavingsGoal() {
  const name = String(els.savingsGoalName.value || "").trim();
  const targetAmount = Number(els.savingsGoalAmount.value);
  const bufferMonths = Math.round(Number(els.savingsBufferMonths.value));

  if (!name) {
    setImportMessage("Savings Goal Name Is Required.", true);
    return;
  }

  if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
    setImportMessage("Savings Target Must Be Greater Than 0.", true);
    return;
  }

  if (!Number.isFinite(bufferMonths) || bufferMonths < 0 || bufferMonths > 24) {
    setImportMessage("Comfort Buffer Months Must Be Between 0 And 24.", true);
    return;
  }

  state.savingsGoal = { name, targetAmount, bufferMonths };
  persistSavingsGoal();
  renderSavingsInsights();
  setImportMessage("Savings Goal Saved.", false);
}

function getSavingsMetrics() {
  let totalIncome = 0;
  let totalSpending = 0;
  const monthTotals = new Map();

  for (const tx of state.transactions) {
    const amount = Number(tx.amount || 0);
    if (!Number.isFinite(amount)) {
      continue;
    }

    if (tx.type === "income") {
      totalIncome += amount;
    } else {
      totalSpending += amount;
    }

    const key = String(tx.date || "").slice(0, 7);
    if (!monthTotals.has(key)) {
      monthTotals.set(key, { income: 0, spending: 0 });
    }

    const bucket = monthTotals.get(key);
    if (tx.type === "income") {
      bucket.income += amount;
    } else {
      bucket.spending += amount;
    }
  }

  const monthsTracked = monthTotals.size;
  const currentSaved = totalIncome - totalSpending;
  const avgMonthlyIncome = monthsTracked > 0 ? totalIncome / monthsTracked : 0;
  const avgMonthlySpending = monthsTracked > 0 ? totalSpending / monthsTracked : 0;
  const avgMonthlyNet = monthsTracked > 0 ? currentSaved / monthsTracked : 0;
  const spendingRatio = totalIncome > 0 ? totalSpending / totalIncome : 0;

  const target = Number(state.savingsGoal.targetAmount || 0);
  const bufferMonths = Math.max(0, Math.min(24, Math.round(Number(state.savingsGoal.bufferMonths || 2))));
  const comfortBuffer = avgMonthlySpending * bufferMonths;
  const comfortableSaved = Math.max(0, currentSaved - comfortBuffer);
  const requiredComfortTotal = target > 0 ? target + comfortBuffer : 0;
  const progressRaw = target > 0 ? (comfortableSaved / target) * 100 : 0;
  const progress = Math.max(0, Math.min(100, progressRaw));
  const remaining = target > 0 ? Math.max(0, target - comfortableSaved) : 0;
  const monthsToGoal = target > 0 && avgMonthlyNet > 0
    ? Math.ceil(Math.max(0, requiredComfortTotal - currentSaved) / avgMonthlyNet)
    : null;

  return {
    totalIncome,
    totalSpending,
    currentSaved,
    avgMonthlyIncome,
    avgMonthlySpending,
    avgMonthlyNet,
    spendingRatio,
    monthsTracked,
    target,
    bufferMonths,
    comfortBuffer,
    comfortableSaved,
    requiredComfortTotal,
    progress,
    remaining,
    monthsToGoal
  };
}

function renderSavingsInsights() {
  if (!els.savingsSummaryCards || !els.savingsInsightsList) {
    return;
  }

  const metrics = getSavingsMetrics();
  const goalName = state.savingsGoal.name || "No Goal Set";
  const targetText = metrics.target > 0 ? formatMoney(metrics.target) : "Set A Target";
  const remainingText = metrics.target > 0 ? formatMoney(metrics.remaining) : "-";
  const monthsText = metrics.monthsToGoal ? `${metrics.monthsToGoal} Month${metrics.monthsToGoal === 1 ? "" : "s"}` : "-";

  if (els.savingsProgressTitle && els.savingsProgressPercent && els.savingsProgressBar && els.savingsProgressStatus && els.savingsProgressPace) {
    const progress = metrics.target > 0 ? Math.round(metrics.progress) : 0;
    els.savingsProgressTitle.textContent = metrics.target > 0
      ? `${goalName} is ${progress}% funded`
      : "Set a goal to start tracking";
    els.savingsProgressPercent.textContent = metrics.target > 0 ? `${progress}%` : "—";
    els.savingsProgressBar.style.width = `${progress}%`;
    els.savingsProgressStatus.textContent = metrics.target > 0
      ? metrics.remaining > 0
        ? `${formatMoney(metrics.remaining)} left after your comfort buffer`
        : "Goal reached with your comfort buffer protected"
      : "Add a target and your transactions will do the math for you.";
    els.savingsProgressPace.textContent = metrics.avgMonthlyNet > 0
      ? `${formatMoney(metrics.avgMonthlyNet)} average monthly pace`
      : metrics.monthsTracked > 0
        ? "Build a positive monthly pace to see an estimate"
        : "";
  }

  els.savingsSummaryCards.innerHTML = `
    <article class="savings-card"><p>Target</p><h4>${targetText}</h4></article>
    <article class="savings-card"><p>Safe For Goal</p><h4>${formatMoney(metrics.comfortableSaved)}</h4></article>
    <article class="savings-card"><p>Remaining</p><h4>${remainingText}</h4></article>
    <article class="savings-card"><p>Est. Time To Goal</p><h4>${monthsText}</h4></article>
    <article class="savings-card"><p>Avg Monthly Spending</p><h4>${formatMoney(metrics.avgMonthlySpending)}</h4></article>
    <article class="savings-card"><p>Avg Monthly Net</p><h4>${formatMoney(metrics.avgMonthlyNet)}</h4></article>
  `;

  const insights = [];
  if (metrics.monthsTracked === 0) {
    insights.push("Add Transactions To Start Tracking Savings Insights.");
  } else {
    insights.push(`Tracking ${metrics.monthsTracked} Month${metrics.monthsTracked === 1 ? "" : "s"} Of Data.`);

    if (metrics.avgMonthlyNet > 0) {
      insights.push(`At Your Current Pace, You Add About ${formatMoney(metrics.avgMonthlyNet)} Per Month.`);
    } else if (metrics.avgMonthlyNet < 0) {
      insights.push(`Your Average Net Is ${formatMoney(metrics.avgMonthlyNet)} Per Month. Reduce Spending Or Increase Income To Reach The Goal.`);
    } else {
      insights.push("Your Monthly Net Is Around Break-Even. Any Spending Cuts Can Accelerate Progress.");
    }

    insights.push(`Comfort Rule: Reserve ${metrics.bufferMonths} Month${metrics.bufferMonths === 1 ? "" : "s"} Of Average Spending (${formatMoney(metrics.comfortBuffer)}) Before Counting Goal Progress.`);

    if (metrics.spendingRatio >= 0.85) {
      insights.push("Spending Is Using Most Of Income. Consider A Spending Cap For Top Expense Categories.");
    } else if (metrics.spendingRatio <= 0.65) {
      insights.push("Great Discipline: You Keep A Strong Gap Between Income And Spending.");
    } else {
      insights.push("You Are In A Balanced Zone. Small Weekly Cuts Can Still Improve Goal Speed.");
    }

    if (metrics.target > 0 && metrics.comfortableSaved >= metrics.target) {
      insights.push("Goal Reached Comfortably. You Hit The Target While Keeping A Safety Buffer.");
    } else if (metrics.target > 0 && metrics.monthsToGoal) {
      insights.push(`Estimated Comfortable Completion: About ${metrics.monthsToGoal} Month${metrics.monthsToGoal === 1 ? "" : "s"} At Current Averages.`);
    }
  }

  els.savingsInsightsList.innerHTML = insights.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
}

function onRecurrenceFrequencyChanged() {
  const isOneTime = els.recurrenceFrequency.value === "none";
  if (isOneTime) {
    els.recurrenceCount.value = "1";
    els.recurrenceCount.disabled = true;
    return;
  }

  els.recurrenceCount.disabled = false;
}

async function refreshTrips() {
  try {
    const response = await apiFetch("/api/trips");
    if (!response.ok) {
      throw new Error("Could Not Fetch Trips");
    }

    state.trips = await response.json();
    hydrateTripOptions();
  } catch {
    state.trips = [];
    hydrateTripOptions();
  }
}

function hydrateTripOptions() {
  const currentValue = els.tripSelect.value;
  els.tripSelect.innerHTML = [
    '<option value="">No Trip</option>',
    ...state.trips.map((trip) => `<option value="${escapeHtml(trip.id)}">${escapeHtml(trip.name)}</option>`)
  ].join("");

  if (currentValue && state.trips.some((trip) => trip.id === currentValue)) {
    els.tripSelect.value = currentValue;
  }

  const previousTripSummary = state.tripSummaryFilter.trip;

  els.tripSummaryTripFilter.innerHTML = [
    '<option value="">Choose a trip</option>',
    ...state.trips.map((trip) => `<option value="${escapeHtml(trip.id)}">${escapeHtml(trip.name)}</option>`)
  ].join("");
  state.tripSummaryFilter.trip = state.trips.some((trip) => trip.id === previousTripSummary) ? previousTripSummary : "";
  els.tripSummaryTripFilter.value = state.tripSummaryFilter.trip;
}

async function onCreateTrip() {
  const rawName = await requestPrompt({
    title: "Create New Trip",
    message: "Enter A New Trip Name:",
    confirmText: "Create",
    cancelText: "Cancel",
    initialValue: ""
  });
  const name = String(rawName || "").trim();
  if (!name) {
    setImportMessage("Trip Creation Canceled.", false);
    return;
  }

  try {
    const response = await apiFetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name })
    });

    if (!response.ok) {
      throw new Error(await getErrorMessage(response, "Trip Create Failed"));
    }

    const trip = await response.json();
    const existingIndex = state.trips.findIndex((item) => item.id === trip.id);
    if (existingIndex >= 0) {
      state.trips[existingIndex] = trip;
    } else {
      state.trips.push(trip);
    }

    hydrateTripOptions();
    els.tripSelect.value = trip.id;
    setImportMessage(`Trip Added: ${trip.name}`, false);
    renderTripSummary();
  } catch (error) {
    setImportMessage(error.message || "Could Not Create Trip.", true);
  }
}

function getTripNameById(tripId) {
  const cleanId = String(tripId || "").trim();
  if (!cleanId) {
    return "";
  }

  const trip = state.trips.find((item) => item.id === cleanId);
  return trip ? trip.name : "";
}

function onModalBackdropClick(event) {
  if (event.target === els.monthLogModal) {
    closeMonthLogModal();
    return;
  }

  if (event.target === els.tripSummaryModal) {
    closeTripSummaryModal();
    return;
  }

  if (event.target === els.globalSearchModal) {
    closeGlobalSearchModal();
    return;
  }

  if (event.target === els.manageTripsModal) {
    closeManageTripsModal();
    return;
  }

  if (event.target === els.settingsModal) {
    closeSettingsModal();
    return;
  }

  if (event.target === els.importPreviewModal) {
    closeImportPreviewModal();
    return;
  }

  if (event.target === els.appDialogModal) {
    onAppDialogCancel();
    return;
  }

  if (event.target === els.savingsModal) {
    closeSavingsModal();
    return;
  }

  if (event.target === els.userProfileModal) {
    closeUserProfileModal();
    return;
  }

  if (event.target === els.userManagementModal) {
    closeUserManagementModal();
  }
}

function openAppDialog(config) {
  if (appDialogResolver) {
    appDialogResolver(config.mode === "prompt" ? null : false);
    appDialogResolver = null;
  }

  appDialogMode = config.mode || "confirm";
  els.appDialogTitle.textContent = config.title || "Confirm Action";
  els.appDialogMessage.textContent = config.message || "";
  els.appDialogCancelButton.textContent = config.cancelText || "Cancel";
  els.appDialogConfirmButton.textContent = config.confirmText || "Confirm";
  els.appDialogConfirmButton.className = config.tone === "danger" ? "danger-btn" : "primary-btn";

  if (appDialogMode === "prompt") {
    els.appDialogInputWrap.hidden = false;
    els.appDialogInput.value = config.initialValue || "";
  } else {
    els.appDialogInputWrap.hidden = true;
    els.appDialogInput.value = "";
    els.appDialogConfirmButton.focus();
  }

  els.appDialogModal.hidden = false;
  if (appDialogMode === "prompt") {
    els.appDialogInput.focus();
    els.appDialogInput.select();
  }

  return new Promise((resolve) => {
    appDialogResolver = resolve;
  });
}

function closeAppDialog(result) {
  if (!appDialogResolver) {
    return;
  }

  const resolver = appDialogResolver;
  appDialogResolver = null;
  els.appDialogModal.hidden = true;
  resolver(result);
}

function onAppDialogConfirm() {
  if (appDialogMode === "prompt") {
    closeAppDialog(els.appDialogInput.value);
    return;
  }

  closeAppDialog(true);
}

function onAppDialogCancel() {
  closeAppDialog(appDialogMode === "prompt" ? null : false);
}

function onAppDialogInputKeydown(event) {
  if (event.key === "Enter") {
    event.preventDefault();
    onAppDialogConfirm();
    return;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    onAppDialogCancel();
  }
}

async function requestConfirm(options) {
  return openAppDialog({
    mode: "confirm",
    title: options.title || "Confirm Action",
    message: options.message || "Are You Sure?",
    confirmText: options.confirmText || "Confirm",
    cancelText: options.cancelText || "Cancel",
    tone: options.tone || "danger"
  });
}

async function requestPrompt(options) {
  return openAppDialog({
    mode: "prompt",
    title: options.title || "Enter Value",
    message: options.message || "Provide A Value",
    confirmText: options.confirmText || "Save",
    cancelText: options.cancelText || "Cancel",
    tone: options.tone || "primary",
    initialValue: options.initialValue || ""
  });
}

function shiftMonth(delta) {
  state.monthOffset += delta;
  render();
}

function onTypeChange() {
  populateParentCategories(els.entryType.value);
  suggestCategoryFromDescription();
}

function onParentCategoryChange() {
  populateSubcategories(els.entryType.value, els.parentCategorySelect.value);
}

function setDefaultDate() {
  const today = new Date();
  els.entryDate.value = formatDateInput(today);
}

function formatAmountInputValue(value) {
  const digits = String(value || "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  const paddedDigits = digits.padStart(3, "0");
  const wholePart = paddedDigits.slice(0, -2) || "0";
  const decimalPart = paddedDigits.slice(-2);
  return `${wholePart}.${decimalPart}`;
}

function onAmountInput() {
  const formattedValue = formatAmountInputValue(els.amount.value);
  els.amount.value = formattedValue;
  els.amount.setSelectionRange(formattedValue.length, formattedValue.length);
}

function getGroups(type) {
  return CATEGORY_MODEL[type] || [];
}

function getSubcategories(type, parentCategory) {
  const group = getGroups(type).find((item) => item.name === parentCategory);
  return group ? group.subcategories : [];
}

function populateParentCategories(type, selectedParent) {
  const groups = getGroups(type);
  const forcedParent = type === "income" ? "Income" : selectedParent;

  els.parentCategorySelect.innerHTML = groups
    .map((group) => `<option value="${escapeHtml(group.name)}">${escapeHtml(group.name)}</option>`)
    .join("");

  const fallback = groups[0]?.name || "";
  const finalParent = forcedParent && groups.some((group) => group.name === forcedParent)
    ? forcedParent
    : fallback;

  toggleParentCategoryField(type);
  els.parentCategorySelect.value = finalParent;
  populateSubcategories(type, finalParent);
}

function toggleParentCategoryField(type) {
  const parentCategoryField = els.parentCategorySelect.closest("label");
  if (!parentCategoryField) {
    return;
  }

  const isIncome = type === "income";
  parentCategoryField.hidden = isIncome;
  els.parentCategorySelect.disabled = isIncome;
}

function populateSubcategories(type, parentCategory, selectedSubcategory) {
  const subcategories = getSubcategories(type, parentCategory);
  els.subcategorySelect.innerHTML = subcategories
    .map((item) => `<option value="${escapeHtml(item.name)}">${escapeHtml(item.name)}</option>`)
    .join("");

  const fallback = subcategories[0]?.name || "";
  els.subcategorySelect.value = selectedSubcategory && subcategories.some((item) => item.name === selectedSubcategory)
    ? selectedSubcategory
    : fallback;
}

function classifyCategory(description, type) {
  const lower = (description || "").toLowerCase();
  const typesToCheck = type === "income" ? ["income", "expense"] : ["expense", "income"];

  for (const typeToCheck of typesToCheck) {
    for (const group of getGroups(typeToCheck)) {
      for (const subcategory of group.subcategories) {
        if (subcategory.keywords.some((keyword) => lower.includes(keyword))) {
          return { type: typeToCheck, parentCategory: group.name, category: subcategory.name };
        }
      }
    }
  }

  return type === "income"
    ? { type: "income", parentCategory: "Income", category: "Salary" }
    : { type: "expense", parentCategory: "Personal", category: "Food" };
}

function suggestCategoryFromDescription() {
  const suggested = classifyCategory(els.description.value, els.entryType.value);
  if (suggested.type !== els.entryType.value) {
    els.entryType.value = suggested.type;
  }
  populateParentCategories(suggested.type, suggested.parentCategory);
  populateSubcategories(suggested.type, suggested.parentCategory, suggested.category);
}

function getActiveMonthRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - state.monthOffset, 1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  return { start, end };
}

function getTransactionsForActiveMonth() {
  const { start, end } = getActiveMonthRange();
  return state.transactions.filter((tx) => {
    const d = parseDateOnly(tx.date);
    return !Number.isNaN(d.valueOf()) && d >= start && d < end;
  });
}

async function refreshTransactions() {
  try {
    logTransactionLoad("Requesting transactions from API", {
      endpoint: buildApiUrl("/api/transactions")
    });

    const response = await apiFetch("/api/transactions");
    if (!response.ok) {
      throw new Error("Could Not Fetch Transactions");
    }

    const transactions = await response.json();

    logTransactionLoad("Transactions response received", {
      httpStatus: response.status,
      rowCount: Array.isArray(transactions) ? transactions.length : 0
    });

    if (Array.isArray(transactions) && transactions.length) {
      const sampleRows = transactions.slice(0, 5).map((tx) => ({
        id: tx.id,
        date: tx.date,
        description: tx.description,
        type: tx.type,
        parentCategory: normalizeLegacyParentCategory(tx.parentCategory),
        category: normalizeLegacyCategoryLabel(tx.category),
        amount: Number(tx.amount)
      }));
      logTransactionLoad("Sample rows (first 5)", sampleRows);
    }

    state.transactions = transactions;
    logTransactionLoad("State assigned from API payload", {
      transactionsInState: state.transactions.length
    });

    render();

    logTransactionLoad("Render completed after transaction load", {
      recentEntriesRendered: Math.min(10, state.transactions.length),
      activeMonthTransactions: getTransactionsForActiveMonth().length
    });
  } catch {
    setMessage("Unable To Load Dashboard Data From Server.", true);
  }
}

async function onSubmitEntry(event) {
  event.preventDefault();

  const description = els.description.value.trim();
  const amount = Number(els.amount.value);
  const type = els.entryType.value;
  const date = els.entryDate.value;
  const parentCategory = els.parentCategorySelect.value;
  const category = els.subcategorySelect.value;
  const tripId = els.tripSelect.value;
  const recurrenceFrequency = els.recurrenceFrequency.value;
  const recurrenceCount = Number(els.recurrenceCount.value || 1);

  if (!description) {
    setMessage("Description Is Required.", true);
    return;
  }

  if (Number.isNaN(amount) || amount <= 0) {
    setMessage("Amount Must Be Greater Than 0.", true);
    return;
  }

  if (!date) {
    setMessage("Date Is Invalid Or Missing.", true);
    return;
  }

  if (!parentCategory) {
    setMessage("Parent Category Is Required.", true);
    return;
  }

  if (!category) {
    setMessage("Subcategory Is Required.", true);
    return;
  }

  if (!["none", "monthly", "weekly", "biweekly"].includes(recurrenceFrequency)) {
    setMessage("Recurring Frequency Is Invalid.", true);
    return;
  }

  if (!Number.isInteger(recurrenceCount) || recurrenceCount < 1 || recurrenceCount > 36) {
    setMessage("Number Of Entries Must Be Between 1 And 36.", true);
    return;
  }

  const payload = { description, amount, type, date, parentCategory, category, tripId };

  try {
    if (state.editingId) {
      const response = await apiFetch(`/api/transactions/${state.editingId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Update Failed"));
      }

      const updated = await response.json();
      state.transactions = state.transactions.map((tx) => (tx.id === updated.id ? updated : tx));
      setMessage("Transaction Updated.", false);
      exitEditMode({ keepMessage: true });
    } else {
      const response = await apiFetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          recurrenceFrequency,
          recurrenceCount
        })
      });
      if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Create Failed"));
      }

      const created = await response.json();

      if (Array.isArray(created?.created)) {
        state.transactions = [...created.created, ...state.transactions];
        setMessage(`Saved ${created.created.length} Transaction(s).`, false);
      } else {
        state.transactions.unshift(created);
        setMessage("Transaction Saved.", false);
      }

      const shouldReopenQuickAdd = keepQuickAddOpenAfterSubmit;
      keepQuickAddOpenAfterSubmit = false;
      resetForm();
      if (isMobileAppView()) {
        if (shouldReopenQuickAdd) {
          openQuickAddModal();
        } else {
          closeQuickAddModal();
          resetMobileDashboardView();
        }
      }
    }

    if (els.tripAccordion) {
      els.tripAccordion.open = false;
    }
    if (els.recurrenceAccordion) {
      els.recurrenceAccordion.open = false;
    }

    render();
  } catch (error) {
    setMessage(error.message || "Could Not Save Transaction.", true);
  }
}

function enterEditMode(transaction) {
  state.editingId = transaction.id;
  els.description.value = transaction.description;
  els.amount.value = formatAmountInputValue(Math.round(Number(transaction.amount) * 100));
  els.entryDate.value = transaction.date;
  els.entryType.value = transaction.type;
  populateParentCategories(transaction.type, normalizeLegacyParentCategory(transaction.parentCategory) || classifyCategory(transaction.description, transaction.type).parentCategory);
  populateSubcategories(transaction.type, els.parentCategorySelect.value, transaction.category);
  els.tripSelect.value = transaction.tripId || "";
  els.recurrenceFrequency.value = "none";
  els.recurrenceCount.value = "1";
  els.recurrenceCount.disabled = true;
  if (els.addAndNewButton) {
    els.addAndNewButton.hidden = true;
  }
  els.submitButton.textContent = "Update Transaction";
  els.cancelEditButton.hidden = false;
  setMessage("Editing Selected Transaction.", false);
}

function exitEditMode(options = {}) {
  state.editingId = null;
  els.submitButton.textContent = "Add Entry";
  els.cancelEditButton.hidden = true;
  resetForm();
  if (!options.keepMessage) {
    setMessage("Edit Canceled.", false);
  }
  if (isMobileAppView()) {
    closeQuickAddModal();
  }
}

function resetForm() {
  els.form.reset();
  const optionalFields = els.form.querySelector(".optional-fields-accordion");
  if (optionalFields) {
    optionalFields.open = false;
  }
  els.amount.value = "0.00";
  setDefaultDate();
  els.entryType.value = "expense";
  populateParentCategories("expense", "Expenses");
  els.tripSelect.value = "";
  if (els.tripAccordion) {
    els.tripAccordion.open = false;
  }
  els.recurrenceFrequency.value = "none";
  els.recurrenceCount.value = "1";
  els.recurrenceCount.disabled = true;
  if (els.addAndNewButton) {
    els.addAndNewButton.hidden = false;
  }
  if (els.recurrenceAccordion) {
    els.recurrenceAccordion.open = false;
  }
}

async function onRecentAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const id = button.dataset.id;
  const action = button.dataset.action;
  const transaction = state.transactions.find((tx) => tx.id === id);
  if (!transaction) {
    return;
  }

  if (action === "edit") {
    enterEditMode(transaction);
    focusQuickAddWidget();
    return;
  }

  if (action === "delete") {
    const confirmed = await requestConfirm({
      title: "Delete Transaction",
      message: "Delete This Transaction?",
      confirmText: "Delete",
      tone: "danger"
    });
    if (!confirmed) {
      return;
    }

    try {
      const response = await apiFetch(`/api/transactions/${id}`, { method: "DELETE" });
      if (!response.ok) {
        throw new Error("Delete Failed");
      }

      state.transactions = state.transactions.filter((tx) => tx.id !== id);
      if (state.editingId === id) {
        exitEditMode({ keepMessage: true });
      }
      render();
      setMessage("Transaction Deleted.", false);
    } catch {
      setMessage("Could Not Delete Transaction.", true);
    }
  }
}

async function onMonthLogAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const id = button.dataset.id;
  const action = button.dataset.action;
  const transaction = state.transactions.find((tx) => tx.id === id);
  if (!transaction) {
    return;
  }

  if (action === "edit") {
    closeMonthLogModal();
    enterEditMode(transaction);
    focusQuickAddWidget();
    return;
  }

  if (action === "delete") {
    const confirmed = await requestConfirm({
      title: "Delete Transaction",
      message: "Delete This Transaction?",
      confirmText: "Delete",
      tone: "danger"
    });
    if (!confirmed) {
      return;
    }

    try {
      const response = await apiFetch(`/api/transactions/${id}`, { method: "DELETE" });
      if (!response.ok) {
        throw new Error("Delete Failed");
      }

      state.transactions = state.transactions.filter((tx) => tx.id !== id);
      if (state.editingId === id) {
        exitEditMode({ keepMessage: true });
      }
      render();
      setMessage("Transaction Deleted.", false);
    } catch {
      setMessage("Could Not Delete Transaction.", true);
    }
  }
}

function focusQuickAddWidget() {
  if (isMobileAppView()) {
    openQuickAddModal();
    return;
  }

  const widgetCard = document.querySelector(".widget-card");
  if (widgetCard) {
    widgetCard.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  els.description.focus();
}

async function clearAllData() {
  const confirmReset = await requestConfirm({
    title: "Clear All Data",
    message: "This Clears All Saved Dashboard Data. Continue?",
    confirmText: "Clear Data",
    tone: "danger"
  });
  if (!confirmReset) {
    return;
  }

  try {
    const response = await apiFetch("/api/transactions", { method: "DELETE" });
    if (!response.ok) {
      throw new Error("Delete Failed");
    }

    state.transactions = [];
    render();
    setMessage("All Entries Removed.", false);
  } catch {
    setMessage("Could Not Clear Server Data.", true);
  }
}

function openImportFilePicker() {
  els.excelFile.click();
}

async function importFromFile() {
  const file = els.excelFile.files?.[0];
  if (!file) {
    return;
  }

  const payload = new FormData();
  payload.append("file", file);

  els.importButton.disabled = true;
  setImportMessage("Preparing Import Preview...", false);

  try {
    const response = await apiFetch("/api/import-preview", {
      method: "POST",
      body: payload
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result?.error || "Import Failed");
    }

    state.importPreview = {
      token: result.token,
      fileName: result.fileName,
      headers: result.headers || [],
      mapping: result.mapping || {},
      summary: result.summary || {},
      previewRows: result.previewRows || [],
      rowEdits: {}
    };

    openImportPreviewModal();
    els.excelFile.value = "";
    setImportMessage("Preview Ready. Confirm Import To Save Rows.", false);
  } catch (error) {
    setImportMessage(error.message || "Could Not Import File.", true);
    els.excelFile.value = "";
  } finally {
    els.importButton.disabled = false;
  }
}

function openImportPreviewModal() {
  if (!state.importPreview) {
    return;
  }

  renderImportPreviewModal();
  els.importPreviewModal.hidden = false;
}

function closeImportPreviewModal() {
  els.importPreviewModal.hidden = true;
  state.importPreview = null;
}

function onImportMappingChanged() {
  if (!state.importPreview) {
    return;
  }

  state.importPreview.mapping = getSelectedImportMapping();
}

function getImportPreviewRowEdit(rowNumber) {
  return state.importPreview?.rowEdits?.[String(rowNumber)] || {};
}

function getImportPreviewRowValue(row, field) {
  const edits = getImportPreviewRowEdit(row.rowNumber);
  if (Object.prototype.hasOwnProperty.call(edits, field)) {
    return edits[field];
  }

  return row[field];
}

function getImportPreviewParentOptions(type) {
  return getGroups(type).map((group) => group.name);
}

function getImportPreviewSubcategoryOptions(type, parentCategory) {
  return getSubcategories(type, parentCategory).map((sub) => sub.name);
}

function setImportPreviewRowField(rowNumber, field, value) {
  if (!state.importPreview) {
    return;
  }

  const rowKey = String(rowNumber);
  const previewRow = (state.importPreview.previewRows || []).find((row) => String(row.rowNumber) === rowKey);
  if (!previewRow) {
    return;
  }

  const nextEdits = { ...(state.importPreview.rowEdits || {}) };
  const nextRowEdit = { ...(nextEdits[rowKey] || {}) };
  const normalizedValue = String(value || "").trim();

  if (!normalizedValue) {
    delete nextRowEdit[field];
  } else {
    nextRowEdit[field] = normalizedValue;
  }

  if (field === "parentCategory") {
    const effectiveParent = normalizedValue || String(previewRow.parentCategory || "").trim();
    const availableSubcategories = getImportPreviewSubcategoryOptions(previewRow.type, effectiveParent);
    const currentCategory = String(nextRowEdit.category || previewRow.category || "").trim();

    if (!availableSubcategories.includes(currentCategory)) {
      if (availableSubcategories.length) {
        nextRowEdit.category = availableSubcategories[0];
      } else {
        delete nextRowEdit.category;
      }
    }
  }

  if (field === "category") {
    nextRowEdit.category = normalizedValue;
  }

  if (!Object.keys(nextRowEdit).length) {
    delete nextEdits[rowKey];
  } else {
    nextEdits[rowKey] = nextRowEdit;
  }

  state.importPreview.rowEdits = nextEdits;
  renderImportPreviewModal();
}

function onImportPreviewRowFieldChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement)) {
    return;
  }

  const rowNumber = Number(target.dataset.rowNumber || 0);
  const field = String(target.dataset.field || "").trim();
  if (!rowNumber || !field) {
    return;
  }

  setImportPreviewRowField(rowNumber, field, target.value);
}

function getSelectedImportMapping() {
  return {
    date: els.importMapDate.value,
    description: els.importMapDescription.value,
    amount: els.importMapAmount.value,
    type: els.importMapType.value,
    parentCategory: els.importMapParentCategory.value,
    category: els.importMapCategory.value,
    trip: els.importMapTrip.value
  };
}

function hydrateImportMapSelect(selectElement, headers, selectedValue) {
  const options = ['<option value="">Not Mapped</option>', ...headers.map((header) => `<option value="${escapeHtml(header)}">${escapeHtml(header)}</option>`)];
  selectElement.innerHTML = options.join("");
  if (selectedValue && headers.includes(selectedValue)) {
    selectElement.value = selectedValue;
  } else {
    selectElement.value = "";
  }
}

function renderImportPreviewModal() {
  const preview = state.importPreview;
  if (!preview) {
    return;
  }

  const headers = preview.headers || [];
  const mapping = preview.mapping || {};

  hydrateImportMapSelect(els.importMapDate, headers, mapping.date || "");
  hydrateImportMapSelect(els.importMapDescription, headers, mapping.description || "");
  hydrateImportMapSelect(els.importMapAmount, headers, mapping.amount || "");
  hydrateImportMapSelect(els.importMapType, headers, mapping.type || "");
  hydrateImportMapSelect(els.importMapParentCategory, headers, mapping.parentCategory || "");
  hydrateImportMapSelect(els.importMapCategory, headers, mapping.category || "");
  hydrateImportMapSelect(els.importMapTrip, headers, mapping.trip || "");

  if (els.importPreviewSubtitle) {
    const fileLabel = preview.fileName ? `File: ${preview.fileName}` : "Review Column Mapping And Edit Rows Before Import";
    els.importPreviewSubtitle.textContent = fileLabel;
  }

  const summary = preview.summary || {};
  const editedRowCount = Object.keys(preview.rowEdits || {}).length;
  els.importPreviewSummary.innerHTML = `
    <p>Total Rows: <strong>${Number(summary.totalRows || 0)}</strong></p>
    <p>Ready: <strong>${Number(summary.readyRows || 0)}</strong></p>
    <p>Invalid: <strong>${Number(summary.invalidRows || 0)}</strong></p>
    <p>Dupes (Existing): <strong>${Number(summary.duplicateExistingRows || 0)}</strong></p>
    <p>Dupes (File): <strong>${Number(summary.duplicateFileRows || 0)}</strong></p>
    <p>Edited Rows: <strong>${editedRowCount}</strong></p>
  `;

  const previewRows = preview.previewRows || [];
  if (!previewRows.length) {
    els.importPreviewBody.innerHTML = '<tr><td colspan="9" class="empty-state">No Rows Available For Preview.</td></tr>';
    return;
  }

  els.importPreviewBody.innerHTML = previewRows.map((row) => {
    const edited = preview.rowEdits?.[String(row.rowNumber)] || {};
    const displayParent = String(getImportPreviewRowValue(row, "parentCategory") || "").trim();
    const displayCategory = String(getImportPreviewRowValue(row, "category") || "").trim();
    const parentOptions = getImportPreviewParentOptions(row.type);
    const categoryOptions = getImportPreviewSubcategoryOptions(row.type, displayParent || row.parentCategory || "");
    const rowEdited = Object.keys(edited).length > 0;
    const statusClass = row.status === "ready"
      ? "preview-status-ready"
      : row.status === "invalid"
        ? "preview-status-invalid"
        : "preview-status-duplicate";

    const statusText = row.status === "ready"
      ? "Ready"
      : row.status === "invalid"
        ? "Invalid"
        : "Duplicate";

    const parentControl = row.type === "income"
      ? `<span class="import-preview-fixed-value">${escapeHtml(displayParent || "Income")}</span>`
      : `<select class="import-preview-inline-select" data-row-number="${escapeHtml(String(row.rowNumber || ""))}" data-field="parentCategory">${parentOptions.map((option) => `<option value="${escapeHtml(option)}"${option === displayParent ? " selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select>`;

    const categoryControl = categoryOptions.length
      ? `<select class="import-preview-inline-select" data-row-number="${escapeHtml(String(row.rowNumber || ""))}" data-field="category">${categoryOptions.map((option) => `<option value="${escapeHtml(option)}"${option === displayCategory ? " selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select>`
      : `<span class="import-preview-fixed-value">${escapeHtml(displayCategory || "-")}</span>`;

    return `
      <tr${rowEdited ? ' class="import-preview-row-edited"' : ""}>
        <td>${escapeHtml(String(row.rowNumber || ""))}</td>
        <td>${escapeHtml(row.date || "-")}</td>
        <td>${escapeHtml(row.description || "-")}</td>
        <td>${escapeHtml(row.type ? toTitleCase(row.type) : "-")}</td>
        <td>${parentControl}</td>
        <td>${categoryControl}</td>
        <td>${escapeHtml(row.tripName || "-")}</td>
        <td>${typeof row.amount === "number" ? formatMoney(row.amount) : "-"}</td>
        <td><span class="preview-status ${statusClass}">${escapeHtml(statusText)}${row.reason ? `: ${escapeHtml(row.reason)}` : ""}${rowEdited ? " · Edited" : ""}</span></td>
      </tr>
    `;
  }).join("");
}

async function commitImportPreview() {
  if (!state.importPreview?.token) {
    setImportMessage("Import Preview Is Missing. Please Upload Again.", true);
    closeImportPreviewModal();
    return;
  }

  const mapping = getSelectedImportMapping();
  if (!mapping.description || !mapping.amount) {
    setImportMessage("Description And Amount Mappings Are Required.", true);
    return;
  }

  els.confirmImportButton.disabled = true;
  setImportMessage("Importing Confirmed Rows...", false);

  try {
    const response = await apiFetch("/api/import-commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: state.importPreview.token,
        mapping,
          skipDuplicates: els.importSkipDuplicates.checked,
          rowEdits: state.importPreview.rowEdits || {}
      })
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result?.error || "Import Commit Failed");
    }

    await refreshTransactions();
    closeImportPreviewModal();
    setImportMessage(
      `Imported ${Number(result.importedCount || 0)} Row(s). Skipped ${Number(result.skippedCount || 0)} Row(s).`,
      false
    );
  } catch (error) {
    setImportMessage(error.message || "Could Not Commit Import.", true);
  } finally {
    els.confirmImportButton.disabled = false;
  }
}

function exportToCsv() {
  if (!state.transactions.length) {
    setMessage("No Data To Export Yet.", true);
    return;
  }

  // Fetch Excel export from server
  apiFetch("/api/export-excel")
    .then((response) => {
      if (!response.ok) {
        throw new Error("Export failed");
      }
      return response.blob();
    })
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "budget-pulse-export.xlsx";
      link.click();
      URL.revokeObjectURL(url);
      setMessage("Excel Export Downloaded.", false);
    })
    .catch((error) => {
      console.error(error);
      setMessage("Export Failed. Please Try Again.", true);
    });
}

function exportBackupCsv() {
  // Fetch import-ready CSV backup from server.
  apiFetch("/api/export-backup-csv")
    .then((response) => {
      if (!response.ok) {
        throw new Error("Backup export failed");
      }
      return response.blob();
    })
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "budget-pulse-backup.csv";
      link.click();
      URL.revokeObjectURL(url);
      setImportMessage("Backup CSV Downloaded.", false);
    })
    .catch((error) => {
      console.error(error);
      setImportMessage("Backup Export Failed. Please Try Again.", true);
    });
}

function quoteCsv(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function render() {
  const monthTransactions = getTransactionsForActiveMonth();
  renderYearMetrics();
  renderKpis(monthTransactions);
  renderMonthSnapshot(monthTransactions);
  renderParentTotalsCards(monthTransactions);
  renderParentCategoryChart(monthTransactions);
  renderRecentEntries();
  renderMonthLog(monthTransactions);
  renderTripSummary();
  renderSavingsInsights();
  renderMobilePage();
}

function getYearToDateTransactions(referenceDate) {
  const reference = referenceDate instanceof Date && !Number.isNaN(referenceDate.valueOf())
    ? referenceDate
    : new Date();
  const yearStart = new Date(reference.getFullYear(), 0, 1);
  const yearEnd = new Date(reference.getFullYear() + 1, 0, 1);
  return state.transactions.filter((tx) => {
    const txDate = new Date(tx.date + "T00:00:00");
    return txDate >= yearStart && txDate < yearEnd;
  });
}

function renderYearMetrics() {
  const { start } = getActiveMonthRange();
  const ytdTransactions = getYearToDateTransactions(start);
  let ytdIncome = 0;
  let ytdSpending = 0;
  for (const tx of ytdTransactions) {
    const amount = Number(tx.amount);
    if (tx.type === "income") {
      ytdIncome += amount;
    } else {
      ytdSpending += amount;
    }
  }
  const ytdNet = ytdIncome - ytdSpending;
  const ytdSavingsRate = ytdIncome > 0 ? Math.round((ytdNet / ytdIncome) * 100) : 0;

  els.yearNetValue.textContent = formatMoney(ytdNet);
  els.yearIncomeValue.textContent = formatMoney(ytdIncome);
  els.yearSpendingValue.textContent = formatMoney(ytdSpending);
  els.yearSavingsRateValue.textContent = `${ytdSavingsRate}%`;

  applyValueTone(els.yearIncomeValue);
  applyValueTone(els.yearSpendingValue);
  applyValueTone(els.yearNetValue, ytdNet >= 0 ? "positive" : "negative");
  applyValueTone(els.yearSavingsRateValue);
}

function renderKpis(monthTransactions) {
  let income = 0;
  let expenses = 0;

  for (const tx of monthTransactions) {
    const amount = Number(tx.amount);
    if (tx.type === "income") {
      income += amount;
    } else {
      expenses += amount;
    }
  }

  const net = income - expenses;
  const savingsRate = income > 0 ? (net / income) * 100 : 0;

  els.balanceValue.textContent = formatMoney(net);
  els.incomeValue.textContent = formatMoney(income);
  els.expenseValue.textContent = formatMoney(expenses);
  els.savingsRateValue.textContent = `${Math.round(savingsRate)}%`;

  applyValueTone(els.incomeValue);
  applyValueTone(els.expenseValue);
  applyValueTone(els.balanceValue, net >= 0 ? "positive" : "negative");
  applyValueTone(els.savingsRateValue);
}

function getParentTotals(transactions) {
  const totals = {};
  const subTotals = {};

  for (const tx of transactions) {
    const parent = normalizeLegacyParentCategory(tx.parentCategory) || "Expenses";
    const sub = normalizeLegacyCategoryLabel(tx.category) || "Other";
    const amount = Number(tx.amount);

    totals[parent] = (totals[parent] || 0) + amount;

    if (!subTotals[parent]) {
      subTotals[parent] = {};
    }
    subTotals[parent][sub] = (subTotals[parent][sub] || 0) + amount;
  }

  return { totals, subTotals };
}

function getParentTotalCardClass(parentCategory) {
  const normalized = String(parentCategory || "").toLowerCase().trim();

  if (normalized === "income") {
    return "category-income";
  }

  if (normalized === "car") {
    return "category-car";
  }

  if (normalized === "girlfriend") {
    return "category-girlfriend";
  }

  if (normalized === "personal" || normalized === "personal expenses") {
    return "category-personal";
  }

  if (normalized === "expense" || normalized === "expenses") {
    return "category-expenses";
  }

  if (normalized === "travel") {
    return "category-travel";
  }

  return "";
}

function getParentCategoryChipClass(parentCategory) {
  const normalized = String(parentCategory || "").toLowerCase().trim();

  if (normalized === "income") {
    return "parent-chip-income";
  }

  if (normalized === "car") {
    return "parent-chip-car";
  }

  if (normalized === "girlfriend") {
    return "parent-chip-girlfriend";
  }

  if (normalized === "personal" || normalized === "personal expenses") {
    return "parent-chip-personal";
  }

  if (normalized === "expense" || normalized === "expenses") {
    return "parent-chip-expenses";
  }

  if (normalized === "travel") {
    return "parent-chip-travel";
  }

  return "parent-chip-default";
}

function getParentCategoryChartColor(parentCategory, index) {
  const normalized = String(parentCategory || "").toLowerCase().trim();

  if (normalized === "income") {
    return "#39ff88";
  }

  if (normalized === "car") {
    return "#33c7ff";
  }

  if (normalized === "girlfriend") {
    return "#ff4dff";
  }

  if (normalized === "personal" || normalized === "personal expenses") {
    return "#ff4f7d";
  }

  if (normalized === "expense" || normalized === "expenses") {
    return "#c44dff";
  }

  if (normalized === "travel") {
    return "#ff9f1a";
  }

  return CHART_COLORS[index % CHART_COLORS.length];
}

function getSubcategoryTooltipColor(index) {
  const palette = ["#ff4f7d", "#33c7ff", "#ff4dff", "#ff6a86", "#c44dff", "#ff9f1a", "#00f0ff", "#ffe45e"];
  return palette[index % palette.length];
}

function getOrCreateDonutTooltip() {
  let tooltipEl = document.getElementById("donutHoverMenu");
  if (!tooltipEl) {
    tooltipEl = document.createElement("div");
    tooltipEl.id = "donutHoverMenu";
    tooltipEl.className = "chart-hover-menu";
    document.body.appendChild(tooltipEl);
  }

  return tooltipEl;
}

function renderParentCategoryChart(monthTransactions) {
  const expenseTransactions = monthTransactions.filter((tx) => tx.type === "expense");
  const { totals, subTotals } = getParentTotals(expenseTransactions);
  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);

    if (state.charts.expenseCategory) {
    state.charts.expenseCategory.destroy();
  }

  if (!entries.length || !window.Chart) {
    return;
  }

  state.charts.expenseCategory = new Chart(els.expenseCategoryChart, {
    type: "doughnut",
    data: {
      labels: entries.map(([name]) => name),
      datasets: [{
        data: entries.map(([, total]) => total),
        backgroundColor: entries.map(([name], index) => getParentCategoryChartColor(name, index)),
        hoverOffset: 14,
        borderWidth: 1,
        borderColor: "#0f0f1a"
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onHover(event, activeElements) {
        const target = event?.native?.target;
        if (target && target.style) {
          target.style.cursor = activeElements.length ? "pointer" : "default";
        }
      },
      plugins: {
        legend: {
          position: "bottom",
          labels: { boxWidth: 12, color: "#ece8ff" }
        },
        tooltip: {
          enabled: false,
          external(context) {
            const { chart, tooltip } = context;
            const tooltipEl = getOrCreateDonutTooltip();

            if (!tooltip || tooltip.opacity === 0 || !tooltip.dataPoints?.length) {
              tooltipEl.style.opacity = "0";
              return;
            }

            const point = tooltip.dataPoints[0];
            const label = point.label || "Category";
            const total = Number(point.raw || 0);
            const parentColor = getParentCategoryChartColor(label, point.dataIndex || 0);
            const isMobile = isMobileAppView();

            if (isMobile) {
              tooltipEl.innerHTML = `<div class="hover-menu-title">${escapeHtml(label)}</div><div class="hover-menu-total"><span class="hover-menu-dot" style="background:${parentColor}"></span><span class="hover-menu-label">Total Spent</span><span class="hover-menu-value">${formatMoney(total)}</span></div>`;
              tooltipEl.classList.add("chart-hover-menu-mobile");
            } else {
              const breakdown = Object.entries(subTotals[label] || {})
                .sort((a, b) => b[1] - a[1])
                .map(([name, amount], index) => {
                  const percent = total > 0 ? Math.round((amount / total) * 100) : 0;
                  const color = getSubcategoryTooltipColor(index);
                  return `<li><span class="hover-menu-dot" style="background:${color}"></span><span class="hover-menu-label">${escapeHtml(name)}</span><span class="hover-menu-value">${formatMoney(amount)} (${percent}%)</span></li>`;
                })
                .join("");

              tooltipEl.classList.remove("chart-hover-menu-mobile");
              tooltipEl.innerHTML = `<div class="hover-menu-title">${escapeHtml(label)}</div><div class="hover-menu-total"><span class="hover-menu-dot" style="background:${parentColor}"></span><span class="hover-menu-label">Total</span><span class="hover-menu-value">${formatMoney(total)}</span></div><div class="hover-menu-subtitle">Subcategories</div><ul class="hover-menu-list">${breakdown || '<li><span class="hover-menu-label">No Subcategory Data</span></li>'}</ul>`;
            }

            const rect = chart.canvas.getBoundingClientRect();
            tooltipEl.style.opacity = "1";
            if (isMobile) {
              const menuWidth = Math.min(190, window.innerWidth - 24);
              const left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, rect.left + tooltip.caretX - menuWidth / 2));
              const top = Math.max(12, Math.min(window.innerHeight - 76, rect.top + tooltip.caretY - 52));
              tooltipEl.style.left = `${left}px`;
              tooltipEl.style.top = `${top}px`;
              tooltipEl.style.transform = "none";
              tooltipEl.style.position = "fixed";
            } else {
              tooltipEl.style.left = `${window.pageXOffset + rect.left + tooltip.caretX + 14}px`;
              tooltipEl.style.top = `${window.pageYOffset + rect.top + tooltip.caretY - 12}px`;
              tooltipEl.style.transform = "translateY(-50%)";
              tooltipEl.style.position = "absolute";
            }
            tooltipEl.style.pointerEvents = "none";
            tooltipEl.style.zIndex = "50";
          }
        }
      }
    }
  });
}

function renderParentTotalsCards(monthTransactions) {
  const { totals } = getParentTotals(monthTransactions);
  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);

  if (!entries.length) {
    els.parentTotalsGrid.innerHTML = '<p class="empty-state">No Data For This Month.</p>';
    return;
  }

  els.parentTotalsGrid.innerHTML = entries
    .map(([parent, total]) => `
      <article class="parent-total-card ${getParentTotalCardClass(parent)}">
        <p>${escapeHtml(parent)}</p>
        <h4>${formatMoney(total)}</h4>
      </article>
    `)
    .join("");
}

function renderMonthSnapshot(monthTransactions) {
  const { start } = getActiveMonthRange();
  const monthLabel = start.toLocaleString("en-US", { month: "long", year: "numeric" });
  els.activeMonthLabel.textContent = monthLabel;
  els.nextMonthButton.disabled = false;

  let income = 0;
  let expenses = 0;
  for (const tx of monthTransactions) {
    const amount = Number(tx.amount);
    if (tx.type === "income") {
      income += amount;
    } else {
      expenses += amount;
    }
  }

  const net = income - expenses;
  els.monthSpendingValue.textContent = formatMoney(expenses);
  els.monthNetValue.textContent = formatMoney(net);
  els.netMetricCard.classList.toggle("net-positive", net >= 0);
  els.netMetricCard.classList.toggle("net-negative", net < 0);
}

function renderRecentEntries() {
  if (!state.transactions.length) {
    els.recentEntries.innerHTML = '<li class="empty-state">No Entries Yet. Add One From The Widget.</li>';
    return;
  }

  const latest = state.transactions.slice(0, 10);
  els.recentEntries.innerHTML = latest
    .map((tx) => {
      const normalizedParent = normalizeLegacyParentCategory(tx.parentCategory);
      const normalizedSubcategory = normalizeLegacyCategoryLabel(tx.category);
      const tripName = getTripNameById(tx.tripId) || "Unknown";
      return `
      <li class="recent-item ${tx.type === "income" ? "recent-item-income" : "recent-item-expense"}">
        <div class="recent-chips">
          ${tx.type === "income"
            ? (tx.category ? `<span class="category-chip parent-chip-default">${escapeHtml(normalizedSubcategory)}</span>` : "")
            : `<span class="category-chip ${getParentCategoryChipClass(normalizedParent)}">${escapeHtml(normalizedParent || "Uncategorized")}</span>`}
        </div>
        <div class="recent-main">
          <strong>${escapeHtml(tx.description)}</strong>
          <div class="recent-meta">
            <span class="recent-date">${formatDateForDisplay(tx.date)} -</span>
            ${tx.type !== "income" && tx.category ? `<span class="recent-subcategory">${escapeHtml(normalizedSubcategory)}</span>` : ""}
          </div>
        </div>
        <span class="recent-amount">${tx.type === "income" ? "+" : "-"}${formatMoney(Number(tx.amount))}</span>
        ${tx.tripId ? `<span class="category-chip parent-chip-default recent-amount-trip" title="${escapeHtml(tripName)}" aria-label="Trip: ${escapeHtml(tripName)}"><span class="recent-trip-icon" aria-hidden="true">✈</span><span class="recent-trip-name">${escapeHtml(tripName)}</span></span>` : ""}
        <div class="item-actions">
          <button class="mini-btn edit-btn" data-action="edit" data-id="${escapeHtml(tx.id)}" type="button">Edit</button>
          <button class="mini-btn delete-btn" data-action="delete" data-id="${escapeHtml(tx.id)}" type="button">Delete</button>
        </div>
      </li>
    `;
    })
    .join("");
}

function openMonthLogModal() {
  els.monthLogModal.hidden = false;
}

function closeMonthLogModal() {
  els.monthLogModal.hidden = true;
  state.monthLogSelectionMode = false;
  state.monthLogFiltersOpen = false;
  state.monthLogSelectedIds.clear();
  render();
}

function toggleMonthLogSelectionMode() {
  state.monthLogSelectionMode = !state.monthLogSelectionMode;
  if (!state.monthLogSelectionMode) {
    state.monthLogSelectedIds.clear();
  }
  render();
}

function getFilteredMonthTransactions(monthTransactions) {
  return monthTransactions.filter((tx) => {
    const query = state.monthLogFilters.query.toLowerCase();
    const matchesQuery = !query || String(tx.description || "").toLowerCase().includes(query);
    const matchesType = state.monthLogFilters.type === "all" || tx.type === state.monthLogFilters.type;
    const matchesParent = state.monthLogFilters.parent === "all" || normalizeLegacyParentCategory(tx.parentCategory) === state.monthLogFilters.parent;
    const matchesSubcategory = state.monthLogFilters.subcategory === "all" || normalizeLegacyCategoryLabel(tx.category) === state.monthLogFilters.subcategory;
    return matchesQuery && matchesType && matchesParent && matchesSubcategory;
  });
}

function getOrderedMonthLogTransactions(monthTransactions) {
  return monthTransactions
    .slice()
    .sort((a, b) => parseDateOnly(b.date).valueOf() - parseDateOnly(a.date).valueOf());
}

function syncMonthLogSelection(visibleTransactions) {
  const visibleIds = new Set(visibleTransactions.map((tx) => tx.id));
  for (const selectedId of state.monthLogSelectedIds) {
    if (!visibleIds.has(selectedId)) {
      state.monthLogSelectedIds.delete(selectedId);
    }
  }
}

function updateMonthLogBulkUi(visibleTransactions) {
  if (!els.monthLogBulkActions || !els.monthLogSelectionModeButton || !els.monthLogDeleteSelectedButton || !els.monthLogSelectHeader) {
    return;
  }

  if (state.monthLogSelectionMode) {
    els.monthLogBulkActions.hidden = false;
    els.monthLogSelectionModeButton.setAttribute("aria-label", "Cancel transaction selection");
    els.monthLogSelectionModeButton.title = "Cancel transaction selection";
    els.monthLogSelectionModeButton.setAttribute("aria-pressed", "true");
    els.monthLogSelectHeader.hidden = false;
  } else {
    els.monthLogBulkActions.hidden = true;
    els.monthLogSelectionModeButton.setAttribute("aria-label", "Select transactions");
    els.monthLogSelectionModeButton.title = "Select transactions";
    els.monthLogSelectionModeButton.setAttribute("aria-pressed", "false");
    els.monthLogSelectHeader.hidden = true;
  }

  const selectedCount = state.monthLogSelectedIds.size;
  const totalVisible = visibleTransactions.length;
  const canSelect = totalVisible > 0;

  els.monthLogSelectedCount.textContent = `${selectedCount} of ${totalVisible} transactions selected`;
  els.monthLogDeleteSelectedButton.textContent = selectedCount ? `Delete ${selectedCount} selected` : "Delete selected";
  els.monthLogDeleteSelectedButton.disabled = selectedCount === 0;
  els.monthLogAssignTripButton.disabled = selectedCount === 0 || els.monthLogTripSelect.value === "__choose__";
  els.monthLogSelectAllButton.disabled = !canSelect || selectedCount === totalVisible;
  els.monthLogDeselectAllButton.disabled = selectedCount === 0;
}

function selectAllMonthLogRows() {
  const visible = getOrderedMonthLogTransactions(getFilteredMonthTransactions(getTransactionsForActiveMonth()));
  state.monthLogSelectedIds = new Set(visible.map((tx) => tx.id));
  render();
}

function deselectAllMonthLogRows() {
  state.monthLogSelectedIds.clear();
  render();
}

function onMonthLogSelectionChanged(event) {
  const checkbox = event.target.closest("input[data-log-select-id]");
  if (!checkbox) {
    return;
  }

  const id = checkbox.dataset.logSelectId;
  if (!id) {
    return;
  }

  if (checkbox.checked) {
    state.monthLogSelectedIds.add(id);
  } else {
    state.monthLogSelectedIds.delete(id);
  }

  updateMonthLogBulkUi(getOrderedMonthLogTransactions(getFilteredMonthTransactions(getTransactionsForActiveMonth())));
}

async function deleteSelectedMonthLogRows() {
  const ids = [...state.monthLogSelectedIds];
  if (!ids.length) {
    return;
  }

  const confirmed = await requestConfirm({
    title: "Delete Selected Transactions",
    message: `Delete ${ids.length} Selected Transaction${ids.length === 1 ? "" : "s"}?`,
    confirmText: "Delete Selected",
    tone: "danger"
  });
  if (!confirmed) {
    return;
  }

  let deletedCount = 0;
  let failedCount = 0;

  for (const id of ids) {
    try {
      const response = await apiFetch(`/api/transactions/${id}`, { method: "DELETE" });
      if (!response.ok) {
        throw new Error("Delete Failed");
      }

      deletedCount += 1;
      state.monthLogSelectedIds.delete(id);
      state.transactions = state.transactions.filter((tx) => tx.id !== id);
      if (state.editingId === id) {
        exitEditMode({ keepMessage: true });
      }
    } catch {
      failedCount += 1;
    }
  }

  if (deletedCount > 0) {
    state.monthLogSelectionMode = false;
    state.monthLogFiltersOpen = false;
    state.monthLogSelectedIds.clear();
  }

  render();

  if (failedCount === 0) {
    setMessage(`${deletedCount} Transaction${deletedCount === 1 ? "" : "s"} Deleted.`, false);
    return;
  }

  setMessage(`Deleted ${deletedCount}. Failed To Delete ${failedCount}.`, true);
}

async function assignSelectedMonthLogRowsToTrip() {
  const ids = [...state.monthLogSelectedIds];
  if (!ids.length) {
    return;
  }

  const tripId = els.monthLogTripSelect.value;
  if (tripId === "__choose__") {
    setMessage("Choose A Trip Or Remove Trip Before Applying.", true);
    return;
  }

  const assignedTripId = tripId || "";
  let updatedCount = 0;
  let failedCount = 0;
  let failureMessage = "";

  for (const id of ids) {
    const transaction = state.transactions.find((tx) => tx.id === id);
    if (!transaction) {
      failedCount += 1;
      failureMessage ||= "A selected transaction is no longer available.";
      continue;
    }

    try {
      const response = await apiFetch(`/api/transactions/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: transaction.description,
          amount: Number(transaction.amount),
          type: transaction.type,
          date: transaction.date,
          parentCategory: transaction.parentCategory,
          category: transaction.category,
          tripId: assignedTripId
        })
      });
      if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Could Not Update Transaction Trip"));
      }

      const updated = await response.json();
      if (!updated || updated.id !== id) {
        throw new Error("Could Not Confirm Transaction Trip Update.");
      }
      state.transactions = state.transactions.map((item) => item.id === updated.id ? updated : item);
      updatedCount += 1;
    } catch (error) {
      failedCount += 1;
      failureMessage ||= error.message || "Could Not Update Transaction Trip.";
    }
  }

  state.monthLogSelectionMode = false;
  state.monthLogFiltersOpen = false;
  state.monthLogSelectedIds.clear();
  render();

  if (failedCount === 0) {
    setMessage(`Trip Updated For ${updatedCount} Transaction${updatedCount === 1 ? "" : "s"}.`, false);
    return;
  }

  setMessage(`Updated ${updatedCount}. Failed To Update ${failedCount} Transaction${failedCount === 1 ? "" : "s"}. ${failureMessage}`, true);
}

async function deleteMobileTransaction(id) {
  const transaction = state.transactions.find((tx) => tx.id === id);
  if (!transaction) {
    return;
  }

  const confirmed = await requestConfirm({
    title: "Delete Transaction",
    message: "Delete This Transaction?",
    confirmText: "Delete",
    tone: "danger"
  });
  if (!confirmed) {
    return;
  }

  try {
    const response = await apiFetch(`/api/transactions/${id}`, { method: "DELETE" });
    if (!response.ok) {
      throw new Error(await getErrorMessage(response, "Delete Failed"));
    }

    state.transactions = state.transactions.filter((tx) => tx.id !== id);
    state.globalSearch.results = state.globalSearch.results.filter((tx) => tx.id !== id);
    if (state.editingId === id) {
      exitEditMode({ keepMessage: true });
    }
    render();
    setMessage("Transaction Deleted.", false);
  } catch (error) {
    setMessage(error.message || "Could Not Delete Transaction.", true);
  }
}

function openTripSummaryModal() {
  els.tripSummaryModal.hidden = false;
  renderTripSummary();
}

function openManageTripsModal() {
  if (!els.manageTripsModal) {
    return;
  }

  els.manageTripsModal.hidden = false;
  renderManageTrips();
}

function closeManageTripsModal() {
  if (!els.manageTripsModal) {
    return;
  }

  els.manageTripsModal.hidden = true;
}

function closeTripSummaryModal() {
  els.tripSummaryModal.hidden = true;
}

function openGlobalSearchModal() {
  if (!els.globalSearchModal) {
    return;
  }

  els.globalSearchModal.hidden = false;

  if (els.globalSearchInput) {
    els.globalSearchInput.value = state.globalSearch.query;
    if (!isMobileAppView()) {
      els.globalSearchInput.focus();
      els.globalSearchInput.select();
    }
  }

  renderGlobalSearchResults();
}

function closeGlobalSearchModal() {
  if (!els.globalSearchModal) {
    return;
  }

  els.globalSearchModal.hidden = true;
}

function onGlobalSearchInputKeydown(event) {
  if (event.key !== "Enter") {
    return;
  }

  event.preventDefault();
  runGlobalSearch();
}

function onGlobalSearchAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  if (button.dataset.action === "delete") {
    deleteMobileTransaction(button.dataset.id).then(renderGlobalSearchResults);
    return;
  }

  if (button.dataset.action !== "edit") {
    return;
  }

  const transaction = state.globalSearch.results.find((tx) => tx.id === button.dataset.id)
    || state.transactions.find((tx) => tx.id === button.dataset.id);
  if (!transaction) {
    setImportMessage("That Transaction Is No Longer Available. Search Again.", true);
    return;
  }

  closeGlobalSearchModal();
  enterEditMode(transaction);
  focusQuickAddWidget();
}

async function runGlobalSearch() {
  if (!els.globalSearchInput) {
    return;
  }

  const query = String(els.globalSearchInput.value || "").trim();
  state.globalSearch.query = query;

  if (!query) {
    state.globalSearch.results = [];
    state.globalSearch.hasSearched = false;
    state.globalSearch.isSearching = false;
    renderGlobalSearchResults();
    return;
  }

  state.globalSearch.isSearching = true;
  state.globalSearch.hasSearched = true;
  renderGlobalSearchResults();

  try {
    const response = await apiFetch(`/api/transactions/search?q=${encodeURIComponent(query)}`);
    if (!response.ok) {
      throw new Error("Search Failed");
    }

    const rows = await response.json();
    state.globalSearch.results = Array.isArray(rows) ? rows : [];
  } catch {
    state.globalSearch.results = [];
    setImportMessage("Search Failed. Please Try Again.", true);
  } finally {
    state.globalSearch.isSearching = false;
    renderGlobalSearchResults();
  }
}

function renderGlobalSearchResults() {
  if (!els.globalSearchBody || !els.globalSearchTotals || !els.globalSearchSubtitle) {
    return;
  }

  if (!state.globalSearch.hasSearched) {
    els.globalSearchSubtitle.textContent = "Search Across All Months";
    els.globalSearchBody.innerHTML = '<tr><td colspan="7" class="empty-state">Search For A Keyword To Find Transactions Across All Months.</td></tr>';
    els.globalSearchTotals.innerHTML = '<p>Matches: <strong>0</strong></p><p>Total Income: <strong>$0.00</strong></p><p>Total Spending: <strong>$0.00</strong></p>';
    return;
  }

  if (state.globalSearch.isSearching) {
    els.globalSearchSubtitle.textContent = `Searching For "${state.globalSearch.query}"...`;
    els.globalSearchBody.innerHTML = '<tr><td colspan="7" class="empty-state">Searching...</td></tr>';
    els.globalSearchTotals.innerHTML = '<p>Matches: <strong>0</strong></p><p>Total Income: <strong>$0.00</strong></p><p>Total Spending: <strong>$0.00</strong></p>';
    return;
  }

  const ordered = sortTransactions(state.globalSearch.results, state.globalSearch.sortBy);

  if (!ordered.length) {
    els.globalSearchSubtitle.textContent = `No Results Found For "${state.globalSearch.query}"`;
    els.globalSearchBody.innerHTML = '<tr><td colspan="7" class="empty-state">No Matching Transactions Found Across The Database.</td></tr>';
    els.globalSearchTotals.innerHTML = '<p>Matches: <strong>0</strong></p><p>Total Income: <strong>$0.00</strong></p><p>Total Spending: <strong>$0.00</strong></p>';
    return;
  }

  let spending = 0;

  els.globalSearchBody.innerHTML = ordered
    .map((tx) => {
      const amount = Number(tx.amount || 0);
      if (tx.type === "income") {
        income += amount;
      } else {
        spending += amount;
      }

      return `
      <tr>
        <td data-label="Date">${formatDateForDisplay(tx.date)}</td>
        <td class="global-search-description" data-label="Description">${escapeHtml(tx.description)}</td>
        <td data-label="Type">${escapeHtml(toTitleCase(tx.type))}</td>
        <td data-label="Category">${escapeHtml(normalizeLegacyParentCategory(tx.parentCategory))}</td>
        <td data-label="Subcategory">${escapeHtml(normalizeLegacyCategoryLabel(tx.category))}</td>
        <td data-label="Amount">${formatMoney(amount)}</td>
        <td class="log-action-cell" aria-label="Transaction actions">
          <div class="global-search-actions">
            <button class="mini-btn edit-btn" data-action="edit" data-id="${escapeHtml(tx.id)}" type="button">Edit</button>
            <button class="mini-btn delete-btn" data-action="delete" data-id="${escapeHtml(tx.id)}" type="button">Delete</button>
          </div>
        </td>
      </tr>
    `;
    })
    .join("");

  els.globalSearchSubtitle.textContent = `Results For "${state.globalSearch.query}" Across All Months`;
  els.globalSearchTotals.innerHTML = `
    <p>Matches: <strong>${ordered.length}</strong></p>
    <p>Total Income: <strong>${formatMoney(income)}</strong></p>
    <p>Total Spending: <strong>${formatMoney(spending)}</strong></p>
  `;
}

function renderManageTrips() {
  if (!els.manageTripsBody) {
    return;
  }

  if (!state.trips.length) {
    els.manageTripsBody.innerHTML = '<tr><td colspan="4" class="empty-state">No Trips Found.</td></tr>';
    return;
  }

  const tripUsage = new Map();
  const tripTotals = new Map();
  for (const tx of state.transactions) {
    const tripId = String(tx.tripId || "").trim();
    if (!tripId) {
      continue;
    }
    tripUsage.set(tripId, (tripUsage.get(tripId) || 0) + 1);
    tripTotals.set(tripId, (tripTotals.get(tripId) || 0) + Number(tx.amount || 0));
  }

  els.manageTripsBody.innerHTML = state.trips
    .slice()
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
    .map((trip) => {
      const usageCount = tripUsage.get(trip.id) || 0;
      const tripTotal = tripTotals.get(trip.id) || 0;
      return `
      <tr class="trip-management-row">
        <td data-label="Trip">${escapeHtml(trip.name)}</td>
        <td data-label="Total">${formatMoney(tripTotal)}</td>
        <td data-label="Linked Entries">${usageCount}</td>
        <td data-label="Actions">
          <div class="item-actions">
            <button class="mini-btn edit-btn" type="button" data-action="edit-trip" data-id="${escapeHtml(trip.id)}">Edit</button>
            <button class="mini-btn delete-btn" type="button" data-action="delete-trip" data-id="${escapeHtml(trip.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `;
    })
    .join("");
}

async function onManageTripsAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const action = button.dataset.action;
  const tripId = String(button.dataset.id || "").trim();
  const trip = state.trips.find((item) => item.id === tripId);
  if (!trip) {
    return;
  }

  if (action === "edit-trip") {
    const rawName = await requestPrompt({
      title: "Edit Trip",
      message: "Update Trip Name:",
      confirmText: "Save",
      cancelText: "Cancel",
      initialValue: trip.name
    });

    const nextName = String(rawName || "").trim();
    if (!nextName || nextName === trip.name) {
      return;
    }

    try {
      const response = await apiFetch(`/api/trips/${tripId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nextName })
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Trip Update Failed"));
      }

      const updated = await response.json();
      state.trips = state.trips.map((item) => (item.id === updated.id ? updated : item));
      hydrateTripOptions();
      renderManageTrips();
      renderTripSummary();
      setImportMessage(`Trip Updated: ${updated.name}`, false);
    } catch (error) {
      setImportMessage(error.message || "Could Not Update Trip.", true);
    }

    return;
  }

  if (action === "delete-trip") {
    const linkedEntries = state.transactions.filter((tx) => String(tx.tripId || "").trim() === tripId).length;
    const confirmed = await requestConfirm({
      title: "Delete Trip",
      message: linkedEntries > 0
        ? `Delete ${trip.name}? This Will Remove The Trip Tag From ${linkedEntries} Linked Entr${linkedEntries === 1 ? "y" : "ies"}.`
        : `Delete ${trip.name}?`,
      confirmText: "Delete",
      tone: "danger"
    });

    if (!confirmed) {
      return;
    }

    try {
      const response = await apiFetch(`/api/trips/${tripId}`, { method: "DELETE" });
      if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Trip Delete Failed"));
      }

      state.trips = state.trips.filter((item) => item.id !== tripId);
      state.transactions = state.transactions.map((tx) => (
        String(tx.tripId || "").trim() === tripId ? { ...tx, tripId: "" } : tx
      ));

      hydrateTripOptions();
      renderManageTrips();
      renderTripSummary();
      render();
      setImportMessage(`Trip Deleted: ${trip.name}`, false);
    } catch (error) {
      setImportMessage(error.message || "Could Not Delete Trip.", true);
    }
  }
}

function onTripSummaryFilterChanged() {
  state.tripSummaryFilter.trip = els.tripSummaryTripFilter.value;
  renderTripSummary();
}

function renderTripSummary() {
  if (!els.tripSummaryBody || !els.tripSummaryTotals) {
    return;
  }

  const selectedTrip = state.tripSummaryFilter.trip;
  const tripTransactions = state.transactions
    .filter((tx) => {
      const cleanTripId = String(tx.tripId || "").trim();
      return cleanTripId && selectedTrip && cleanTripId === selectedTrip;
    })
    .slice()
    .sort((a, b) => parseDateOnly(a.date).valueOf() - parseDateOnly(b.date).valueOf());

  let income = 0;
  let spending = 0;
  const categories = new Map();

  for (const tx of tripTransactions) {
    const amount = Number(tx.amount || 0);
    if (!Number.isFinite(amount)) {
      continue;
    }

    if (tx.type === "income") {
      continue;
    }

    spending += amount;

    const parentName = normalizeLegacyParentCategory(tx.parentCategory) || "Uncategorized";
    const subcategoryName = normalizeLegacyCategoryLabel(tx.category) || "Other";
    if (!categories.has(parentName)) {
      categories.set(parentName, { total: 0, count: 0, subcategories: new Map() });
    }
    const parent = categories.get(parentName);
    parent.total += amount;
    parent.count += 1;
    const subcategory = parent.subcategories.get(subcategoryName) || { total: 0, count: 0 };
    subcategory.total += amount;
    subcategory.count += 1;
    parent.subcategories.set(subcategoryName, subcategory);

  }

  els.tripSummaryBody.innerHTML = tripTransactions
    .map((tx) => {
      const amount = Number(tx.amount);
      const signedAmount = `${tx.type === "income" ? "+" : "-"}${formatMoney(amount)}`;

      return `
      <tr class="trip-summary-row">
        <td data-label="Date">${formatDateForDisplay(tx.date)}</td>
        <td data-label="Description">${escapeHtml(tx.description)}</td>
        <td data-label="Amount">${signedAmount}</td>
        <td data-label="Category">${escapeHtml(normalizeLegacyParentCategory(tx.parentCategory))}</td>
        <td data-label="Subcategory">${escapeHtml(normalizeLegacyCategoryLabel(tx.category))}</td>
        <td data-label="Trip">${escapeHtml(getTripNameById(tx.tripId) || "-")}</td>
      </tr>
    `;
    })
    .join("") || '<tr><td colspan="6" class="empty-state">No Trip Transactions Found.</td></tr>';

  if (els.tripSummarySubtitle) {
    els.tripSummarySubtitle.textContent = !selectedTrip
      ? "Choose a trip to see its analytics and transactions."
      : !tripTransactions.length
        ? "No Transactions For Selected Trip"
        : `Summary For ${getTripNameById(selectedTrip) || "Selected Trip"}`;
  }

  els.tripSummaryTotals.innerHTML = selectedTrip ? `
    <div class="trip-summary-kpis">
      <article><span>Total spending</span><strong>${formatMoney(spending)}</strong></article>
      <article><span>Transactions</span><strong>${tripTransactions.length}</strong></article>
    </div>
    <div class="trip-summary-breakdowns">
      <section>
        <h4>Spending by category</h4>
        ${categories.size ? [...categories.entries()]
          .sort((a, b) => b[1].total - a[1].total)
          .map(([name, category]) => `
            <div class="trip-summary-category">
              <div class="trip-summary-category-heading"><strong>${escapeHtml(name)}</strong><span>${formatMoney(category.total)} · ${category.count}</span></div>
              <div class="trip-summary-bar"><span style="width:${spending ? Math.min(100, (category.total / spending) * 100) : 0}%"></span></div>
              ${[...category.subcategories.entries()]
                .sort((a, b) => b[1].total - a[1].total)
                .map(([subcategoryName, subcategory]) => `<div class="trip-summary-subcategory"><span>${escapeHtml(subcategoryName)} <small>${subcategory.count}</small></span><strong>${formatMoney(subcategory.total)}</strong></div>`)
                .join("")}
            </div>
          `).join("") : '<p class="trip-summary-empty">No expense categories to show.</p>'}
      </section>
    </div>
  ` : '<p class="trip-summary-empty">Select a trip above to view its spending summary.</p>';
}

function renderMonthLog(monthTransactions) {
  const { start } = getActiveMonthRange();
  const monthLabel = start.toLocaleString("en-US", { month: "long", year: "numeric" });
  els.monthLogSubtitle.textContent = `Transactions For ${monthLabel}`;

  hydrateMonthLogFilterOptions(monthTransactions);
  hydrateMonthLogTripOptions();
  els.monthLogFilterDetails.open = state.monthLogFiltersOpen;

  const filteredMonthTransactions = getFilteredMonthTransactions(monthTransactions);
  const ordered = sortTransactions(filteredMonthTransactions, state.monthLogFilters.sortBy);

  syncMonthLogSelection(ordered);
  updateMonthLogBulkUi(ordered);

  if (!filteredMonthTransactions.length) {
    const colCount = state.monthLogSelectionMode ? 8 : 7;
    els.monthLogBody.innerHTML = `<tr><td colspan="${colCount}" class="empty-state">No Transactions In This Month.</td></tr>`;
    els.monthLogTotals.innerHTML = '<p>Total Income: $0.00</p><p>Total Spending: $0.00</p><p>Net: $0.00</p>';
    return;
  }

  els.monthLogBody.innerHTML = ordered
    .map((tx) => `
      <tr>
        ${state.monthLogSelectionMode ? `<td class="month-log-select-cell" data-label="Select"><input type="checkbox" data-log-select-id="${escapeHtml(tx.id)}" ${state.monthLogSelectedIds.has(tx.id) ? "checked" : ""} /></td>` : ""}
        <td data-label="Date">${formatDateForDisplay(tx.date)}</td>
        <td data-label="Description">${escapeHtml(tx.description)}</td>
        <td data-label="Type">${escapeHtml(toTitleCase(tx.type))}</td>
        <td data-label="Category">${escapeHtml(normalizeLegacyParentCategory(tx.parentCategory))}</td>
        <td data-label="Subcategory">${escapeHtml(normalizeLegacyCategoryLabel(tx.category))}</td>
        <td data-label="Amount">${formatMoney(Number(tx.amount))}</td>
        <td class="log-action-cell">
          <div class="log-action-buttons">
            <button class="mini-btn edit-btn" data-action="edit" data-id="${escapeHtml(tx.id)}" type="button">Edit</button>
            <button class="mini-btn delete-btn" data-action="delete" data-id="${escapeHtml(tx.id)}" type="button">Delete</button>
          </div>
        </td>
      </tr>
    `)
    .join("");

  let income = 0;
  let spending = 0;
  for (const tx of filteredMonthTransactions) {
    if (tx.type === "income") {
      income += Number(tx.amount);
    } else {
      spending += Number(tx.amount);
    }
  }
  const net = income - spending;

  els.monthLogTotals.innerHTML = `
    <p>Total Income: <strong>${formatMoney(income)}</strong></p>
    <p>Total Spending: <strong>${formatMoney(spending)}</strong></p>
    <p class="${net >= 0 ? "log-net-positive" : "log-net-negative"}">Net: <strong>${formatMoney(net)}</strong></p>
  `;
}

function onMonthLogFiltersChanged() {
  state.monthLogFilters.query = els.monthLogSearch.value.trim();
  state.monthLogFilters.type = els.monthLogTypeFilter.value;
  state.monthLogFilters.parent = els.monthLogParentFilter.value;
  state.monthLogFilters.subcategory = els.monthLogSubcategoryFilter.value;
  state.monthLogFilters.sortBy = els.monthLogSortFilter ? els.monthLogSortFilter.value : state.monthLogFilters.sortBy;
  state.monthLogSelectedIds.clear();
  render();
}

function resetMonthLogFilters() {
  state.monthLogFilters = {
    query: "",
    type: "all",
    parent: "all",
    subcategory: "all",
    sortBy: "date-desc"
  };

  els.monthLogSearch.value = "";
  els.monthLogTypeFilter.value = "all";
  els.monthLogParentFilter.value = "all";
  els.monthLogSubcategoryFilter.value = "all";
  if (els.monthLogSortFilter) {
    els.monthLogSortFilter.value = "date-desc";
  }
  render();
}

function hydrateMonthLogFilterOptions(monthTransactions) {
  const modelParents = (CATEGORY_MODEL.expense || []).map((group) => group.name);
  const modelSubcategories = (CATEGORY_MODEL.expense || []).flatMap((group) =>
    (group.subcategories || []).map((sub) => sub.name)
  );

  const txParents = monthTransactions.map((tx) => normalizeLegacyParentCategory(tx.parentCategory)).filter(Boolean);
  const txSubcategories = monthTransactions.map((tx) => normalizeLegacyCategoryLabel(tx.category)).filter(Boolean);

  const uniqueParents = [...new Set([...modelParents, ...txParents])].sort();
  const uniqueSubcategories = [...new Set([...modelSubcategories, ...txSubcategories])].sort();

  const previousParent = state.monthLogFilters.parent;
  const previousSubcategory = state.monthLogFilters.subcategory;
  els.monthLogParentFilter.innerHTML = [
    '<option value="all">All</option>',
    ...uniqueParents.map((parent) => `<option value="${escapeHtml(parent)}">${escapeHtml(parent)}</option>`)
  ].join("");

  els.monthLogSubcategoryFilter.innerHTML = [
    '<option value="all">All</option>',
    ...uniqueSubcategories.map((subcategory) => `<option value="${escapeHtml(subcategory)}">${escapeHtml(subcategory)}</option>`)
  ].join("");

  state.monthLogFilters.parent = uniqueParents.includes(previousParent) ? previousParent : "all";
  state.monthLogFilters.subcategory = uniqueSubcategories.includes(previousSubcategory) ? previousSubcategory : "all";

  els.monthLogSearch.value = state.monthLogFilters.query;
  els.monthLogTypeFilter.value = state.monthLogFilters.type;
  els.monthLogParentFilter.value = state.monthLogFilters.parent;
  els.monthLogSubcategoryFilter.value = state.monthLogFilters.subcategory;
  if (els.monthLogSortFilter) {
    els.monthLogSortFilter.value = state.monthLogFilters.sortBy;
  }
}

function hydrateMonthLogTripOptions() {
  const validTripIds = new Set(state.trips.map((trip) => String(trip.id)));
  if (state.monthLogTripId !== "__choose__" && state.monthLogTripId && !validTripIds.has(state.monthLogTripId)) {
    state.monthLogTripId = "__choose__";
  }

  els.monthLogTripSelect.innerHTML = [
    '<option value="__choose__">Choose a trip</option>',
    '<option value="">Remove Trip</option>',
    ...state.trips.map((trip) => `<option value="${escapeHtml(trip.id)}">${escapeHtml(trip.name)}</option>`)
  ].join("");
  els.monthLogTripSelect.value = state.monthLogTripId;
}

function onGlobalSearchSortChanged() {
  if (!els.globalSearchSortFilter) {
    return;
  }

  state.globalSearch.sortBy = els.globalSearchSortFilter.value;
  renderGlobalSearchResults();
}

function sortTransactions(transactions, sortBy) {
  const comparator = getTransactionSortComparator(sortBy);
  return transactions.slice().sort(comparator);
}

function getTransactionSortComparator(sortBy) {
  switch (sortBy) {
    case "date-asc":
      return (a, b) => compareTransactionDate(a, b, 1);
    case "amount-desc":
      return (a, b) => compareTransactionAmount(a, b, -1);
    case "amount-asc":
      return (a, b) => compareTransactionAmount(a, b, 1);
    case "description-asc":
      return (a, b) => compareTransactionText(a, b, 1);
    case "description-desc":
      return (a, b) => compareTransactionText(a, b, -1);
    case "date-desc":
    default:
      return (a, b) => compareTransactionDate(a, b, -1);
  }
}

function compareTransactionDate(a, b, direction) {
  const dateDiff = (parseDateOnly(a.date).valueOf() - parseDateOnly(b.date).valueOf()) * direction;
  if (dateDiff !== 0) {
    return dateDiff;
  }

  return compareTransactionIdentity(a, b);
}

function compareTransactionAmount(a, b, direction) {
  const amountDiff = (Number(a.amount || 0) - Number(b.amount || 0)) * direction;
  if (amountDiff !== 0) {
    return amountDiff;
  }

  return compareTransactionIdentity(a, b);
}

function compareTransactionText(a, b, direction) {
  const descriptionDiff = String(a.description || "").localeCompare(String(b.description || "")) * direction;
  if (descriptionDiff !== 0) {
    return descriptionDiff;
  }

  return compareTransactionIdentity(a, b);
}

function compareTransactionIdentity(a, b) {
  return String(a.id || "").localeCompare(String(b.id || ""));
}

function normalizeLegacyCategoryLabel(category) {
  return String(category || "").trim().toLowerCase() === "paycheck/salary" ? "Salary" : String(category || "");
}

function normalizeLegacyParentCategory(parentCategory) {
  return String(parentCategory || "").trim().toLowerCase() === "personal expenses" ? "Personal" : String(parentCategory || "");
}

function setMessage(message, isError) {
  if (formMessageTimeoutId) {
    clearTimeout(formMessageTimeoutId);
    formMessageTimeoutId = null;
  }

  els.formMessage.textContent = message;
  els.formMessage.classList.toggle("status-error", Boolean(message) && isError);
  els.formMessage.classList.toggle("status-success", Boolean(message) && !isError);

  if (isMobileAppView()) {
    const showInlineError = isError && els.appShell?.classList.contains("quick-add-open");
    setImportMessage(showInlineError ? "" : message, isError);
  }

  if (message) {
    formMessageTimeoutId = window.setTimeout(() => {
      els.formMessage.textContent = "";
      els.formMessage.classList.remove("status-error", "status-success");
      formMessageTimeoutId = null;
    }, isError ? 6000 : 3500);
  }
}

function setImportMessage(message, isError) {
  if (!els.importMessage) {
    return;
  }

  if (importMessageTimeoutId) {
    clearTimeout(importMessageTimeoutId);
    importMessageTimeoutId = null;
  }

  els.importMessage.textContent = message;
  els.importMessage.classList.toggle("status-error", Boolean(message) && isError);
  els.importMessage.classList.toggle("status-success", Boolean(message) && !isError);

  if (message) {
    importMessageTimeoutId = window.setTimeout(() => {
      if (!els.importMessage) {
        return;
      }
      els.importMessage.textContent = "";
      els.importMessage.classList.remove("status-error", "status-success");
      importMessageTimeoutId = null;
    }, isError ? 6000 : 3500);
  }
}

async function getErrorMessage(response, fallback) {
  try {
    const data = await response.json();
    if (data?.error) {
      return data.error;
    }
  } catch {
    // Ignore parse errors and use fallback.
  }

  return fallback;
}

function applyValueTone(element, tone) {
  if (!element) {
    return;
  }

  element.classList.remove("value-income", "value-spending", "value-positive", "value-negative", "negative");

  if (tone === "income") {
    element.classList.add("value-income");
    return;
  }

  if (tone === "spending") {
    element.classList.add("value-spending");
    return;
  }

  if (tone === "positive") {
    element.classList.add("value-positive");
    return;
  }

  if (tone === "negative") {
    element.classList.add("value-negative");
  }
}

function formatDateInput(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseDateOnly(dateStr) {
  return new Date(`${String(dateStr || "").slice(0, 10)}T00:00:00`);
}

function formatDateForDisplay(dateStr) {
  const date = parseDateOnly(dateStr);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const year = date.getFullYear();
  return `${month}/${day}/${year}`;
}

function formatMoney(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD"
  }).format(value);
}

function toTitleCase(value) {
  return String(value)
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

init();
