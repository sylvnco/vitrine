// Screenshots of every state of the demo, for review. Needs the app running in demo mode:
//   pnpm dev:mock                       (http://localhost:3000)
//   node tools/capture.mjs shots --url=http://localhost:3000 [--chromium=/path/to/chrome]
// Full-page captures resize the viewport to the page's height first, so sticky bars sit
// where they really are instead of floating over the middle of the page.
import fs from "node:fs";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const opt = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? fallback;
const out = args.find((a) => !a.startsWith("--")) ?? "shots";
const URL = opt("url", "http://localhost:3000/");
const executablePath = opt("chromium", process.env.CHROMIUM_PATH);
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch(executablePath ? { executablePath } : {});
const errors = [];
const watch = (page, tag) => {
  page.on("pageerror", (e) => errors.push(`${tag}: ${e}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`${tag}: ${m.text()}`));
};
// --clean hides Next's dev-only overlay (issue badge) in the pictures; errors are still listed at the end.
const clean = args.includes("--clean");
const shot = async (page, name) => {
  if (clean) await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()));
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log("saved", `${out}/${name}.png`);
};
const fullShot = async (page, name) => {
  const vp = page.viewportSize();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: vp.width, height });
  await page.waitForTimeout(300);
  await shot(page, name);
  await page.setViewportSize(vp);
};
const step = async (label, fn) => {
  try {
    await fn();
  } catch (e) {
    console.log(`STEP FAILED: ${label}: ${String(e).split("\n")[0]}`);
  }
};
const useExample = async (page) => {
  await page.getByRole("button", { name: /use the honey jar/i }).click();
  await page.getByRole("textbox", { name: "Product name" }).waitFor({ timeout: 15_000 });
};
const top = (page) => page.evaluate(() => window.scrollTo(0, 0));
/** A thumbnail of the contact sheet, by the start of its name ("Photo #02"). */
const frame = (page, name) => page.getByRole("list", { name: "Frames" }).getByRole("button", { name: new RegExp(`^${name}`) });

const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
watch(p, "desktop");
await p.goto(URL, { waitUntil: "networkidle" });
await p.waitForTimeout(1200);
await shot(p, "01-landing-desktop");
await fullShot(p, "02-landing-desktop-full");

await step("read the example product", async () => {
  await p.getByRole("button", { name: /use the honey jar/i }).click();
  await p.waitForTimeout(1200);
  await shot(p, "03-reading");
  await p.getByRole("textbox", { name: "Product name" }).waitFor({ timeout: 15_000 });
  await p.waitForTimeout(600);
  await shot(p, "04-product-read");
});

await step("develop two photos", async () => {
  await p.getByRole("button", { name: /^develop 2 photos/i }).click();
  await p.waitForTimeout(2500);
  await shot(p, "05-developing");
  await frame(p, "Photo #02").getByText("4/5").waitFor({ timeout: 30_000 });
  await p.waitForTimeout(800);
  await shot(p, "06-results");
  await fullShot(p, "07-results-full");
});

await step("defect frame, diff and side by side", async () => {
  await frame(p, "Photo #02").click();
  await top(p);
  await p.waitForTimeout(800);
  await shot(p, "10-defect-frame");
  await p.getByRole("button", { name: /^download photo…/i }).click();
  await p.waitForTimeout(400);
  await shot(p, "17-download-confirm");
  await p.getByRole("button", { name: "Cancel" }).click();
  await p.getByRole("radio", { name: /side by side/i }).click();
  await top(p);
  await p.waitForTimeout(500);
  await shot(p, "11-side-by-side");
  await p.getByRole("radio", { name: /this frame/i }).click();
  await p.getByRole("button", { name: /turn into a clip/i }).click();
  await p.waitForTimeout(500);
  await shot(p, "20-clip-from-defect");
});

await step("demo: a photo of one's own isn't read", async () => {
  const d = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(d, "own-photo");
  await d.goto(URL, { waitUntil: "networkidle" });
  const jpeg = await d.evaluate(() => {
    const c = Object.assign(document.createElement("canvas"), { width: 480, height: 640 });
    const g = c.getContext("2d");
    g.fillStyle = "#b8b2a6";
    g.fillRect(0, 0, 480, 640);
    g.fillStyle = "#3a5a8c";
    g.fillRect(150, 220, 180, 260);
    return c.toDataURL("image/jpeg").split(",")[1];
  });
  await d
    .locator('input[type="file"][aria-label="Choose a photo"]')
    .setInputFiles({ name: "my-product.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg, "base64") });
  await d.getByText(/it can only read the honey jar/).first().waitFor({ timeout: 15_000 });
  await d.waitForTimeout(400);
  await shot(d, "19-demo-own-photo");
  await d.close();
});

await step("video mode: film the best photo, filmstrip", async () => {
  await p.goto(URL, { waitUntil: "networkidle" });
  await useExample(p);
  await p.getByRole("radio", { name: /video clip/i }).click();
  await p.waitForTimeout(300);
  await shot(p, "12-video-settings");
  await p.getByRole("button", { name: /film the best/i }).click();
  // One click, one purchase: the button stays locked while the labels are read.
  await p.getByRole("button", { name: /^Reading labels…/ }).waitFor({ timeout: 30_000 });
  await shot(p, "21-video-reading-locked");
  await p.getByText(/Label exact until 2\.5 s/).waitFor({ timeout: 60_000 });
  await top(p);
  await p.waitForTimeout(800);
  await shot(p, "13-clip-filmstrip");
  await fullShot(p, "14-clip-full");
  await p.getByRole("button", { name: /^1\.25 s/ }).hover();
  await p.waitForTimeout(300);
  await shot(p, "18-filmstrip-hover");
});

await step("keyboard focus", async () => {
  const k = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await k.goto(URL, { waitUntil: "networkidle" });
  for (let i = 0; i < 6; i++) await k.keyboard.press("Tab");
  await shot(k, "15-keyboard-focus");
  await k.close();
});

const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
watch(m, "mobile");
await m.goto(URL, { waitUntil: "networkidle" });
await m.waitForTimeout(1200);
await shot(m, "08-mobile-landing");
await fullShot(m, "09-mobile-full");
await step("mobile results", async () => {
  await useExample(m);
  await m.getByRole("button", { name: /^develop 2 photos/i }).click();
  await frame(m, "Photo #02").getByText("4/5").waitFor({ timeout: 30_000 });
  await m.waitForTimeout(800);
  await shot(m, "16-mobile-results");
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log("mobile horizontal overflow px:", overflow);
});

console.log("page errors:", JSON.stringify(errors));
await browser.close();
