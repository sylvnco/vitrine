import { describe, expect, it } from "vitest";
import { exportPlan } from "./export";
import { checkFidelity, unverified } from "./fidelity";
import { checkTimes } from "./timeline";

const LABEL = ["Miel de", "Châtaignier", "250 g"];
const exact = checkFidelity(LABEL, ["Miel de Châtaignier", "250 g"]);
const accent = checkFidelity(LABEL, ["Miel de Chataignier", "250 g"]);
const weight = checkFidelity(LABEL, ["Miel de Châtaignier", "350 g"]);

describe("exportPlan", () => {
  it("downloads an exact photo straight away, under a plain name", () => {
    expect(exportPlan({ no: 1, kind: "photo", fidelity: exact })).toEqual({
      filename: "vitrine-01.jpg",
      verdict: "faithful",
      warning: null,
    });
  });

  it("names the defect before downloading a photo that didn't pass, and tags the file", () => {
    expect(exportPlan({ no: 2, kind: "photo", fidelity: accent })).toEqual({
      filename: "vitrine-02-check.jpg",
      verdict: "check",
      warning: "“Châtaignier” reads “Chataignier”.",
    });
    expect(exportPlan({ no: 3, kind: "photo", fidelity: weight })).toMatchObject({
      filename: "vitrine-03-altered.jpg",
      warning: "“250 g” reads “350 g”.",
    });
  });

  it("warns on an unread or unchecked photo too", () => {
    expect(exportPlan({ no: 4, kind: "photo", fidelity: unverified() })).toMatchObject({
      filename: "vitrine-04-unverified.jpg",
      warning: "The label on this photo couldn't be read, so it isn't verified.",
    });
    expect(exportPlan({ no: 5, kind: "photo" })).toMatchObject({ filename: "vitrine-05-unchecked.jpg", verdict: null });
  });

  it("applies the same rule to a clip, citing when the label drifts", () => {
    const timeline = checkTimes().map((t, i) => ({ t, fidelity: i < 3 ? exact : accent }));
    expect(exportPlan({ no: 6, kind: "video", timeline })).toEqual({
      filename: "vitrine-06-check.mp4",
      verdict: "check",
      warning: "Label exact until 2.5 s; at 3.75 s “Châtaignier” reads “Chataignier”.",
    });
    const clean = checkTimes().map((t) => ({ t, fidelity: exact }));
    expect(exportPlan({ no: 7, kind: "video", timeline: clean })).toMatchObject({ filename: "vitrine-07.mp4", warning: null });
  });
});
