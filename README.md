# Vitrine

[![CI](https://github.com/sylvnco/vitrine/actions/workflows/ci.yml/badge.svg)](https://github.com/sylvnco/vitrine/actions/workflows/ci.yml)

**Phone photo in, shop-ready visual out.** Vitrine turns one phone photo of a product into a merchant-context photo (shop counter, shelf, market stall, packshot…) or a 5-second clip. Then it reads the label back on every photo, and on five frames of every clip, and tells you what changed.

![Vitrine: the example run, from phone photo to shop photo and clip, with its label check](docs/screen-example.png)

Image models are good at making a nice setting. They are bad at keeping a product exactly as it is: transparent glass, fine print, accents, weights. A label with one wrong letter can't be posted. Vitrine doesn't hide that problem; it measures it, and lets the measurement decide which photo gets kept and filmed.

## What it does

1. **Reads the product.** A vision model looks at your photo and returns the product name, a precise description, its colours and **every line of text printed on it**. You can fix or remove lines before generating.
2. **Places it in a setting.** Eight merchant settings, or your own description. Four formats (9:16, 4:5, 1:1, 16:9), 1 to 4 variants. The model gets your photo as reference plus a prompt that pins the product and its exact text.
3. **Checks the label on each photo.** A second vision call transcribes the text on the generated image **without being told what it should say**: it gets the image and the product's category (from a fixed list), never the name, description or label. The comparison is done in plain TypeScript, not by an LLM: each expected line is marked exact, close (e.g. a dropped accent), wrong (a number differs) or missing, and text the model added is listed. Each difference is shown character by character, with the rule it breaks: `Ch[â›a]taignier` *accent*, `[2›3]50 g` *digit*, `+ BIO` *added*.
4. **Keeps the best one, and never spends on a bad one.** Only a photo whose label is exact is marked *Kept*, and in video mode only such a photo is filmed without asking. A dropped accent is a defect at download time, so it is one here too: the app films nothing and asks, naming it (*“Châtaignier” reads “Chataignier”*), with “Film #02 anyway” and “Develop 2 more, film the best” priced on their buttons. One click is one purchase: the button stays locked, saying what it is doing (*Reading labels…*, *Filming #01…*), until the clip is submitted.
5. **Checks the clip over time.** Five frames (0, 1.25, 2.5, 3.75, 5 s) are grabbed in the browser and read like photos. The verdict is laid on the player: a bar the length of the clip, green or amber between its checks and hatched where the label changed between two checks (five checks can't say exactly when). Once checked, the clip pauses on the first faulty instant with a caption, *“3.75 s · “Châtaignier” reads “Chataignier””*, so the image shows what the proof says. A filmstrip of the five stills and a sentence (*“Label exact until 2.5 s; at 3.75 s …”*) sit beside it.
6. **Weighs the verdict on the download.** A frame that passed downloads in one click. Any other asks first, naming the defect (*“Châtaignier” reads “Chataignier”. Download it anyway?*), and its file name carries the verdict: `vitrine-02-check.jpg`.
7. **Shows the cost.** The button shows an estimate (images, checks and clip) before you click. Each frame shows what it cost: the API's reported cost when there is one, an estimate marked *est.* otherwise. The session total says how much of it is estimated.

![A photo whose label came back with a dropped accent (in demo mode: a hand-retouched copy, labelled as such)](docs/screen-proof.png)

![A clip checked at five instants; in demo mode, a copy of the recorded clip retouched by hand to drift from 3 s, labelled as such](docs/screen-video.png)

## The label check

```
your photo ──► vision model ──► expected lines   ["RUCHER DES COMBES", "Miel de", "Châtaignier", …]
                                     │
generated frame ──► vision model ──► read lines  ["Rucher des Combes", "Miel de Chataignier", …]
 (blind: told only "a food product")  │
                                     ▼
                       src/lib/fidelity.ts (no LLM)
     normalise → word windows, each word used once → Levenshtein similarity
       numbers must match exactly · exact = identical · close ≥ 0.75 · leftovers = added text
```

- **Case-insensitive, accent-sensitive.** A label set in small caps can be read either way; "Chataignier" for "Châtaignier" is a real defect.
- **Numbers are exact.** `350 g` for `250 g` is *wrong*, never *close*: a weight or an alcohol content is not a typo.
- **Added text is reported.** A "BIO" the model invented is listed and the verdict can't be *Label exact*.
- **Robust to how readers split lines**, hyphens, punctuation, `500ml` vs `500 ml`, `0,5` vs `0.5`.
- **A failed or empty reading is not a defect.** If the vision model answers off-format twice, the call fails, or nothing legible comes back (a blurred still, glare), the frame is *Not verified*, with the reason and a *Read again* button, never *Label altered*. On a clip, such a frame doesn't count against the others: *“Label exact on 4 of 5 frames. 1 frame couldn't be read.”*
- **No reading a defect away.** *Read again* is offered only on a frame with no verdict, and a second reading never replaces a worse one (`mergeReadings`): a non-deterministic reader asked three times would end up saying “exact”.

Why these rules and thresholds: [DECISIONS.md](DECISIONS.md).

### Measuring the checker: `pnpm eval`

Two sets, both run in CI with the unit tests, and both fail if a published number changes.

**643 generated mutations** (`evals/label-check/mutations.ts`). Seven labels; for each, every position of 18 edit types applied to a perfect reading, so the right verdict is known by construction:

| Edit | Cases | Label exact | Check | Altered |
|---|---:|---:|---:|---:|
| Reader quirks (case, merged or split lines, order, glued unit, decimal sign, hyphen, stray mark, trailing period) | 155 | **155** | 0 | 0 |
| Accent dropped · letter changed · word added | 291 | 0 | **291** | 0 |
| First letter cut by the frame | 28 | 0 | **19** | 9 |
| `O` read as `0`, `l` read as `1` | 44 | 0 | 4 | 40 |
| Digit changed · line dropped | 54 | 0 | 0 | **54** |
| Word dropped | 71 | 0 | 22 | **49** |

No defect passes and no intact label is flagged. The misses are severity only: a `0` for an `O` makes the numbers differ, so *altered*; dropping a short word (“DES”) leaves a line close enough to be *check*. Then the same cases under a grid of thresholds (defects passed as *Label exact* / intact labels flagged):

```
exact ≥    0.90    0.95    0.97    0.98    1 (identical)
         279/0   107/0    43/0     0/0     0/0     same for every close from 0.6 to 0.9
```

The sweep found a real bug: *exact* used to be ≥ 0.97, which let one changed letter through on any line over 33 characters. On the 47-character wine line, “Superieur” for “Supérieur” came back *Label exact*. *Exact* now means identical once normalised. The same run showed that a reader's trailing period (“Ardèche.”) flagged 27 intact labels; normalisation now drops punctuation outside numbers. *Close* (0.75) decides only between *check* and *altered*, never between pass and fail.

**35 hand-written cases** (`evals/label-check/cases.ts`): reader quirks, small edits, wrong content, labels cut by the frame and empty readings, judged by a person. 0 defects passed, 0 false alarms, and two known misses:

- Three typos in one long line score as *close*, so the frame is flagged *Check the label* rather than *Label altered*. It still isn't passed.
- A close-up that leaves a whole line out of frame (the weight below the edge) is called *altered*: from the reading alone, a line the frame cuts off and a line the model dropped look the same. Letters cut at the edge (`UCHER DES COMBES`) are only *close*, so that case is flagged, not condemned.

Caveat: both sets test the comparison, not the vision model. The readings are typed or generated, the hand cases were written alongside the checker, and the mutations are single edits. They guard against regressions and show where the rules break; they are not a real-world accuracy figure.

## Costs (fal.ai list prices, December 2026)

| Step | Model | Typical cost |
|---|---|---|
| Read the product | Gemini 3.8 Flash via `openrouter/router/vision` | < $0.01 |
| Photo, 2K | `google/nano-banana-3/edit` | ~$0.085 per image (measured) |
| Label check | Gemini 3.8 Flash | ~$0.0045 per photo or clip frame (measured) |
| Clip, draft | `heygen/heygen-video/image-to-video`, 768p, 5 s | ~$0.18 |
| Clip, final | `bytedance/seedance-2.6/flash/image-to-video`, 720p, 5 s, sound | ~$0.71 (4:5) to ~$1.02 (9:16) |

The example in the app is one real run: $0.27 for the reading, one photo, its check and a draft clip. Its raw outputs are in [`demo/run.json`](demo/run.json).

## What the models still get wrong

From the experiments that led to this project (product photos, recipe and fitness clips generated with the same family of models):

- Fine label text drifts: dropped accents, letters swapped, invented words. That's why the check exists.
- Counting fails: four egg yolks instead of three, too many plates on a barbell.
- Numbers and on-screen text in video are unreliable. For an explainer with exact figures, animate in code (e.g. Remotion) instead of a video model.
- Transparent glass and liquids are the hardest case. The prompt says so explicitly when the reader flags the product as transparent.

## Run it

```bash
pnpm install
cp .env.example .env.local   # add your FAL_KEY
pnpm dev                     # http://localhost:3000
pnpm test                    # unit tests + the checker eval
pnpm eval                    # the checker eval alone, with its confusion matrix
pnpm e2e                     # the demo's whole path in a browser (Playwright + axe), on its own demo server
```

**No key? Demo mode.** `pnpm dev:mock` replays the recorded example run (`demo/run.json`), with realistic delays. No key, no cost, and a *Demo* badge in the header. Verdicts are computed from recorded readings by the same code as a live run, and **demo mode never invents a reading**: it answers only for the files `demo/run.json` has a reading for (the example photo, the shop photo, its retouched copy, and the five stills of each demo clip, matched by file name). A photo of your own gets *“Demo mode replays one recorded run, so it can only read the honey jar, not your photo”*, never the honey jar's label; any other image gets *Not verified*. To show the defect paths without faking a model output, two files are retouched by hand and say so on screen in one sentence:

- variant #2 of each batch is the shop photo with the circumflex of “Châtaignier” erased;
- the clip filmed from the first photo of a batch (what video mode films) is the recorded clip with that circumflex erased from 3 s on ([`tools/retouch-clip.mjs`](tools/retouch-clip.mjs), canvas + MediaRecorder in headless Chromium). Clips filmed from any other photo get the recorded clip, unedited.

The readings of those files are hand transcriptions of the shipped images and stills, marked as such in `demo/run.json`. Add `VITRINE_MOCK_FAIL=verify` (the first reading of each frame fails, *Read again* works), `verify-always` (nothing is ever read: video mode then asks before filming) or `flaky` (status polls fail for a few seconds, the browser recovers) to see the failure paths.

**Public deploy.** Don't set `FAL_KEY` on a public deployment, or anyone can spend your balance. Visitors paste their own fal.ai key in the app; it stays in their browser (localStorage) and is sent to the server with each request as `x-fal-key`. The server only passes images hosted on fal.ai's CDN to a model.

## How it's built

- **Next.js 16** (App Router) + **TypeScript** + **Tailwind CSS 4**. One page, four route handlers, no database.
- **fal.ai** for every model call, with the key kept server-side (or the visitor's own key).
- **Queue + polling**: generations are submitted with `fal.queue.submit` and the browser polls `GET /api/jobs`, so long video jobs never hit a request timeout. Polling retries transient errors with backoff, gives up after 4 min (photo) or 8 min (clip) with the fal.ai request id, and stops when the photo is removed, asking fal.ai to cancel the queued job. Polled endpoints are allow-listed.
- **zod** at every boundary: request bodies, the vision model's JSON (lenient on the types LLMs get wrong, with one retry on an off-format answer), and the recorded demo run.
- **Image URLs allow-listed**: `/api/analyze`, `/api/verify` and `/api/jobs` only accept images on fal.ai's CDN (plus the app's own demo files in demo mode).
- **Errors a person can act on**: empty balance, rejected key, unreadable photo and HEIC on unsupported browsers each get their own message.
- **One click, one purchase** (`lib/batch.ts`, tested with a fake API): in video mode the button stays locked from the photos to the clip's submission, so a second click can't buy a second batch and clip.
- **Photos shrunk in the browser** (max 2048 px JPEG, EXIF orientation applied) before upload, for mobile data.

```
src/
  app/api/upload    photo → fal.ai storage
  app/api/analyze   photo → product + label lines
  app/api/jobs      POST submit photo/clip · GET status/result · DELETE cancel
  app/api/verify    frame → blind reading → fidelity verdict
  app/api/open-folder  local runs only: opens the Downloads folder
  lib/catalog.ts    settings, formats, camera moves, models, prices, estimates
  lib/fidelity.ts   the label comparison
  lib/diff.ts       character diff of a line, and the rule each difference breaks
  lib/reading.ts    parsing the vision model's reading, retry, "unverified"
  lib/timeline.ts   clip checks over time
  lib/plan.ts       after the checks: film, read again, ask, or offer more
  lib/batch.ts      one click: develop, read, plan, film; the button's lock
  lib/export.ts     download name and warning, from the verdict
  lib/poll.ts       polling with retry, timeout, abort
  lib/urls.ts       image URL allow-list
  lib/prompts.ts    prompts; the blind reading prompt
  lib/example.ts    the recorded run (demo/run.json), verdicts computed
  lib/mock.ts       demo mode
  components/       Studio + useStudio, useChecks (state), SetPanel, ProductInput, ContactSheet,
                    Loupe, ClipTrack, ProofList, Filmstrip, AnimatePanel, ExampleBoard
evals/label-check/  hand-labelled cases and generated mutations, `pnpm eval`
e2e/                the demo path in a browser, `pnpm e2e`
tools/              retouch-clip.mjs (the demo's drifting clip), capture.mjs (screenshots)
```

Tests cover the comparison and its diff, the blind prompt (no word of the label may appear in it), the reading parser, merging two readings, what to do after the checks and what one click buys (`runBatch` with a fake API: no clip from a batch of defects, one re-read per unread photo, nothing filmed after an abort, the lock), the download rule, polling, cost estimates and button labels, the clip timeline and its bar, demo mode and the routes' validation (`pnpm test`). `pnpm e2e` runs the demo in a browser and fails on a wrong verdict, a second clip from a double click, a clip not paused on its defect, a visitor's photo read as honey, a console error or a serious axe violation. CI runs both, the e2e in Google Chrome (the clip check decodes H.264, a proprietary codec Playwright's own Chromium build may not ship).

## Limits

- One product per photo. Multi-product scenes aren't handled.
- The label check covers text, not shape or colour. A frame can pass the check and still alter the product's shape; the loupe shows it side by side with your photo, uncropped, for that.
- The check is as good as the vision model's reading. A blurry frame can be flagged when the label is in fact correct; one where nothing is legible gets no verdict.
- A line the frame cuts off entirely reads as missing, so *altered* (see the eval above). Telling framing from a dropped line would need the text's position, which this checker doesn't use.
- Clips are checked at five instants, not every frame. Checking a clip needs its file to allow cross-origin reads; if the browser can't read frames, the clip says it wasn't checked.
- The example product (a honey jar) is synthetic, made for the demo. Its outputs and costs are real; the readings of its generated photo and of the clip's five stills were not kept from the run and are hand transcriptions (see `demo/run.json`).

## License

MIT
