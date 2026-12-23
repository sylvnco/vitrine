import { describe, expect, it } from "vitest";
import run from "../../demo/run.json";
import { FORMATS, developLabel, estimateDevelop, estimateVideoCost } from "./catalog";

const feed = FORMATS.find((f) => f.id === "4:5")!;

describe("estimateDevelop", () => {
  it("is within 10% of the recorded cost for 2 photos and their checks", () => {
    const recorded = 2 * (run.photo.cost + run.check.cost);
    const estimate = estimateDevelop({ mode: "photo", count: 2, quality: "draft", format: feed });
    expect(Math.abs(estimate - recorded) / recorded).toBeLessThan(0.1);
  });

  it("adds the clip and its frame checks in video mode", () => {
    const photo = estimateDevelop({ mode: "photo", count: 2, quality: "draft", format: feed });
    const video = estimateDevelop({ mode: "video", count: 2, quality: "draft", format: feed });
    expect(video - photo).toBeGreaterThan(estimateVideoCost("draft", feed));
    expect(video - photo).toBeLessThan(estimateVideoCost("draft", feed) + 0.05);
  });
});

describe("developLabel", () => {
  it("says 'film' on the button and on the offer exactly when the price includes a clip", () => {
    for (const mode of ["photo", "video"] as const)
      for (const count of [1, 2, 3, 4])
        for (const more of [false, true]) {
          const label = developLabel({ mode, count }, more);
          const withClip = estimateDevelop({ mode, count, quality: "draft", format: feed }) > count * 0.1;
          expect(/film|clip/i.test(label), label).toBe(withClip);
        }
  });

  it("names the offer after the main button", () => {
    expect(developLabel({ mode: "video", count: 2 }, true)).toBe("Develop 2 more, film the best");
    expect(developLabel({ mode: "photo", count: 2 }, true)).toBe("Develop 2 more");
  });
});

describe("estimateVideoCost", () => {
  it("prices a final 9:16 clip above a 4:5 one (more pixels)", () => {
    const story = FORMATS.find((f) => f.id === "9:16")!;
    expect(estimateVideoCost("final", story)).toBeGreaterThan(estimateVideoCost("final", feed));
  });
});
