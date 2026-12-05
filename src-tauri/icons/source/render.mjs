// Renders icon.svg to a 1024 px PNG (transparent corners) with the WebKit
// the UI tests already use. To regenerate the app's icons, from the repo root:
//
//   node src-tauri/icons/source/render.mjs /tmp/ekorbia-icon.png
//   cargo tauri icon /tmp/ekorbia-icon.png -o /tmp/ekorbia-icons
//   cd /tmp/ekorbia-icons && cp 32x32.png 64x64.png 128x128.png 128x128@2x.png icon.png icon.icns icon.ico "$OLDPWD/src-tauri/icons/"
//
// Copy only those seven: `cargo tauri icon` also writes Android, iOS and
// Windows Store sizes, which Ekorbia doesn't ship.
import { webkit } from "@playwright/test";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] || "/tmp/ekorbia-icon.png");
const svg = readFileSync(join(here, "icon.svg"), "utf8");
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`);
await page.screenshot({ path: out, omitBackground: true });
await browser.close();
console.log("wrote", out);
