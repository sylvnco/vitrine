import { describe, expect, it } from "vitest";
import { checkFidelity, unverified } from "./fidelity";
import {
  checkTimes,
  clipVerdict,
  firstBadIndex,
  pointAt,
  pointCaption,
  summariseTimeline,
  timelineSegments,
  type TimelinePoint,
} from "./timeline";

const LABEL = ["Miel de", "Châtaignier", "250 g"];
const good = checkFidelity(LABEL, ["Miel de Châtaignier", "250 g"]);
const accent = checkFidelity(LABEL, ["Miel de Chataignier", "250 g"]);
const weight = checkFidelity(LABEL, ["Miel de Châtaignier", "350 g"]);

const at = (...fs: (typeof good | undefined)[]): TimelinePoint[] =>
  checkTimes().map((t, i) => ({ t, fidelity: fs[i] }));

describe("checkTimes", () => {
  it("spreads 5 checks over a 5 s clip, first and last frame included", () => {
    expect(checkTimes()).toEqual([0, 1.25, 2.5, 3.75, 5]);
  });
});

describe("clipVerdict", () => {
  it("is the worst frame", () => {
    expect(clipVerdict(at(good, good, accent, weight, good))).toBe("altered");
    expect(clipVerdict(at(good, good, good, good, accent))).toBe("check");
  });
  it("ignores an unreadable frame when others were read", () => {
    expect(clipVerdict(at(good, unverified(), good, good, good))).toBe("faithful");
    expect(clipVerdict(at(unverified(), unverified()))).toBe("unverified");
  });
  it("is null before any frame is checked", () => {
    expect(clipVerdict(at())).toBeNull();
  });
});

describe("summariseTimeline", () => {
  it("says so when the label holds on every frame", () => {
    expect(summariseTimeline(at(good, good, good, good, good))).toBe("Label exact on all 5 frames, 0 s to 5 s.");
  });

  it("dates the drift: exact until a time, then what changed", () => {
    expect(summariseTimeline(at(good, good, good, accent, accent))).toBe(
      "Label exact until 2.5 s; at 3.75 s “Châtaignier” reads “Chataignier”.",
    );
  });

  it("names a wrong number", () => {
    expect(summariseTimeline(at(good, good, good, good, weight))).toContain("“250 g” reads “350 g”");
  });

  it("reports a defect present from the start", () => {
    expect(summariseTimeline(at(accent, accent, accent, accent, accent))).toMatch(/^From the first frame/);
  });

  it("reports a glitch that comes back", () => {
    expect(summariseTimeline(at(good, accent, good, good, good))).toContain("1 of 5 frames affected");
  });

  it("doesn't let an empty reading (a blurred still) condemn the whole clip", () => {
    const blurred = checkFidelity(LABEL, []);
    const points = at(good, good, blurred, good, good);
    expect(clipVerdict(points)).toBe("faithful");
    expect(summariseTimeline(points)).toBe("Label exact on 4 of 5 frames, 0 s to 5 s. 1 frame couldn't be read.");
  });

  it("counts unreadable frames apart", () => {
    expect(summariseTimeline(at(good, unverified(), good, good, good))).toBe(
      "Label exact on 4 of 5 frames, 0 s to 5 s. 1 frame couldn't be read.",
    );
  });
});

describe("firstBadIndex and pointAt", () => {
  it("finds the first instant with a defect, not the first one that wasn't read", () => {
    expect(firstBadIndex(at(good, unverified(), good, accent, weight))).toBe(3);
    expect(firstBadIndex(at(good, good, good, good, good))).toBe(-1);
  });
  it("finds the instant the video is paused on, including the last one seeked just inside the clip", () => {
    const points = at(good, good, good, accent, accent);
    expect(pointAt(points, 3.75)).toBe(3);
    expect(pointAt(points, 4.95)).toBe(4);
    expect(pointAt(points, 3.2)).toBe(-1);
  });
});

describe("timelineSegments", () => {
  it("colours the clip between its checks, and doesn't guess where a drift starts", () => {
    expect(timelineSegments(at(good, good, good, accent, accent), 5)).toEqual([
      { from: 0, to: 1.25, tone: "exact" },
      { from: 1.25, to: 2.5, tone: "exact" },
      { from: 2.5, to: 3.75, tone: "between" },
      { from: 3.75, to: 5, tone: "check" },
    ]);
  });
  it("greys what an unread instant touches, and covers a clip a little longer than its last check", () => {
    const segs = timelineSegments(at(good, unverified(), good, good, weight), 5.04);
    expect(segs.map((s) => s.tone)).toEqual(["unknown", "unknown", "exact", "between", "altered"]);
    expect(segs.at(-1)).toMatchObject({ from: 5, to: 5.04 });
  });
  it("is empty before the clip's length is known", () => {
    expect(timelineSegments(at(good), NaN)).toEqual([]);
  });
});

describe("pointCaption", () => {
  it("says what the label is at that instant", () => {
    const points = at(good, unverified(), good, accent);
    expect(pointCaption(points[3])).toBe("3.75 s · “Châtaignier” reads “Chataignier”");
    expect(pointCaption(points[0])).toBe("0 s · label exact");
    expect(pointCaption(points[1])).toBe("1.25 s · couldn't be read");
  });
});
