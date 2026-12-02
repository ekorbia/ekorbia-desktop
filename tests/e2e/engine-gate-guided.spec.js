// Guided first-run flow in EngineGate (ui/overlays.jsx, Phase 5).
//
// The bundled-engine counterpart to OllamaGate: there's no external process
// to install/start, so the gate just asks "do you have a model?" — reads RAM
// via system_profile, recommends a right-sized model from the ENGINE catalog,
// and downloads it in-app via engine_download. Distinguishes chat vs embed
// installs so a lone nomic-embed-text never reads as "ready".

const { test, expect } = require("@playwright/test");

const GiB = 1024 * 1024 * 1024;

// Mirrors the engine_catalog payload shape (floors from catalog.json).
const CATALOG = [
  { id: "gemma4-e2b", label: "Gemma 4 E2B", purpose: "chat", minRamGb: 8, totalBytes: 4.3e9, caps: { vision: true }, recommended: false, installed: false },
  { id: "gemma4-e4b", label: "Gemma 4 E4B", purpose: "chat", minRamGb: 8, totalBytes: 6.1e9, caps: { vision: true }, recommended: false, installed: false },
  { id: "gemma4-12b", label: "Gemma 4 12B", purpose: "chat", minRamGb: 16, totalBytes: 7.2e9, caps: { vision: true }, recommended: true, installed: false },
  { id: "gemma4-26b-a4b", label: "Gemma 4 26B-A4B", purpose: "chat", minRamGb: 32, totalBytes: 15.4e9, caps: { vision: true }, recommended: false, installed: false },
  { id: "nomic-embed-text", label: "Nomic Embed", purpose: "embed", minRamGb: 8, totalBytes: 0.27e9, caps: { vision: false }, recommended: false, installed: false },
];

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/e2e/fixtures/playwright.html");
  await page.waitForFunction(() => window.__JSX_READY === true);
});

// Base mocks: engine present, catalog available, RAM detectable, nothing
// installed. Individual tests override as needed.
async function mountEngineGate(page, { ram = 32 * GiB, installed = [], modelId = "gemma4:latest" } = {}) {
  await page.evaluate(
    ({ catalog, ram, installed, modelId }) => {
      window.__INVOKE_RESPONSES.engine_status = () => ({ binaryOk: true, binaryError: null });
      // Real shape: engine_catalog returns { version, models: [...] }.
      window.__INVOKE_RESPONSES.engine_catalog = () => ({ version: 1, models: catalog });
      window.__INVOKE_RESPONSES.system_profile = () => ({ totalRamBytes: ram, platform: "macos", arch: "aarch64" });
      window.__INVOKE_RESPONSES.llm_list_models = () => ({ models: installed.map((n) => ({ name: n })) });
      window.__TEST_MOUNT("EngineGate", { open: true, modelId });
    },
    { catalog: CATALOG, ram, installed, modelId },
  );
}

test("recommends the 12B on a 20 GB machine (largest that fits) and offers setup", async ({ page }) => {
  // 26B-A4B's floor is 32 GB, so on 20 GB the largest that fits is the 12B.
  await mountEngineGate(page, { ram: 20 * GiB });
  const root = page.locator("#test-root");
  await expect(root).toContainText("Gemma 4 12B");
  await expect(root).toContainText("Choose a model");
  await expect(root.locator("[data-engine-gate-download]")).toHaveText("Download");
  // What the model can do is said in words, in the app's own look.
  await expect(root.locator("[data-engine-gate-model]")).toContainText("Reads images.");
  await expect(root).not.toContainText("Limited memory");
  // The three buttons sit inside the dialog (they once spilled past its edge).
  const box = await root.locator("[data-engine-gate]").boundingBox();
  for (const id of ["skip", "other", "download"]) {
    const b = await root.locator(`[data-engine-gate-${id}]`).boundingBox();
    expect(b.x, id).toBeGreaterThanOrEqual(box.x);
    expect(b.x + b.width, id).toBeLessThanOrEqual(box.x + box.width);
  }
});

test("recommends the 12B on a 32 GB Mac, not the 26B it could also fit (Dec 2026)", async ({ page }) => {
  // The 26B's floor is exactly 32 GB, so "largest that fits" offered a
  // 15 GB download that takes half the Mac's memory.
  await mountEngineGate(page, { ram: 32 * GiB });
  const card = page.locator("#test-root [data-engine-gate-model]");
  await expect(card).toContainText("Gemma 4 12B");
  await expect(card).not.toContainText("26B");
});

test("recommends the smallest with a low-RAM warning on a 4 GB machine", async ({ page }) => {
  await mountEngineGate(page, { ram: 4 * GiB });
  const root = page.locator("#test-root");
  await expect(root).toContainText("Gemma 4 E2B");
  await expect(root).toContainText("Limited memory");
});

test("a lone embedding model does NOT read as ready — still recommends a chat model", async ({ page }) => {
  // Regression guard for the chat-vs-embed distinction: nomic-embed-text is
  // installed but it's not a chat model, so the gate must still guide a
  // chat-model download rather than closing as "ready".
  await mountEngineGate(page, { ram: 32 * GiB, installed: ["nomic-embed-text"] });
  const root = page.locator("#test-root");
  await expect(root.locator("[data-engine-gate-download]")).toBeVisible();
  const calls = await page.evaluate(() => ({
    ready: window.__TEST_CALLS.onReady || 0,
    installed: window.__TEST_CALLS.onModelInstalled || 0,
  }));
  expect(calls.ready).toBe(0);
  expect(calls.installed).toBe(0);
});

test("an installed chat model that IS active → onReady", async ({ page }) => {
  await mountEngineGate(page, { installed: ["gemma4-12b"], modelId: "gemma4-12b" });
  await page.waitForFunction(() => (window.__TEST_CALLS.onReady || 0) >= 1);
});

test("an installed chat model that is NOT active → switches to it", async ({ page }) => {
  // A stale Ollama-style default (gemma4:latest) that isn't on the engine
  // heals to an installed model rather than trapping the user.
  await mountEngineGate(page, { installed: ["gemma4-12b"], modelId: "gemma4:latest" });
  await page.waitForFunction(() => (window.__TEST_CALLS.onModelInstalled || 0) >= 1);
});

test("no-binary phase when the engine sidecar is absent (dev build)", async ({ page }) => {
  await page.evaluate(() => {
    window.__INVOKE_RESPONSES.engine_status = () => ({
      binaryOk: false,
      binaryError: "llama-server binary not found. Run scripts/fetch-llama-server.sh once to build it.",
    });
    window.__TEST_MOUNT("EngineGate", { open: true, modelId: "gemma4:latest" });
  });
  const root = page.locator("#test-root");
  await expect(root).toContainText("The built-in engine is missing");
  await expect(root).toContainText("Settings → Advanced");
});

test("Escape dismisses the gate (safety net)", async ({ page }) => {
  await mountEngineGate(page, { ram: 16 * GiB });
  await expect(page.locator("#test-root [data-engine-gate-download]")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => (window.__TEST_CALLS.onDismiss || 0) >= 1);
});

test("Download and set up calls engine_download for the recommended catalog id", async ({ page }) => {
  await page.evaluate(
    ({ catalog, ram }) => {
      window.__INVOKE_RESPONSES.engine_status = () => ({ binaryOk: true, binaryError: null });
      // Real shape: engine_catalog returns { version, models: [...] }.
      window.__INVOKE_RESPONSES.engine_catalog = () => ({ version: 1, models: catalog });
      window.__INVOKE_RESPONSES.system_profile = () => ({ totalRamBytes: ram, platform: "macos", arch: "aarch64" });
      window.__INVOKE_RESPONSES.llm_list_models = () => ({ models: [] });
      // Hold the download open so we can drive progress + completion.
      window.__INVOKE_RESPONSES.engine_download = (args) => {
        window.__PULL_CH = args.onProgress;
        return new Promise((res) => { window.__PULL_RES = res; });
      };
      window.__TEST_MOUNT("EngineGate", { open: true, modelId: "gemma4:latest" });
    },
    { catalog: CATALOG, ram: 20 * GiB },
  );

  const root = page.locator("#test-root");
  await expect(root).toContainText("Gemma 4 12B");
  // Single download: skip the embedding model.
  await page.locator('#test-root input[type="checkbox"]').uncheck();
  await page.locator("#test-root [data-engine-gate-download]").click();

  // The engine (catalog) id — not an Ollama tag — is what gets downloaded.
  await page.waitForFunction(() =>
    window.__INVOKE_FIND("engine_download", (a) => a.modelId === "gemma4-12b"),
  );

  await page.evaluate(() => {
    window.__PULL_CH.__deliver({ status: "pulling", digest: "a", total: 100, completed: 50 });
  });
  await expect(root).toContainText("50%");

  await page.evaluate(() => {
    window.__PULL_CH.__deliver({ status: "success" });
    window.__INVOKE_RESPONSES.llm_list_models = () => ({ models: [{ name: "gemma4-12b" }] });
    window.__PULL_RES();
  });
  await page.waitForFunction(() => (window.__TEST_CALLS.onModelInstalled || 0) >= 1);
});

// "Choose another" used to close this screen and open the model manager,
// which neither fetched the search model nor made the download the default
// (Dec 2026: the app then asked the engine for a model it did not have).
test("Choose another lists the models that fit, here; the one chosen downloads with the search model and is handed over", async ({ page }) => {
  await page.evaluate(
    ({ catalog, ram }) => {
      window.__INVOKE_RESPONSES.engine_status = () => ({ binaryOk: true, binaryError: null });
      window.__INVOKE_RESPONSES.engine_catalog = () => ({ version: 1, models: catalog });
      window.__INVOKE_RESPONSES.system_profile = () => ({ totalRamBytes: ram, platform: "macos", arch: "aarch64" });
      window.__INVOKE_RESPONSES.llm_list_models = () => ({ models: [] });
      // One held download per model id, finished from the test.
      window.__DL = {};
      window.__INVOKE_RESPONSES.engine_download = (args) =>
        new Promise((res) => { window.__DL[args.modelId] = { ch: args.onProgress, res }; });
      window.ekOpenModelManager = () => { window.__MANAGER_OPENED = true; };
      window.__TEST_MOUNT("EngineGate", {
        open: true,
        modelId: "",
        onModelInstalled: (id) => { window.__INSTALLED = id; },
      });
    },
    { catalog: CATALOG, ram: 32 * GiB },
  );
  const root = page.locator("#test-root");
  await root.locator("[data-engine-gate-other]").click();

  // The three that fit a 32 GB Mac, named as in Settings → Models, with the
  // suggestion selected. The screen stays open; no other window.
  const choices = root.locator("[data-engine-gate-choice]");
  await expect(choices).toHaveCount(3);
  await expect(root.locator('[data-engine-gate-choice="fast"]')).toContainText("Fast");
  await expect(root.locator('[data-engine-gate-choice="fast"]')).toContainText("Gemma 4 E4B");
  await expect(root.locator('[data-engine-gate-choice="balanced"]')).toContainText("Gemma 4 12B");
  await expect(root.locator('[data-engine-gate-choice="capable"]')).toContainText("Most capable");
  await expect(root.locator('[data-engine-gate-choice="balanced"]')).toHaveAttribute("data-selected", "true");
  await expect(root.locator("[data-engine-gate-other]")).toHaveCount(0);
  expect(await page.evaluate(() => !!window.__MANAGER_OPENED)).toBe(false);

  await root.locator('[data-engine-gate-choice="capable"]').click();
  await expect(root.locator('[data-engine-gate-choice="capable"]')).toHaveAttribute("aria-checked", "true");
  await expect(root.locator('[data-engine-gate-choice="balanced"]')).not.toHaveAttribute("data-selected", "true");
  // The search model stays ticked.
  await expect(root.locator("[data-engine-gate-search-model]")).toBeChecked();
  // Still inside the dialog with three choices on show.
  const box = await root.locator("[data-engine-gate]").boundingBox();
  const dl = await root.locator("[data-engine-gate-download]").boundingBox();
  expect(dl.x + dl.width).toBeLessThanOrEqual(box.x + box.width);
  await root.locator("[data-engine-gate-download]").click();

  await page.waitForFunction(() => window.__DL["gemma4-26b-a4b"]);
  await expect(root).toContainText("Gemma 4 26B-A4B");
  await page.evaluate(() => {
    window.__INVOKE_RESPONSES.llm_list_models = () => ({ models: [{ name: "gemma4-26b-a4b" }] });
    const d = window.__DL["gemma4-26b-a4b"];
    d.ch.__deliver({ status: "success" });
    d.res();
  });
  // Then the search model, then the chosen model is handed over.
  await page.waitForFunction(() => window.__DL["nomic-embed-text"]);
  await expect(root).toContainText("Step 2 of 2");
  await page.evaluate(() => {
    const d = window.__DL["nomic-embed-text"];
    d.ch.__deliver({ status: "success" });
    d.res();
  });
  await page.waitForFunction(() => window.__INSTALLED === "gemma4-26b-a4b");
});

test("Choose another points at Settings → Advanced for every other model", async ({ page }) => {
  await mountEngineGate(page, { ram: 16 * GiB });
  const root = page.locator("#test-root");
  await root.locator("[data-engine-gate-other]").click();
  // On 16 GB the 12B is the largest that fits, so it is Most capable here.
  await expect(root.locator('[data-engine-gate-choice="capable"]')).toHaveAttribute("data-selected", "true");
  await page.evaluate(() => {
    window.__MSGS = [];
    window.addEventListener("message", (e) => window.__MSGS.push(e.data));
  });
  await root.locator("[data-engine-gate-advanced]").click();
  await page.waitForFunction(() => (window.__TEST_CALLS.onDismiss || 0) >= 1);
  await page.waitForFunction(() =>
    window.__MSGS.some((m) => m && m.type === "__activate_edit_mode" && m.tab === "advanced"),
  );
});

// ── EngineMigrationOffer ──────────────────────────────────────────────────

test.describe("EngineMigrationOffer", () => {
  test("Keep Ollama fires onKeepOllama", async ({ page }) => {
    await page.evaluate(() => window.__TEST_MOUNT("EngineMigrationOffer", { open: true }));
    const root = page.locator("#test-root");
    await expect(root).toContainText("Ekorbia can run models itself now");
    await page.locator("#test-root button", { hasText: "Keep Ollama" }).click();
    await page.waitForFunction(() => (window.__TEST_CALLS.onKeepOllama || 0) >= 1);
  });

  test("Switch to bundled engine fires onSwitchToEngine", async ({ page }) => {
    await page.evaluate(() => window.__TEST_MOUNT("EngineMigrationOffer", { open: true }));
    await page.locator("#test-root button", { hasText: "Switch to bundled engine" }).click();
    await page.waitForFunction(() => (window.__TEST_CALLS.onSwitchToEngine || 0) >= 1);
  });

  test("Escape fires onDismiss", async ({ page }) => {
    await page.evaluate(() => window.__TEST_MOUNT("EngineMigrationOffer", { open: true }));
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => (window.__TEST_CALLS.onDismiss || 0) >= 1);
  });
});
