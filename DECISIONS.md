# Decisions

Why Vitrine is built the way it is. Short, and only the choices someone reading the code would question.

## The product is sacred

Image models are good at settings and bad at keeping a product as it is: fine print, accents, transparent glass. A label with one wrong letter or a wrong weight can't be posted, and for food or alcohol it can be a legal problem. So the app's job isn't "make a nice picture", it's "make a nice picture and tell you whether the product survived".

## Blind reading, then a comparison in code

The label check is two separate steps:

1. A vision model transcribes the text on the generated image **without being told what it should say**. If it were given the expected text, it would tend to echo it back and every check would pass.
2. Plain TypeScript (`src/lib/fidelity.ts`) compares that reading with the label read on the original photo.

"Blind" means blind to every word of the label, not only to the list of lines. The product's name is usually made of label words ("Rucher des Combes Chestnut Honey" contains the first line verbatim), and the description often quotes the label, so the reader gets neither. It is told only the product's category, mapped from a fixed list ("This image shows one food product as the main subject"). `READ_TEXT_PROMPT` takes nothing else, so a leak can't be added by accident, and a test checks that no word of the label or name of three products appears in it. The main product is the hero of every generated image, so locating it needs no more than that.

There is no LLM judge. A judge is one more model whose mistakes look like confident verdicts, and it can't be unit-tested. The comparison is a few hundred lines anyone can read, and `pnpm eval` measures it.

## What the comparison tolerates, and what it doesn't

Readers differ in ways labels don't, so the comparison ignores: case (small caps), line breaks (lines are matched against word windows of the whole reading), hyphen vs space, a unit glued to its number (`500ml`), decimal comma vs point.

It does not ignore:

- **Accents.** "Chataignier" for "Châtaignier" is a defect.
- **Numbers.** Any digit that differs makes the line wrong, however similar the rest: `350 g` for `250 g` is "altered", never "close".
- **Added text.** Words read on the image that match no expected line are reported ("Added on the image: “BIO”") and the verdict is at least "check".
- **Counting.** Each word read can satisfy one expected line only, so a line printed once can't stand in for two.

## Why "exact" means identical, and close is 0.75

Similarity is 1 − Levenshtein distance / length, on normalised text.

- **Exact = identical once normalised.** It used to be ≥ 0.97, on the idea that one character on a long line is more likely a reader's quirk than a real change. The mutation eval (`evals/label-check/mutations.ts`: every single edit of every position of seven labels) proved that wrong: on a 47-character line, 0.97 passed 43 one-letter edits, “Superieur” for “Supérieur” among them, while every reader quirk it generated was already absorbed by the normalisation. A tolerance on a ratio grows with the line, and a label's long lines (appellations, ingredients) are where a dropped accent matters. Quirks belong in `normalise`, where they can be named and tested; the same run added one (a trailing period, which flagged 27 intact labels).
- **Close ≥ 0.75**: a dropped accent or one swapped letter on a word of 4+ letters lands between 0.75 and 1. Below 0.75, the best match is usually another line or noise, so the line is reported missing rather than "found" with a misleading text. The sweep shows that close never decides pass or fail (from 0.6 to 0.9, the same zero defects passed, zero labels flagged); it only moves edits between *check* and *altered* (verdict = truth from 88% at 0.7 to 91% at 0.9). 0.75 keeps a short word's one-letter slip a *check* rather than condemning it.

`pnpm eval` runs both sets (results in the README) and fails if a number changes. The hand cases were written alongside the checker and the mutations are single edits of typed readings, so they measure regressions and where the rules break, not real-world accuracy. A set of real model readings would be the next step.

## A failed or empty reading is not a defect

If the vision model answers off-format twice, or the call fails, the verdict is **unverified**, shown in grey with the reason and a "Read again" button. It is never "altered": that would be a false accusation presented as a fact.

"Read again" exists only there. The reader runs with reasoning on and isn't deterministic: offering it on a defect would let anyone re-read until the defect disappears, shopping for a verdict. And if a frame is ever read twice, `mergeReadings` keeps the worse verdict; only a reading with no verdict is replaced. Each reading's cost is added to the frame's, not overwritten.

The same goes for a reading that comes back **empty**, on photos as on clip stills. A still caught mid-motion, a blurred frame or glare make a reader return nothing far more often than an image model erases a whole label, and the rare image with no label at all is obvious at a glance (and in the side-by-side view). "Unverified" is not a pass: it never earns *Kept*, is never filmed without asking, and downloads only after a warning. On a clip, an unread still doesn't count against the others ("Label exact on 4 of 5 frames. 1 frame couldn't be read.").

A **partial** reading is still compared: a line that is missing from a reading that found the rest is "altered". That includes a line the frame cuts off in a close-up, a known false alarm published in the eval: without the text's position, a cropped line and a dropped one look the same, and wrongly calling a cropped label "altered" is the cheaper mistake than passing a dropped weight.

## After the checks: what gets filmed, and who pays

`src/lib/plan.ts` decides, and is tested on its own:

- The best photo's label is exact (or it has no text): it is *Kept* and, in video mode, filmed.
- No photo passed and some couldn't be read: read those once more (about $0.005 each, against $0.18 or more for a clip) before deciding.
- The best photo only has a small defect ("check", a dropped accent): **ask**, naming it, with "Film #02 anyway" and "Develop 2 more, film the best", each priced. An earlier version filmed it and called it *Kept*, while the download button warned about the very same photo: two policies in one app. A dropped accent is a defect everywhere now, including "Turn into a clip", which names it before filming.
- Still nothing could be read: **ask**, "Film #01 anyway" with the clip's price.
- Every photo is altered: say so and offer "Develop 2 more" with its price. Never automatically: retrying until a label comes out right would spend the visitor's money on a lottery they didn't choose.

What one click does with that plan is `src/lib/batch.ts` (`runBatch`), a plain async function with the API injected and tested with a fake one. One click is one purchase: in video mode, the clip is part of what was priced on the button, so the button stays locked, saying what it is doing, until the clip is submitted or the batch stops on a question. Releasing it when the photos arrived (as an earlier version did) let a second click, natural on a button that turned blue again during "Filming…", buy a second batch and a second clip.

## The download carries the verdict

A frame that passed downloads in one click under `vitrine-01.jpg`. Any other (check, altered, not verified, not checked) has a secondary button that first shows what is wrong ("“Châtaignier” reads “Chataignier”. Download it anyway?") and saves as `vitrine-02-check.jpg`. Blocking the download would be paternalistic, since the merchant may want to retouch it; making it as easy as a clean one would contradict everything else the app says.

## Clips are checked at five instants

Video models are worst at keeping text stable over time. A clip is checked at 0, 1.25, 2.5, 3.75 and 5 s: frames are grabbed in the browser (video + canvas), uploaded, and read like photos. The result reads as a timeline ("Label exact until 2.5 s; at 3.75 s “Châtaignier” reads “Chataignier”"). Five reads cost about $0.02, next to $0.18–1.02 for the clip itself. In video mode the clip is filmed only from a photo whose label is exact (see above).

The verdict sits on the player, not only in a side panel: once checked, the clip pauses on its first faulty instant with a caption saying what the label reads there. Before that, the loupe kept looping, so the panel said “reads Chataignier” next to a frame showing the accent intact. Under the player, a bar the length of the clip is coloured between its checks; where two checks disagree the stretch between them is hatched, not coloured, because five checks say *that* the label changed in that interval, not *when*.

## Costs: one source, and real vs estimated kept apart

Prices live in `src/lib/catalog.ts` only. The image model and the vision model report their cost (`usage.cost`); the video endpoints don't, so clip costs are estimates from list prices and the session counter says how much of its total is estimated.

## No database, no accounts

One session is one product and a few tries. Everything lives in the browser tab and on fal.ai's CDN. A visitor on a public deployment brings their own fal.ai key, stored in their browser only. The server refuses image URLs that aren't on fal.ai's CDN, so a deployment with a server key can't be used to run models on arbitrary images.

## Demo mode

`pnpm dev:mock` replays the recorded run in `demo/run.json` so the app can be tried without a key. Verdicts are computed from the recorded readings by the same code as a live run.

The rule: **the demo never shows a verdict it didn't compute from a reading of that exact image**, and never reads a photo it has no recording of. The visitor's own photo, the first thing anyone tries on a public demo, used to come back as the honey jar with its five label lines; now only the example photo (uploaded under its own name by "Use the honey jar") is read, and any other gets "Demo mode replays one recorded run, so it can only read the honey jar, not your photo", with *Develop* disabled. It has readings for the shop photo, its retouched copy, and the five stills of each demo clip (the browser names each still after its clip and time, `honey-counter-push@3.75s.jpg`, and demo mode keeps that name). Any other image gets "Not verified · demo mode has no recorded reading for this image". An earlier version answered every unknown image with the photo's perfect reading, so the clip's "5/5 frames" read nothing; `e2e/` now fails if that comes back.

To show the defect paths without faking a model output, two files are retouched by hand and say so where they appear: the photo with the circumflex erased (variant #2 of each batch), and the clip with the circumflex erased from 3 s on (filmed from the first photo of a batch, `tools/retouch-clip.mjs`). Their readings, like those of the unedited clip's stills, are hand transcriptions, marked as such in `demo/run.json`. `VITRINE_MOCK_FAIL=verify`, `verify-always` and `flaky` show the failure paths.
