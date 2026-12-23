---
name: Vitrine
mode: operate
---

# Design

A photographer's proofing table. The generated images lead; the interface is the grey card they are laid on, and every frame carries its proof (label check, cost).

## Colour (Restrained: neutrals + one accent)

| Token | Value | Role |
|---|---|---|
| `ground` | `#e6e5e0` | Page ground, a lightened grey card |
| `ground-deep` | `#d9d8d2` | Loupe well, developing frames, hover on ground |
| `print` | `#fcfcfa` | Panels and print cards |
| `ink` | `#161615` | Text, secondary dark buttons |
| `ink-soft` | `#4d4d48` | Secondary text, diagrams |
| `ink-faint` | `#5c5c56` | Hints, metadata (≥ 4.5:1 on print, ground and ground-deep; axe checks it in `e2e/`) |
| `hair` / `hair-strong` | `#d3d2cb` / `#b9b8b0` | Borders |
| `accent` | `#2d3bb8` | Primary action, selection, the product block in diagrams |
| `accent-tint` | `#e8eafb` | Selected option background |
| `exact` / `check` / `altered` | `#2f7a3b` / `#8f5d0b` / `#b42318` | Label verdicts, each with a `-tint` background |

Accent is never decoration: it marks what is chosen, what to press, or the frame Vitrine keeps. Verdict colours appear only on label proofs. "Not verified" and "No text to check" are neutral (`ground` + `ink-soft`): no colour means no verdict.

## Type

- Geist for all UI. Sizes: 11, 12, 12.5, 13, 14, 15 (section headings, semibold, -0.01em), 17 (wordmark, dialog title), 20 (loupe title), 28–34 (example headline, -0.03em).
- Geist Mono only for measurements: frame numbers (`#01`), costs, ratios, timings. Always `tabular-nums`.

## Components

- **Print card**: `print` background, 8 px radius, `shadow-print` (1 px + soft 18 px offset), 6 px inner padding, caption row with name left and mono measurement right.
- **Option tile** (settings, formats, motions, quality): hairline border; selected = accent border + 1 px accent ring + `accent-tint`. Radio semantics (`role="radio"`, `aria-checked`).
- **Set diagrams**: 160×112 line drawings, 1.25 stroke, round caps, `currentColor`; the product is always a small accent block with a white label band. Background detail at 0.35–0.6 opacity.
- **Proof list**: verdict header band in the verdict tint, one row per expected line with a filled status dot (`role="img"` with its status as label); non-exact rows show what was read in mono as a character diff: same characters plain, each difference in a small pill of the verdict tint (struck label character › read character, bold), followed by a rule chip (`accent`, `digit · must match`, `letter`) in the same tint. Screen readers get the plain reading instead. A `+` row in `check` lists text the model added, with an `added` chip. Unverified: neutral band, one sentence on why, and a "Read again" button with its mono cost; no other verdict has that button. A verdict that took more than one reading says so in its header (`5/5 lines · read 2×`).
- **Clip bar** (under the player): a 6 px rounded bar the clip's length, filled per stretch between two checks: `exact` green, `check` amber, `altered` red, hatched amber on green where two checks disagree ("changed between checks"), `hair-strong` grey next to an unread check. A 10 px verdict dot with a print ring sits on each checked instant; a 2 px ink playhead runs along it (250 ms linear, off under reduced motion). Below, in 11.5 px: "Paused at 3.75 s" in mono with an accent "Play" text button, or the running time; a legend of the tones present. Clicking the bar pauses on the nearest checked instant.
- **Clip caption**: while the clip is paused on a checked instant, a print card at the top left of the image (12.5 px, verdict dot, `shadow-print`) says what the label is there: "3.75 s · “Châtaignier” reads “Chataignier”".
- **Filmstrip** (clips): the proof band, then five 4:5 stills in a row, each a button with its time in mono below and a 16 px verdict dot on its corner. The pinned still (accent ring, its proof list underneath) is the one the clip is paused on, otherwise the first with a defect. Pointing at (or focusing) another still previews its proof; clicking pauses the clip there. One plain sentence under the strip says when the label drifts.
- **Turn into a clip**: an inline panel (camera move, quality with mono prices). If the photo's label isn't exact, a note in the verdict tint names the defect ("On this photo, “Châtaignier” reads “Chataignier”…") and the button becomes a hairline "Film it anyway" in that tone.
- **Download**: a frame that passed gets the dark primary button. Any other gets a secondary (hairline) "Download photo…" that opens an inline confirmation: the defect in one sentence, the file name in mono (`vitrine-02-check.jpg`), "Download anyway" (dark) and "Cancel" (focused, so Enter twice can't download a defect).
- **Panel notice**: errors in the `altered` tint (`role="alert"`); decisions left to the visitor (nothing passed, a defect to accept, nothing could be read) in a neutral hairline box (`role="status"`) with one or two full-width secondary buttons ("Film #02 anyway", "Develop 2 more, film the best"), action left and mono price right.
- **Kept badge**: small accent label with a star on the best frame of a batch, only if its label is exact, on the thumbnail and in the loupe header.
- **Developing frame**: the visitor's photo (or the still being filmed) at 20 % opacity, blurred and grey under the grain, a print-coloured caption card (state, scene, elapsed vs usual time), and a 2 px accent progress line at the bottom, capped at 95 %.
- **Compare**: a segmented control under the loupe switches between the frame and a side-by-side view, both images uncropped (`object-contain`) in boxes of the frame's ratio.
- **Demo badge**: hairline pill next to the wordmark ("Demo · replays a recorded run, nothing is billed").
- **Demo drop zone**: in demo mode "Use the honey jar" is the dark primary and "Choose a photo" the hairline secondary, with one line under them: it can read the honey jar, not your own photo. A photo of one's own shows "Not read: demo mode", that sentence, and a small dark "Use the honey jar" in the product card, neutral (not the error tint): nothing went wrong.
- **Primary button**: accent, 48 px tall in the panel footer, action on the left, mono cost estimate on the right. While the click's purchase is in progress it is disabled and says where it is: "Developing…", "Reading labels…", "Filming #01…".
- **Header on mobile**: the session cost stays, compact (`$0.27`, mono); "Session" and the fal key's label become screen-reader text.

## Motion

- `vt-scan`: a scan line passes down the product photo while it is read.
- `vt-grain` + `vt-develop`: developing frames show drifting grain, then the image comes up from blurred, desaturated and bright to sharp (1.1 s, expo-out). Used once per frame.
- `vt-arrive`: label lines and proof rows arrive staggered (60–70 ms).
- `vt-playhead`: the clip bar's playhead glides between the video's time updates (250 ms linear).
- Controls: 200 ms colour/shadow transitions. All keyframes and the playhead's glide are disabled under `prefers-reduced-motion`.

## Layout

- Desktop: sticky 56 px header; 420 px set panel (scrolls on its own, action bar pinned at its bottom); contact sheet fills the rest (loupe + 320 px side column, then the thumbnail grid).
- Mobile (< 1024 px): one column, set panel first, opened by a compact example strip (phone photo → shop photo thumbnails, "Label exact 5/5" chip, link to the full example) so the proof is in the first screen; the example's three prints sit in one row of three; starting a generation scrolls to the sheet.

## Product name

The name read from the photo is an auto-height textarea (one line per line it needs, Enter does nothing), so a long name is never cut off.

## Focus

Every control shows a 2 px accent outline on `:focus-visible` (global rule). Inputs don't remove it.
