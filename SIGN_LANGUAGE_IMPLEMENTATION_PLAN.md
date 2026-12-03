# Implementation plan — Phase 1 approved; later phases require approval

User approved Phase 1 capture quality, versioned samples and performance instrumentation. No other phase is authorized. Phase 0 changed Markdown only. Keep the existing games, wallet, reviewed lessons and unfinished user changes intact. Each phase ends with an evidence record in this plan: changed files/functions, observed Before/After, actions, actual tests, unresolved risks and rollback checkpoint. Keep contracts in DESIGN and architecture facts in PROJECT_ARCHITECTURE; do not create repeated parallel specs.

## Phase 0 — audit (completed)

**Before:** README described the community foundation; no architecture/audit/design/plan/decision set existed. **Action:** inspect relevant source, compare documentation, research primary references, run existing focused tests. **After:** five requested linked documents, present behavior explicitly separated from proposed work.

Actual validation: `node --test tests/sign-contributions.test.js tests/hand-recognition.test.js` passed 11/11 on 2026-12-03. No source files were modified or removed; no camera, production DB, email send, dependency install or build performed in this phase. Local Markdown links and balanced code fences passed for README and all five deliverables; `git diff --check` passed. Git status showed only README and these five documents changed. Existing source is the source of truth.

## Phase 1 — observable capture and versioned sample contract (implemented; physical-device acceptance pending)

Approved by the user. **Before:** two-hand collection skips missing frames; no measurement or quality feedback beyond count. **Action:** add pure feature/sample/quality modules, a learn-only capture controller and debug measurements; preserve v1 public reader and game code. **After:** a user can see tracking state and record/review a quality-scored draft; no automatic recognition claims.

Likely existing files: `app/learn/sign-learning-client.jsx`, `app/learn/learn.css`, `lib/sign-contributions.js` (compatibility only), package lock/assets config if version pin changes. Proposed files: `lib/signs/sample-v2.js`, `lib/signs/features.js`, `lib/signs/quality.js`, `lib/signs/hand-association.js`, `components/signs/use-sign-camera.js`, `tests/sign-quality.test.js`, `tests/sign-features.test.js`. Add measured FPS/latency and gap accounting before selecting capture rates. Do not extract game camera yet.

Definition of Done: synthetic rotation/scale/hand-slot tests, timestamp/missing-data validation, no loss of orientation/inter-hand displacement, individual retry, permission-denied and track-ended behavior on real browsers, documented baseline device report, existing 11 tests unchanged/pass. Version mismatch has a visible error. Rollback: feature flag hides draft capture; old `/learn` contribution path remains accessible.

## Phase 2 — private dictionary and guided collection

Depends on phase 1 contracts. **Before:** contribution API is public-on-approval and lacks owner CRUD. **Action:** introduce private owner-filtered models and routes alongside existing contribution/review routes; staged My signs → record → review → save in existing Learn page. Persist five diverse training samples plus separate validation captures; pending personal drafts never publish. Add revision conflict handling and bounded storage/export/delete.

Files: `server.js` (route registration/session reuse), proposed `server/signs/models.js`, `server/signs/routes.js`, phase-1 components/modules; new `components/signs/sign-editor.jsx`, `components/signs/sample-review.jsx`; `tests/personal-sign-api.test.js`. Keep main HTTP server/Atlas and compatible request/CORS helpers; extraction scope limited to new sign routes rather than rewriting server.js.

Done: custom Unicode phrase labels work; two-user access blocked for list/read/update/sample/delete/export; malformed payloads and quota races rejected; retrain revisions atomic; public approved lessons/reviewer self-review protection unchanged; per-sample preview/removal/retry and guided five-variation collection works on mobile and desktop. Rollback: additive collections/routes behind flag; retained community collection/v1 codec, reversible UI toggle. Do not migrate/delete public examples automatically.

## Phase 3 — static baseline and segmented dynamic recognition

Depends on saved samples and a validation corpus. **Before:** no private inference or unknown class. **Action:** implement static nearest-template distance then constrained DTW, calibration, similar-label ambiguity feedback and explicit record/recognize practice. Only after that passes add automatic start/end segmentation.

Files: proposed `lib/signs/static-match.js`, `lib/signs/dtw.js`, `lib/signs/recognizer.js`, `lib/signs/segmentation.js`, `lib/signs/profile.js`, `components/signs/practice.jsx`, corresponding tests/fixtures and evaluation script `scripts/evaluate-signs.mjs`. Training/calibration/validation splits use different capture sessions; never split neighboring frames of a single take across sets.

Done: blinded held-out report including unknown activity, left/right, similar gestures, distance/rotation and two-hand loss; match scores labeled correctly; low margin emits no text; repeat/release behavior tested; dictionary changes invalidate templates; no global retraining for a newly added label. Rollback: disable inference; private recordings/export remain.

## Phase 4 — live conversation

Depends on phase 3 release gates. Files: proposed `components/signs/conversation.jsx`, `lib/signs/conversation-state.js`, optional later `app/conversation/page.jsx`, `tests/sign-conversation.test.js`; modest navigation additions to `/learn`. Initial conversation state is local to the session.

Done: pause/resume, manual correction, undo, clear and duplicate prevention work with keyboard/touch; no phantom output on tracking loss; same held pose produces one entry; intentional repetitions work; logout/user switch clears private data; camera main focus and visible uncertain state. Cloud history is a separate opt-in extension with ownership/retention/export/delete tests. Rollback: hide conversation UI; preserve dictionary/practice.

## Phase 5 — performance, offline and release evaluation

Depends on measured phase 3/4 behavior. Proposed worker only if profiling justifies it: `workers/sign-recognition.js`. Local media assets/cache manifest must pin JS/WASM/model versions. Bound candidate search and dictionary samples. Browser evaluation across desktop Chrome/Safari, Android Chrome and iOS Safari, portrait/landscape, integrated/external cameras, GPU/CPU fallback, denied/revoked permission, busy camera and tab visibility changes.

Done: published device/FPS/latency/memory table, identical worker/fallback decisions, no queued stale frames, explicit offline behavior, reproducible held-out metrics, accessible focus/status/error flows, regression suite/build/smoke all pass. Rollback: main-thread throttled mode and online assets available by flag; no destructive schema rollback.

## Evaluation protocol and proposed gates

Collect at least 10 distinct labels with deliberately similar pairs, static/dynamic and one/two-hand subsets, ordinary hand movement and no-sign clips. User-owned vocabulary evaluation is within-user first; test multiple users independently before generalizing. Use separate sessions/days for training, calibration and final validation. Preserve sample IDs and split in reports. Ten labels or a few users are a pilot, not language coverage. Report unsupported subsets plainly.

| Scenario | Measurement |
| --- | --- |
| Repetition, near/far, left/right rotation, different hand sizes | Confusion matrix; per-label precision/recall; rejected fraction |
| Left/right and two-hand crossings/occlusion | Identity switches, correct rejection, wrong-label events |
| Fast/slow dynamic, entry/exit and consecutive gestures | Boundary errors, missed signs, duplicate emissions, completion-to-text latency |
| Lighting/background; partial/out-of-frame/missing hands | False accepts per minute of negative activity, quality rejects, recovery time |
| Similar-looking labels and unseen motion | False positives/negatives plus unknown rejection; accuracy excluding abstentions must never stand alone |
| Permission denial/disconnect/model download failure | UI state recovery, track/timer/model cleanup, no saved corrupt samples |
| Dictionary 10/25/50 labels | Actual detection FPS; p50/p95 inference/recognition latency, memory, UI long tasks |

Definitions: precision=TP/(TP+FP), recall=TP/(TP+FN); wrong label counts FP for predicted and FN for true label. Include unknown false-accept rate separately (FP negative clips / negative clips) and events/minute for live background. Count timeout/rejection on a true sign as FN for end-to-end recall. Do not call template distance a probability. Track capture acceptance/retry and reasons.

Proposed pilot gates (not achieved results): per-label precision ≥95%, recall ≥85%, no duplicate in continuous hold/release suite, ≤1 false insertion per 10 minutes of ordinary negative activity, median detection ≥15 FPS on target devices and p95 recognition-to-text after completion ≤300 ms. These are provisional product targets; agree device scope, sample sizes and confidence intervals before release. If any label/subset fails, mark needs retraining or require manual confirmation instead of lowering thresholds invisibly.

## Separate maintenance phase: Gmail and cleanup

Requested Gmail variables are not consumed by current code. On approval, inspect the correct deployment environment, add an explicit MAIL_PROVIDER choice with a narrowly scoped SMTP transport and preserve Resend option. New proposed `lib/email-delivery.js`; modify server.js request-code, package/lock, .env.example, README and provider tests. Require genuine AUTH_SECRET; preserve OTP hashing/TTL/rate limits and sanitized errors, enforce timeouts, and use a configured sender matching authenticated Gmail identity unless an approved alias exists. Verify via stub SMTP locally; send a real OTP only when explicitly authorized. Never log credentials or silently fall back between providers.

Cleanup: inventory referenced modules/assets and generated artifacts, give exact dry-run list and justification, then remove only proven unused project files. No proof presently supports deleting product source. `.next` and node_modules are generated but may be in use. Repeated CSS cleanup requires before/after computed-style evidence. Do not touch freeCodeCamp source outside hand-games.

## Biggest dependencies and risks

Email/session access is required for cloud sign saves. The new system requires capture/version/quality contracts before templates, owner isolation before private data, validated recognition before automatic conversation. Hidden surfaces and face/body distinctions remain unsolved by hand landmarks. Few shots, incorrect handedness, sign coarticulation and aggressive normalization can destroy meaning. Single-camera collection cannot eliminate occlusion; stop and request a different angle. Raw video is excluded by default, limiting later manual visual review to skeleton motion.

## Phase 1 evidence — 2026-12-03

**Before:** five takes appended to one list; resetting one required resetting all; skipped missing observations; no source-level sample schema, world-point retention, technical quality gates or local diagnostics.

**Action:** add six small pure capture modules, instrument and extend the current Learn client, add version dispatch to the existing contribution codec, and retain v2 metadata through the existing server binary response. Preserve original game implementation, community reviewer flow, v1 sample bytes and account/mail behavior. Add API integration and fixture-browser checks.

**After:** configurable one/either, left, right or two-hand capture; missing/stale observations retained; rejected takes have visible reasons; slot-specific review/retry/delete; 3/5-second collection; explicit full-sign review before submission; separate v2 envelope with server-recomputed quality; optional local measured diagnostics. All contracts/thresholds are centralized in PROJECT_ARCHITECTURE.

Changed application files/functions:
- `app/learn/sign-learning-client.jsx`: startCamera/detect timing and world data, stopCamera/visibility cleanup, recordSample slots/quality, LandmarkSequence version-compatible playback, per-take review and optional diagnostics UI.
- `app/learn/learn.css`: capture settings/feedback/slot/review styles, responsive camera/form placement and readable heading/form sizing.
- `lib/signs/features.js`: handFeatures, associateHands; `quality.js`: validateConfiguration, frameQuality, assessSample; `sample-v2.js`: encode/decode/normalizeSampleV2; `recording.js`: createRecording; `repetitions.js`: empty/updateRepetition; `performance.js`: createCaptureMetrics.
- `lib/sign-contributions.js`: explicit v2 decode/validation plus unchanged v1 codec, five same-configuration/version samples, bounded sign-only body cap.
- `server.js`: publicSignSamples retains existing v2 metadata when restoring base64 from BSON. No database collection/schema redesign or new routes.
- Tests: `tests/sign-capture-phase1.test.js`, `tests/sign-sample-api.test.js`; `tests/server-flow.test.js` only replaces a first-snapshot wait with a condition-based existing helper.
- Validation scripts: `scripts/measure-sign-capture.mjs`, `scripts/check-sign-capture-browser.mjs` (optional external Playwright tool; no runtime dependency).
- README and all five architecture/audit/design/plan/decision documents updated.

Migration: none. V1 round-trip/submission tests pass without invented metadata. V2 BSON persistence/HTTP playback metadata round-trip passes in a temporary local MongoDB replica set. Decoder rejects unsupported versions. Rollback must preserve the v2 reader for already stored v2 samples; disabling new capture can be done while retaining decode support. Full commit rollback is safe only before any v2 data is persisted; do not discard data to roll back.

### Executed validation

- Focused capture + original contribution + geometric-game tests: **21/21 passed**.
- Full `MONGOMS_DOWNLOAD_DIR=/tmp/hand-games-phase1-mongodb npm test`: **36/36 passed**, including local MongoDB v1/v2 persistence/rejection and existing wallet/game/Resend regressions. One initial run had 35/36 because the game test read a queued initial snapshot; after condition-based wait correction, standalone game test and full suite passed. No game logic change.
- `npm run build -- --webpack`: passed; `npm run smoke:production`: passed (home/rules/Learn and camera/security headers). The standard Turbopack attempt failed with sandbox `binding to a port: Operation not permitted` in its CSS worker; Webpack is the validated build path in this environment.
- Chromium 159.0.8154.6 fixture-browser script: permission denied/retry, missing second hand feedback, five slots, failed-retry preservation, individual delete/re-record, review-gated v2 submission, track-ended cleanup, mobile overflow and no runtime errors passed on the first run. Final rerun also passed countdown cancellation and final desktop/mobile screenshot checks; no runtime errors or horizontal overflow at 390 px width. Desktop and mobile screenshots were visually inspected. Uses synthetic canvas video and deterministic tracker outputs, not physical camera/MediaPipe accuracy.
- `git diff --check` and all six documentation files’ local-link/balanced-code-fence checks passed.

### Measured synthetic module timings

Environment: macOS arm64, Apple M2, Node v26.13.1. Command `node scripts/measure-sign-capture.mjs`. Two hands, 50 observations, nominal 5-second clip; 20 warm-up runs then 100 timed runs. Actual observed p50/p95: per-hand feature extraction **0.007/0.029 ms**; whole-clip quality **1.151/1.862 ms**; encode+decode-validation+quality **7.770/11.900 ms**. Payload **51250 binary bytes**. These are synthetic Node module timings and do not establish browser speed or an improvement over baseline.

Actual physical webcam FPS, MediaPipe inference latency and camera memory consumption were **not measured** here. The optional local diagnostics report those available measurements when a user opens their camera; unavailable browser counters are shown as unavailable. JS heap is approximate whole-page memory and playback-drop counters do not count every skipped inference opportunity. No backend frame logs or performance telemetry.

### Remaining acceptance and risks

Physical-device tests on real desktop/mobile cameras, actual left/right convention checks, fast/occluded hand footage and threshold calibration remain pending. The phase's original real-device baseline acceptance gate is not claimed complete. A synthetic test/browser fixture is not real-world sign recognition accuracy. Fixed hand-count recording does not support signs intentionally changing visible hand count. Low visibility and confidence proxies cannot prove hidden-finger anatomy, lighting, complete linguistic signs or consistent label meaning. Users explicitly confirm a complete take. No personalized recognition, DTW, classifier, live conversation, global dictionary, new publishing feature, private database redesign, Gmail change, cleanup deletion or raw video storage was implemented.

## Follow-up: user-approved Learn simplification

**Before:** manual hand requirements, five mandatory takes, reference/gloss jargon, confirmation checkboxes and correlated error strings made recording difficult. Strict hand identity/world-basis requirements could reject visible hands. **Action:** add automatic configuration and separate auto quality version; follow actual one/two-hand detections, keep useful recording safeguards and collapse optional controls. Replace main contribution form with Mongolian/English labels and private Save after one take. **After:** meaning → record → watch/save; optional additional takes and retries, private saved-motion list. Existing community display/review is secondary and unchanged in authorization.

Changed: Learn client/CSS, quality.js, server.js; extended sample API/quality tests and browser fixture script. Same collection, additive private status and GET/POST `/api/signs/mine`; no migration, no new database, no recognition/DTW/conversation. Save derives ownership and does not accept caller-selected status. Rollback must preserve private status filtering and auto configuration decoding for saved records; never expose private records through public lessons.

Validation: focused quality/legacy/hand tests **23/23 passed**; full local-database regression suite **38/38 passed**, including private bilingual save, other-user isolation, public exclusion, unauthenticated denial and invalid recordings/labels. Final Webpack build and production HTTP smoke checks passed. Chromium 159 fixture check passed: no hand selector, automatic one→two-hand capture, failed retry keeps the good take, one-recording private save with both labels, permission denial/retry, camera-ended/countdown cleanup, mobile overflow and no runtime errors. The mobile screenshot was visually checked. Diff and documentation link/fence checks passed. Physical-camera quality calibration remains unverified; tests use generated landmarks and a synthetic camera stream. Earlier strict-policy benchmarks do not establish auto-mode recognition accuracy or real webcam performance.

## Gmail OTP maintenance — explicitly requested follow-up

Before: OTP directly called Resend and ignored Gmail credentials. Action: add `lib/email-delivery.js`/Nodemailer, replace server mail dispatch, remove obsolete Resend classifier/tests and update sample configuration. After: Gmail SMTP sends from GMAIL_USER using GMAIL_APP_PASSWORD; codes remain hashed/expiring/rate-limited and failed sends invalidate the challenge. No real email was sent during implementation because the saved hand-games/.env lacked both Gmail variables. Unit transport stubs and API configuration tests are used instead; actual inbox delivery is pending configuration.

Validation: server syntax and diff checks passed; Gmail transport unit tests passed 3/3. Final `MONGOMS_DOWNLOAD_DIR=/tmp/hand-games-phase1-mongodb npm test` passed 39/39, including temporary-MongoDB API checks. An earlier run exposed a missing AUTH_SECRET in the mail-configuration fixture (corrected); another encountered a bot-game round timeout. That game test passed alone and in the final full rerun without changing game behavior. These tests verify local code and stubbed delivery, not Google authentication or inbox receipt.

## Approved follow-up: lossless storage and personal conversation

User request (2026-12-03) authorizes researching, planning and implementing compression plus a gesture-to-text conversation page, superseding the original Phase-1-only boundary for this follow-up.

**Before:** private bilingual recordings exist at `/api/signs/mine`, with uncompressed float32 binary in MongoDB and no matching. V1 is quantized; v2 uses float32. Neither is lossless relative to all original JS doubles. Preserve both contracts.

**Ordered action:**
1. Benchmark built-in DEFLATE levels 1/3/6 and Brotli 4 using deterministic moving/noisy one/two-hand samples. Choose a bounded async lossless storage wrapper, keep raw bytes if compression expands them, enforce maximum decompressed size, test byte-exact round trips and legacy reads. No migration or raw video.
2. Add pure versioned feature/template matching with image-space shape/orientation and sequence-relative trajectories, anatomical identity, bounded resampling/DTW, distance and competing-label rejection. Precompute templates once, cap dictionary/template/window sizes. Reject poor tracking rather than guessing. Matching features are derived and never replace stored landmarks.
3. Add `/conversation`, keeping games and Learn capture behavior. Load only session-owned private samples, run local camera/skeleton and isolated gesture detection, display bilingual candidates, require confirmation for this uncalibrated first version. Provide pause/resume, release before repeat, editable sentence, undo, clear, send-to-session-history and typed replies for a person beside the user. No remote video call or durable history.
4. Test malformed/compressed/legacy samples, ownership, static/dynamic/unknown/ambiguous matching, time/scale variation, hand identity, missing tracking, duplicate suppression and camera lifecycle. Measure synthetic compression/matching costs; run full regressions, production build/smoke and browser fixtures where supported. Document actual results and remaining physical-camera calibration.

**Files:** `lib/signs/storage.js`, `recognition.js`, `live-session.js`, a conversation camera component/hook, `app/conversation/*`, navigation in Learn/home, `server.js` sample persistence/serialization, focused tests/benchmark/browser scripts, existing five architecture documents and README.

**Rollback:** stop new compressed writes while retaining the wrapper reader for already saved data; no existing data is rewritten. Conversation can be removed from navigation independently. Keep owner/private filters. Definition of Done: tests pass, old samples play unchanged, compressed bytes round-trip exactly, candidates are never presented as measured confidence or silently appended, resources stop on pause/hidden/unmount, documentation distinguishes synthetic evidence from real signing accuracy.

### Online/phone scope clarification

User explicitly requested both nearby and online conversation, prioritizing telling nearby people from a phone. Implement native large-text presentation (camera stopped), plus separate authenticated `/conversation` Socket.IO namespace and create/join/text/leave UI. Two participants, session revalidation per event, rate/size/room limits and idle expiry. No remote camera/dictionary transmission, durable history, shared dictionaries or game changes. Added `lib/conversation-rooms.js`, `components/use-conversation-room.js` and dedicated room regression; browser fixture covers actual two-client text flow using an isolated transport server (session auth stub), while backend tests cover auth/revocation.

### Follow-up implementation evidence — 2026-12-03

**Changed behavior/files:** `server.js` uses lossless storage wrappers for new private/community saves, restores canonical sample data on all three read paths, and negotiates sign-response gzip; installs an independent conversation namespace. Added `lib/signs/storage.js`, `recognition.js`, `live-session.js`, extracted identical `drawing.js`; camera/online hooks in `components/`; `/conversation` page/client/CSS. Home/Learn link to the page. Added storage/recognition/room tests and deterministic fixture, extended existing MongoDB API test for compressed and pre-compression records plus gzip/q=0; production smoke covers the new page. Added two reproducible measurement scripts and conversation browser fixture. Updated README and all five design documents. No dependency, new database collection, video storage, neural model or game-rule change in this follow-up.

**Final checks:** `node --check server.js` and `git diff --check` passed. Final `MONGOMS_DOWNLOAD_DIR=/tmp/hand-games-phase1-mongodb npm test`: **49/49 passed**, including game/wallet/mail regressions, compression byte equality, old raw BSON/base64/v1 reads, canonical HTTP restoration, gzip negotiation, two-user sign isolation, matching/rejection/duplicates, dictionary cancellation and authenticated room isolation/revocation/expiry. `npm run build -- --webpack` passed. `npm run smoke:production` passed for home/rules/Learn/conversation/security headers.

Chromium **159.0.8154.6**: final conversation fixture passed unauthenticated gate, permission denial/retry, candidate/unknown/ambiguous cases, mandatory confirmation, held-sign duplicate suppression/release/repeat, undo/edit/send, nearby reply, language selection, phone large-text presentation/camera stop, online room create/join/two-client text/reply/leave, pause/resume, camera track-ended, clear, logout, 390px overflow and no page errors. Remote UI fixture uses real Socket.IO with stubbed authentication on a separate local server; backend tests independently check authentication/revocation. Learn fixture regression passed automatic one/two-hand recording, failed retry retention, one-take private save, track-ended/countdown cleanup and mobile overflow/no errors. Initial browser launch could not find its default binary; selecting the existing test browser folder resolved it, without installing a runtime dependency. Final desktop/mobile screenshots were inspected. These are synthetic camera/landmark tests, not a physical webcam or actual Atlas deployment test.

**Compression measurement:** `node scripts/measure-sign-storage.mjs`, macOS arm64 / Apple M2 / Node v26.13.1; deterministic moving/noisy image + world traces, 50 observations, one/two hands; 10 warmups + 30 timed round trips per codec, exact Buffer equality asserted. Two-hand results:

| Codec | Raw bytes | Packed bytes | Saved | Encode p50/p95 ms | Decode p50/p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| DEFLATE 1 (selected) | 51250 | 23248 | 54.6% | 0.492 / 0.514 | 0.119 / 0.136 |
| DEFLATE 3 | 51250 | 23247 | 54.6% | 0.516 / 0.554 | 0.118 / 0.130 |
| DEFLATE 6 | 51250 | 23051 | 55.0% | 0.661 / 0.717 | 0.115 / 0.146 |
| Brotli 4 | 51250 | 22676 | 55.8% | 0.378 / 0.451 | 0.195 / 0.220 |

One-hand DEFLATE 1: 25750→11785 bytes (54.2%), encode 0.226/0.302 ms, decode 0.069/0.089 ms. These savings concern binary payload only, not entire MongoDB documents or video. No universal codec-speed claim; actual camera noise and server contention change results. DEFLATE 1 chosen for fast small-record reading and near-level-3 size; Brotli is a documented alternative.

**Matching measurement:** `node scripts/measure-sign-recognition.mjs`, same machine; synthetic wave query, 5 templates/label, 5 warmup + 10 measured queries, up to 24 resampled frames. Observed p50/p95: 10 labels/50 templates **9.59/10.66 ms**, 25/125 **24.83/27.73 ms**, 50/250 **51.98/57.90 ms**. Synchronous dictionary preparation baseline 198/424/780 ms respectively; the UI now yields between labels with cancellation rather than blocking for the whole profile. These are Node algorithm timings, not browser/phone latency or FPS. Detection FPS and MediaPipe time are measured locally when a real camera runs. No recognition accuracy/precision/recall is reported from template replay or synthetic fixtures.

**Migration/rollback:** none performed; old DB records untouched, new wrapper decompresses to identical canonical bytes and strips wrapper metadata from HTTP. To roll back, disable new wrapper writes but retain reader until all compressed records are deliberately exported/restored. Conversation can be disabled independently of Learn/games. Existing schemaVersion/preprocessingVersion unchanged; derived recognizer has its own version. No rewriting of v1 into v2 or invention of missing world data.

**Remaining acceptance:** real phone/desktop cameras, left/right SDK convention on physical devices, held-out positives/negatives, similar signs, lighting, viewpoint, two-hand occlusion and quiet-completion calibration. Native model/CDN still requires internet; no offline package. Confirmation remains required. Online rooms are ephemeral/single-instance; no durable history, replay or exactly-once delivery promise. Existing storage quotas/pagination/complete sign CRUD remain future scope. Phone/LAN camera needs a reachable HTTPS deployment; these checks do not establish public hosting or physical-device operation.

## Approved fidelity/speed follow-up — 2026-12-03

Before: ~10Hz timer-driven Learn samples, 60-frame v2 limit, 10Hz conversation detection, nearest-index 24-frame matching, frame-to-frame quiet detection and full DTW for every template. These source constraints can miss brief movement and prematurely finish slowly accumulating motion.

Action: add an explicit high-rate v3 contract (up to 180 frames / 6 seconds), detection-driven recording targeting 30Hz, fresh detections only plus gap watchdog, original image/world floats and timings; preserve v1/v2 unchanged. Bound storage/request sizes for this version and test old/new API round trips. Target conversation 30Hz without a frame queue; make completion elapsed-time/movement based and retain short motion changes in derived matching features. Optimize exact DTW distance with loops/row reuse and safe early abandonment; no score fabrication or weaker unknown rejection. Improve repeat-example guidance; keep no hand selector and one-take save. Measure before/after synthetic matching; test time-rate independence, slow motion, brief articulation, tracking gaps, corruption and old data. Then full regressions/build/browser fixtures and documentation updates. No accuracy percentage without real held-out webcam data.

Rollback: stop v3 writes but retain v3 reader/storage bounds for existing v3 records; legacy v1/v2 remain unmodified. No database migration or raw video. This task does not change games/mail/online rooms.

### Fidelity/speed implementation evidence

Changed: `lib/signs/sample-codec.js` shared v2/v3 byte layout, new `sample-v3.js`, original v2 wrapper preserving bounds; recording.js detection-driven highRate mode; quality.js shared high-rate frame/time coverage policy; recognition.js richer v2 features/exact optimization; live-session.js cumulative quiet anchor/30Hz input; storage.js bounded larger payloads; Learn active recording integration/guidance; conversation camera actual worldLandmarks/30Hz target; sign-contributions/server version dispatch and sign-only body bounds; test/benchmark/browser scripts; README and five docs. No model/package/database/game/mail/online-room changes in this follow-up.

**Final validation:** full `MONGOMS_DOWNLOAD_DIR=/tmp/hand-games-phase1-mongodb npm test` **58/58 passed**. Includes unchanged v1/v2 codecs/quality, v3 150-frame world/image/timing fidelity, >64KiB lossless compression, 180-frame/unknown-version/truncated rejection, five maximum v3 examples through the actual private API (>512KiB body), ownership isolation, no migration, stale/duplicate/future detection guards, gap footage, count-vs-time quality, slow-motion completion at 30Hz, brief articulation, cross-rate/speed matching, optional world-shape discrimination, missing-world uncertainty, exact bounded/unbounded qualifying DTW distances and existing game/mail/wallet/room tests. These geometric fixtures are not linguistic accuracy evidence.

Final `npm run build -- --webpack`, `npm run smoke:production`, server/module syntax and `git diff --check` passed. Final Chromium 159.0.8154.6 Learn fixture asserts v3 schema, >60 retained frames and >12 tracked observations/sec on its synthetic canvas stream; permission denied/retry, one→two hands, bad retry retention, private save/playback, camera-ended/countdown cleanup, mobile overflow and no runtime errors passed. Conversation fixture also passed candidates/unknown/ambiguity, confirmation, release/repeat, edit/undo/send, language, nearby reply, phone presentation, online create/join/text/reply/leave, pause/resume/disconnect/logout, mobile layout/no errors. Synthetic camera/model substitution only; real MediaPipe/camera/Atlas/device measurements remain pending. No claim that target 30Hz was measured on a physical phone.

**Synthetic matching timings:** Apple M2, macOS arm64, Node v26.13.1; `scripts/measure-sign-recognition.mjs`, one hand, 5 templates/label, 5 warmups and 10 timed queries. Same 10Hz deterministic fixture query, sequential runs: original personal-image-dtw-v1 p50/p95 at 10/25/50 labels = **9.45/11.22**, **22.71/57.95**, **45.01/50.42 ms**. Final personal-image-dtw-v2 including optional real world shape = **6.46/7.27**, **14.32/15.95**, **28.98/30.51 ms**. This pipeline also changes the representation from 24 image-only to 32 time/path frames plus optional world shape; it is not an accuracy comparison or proof that all outputs remain identical to the old representation. Early-abandon equivalence is tested within the new representation. Intermediate image-only optimized runs were faster (approximately 19ms at 50 labels); final world processing deliberately adds cost to use retained 3D information. Do not report intermediate timing as the final feature's latency.

`node scripts/measure-sign-recognition.mjs --high-rate`: actual 150-observation v3 synthetic fixtures, one hand, world data, final matching p50/p95 at 10/25/50 labels = **8.12/8.33**, **16.39/16.81**, **30.39/31.46 ms**. Synchronous initial template preparation **481/1200/2356ms** respectively; UI yields between labels and cancels stale loads, but this richer first load costs more than v2. Query latency excludes MediaPipe and UI/quiet-hold delay. No background false-positive rate, webcam FPS, held-out accuracy/precision/recall was measured.

`node scripts/measure-sign-storage.mjs --high-rate`: same machine, 10 warmups +30 native async codec round trips, 150 observations with noisy image+world fixtures. DEFLATE 1: one hand **77250→34896 bytes (54.8%)**, encode p50/p95 **0.820/0.873ms**, decode **0.242/0.334ms**; two hands **153750→69289 (54.9%)**, encode **1.606/1.648ms**, decode **0.324/0.443ms**. Exact byte equality asserted. More temporal information is larger than a 10Hz recording even with similar compression ratios. These are binary-payload measurements, not total BSON/network/UI memory or universal native codec performance.

**Compatibility/rollback:** no migration, resampling or smoothing of existing records. V1 unchanged; v2 original frame/base64 bounds and quality unchanged. Only new Learn takes write v3; community remains capable of homogeneous old/v2/v3 sets. Keep v3 reader and increased bounded storage cap when rolling back capture UI, or already persisted v3 data would become unreadable. Raw video remains excluded. Users should record new independent examples for fast gestures; missing detail in old 10Hz/12-bit data cannot be recovered.

**Remaining limits:** new quality, smoothing and segmentation heuristics need real camera/held-out calibration. Model confidence settings and precision are unchanged. Body/facial meaning, occluded anatomy, camera convention/hand identity ambiguity and fluent multi-part signing remain unresolved. Mandatory confirmation/unknown rejection retained. Actual frame rate depends on camera/browser/GPU/CPU; higher-rate capture increases memory/initial-load cost. Recommend 2–3 independently demonstrated examples and later held-out positive/negative testing, not duplicate copies of one clip.

Final timestamp refinement: Learn snapshots video time and capturedAt before synchronous inference, keeps detectedAt separately for freshness and stores capturedAt-relative sample time. A delayed-inference fixture verifies payload timing is not shifted by completion latency; future/stale/nonfinite observations are rejected. This does not measure actual model latency or alter original point precision.

## Approved automatic transcript and Learn reset

User explicitly requests no word confirmation and deletion of all existing Learn data to start again. Implement direct candidate-to-text insertion, retain unknown/ambiguous rejection, allow a sustained new gesture without removing hands, suppress held-sign duplicates and keep undo/edit/clear. Sending text to another device remains explicit. Add a pure bounded transcript reducer for duplicate events and in-flight send handling. Remove confirmation cards/alternatives/buttons and update current instructions/tests.

Reset scope is the existing `signcontributions` collection only (private, pending, approved, rejected and legacy Learn records). Do not delete accounts/sessions/coins/matches or project files. Implement a dry-run maintenance script and a snapshot-ID-only apply operation, verify against a temporary database, inspect the configured database counts and perform the user-authorized reset. No new public/admin delete endpoint. Keep actual deletion result separate from application tests. Update five design documents and README with this superseding user preference and actual validation.

### Automatic transcript/reset results — 2026-12-03

Changed application files: conversation client/CSS (no confirmation or alternatives, automatic reducer append, on-camera captions, manual edit/undo, continued recognition and in-flight online send handling); recognition.js (requiresConfirmation=false, same thresholds); live-session.js (sustained on-camera transition re-arm). Added transcript.js, reset-data.js and reset-learn-data.mjs maintenance CLI. Added transcript/reset tests, updated expected confirmation flags in existing recognition/fidelity tests, expanded browser fixture for direct words and consecutive visible poses. README and all five docs updated. No change to recording codecs, camera model/permissions, account/email/wallet/game rules or room transport.

Validation: pure module tests passed; complete `MONGOMS_DOWNLOAD_DIR=/tmp/hand-games-phase1-mongodb npm test` **62/62 passed**, including temporary MongoDB Learn reset with protected accounts/accountsessions/emailcodes/matches/coinpots and a new record inserted after the snapshot. Production Webpack build passed. Chromium 159.0.8154.6 synthetic conversation browser passed direct insertion without confirmation, visible Hello→Goodbye transitions, held-sign suppression, deliberate repeat, unknown/ambiguity abstention, undo/edit/send, language, phone presentation, actual two-client text transport with auth fixture, pause/disconnect/logout, 390px overflow and no runtime errors. No physical-camera or accuracy claim. Production smoke/diff/document checks recorded at final verification.

Actual database action (separate from synthetic tests): `node scripts/reset-learn-data.mjs` returned private=10 in signcontributions; user-authorized `node scripts/reset-learn-data.mjs --apply` returned deleted=10, remaining=0. Only that configured collection's snapshotted IDs were removed. No backup or database drop; credentials/labels never printed. Application accounts, balances, sessions and matches are outside the operation's write scope. Refresh open Learn/Conversation tabs before recording a new dictionary.

Rollback: UI can restore manual insertion independently; existing recording versions stay readable. Deleted Learn data is intentionally not retained by this operation; no undo/restore promise is made. New examples continue through the existing private Learn API. Remaining limits: provisional isolated-gesture segmentation, uncalibrated real-world false positives, hand-only signals and bounded 2000-character draft/50-message page history. Automatic insertion is user-requested behavior, not proof of higher recognition accuracy.

Final verification: production HTTP smoke passed for all four pages and camera/security headers; syntax, diff and all six documentation link/fence checks passed. The updated mobile live-caption screenshot was visually inspected.

## Approved one-project Vercel preparation

User asks to make frontend/backend deployment-ready together. Read current runtime before adapting. Native Vercel WebSockets now support Socket.IO with websocket-only clients and bounded connection lifetimes; do not rely on older no-WebSocket guidance. Reuse Atlas for shared room documents and the official MongoDB Socket.IO adapter instead of introducing Redis credentials. Keep local standalone/offline game behavior available; cloud deployment selects durable shared realtime.

Ordered work: extract lazy backend initialization/exported handlers (no listen or DB access during build), add same-origin REST and realtime function entrypoints/config; implement transactionally shared game/conversation state, durable deadlines and idempotent wallet/result writes; remove startup-wide refunds in shared mode; add websocket path/reconnect/heartbeat client configuration; shared rate limits, origin/session handling; deployment env validation/docs. Test two independent backend processes on one temporary Mongo replica set, reconnection/state/deadlines/coins, auth/room isolation, function/API routing, then full regressions/build/browser/smoke. Prepare deployment artifacts/settings, without claiming a real Vercel deployment or Gmail delivery unless externally verified. No changes to learned data/recognition/capture, no live database migration/reset, no secrets in files/logs.


## One-project Vercel preparation — 2026-12-03

Completed deployment preparation: lazy backend/function exports; Vercel build/routes/env validation; shared store/games/conversations; outer-session wallet operations; reconnect/heartbeat and private resume ownership; paginated sign APIs; production guide. Changed files include server.js, lib/coin-wallet.js, new shared/client/deployment modules, app/page.jsx, Learn/Conversation loaders/hooks, api/, pages/api/, vercel.json, package/lock, .vercelignore/.gitignore/.env.example, browser/smoke scripts and deployment tests. Legacy bot test now waits for the next match:started after a tie; shared second-room fixture waits for stake acceptance before readiness. No live DB migration/reset. Rollback: finish/close shared coin matches first; retain v1/v2/v3 readers; avoid running older blanket-refund binaries against active shared pots. Actual hosting deployment is pending.

Validation: Node24.23.0 full suite **66/66 passed**; independent-server kill/rejoin, atomic coin settlement/refund and private API pagination on temporary Mongo replica set. Production Webpack build, Vercel CLI68.5.0 Turbopack build and generated routing/runtime/duration checks passed. Chromium159 synthetic Learn and Conversation fixtures passed; production HTTP smoke passed including same-origin API and camera/security headers. Initial sandbox listeners were blocked (EPERM), then tests ran with permission. A shared fixture initially raced stake acceptance against ready and timed out; corrected ordering passed in the full run. No synthetic results are webcam accuracy. Local Vercel dev with synthetic project ID returned PROJECT_UNAUTHORIZED; live deployment, actual phone, Atlas production access and Gmail delivery remain unverified. No real secrets bundled or live data changed.
