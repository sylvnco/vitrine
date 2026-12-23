import { describe, expect, it } from "vitest";
import { readAndCheck, readLabel } from "./reading";

const LABEL = ["Miel de", "Châtaignier", "250 g"];

describe("readLabel", () => {
  it("parses the JSON answer, fences and prose included", () => {
    expect(readLabel('Here you go:\n```json\n{"lines": ["Miel de", "Châtaignier"]}\n```')).toEqual(["Miel de", "Châtaignier"]);
  });
  it("accepts a single string where a list was asked", () => {
    expect(readLabel('{"lines": "250 g"}')).toEqual(["250 g"]);
  });
  it("returns null on an off-format answer", () => {
    expect(readLabel("Sorry, I can't help with that.")).toBeNull();
    expect(readLabel('{"text": "Miel"}')).toBeNull();
    expect(readLabel("")).toBeNull();
  });
  it("keeps an empty reading as a real result", () => {
    expect(readLabel('{"lines": []}')).toEqual([]);
  });
});

describe("readAndCheck", () => {
  it("is unverified, never altered, when the model answers off-format twice", async () => {
    let calls = 0;
    const r = await readAndCheck(async () => {
      calls++;
      return { output: "Sorry, I can't", usage: { cost: 0.004 } };
    }, LABEL);
    expect(r.fidelity.verdict).toBe("unverified");
    expect(r.fidelity.reason).toBe("the model answered “Sorry, I can't”");
    expect(r.read).toBeNull();
    expect(calls).toBe(2);
    expect(r.cost).toBeCloseTo(0.008);
  });

  it("is unverified, not altered, when the model reads nothing at all", async () => {
    const r = await readAndCheck(async () => ({ output: '{"lines": []}' }), LABEL);
    expect(r.fidelity.verdict).toBe("unverified");
    expect(r.read).toEqual([]);
  });

  it("retries once and uses the second answer", async () => {
    const answers = ["nope", '{"lines": ["Miel de Châtaignier", "250 g"]}'];
    const r = await readAndCheck(async () => ({ output: answers.shift()! }), LABEL);
    expect(r.fidelity.verdict).toBe("faithful");
    expect(r.cost).toBeNull();
  });
});
