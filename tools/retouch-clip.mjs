// Makes the demo's "drifting" clip: a copy of the recorded clip (public/demo/honey-counter-push.mp4)
// with the circumflex of "Châtaignier" erased by hand from 3 s on, so demo mode can show the
// label check catching a defect that appears mid-clip. The app labels it as retouched.
//
// It runs in headless Chromium (video + canvas + MediaRecorder), so it needs no ffmpeg:
//   node tools/retouch-clip.mjs [in.mp4] [out.mp4] [--chromium=/path/to/chrome]
// Without --chromium (or CHROMIUM_PATH), Playwright's own Chromium is used.
//
// The circumflex moves during the push-in; its box was measured by hand on stills at the times
// below (x, y = centre, w, h in video pixels, 768×960) and is interpolated in between.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const flag = args.find((a) => a.startsWith("--chromium="));
const executablePath = flag?.slice("--chromium=".length) || process.env.CHROMIUM_PATH;
const [inArg, outArg] = args.filter((a) => !a.startsWith("--"));
const input = inArg ?? path.join(ROOT, "public/demo/honey-counter-push.mp4");
const output = outArg ?? path.join(ROOT, "public/demo/honey-counter-push-retouched.mp4");
const FROM = 3.0;
const TRACK = [
  { t: 2.9, x: 271.5, y: 660, w: 13, h: 13 },
  { t: 3.4, x: 242, y: 680.5, w: 15, h: 14 },
  { t: 3.75, x: 217.5, y: 699, w: 18, h: 15 },
  { t: 4.0, x: 197.5, y: 711.5, w: 18, h: 16 },
  { t: 4.5, x: 152.5, y: 742, w: 21, h: 18 },
  { t: 5.0, x: 109.5, y: 771, w: 22, h: 18 },
  { t: 5.2, x: 99, y: 779, w: 23, h: 19 },
  { t: 5.3, x: 95, y: 782, w: 23, h: 19 },
];

const browser = await chromium.launch(executablePath ? { executablePath } : {});
const page = await browser.newPage();
await page.route("http://vitrine.local/**", (route) =>
  route.request().url().endsWith(".mp4")
    ? route.fulfill({ body: fs.readFileSync(input), contentType: "video/mp4" })
    : route.fulfill({ body: "<!doctype html><title>retouch</title>", contentType: "text/html" }),
);
await page.goto("http://vitrine.local/");

const base64 = await page.evaluate(
  async ({ FROM, TRACK }) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.src = "/clip.mp4";
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = reject;
    });
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const g = canvas.getContext("2d", { willReadFrequently: true });

    const boxAt = (t) => {
      const i = TRACK.findIndex((k) => k.t >= t);
      if (i <= 0) return TRACK[Math.max(0, i)];
      const a = TRACK[i - 1];
      const b = TRACK[i];
      const f = (t - a.t) / (b.t - a.t);
      const lerp = (k) => a[k] + (b[k] - a[k]) * f;
      return { x: lerp("x"), y: lerp("y"), w: lerp("w"), h: lerp("h") };
    };

    /** Paints label paper over the circumflex: the mean colour of the light pixels around it, soft-edged. */
    const erase = (t) => {
      const { x, y, w, h } = boxAt(t);
      const rx = w * 1.0;
      const ry = h * 0.95;
      const sx = Math.round(x - rx * 2);
      const sy = Math.round(y - ry * 2);
      const data = g.getImageData(sx, sy, Math.round(rx * 4), Math.round(ry * 4)).data;
      let r = 0, gg = 0, b = 0, n = 0;
      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (lum > 150) {
          r += data[i];
          gg += data[i + 1];
          b += data[i + 2];
          n++;
        }
      }
      if (!n) return;
      const c = `${Math.round(r / n)},${Math.round(gg / n)},${Math.round(b / n)}`;
      g.save();
      g.translate(x, y);
      g.scale(1, ry / rx);
      const grad = g.createRadialGradient(0, 0, rx * 0.55, 0, 0, rx);
      grad.addColorStop(0, `rgba(${c},1)`);
      grad.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, rx, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };

    const stream = canvas.captureStream(30);
    const type = ["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1.42E01F", "video/mp4"].find((m) =>
      MediaRecorder.isTypeSupported(m),
    );
    if (!type) throw new Error("This Chromium can't record MP4.");
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
    const chunks = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise((r) => (recorder.onstop = r));

    const draw = (t) => {
      g.drawImage(video, 0, 0);
      if (t >= FROM) erase(t);
    };
    draw(0);
    recorder.start();
    await new Promise((resolve) => {
      const onFrame = (_now, meta) => {
        draw(meta.mediaTime);
        if (!video.ended) video.requestVideoFrameCallback(onFrame);
      };
      video.requestVideoFrameCallback(onFrame);
      video.onended = resolve;
      void video.play();
    });
    await new Promise((r) => setTimeout(r, 120));
    recorder.stop();
    await stopped;
    const blob = new Blob(chunks, { type });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  },
  { FROM, TRACK },
);

fs.writeFileSync(output, Buffer.from(base64, "base64"));
console.log("wrote", path.relative(ROOT, output), `${Math.round(fs.statSync(output).size / 1024)} KB`);
await browser.close();
