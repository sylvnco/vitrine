import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * The demo is the project's shop window, so its whole path is tested: read the example
 * product, develop two photos in video mode, film the exact one, and check that every
 * verdict on screen is the one the recorded readings give, that money is only spent
 * once per click, and that a photo with a defect is never filmed without asking.
 */

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

/** Every clip the browser asked for (POST /api/jobs with kind "video"). */
function collectVideoJobs(page: Page) {
  const jobs: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && new URL(r.url()).pathname === "/api/jobs" && r.postDataJSON()?.kind === "video") jobs.push(r.url());
  });
  return jobs;
}

/** Checked on the settled page: with reduced motion, nothing is caught halfway through a fade. */
async function seriousA11yViolations(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(200);
  const { violations } = await new AxeBuilder({ page }).analyze();
  await page.emulateMedia({ reducedMotion: null });
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(", ")})`);
}

test("demo: two photos, the exact one filmed once, every verdict matches the recorded readings", async ({ page }) => {
  const errors = collectErrors(page);
  const videoJobs = collectVideoJobs(page);
  await page.goto("/");
  expect(await seriousA11yViolations(page)).toEqual([]);

  await page.getByRole("button", { name: /use the honey jar/i }).click();
  await expect(page.getByRole("textbox", { name: "Product name" })).toHaveValue("Rucher des Combes Chestnut Honey", {
    timeout: 15_000,
  });
  await page.getByRole("radio", { name: /video clip/i }).click();

  // One click is one purchase: a double click, then the button stays locked while the
  // labels are read, until the clip is submitted.
  await page.getByRole("button", { name: /develop 2 photos, film the best/i }).dblclick();
  const reading = page.getByRole("button", { name: /^Reading labels…/ });
  await expect(reading).toBeVisible({ timeout: 30_000 });
  await expect(reading).toBeDisabled();

  // The clip is filmed from #01 (the exact photo), and its check finds the drift at 3.75 s.
  const drift = page.getByText("Label exact until 2.5 s; at 3.75 s “Châtaignier” reads “Chataignier”.");
  await expect(drift).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/erased by hand from 3 s/)).toBeVisible();
  const frames = page.getByRole("list", { name: "Frames" });
  await expect(frames.getByRole("button", { name: /^Clip #03/ })).toContainText("3/5 frames");
  await expect(frames.getByRole("button", { name: /^Photo #01, Shop counter, kept/ })).toContainText("5/5");
  expect(videoJobs).toHaveLength(1);

  // The image says what the proof says: the clip pauses on the first faulty instant.
  const video = page.locator("article video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => Math.abs(v.currentTime - 3.75) < 0.1)).toBe(true);
  await expect(page.getByText("Paused at 3.75 s")).toBeVisible();
  await expect(page.getByText("3.75 s · “Châtaignier” reads “Chataignier”")).toBeVisible();

  // #02 is the hand-retouched photo: "check", the retouch says so, and the diff names the accent.
  await frames.getByRole("button", { name: /^Photo #02/ }).click();
  await expect(page.getByText("Check the label").first()).toBeVisible();
  await expect(page.getByText(/circumflex of “Châtaignier” erased by hand/)).toBeVisible();
  await expect(page.getByText("accent", { exact: true })).toBeVisible();
  // A defect can't be read again until it goes away.
  await expect(page.getByRole("button", { name: /read again/i })).toHaveCount(0);

  // Filming it by hand names the defect first; nothing is submitted on opening.
  await page.getByRole("button", { name: /turn into a clip/i }).click();
  await expect(page.getByText(/On this photo, “Châtaignier” reads “Chataignier”/)).toBeVisible();
  await expect(page.getByRole("button", { name: /film it anyway/i })).toBeVisible();
  expect(videoJobs).toHaveLength(1);

  // Its download asks first, citing the defect, under a file name that carries the verdict,
  // with the focus on Cancel rather than on the override.
  await page.getByRole("button", { name: /^download photo…/i }).click();
  await expect(page.getByText("“Châtaignier” reads “Chataignier”. Download it anyway?")).toBeVisible();
  await expect(page.getByText("vitrine-02-check.jpg")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();

  expect(await seriousA11yViolations(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test("demo: the visitor's own photo is not read as the honey jar", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  // Any JPEG that isn't the example: a plain red square drawn in the browser.
  const jpeg = await page.evaluate(() => {
    const c = Object.assign(document.createElement("canvas"), { width: 64, height: 64 });
    const g = c.getContext("2d")!;
    g.fillStyle = "#c33";
    g.fillRect(0, 0, 64, 64);
    return c.toDataURL("image/jpeg").split(",")[1];
  });
  await page
    .locator('input[type="file"][aria-label="Choose a photo"]')
    .setInputFiles({ name: "sneaker.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg, "base64") });

  const product = page.getByRole("region", { name: "Your product" });
  await expect(product.getByText(/it can only read the honey jar, not your photo/)).toBeVisible({ timeout: 15_000 });
  await expect(product).not.toContainText(/Rucher des Combes/i);
  await expect(page.getByRole("textbox", { name: "Product name" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^develop 2 photos/i })).toBeDisabled();
  expect(await seriousA11yViolations(page)).toEqual([]);
  // The browser logs the 422 of /api/analyze itself; anything else is a real error.
  expect(errors.filter((e) => !/status of 422/.test(e))).toEqual([]);
});

test("demo: an image with no recorded reading gets no verdict, never a made-up one", async ({ request }) => {
  const res = await request.post("/api/verify", {
    data: { imageUrl: "https://example.invalid/whatever.jpg", category: "food", expected: ["Miel de", "250 g"] },
  });
  expect(res.ok()).toBe(true);
  const body = await res.json();
  expect(body.fidelity.verdict).toBe("unverified");
  expect(body.read).toBeNull();
});
