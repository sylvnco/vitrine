import { describe, expect, it } from "vitest";
import { nextStep, runBatch, type BatchDeps } from "./batch";
import { checkFidelity, unverified, type Fidelity } from "./fidelity";

const LABEL = ["Miel de", "Châtaignier", "250 g"];
const EXACT = checkFidelity(LABEL, ["Miel de Châtaignier", "250 g"]);
const ACCENT = checkFidelity(LABEL, ["Miel de Chataignier", "250 g"]);
const ALTERED = checkFidelity(LABEL, ["Miel de Châtaignier", "350 g"]);
const UNREAD = unverified("the model answered “Sorry”");

type Photo = { no: number };

/**
 * A fake API: each photo's readings in order (the last one repeats), and a log of
 * every call, so the tests can say what was paid for and in which order.
 */
function fake(readings: Fidelity[][], opts: { abortOnRead?: boolean } = {}) {
  const log: string[] = [];
  const controller = new AbortController();
  const photos: Photo[] = readings.map((_, i) => ({ no: i + 1 }));
  const reads = new Map<Photo, number>();
  const deps: BatchDeps<Photo> = {
    signal: controller.signal,
    develop: async () => {
      log.push("develop");
      return photos;
    },
    read: async (p) => {
      const n = reads.get(p) ?? 0;
      reads.set(p, n + 1);
      log.push(`read #${p.no}`);
      if (opts.abortOnRead) controller.abort();
      const list = readings[p.no - 1];
      return list[Math.min(n, list.length - 1)];
    },
    film: async (p) => {
      log.push(`film #${p.no}`);
    },
    keep: (p) => log.push(`keep #${p.no}`),
    release: () => log.push("release"),
    step: (s) => log.push(`step ${s}`),
  };
  return { deps, log, reads: (no: number) => reads.get(photos[no - 1]) ?? 0 };
}

const filmed = (log: string[]) => log.filter((l) => l.startsWith("film"));

describe("runBatch, video mode", () => {
  it("films the exact photo, keeps it, and holds the button until the clip is submitted", async () => {
    const { deps, log } = fake([[ACCENT], [EXACT]]);
    const result = await runBatch(deps, "video");
    expect(result).toMatchObject({ aborted: false, plan: { action: "film", best: { no: 2 } } });
    expect(filmed(log)).toEqual(["film #2"]);
    expect(log).toContain("keep #2");
    expect(log).not.toContain("release"); // the hook releases after runBatch returns, i.e. after the submission
  });

  it("films nothing when every photo has a small defect, and asks, naming it", async () => {
    const { deps, log } = fake([[ACCENT], [ACCENT]]);
    const result = await runBatch(deps, "video");
    expect(filmed(log)).toEqual([]);
    expect(log.some((l) => l.startsWith("keep"))).toBe(false);
    const next = nextStep(result, "video", (p) => `#0${p.no}`);
    expect(next?.text).toContain("“Châtaignier” reads “Chataignier”");
    expect(next).toMatchObject({ film: { no: 1 }, more: true });
  });

  it("films nothing from an altered batch, and offers more", async () => {
    const { deps, log } = fake([[ALTERED], [ALTERED]]);
    const result = await runBatch(deps, "video");
    expect(filmed(log)).toEqual([]);
    expect(nextStep(result, "video", String)).toMatchObject({ film: null, more: true });
  });

  it("reads each unread photo exactly once more, then asks (verify-always)", async () => {
    const { deps, log, reads } = fake([[UNREAD], [UNREAD]]);
    const result = await runBatch(deps, "video");
    expect([reads(1), reads(2)]).toEqual([2, 2]);
    expect(filmed(log)).toEqual([]);
    expect(result).toMatchObject({ plan: { action: "ask", why: "unread" } });
  });

  it("films after a re-read finds the label exact", async () => {
    const { deps, log, reads } = fake([[UNREAD, EXACT], [ALTERED]]);
    await runBatch(deps, "video");
    expect([reads(1), reads(2)]).toEqual([2, 1]);
    expect(filmed(log)).toEqual(["film #1"]);
  });

  it("submits no clip when the photo is removed during the reading", async () => {
    const { deps, log } = fake([[EXACT], [EXACT]], { abortOnRead: true });
    expect(await runBatch(deps, "video")).toEqual({ aborted: true });
    expect(filmed(log)).toEqual([]);
  });

  it("says where it is, in order", async () => {
    const { deps, log } = fake([[UNREAD, EXACT]]);
    await runBatch(deps, "video");
    expect(log.filter((l) => l.startsWith("step"))).toEqual(["step developing", "step reading", "step rereading", "step filming"]);
  });
});

describe("runBatch, photo mode", () => {
  it("frees the button as soon as the photos are in, before reading", async () => {
    const { deps, log } = fake([[EXACT], [ACCENT]]);
    await runBatch(deps, "photo");
    expect(log.indexOf("release")).toBeLessThan(log.indexOf("read #1"));
    expect(filmed(log)).toEqual([]);
    expect(log).toContain("keep #1");
  });

  it("never reads again on its own", async () => {
    const { deps, reads } = fake([[UNREAD], [UNREAD]]);
    const result = await runBatch(deps, "photo");
    expect([reads(1), reads(2)]).toEqual([1, 1]);
    expect(nextStep(result, "photo", String)).toBeNull();
  });

  it("offers more, without a clip, when the best photo has a defect", async () => {
    const { deps } = fake([[ACCENT]]);
    expect(nextStep(await runBatch(deps, "photo"), "photo", String)).toMatchObject({ film: null, more: true });
  });
});
