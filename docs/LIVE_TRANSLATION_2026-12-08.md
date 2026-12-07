# Faster live motion → text and explicit gesture reset

## Before / Action / After

Before: the existing worker already matched personal landmark templates and verified repeated cycles. Early probes began after 360ms, at least ten frames and 180ms quiet, ran at 120ms intervals, and required another 120ms of agreement before returning text. The first valid prediction stayed invisible while evidence accumulated. The camera polled via animation frames and used UI callback time for cadence and sign timing.

Action: reuse MediaPipe, the recognition worker, geometric features, DTW, personal dictionaries and transcript reducer. Start early checks sooner; expose a provisional full-pattern prediction before automatic stable insertion. Align camera work/timestamps with source video frames. Retain conservative rejection and resource cleanup.

After: a provisional word appears with a dotted underline; stable evidence adds it to the editable sentence automatically, without a confirmation button. Pause, missing hands, resumed movement, clearing and account changes discard provisional state. Only committed sentence text can be sent or presented to another person.

This is still recognition of the user's saved isolated gestures/phrases. It is not a pretrained general sign-language translator or a grammar/lip/facial-expression model. A completed distinguishing movement must be observed before confidently committing its word.

## Current recognition contract

- Recognition profile version: **personal-image-dtw-v4-live**. Saved sample schemas v1/v2/v3 and compression formats are unchanged; profiles are rebuilt locally.
- Probe readiness: >=240ms observed, >=8 frames, >=100ms quiet, >=80ms since the previous probe.
- Provisional output requires the same full-motion/endpoint and competing-label checks as early recognition. Incomplete paths and ambiguous shared prefixes cannot become provisional guesses.
- Commit: >=2 agreeing predictions spanning >=80ms; `session.finish()` must succeed with the existing **ten-frame minimum**. This additional check prevents low-FPS cameras from emitting a word before the session can enter its duplicate-suppression state.
- Early distance/margin remain **.22/.075**, final distance/margin **.3/.055**. These are uncalibrated geometric distances, not accuracy probabilities.
- Resumed motion resets pending evidence immediately. Tracking interruption, held-pose suppression, rearming from a sustained different pose, and manual finish remain supported.
- Conservative unmatched/uncertain fallback remains >=1200ms plus >=650ms quiet, or the 4900ms cap. A faster-looking wrong word is not substituted for an uncertain result.
- DTW may prune a later template of a label using that label's already-known best distance. This cannot remove a better alternative label or change its margin; an exhaustive-distance test verifies the candidate distances/margins. No approximate label shortlist was added.

## Camera scheduling and UI

`startVideoFrameLoop` uses requestVideoFrameCallback when available and falls back to requestAnimationFrame. It schedules one next callback, supports stopping inside a callback, and cancels the corresponding API on teardown. Conversation checks new source timestamps at approximately 30Hz, then calls the existing MediaPipe model. Camera frame media timestamps now drive gesture timing, while detector timing and recognition worker round-trip use actual performance.now measurements.

MediaPipe detection still runs synchronously on the main thread. The dictionary/matching worker is retained, with at most one frame in flight and the latest waiting frame. No new GPU model, video upload or raw-video storage was added. This change does not claim an increase in MediaPipe inference FPS; decoded/dropped video-frame metrics are exposed where the browser supplies them.

Provisional words are session-only UI state. Unknown/quality/ambiguous outcomes never append a guessed word. Their pending text is cleared on the next evaluated result or immediately when tracking/movement invalidates it. Confirmed words still support edit, undo, clear, typed replies, language switching and online conversation.

## Explicit database operation

The user explicitly requested deleting current gesture/sign data while retaining users. The existing maintenance helper was inspected and used; no database/collection drop was performed.

Actual configured Atlas result on 2026-12-08:

```json
{"collection":"signcontributions","before":{"private":6},"deleted":6,"remaining":0,"dryRun":false,"usersBefore":3,"usersAfter":3}
```

This removed the six sign documents, including their embedded landmark samples. No label, email, URI or password was printed. Account documents, balances, sessions and game collections were outside the deletion operation. No hidden backup of deleted personal gestures was created. The source reset snapshots IDs so recordings created after that snapshot are preserved; it is not a continuous wipe. Do not rerun apply merely to verify this task.

`scripts/reset-learn-data.mjs` now includes before/after account counts in its safe summary. Temporary-Mongo reset tests verify all protected collections and preservation of a new recording arriving after the snapshot. Code rollback cannot restore the deleted six records; this was the user's requested fresh start.

Open browser workers may retain their already-loaded old dictionary until refresh. Reload Learn/Conversation once and create new samples. Code improvements require the user's normal push/redeploy; the database reset itself has already happened.

## Files and functions changed in this phase

| File | Change |
| --- | --- |
| lib/signs/live-session.js | Earlier endpoint probe timing; existing finish/fallback contracts retained |
| lib/signs/live-recognizer.js | Provisional result, preview invalidation, stable evidence, successful finish guard |
| lib/signs/recognition.js | Profile version v4, exact same-label DTW upper bound |
| lib/signs/video-loop.js | New independently testable video-frame scheduler |
| components/use-conversation-camera.js | Source frame cadence/time, scheduler cancellation, playback metrics |
| app/conversation/conversation-client.jsx | Pending word UI, clearing and committed-only actions |
| app/conversation/conversation.css | Green dotted provisional text matching the existing design |
| scripts/check-conversation-browser.mjs | Observe preview before commit, assert empty committed text during preview |
| scripts/measure-live-recognition.mjs | Report provisional and stable sensor-time boundaries separately |
| scripts/reset-learn-data.mjs | Safe before/after user counts |
| tests/sign-live-speed.test.js | Updated faster timing expectations; interrupt before the new commit boundary |
| tests/sign-streaming.test.js | Nine tests covering provisional lifecycle, low FPS, invalid cases, exact bounds and scheduler cleanup |

The existing uncommitted account-readiness/cache/metadata work was preserved. No commit, push or deployment was made.

## Actual validation and measurements

Environment: macOS arm64 / Apple M2, Node **24.23.0**; temporary local Mongo replica sets; isolated Vercel CLI production build; Chromium **159.0.8154.6** with fixture camera/tracker and real recognition worker. Atlas was used only for the explicit reset, not to claim real-world recognition accuracy.

Full regression: **105 passed, 0 failed, 0 skipped**, about 36.1 seconds. Isolated production build passed, generated realtime routing check passed, and final Conversation browser suite passed. Browser coverage includes permission denial/retry, provisional-to-stable text, unknown/ambiguous rejection, held/visible-pose/repeat behavior, undo/edit/send, MN/English, phone presentation, online create/join/reply/leave, pause/track end, clear/logout and mobile overflow.

The first focused run exposed timing tests tied to the old 450ms lower bound and an interruption occurring after the new earlier commit. Those assertions were updated to test the intended faster boundary and to interrupt before commit. Additional tests caught and prevent a low-FPS finish/duplicate risk. Resumed-motion invalidation was added and tested before the final full run. No failing test remains.

### Deterministic 30Hz landmark sensor timeline

| Fixture | Before committed | Now provisional | Now committed |
| --- | ---: | ---: | ---: |
| Static pose | 500ms | 266.7ms | 366.7ms |
| Complete one-second wave | 1320ms | 1120ms | 1200ms |
| One cycle matched against repeated Learn take | 1320ms | 1120ms | 1200ms |

These are timestamps in deterministic landmark fixtures, not photon-to-text phone latency, detection FPS or recognition accuracy. The browser first-detection-to-DOM runs separately observed **319.7/435.2ms** provisional/committed, then **252.0/369.1ms** in the final run. Their variation is retained; neither establishes real webcam speed.

### Completed-match CPU check

Same high-rate synthetic benchmark, 10/25/50 labels ×5 templates, ten retained timings after warmup:

| Labels | Before p50/p95 ms | After p50/p95 ms |
| --- | ---: | ---: |
| 10 | 8.42 / 9.51 | 8.64 / 9.15 |
| 25 | 16.58 / 17.16 | 16.49 / 16.84 |
| 50 | 31.04 / 32.36 | 31.82 / 34.81 |

This run shows no universal matching-CPU improvement; 50-label p95 increased. Faster perceived output comes from earlier validated probing and provisional display, with source-frame scheduling avoiding unnecessary stale-frame polling. More frequent probes can consume more worker CPU; real phone power/FPS and large-dictionary behavior remain to be measured.

Commands: `node --test`, `node scripts/measure-live-recognition.mjs`, `node scripts/measure-sign-recognition.mjs --high-rate`, `node scripts/check-conversation-browser.mjs` with external Playwright, and the existing isolated Vercel build procedure. Local logs: `/tmp/handplay-streaming-tests.log`, `/tmp/handplay-streaming-browser-final.log`, `/tmp/handplay-motion-before.log`, `/tmp/handplay-motion-after.log`, `/tmp/handplay-motion-cpu-before.log`, `/tmp/handplay-motion-cpu-after.log`.

## Remaining limits and next useful accuracy work

Capture 2–3 independent natural repetitions per word, with the whole hand visible, consistent start/end, and some guided angle/distance variation; reserve separate attempts for validation. Similar signs, hand identity swaps, occlusion, low FPS and words differing only in a later motion need more evidence. No held-out physical-camera precision/recall or accuracy percentage is available after this fresh reset.

A future incremental sequence matcher or a dedicated detection worker may help larger dictionaries or slow devices, but needs device measurements and ambiguity tests. This phase does not add them without evidence. Current meaningful latency cannot be reduced below observing the distinguishing movement.

## References and technical choice

- [Google: Hand Landmarker web/video API](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web) — retain the existing on-device landmark detector and monotonic model timestamps.
- [MDN: requestVideoFrameCallback](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback) — schedule from presented camera frames, with a compatibility fallback.

The project already has personalized geometric/DTW recognition. Replacing it with a global ML model after deleting the user's training data would not make their arbitrary labels immediately recognizable. This change improves the existing measured path and preserves unknown rejection.
