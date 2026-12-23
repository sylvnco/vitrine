import { describe, expect, it } from "vitest";
import run from "../../demo/run.json";
import { EXAMPLE_FIDELITY, parseStillName, stillName } from "./example";
import { checkFidelity } from "./fidelity";

describe("the example run", () => {
  it("shows the verdict the checker computes on the recorded reading", () => {
    expect(EXAMPLE_FIDELITY).toEqual(checkFidelity(run.analyze.product.visibleText, run.check.read));
  });

  it("names clip stills so demo mode can find their recorded reading", () => {
    expect(stillName("http://localhost:3007/demo/honey-counter-push.mp4", 3.75)).toBe("honey-counter-push@3.75s.jpg");
    expect(parseStillName("/mock-upload/abc/honey-counter-push@3.75s.jpg")).toEqual({ clip: "honey-counter-push", t: 3.75 });
    expect(stillName("https://v3b.fal.media/files/x/abc_output.mp4?x=1", 0)).toBe("abc_output@0s.jpg");
    expect(parseStillName("product.jpg")).toBeNull();
  });

  it("flags the hand-retouched demo frame, whose circumflex is really gone", () => {
    const f = checkFidelity(run.analyze.product.visibleText, run.retouched.read);
    expect(f.verdict).toBe("check");
    expect(f.lines.find((l) => l.status !== "exact")).toMatchObject({ expected: "Châtaignier", found: "Chataignier" });
  });
});
