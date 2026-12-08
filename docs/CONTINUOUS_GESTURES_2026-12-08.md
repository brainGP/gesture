# Once per sign, then continue directly to the next sign

## Before / Action / After

Before: v4 could automatically append isolated signs, but recognition still depended on a quiet endpoint. A new deterministic test performed two complete dynamic signs back-to-back with no hold or hand release: both expected words were missing. Two consecutive cycles of the same sign also failed. Source review confirmed that endpoint probes required quiet hands and that the next sign could become part of the unfinished first capture.

Action: keep MediaPipe, personal samples, the recognition worker and existing DTW features. Add a bounded continuous gesture spotter ahead of the existing stable-preview path. It finds high-confidence complete patterns within the stream and consumes their boundaries while retaining the beginning of the next movement.

After: one execution of each learned movement can produce a word while the user continues to the next movement. No confirmation, repeat request, fixed pause or hand withdrawal is required for the new spotting path. A held pose does not repeatedly emit. The existing stable/provisional path remains available for static and less decisive input.

## Current implementation

Profile version: **personal-image-dtw-v5-continuous**. Saved v1/v2/v3 recordings and their compression formats are unchanged; dictionaries are rebuilt in the browser worker.

`lib/signs/gesture-spotter.js` exports `createGestureSpotter`:

- Retain at most 180 observations / 5.9 seconds. Invalid tracking clears the candidate stream; a >350ms source gap cannot join unrelated halves.
- Check approximately every 64ms of source time when enough observations exist. At 30Hz this typically means every two frames.
- Consider the newest endpoint and the previous two endpoints. This short lookback allows a match to end just before the next sign has already begun.
- Consider the unconsumed stream, recent hand-configuration boundaries and 600/1000/1600ms suffixes. This removes preceding travel/unknown input without storing an unbounded video history.
- Require ten observations and at least 280ms per candidate window. Do not require quiet hands for a completed dynamic pattern.
- Use stricter spotting gates: DTW distance <=.12, competing-label margin >=.1, matching start/end configurations, >=90% expected excursion/range, and bounded extra-axis movement. Static retrospective matches additionally need an observed departure after their endpoint.
- Cheaply test whether any template can satisfy full-pattern geometry before expensive ranking. Rank with the **whole original dictionary** so a candidate filter cannot hide another label or an ambiguous shared prefix.
- Consume only through the matched endpoint and retain newer frames. Retain only three context frames while an already-emitted pose is held, avoiding both stale retrospective duplicates and unnecessary buffering.
- Rearm after meaningful observed movement or a deliberate hand release; a genuine second dynamic execution can emit the same word again.

`lib/signs/recognition.js` now supports `recognizePreparedSequence` so a window is not preprocessed twice. Its optional weak frame-description cache shares raw geometric extraction across overlapping windows. Each window clones the mutable feature arrays before smoothing/normalizing; tests verify exact cached/uncached equivalence, aspect changes and unchanged source landmarks. The cache is local to the worker and cannot persist personal samples.

`lib/signs/live-recognizer.js` runs spotting before quiet matching, replays unconsumed frames into the fallback session, and shares consumption/deduplication state with regular automatic/manual recognition. Late candidates must also pass whole-motion geometry; simply holding an unfinished movement still cannot make it a completed word.

The Conversation help/intro now describes doing each sign once and continuing. It no longer instructs users to hold the end pose or remove hands between every word. No layout rebuild, dependency, backend-frame upload, model replacement or database mutation occurred in this phase.

## Actual validation

Environment: Apple M2 / macOS arm64, Node **24.23.0**, temporary Mongo replica sets for unrelated regressions, Chromium **159.0.8154.6**, isolated Vercel production build. Camera landmarks, canvas video and accounts in browser checks are fixtures; the recognition worker itself is real.

- Before fix: two new nonstop-stream tests failed (expected ordered words, observed no words).
- Final full suite: **115 passed, 0 failed, 0 skipped**, about **41.1 seconds**.
- Production Vercel build and generated realtime routing check passed.
- New mobile continuous browser passed: first word at detector frame **30**, while the second gesture was starting; second word at frame **61**. Observed wall times were **982.1ms** and **2001.4ms** from first fixture detection. Both words remained exactly once as the camera continued unrelated movement for another 1.2 seconds. No holds, confirmation clicks or tracking release were inserted; camera stop released all tracks and mobile layout had no overflow/runtime error.
- Existing Conversation browser suite passed: auth/permission retry, worker/provisional output, unknown/ambiguous rejection, visible pose transitions, repeat suppression, edit/undo/send, MN/English, phone presentation, online room/reply/leave, pause/track end, clear/logout. Its static provisional/stable DOM timings were **251.3/367.5ms** in that run.

New tests cover two different signs in order, the same sign twice, two hands, faster/slower execution, unknown/inter-sign movement, held poses, competing identical labels, interrupted halves, incomplete movement followed by a hold, immutable feature caching, successive static poses and leaving a long held pose without duplicating it. An old test was updated to permit immediate high-confidence dynamic commit without first showing a provisional word; stable-pose provisional tests remain.

Initial implementation tests exposed missed endpoints at faster execution and after unknown input. Dense recent endpoint checks and hand-configuration start candidates fixed those failures without lowering rejection thresholds. A separate regression prevents retrospective duplication when leaving a long-held pose. No final test is failing.

## Reproducible stream benchmark

`scripts/measure-continuous-recognition.mjs` feeds two one-second movements with no intervening hold. The previous v4 engine was retained only in a temporary local source snapshot for comparison.

| Fixture | v4 | v5 |
| --- | --- | --- |
| Two distinguishable learned labels | No words | first at 966.7ms, next at 2000ms of sensor time |
| Observation CPU, 2 labels / 3 templates | p95 .92ms, total 7.79ms | p95 1.31ms, total 23.71ms over 62 observations |
| 50 deliberately near-duplicate labels / 51 templates | No words | No forced guesses; p95 3.33ms, max 9.10ms, total 60.10ms |

The new work costs more CPU than waiting without recognizing anything. These are small synthetic runs, not production speed/accuracy percentages or physical phone latency. The 10/25/50-label cases deliberately stress ambiguity and are not an accuracy dataset; the benchmark uses one saved sample per label, not the maximum 500-template dictionary. Large dictionaries, device power/FPS and natural coarticulation still need measurement.

Commands: `node --test`; `node scripts/measure-continuous-recognition.mjs`; `node scripts/check-continuous-browser.mjs` with external Playwright; existing `scripts/check-conversation-browser.mjs`; isolated production build as documented in deploy/VERCEL.md. Local evidence: `/tmp/handplay-continuous-before.log`, `/tmp/handplay-continuous-tests.log`, `/tmp/handplay-continuous-baseline.log`, `/tmp/handplay-continuous-measure.log`, `/tmp/handplay-continuous-continuous-browser.log`, `/tmp/handplay-continuous-regression-browser.log`, `/tmp/handplay-continuous-mobile.png`.

## Practical limits and deployment

This recognizes the user's saved patterns, not arbitrary untrained sign language. The complete distinguishing movement still needs to be visible. Similar prefixes, signs distinguished by repetition counts, occlusion, abrupt hand identity changes, very short gestures and complex transitions can remain ambiguous; thresholds are not calibrated accuracy probabilities. No physical-camera precision/recall or accuracy percentage is claimed. Capture clear complete examples in Learn and validate with separate once-per-sign attempts.

The changes are local; the user will push/redeploy. Include the new spotter module with the worker/recognizer changes, then reload Conversation to rebuild the private dictionary. No samples need deletion for this code update. The earlier explicitly requested reset is a separate completed operation and was not repeated here.

Rollback: revert the continuous spotter integration, recognition helper/version changes and updated help text together; existing sample formats stay readable. Restore the old isolated-sign behavior if device validation exposes unacceptable false positives or CPU cost.

## Research context

[Model-based segmentation and recognition of dynamic gestures in continuous video streams](https://www.sciencedirect.com/science/article/pii/S0031320310005807) discusses the boundary problem when gestures have no obvious pauses. [Online Dynamic Hand Gesture Recognition including Efficiency Analysis](https://portal.fis.tum.de/en/publications/online-dynamic-hand-gesture-recognition-including-efficiency-anal/) highlights boundary detection, once-only activation and resource constraints. These motivate testing segmentation/duplication together; this implementation reuses the project's existing landmark/DTW architecture and does not claim to reproduce those papers or their accuracy results.
