// Mobile screenshots of the packaged web build, driven by Playwright.
// Usage: node tools/mobile-shots.mjs [url] [outDir]
import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";

const url = process.argv[2] ?? "http://127.0.0.1:8899/";
const outDir = process.argv[3] ?? ".nsh/shots";

const CANDIDATES = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  `${process.env.LOCALAPPDATA}\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe`,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].filter((path) => typeof path === "string" && existsSync(path));

if (CANDIDATES.length === 0) throw new Error("no chrome executable found; set CHROME_PATH to Chrome/Chromium");
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ executablePath: CANDIDATES[0], headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: "zh-CN",
  timezoneId: "Asia/Shanghai",
});
const page = await context.newPage();
const errors = [];
const failed = new Map();
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`console: ${message.text()}`);
});
page.on("requestfailed", (request) => {
  const key = `${request.url()} :: ${request.failure()?.errorText ?? "?"}`;
  failed.set(key, (failed.get(key) ?? 0) + 1);
});
page.on("response", (response) => {
  if (response.status() >= 400) {
    const key = `${response.url()} :: HTTP ${response.status()}`;
    failed.set(key, (failed.get(key) ?? 0) + 1);
  }
});

await page.goto(url, { waitUntil: "load" });
await page.waitForTimeout(3000);

const probe = await page.evaluate(() => {
  const texts = [];
  const walk = (node) => {
    if (node.nodeType === 3) {
      const text = node.textContent?.trim();
      if (text) texts.push(text);
      return;
    }
    for (const child of node.childNodes) walk(child);
  };
  walk(document.body);
  return {
    title: document.title,
    viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio },
    elements: document.querySelectorAll("*").length,
    canvas: document.querySelectorAll("canvas").length,
    texts: texts.slice(0, 80),
  };
});

await page.screenshot({ path: `${outDir}/m1-home.png`, fullPage: false });
console.log(JSON.stringify({ probe, errors }, null, 2));
await browser.close();
