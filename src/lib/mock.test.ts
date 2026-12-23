import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DEMO_RUN, EXAMPLE_PRODUCT, stillName } from "./example";
import { checkFidelity } from "./fidelity";
import { checkTimes, summariseTimeline } from "./timeline";

type Mock = typeof import("./mock");
let mock: Mock;

beforeAll(async () => {
  vi.useFakeTimers();
  process.env.VITRINE_MOCK = "1";
  process.env.VITRINE_MOCK_FAIL = "verify,flaky";
  vi.resetModules();
  mock = await import("./mock");
});

afterAll(() => {
  vi.useRealTimers();
  delete process.env.VITRINE_MOCK_FAIL;
});

/** The mock waits like a real model; skip the waiting. */
async function settle<T>(p: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return p;
}

const ORIGIN = "http://localhost:3007";
const expected = EXAMPLE_PRODUCT.visibleText;
const check = (url: string) => settle(mock.mockCheck(url, expected));
const verdictOf = async (url: string) => (await check(url)).fidelity.verdict;

/** What the browser uploads for each still of a demo clip, through the mock upload. */
async function stillUrls(clipUrl: string) {
  return Promise.all(checkTimes().map(async (t) => (await settle(mock.mockUpload(stillName(clipUrl, t)))).url));
}

describe("demo mode never invents a reading", () => {
  it("gives no verdict on an image it has no recording for", async () => {
    const r = await check("https://example.invalid/whatever.jpg");
    expect(r.fidelity.verdict).toBe("unverified");
    expect(r.fidelity.reason).toBe(mock.NO_RECORDING);
    expect(r.read).toBeNull();
    // An uploaded file with an ordinary name is unknown too.
    expect(await verdictOf((await settle(mock.mockUpload("product.jpg"))).url)).toBe("unverified");
  });

  it("names a recorded reading as a hand transcription, never as a model's", async () => {
    const r = await check(ORIGIN + DEMO_RUN.retouched.url);
    expect(r).toMatchObject({ reader: mock.DEMO_READER });
    expect(await check("https://example.invalid/whatever.jpg")).not.toHaveProperty("reader");
  });

  it("reads each still of the recorded clip from its own hand transcription", async () => {
    const urls = await stillUrls(ORIGIN + DEMO_RUN.clip.url);
    for (const [i, url] of urls.entries()) {
      expect((await check(url)).fidelity.verdict).toBe("unverified"); // VITRINE_MOCK_FAIL=verify: first try fails
      expect((await check(url)).fidelity).toEqual(checkFidelity(expected, DEMO_RUN.clip.frames[i].read));
    }
  });

  it("shows the drift on the retouched clip: exact until 2.5 s, accent gone at 3.75 s", async () => {
    const urls = await stillUrls(ORIGIN + DEMO_RUN.retouchedClip.url);
    const points = [];
    for (const [i, url] of urls.entries()) {
      await check(url); // VITRINE_MOCK_FAIL=verify: the first reading of each still fails
      const { fidelity } = await check(url);
      expect(fidelity).toEqual(checkFidelity(expected, DEMO_RUN.retouchedClip.frames[i].read));
      points.push({ t: checkTimes()[i], fidelity });
    }
    expect(summariseTimeline(points)).toBe("Label exact until 2.5 s; at 3.75 s “Châtaignier” reads “Chataignier”.");
  });
});

describe("demo mode never reads the visitor's photo", () => {
  const upload = async (name?: string) => (await settle(mock.mockUpload(name))).url;

  it("reads the example photo, uploaded under its own name, as the honey jar", async () => {
    const r = await settle(mock.mockAnalyze(await upload(mock.EXAMPLE_UPLOAD_NAME)));
    expect(r).toMatchObject({ ok: true, product: EXAMPLE_PRODUCT });
  });

  it("answers any other photo with 'can't read', never with the honey jar's label", async () => {
    for (const name of [undefined, "product.jpg", "honey-source.jpg.png", "my-honey-source.jpg"]) {
      const r = await settle(mock.mockAnalyze(await upload(name)));
      expect(r).toEqual({ ok: false, error: mock.DEMO_CANT_READ, code: "demo_photo" });
    }
  });

  it("makes /api/analyze answer 422 with that message, and no product", async () => {
    const { POST } = await import("@/app/api/analyze/route");
    const url = await upload("product.jpg");
    vi.useRealTimers();
    try {
      const res = await POST(
        new Request(`${ORIGIN}/api/analyze`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ imageUrl: url }),
        }),
      );
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body).toEqual({ error: mock.DEMO_CANT_READ, code: "demo_photo" });
      expect(JSON.stringify(body)).not.toMatch(/Rucher|Châtaignier/);
    } finally {
      vi.useFakeTimers();
    }
  });
});

describe("demo jobs", () => {
  it("answers per image URL: the retouched photo reads with a dropped accent, the real one exactly", async () => {
    const status = mock.mockStatus(`mock-image-2-${Date.now() - 60_000}`, ORIGIN) as {
      images: { url: string; note?: string }[];
    };
    const [real, retouched] = status.images;
    expect(retouched.url).toContain(DEMO_RUN.retouched.url);
    expect(retouched.note).toBeTruthy();
    expect(real.note).toBeUndefined();

    // First reading of each frame fails (VITRINE_MOCK_FAIL=verify), even after the route's retry...
    expect(await verdictOf(real.url)).toBe("unverified");
    // ...and the visitor's "Read again" goes through.
    expect(await verdictOf(real.url)).toBe("faithful");
    await verdictOf(retouched.url);
    expect(await verdictOf(retouched.url)).toBe("check");
  });

  it("films the drifting clip from the first photo of a batch, the recorded one otherwise, and says which", () => {
    const done = (imageUrl: string) => {
      const { requestId } = mock.mockSubmit("video", 1, "x", imageUrl);
      const started = Date.now() - 60_000;
      return mock.mockStatus(requestId.replace(/-\d{10,}-/, `-${started}-`), ORIGIN) as { video: { url: string; note?: string } };
    };
    const first = done(`${ORIGIN}${DEMO_RUN.photo.url}?job=a&n=0`);
    expect(first.video.url).toBe(ORIGIN + DEMO_RUN.retouchedClip.url);
    expect(first.video.note).toMatch(/erased by hand/);
    const other = done(`${ORIGIN}${DEMO_RUN.photo.url}?job=a&n=2`);
    expect(other.video.url).toBe(ORIGIN + DEMO_RUN.clip.url);
    expect(other.video.note).toBeUndefined();
  });

  it("fails status polls for a few seconds with VITRINE_MOCK_FAIL=flaky, then recovers", () => {
    expect(() => mock.mockStatus(`mock-image-1-${Date.now() - 3000}`, ORIGIN)).toThrow(/hiccup/);
    expect(mock.mockStatus(`mock-image-1-${Date.now() - 8000}`, ORIGIN)).toMatchObject({ state: "done" });
  });
});
