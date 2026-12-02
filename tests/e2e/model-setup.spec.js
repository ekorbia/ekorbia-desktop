// Which model answers when the first-run screen was not the way a model was
// installed, and what happens when the model that searches documents is
// missing. All in the REAL app (helpers/app.js).
//
// Dec 2026, on a new 32 GB Mac: the model came from somewhere other than
// the first-run screen, the app default stayed the placeholder
// 'gemma4:latest' (only corrected at launch, when nothing was installed),
// and Home's question asked the engine for `gemma4:latest.gguf`. Separately,
// the warning for a missing search model told bundled-engine users to run
// `ollama pull`.

const { test, expect } = require("@playwright/test");
const { openApp, openWorkspace } = require("./helpers/app");

// A new install that has already seen the welcome and skipped the model
// choice: nothing on disk. Downloads are held open and finished from the
// test (`window.__finishDownload(id)`), which also lists the model.
function seedNothingInstalled() {
  const R = window.__INVOKE_RESPONSES;
  window.__INSTALLED = [];
  R.llm_list_models = () => ({ models: window.__INSTALLED.map((n) => ({ name: n, model: n, size: 1 })) });
  R.engine_catalog = () => ({
    version: 1,
    models: [
      { id: "gemma4-e4b", label: "Gemma 4 E4B", purpose: "chat", suggest: true, minRamGb: 8, caps: { vision: true }, totalBytes: 6.1e9, installed: false },
      { id: "gemma4-12b", label: "Gemma 4 12B", purpose: "chat", suggest: true, recommended: true, minRamGb: 16, caps: { vision: true }, totalBytes: 7.2e9, installed: false },
      { id: "nomic-embed-text", label: "Nomic Embed", purpose: "embed", minRamGb: 8, caps: {}, totalBytes: 2.74e8, installed: false },
    ],
  });
  R.system_profile = () => ({ totalRamBytes: 32 * 1024 * 1024 * 1024, platform: "macos", arch: "aarch64" });
  window.__DOWNLOADS = {};
  R.engine_download = (a) => new Promise((res) => { window.__DOWNLOADS[a.modelId] = { ch: a.onProgress, res }; });
  window.__finishDownload = (id) => {
    const d = window.__DOWNLOADS[id];
    window.__INSTALLED.push(id);
    d.ch.__deliver({ status: "success" });
    d.res();
  };
}

const streamedModels = (page) =>
  page.evaluate(() => window.__INVOKES.filter((c) => c.cmd === "llm_chat_stream").map((c) => c.args.body.model));

test("with no model installed, Home's question says so and keeps the question", async ({ page }) => {
  await openApp(page, seedNothingInstalled);
  // The setup screen opens for a new install; this person skips it.
  await page.locator("[data-engine-gate-skip]").click();
  const input = page.locator("[data-home-ask-input]");
  await input.fill("Summarise the lease");
  await page.locator("[data-home-ask-send]").click();
  await expect(page.getByText("Choose one in Settings → Models. It downloads once.")).toBeVisible();
  await expect(input).toHaveValue("Summarise the lease");
  await expect(page.locator("[data-home]")).toBeVisible();
  expect(await streamedModels(page)).toEqual([]);
});

test("a model downloaded after the first-run screen becomes the default, and Home's question uses it", async ({ page }) => {
  await openApp(page, seedNothingInstalled);
  await page.locator("[data-engine-gate-skip]").click();
  // Nothing was installed at launch, so there is no default to keep.
  expect(await page.evaluate(() => localStorage.getItem("ekorbia.main.model"))).toBeNull();

  // A download from anywhere in the app (Settings → Models, Advanced):
  // the pull store announces the change when it ends.
  await page.evaluate(() => { window.__done = ekPullModel("gemma4-e4b", { engine: true, silent: true }); });
  await page.waitForFunction(() => window.__DOWNLOADS["gemma4-e4b"]);
  await page.evaluate(async () => { window.__finishDownload("gemma4-e4b"); await window.__done; });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("ekorbia.main.model"))).toBe("gemma4-e4b");

  await page.locator("[data-home-ask-input]").fill("Summarise the lease");
  await page.locator("[data-home-ask-send]").click();
  await expect(page.getByText("Partial reply text")).toBeVisible();
  expect(await streamedModels(page)).toEqual(["gemma4-e4b"]);
});

test("a default whose model is gone gives way to the installed one the catalog recommends — never the search model", async ({ page }) => {
  await openApp(page, () => {
    localStorage.setItem("ekorbia.main.model", "gemma4-26b-a4b"); // deleted since
    window.__INVOKE_RESPONSES.llm_list_models = () => ({
      models: [{ name: "nomic-embed-text" }, { name: "gemma4-e4b" }, { name: "gemma4-12b" }],
    });
    window.__INVOKE_RESPONSES.engine_catalog = () => ({
      version: 1,
      models: [
        { id: "gemma4-e4b", label: "Gemma 4 E4B", purpose: "chat", minRamGb: 8, totalBytes: 6e9, caps: {} },
        { id: "gemma4-12b", label: "Gemma 4 12B", purpose: "chat", recommended: true, minRamGb: 16, totalBytes: 7e9, caps: {} },
        { id: "nomic-embed-text", label: "Nomic Embed", purpose: "embed", minRamGb: 8, totalBytes: 3e8, caps: {} },
      ],
    });
  });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("ekorbia.main.model"))).toBe("gemma4-12b");

  // Only the search model left: there is no chat model to fall back to.
  await page.evaluate(() => {
    window.__INVOKE_RESPONSES.llm_list_models = () => ({ models: [{ name: "nomic-embed-text" }] });
    window.dispatchEvent(new Event("ekorbia:models-changed"));
  });
  await page.locator("[data-home-ask-input]").fill("Summarise the lease");
  await page.locator("[data-home-ask-send]").click();
  await expect(page.getByText("Choose one in Settings → Models. It downloads once.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("ekorbia.main.model"))).toBe("gemma4-12b");
});

// ── The search model ───────────────────────────────────────────────────────

// Engine backend, a chat model installed, the search model not; adding a
// folder answers with a row that is still indexing.
function seedNoSearchModel() {
  const R = window.__INVOKE_RESPONSES;
  R.llm_list_models = () => ({ models: [{ name: "gemma4-12b" }] });
  R.llm_embed_model_check = () => ({ installed: false, model: "nomic-embed-text" });
  R.attachment_add_folder = (a) => ({
    id: "att-docs", chatId: a.chatId, kind: "folder", path: a.path, label: "Lease documents",
    bytes: 0, addedAt: 1, status: "indexing", error: null, fileCount: 0,
  });
  R.attachment_reindex = () => undefined;
  window.__TAURI__.dialog = { open: async () => "/Users/someone/Lease documents" };
  window.__DOWNLOADS = {};
  R.engine_download = (a) => new Promise((res) => { window.__DOWNLOADS[a.modelId] = { ch: a.onProgress, res }; });
}

async function addFolder(page) {
  await openWorkspace(page, null);
  await page.locator("[data-composer-plus]").click();
  await page.locator("[data-plus-folder]").click();
}

test("a folder without the search model offers to download it, then indexes the folder again", async ({ page }) => {
  await openApp(page, seedNoSearchModel);
  await addFolder(page);
  await expect(page.getByText("Large files and folders need the search model")).toBeVisible();
  // The size comes from the catalog; the engine is never told to `ollama pull`.
  await expect(page.getByText("It is a 300 MB download.", { exact: false })).toBeVisible();
  await expect(page.getByText("ollama pull", { exact: false })).toHaveCount(0);
  // Nothing downloads until asked.
  expect(await page.evaluate(() => Object.keys(window.__DOWNLOADS))).toEqual([]);

  // Indexing fails for want of the model.
  await page.evaluate(() =>
    window.__TAURI__.event.emit("attachment:status_changed", { id: "att-docs", status: "error", error: "no embedding model" }),
  );
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await page.waitForFunction(() => window.__DOWNLOADS["nomic-embed-text"]);
  await page.evaluate(() => {
    const d = window.__DOWNLOADS["nomic-embed-text"];
    d.ch.__deliver({ status: "success" });
    d.res();
  });
  await expect
    .poll(() => page.evaluate(() => window.__INVOKES.filter((c) => c.cmd === "attachment_reindex").map((c) => c.args)))
    .toEqual([{ id: "att-docs" }]);
  await expect(page.getByText("The search model is installed")).toBeVisible();
});

test("with the offline lock on, the message says the lock is why and offers no download", async ({ page }) => {
  await openApp(page, seedNoSearchModel);
  // The lock goes on as Rust announces it.
  await page.evaluate(() => {
    window.__INVOKE_RESPONSES.privacy_status = () => ({ locked: true });
    window.__TAURI__.event.emit("privacy:changed", null);
  });
  await expect(page.locator("[data-status-line]")).toContainText("Offline lock on");
  await addFolder(page);
  await expect(page.getByText("the offline lock is on", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open Privacy" })).toBeVisible();
});
