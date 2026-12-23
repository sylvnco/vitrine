import { describe, expect, it } from "vitest";
import { checkFidelity, mergeReadings, unverified, type Fidelity } from "./fidelity";

type Reading = { fidelity: Fidelity; read: string[] | null };
const LABEL = ["Miel de", "Châtaignier", "250 g"];
const reading = (read: string[]): Reading => ({ fidelity: checkFidelity(LABEL, read), read });
const exact = reading(["Miel de Châtaignier", "250 g"]);
const accent = reading(["Miel de Chataignier", "250 g"]);
const altered = reading(["Miel de Châtaignier", "350 g"]);
const unread: Reading = { fidelity: unverified("the model answered “Sorry”"), read: null };

describe("mergeReadings: a second reading can't erase a defect", () => {
  it("keeps the defect when a re-read comes back exact", () => {
    expect(mergeReadings(accent, exact)).toBe(accent);
  });

  it("keeps the defect found by the second reading", () => {
    expect(mergeReadings(exact, accent)).toBe(accent);
  });

  it("keeps the worse of two defects", () => {
    expect(mergeReadings(altered, accent)).toBe(altered);
    expect(mergeReadings(accent, altered)).toBe(altered);
  });

  it("replaces a reading that had no verdict", () => {
    expect(mergeReadings(unread, exact)).toBe(exact);
    expect(mergeReadings(undefined, accent)).toBe(accent);
  });

  it("never lets a failed re-read hide a verdict", () => {
    expect(mergeReadings(exact, unread)).toBe(exact);
    expect(mergeReadings(accent, unread)).toBe(accent);
  });
});
