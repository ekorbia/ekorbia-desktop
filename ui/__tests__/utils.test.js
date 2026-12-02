// node:test cases for the pure helpers extracted to ui/utils.js. Run with:
//   node --test ui/__tests__/
// from the repo root. Zero dependencies — node:test ships with Node 18+.

const { test } = require("node:test");
const assert = require("node:assert");
const {
  detectPlatform,
  formatHotkey,
  hotkeyFromEvent,
  escapeHtml,
  escapeAttr,
  relativeTime,
  tryParseJson,
  genId,
  formatBytes,
  accumulatePullProgress,
  voiceModelProgress,
  formatClock,
  applyThinkPref,
  reasoningInit,
  reasoningAdd,
  reasoningClose,
  reasoningFields,
  thoughtLabel,
  ctxSizeLabel,
  recommendGemmaModel,
  recommendEngineModel,
  planClosePrivateTabs,
  chatIdOfMessage,
  ggufNameFromFile,
  parseHfGgufLink,
  parseHfRepo,
  ggufQuantLabel,
  recipeToFormDefaults,
  buildTodayDigest,
  bucketChatsByDate,
  instantiateSpacePinnedAttachments,
  hexToRgbTriplet,
  lightenHex,
  isLocalEndpoint,
  netPurposeWords,
  netResultWords,
  netBytesWords,
  netRowTitle,
  netWhen,
  netSentOffWords,
  netCountsWords,
  LOOK_DEFAULT,
  LOOK_CHOICES,
  normalizeLook,
  resolveLook,
  isStarred,
  sortTemplates,
  starredTemplates,
  filterTemplates,
  templateHint,
  templateCopyName,
  previewSnippet,
  SELECTION_ACTIONS,
  buildSelectionRequest,
  CONTEXT_REPLY_RESERVE,
  requestTextChars,
  needsContextCheck,
  contextOverflowText,
  contextPreflight,
  describeContextOverflow,
  extractMathSegments,
  restoreMathSegments,
  replyImageIsInline,
  externalLinkTarget,
  chatsInWorkspace,
  workspaceSummaries,
  recentChatItems,
  tabWorkspaceId,
  unsavedTabsForWorkspace,
  nextTabInWorkspace,
  privacyStatus,
  workspaceDocsLabel,
  MODEL_TIER_INFO,
  modelTiers,
  describeModel,
  chatDocumentCount,
  documentsLabel,
  docxParts,
  docxUsesLetter,
  codeBlockFileName,
} = require("../utils.js");

// ── formatHotkey ─────────────────────────────────────────────────────────

test("formatHotkey: empty / null returns 'Not set'", () => {
  assert.equal(formatHotkey(""), "Not set");
  assert.equal(formatHotkey(null), "Not set");
  assert.equal(formatHotkey(undefined), "Not set");
});

test("formatHotkey: known modifiers and code", () => {
  // The default Quick-query hotkey in CLAUDE.md / settings.
  assert.equal(formatHotkey("Super+Shift+Space"), "⌘⇧Space");
});

test("formatHotkey: KeyA / Digit5 prefix strips", () => {
  assert.equal(formatHotkey("Super+KeyA"), "⌘A");
  assert.equal(formatHotkey("Super+Shift+Digit5"), "⌘⇧5");
});

test("formatHotkey: arrows + esc + tab map to symbols", () => {
  assert.equal(formatHotkey("Ctrl+ArrowUp"), "⌃↑");
  assert.equal(formatHotkey("Alt+Escape"), "⌥Esc");
  assert.equal(formatHotkey("Shift+Tab"), "⇧⇥");
});

test("formatHotkey: unknown token passes through", () => {
  // F-keys aren't in either glyph map → returned verbatim.
  assert.equal(formatHotkey("Ctrl+F12"), "⌃F12");
});

test("formatHotkey: equivalent modifier names map to same glyph", () => {
  // Tauri uses "Super"; some specs use "Cmd"/"Meta" — UI shouldn't care.
  assert.equal(formatHotkey("Cmd+KeyA"), "⌘A");
  assert.equal(formatHotkey("Meta+KeyA"), "⌘A");
  assert.equal(formatHotkey("Option+KeyA"), "⌥A");
});

// ── formatHotkey: cross-platform rendering (Phases L1 / W1) ─────────────

test("formatHotkey: Linux renders modifiers as text with + separators", () => {
  // Linux convention is plain text labels — the platform doesn't have a
  // dedicated Spotlight-style icon vocabulary the way macOS does.
  assert.equal(formatHotkey("Super+Shift+Space", "linux"), "Super+Shift+Space");
  assert.equal(formatHotkey("Ctrl+Alt+KeyN", "linux"), "Ctrl+Alt+N");
  assert.equal(formatHotkey("Super+Digit5", "linux"), "Super+5");
});

test("formatHotkey: Windows renders Super as 'Win' with + separators", () => {
  // Windows users expect "Win+Shift+Space", not "Super+...". The Tauri
  // underlying spec still uses "Super" — we translate at the UI layer
  // so storage stays cross-platform.
  assert.equal(formatHotkey("Super+Shift+Space", "windows"), "Win+Shift+Space");
  assert.equal(formatHotkey("Super+KeyA", "windows"), "Win+A");
  assert.equal(formatHotkey("Cmd+KeyA", "windows"), "Win+A");
  assert.equal(formatHotkey("Meta+KeyA", "windows"), "Win+A");
});

test("formatHotkey: Linux + Windows pass through unknown tokens", () => {
  assert.equal(formatHotkey("Ctrl+F12", "linux"), "Ctrl+F12");
  assert.equal(formatHotkey("Ctrl+F12", "windows"), "Ctrl+F12");
});

test("formatHotkey: empty / null returns 'Not set' on every platform", () => {
  assert.equal(formatHotkey("", "linux"), "Not set");
  assert.equal(formatHotkey(null, "windows"), "Not set");
});

// ── detectPlatform ──────────────────────────────────────────────────────

test("detectPlatform: Node (no navigator) returns 'macos'", () => {
  // Default to macOS in Node because the existing test suite was written
  // against the macOS glyphs. Real browsers populate navigator and route
  // to the correct branch automatically.
  assert.equal(detectPlatform(), "macos");
});

// Note: the UI-side `OLLAMA_BASE: uses IPv4 explicitly` regression test
// was removed in Phase B (Jun 2026) when the UI stopped touching Ollama
// HTTP directly. The IPv4 invariant now lives in
// src-tauri/src/ollama.rs's `OLLAMA_BASE` constant; verify it there.

// ── hotkeyFromEvent ──────────────────────────────────────────────────────

test("hotkeyFromEvent: bare modifier press returns null", () => {
  // Capture should keep listening when only a modifier is down — the user
  // is reaching for the actual key.
  assert.equal(
    hotkeyFromEvent({ code: "ShiftLeft", metaKey: false, ctrlKey: false, altKey: false, shiftKey: true }),
    null
  );
});

test("hotkeyFromEvent: no modifier returns null", () => {
  // Don't bind plain letters to global shortcuts.
  assert.equal(
    hotkeyFromEvent({ code: "KeyA", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false }),
    null
  );
});

test("hotkeyFromEvent: valid combo produces spec", () => {
  const spec = hotkeyFromEvent({
    code: "KeyA",
    metaKey: true,
    ctrlKey: false,
    altKey: false,
    shiftKey: true,
  });
  assert.equal(spec, "Super+Shift+KeyA");
});

test("hotkeyFromEvent: modifier order is canonical", () => {
  // Meta → Ctrl → Alt → Shift → code. Locks in the spec format so the
  // Rust-side registry can match on string equality.
  const spec = hotkeyFromEvent({
    code: "Space",
    metaKey: true,
    ctrlKey: true,
    altKey: true,
    shiftKey: true,
  });
  assert.equal(spec, "Super+Ctrl+Alt+Shift+Space");
});

// ── escapeHtml / escapeAttr ──────────────────────────────────────────────

test("escapeHtml: dangerous chars are entity-encoded", () => {
  // Security-critical: assistant message text rendered as markdown HTML
  // goes through this before injection. A regression here is an XSS.
  assert.equal(
    escapeHtml("<script>alert('XSS&\"hi\"')</script>"),
    "&lt;script&gt;alert(&#39;XSS&amp;&quot;hi&quot;&#39;)&lt;/script&gt;"
  );
});

test("escapeHtml: non-string input is coerced", () => {
  // Defensive — markdown.jsx feeds numbers + objects through here.
  assert.equal(escapeHtml(42), "42");
  assert.equal(escapeHtml(null), "null");
});

test("escapeAttr: strips everything but alnum + _-", () => {
  // Whitelist-based — used when building attribute values by string
  // concatenation (citation chips). Stricter than escapeHtml because
  // attribute contexts have more injection surface.
  assert.equal(escapeAttr("file-1_abc"), "file-1_abc");
  assert.equal(escapeAttr("foo bar/../etc"), "foobaretc");
  assert.equal(escapeAttr("\" onclick=alert(1) \""), "onclickalert1");
});

// ── relativeTime ─────────────────────────────────────────────────────────

test("relativeTime: < 60s returns 'now'", () => {
  const now = Math.floor(Date.now() / 1000);
  assert.equal(relativeTime(now), "now");
  assert.equal(relativeTime(now - 30), "now");
});

test("relativeTime: < 1h returns minutes", () => {
  const now = Math.floor(Date.now() / 1000);
  assert.equal(relativeTime(now - 60), "1m");
  assert.equal(relativeTime(now - 1800), "30m");
});

test("relativeTime: < 1d returns hours", () => {
  const now = Math.floor(Date.now() / 1000);
  assert.equal(relativeTime(now - 3600), "1h");
  assert.equal(relativeTime(now - 7200), "2h");
});

test("relativeTime: >= 1d returns days", () => {
  const now = Math.floor(Date.now() / 1000);
  assert.equal(relativeTime(now - 86400), "1d");
  assert.equal(relativeTime(now - 86400 * 7), "7d");
});

test("relativeTime: verbose mode adds 'ago' suffix + 'just now'", () => {
  const now = Math.floor(Date.now() / 1000);
  const v = { verbose: true };
  assert.equal(relativeTime(now,             v), "just now");
  assert.equal(relativeTime(now - 30,        v), "just now");
  assert.equal(relativeTime(now - 60,        v), "1m ago");
  assert.equal(relativeTime(now - 1800,      v), "30m ago");
  assert.equal(relativeTime(now - 3600,      v), "1h ago");
  assert.equal(relativeTime(now - 86400,     v), "1d ago");
  assert.equal(relativeTime(now - 86400 * 7, v), "7d ago");
});

test("relativeTime: future timestamps clamp to 'now' (no negative diffs)", () => {
  // Clock skew or a server-side timestamp slightly ahead would otherwise
  // render as "-3m" / "-3m ago". Clamp keeps the label benign.
  const now = Math.floor(Date.now() / 1000);
  assert.equal(relativeTime(now + 30), "now");
  assert.equal(relativeTime(now + 60, { verbose: true }), "just now");
});

// ── tryParseJson ─────────────────────────────────────────────────────────

test("tryParseJson: valid JSON parses", () => {
  assert.deepEqual(tryParseJson('{"a":1}', null), { a: 1 });
  assert.deepEqual(tryParseJson("[1,2,3]", null), [1, 2, 3]);
});

test("tryParseJson: invalid JSON returns fallback", () => {
  assert.equal(tryParseJson("not json", "fallback"), "fallback");
  assert.equal(tryParseJson("{unterminated", null), null);
  assert.deepEqual(tryParseJson("[", []), []);
});

// ── genId ────────────────────────────────────────────────────────────────

test("genId: non-empty string", () => {
  const id = genId();
  assert.equal(typeof id, "string");
  assert.ok(id.length > 5, "id should be at least a few chars");
});

test("genId: two calls produce different ids", () => {
  // Time-based + random suffix — collision rate is astronomically low.
  // If this ever flakes, the random slice is too short.
  const a = genId();
  const b = genId();
  assert.notEqual(a, b);
});

// ── bucketChatsByDate ────────────────────────────────────────────────────
//
// Earlier this helper was `groupChatsForSidebar`, which produced both a
// per-group array AND a per-date-section array. Groups were replaced
// entirely by Spaces (workspace bundles) — the Sidebar now filters
// chatRows by activeSpaceId BEFORE passing them in, so the helper only
// has to do pure date bucketing.

// Convenience: build a chat row with date-aware createdAt + updatedAt.
// All tests fix `now` to a known timestamp so bucket boundaries are stable.
function mkChat(overrides) {
  const nowSec = Math.floor(Date.now() / 1000);
  return Object.assign(
    {
      id: "c-x",
      title: "untitled",
      model: "m",
      createdAt: nowSec,
      updatedAt: nowSec,
      tabType: null,
      multiModels: null,
      spaceId: null,
    },
    overrides
  );
}

test("bucketChatsByDate: no chats returns empty shape", () => {
  assert.deepEqual(bucketChatsByDate([]), { dateSections: [] });
});

test("bucketChatsByDate: handles null/undefined args without crashing", () => {
  // Defensive: callers may invoke this before the first db_load_chats
  // returns. Should not throw — empty shape is the right answer.
  assert.deepEqual(bucketChatsByDate(null), { dateSections: [] });
  assert.deepEqual(bucketChatsByDate(undefined), { dateSections: [] });
});

test("bucketChatsByDate: chats fall into the Today section", () => {
  const out = bucketChatsByDate([mkChat({ id: "c1", title: "today" })]);
  assert.equal(out.dateSections.length, 1);
  assert.equal(out.dateSections[0].section, "Today");
  assert.equal(out.dateSections[0].items[0].id, "c1");
});

test("bucketChatsByDate: empty DATE buckets are filtered (no 'Older' if nothing's old)", () => {
  const out = bucketChatsByDate([mkChat({ id: "c1", title: "today" })]);
  // Only the Today section, no Yesterday/Last 7 days/etc.
  assert.equal(out.dateSections.length, 1);
  assert.equal(out.dateSections[0].section, "Today");
});

test("bucketChatsByDate: spaceId rides through onto each item", () => {
  // The context menu's "Move to Space" submenu needs this to grey out
  // the chat's current Space; the sidebar item shape must carry it.
  const chats = [
    mkChat({ id: "c1", spaceId: "s1" }),
    mkChat({ id: "c2" }), // spaceId default is null
  ];
  const out = bucketChatsByDate(chats);
  const items = out.dateSections[0].items;
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  assert.equal(byId.c1.spaceId, "s1");
  assert.equal(byId.c2.spaceId, null);
});

test("bucketChatsByDate: multiModels JSON is parsed once per chat", () => {
  // Per-row reshape: sidebar items get a parsed `models` array (or null
  // on malformed/absent).
  const chats = [
    mkChat({
      id: "c1",
      tabType: "multi-pending",
      multiModels: '["llama3","gemma4"]',
    }),
    mkChat({ id: "c2", multiModels: "not valid json" }),
  ];
  const out = bucketChatsByDate(chats);
  const items = out.dateSections[0].items;
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  assert.deepEqual(byId.c1.models, ["llama3", "gemma4"]);
  assert.equal(byId.c1.tabType, "multi-pending");
  // Malformed JSON falls back to null — chat behaves as single-mode.
  assert.equal(byId.c2.models, null);
});

test("bucketChatsByDate: every chat appears in exactly one section", () => {
  // Bug guard: bucket boundaries must partition. The test uses 5 chats
  // straddling every bucket window so a misordered boundary would lose
  // or duplicate one.
  const day = 86400;
  const nowSec = Math.floor(Date.now() / 1000);
  const chats = [
    mkChat({ id: "today",     createdAt: nowSec }),
    mkChat({ id: "yesterday", createdAt: nowSec - day - 60 }),
    mkChat({ id: "this-week", createdAt: nowSec - 3 * day }),
    mkChat({ id: "this-month",createdAt: nowSec - 15 * day }),
    mkChat({ id: "older",     createdAt: nowSec - 100 * day }),
  ];
  const out = bucketChatsByDate(chats);
  const seen = new Set();
  for (const s of out.dateSections) {
    for (const it of s.items) {
      assert.ok(!seen.has(it.id), `id ${it.id} appeared twice across sections`);
      seen.add(it.id);
    }
  }
  assert.equal(seen.size, 5, "every chat must be bucketed exactly once");
});

// ── instantiateSpacePinnedAttachments (Phase 4) ───────────────────────────
//
// Pure dispatcher contract. The helper takes an `invokeFn` parameter
// (no global dependency) so tests can hand it a recording mock that
// pushes every call into an array. The contract pinned here is what
// the App-scope wrapper in main.jsx relies on — the comments at the
// helper's definition in utils.js spell it out.

// Build a fake invoke that records calls AND optionally throws on
// matches against synthetic-failure needles (substring match on the
// JSON-encoded call signature). Returns { invokeFn, calls } so each
// test can assert on the recorded sequence.
function recordingInvoke(throwIfMatch) {
  const calls = [];
  const invokeFn = async (cmd, args) => {
    calls.push({ cmd, args });
    const sig = JSON.stringify({ cmd, args });
    for (const needle of throwIfMatch || []) {
      if (sig.includes(needle)) {
        throw new Error("synthetic failure: " + needle);
      }
    }
    return { ok: true };
  };
  return { invokeFn, calls };
}

test("instantiateSpacePinnedAttachments: empty list → no invokes, onComplete fires", async () => {
  const { invokeFn, calls } = recordingInvoke();
  let completes = 0;
  await instantiateSpacePinnedAttachments(invokeFn, "c1", [], {
    onComplete: () => { completes++; },
  });
  assert.deepEqual(calls, []);
  // onComplete must fire even on the fast-return path so callers don't
  // have to special-case empty.
  assert.equal(completes, 1);
});

test("instantiateSpacePinnedAttachments: missing chatId → no invokes, onComplete fires", async () => {
  const { invokeFn, calls } = recordingInvoke();
  let completes = 0;
  await instantiateSpacePinnedAttachments(invokeFn, "", [{ kind: "file", path: "/a.md" }], {
    onComplete: () => { completes++; },
  });
  assert.deepEqual(calls, []);
  assert.equal(completes, 1);
});

test("instantiateSpacePinnedAttachments: missing onComplete is harmless", async () => {
  // Saves callers from threading a no-op when they don't care.
  const { invokeFn } = recordingInvoke();
  await assert.doesNotReject(
    instantiateSpacePinnedAttachments(invokeFn, "c1", [], {}),
  );
  // And the function should also tolerate a completely-omitted opts
  // bag — App-side wrappers occasionally pass nothing.
  await assert.doesNotReject(
    instantiateSpacePinnedAttachments(invokeFn, "c1", []),
  );
});

test("instantiateSpacePinnedAttachments: every file path goes into ONE attachment_add_files", async () => {
  // The KEY perf property: 12 pinned files = 1 round-trip, not 12.
  const { invokeFn, calls } = recordingInvoke();
  await instantiateSpacePinnedAttachments(invokeFn, "c1", [
    { kind: "file", path: "/style-guide.md" },
    { kind: "file", path: "/glossary.md" },
    { kind: "file", path: "/character-sheet.md" },
  ]);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {
    cmd: "attachment_add_files",
    args: { chatId: "c1", paths: ["/style-guide.md", "/glossary.md", "/character-sheet.md"] },
  });
});

test("instantiateSpacePinnedAttachments: each folder gets its own attachment_add_folder", async () => {
  // Folders are dispatched serially — the Rust walker takes the
  // SQLite write lock; running 3 walkers concurrently would just
  // serialize inside rusqlite anyway.
  const { invokeFn, calls } = recordingInvoke();
  await instantiateSpacePinnedAttachments(invokeFn, "c1", [
    { kind: "folder", path: "/research" },
    { kind: "folder", path: "/drafts" },
  ]);
  assert.deepEqual(calls, [
    { cmd: "attachment_add_folder", args: { chatId: "c1", path: "/research" } },
    { cmd: "attachment_add_folder", args: { chatId: "c1", path: "/drafts" } },
  ]);
});

test("instantiateSpacePinnedAttachments: files dispatch BEFORE folders", async () => {
  // UX property: small files surface fast; the user gets feedback
  // before the folder walker churns.
  const { invokeFn, calls } = recordingInvoke();
  await instantiateSpacePinnedAttachments(invokeFn, "c1", [
    { kind: "folder", path: "/research" },
    { kind: "file", path: "/style-guide.md" },
  ]);
  assert.equal(calls[0].cmd, "attachment_add_files");
  assert.equal(calls[1].cmd, "attachment_add_folder");
});

test("instantiateSpacePinnedAttachments: a folder failure does NOT block subsequent folders", async () => {
  // Partial-broken-state resilience. One pinned folder moved off disk,
  // the rest should still try.
  const { invokeFn, calls } = recordingInvoke(["/broken"]);
  const errors = [];
  let completes = 0;
  await instantiateSpacePinnedAttachments(invokeFn, "c1", [
    { kind: "folder", path: "/broken" },
    { kind: "folder", path: "/good" },
  ], {
    onError: (e, kind, path) => errors.push({ kind, path: path || null, message: String(e) }),
    onComplete: () => { completes++; },
  });
  assert.deepEqual(calls, [
    { cmd: "attachment_add_folder", args: { chatId: "c1", path: "/broken" } },
    { cmd: "attachment_add_folder", args: { chatId: "c1", path: "/good" } },
  ]);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].kind, "folder");
  assert.equal(errors[0].path, "/broken");
  assert.match(errors[0].message, /synthetic failure/);
  // onComplete still fires after all dispatches resolve.
  assert.equal(completes, 1);
});

test("instantiateSpacePinnedAttachments: a files-batch failure does NOT block folders", async () => {
  const { invokeFn, calls } = recordingInvoke(["attachment_add_files"]);
  const errors = [];
  await instantiateSpacePinnedAttachments(invokeFn, "c1", [
    { kind: "file", path: "/a.md" },
    { kind: "file", path: "/b.md" },
    { kind: "folder", path: "/research" },
  ], {
    onError: (e, kind, path) => errors.push({ kind, path: path || null }),
  });
  assert.deepEqual(calls, [
    { cmd: "attachment_add_files", args: { chatId: "c1", paths: ["/a.md", "/b.md"] } },
    { cmd: "attachment_add_folder", args: { chatId: "c1", path: "/research" } },
  ]);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].kind, "files");
  // Files-batch errors don't carry a per-path — the batch failed as a
  // unit. The App's toast just says "some Space attachments failed".
  assert.equal(errors[0].path, null);
});

test("instantiateSpacePinnedAttachments: silently drops entries with no kind or no path", async () => {
  // Defensive: a corrupt space_attachments row shouldn't poison the
  // dispatch for the well-formed ones.
  const { invokeFn, calls } = recordingInvoke();
  await instantiateSpacePinnedAttachments(invokeFn, "c1", [
    null,
    undefined,
    { kind: "file" }, // no path
    { kind: "file", path: "/good.md" },
    { kind: "folder", path: "" }, // empty path
    { kind: "folder", path: "/research" },
  ]);
  assert.deepEqual(calls, [
    { cmd: "attachment_add_files", args: { chatId: "c1", paths: ["/good.md"] } },
    { cmd: "attachment_add_folder", args: { chatId: "c1", path: "/research" } },
  ]);
});

// ── formatBytes ──────────────────────────────────────────────────────────

test("formatBytes: zero / null / undefined return empty string", () => {
  assert.equal(formatBytes(0), "");
  assert.equal(formatBytes(null), "");
  assert.equal(formatBytes(undefined), "");
});

test("formatBytes: sub-GB renders whole megabytes", () => {
  assert.equal(formatBytes(274_000_000), "274 MB");
  assert.equal(formatBytes(999_999_999), "1000 MB");
});

test("formatBytes: GB and above renders one decimal", () => {
  // Decimal units on purpose — matches `ollama list` / ollama.com.
  assert.equal(formatBytes(1_000_000_000), "1.0 GB");
  assert.equal(formatBytes(9_600_000_000), "9.6 GB");
  assert.equal(formatBytes(18_000_000_000), "18.0 GB");
});

// ── accumulatePullProgress ───────────────────────────────────────────────

test("accumulatePullProgress: null state initialises cleanly", () => {
  const s = accumulatePullProgress(null, null);
  assert.equal(s.pct, null); // indeterminate until a layer reports size
  assert.equal(s.done, false);
  assert.equal(s.error, null);
  assert.equal(s.totalBytes, 0);
});

test("accumulatePullProgress: sums per-digest layer totals", () => {
  // Ollama interleaves layers — totals must SUM across digests, not track
  // whichever layer reported last (that's the jumping-progress-bar bug).
  let s = accumulatePullProgress(null, {
    status: "pulling aaa", digest: "aaa", total: 1000, completed: 200,
  });
  s = accumulatePullProgress(s, {
    status: "pulling bbb", digest: "bbb", total: 3000, completed: 0,
  });
  assert.equal(s.totalBytes, 4000);
  assert.equal(s.completedBytes, 200);
  assert.equal(s.pct, 5);
  s = accumulatePullProgress(s, { status: "pulling bbb", digest: "bbb", total: 3000, completed: 3000 });
  s = accumulatePullProgress(s, { status: "pulling aaa", digest: "aaa", total: 1000, completed: 1000 });
  assert.equal(s.pct, 100);
});

test("accumulatePullProgress: bare status lines don't regress bytes", () => {
  let s = accumulatePullProgress(null, {
    status: "pulling aaa", digest: "aaa", total: 1000, completed: 600,
  });
  // Phase-transition lines carry no digest/total — byte counts must hold.
  s = accumulatePullProgress(s, { status: "verifying sha256 digest" });
  assert.equal(s.completedBytes, 600);
  assert.equal(s.statusLine, "verifying sha256 digest");
  // A layer line with a missing/zero completed must not regress either.
  s = accumulatePullProgress(s, { status: "pulling aaa", digest: "aaa", total: 1000 });
  assert.equal(s.completedBytes, 600);
});

test("accumulatePullProgress: success line flips done", () => {
  let s = accumulatePullProgress(null, { status: "pulling manifest" });
  assert.equal(s.done, false);
  s = accumulatePullProgress(s, { status: "success" });
  assert.equal(s.done, true);
});

test("accumulatePullProgress: in-band error is captured, not thrown", () => {
  // /api/pull reports a bad model name as HTTP 200 + {"error": "..."}.
  let s = accumulatePullProgress(null, { error: "pull model manifest: file does not exist" });
  assert.match(s.error, /file does not exist/);
  assert.equal(s.done, false);
});

test("accumulatePullProgress: does not mutate the previous state", () => {
  const a = accumulatePullProgress(null, {
    status: "pulling aaa", digest: "aaa", total: 1000, completed: 100,
  });
  const before = JSON.stringify(a);
  accumulatePullProgress(a, { digest: "aaa", status: "pulling aaa", total: 1000, completed: 900 });
  assert.equal(JSON.stringify(a), before);
});

// ── applyThinkPref ───────────────────────────────────────────────────────

test("applyThinkPref: thinking-capable model gets think:false", () => {
  const body = applyThinkPref({ model: "qwen3.5:2b", stream: true }, true);
  assert.equal(body.think, false);
});

test("applyThinkPref: non-thinking model leaves body untouched (no 400)", () => {
  // Sending `think` to a non-thinking model is a 400 in Ollama — the field
  // must be ABSENT, not false.
  const body = applyThinkPref({ model: "gemma4:e4b", stream: true }, false);
  assert.equal("think" in body, false);
});

test("applyThinkPref: undefined capability is treated as non-thinking", () => {
  // The capability map may not be populated yet (probe in flight) — fail
  // safe by NOT sending the field rather than risk a 400.
  const body = applyThinkPref({ model: "x", stream: true }, undefined);
  assert.equal("think" in body, false);
});

test("applyThinkPref: preserves other body fields and returns same object", () => {
  const input = { model: "qwen3.5:2b", messages: [{ role: "user", content: "hi" }], stream: true };
  const out = applyThinkPref(input, true);
  assert.equal(out, input); // mutate-and-return
  assert.equal(out.model, "qwen3.5:2b");
  assert.equal(out.stream, true);
  assert.deepEqual(out.messages, [{ role: "user", content: "hi" }]);
});

// ── recommendGemmaModel ──────────────────────────────────────────────────

const GiB = 1024 * 1024 * 1024;

test("recommendGemmaModel: unknown RAM → safe e4b default, flagged", () => {
  for (const v of [null, undefined, 0]) {
    const r = recommendGemmaModel(v);
    assert.equal(r.model, "gemma4:e4b");
    assert.equal(r.unknownRam, true);
    assert.equal(r.lowRam, false);
  }
});

test("recommendGemmaModel: 8 GB machine → e2b with low-RAM flag", () => {
  const r = recommendGemmaModel(8 * GiB);
  assert.equal(r.model, "gemma4:e2b");
  assert.equal(r.lowRam, true);
  assert.equal(r.unknownRam, false);
});

test("recommendGemmaModel: 16 GB → e4b, no low-RAM flag", () => {
  const r = recommendGemmaModel(16 * GiB);
  assert.equal(r.model, "gemma4:e4b");
  assert.equal(r.lowRam, false);
});

test("recommendGemmaModel: 32 GB → 12b", () => {
  assert.equal(recommendGemmaModel(32 * GiB).model, "gemma4:12b");
});

test("recommendGemmaModel: 64 GB → 26b", () => {
  assert.equal(recommendGemmaModel(64 * GiB).model, "gemma4:26b");
});

test("recommendGemmaModel: 128 GB → 31b", () => {
  assert.equal(recommendGemmaModel(128 * GiB).model, "gemma4:31b");
});

test("recommendGemmaModel: every result carries a download size + reason", () => {
  for (const gib of [4, 8, 16, 32, 64, 128]) {
    const r = recommendGemmaModel(gib * GiB);
    assert.match(r.approx, /\d/);
    assert.ok(r.reason && r.reason.length > 0);
  }
});

// ── recommendEngineModel ─────────────────────────────────────────────────

// Fixture mirroring the shape of the engine_catalog payload (catalog.json
// floors: e2b/e4b=8, 12b=16 [recommended], 26b-a4b=32).
const ENGINE_CATALOG = [
  { id: "gemma4-e2b", label: "Gemma 4 E2B", purpose: "chat", minRamGb: 8, totalBytes: 4.3e9, caps: { vision: true }, recommended: false },
  { id: "gemma4-e4b", label: "Gemma 4 E4B", purpose: "chat", minRamGb: 8, totalBytes: 6.1e9, caps: { vision: true }, recommended: false },
  { id: "gemma4-12b", label: "Gemma 4 12B", purpose: "chat", minRamGb: 16, totalBytes: 7.2e9, caps: { vision: true }, recommended: true },
  { id: "gemma4-26b-a4b", label: "Gemma 4 26B-A4B", purpose: "chat", minRamGb: 32, totalBytes: 15.4e9, caps: { vision: true }, recommended: false },
  { id: "nomic-embed-text", label: "Nomic Embed", purpose: "embed", minRamGb: 8, totalBytes: 0.27e9, caps: { vision: false }, recommended: false },
];

test("recommendEngineModel: empty / no-chat catalog → null", () => {
  assert.equal(recommendEngineModel([], 32 * GiB), null);
  assert.equal(recommendEngineModel(null, 32 * GiB), null);
  assert.equal(
    recommendEngineModel([{ id: "nomic", purpose: "embed", minRamGb: 8 }], 32 * GiB),
    null,
  );
});

test("recommendEngineModel: unknown RAM → catalog's recommended pick, flagged", () => {
  for (const v of [null, undefined, 0]) {
    const r = recommendEngineModel(ENGINE_CATALOG, v);
    assert.equal(r.id, "gemma4-12b"); // the `recommended: true` entry
    assert.equal(r.unknownRam, true);
    assert.equal(r.lowRam, false);
  }
});

test("recommendEngineModel: the flagged model when it fits, else the LARGEST that fits", () => {
  // Below the flagged 12B's 16 GB floor: largest that fits (both 8-floor fit; larger wins).
  assert.equal(recommendEngineModel(ENGINE_CATALOG, 8 * GiB).id, "gemma4-e4b");
  assert.equal(recommendEngineModel(ENGINE_CATALOG, 12 * GiB).id, "gemma4-e4b");
  // At or above it: the flagged 12B, even where the 26B fits too (Dec 2026:
  // a 32 GB Mac was first offered the 15 GB 26B).
  assert.equal(recommendEngineModel(ENGINE_CATALOG, 16 * GiB).id, "gemma4-12b");
  assert.equal(recommendEngineModel(ENGINE_CATALOG, 32 * GiB).id, "gemma4-12b");
  assert.equal(recommendEngineModel(ENGINE_CATALOG, 64 * GiB).id, "gemma4-12b");
});

test("recommendEngineModel: no flagged model → the largest that fits", () => {
  const cat = ENGINE_CATALOG.map((m) => ({ ...m, recommended: false }));
  assert.equal(recommendEngineModel(cat, 32 * GiB).id, "gemma4-26b-a4b");
  assert.equal(recommendEngineModel(cat, 16 * GiB).id, "gemma4-12b");
});

test("recommendEngineModel: below every floor → smallest with lowRam flag", () => {
  const r = recommendEngineModel(ENGINE_CATALOG, 4 * GiB);
  assert.equal(r.id, "gemma4-e2b"); // smallest by (floor, size)
  assert.equal(r.lowRam, true);
});

test("recommendEngineModel: every result carries id/label/approx/reason + vision", () => {
  for (const gib of [4, 8, 16, 32, 64]) {
    const r = recommendEngineModel(ENGINE_CATALOG, gib * GiB);
    assert.ok(r.id && r.label);
    assert.match(r.approx, /\d.*GB/);
    assert.ok(r.reason && r.reason.length > 0);
    assert.equal(r.vision, true);
  }
});

// ── ggufNameFromFile / parseHfGgufLink ───────────────────────────────────

test("ggufNameFromFile: strips .gguf, lowercases, dashes junk, trims", () => {
  assert.equal(ggufNameFromFile("Gemma-4-E4B_q4_0-it.gguf"), "gemma-4-e4b_q4_0-it");
  assert.equal(ggufNameFromFile("My Model (v2).GGUF"), "my-model-v2");
  assert.equal(ggufNameFromFile("...leading.gguf"), "leading");
  // No slashes survive (would fail engine::validate_model_name).
  assert.ok(!ggufNameFromFile("a/b/c.gguf")?.includes("/"));
  // Empty base → null, not "".
  assert.equal(ggufNameFromFile(".gguf"), null);
  assert.equal(ggufNameFromFile(""), null);
});

test("parseHfGgufLink: resolve URL passes through with a derived name", () => {
  const r = parseHfGgufLink(
    "https://huggingface.co/google/gemma-4-E4B/resolve/main/gemma-4-E4B_q4_0-it.gguf",
  );
  assert.equal(r.url,
    "https://huggingface.co/google/gemma-4-E4B/resolve/main/gemma-4-E4B_q4_0-it.gguf");
  assert.equal(r.name, "gemma-4-e4b_q4_0-it");
  assert.equal(r.file, "gemma-4-E4B_q4_0-it.gguf");
});

test("parseHfGgufLink: blob (page) URL is rewritten to resolve", () => {
  const r = parseHfGgufLink(
    "https://huggingface.co/org/repo/blob/main/model.gguf",
  );
  assert.equal(r.url, "https://huggingface.co/org/repo/resolve/main/model.gguf");
  assert.equal(r.name, "model");
});

test("parseHfGgufLink: scheme-less host path gets https://", () => {
  const r = parseHfGgufLink("huggingface.co/org/repo/resolve/main/m.gguf");
  assert.equal(r.url, "https://huggingface.co/org/repo/resolve/main/m.gguf");
});

test("parseHfGgufLink: query string is preserved (?download=true)", () => {
  const r = parseHfGgufLink(
    "https://huggingface.co/org/repo/resolve/main/m.gguf?download=true",
  );
  assert.match(r.url, /m\.gguf\?download=true$/);
  assert.equal(r.name, "m");
});

test("parseHfGgufLink: trims surrounding quotes/brackets", () => {
  const r = parseHfGgufLink('  "https://example.com/x/model.gguf"  ');
  assert.equal(r.url, "https://example.com/x/model.gguf");
  assert.equal(r.name, "model");
});

test("parseHfGgufLink: rejects non-.gguf, non-https, and junk → null", () => {
  assert.equal(parseHfGgufLink(""), null);
  assert.equal(parseHfGgufLink("   "), null);
  assert.equal(parseHfGgufLink("https://huggingface.co/org/repo"), null); // no file
  assert.equal(parseHfGgufLink("http://example.com/m.gguf"), null); // not https
  assert.equal(parseHfGgufLink("ftp://example.com/m.gguf"), null);
  assert.equal(parseHfGgufLink("just some text"), null);
  assert.equal(parseHfGgufLink("https://example.com/notagguf.bin"), null);
});

// ── parseHfRepo / ggufQuantLabel ─────────────────────────────────────────

test("parseHfRepo: bare org/model and HF URLs → canonical org/model", () => {
  assert.equal(parseHfRepo("Qwen/Qwen3.5-4B-GGUF"), "Qwen/Qwen3.5-4B-GGUF");
  assert.equal(parseHfRepo("https://huggingface.co/org/repo/tree/main"), "org/repo");
  assert.equal(parseHfRepo("huggingface.co/org/repo"), "org/repo");
  assert.equal(parseHfRepo("  https://huggingface.co/a/b/blob/main  "), "a/b");
});

test("parseHfRepo: rejects direct files, other hosts, and junk → null", () => {
  // A direct .gguf link is parseHfGgufLink's job, not a repo.
  assert.equal(parseHfRepo("https://huggingface.co/org/repo/resolve/main/m.gguf"), null);
  assert.equal(parseHfRepo("https://example.com/org/repo"), null);
  assert.equal(parseHfRepo("just-a-word"), null);
  assert.equal(parseHfRepo(""), null);
  assert.equal(parseHfRepo("org/"), null);
});

test("ggufQuantLabel: extracts the quant tag or '' ", () => {
  assert.equal(ggufQuantLabel("Qwen3.5-4B-Q4_K_M.gguf"), "Q4_K_M");
  assert.equal(ggufQuantLabel("path/to/model-Q8_0.gguf"), "Q8_0");
  assert.equal(ggufQuantLabel("x-IQ4_XS.gguf"), "IQ4_XS");
  assert.equal(ggufQuantLabel("model.F16.gguf"), "F16");
  assert.equal(ggufQuantLabel("plain-model.gguf"), "");
});

// ── recipeToFormDefaults ─────────────────────────────────────────────────

test("recipeToFormDefaults: custom / null recipe returns null", () => {
  assert.equal(recipeToFormDefaults(null, {}, 100), null);
  assert.equal(recipeToFormDefaults({ custom: true }, {}, 100), null);
});

test("recipeToFormDefaults: downloads recipe fills folder + notes + cutoff", () => {
  const paths = { downloadsDir: "/Users/x/Downloads", defaultNotesDir: "/Users/x/Documents/Ekorbia/watches" };
  const f = recipeToFormDefaults(
    { promptSlug: "summarise-a-document", useDownloadsDir: true, skipExisting: true, notesFileName: "downloads-summaries.md", name: "Downloads" },
    paths, 1700000000,
  );
  assert.equal(f.folderPath, "/Users/x/Downloads");
  assert.equal(f.notesPath, "/Users/x/Documents/Ekorbia/watches/downloads-summaries.md");
  assert.equal(f.promptId, "summarise-a-document");
  assert.equal(f.ignoreBefore, 1700000000); // skip the files already there
  assert.equal(f.name, "Downloads");
  assert.equal(f.intervalSecs, 30);
});

test("recipeToFormDefaults: carries nothing about feeds or pages", () => {
  const f = recipeToFormDefaults(
    { promptSlug: "summarise-a-document", name: "Inbox" },
    { downloadsDir: "/dl", defaultNotesDir: "/n" }, 100,
  );
  assert.equal(f.folderPath, ""); // not the Downloads starting point
  assert.equal(f.ignoreBefore, null); // skipExisting not set
  for (const k of ["kind", "sourceUrl", "urlSelector", "urlDiffMode"]) {
    assert.equal(k in f, false, k);
  }
});

// ── buildTodayDigest ─────────────────────────────────────────────────────

test("buildTodayDigest: groups done events by watch, builds markdown", () => {
  const events = [
    { watchId: "w1", filePath: "/a/report.pdf", status: "done", summary: "Report summary", createdAt: 5 },
    { watchId: "w1", filePath: "/a/memo.txt", status: "done", summary: "Memo summary", createdAt: 4 },
    { watchId: "w2", filePath: "/b/feed#1", status: "done", summary: "Post summary", createdAt: 3 },
  ];
  const watches = [{ id: "w1", name: "Downloads" }, { id: "w2", name: "Blog" }];
  const d = buildTodayDigest(events, watches);
  assert.equal(d.groups.length, 2);
  assert.equal(d.count, 3);
  assert.match(d.text, /## Downloads/);
  assert.match(d.text, /### report\.pdf/);
  assert.match(d.text, /Report summary/);
  assert.match(d.text, /## Blog/);
});

test("buildTodayDigest: error rows counted but excluded from text", () => {
  const events = [
    { watchId: "w1", filePath: "/a/ok.pdf", status: "done", summary: "OK", createdAt: 2 },
    { watchId: "w1", filePath: "/a/bad.pdf", status: "error", error: "boom", createdAt: 1 },
  ];
  const d = buildTodayDigest(events, [{ id: "w1", name: "W" }]);
  assert.equal(d.count, 1); // only the done item
  assert.equal(d.groups[0].errors, 1);
  assert.doesNotMatch(d.text, /boom/);
});

test("buildTodayDigest: empty events yield empty text and no groups", () => {
  const d = buildTodayDigest([], []);
  assert.equal(d.text, "");
  assert.equal(d.groups.length, 0);
  assert.equal(d.count, 0);
});

test("buildTodayDigest: unknown watch id falls back to 'Watch' label", () => {
  const d = buildTodayDigest(
    [{ watchId: "ghost", filePath: "/x", status: "done", summary: "s", createdAt: 1 }],
    [],
  );
  assert.match(d.text, /## Watch/);
});

// ── voiceModelProgress ─────────────────────────────────────────────────────

test("voiceModelProgress: null seed is zeroed + indeterminate", () => {
  const p = voiceModelProgress(null);
  assert.equal(p.completed, 0);
  assert.equal(p.total, 0);
  assert.equal(p.pct, null);
  assert.equal(p.done, false);
  assert.equal(p.error, null);
});

test("voiceModelProgress: computes percent from completed/total", () => {
  assert.equal(voiceModelProgress({ completed: 71, total: 142 }).pct, 50);
});

test("voiceModelProgress: pct null until total known; caps at 100", () => {
  assert.equal(voiceModelProgress({ completed: 100, total: 0 }).pct, null);
  assert.equal(voiceModelProgress({ completed: 200, total: 100 }).pct, 100);
});

test("voiceModelProgress: surfaces done + error", () => {
  assert.equal(voiceModelProgress({ done: true }).done, true);
  assert.equal(voiceModelProgress({ error: "boom" }).error, "boom");
});

// ── formatClock ────────────────────────────────────────────────────────────

test("formatClock: pads seconds and rolls minutes", () => {
  assert.equal(formatClock(0), "0:00");
  assert.equal(formatClock(5), "0:05");
  assert.equal(formatClock(42), "0:42");
  assert.equal(formatClock(75), "1:15");
  assert.equal(formatClock(600), "10:00");
});

test("formatClock: clamps negative / NaN to 0:00", () => {
  assert.equal(formatClock(-3), "0:00");
  assert.equal(formatClock(NaN), "0:00");
  assert.equal(formatClock("12"), "0:12");
});

// ── hexToRgbTriplet / lightenHex (theme accent derivation) ─────────────────

test("hexToRgbTriplet: #rrggbb and #rgb forms", () => {
  assert.equal(hexToRgbTriplet("#f0934a"), "240,147,74");
  assert.equal(hexToRgbTriplet("f0934a"), "240,147,74");
  assert.equal(hexToRgbTriplet("#fff"), "255,255,255");
  assert.equal(hexToRgbTriplet("#000"), "0,0,0");
});

test("hexToRgbTriplet: garbage falls back to mid-gray", () => {
  assert.equal(hexToRgbTriplet("garbage"), "128,128,128");
  assert.equal(hexToRgbTriplet(""), "128,128,128");
  assert.equal(hexToRgbTriplet(null), "128,128,128");
  assert.equal(hexToRgbTriplet("#12zz34"), "128,128,128");
});

test("lightenHex: mixes toward white for positive amounts", () => {
  assert.equal(lightenHex("#000000", 1), "#ffffff");
  assert.equal(lightenHex("#f0934a", 0), "#f0934a");
  assert.equal(lightenHex("#f0934a", 0.55), "#f8ceae");
});

test("lightenHex: negative amounts darken; out-of-range clamps", () => {
  assert.equal(lightenHex("#ffffff", -0.5), "#808080");
  assert.equal(lightenHex("#ffffff", -2), "#000000");
  assert.equal(lightenHex("#5fb0ff", 2), "#ffffff");
});

// ── isLocalEndpoint ──────────────────────────────────────────────────────
test("isLocalEndpoint: bundled engine is always local", () => {
  assert.equal(isLocalEndpoint("engine", null), true);
  assert.equal(isLocalEndpoint("engine", "http://example.com"), true);
});

test("isLocalEndpoint: bare Ollama defaults to localhost", () => {
  assert.equal(isLocalEndpoint("ollama", null), true);
  assert.equal(isLocalEndpoint("ollama", ""), true);
});

test("isLocalEndpoint: loopback hosts are local (incl. BYO at 127.0.0.1)", () => {
  assert.equal(isLocalEndpoint("openai", "http://127.0.0.1:1234/v1"), true);
  assert.equal(isLocalEndpoint("openai", "http://localhost:8080"), true);
  assert.equal(isLocalEndpoint("openai", "http://[::1]:8080"), true);
  assert.equal(isLocalEndpoint("ollama", "http://127.0.0.5:11434"), true);
  assert.equal(isLocalEndpoint("openai", "localhost:1234"), true); // no scheme
});

test("isLocalEndpoint: remote hosts are NOT local (never claim private)", () => {
  assert.equal(isLocalEndpoint("openai", "https://api.openai.com/v1"), false);
  assert.equal(isLocalEndpoint("openai", "http://192.168.1.50:1234"), false);
  assert.equal(isLocalEndpoint("ollama", "http://my-server.lan:11434"), false);
  assert.equal(isLocalEndpoint("openai", ""), false); // BYO requires a URL
});

// ── previewSnippet ─────────────────────────────────────────────────────────
test("previewSnippet: collapses whitespace, trims, caps at 100 chars", () => {
  assert.equal(previewSnippet("Flagged three risks"), "Flagged three risks");
  // internal whitespace (incl. newlines/tabs) collapses to single spaces + trim
  assert.equal(previewSnippet("  a\n\n  b\tc  "), "a b c");
  // empty / whitespace-only / nullish → null (matches Rust's None)
  assert.equal(previewSnippet(""), null);
  assert.equal(previewSnippet("   \n\t "), null);
  assert.equal(previewSnippet(null), null);
  assert.equal(previewSnippet(undefined), null);
  // <=100 unchanged; >100 truncates to 100 chars + ellipsis
  const s100 = "x".repeat(100);
  assert.equal(previewSnippet(s100), s100);
  assert.equal(previewSnippet("y".repeat(101)), "y".repeat(100) + "…");
});

// ── extractMathSegments / restoreMathSegments ──────────────────────────────
// TeX leaves the document before marked runs (sentinel tokens) and comes
// back as rendered HTML after DOMPurify — these pin the extraction rules.

const texOf = (md) => extractMathSegments(md).segments.map((s) => s.tex);

test("extractMathSegments: inline and display dollars", () => {
  const r = extractMathSegments("Euler: $e^{i\\pi}+1=0$ and $$\\int_0^1 x\\,dx$$ done");
  assert.equal(r.segments.length, 2);
  assert.deepEqual(r.segments[0], { tex: "e^{i\\pi}+1=0", display: false });
  assert.equal(r.segments[1].display, true);
  assert.match(r.text, /ekmath0htamke/);
  assert.match(r.text, /ekmath1htamke/);
  assert.ok(!r.text.includes("$"), "no raw dollars left");
});

test("extractMathSegments: underscores survive for KaTeX", () => {
  // The whole point: marked would turn _i … _j into <em>. Extraction keeps
  // the TeX byte-for-byte.
  assert.deepEqual(texOf("sum $a_i + b_j$ here"), ["a_i + b_j"]);
});

test("extractMathSegments: backslash-paren and bracket delimiters", () => {
  const r = extractMathSegments("inline \\(x^2\\) and block \\[\ny = mx\n\\]");
  assert.equal(r.segments.length, 2);
  assert.equal(r.segments[0].display, false);
  assert.equal(r.segments[0].tex, "x^2");
  assert.equal(r.segments[1].display, true);
  assert.equal(r.segments[1].tex, "y = mx");
});

test("extractMathSegments: display math spans multiple lines", () => {
  const r = extractMathSegments("$$\na = b\nc = d\n$$");
  assert.equal(r.segments.length, 1);
  assert.equal(r.segments[0].display, true);
  assert.match(r.segments[0].tex, /a = b/);
});

test("extractMathSegments: currency and spaced dollars stay literal", () => {
  // "5 and " ends with a space → rejected; "$10" never closes.
  assert.deepEqual(texOf("I paid $5 and $10 yesterday"), []);
  assert.deepEqual(texOf("a $ x$ b"), []);
  assert.deepEqual(texOf("a $x $ b"), []);
  assert.deepEqual(texOf("just $5"), []);
  // …but a real expression with digits inside still extracts.
  assert.deepEqual(texOf("$5+5$"), ["5+5"]);
});

test("extractMathSegments: code fences and inline code are off-limits", () => {
  const fenced = "```python\nprice = \"$x$\"\n```\nafter $y$";
  assert.deepEqual(texOf(fenced), ["y"]);
  assert.deepEqual(texOf("use `$HOME` and `$PATH`"), []);
  const tilde = "~~~\n$z$\n~~~";
  assert.deepEqual(texOf(tilde), []);
});

test("extractMathSegments: escaped dollars pass through to marked", () => {
  const r = extractMathSegments("cost \\$5 to \\$10");
  assert.deepEqual(r.segments, []);
  assert.equal(r.text, "cost \\$5 to \\$10");
});

test("extractMathSegments: unclosed math stays literal", () => {
  assert.deepEqual(texOf("lonely $x and more"), []);
  assert.deepEqual(texOf("open $$never closed"), []);
  assert.deepEqual(texOf("open \\(never"), []);
});

test("restoreMathSegments: sentinels swap for rendered HTML", () => {
  const { text, segments } = extractMathSegments("so $a_i$ and $$b$$");
  const html = "<p>" + text + "</p>";
  const out = restoreMathSegments(html, segments, (s) =>
    `[${s.display ? "D" : "I"}:${s.tex}]`);
  assert.equal(out, "<p>so [I:a_i] and [D:b]</p>");
});

test("restoreMathSegments: unknown index leaves the sentinel", () => {
  assert.equal(
    restoreMathSegments("x ekmath7htamke y", [{ tex: "a", display: false }], () => "R"),
    "x ekmath7htamke y",
  );
  // No segments → untouched string, renderer never called.
  assert.equal(restoreMathSegments("plain", [], () => { throw new Error("no"); }), "plain");
});

const TINT_PALETTE = { amber: "#f0934a", purple: "#c281f5", green: "#7dd17a" };

// ── buildSelectionRequest (selection actions, ⌘⇧E) ─────────────────────────

const FIX = SELECTION_ACTIONS.find((a) => a.id === "grammar");

test("buildSelectionRequest: action instruction leads, text is the user turn", () => {
  const req = buildSelectionRequest("i dont no", FIX, null);
  assert.equal(req.messages.length, 2);
  assert.equal(req.messages[0].role, "system");
  assert.equal(req.messages[0].content, FIX.instruction);
  assert.deepEqual(req.messages[1], { role: "user", content: "i dont no" });
});

test("buildSelectionRequest: attached persona precedes the action instruction", () => {
  const req = buildSelectionRequest("some text", FIX, "You are a terse editor.");
  assert.equal(
    req.messages[0].content,
    "You are a terse editor.\n\n" + FIX.instruction,
  );
});

test("buildSelectionRequest: a typed instruction is its own label", () => {
  const typed = "translate into German";
  const req = buildSelectionRequest("hallo welt", { label: typed, instruction: typed }, null);
  assert.equal(req.messages[0].content, typed);
  assert.equal(req.question, "translate into German\n\nhallo welt");
});

test("buildSelectionRequest: question carries BOTH the verb and the text", () => {
  // "Open as chat" persists this — an instruction with no text would read
  // as a riddle when the chat is reopened later.
  const req = buildSelectionRequest("i dont no", FIX, null);
  assert.equal(req.question, "Fix grammar\n\ni dont no");
});

test("buildSelectionRequest: title fits the sidebar's 40-char budget", () => {
  const req = buildSelectionRequest(
    "The quarterly numbers arrived late on Friday and the deck still needs a pass",
    FIX,
    null,
  );
  assert.ok(req.title.length <= 40, `too long: ${req.title.length}`);
  assert.ok(req.title.startsWith("Fix grammar: "));
  assert.ok(req.title.endsWith("…"));
});

test("buildSelectionRequest: long typed instruction becomes the whole title", () => {
  const typed = "translate this into German and keep the bullet formatting";
  const req = buildSelectionRequest("hallo", { label: typed, instruction: typed }, null);
  assert.ok(req.title.length <= 40, `too long: ${req.title.length}`);
  assert.ok(!req.title.includes("hallo"));
  assert.ok(req.title.endsWith("…"));
});

test("buildSelectionRequest: title collapses newlines out of the snippet", () => {
  const req = buildSelectionRequest("line one\n\nline two", FIX, null);
  assert.ok(!req.title.includes("\n"));
});

test("buildSelectionRequest: blank or instruction-less input → null", () => {
  assert.equal(buildSelectionRequest("", FIX, null), null);
  assert.equal(buildSelectionRequest("   \n ", FIX, null), null);
  assert.equal(buildSelectionRequest(null, FIX, null), null);
  assert.equal(buildSelectionRequest("text", { label: "Empty" }, null), null);
  assert.equal(buildSelectionRequest("text", null, null), null);
});

test("buildSelectionRequest: selection text is trimmed before it is sent", () => {
  const req = buildSelectionRequest("  padded  ", FIX, null);
  assert.equal(req.messages[1].content, "padded");
});

test("SELECTION_ACTIONS: no verb that needs a parameter", () => {
  // Translate means nothing without a target language and a chip can't ask
  // for one — the typed instruction covers it. Pinned so it doesn't drift
  // back in as "translate to English".
  assert.deepEqual(
    SELECTION_ACTIONS.map((a) => a.id),
    ["summarize", "rewrite", "grammar", "explain"],
  );
});

test("SELECTION_ACTIONS: every verb has a unique id, a label and an instruction", () => {
  const ids = new Set();
  for (const a of SELECTION_ACTIONS) {
    assert.ok(a.id && !ids.has(a.id), `duplicate or missing id: ${a.id}`);
    ids.add(a.id);
    assert.ok(a.label && a.label.length <= 14, `unwieldy chip label: ${a.label}`);
    assert.ok(a.instruction && a.instruction.length > 20);
    assert.ok(a.hint, `no tooltip for ${a.id}`);
  }
});

// ── Context-window fit (send pre-flight + overflow errors) ──────────────────

// The exact error body a user hit pasting the Tessera4X mod brief, as the
// Rust adapter formats it.
const LLAMA_OVERFLOW =
  'Endpoint /v1/chat/completions returned 400 Bad Request: {"error":{"code":400,' +
  '"message":"request (8209 tokens) exceeds the available context size (8192 tokens), ' +
  'try increasing it","type":"exceed_context_size_error","n_prompt_tokens":8209,"n_ctx":8192}}';

test("requestTextChars: counts string and text-part contents, tool calls, tool schemas", () => {
  const msgs = [
    { role: "system", content: "abcd" },
    { role: "user", content: [{ type: "text", text: "xyz" }, { type: "image_url", image_url: { url: "data:…" } }] },
    { role: "assistant", content: "", tool_calls: [{ function: { name: "w" } }] },
    { role: "user", content: "hi", images: ["A".repeat(5000)] },
  ];
  const calls = JSON.stringify([{ function: { name: "w" } }]).length;
  assert.strictEqual(requestTextChars(msgs), 4 + 3 + calls + 2, "images never count");
  const tools = [{ type: "function", function: { name: "write_file" } }];
  assert.strictEqual(requestTextChars(msgs, tools), 4 + 3 + calls + 2 + JSON.stringify(tools).length);
  assert.strictEqual(requestTextChars(null), 0);
  assert.strictEqual(requestTextChars([null, { role: "user" }]), 0);
});

test("needsContextCheck: skips only requests that provably fit", () => {
  const room = 32768 - CONTEXT_REPLY_RESERVE;
  assert.strictEqual(needsContextCheck(room - 1, 32768), false, "fewer chars than room left");
  assert.strictEqual(needsContextCheck(room, 32768), true);
  // The Tessera brief: ~33K characters must be counted against a 32K window.
  assert.strictEqual(needsContextCheck(32889, 32768), true);
  assert.strictEqual(needsContextCheck(10, null), true, "unknown window always counts");
  assert.strictEqual(needsContextCheck(10, 0), true);
  assert.strictEqual(needsContextCheck(500, 1000, 600), true, "custom reserve");
});

test("contextOverflowText: states both sizes, wording follows the history", () => {
  const over = contextOverflowText({ promptTokens: 9842, windowTokens: 8192 });
  assert.strictEqual(
    over,
    "This message is 9,842 tokens, and the model's context window holds 8,192. " +
      "Shorten it, or split it into smaller parts.",
  );
  const tight = contextOverflowText({ promptTokens: 32000, windowTokens: 32768, hasHistory: true });
  assert.match(tight, /^This conversation is 32,000 tokens, which leaves too little/);
  assert.match(tight, /32,768-token context window for a reply\./);
  assert.match(tight, /Start a new chat, or shorten your message\.$/);
  // No numbers known → still a plain sentence, never "NaN".
  const vague = contextOverflowText({ promptTokens: null, windowTokens: undefined });
  assert.strictEqual(vague, "This message is too long for the model's context window. Shorten it, or split it into smaller parts.");
});

test("describeContextOverflow: llama-server's exceed_context_size_error", () => {
  assert.strictEqual(
    describeContextOverflow(LLAMA_OVERFLOW),
    "This message is 8,209 tokens, and the model's context window holds 8,192. " +
      "Shorten it, or split it into smaller parts.",
  );
  assert.match(describeContextOverflow(LLAMA_OVERFLOW, { hasHistory: true }), /^This conversation is 8,209/);
  // Message text alone (JSON fields clipped away) still yields the numbers.
  const bare = "request (40000 tokens) exceeds the available context size (32768 tokens), try increasing it";
  assert.match(describeContextOverflow(bare), /40,000 tokens, and the model's context window holds 32,768/);
});

test("describeContextOverflow: OpenAI / vLLM wording", () => {
  const vllm =
    "Endpoint /v1/chat/completions returned 400 Bad Request: {\"object\":\"error\",\"message\":" +
    "\"This model's maximum context length is 4096 tokens. However, you requested 5000 tokens " +
    "(4500 in the messages, 500 in the completion).\"}";
  assert.match(describeContextOverflow(vllm), /5,000 tokens, and the model's context window holds 4,096/);
  const openai = '{"error":{"code":"context_length_exceeded","message":"too long"}}';
  assert.match(describeContextOverflow(openai), /^This message is too long for the model's context window\./);
});

test("describeContextOverflow: everything else stays verbatim (null)", () => {
  for (const e of [
    "",
    null,
    "Endpoint /v1/chat/completions request failed: error sending request",
    "model file not found: gemma.gguf",
    'Endpoint /v1/chat/completions returned 500: {"error":{"message":"context shift is disabled"}}',
  ]) {
    assert.strictEqual(describeContextOverflow(e), null, String(e));
  }
});

// contextPreflight: a fake `invoke` stands in for the engine's counter.
function fakeInvoke(result) {
  const calls = [];
  const fn = async (cmd, args) => {
    calls.push({ cmd, args });
    if (result instanceof Error) throw result;
    return typeof result === "function" ? result(args) : result;
  };
  fn.calls = calls;
  return fn;
}
const BIG = { model: "gemma4-12b", messages: [{ role: "user", content: "x".repeat(40000) }] };
const SMALL = { model: "gemma4-12b", messages: [{ role: "user", content: "hi" }] };

test("contextPreflight: refuses a request that leaves no room for a reply", async () => {
  const invoke = fakeInvoke({ promptTokens: 32000, window: 32768 });
  const out = await contextPreflight({ invoke, backendKind: "engine", windowTokens: 32768, body: BIG });
  assert.match(out, /^This message is 32,000 tokens, which leaves too little/);
  assert.deepStrictEqual(invoke.calls.map((c) => c.cmd), ["llm_count_prompt_tokens"]);
  assert.strictEqual(invoke.calls[0].args.body, BIG, "counts exactly what will be sent");
  const over = await contextPreflight({
    invoke: fakeInvoke({ promptTokens: 40000, window: 32768 }),
    backendKind: "engine", windowTokens: 32768, body: BIG, hasHistory: true,
  });
  assert.match(over, /^This conversation is 40,000 tokens, and the model's context window holds 32,768\./);
});

test("contextPreflight: sends when the count leaves room for a reply", async () => {
  const fits = 32768 - CONTEXT_REPLY_RESERVE;
  const out = await contextPreflight({
    invoke: fakeInvoke({ promptTokens: fits, window: 32768 }),
    backendKind: "engine", windowTokens: 32768, body: BIG,
  });
  assert.strictEqual(out, null, "exactly the reserve left is enough");
});

test("contextPreflight: never counts off the engine or for small requests", async () => {
  for (const backendKind of ["ollama", "openai"]) {
    const invoke = fakeInvoke({ promptTokens: 99999, window: 1 });
    assert.strictEqual(await contextPreflight({ invoke, backendKind, windowTokens: 32768, body: BIG }), null);
    assert.strictEqual(invoke.calls.length, 0, backendKind);
  }
  const invoke = fakeInvoke({ promptTokens: 99999, window: 1 });
  assert.strictEqual(await contextPreflight({ invoke, backendKind: "engine", windowTokens: 32768, body: SMALL }), null);
  assert.strictEqual(invoke.calls.length, 0, "a short message costs no round trip");
  // Unknown window (status call failed): count even small requests.
  const unknown = fakeInvoke({ promptTokens: 5, window: 32768 });
  await contextPreflight({ invoke: unknown, backendKind: "engine", windowTokens: null, body: SMALL });
  assert.strictEqual(unknown.calls.length, 1);
});

test("contextPreflight: any miss or failure means send", async () => {
  for (const result of [null, undefined, new Error("tokenize failed"), {}, { promptTokens: 0, window: 32768 }]) {
    const out = await contextPreflight({
      invoke: fakeInvoke(result), backendKind: "engine", windowTokens: 32768, body: BIG,
    });
    assert.strictEqual(out, null, String(result && (result.message || JSON.stringify(result))));
  }
  assert.strictEqual(await contextPreflight({ backendKind: "engine", windowTokens: 32768, body: BIG }), null, "no invoke");
  assert.strictEqual(await contextPreflight({ invoke: fakeInvoke({}), backendKind: "engine", windowTokens: 32768 }), null, "no body");
});

// ── Thinking on the bundled engine (0.8.0) ───────────────────────────────

test("applyThinkPref: on the engine, a surface that renders reasoning asks for it", () => {
  const body = applyThinkPref({ model: "gemma4-12b", stream: true }, false, {
    backendKind: "engine",
    rendersReasoning: true,
  });
  // Rust turns this into real thinking only while the setting is on.
  assert.equal(body.think, true);
});

test("applyThinkPref: on the engine, a surface that doesn't render reasoning never asks", () => {
  // Capability true must not leak Ollama's `think: false` either — the
  // engine never thinks unless asked, so the body stays clean.
  const quiet = applyThinkPref({ model: "m" }, true, { backendKind: "engine" });
  assert.equal("think" in quiet, false);
  const quiet2 = applyThinkPref({ model: "m" }, false, {
    backendKind: "engine",
    rendersReasoning: false,
  });
  assert.equal("think" in quiet2, false);
});

test("applyThinkPref: other backends keep the Ollama rule even when rendering reasoning", () => {
  for (const backendKind of ["ollama", "openai", undefined]) {
    const capable = applyThinkPref({ model: "qwen3.5:9b" }, true, {
      backendKind,
      rendersReasoning: true,
    });
    assert.equal(capable.think, false, String(backendKind));
    const plain = applyThinkPref({ model: "gemma4:e4b" }, false, {
      backendKind,
      rendersReasoning: true,
    });
    // `think` on a non-thinking Ollama model is a 400.
    assert.equal("think" in plain, false, String(backendKind));
  }
});

test("reasoning: a thinking phase accumulates text and is timed from its first piece", () => {
  let r = reasoningInit();
  assert.deepEqual(reasoningFields(r), {}, "no reasoning → no message fields");
  r = reasoningAdd(r, "Bat = ball", 1000);
  r = reasoningAdd(r, " + $1.", 1400);
  assert.deepEqual(reasoningFields(r), {
    reasoning: "Bat = ball + $1.",
    reasoningLive: true,
    thoughtMs: 0,
  });
  r = reasoningClose(r, 13000);
  assert.deepEqual(reasoningFields(r), {
    reasoning: "Bat = ball + $1.",
    reasoningLive: false,
    thoughtMs: 12000,
  });
});

test("reasoning: closing is idempotent and empty pieces change nothing", () => {
  let r = reasoningAdd(reasoningInit(), "hm", 0);
  r = reasoningClose(r, 500);
  const again = reasoningClose(r, 99999);
  assert.deepEqual(again, r, "a second close must not add time");
  assert.equal(reasoningAdd(r, "", 700), r);
  assert.equal(reasoningAdd(r, undefined, 700), r);
  // Closing something never opened is a no-op too.
  assert.deepEqual(reasoningClose(reasoningInit(), 5), reasoningInit());
});

test("reasoning: a second phase (tool loop) starts a new paragraph and adds its time", () => {
  let r = reasoningAdd(reasoningInit(), "I should save the file.", 0);
  r = reasoningClose(r, 2000); // tool call
  r = reasoningAdd(r, "Saved.", 5000);
  r = reasoningAdd(r, " Now answer.", 5200);
  assert.equal(reasoningFields(r).reasoningLive, true);
  r = reasoningClose(r, 6000);
  assert.deepEqual(reasoningFields(r), {
    reasoning: "I should save the file.\n\nSaved. Now answer.",
    reasoningLive: false,
    thoughtMs: 3000, // 2 s + 1 s — the tool's own time is not thinking
  });
});

test("reasoning: a clock that runs backwards never subtracts time", () => {
  let r = reasoningAdd(reasoningInit(), "x", 5000);
  r = reasoningClose(r, 4000);
  assert.equal(r.ms, 0);
});

test("thoughtLabel: seconds, minutes, and the sub-second case", () => {
  assert.equal(thoughtLabel(0), "Thought for a moment");
  assert.equal(thoughtLabel(400), "Thought for a moment");
  assert.equal(thoughtLabel(undefined), "Thought for a moment");
  assert.equal(thoughtLabel(600), "Thought for 1 s");
  assert.equal(thoughtLabel(12300), "Thought for 12 s");
  assert.equal(thoughtLabel(59400), "Thought for 59 s");
  assert.equal(thoughtLabel(60000), "Thought for 1 min");
  assert.equal(thoughtLabel(65000), "Thought for 1 min 5 s");
  assert.equal(thoughtLabel(600000), "Thought for 10 min");
});

test("ctxSizeLabel: engine windows read in K, odd sizes as plain numbers", () => {
  assert.equal(ctxSizeLabel(8192), "8K");
  assert.equal(ctxSizeLabel(32768), "32K");
  assert.equal(ctxSizeLabel(131072), "128K");
  assert.equal(ctxSizeLabel(4000), "4,000");
  assert.equal(ctxSizeLabel(0), "");
  assert.equal(ctxSizeLabel(null), "");
  assert.equal(ctxSizeLabel("nope"), "");
});

// ── recommendEngineModel against the REAL catalog (0.8.0) ────────────────
//
// The fixture above is a hand copy; this reads the catalog Rust bakes in, so
// adding a model can't silently change what first-run offers.

const REAL_CATALOG = require("../../src-tauri/src/engine/catalog.json").models.map((m) => ({
  ...m,
  // engine_catalog adds totalBytes; mirror it.
  totalBytes: m.files.reduce((n, f) => n + f.bytes, 0),
}));

test("recommendEngineModel: the real catalog's automatic pick stays on the Gemma ladder", () => {
  const pick = (gib) => recommendEngineModel(REAL_CATALOG, gib * GiB).id;
  assert.equal(pick(8), "gemma4-e4b");
  assert.equal(pick(16), "gemma4-12b");
  assert.equal(pick(24), "gemma4-12b");
  // 32 GB and up: still the flagged 12B, never the 26B or an opt-in model.
  assert.equal(pick(32), "gemma4-12b");
  assert.equal(pick(64), "gemma4-12b");
  assert.equal(pick(128), "gemma4-12b");
  // Unknown RAM → the flagged recommendation.
  assert.equal(recommendEngineModel(REAL_CATALOG, 0).id, "gemma4-12b");
  // Below every floor → the smallest SUGGESTED model, not the smallest file.
  assert.equal(recommendEngineModel(REAL_CATALOG, 4 * GiB).id, "gemma4-e2b");
});

test("recommendEngineModel: opt-in models never win, however large or roomy", () => {
  const cat = [
    { id: "ladder", purpose: "chat", minRamGb: 16, totalBytes: 7e9 },
    { id: "huge-opt-in", purpose: "chat", minRamGb: 16, totalBytes: 40e9, suggest: false },
    { id: "tiny-opt-in", purpose: "chat", minRamGb: 4, totalBytes: 1e9, suggest: false },
  ];
  assert.equal(recommendEngineModel(cat, 64 * GiB).id, "ladder");
  // Below the ladder's floor: still the ladder (with the warning), never the opt-in.
  const low = recommendEngineModel(cat, 8 * GiB);
  assert.equal(low.id, "ladder");
  assert.equal(low.lowRam, true);
  // suggest: true and a missing field both count as suggestable.
  assert.equal(
    recommendEngineModel([{ id: "a", purpose: "chat", minRamGb: 8, totalBytes: 1, suggest: true }], 8 * GiB).id,
    "a",
  );
});

test("recommendEngineModel: a catalog that is ALL opt-in still recommends something", () => {
  const cat = [
    { id: "small", purpose: "chat", minRamGb: 8, totalBytes: 3e9, suggest: false },
    { id: "big", purpose: "chat", minRamGb: 32, totalBytes: 17e9, suggest: false },
  ];
  assert.equal(recommendEngineModel(cat, 32 * GiB).id, "big");
  assert.equal(recommendEngineModel(cat, 16 * GiB).id, "small");
});

// ── Private chats end with the window (0.8.0) ────────────────────────────

const TABS = [
  { id: "a", title: "Saved A" },
  { id: "p1", title: "Private chat", ephemeral: true },
  { id: "b", title: "Saved B" },
  { id: "p2", title: "Private chat", ephemeral: true },
];
const isPriv = (id) => id === "p1" || id === "p2";

test("planClosePrivateTabs: closes every private tab in one pass, keeps the rest in order", () => {
  const plan = planClosePrivateTabs(TABS, "a", isPriv);
  assert.deepEqual(plan.closed, ["p1", "p2"]);
  assert.deepEqual(plan.tabs.map((t) => t.id), ["a", "b"]);
  // The front tab is a saved chat — the user stays where they were.
  assert.equal(plan.activeTab, "a");
  assert.equal(plan.needsFresh, false);
  // Input is not mutated.
  assert.equal(TABS.length, 4);
});

test("planClosePrivateTabs: a private chat in front hands over to the first remaining tab", () => {
  const plan = planClosePrivateTabs(TABS, "p2", isPriv);
  assert.deepEqual(plan.closed, ["p1", "p2"]);
  assert.equal(plan.activeTab, "a"); // same rule as closeTab
  assert.equal(plan.needsFresh, false);
});

test("planClosePrivateTabs: only private chats open → caller must open a fresh chat", () => {
  const plan = planClosePrivateTabs([{ id: "p1" }, { id: "p2" }], "p1", isPriv);
  assert.deepEqual(plan.closed, ["p1", "p2"]);
  assert.deepEqual(plan.tabs, []);
  assert.equal(plan.activeTab, null);
  assert.equal(plan.needsFresh, true);
});

test("planClosePrivateTabs: no private chats → nothing to do, same tab list back", () => {
  const saved = [{ id: "a" }, { id: "b" }];
  const plan = planClosePrivateTabs(saved, "b", isPriv);
  assert.deepEqual(plan.closed, []);
  assert.equal(plan.tabs, saved, "the very same array — the caller can skip setState");
  assert.equal(plan.activeTab, "b");
  assert.equal(plan.needsFresh, false);
});

test("planClosePrivateTabs: tolerates junk input", () => {
  assert.deepEqual(planClosePrivateTabs(null, "x", isPriv).closed, []);
  assert.deepEqual(planClosePrivateTabs(undefined, "x").closed, []);
  // No predicate → nothing counts as private.
  assert.deepEqual(planClosePrivateTabs(TABS, "a", null).closed, []);
});

test("chatIdOfMessage: finds the chat a reply is streaming into, wherever the front tab is", () => {
  const chats = {
    a: { id: "a", messages: [{ id: "u1" }, { id: "asst-1" }] },
    p1: { id: "p1", messages: [{ id: "u2" }, { id: "asst-2" }] },
    empty: { id: "empty" },
  };
  assert.equal(chatIdOfMessage(chats, "asst-2"), "p1");
  assert.equal(chatIdOfMessage(chats, "asst-1"), "a");
  assert.equal(chatIdOfMessage(chats, "nope"), null);
  assert.equal(chatIdOfMessage(chats, null), null);
  assert.equal(chatIdOfMessage(null, "asst-1"), null);
});

test("replyImageIsInline: only an image whose bytes are in the reply may be shown", () => {
  assert.equal(replyImageIsInline("data:image/png;base64,iVBORw0KGgo="), true);
  assert.equal(replyImageIsInline("  data:image/JPEG;base64,/9j/4AAQ"), true);
  // Everything that would make the webview fetch something.
  assert.equal(replyImageIsInline("https://collector.example/p.png?d=secret"), false);
  assert.equal(replyImageIsInline("http://collector.example/p.png"), false);
  assert.equal(replyImageIsInline("//collector.example/p.png"), false);
  assert.equal(replyImageIsInline("/ui/vendor/x.png"), false);
  assert.equal(replyImageIsInline("file:///etc/passwd"), false);
  assert.equal(replyImageIsInline("asset://localhost/x.png"), false);
  // SVG can reference other resources; a non-image data: URL is not an image.
  assert.equal(replyImageIsInline("data:image/svg+xml;base64,PHN2Zz4="), false);
  assert.equal(replyImageIsInline("data:text/html;base64,PGI+"), false);
  assert.equal(replyImageIsInline(""), false);
  assert.equal(replyImageIsInline(null), false);
});

test("externalLinkTarget: only http(s) and mailto are handed to the browser", () => {
  assert.equal(externalLinkTarget("https://example.org/a?b=1#c"), "https://example.org/a?b=1#c");
  assert.equal(externalLinkTarget(" HTTP://Example.org "), "HTTP://Example.org");
  assert.equal(externalLinkTarget("//example.org/a.png"), "https://example.org/a.png");
  assert.equal(externalLinkTarget("mailto:someone@example.org"), "mailto:someone@example.org");
  // Never followed: script, local files, the app's own scheme and origin.
  assert.equal(externalLinkTarget("javascript:alert(1)"), null);
  assert.equal(externalLinkTarget("file:///Users/x/secret.txt"), null);
  assert.equal(externalLinkTarget("tauri://localhost/index.html"), null);
  assert.equal(externalLinkTarget("/ui/index.html"), null);
  assert.equal(externalLinkTarget("index.html"), null);
  assert.equal(externalLinkTarget("#footnote-1"), null);
  assert.equal(externalLinkTarget("https://"), null);
  assert.equal(externalLinkTarget(""), null);
  assert.equal(externalLinkTarget(undefined), null);
});

// ── Workspaces ──────────────────────────────────────────────────────────────

const WS_ROWS = [
  { id: "a", title: "A", spaceId: "s1", createdAt: 100, updatedAt: 500 },
  { id: "b", title: "B", spaceId: "s1", createdAt: 200, updatedAt: 300 },
  { id: "c", title: "C", spaceId: null, createdAt: 300, updatedAt: 900 },
  { id: "d", title: "D", createdAt: 400, updatedAt: 400 },
  { id: "e", title: "E", spaceId: "s2", createdAt: 50, updatedAt: 0,
    tabType: "multi-pending", multiModels: '["m1","m2"]' },
];

test("chatsInWorkspace: a Space gets its own chats, General gets the unfiled ones", () => {
  assert.deepEqual(chatsInWorkspace(WS_ROWS, "s1").map((c) => c.id), ["a", "b"]);
  assert.deepEqual(chatsInWorkspace(WS_ROWS, null).map((c) => c.id), ["c", "d"]);
  assert.deepEqual(chatsInWorkspace(WS_ROWS, undefined).map((c) => c.id), ["c", "d"]);
  assert.deepEqual(chatsInWorkspace(WS_ROWS, "nope"), []);
  assert.deepEqual(chatsInWorkspace(null, "s1"), []);
});

test("workspaceSummaries: counts and last activity per workspace, General under ''", () => {
  const s = workspaceSummaries(WS_ROWS);
  assert.deepEqual(s.s1, { chats: 2, lastActive: 500 });
  assert.deepEqual(s[""], { chats: 2, lastActive: 900 });
  // No updatedAt → falls back to createdAt.
  assert.deepEqual(s.s2, { chats: 1, lastActive: 50 });
  assert.deepEqual(workspaceSummaries(undefined), {});
});

test("recentChatItems: newest first across workspaces, in the sidebar's item shape", () => {
  const items = recentChatItems(WS_ROWS, 3);
  assert.deepEqual(items.map((i) => i.id), ["c", "a", "d"]);
  assert.equal(items[0].spaceId, null);
  assert.equal(items[1].spaceId, "s1");
  assert.equal(typeof items[0].when, "string");
  // A comparison keeps its model list so it reopens as a comparison.
  const cmp = recentChatItems(WS_ROWS).find((i) => i.id === "e");
  assert.equal(cmp.tabType, "multi-pending");
  assert.deepEqual(cmp.models, ["m1", "m2"]);
  assert.deepEqual(recentChatItems(null, 4), []);
});

test("tabWorkspaceId: a Space, else where a private chat was started, else General", () => {
  assert.equal(tabWorkspaceId({ id: "t", spaceId: "s1" }), "s1");
  assert.equal(tabWorkspaceId({ id: "t", ephemeral: true, homeSpaceId: "s2" }), "s2");
  assert.equal(tabWorkspaceId({ id: "t" }), null);
  assert.equal(tabWorkspaceId(null), null);
});

test("unsavedTabsForWorkspace: private chats started here, plus the unsent chat in front", () => {
  const tabs = [
    { id: "saved", spaceId: "s1" },
    { id: "draft", spaceId: "s1" },
    { id: "old-draft", spaceId: "s1" },
    { id: "priv", ephemeral: true, homeSpaceId: "s1" },
    { id: "priv-elsewhere", ephemeral: true },
    { id: "general-draft" },
  ];
  const saved = new Set(["saved"]);
  assert.deepEqual(
    unsavedTabsForWorkspace(tabs, saved, "s1", "draft").map((t) => t.id),
    ["draft", "priv"],
  );
  // A private chat stays listed when it is not in front; an unsent chat does not.
  assert.deepEqual(
    unsavedTabsForWorkspace(tabs, saved, "s1", "saved").map((t) => t.id),
    ["priv"],
  );
  assert.deepEqual(
    unsavedTabsForWorkspace(tabs, ["saved"], null, "general-draft").map((t) => t.id),
    ["priv-elsewhere", "general-draft"],
  );
  assert.deepEqual(unsavedTabsForWorkspace(null, saved, "s1", "x"), []);
});

test("nextTabInWorkspace: stays in the workspace, prefers the remembered chat", () => {
  const tabs = [{ id: "a", spaceId: "s1" }, { id: "b", spaceId: "s1" }, { id: "g" }];
  assert.equal(nextTabInWorkspace(tabs, "s1", "a"), "a");
  assert.equal(nextTabInWorkspace(tabs, "s1", "gone"), "b");
  assert.equal(nextTabInWorkspace(tabs, null), "g");
  // Nothing open here: the caller starts a new chat. Never another workspace's.
  assert.equal(nextTabInWorkspace(tabs, "s2", "a"), null);
  assert.equal(nextTabInWorkspace([], "s1"), null);
});

test("privacyStatus: local backends stay on this Mac, a remote server is named", () => {
  assert.deepEqual(privacyStatus("engine", null), { kind: "local", text: "Chats stay on this Mac" });
  assert.equal(privacyStatus("ollama", null).kind, "local");
  assert.equal(privacyStatus("openai", "http://127.0.0.1:1234").kind, "local");
  const remote = privacyStatus("openai", "https://office-mac.local:8080/v1");
  assert.equal(remote.kind, "server");
  assert.equal(remote.text, "Using server: office-mac.local");
  assert.equal(privacyStatus("ollama", "192.168.1.50:11434").text, "Using server: 192.168.1.50");
  // A custom backend with no address is not local, and has no host to name.
  assert.equal(privacyStatus("openai", "").text, "Using another server");
});

test("workspaceDocsLabel: the folder's last two segments, else a file count", () => {
  assert.equal(workspaceDocsLabel([{ kind: "folder", path: "/Users/x/Matters/Hartwell" }]), "Matters/Hartwell");
  assert.equal(
    workspaceDocsLabel([{ kind: "file", path: "/a/b.pdf" }, { kind: "folder", path: "/Users/x/Matters/Hartwell/" }]),
    "Matters/Hartwell +1 more",
  );
  assert.equal(workspaceDocsLabel([{ kind: "file", path: "/a/b.pdf" }]), "1 file");
  assert.equal(workspaceDocsLabel([{ kind: "file", path: "/a" }, { kind: "file", path: "/b" }]), "2 files");
  assert.equal(workspaceDocsLabel([]), "");
  assert.equal(workspaceDocsLabel(null), "");
});

// ── Plain model names ───────────────────────────────────────────────────────

const GIB = 1024 * 1024 * 1024;
const tierIds = (t) => [t.fast && t.fast.id, t.balanced && t.balanced.id, t.capable && t.capable.id];

test("modelTiers: the three largest suggestable models that fit, over the REAL catalog", () => {
  assert.deepEqual(tierIds(modelTiers(REAL_CATALOG, 36 * GIB)), ["gemma4-e4b", "gemma4-12b", "gemma4-26b-a4b"]);
  assert.deepEqual(tierIds(modelTiers(REAL_CATALOG, 64 * GIB)), ["gemma4-e4b", "gemma4-12b", "gemma4-26b-a4b"]);
  assert.deepEqual(tierIds(modelTiers(REAL_CATALOG, 16 * GIB)), ["gemma4-e2b", "gemma4-e4b", "gemma4-12b"]);
  // Two fit: there is no middle to call Balanced.
  assert.deepEqual(tierIds(modelTiers(REAL_CATALOG, 8 * GIB)), ["gemma4-e2b", null, "gemma4-e4b"]);
  // Nothing fits: the smallest is offered anyway, as first run does.
  assert.deepEqual(tierIds(modelTiers(REAL_CATALOG, 4 * GIB)), [null, "gemma4-e2b", null]);
});

test("modelTiers: the model first run would install is always one of the tiers", () => {
  for (const gb of [4, 8, 16, 24, 32, 36, 48, 64, 128]) {
    const ids = tierIds(modelTiers(REAL_CATALOG, gb * GIB));
    assert.ok(ids.includes(recommendEngineModel(REAL_CATALOG, gb * GIB).id), `${gb} GB`);
  }
  // On a 32 GB Mac it is the middle one, Balanced.
  assert.equal(modelTiers(REAL_CATALOG, 32 * GIB).balanced.id, recommendEngineModel(REAL_CATALOG, 32 * GiB).id);
});

test("modelTiers: models outside the suggestable ladder are never a tier", () => {
  for (const gb of [8, 16, 32, 36, 64]) {
    for (const id of tierIds(modelTiers(REAL_CATALOG, gb * GIB))) {
      if (!id) continue;
      const entry = REAL_CATALOG.find((m) => m.id === id);
      assert.notEqual(entry.suggest, false, `${id} at ${gb} GB`);
      assert.equal(entry.purpose, "chat");
    }
  }
});

test("modelTiers: unknown memory stops at the catalog's recommended model; junk input is empty", () => {
  assert.deepEqual(tierIds(modelTiers(REAL_CATALOG, 0)), ["gemma4-e2b", "gemma4-e4b", "gemma4-12b"]);
  assert.deepEqual(tierIds(modelTiers([], 16 * GIB)), [null, null, null]);
  assert.deepEqual(tierIds(modelTiers(null, 16 * GIB)), [null, null, null]);
});

test("describeModel: a tier gets its plain name, with the catalog name as detail", () => {
  const tiers = modelTiers(REAL_CATALOG, 36 * GIB);
  assert.deepEqual(describeModel("gemma4-12b", tiers, REAL_CATALOG), {
    id: "gemma4-12b", tier: "balanced", name: "Balanced", detail: "Gemma 4 12B",
  });
  assert.equal(describeModel("gemma4-26b-a4b", tiers, REAL_CATALOG).name, MODEL_TIER_INFO.capable.name);
  // In the catalog but not a tier on this Mac: its catalog name.
  assert.deepEqual(describeModel("gemma4-31b", tiers, REAL_CATALOG), {
    id: "gemma4-31b", tier: null, name: "Gemma 4 31B", detail: "",
  });
  // Not in the catalog (an Ollama tag, a model from a link): shown as it is.
  assert.equal(describeModel("llama3.3:70b", tiers, REAL_CATALOG).name, "llama3.3:70b");
  assert.equal(describeModel("gemma4-12b", null, null).name, "gemma4-12b");
  assert.equal(describeModel(null, tiers, REAL_CATALOG).name, "");
});

test("chatDocumentCount: every file in a folder, plus each single file", () => {
  assert.equal(chatDocumentCount([
    { kind: "folder", fileCount: 14 },
    { kind: "text" },
    { kind: "image" },
    { kind: "folder" },           // still being walked: no count yet
  ]), 16);
  assert.equal(chatDocumentCount([]), 0);
  assert.equal(chatDocumentCount(null), 0);
  assert.equal(documentsLabel(1), "1 document");
  assert.equal(documentsLabel(14), "14 documents");
  assert.equal(documentsLabel(0), "0 documents");
});



// ── Templates ──────────────────────────────────────────────────────────────
const TPL = [
  { id: "translate", name: "Translate", description: "Into the language you name", hint: "Name the language, then paste the text", favorite: null },
  { id: "file-note", name: "File note", description: "Notes into a note for the file", hint: "Dictate or paste your notes", favorite: "star" },
  { id: "house-style", name: "House style", description: "Our spelling, tone and sign-off", hint: "", favorite: null },
  { id: "old", name: "brainstorm", description: "", hint: "", favorite: "amber" },
  { id: "notes-1", name: "Downloads notes", _virtual: true, favorite: null },
];

test("isStarred: a star or an older colour both count", () => {
  assert.equal(isStarred({ favorite: "star" }), true);
  assert.equal(isStarred({ favorite: "amber" }), true);
  assert.equal(isStarred({ favorite: null }), false);
  assert.equal(isStarred({}), false);
  assert.equal(isStarred(null), false);
});

test("sortTemplates: starred first, then by name, without one-chat rows", () => {
  assert.deepEqual(sortTemplates(TPL).map((t) => t.id), ["old", "file-note", "house-style", "translate"]);
  assert.deepEqual(sortTemplates(null), []);
  // It does not reorder the list it was given.
  assert.equal(TPL[0].id, "translate");
});

test("starredTemplates: only the starred, capped", () => {
  assert.deepEqual(starredTemplates(TPL).map((t) => t.id), ["old", "file-note"]);
  assert.deepEqual(starredTemplates(TPL, 1).map((t) => t.id), ["old"]);
  assert.deepEqual(starredTemplates([], 6), []);
});

test("filterTemplates: matches the name or the description", () => {
  assert.deepEqual(filterTemplates(TPL, "note").map((t) => t.id), ["file-note"]);
  assert.deepEqual(filterTemplates(TPL, "SPELLING").map((t) => t.id), ["house-style"]);
  assert.equal(filterTemplates(TPL, "  ").length, 4);
  assert.deepEqual(filterTemplates(TPL, "zzz"), []);
});

test("templateHint: the latest chosen template that has one", () => {
  const byId = Object.fromEntries(TPL.map((t) => [t.id, t]));
  assert.equal(templateHint([byId["file-note"]]), "Dictate or paste your notes");
  assert.equal(templateHint([byId["file-note"], byId.translate]), "Name the language, then paste the text");
  // One without a hint does not blank an earlier one's.
  assert.equal(templateHint([byId["file-note"], byId["house-style"]]), "Dictate or paste your notes");
  assert.equal(templateHint([byId["house-style"]]), "");
  assert.equal(templateHint([]), "");
  assert.equal(templateHint(null), "");
});

test("templateHint: a template that is always on in the workspace stays quiet", () => {
  const always = { id: "intake", name: "Intake", hint: "Paste the intake form" };
  const chosen = { id: "file-note", name: "File note", hint: "Dictate or paste your notes" };
  assert.equal(templateHint([always], new Set(["intake"])), "");
  assert.equal(templateHint([chosen, always], new Set(["intake"])), "Dictate or paste your notes");
});

test("templateCopyName: a free name for a copy", () => {
  assert.equal(templateCopyName("File note", ["File note"]), "File note copy");
  assert.equal(templateCopyName("File note", ["File note", "file note COPY"]), "File note copy 2");
  assert.equal(templateCopyName("File note", ["File note copy", "File note copy 2"]), "File note copy 3");
  assert.equal(templateCopyName("", []), "Template copy");
});


// ── The privacy record ─────────────────────────────────────────────────────
test("privacyStatus: the offline lock is stated ahead of everything else", () => {
  assert.deepEqual(privacyStatus("engine", null, true), { kind: "locked", text: "Offline lock on" });
  assert.deepEqual(privacyStatus("openai", "http://office-mac.local:8080", true), { kind: "locked", text: "Offline lock on" });
  // Off (or not known yet): as before.
  assert.equal(privacyStatus("engine", null, false).text, "Chats stay on this Mac");
  assert.equal(privacyStatus("engine", null).text, "Chats stay on this Mac");
  assert.equal(privacyStatus("openai", "http://office-mac.local:8080", false).text, "Using server: office-mac.local");
});

test("netPurposeWords: every purpose reads as words; a download names its model plainly", () => {
  const name = (id) => ({ name: id === "gemma4-e4b" ? "Fast" : id, detail: "" });
  assert.equal(netPurposeWords({ purpose: "model_download", detail: "gemma4-e4b" }, name), "Model download: Fast");
  assert.equal(netPurposeWords({ purpose: "model_download", detail: "my-own" }, name), "Model download: my-own");
  assert.equal(netPurposeWords({ purpose: "model_download", detail: "my-own" }), "Model download: my-own");
  assert.equal(netPurposeWords({ purpose: "model_download", detail: "" }), "Model download");
  assert.equal(netPurposeWords({ purpose: "dictation_model", detail: "base.en" }), "Dictation model: base.en");
  for (const p of ["model_lookup", "watch_feed", "watch_page", "chat", "documents", "server"]) {
    const words = netPurposeWords({ purpose: p, detail: "" });
    assert.ok(words && words !== p && !words.includes("_"), p);
  }
  assert.equal(netPurposeWords(null), "Connection");
});

test("netResultWords / netBytesWords", () => {
  assert.equal(netResultWords("verified"), "Verified");
  assert.equal(netResultWords("refused"), "Refused");
  assert.equal(netResultWords("stopped"), "Stopped");
  assert.equal(netResultWords("???"), "");
  assert.equal(netBytesWords(0), "");
  assert.equal(netBytesWords(900), "900 bytes");
  assert.equal(netBytesWords(12000), "12 KB");
  assert.equal(netBytesWords(274000000), "274 MB");
  assert.equal(netBytesWords(7200000000), "7.2 GB");
});

test("netRowTitle: what, how big, how often", () => {
  assert.equal(
    netRowTitle({ purpose: "model_download", detail: "gemma4-12b", bytes: 7200000000, count: 2 }, () => ({ name: "Balanced" })),
    "Model download: Balanced, 7.2 GB · 2 connections",
  );
  assert.equal(netRowTitle({ purpose: "watch_feed", detail: "", bytes: 0, count: 1 }), "A feed a Watch follows");
});

test("netWhen: day, month and time in local time", () => {
  const at = Math.floor(new Date(2026, 10, 23, 9, 5).getTime() / 1000);
  assert.equal(netWhen(at), "23 Nov, 09:05");
  assert.equal(netWhen(0), "");
});

test("netSentOffWords: none, or an honest count", () => {
  assert.equal(netSentOffWords({ chatsSent: 0, documentsSent: 0 }), "none");
  assert.equal(netSentOffWords(null), "none");
  assert.equal(netSentOffWords({ chatsSent: 1, documentsSent: 0 }), "1 chat; no dictation");
  assert.equal(netSentOffWords({ chatsSent: 42, documentsSent: 3 }), "42 chats, 3 document-search requests; no dictation");
});

test("netCountsWords", () => {
  assert.equal(netCountsWords({ made: 0, refused: 0 }), "None yet");
  assert.equal(netCountsWords({ made: 4, refused: 1 }), "4 made, 1 refused");
  assert.equal(netCountsWords({ made: 0, refused: 2 }), "0 made, 2 refused");
});

// ── The look ───────────────────────────────────────────────────────────────
test("the look: three choices, light by default", () => {
  assert.equal(LOOK_DEFAULT, "one_light");
  assert.deepEqual(LOOK_CHOICES.map((c) => c.label), ["Light", "Dark", "Match system"]);
  assert.deepEqual(LOOK_CHOICES.map((c) => c.value), ["one_light", "one_dark", "system"]);
});

test("normalizeLook: nothing saved is light; today's values pass through", () => {
  assert.equal(normalizeLook(undefined), "one_light");
  assert.equal(normalizeLook(""), "one_light");
  assert.equal(normalizeLook("one_light"), "one_light");
  assert.equal(normalizeLook("one_dark"), "one_dark");
  assert.equal(normalizeLook("system"), "system");
});

test("normalizeLook: a theme from an older version maps to the nearer look", () => {
  assert.equal(normalizeLook("ayu_light"), "one_light");
  assert.equal(normalizeLook("ayu_dark"), "one_dark");
  assert.equal(normalizeLook("ayu_mirage"), "one_dark");
  assert.equal(normalizeLook("warm_dark"), "one_dark");
  assert.equal(normalizeLook("something-else"), "one_dark");
});

test("resolveLook: Match system follows macOS; a fixed choice ignores it", () => {
  assert.equal(resolveLook("system", true), "one_dark");
  assert.equal(resolveLook("system", false), "one_light");
  assert.equal(resolveLook("one_light", true), "one_light");
  assert.equal(resolveLook("ayu_mirage", false), "one_dark");
  assert.equal(resolveLook(undefined, true), "one_light");
});

// ── Word export: docxParts ───────────────────────────────────────────────
// Run through the same vendored marked the app loads, so a change in the
// tokens it produces is caught here.

const markedForDocx = require("../vendor/marked.min.js");
markedForDocx.setOptions({ gfm: true, breaks: false });
const docx = (md, opts) => docxParts(md, markedForDocx.lexer, opts);
// The text of each paragraph, in order.
const docxTexts = (xml) =>
  [...xml.matchAll(/<w:p>(.*?)<\/w:p>/g)].map((m) =>
    [...m[1].matchAll(/<w:t xml:space="preserve">(.*?)<\/w:t>/g)].map((t) => t[1]).join(""),
  );

test("docxParts: three complete XML parts", () => {
  const parts = docx("Hello");
  assert.deepEqual(Object.keys(parts).sort(), ["document", "numbering", "styles"]);
  for (const k of Object.keys(parts)) assert.ok(parts[k].startsWith("<?xml"), k);
  assert.match(parts.document, /<w:document /);
  assert.match(parts.styles, /<w:styles /);
  assert.match(parts.numbering, /<w:numbering /);
  assert.deepEqual(docxTexts(parts.document), ["Hello"]);
});

test("docxParts: headings, bold, italic, strikethrough, inline code", () => {
  const xml = docx("# Advice\n\n###### Deep\n\nThis is **bold**, *italic*, ~~gone~~ and `code`.").document;
  assert.match(xml, /<w:pStyle w:val="Heading1"\/><\/w:pPr><w:r><w:t xml:space="preserve">Advice</);
  // Levels past four use the fourth heading style.
  assert.match(xml, /<w:pStyle w:val="Heading4"\/><\/w:pPr><w:r><w:t xml:space="preserve">Deep</);
  assert.match(xml, /<w:rPr><w:b\/><\/w:rPr><w:t xml:space="preserve">bold</);
  assert.match(xml, /<w:rPr><w:i\/><\/w:rPr><w:t xml:space="preserve">italic</);
  assert.match(xml, /<w:rPr><w:strike\/><\/w:rPr><w:t xml:space="preserve">gone</);
  assert.match(xml, /<w:rPr><w:rStyle w:val="CodeChar"\/><\/w:rPr><w:t xml:space="preserve">code</);
});

test("docxParts: text is escaped once, never twice", () => {
  const xml = docx('Fees < £5,000 & "fixed" > costs; R&D; `a<b && c>d`').document;
  assert.deepEqual(docxTexts(xml), ["Fees &lt; £5,000 &amp; &quot;fixed&quot; &gt; costs; R&amp;D; a&lt;b &amp;&amp; c&gt;d"]);
  assert.doesNotMatch(xml, /&amp;(amp|lt|gt|quot);/);
});

test("docxParts: a character XML cannot hold is dropped, not written", () => {
  const xml = docx("a\u0001b\u000bc").document;
  assert.deepEqual(docxTexts(xml), ["abc"]);
});

test("docxParts: bullets share one list; nested items sit a level down", () => {
  const xml = docx("- one\n- two\n  - inner\n- three").document;
  const nums = [...xml.matchAll(/<w:ilvl w:val="(\d)"\/><w:numId w:val="(\d+)"\/>/g)].map((m) => `${m[2]}@${m[1]}`);
  assert.deepEqual(nums, ["1@0", "1@0", "1@1", "1@0"]);
  assert.deepEqual(docxTexts(xml), ["one", "two", "inner", "three"]);
});

test("docxParts: each numbered list has its own definition and starts at its own number", () => {
  const parts = docx("1. a\n2. b\n\nBetween.\n\n5. e\n6. f");
  const ids = [...parts.document.matchAll(/<w:numId w:val="(\d+)"\/>/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["2", "2", "3", "3"]);
  // Two numbered lists → two definitions beside the bullets', each named by a list.
  assert.equal((parts.numbering.match(/<w:abstractNum /g) || []).length, 3);
  assert.match(parts.numbering, /<w:num w:numId="2"><w:abstractNumId w:val="2"\/>/);
  assert.match(parts.numbering, /<w:num w:numId="3"><w:abstractNumId w:val="3"\/>/);
  // The second list starts at 5.
  assert.match(parts.numbering, /<w:abstractNum w:abstractNumId="3">.*?<w:lvl w:ilvl="0"><w:start w:val="5"\/><w:numFmt w:val="decimal"\/>/);
  // Every definition comes before every list that uses one (Word requires it).
  assert.ok(parts.numbering.lastIndexOf("<w:abstractNum ") < parts.numbering.indexOf("<w:num "));
});

test("docxParts: a task list shows its boxes", () => {
  assert.deepEqual(docxTexts(docx("- [x] sent\n- [ ] filed").document), ["\u2611 sent", "\u2610 filed"]);
});

test("docxParts: a table keeps its cells, bold header and alignment", () => {
  const xml = docx("| Item | Fee |\n|:--|--:|\n| Drafting | £4,500 |").document;
  assert.equal((xml.match(/<w:tr>/g) || []).length, 2);
  assert.equal((xml.match(/<w:gridCol /g) || []).length, 2);
  assert.match(xml, /<w:tblHeader\/>/);
  assert.match(xml, /<w:jc w:val="right"\/><\/w:pPr><w:r><w:rPr><w:b\/><\/w:rPr><w:t xml:space="preserve">Fee</);
  assert.match(xml, /<w:jc w:val="right"\/><\/w:pPr><w:r><w:t xml:space="preserve">£4,500</);
  // A paragraph follows the table, or Word joins it to the next one.
  assert.match(xml, /<\/w:tbl><w:p>/);
});

test("docxParts: a code block keeps its lines and its spaces", () => {
  const xml = docx("```\nif x:\n\treturn 1\n\nend\n```").document;
  const code = [...xml.matchAll(/<w:p><w:pPr><w:pStyle w:val="Code"\/><\/w:pPr>.*?<\/w:p>/g)];
  assert.equal(code.length, 4);
  assert.deepEqual(docxTexts(xml), ["if x:", "    return 1", " ", "end"]);
});

test("docxParts: a quote, a rule and a line break", () => {
  const xml = docx("> quoted\n\n---\n\nfirst<br>second").document;
  assert.match(xml, /<w:pStyle w:val="Quote"\/><\/w:pPr><w:r><w:t xml:space="preserve">quoted</);
  assert.match(xml, /<w:pBdr><w:bottom /);
  assert.match(xml, /first<\/w:t><\/w:r><w:r><w:br\/><\/w:r><w:r><w:t xml:space="preserve">second/);
});

test("docxParts: a web link is a link; anything else is only its words", () => {
  const xml = docx('[site](https://example.com/a?b=1&c=2) and [odd](javascript:alert(1)) and ![chart](https://x.test/c.png)').document;
  assert.match(xml, /<w:fldSimple w:instr=" HYPERLINK &quot;https:\/\/example\.com\/a\?b=1&amp;c=2&quot; "><w:r><w:rPr><w:rStyle w:val="Hyperlink"\/><\/w:rPr><w:t xml:space="preserve">site</);
  assert.equal((xml.match(/<w:fldSimple /g) || []).length, 1);
  assert.doesNotMatch(xml, /javascript:/);
  // An image is never fetched or embedded: its description stands in.
  assert.match(docxTexts(xml).join(""), /chart/);
  assert.doesNotMatch(xml, /c\.png/);
});

test("docxParts: math keeps its source instead of losing underscores to italics", () => {
  const xml = docx("Take $a_i$ and $b_i$ then.").document;
  assert.deepEqual(docxTexts(xml), ["Take a_i and b_i then."]);
  assert.doesNotMatch(xml, /<w:i\/>/);
  assert.doesNotMatch(xml, /ekmath/);
});

test("docxParts: every style the document names is defined", () => {
  const parts = docx("# h1\n## h2\n### h3\n#### h4\n\ntext `code` [l](https://e.test)\n\n- a\n\n1. b\n\n> q\n\n| a |\n|--|\n| b |\n\n```\nc\n```\n");
  const used = new Set([...parts.document.matchAll(/<w:(?:pStyle|rStyle|tblStyle) w:val="([^"]+)"/g)].map((m) => m[1]));
  const defined = new Set([...parts.styles.matchAll(/w:styleId="([^"]+)"/g)].map((m) => m[1]));
  assert.ok(used.size >= 9, [...used].join(","));
  for (const id of used) assert.ok(defined.has(id), `style ${id} is used but not defined`);
});

test("docxParts: an empty reply is still a valid document", () => {
  const xml = docx("").document;
  assert.match(xml, /<w:body><w:p><\/w:p><w:sectPr>/);
});

test("docxParts: paper is A4 unless Letter is asked for", () => {
  assert.match(docx("x").document, /<w:pgSz w:w="11906" w:h="16838"\/>/);
  assert.match(docx("x", { letter: true }).document, /<w:pgSz w:w="12240" w:h="15840"\/>/);
});

test("docxUsesLetter: by the region of the locale", () => {
  assert.equal(docxUsesLetter("en-US"), true);
  assert.equal(docxUsesLetter("fr-CA"), true);
  assert.equal(docxUsesLetter("en-GB"), false);
  assert.equal(docxUsesLetter("de-DE"), false);
  assert.equal(docxUsesLetter("en"), false);
  assert.equal(docxUsesLetter(undefined), false);
});

// ── codeBlockFileName ────────────────────────────────────────────────────

test("codeBlockFileName: a name with the right extension for the stated language", () => {
  assert.equal(codeBlockFileName("python"), "script.py");
  assert.equal(codeBlockFileName("py"), "script.py");
  assert.equal(codeBlockFileName("csv"), "data.csv");
  assert.equal(codeBlockFileName("markdown"), "notes.md");
  assert.equal(codeBlockFileName("md"), "notes.md");
  assert.equal(codeBlockFileName("json"), "data.json");
  assert.equal(codeBlockFileName("sql"), "query.sql");
  assert.equal(codeBlockFileName("bash"), "script.sh");
  assert.equal(codeBlockFileName("c++"), "main.cpp");
});

test("codeBlockFileName: case, spaces and extra words on the fence do not matter", () => {
  assert.equal(codeBlockFileName("  Python  "), "script.py");
  assert.equal(codeBlockFileName("python title=report"), "script.py");
  assert.equal(codeBlockFileName("csv:figures"), "data.csv");
  assert.equal(codeBlockFileName("JSON"), "data.json");
});

test("codeBlockFileName: no language, or one not known, is plain text", () => {
  assert.equal(codeBlockFileName(""), "text.txt");
  assert.equal(codeBlockFileName(null), "text.txt");
  assert.equal(codeBlockFileName(undefined), "text.txt");
  assert.equal(codeBlockFileName("klingon"), "text.txt");
  // Names every object has must not be read as languages.
  assert.equal(codeBlockFileName("constructor"), "text.txt");
  assert.equal(codeBlockFileName("__proto__"), "text.txt");
  assert.equal(codeBlockFileName("toString"), "text.txt");
});

test("codeBlockFileName: every suggestion is a bare file name with an extension", () => {
  for (const lang of ["python", "csv", "md", "html", "rust", "java", "tex", "diff", "r", "klingon"]) {
    const name = codeBlockFileName(lang);
    assert.match(name, /^[A-Za-z]+\.[A-Za-z]+$/, `${lang} → ${name}`);
  }
});
