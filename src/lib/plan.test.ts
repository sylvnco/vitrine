import { describe, expect, it } from "vitest";
import { checkFidelity, unverified } from "./fidelity";
import { planAfterChecks } from "./plan";

const LABEL = ["Miel de", "Châtaignier", "250 g"];
const exact = checkFidelity(LABEL, ["Miel de Châtaignier", "250 g"]);
const accent = checkFidelity(LABEL, ["Miel de Chataignier", "250 g"]);
const altered = checkFidelity(LABEL, ["Miel de Châtaignier", "350 g"]);
const unread = unverified("the model answered “Sorry”");

const batch = (...fs: (typeof exact | undefined)[]) => fs.map((fidelity, i) => ({ item: `#0${i + 1}`, fidelity }));

describe("planAfterChecks", () => {
  it("films the best photo and keeps it when the batch has several", () => {
    expect(planAfterChecks(batch(accent, exact), { rereadDone: false })).toMatchObject({
      action: "film",
      best: "#02",
      kept: "#02",
      reread: [],
    });
  });

  it("doesn't call a single photo Kept", () => {
    expect(planAfterChecks(batch(exact), { rereadDone: false })).toMatchObject({ action: "film", best: "#01", kept: null });
  });

  it("asks before filming a photo with a small defect, naming it, and keeps none", () => {
    for (const b of [batch(accent), batch(accent, accent)]) {
      const plan = planAfterChecks(b, { rereadDone: false });
      expect(plan).toMatchObject({ action: "ask", why: "defect", best: "#01", kept: null });
      expect(plan.bestFidelity).toBe(accent);
    }
  });

  it("never films an altered photo: offers more instead", () => {
    const plan = planAfterChecks(batch(altered, altered), { rereadDone: false });
    expect(plan.action).toBe("offer-more");
    expect(plan.kept).toBeNull();
  });

  it("never films an unverified photo without asking: reads again first, then asks", () => {
    const first = planAfterChecks(batch(unread, altered, unread), { rereadDone: false });
    expect(first).toMatchObject({ action: "reread", reread: ["#01", "#03"], kept: null });
    const after = planAfterChecks(batch(unread, altered, unread), { rereadDone: true });
    expect(after).toMatchObject({ action: "ask", why: "unread", best: "#01", kept: null });
  });

  it("reads the unread photos again before settling for one with a defect", () => {
    expect(planAfterChecks(batch(unread, accent), { rereadDone: false })).toMatchObject({ action: "reread", reread: ["#01"] });
    expect(planAfterChecks(batch(unread, accent), { rereadDone: true })).toMatchObject({ action: "ask", why: "defect", best: "#02" });
  });

  it("treats a photo whose check never ran as unverified", () => {
    expect(planAfterChecks(batch(undefined), { rereadDone: true })).toMatchObject({ action: "ask", why: "unread" });
  });

  it("prefers a verified pass over an unread photo", () => {
    expect(planAfterChecks(batch(unread, exact), { rereadDone: false })).toMatchObject({ action: "film", best: "#02" });
  });

  it("offers more when no photo came back at all", () => {
    expect(planAfterChecks([], { rereadDone: false })).toEqual({ action: "offer-more", best: null, kept: null, reread: [] });
  });

  it("films and keeps only an exact label, whatever the batch", () => {
    const all = [exact, accent, altered, unread, undefined];
    for (const a of all)
      for (const b of all)
        for (const rereadDone of [false, true]) {
          const plan = planAfterChecks(batch(a, b), { rereadDone });
          for (const chosen of [plan.action === "film" ? plan.best : null, plan.kept]) {
            if (chosen == null) continue;
            const f = [a, b][Number(chosen.slice(-1)) - 1];
            expect(f?.verdict).toBe("faithful");
          }
        }
  });
});
