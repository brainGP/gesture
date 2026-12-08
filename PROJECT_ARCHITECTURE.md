# Project architecture — updated 2026-12-08

Current live pipeline: v5 continuous gesture spotting → direct confident text, with the stable/provisional fallback and source-frame scheduling. See the final 2026-12-08 section; older confirmation/timing contracts below are phase history.

Current status: later user-approved compression and personal conversation are implemented; see the final follow-up section. Earlier Phase 0/1 limitations are historical unless explicitly retained.

## Scope and evidence

This document describes the existing `hand-games/` project, not the surrounding freeCodeCamp monorepo. Read `README.md` first. Source verified: `app/learn/*`, `lib/sign-contributions.js`, `lib/hand-recognition.js`, the relevant `app/page.jsx` camera flow, `server.js`, package/lock files, tests, and `next.config.mjs`. No applicable project AGENTS.md or documented Before/After/Action workflow was found in the inspected scope. This audit uses that format explicitly in the implementation plan. Phase 0 was documentation-only. The approved Phase 1 capture changes are now implemented; secrets, game behavior, and mail delivery remain unchanged.

The README now describes a community MSL learning foundation. This is materially newer than earlier game-only history. The code, rather than that history, determines the findings below. The companion documents separate the implemented Phase 1 capture foundation from the later, unimplemented recognition and private-dictionary phases.

## Runtime and dependency boundaries

| Layer | Existing implementation |
| --- | --- |
| Frontend | Next.js App Router, React 19, JavaScript JSX, Tailwind v4 and custom CSS; Base UI wrappers in `components/ui/` |
| Pages | `/` games/accounts, `/rules` reference, `/learn` bilingual private gesture recording/saved playback, with existing community examples/review secondary |
| Backend | Separate Node HTTP server and Socket.IO in `server.js`, default port 3031; browser defaults to localhost:3031 |
| Database | Existing Mongoose/Atlas connection; no separate sign database |
| Hand SDK | package range `@mediapipe/tasks-vision ^1.2.2`, lockfile resolves **1.2.3**; Learn WASM URL now pins **1.2.3** to match the installed SDK; the unchanged game camera still pins **1.2.2** |
| Hand model | External Google hand_landmarker float16/1 model; GPU preferred, CPU fallback |
| Other locked dependencies | Next 16.4.6; Mongoose 8.24.8; verify lockfile again before future implementation |
| Email | Gmail SMTP through `lib/email-delivery.js` and Nodemailer; TLS port 465, configured sender from GMAIL_USER |

The backend now reads GMAIL_USER/GMAIL_APP_PASSWORD for OTP delivery; the former Resend path and classifier were removed at the user’s request. Presence-only inspection found neither variable in this checkout's `hand-games/.env`; they may have been added elsewhere. Values were not printed. Clarify the intended environment file before an approved mail implementation. App passwords require Google account configuration; see the provider source in TECH_DECISIONS.

## Learn data flow and functions

```mermaid
flowchart LR
  A[User camera permission] --> B[startCamera / HandLandmarker]
  B --> C[latestFrameRef: up to two hands]
  C --> D[recordSample: timed repetitions]
  D --> E[encodeLandmarkSample]
  E --> F[POST contributions / authenticated]
  F --> G[MongoDB pending SignContribution]
  G --> H[Reviewer approves or rejects]
  H --> I[GET lessons / approved only]
  I --> J[decodeLandmarkSample / LandmarkSequence playback]
```

`app/learn/page.jsx` mounts `SignLearningClient` with its own `learn.css`. `startCamera` requests user-facing 640×480 ideal video, no audio, then starts VIDEO inference with `numHands=2` and detection/presence/tracking thresholds of 0.62. These are SDK settings, not measured recognition confidence. Camera cleanup uses attempt counters, cancels animation/capture timers, closes the model and stops tracks. Track `ended` provides a recovery message. Unmount calls `stopCamera`. Model loading occurs before `cameraOn=true`; error handling is generic browser error text.

`detect` retains the existing requestAnimationFrame/timestamp guard and GPU/CPU path. It now retains image/world landmarks, available handedness score, timestamps and absent-hand observations. `associateHands` sorts anatomical labels; duplicate/unknown labels or a mid-recording single-hand identity change are rejected. This is conservative identity validation, not an occlusion-resolving tracker. `handFeatures` derives wrist-relative/palm-scaled local shape, palm basis/normal and separate image wrist/scale. It neither matches nor recognizes signs. The original image trajectory and world coordinates are retained without shape normalization modifying them.

`recordSample` still has a 3-second countdown and five repetition slots. Each take collects observations every 100 ms for a user-selected 3 or 5 seconds. `createRecording.observe` rejects stale/duplicate detections as missing observations instead of repeating the last pose. `finish` encodes v2 and recomputes quality. Only accepted replacements overwrite a slot; a failed retry retains the previous take. `updateRepetition` deletes/replaces only one slot without shifting indices. Users can preview each take and must confirm the whole sign before submission. Configuration is locked while any takes exist so five takes cannot accidentally mix one/two-hand rules. Stop, camera-ended, hidden tab and unmount cancel capture and release resources. The preview appears before model loading completes and uses its actual video aspect ratio.

Local metrics are aggregated by `createCaptureMetrics`, published to React at 1 Hz and displayed in a closed-by-default diagnostics disclosure. It reports observed detection FPS since model readiness, mean MediaPipe time, recent per-frame processing/drawing and preprocessing time, and recording tick overhead. Browser video-drop counters are explicitly cumulative playback counters, not inferred skipped-inference frames. JS heap is an optional nonstandard approximate whole-page measurement; unavailable counters display Unavailable. Timing samples are bounded to 120 per category. No per-frame telemetry is sent to the backend.

`lib/sign-contributions.js` validates and packs 21 points per hand, 1–2 hands per frame, 8–30 frames per sample. `msl-landmarks-12bit-v1` uses a uint16 time delta, one-byte hand count, one-byte handedness and five bytes per XYZ point. Image x/y map [-0.5,1.5] into 12 bits; z is accepted within ±1.5 but clipped to ±1 during packing. Encoding is compression, not wrist/scale/orientation normalization. Delta limit is 2000 ms and sequence time limit 12000 ms. V1 data and bounds remain unchanged. The existing contribution request cap is now 512 KiB to accommodate five bounded v2 samples. At two hands and 30 frames, one payload is 6450 binary bytes (8600 base64 characters); five total 32250 bytes before HTTP/base64 metadata. This is a derived storage bound, not measured runtime memory.

`LandmarkSequence` decodes samples, supports example selection, playback, pause and frame scrubbing. It renders mirrored 2D skeletons, not original video or full 3D orientation. Playback now honors each positive stored timestamp interval rather than compressing large gaps; absent v2 hands draw a blank frame. There is no recognition comparison in playback.

## Existing database and HTTP routes

`server.js` defines Account (email/name/coins/rank), AccountSession (hashed token/TTL), EmailCode (hashed OTP/attempts/TTL), Match, CoinPot and SignContribution. SignContribution fields are meaning, gloss, source, mixed samples, contributorId/name, pending/approved/rejected status, reviewerId, reviewedAt/note, createdAt. Sample base64 is converted to Buffer on insertion and restored for JSON responses. The existing mixed samples field now also stores v2 metadata and recomputed quality reports; it still has no private dictionary, training state or conversation entity. No collection or schema migration was added.

| Endpoint | Existing access and behavior |
| --- | --- |
| GET /api/auth/me | Cookie session, account and daily coin grant |
| POST /api/auth/request-code, /verify-code, /logout | Gmail OTP/session lifecycle |
| GET /api/leaderboard | Public player summary |
| GET /api/signs/lessons | Public approved samples, maximum 100, no pagination |
| POST /api/signs/contributions | Signed in; exactly five compatible v1 samples or same-configuration v2 samples with recomputed accepted quality and explicit review; at most five pending contributions per owner |
| GET /api/signs/review | Reviewer email allowlist; pending items excluding own; maximum 50 |
| POST /api/signs/review/:id | Reviewer; pending-only atomic decision; cannot approve own contribution |
| GET /health | Server/database readiness summary |

API body sizes and JSON errors are validated. A disconnected database gates account/sign services. CORS and Socket.IO use APP_ORIGIN. Production cookies are HttpOnly/Secure/SameSite=None, development SameSite=Lax. The existing `signIn` closure derives account ID from the session. No per-owner private-sign CRUD/export APIs exist.

## Relationship to the game recognizer

`app/page.jsx` separately initializes one-hand inference, unlike `/learn`. `classifyHand(landmarks, game, worldLandmarks)` prefers world coordinates, computes palm axis/center/scale, joint angles and finger reach, and maps extension patterns to the four fixed game modes. Its returned confidence is a geometric heuristic, not a probability. Game selections use the confidence-aware game-gesture-lock controller (320/500ms supported evidence, phase-scoped and jitter-tolerant). RPS paper/scissors accept either thumb state; the other modes retain exact extension semantics. It neither reads stored sign samples nor compares personalized sequences. Game timing/classification remains independent of the personal dictionary.

## Evidence boundary

Audit execution: `node --test tests/sign-contributions.test.js tests/hand-recognition.test.js` passed **11/11**, including codec round trips, malformed input and geometric game poses. No live browser, device camera, SMTP/Resend delivery, Atlas query, production build or recognition accuracy experiment was performed for this documentation-only task. Existing production smoke source includes `/learn`; its assertions do not prove recording or review behavior.

## Phase 1 sample contract (implemented)

Canonical contract: `lib/signs/sample-v2.js`, `quality.js`, `features.js`, `recording.js`, `repetitions.js`, `performance.js`.

- `schemaVersion: 2`, `encoding: hand-landmarks-float32-v2`, `landmarkFormat: mediapipe-21-image-world-xyz`, `preprocessingVersion: hand-shape-pose-v1`.
- Metadata: frameCount (1–60 structural bound), durationMs (≤6000), configuration `{requiredHands:1|2, hand:either|Left|Right}`, variation, createdAt, aspectRatio, completed, reviewed, recomputed quality/version. These are not training labels or recognition confidence.
- Binary payload: each observation contains float32 absolute relative time (milliseconds), uint8 count (0–2), and per-hand handedness byte, float32 handedness score (-1 denotes unavailable), world-presence byte, 21×3 image float32 coordinates and optional 21×3 world float32 coordinates. All byte order is little endian. Empty observations preserve missing tracking. No raw video, per-frame image, derived classifier or backend telemetry.
- Five two-hand, 60-observation payloads with world coordinates total at most 307500 binary bytes, or 410000 base64 characters, before bounded metadata. Decoder caps each encoded string at 85000 characters, requires canonical base64, finite/bounded coordinates, strictly increasing timestamps and exact byte consumption; rejects unknown schema/preprocessing versions.
- Server `normalizeSignContribution` recomputes v2 quality instead of trusting incoming scores, requires reviewed=true, and prevents mixed v1/v2 or hand configurations within a contribution. `publicSignSamples` retains metadata while converting existing BSON Buffer payloads back to base64. Existing community ownership/review/publication behavior remains unchanged; no new publishing feature or route was added.
- V1 `msl-landmarks-12bit-v1` reader/writer remains operational; no v1 record is migrated, reclassified as v2 or assigned fabricated quality/world landmarks. Existing array previews remain supported. New recordings are v2 only. Rollback requires retaining v2 reader once records exist; do not deploy a v1-only reader over saved v2 records.

Quality policy `capture-quality-v1`: expected hand count and specified side, known distinct hand labels, 21 finite points, frame-edge margin 0.01, palm size ≥0.035 (aspect corrected), available handedness score ≥0.6, valid palm basis, conservative gross jumps (60 palm-lengths/sec or sudden scale ratio outside 0.4–2.5). Clip acceptance requires ≥20 usable observations, ≥85% usable coverage, duration 2–6 sec, start/end observation within 250 ms, no gap between usable observations over 400 ms, and ≤3 interruptions. An identity change is unusable, not silently relabeled. Static holds are allowed. These provisional thresholds measure technical tracking and need real-device calibration; they cannot verify semantics, hidden fingers, lighting or biological visibility. Human per-take completion confirmation remains necessary.

Validation and measurements are recorded once in the Phase 1 evidence section of IMPLEMENTATION_PLAN.

## Simplified Learn follow-up (user requested)

This section supersedes Phase 1's manual hand selector and mandatory-five-take UI. Current main flow: enter Mongolian `meaning` and English `gloss` → open camera → record a natural 5-second motion → preview → Save gesture. One accepted take is sufficient; up to five are optional. No source/reference field or community consent step is part of private saving. Save is the user's confirmation of the displayed movement; there is no redundant per-take checkbox. Technical diagnostics and extra takes are collapsed. Existing approved community examples and reviewer controls remain available separately.

New `configuration.requiredHands='auto', hand='either'` follows one or two visible hands, including transitions. No anatomical-side selection is required. Original explicit-count configurations keep their strict checks. Auto quality uses `capture-quality-auto-v1`: ≥10 usable observations, ≥65% coverage, max 1000 ms interruption and ≤6 interruption starts; permits up to four slightly out-of-bounds points but rejects gross clipping, too-small palms, invalid data and implausible jumps. It does not reject merely because a world-space palm basis degenerates, handedness confidence drops, or hand labels change. These previously could turn visibly present hands into zero usable observations. Lack of confident handedness remains metadata uncertainty, not proof that a physical hand is absent. `sampleFeedback` presents one actionable explanation; technical reasons stay in diagnostics. Entirely missing/stale hand footage still fails. Natural takes record `variation='natural'`, never a fabricated camera angle. No old record is migrated.

`SignContribution.status` adds **private**; existing statuses and public/review filters remain unchanged. `POST /api/signs/mine` requires a session, both bounded Unicode meanings, and 1–5 accepted v2 samples; it derives contributorId from the session, recomputes quality, and saves private regardless of client status/owner fields. `GET /api/signs/mine` requires a session, filters contributorId and private status, returns at most the latest 50 gestures for playback. Only these two sign endpoints use the sign-sized body cap. Private saves never enter pending review or public lessons. This is saved-motion labeling, not recognition training, full private CRUD or translation.

## Gmail delivery follow-up

`createGmailMailer` lazily creates and reuses a Nodemailer transport; credentials are validated before creating an OTP. TLS, bounded connection/greeting/socket timeouts and debug/logger=false are explicit. The authenticated account is always the sender. Recipient rejection, authentication failure and network failure are mapped to sanitized messages. Server preserves existing hashed code, expiry, attempt and rate limits; failed mail delivery deletes the issued challenge. No automatic Resend fallback. `.env.example` contains only placeholder Gmail credentials. Real Gmail delivery remains unverified until credentials are present in the running backend environment.

## Current approved follow-up: compressed personal conversation

This section supersedes earlier baseline statements that private matching/conversation are absent. Source: `lib/signs/storage.js`, `recognition.js`, `live-session.js`, `drawing.js`, `lib/conversation-rooms.js`, `components/use-conversation-camera.js`, `components/use-conversation-room.js`, `app/conversation/*`, and the updated server sign serializers/navigation. Learn keeps its detection/recording behavior; the identical skeleton renderer is shared. No new runtime package/database/raw video.

Storage writes: validated canonical v1/v2 bytes → async zlib DEFLATE level 1 → keep compressed only if smaller → existing Mixed sample/Buffer. Wrapper metadata: `storageEncoding=zlib-deflate-v1`, `originalBytes`; canonical sample schema/preprocessing remain unchanged. Reads support Buffer/BSON Binary/base64; require supported wrapper and exact decompressed length ≤64000 bytes; use `maxOutputLength` and zlib checksum. HTTP strips storage fields and restores exactly the old base64 payload. New community/private writes use the same wrapper; old records are untouched. Sign list GETs negotiate gzip level 1 asynchronously for JSON ≥1024 bytes and only if smaller, with Vary and no-store. No compressed client uploads, new decompression endpoint or unbounded expansion.

`buildDictionaryAsync` loads the existing session-filtered `/api/signs/mine` once, groups the latest 50 records by normalized bilingual label pair, uses up to five samples per label, precomputes features and yields between labels with stale-load cancellation. `prepareSequence` requires ≥8 valid observations and 80% coverage, rejects >350ms usable-frame gaps/unknown or duplicate anatomical identities/low handedness scores/out-of-frame landmarks/tiny palms. Image-only features are used consistently for old/new/live data: palm-local shape, separate orientation, sequence-relative wrist motion normalized by median image palm scale, and two-wrist displacement. No hand mirroring or world-coordinate fabrication. Derived matching data trims quiet padding and resamples to ≤24 frames; stored samples are never altered.

`dtwDistance`: rolling rows, band max(6,length difference), hand-signature and gross static/dynamic gates, weighted shape/pose/motion distances. `recognizeSequence`: best template per label, reject distance >0.3 or runner-up margin <0.055. These are provisional versioned heuristics, not calibrated confidence. Every candidate requires user confirmation. Matching version: personal-image-dtw-v1. Bound: ≤50 labels×5 templates×24 frames, no per-frame API/inference calls.

`createLiveSession`: approximately 10Hz observations; ≥1.4s take + ≥650ms quiet completion or 4.9s bounded completion; manual finish after ≥10 observations. ≥300ms tracking interruption aborts an unfinished take, never emits it. Completed candidate waits for ≥600ms release before another take; pause/hidden/unmount reset buffers. Conversation camera uses the same SDK/WASM 1.2.3/GPU→CPU options as Learn, one model per session and throttled latest video frames; no media queues. Actual FPS/model/match latency stay local in collapsed diagnostics.

`/conversation`: private sign loading; camera/skeleton; bilingual candidate/uncertainty; confirmation; sentence edit/undo/send; nearby typed replies; native modal large-text phone presentation (stops camera); local/online modes; most recent 50 messages in memory. Logout/account change clears dictionary/history/presentation and leaves rooms; revalidate on focus/visibility. No durable history, persistent profile cache, automatic grammar or full-language translation.

Online: separate Socket.IO `/conversation` namespace on the existing backend; strict shared APP_ORIGIN handshake policy; session required at connect and each event. Create/join/leave/text acknowledgements; six-digit crypto-random code; two members; max 500 rooms; max 30 events/account/minute across sockets; ≤2000-character text with control-character validation; room membership determines recipient, never client-supplied owner/code/name. Only explicitly sent text is forwarded, no replay history. Idle TTL 30 minutes; expiry/disconnect updates peers; no automatic reconnect/history restore. Account without signs may join and type. Storage remains the original Atlas collections.

## Current fidelity and speed update (v3 capture / v2 matching)

This supersedes the follow-up's 10Hz/60-frame capture and 24-frame image-only matching limits. New Learn takes use `schemaVersion=3`, `encoding=hand-landmarks-float32-v3`, original `preprocessingVersion=hand-shape-pose-v1`, same 21-point image/optional-world Float32 little-endian binary layout, max 180 observations/6000ms, max 250000 base64 characters. `sample-codec.js` shares layout validation; `sample-v2.js` retains the original 60-frame/85000-character bounds and v2 policy, while `sample-v3.js` selects its separate high-rate quality policy. V1 unchanged. No stored record is rewritten/upgraded. Camera target: 30Hz at ideal 640×480, no audio; actual SDK detections and device FPS may be lower.

`createRecording({highRate:true})` observes actual fresh detections from Learn's detect loop rather than a 100ms resampling timer. The timer now updates progress/end and records gap observations when tracking is stale ≥150ms. Keep capture-start-relative timestamps (separate capturedAt and inference-completed detectedAt), the video-time key read before inference, every unique capped camera observation and unfiltered image/world coordinates; duplicate/stale/future detections never copy an old pose. At most 180 observations; normal five-second 30Hz capture is approximately 150. Stop/hidden/ended/unmount null the active recording. Completion retains old good repetitions on a failed retry. Raw video still excluded.

V3 capture metadata is recomputed: targetHz=30, observationHz (all observations/duration), trackedHz (nonempty detected hands/duration). These are not recognition accuracy. `capture-quality-high-rate-v1` uses `highRateFrameQuality` on client/server: known distinct anatomical labels with available handedness score ≥0.6, image edges within [-.04,1.04], usable image palm basis and scale ≥.035, alongside existing bounded landmarks/jump checks. One↔two hands remains automatic; no hand selector. Auto takes require ≥ceil(durationMs/100) usable observations, ≥80% count AND supported-time coverage, gaps ≤500ms, existing completeness/end bounds and interruption limits. Supported time sums capped 100ms observation intervals, with boundary credits ≤50ms; a dense cluster of good frames cannot mask long missing periods. This is conservative tracking quality, not semantic correctness or calibrated device thresholds. Legacy quality remains unchanged. UI real-time guidance uses the same high-rate frame policy; optional takes recommend 2–3 independent examples.

Storage wrapper inflation/raw cap increases to **192000 bytes** for bounded v3 payloads (largest two-hand/world sequence is 184500 bytes). Canonical JSON remains base64, wrapper stays lossless. Sign-only request cap becomes **1536 KiB**, enough for five maximum v3 samples plus metadata; other APIs retain their existing small cap. Existing owner/review filters unchanged. Five two-hand high-rate examples are larger than five 10Hz examples; compression does not remove the need for memory/upload limits.

Conversation also targets 30Hz and retains actual SDK worldLandmarks. `personal-image-dtw-v2` uses image shape/pose/motion throughout, plus palm-local world shape only when BOTH compared hands have real valid world data (70% world/30% image within shape cost). It never invents world data or equates independent hand world coordinates to global positions. Image wrist/inter-hand motion and image pose remain distinct. Missing-world/legacy examples use image fallback; ambiguous labels remain uncertain.

Matching accepts ≤180 input observations with count/time coverage and max-gap checks. Time-aware adaptive low-pass smoothing (cutoff 8+2×normalized channel speed) affects derived shape/world-shape/pose/motion only, never stored points. Trim idle padding with change per elapsed time, then interpolate **32 derived frames** using 40% time +60% feature-path position, suppressing tiny path noise; this preserves brief articulation better than taking every nth frame. DTW uses loop-based distances, two reused rows and a provably safe early stop when the minimum accumulated row cost exceeds .355×max sequence length. Existing .3 acceptance/.055 competing-label margin and mandatory user confirmation remain. No approximate candidate shortlist can hide a competing label.

Live completion compares cumulative movement against a quiet anchor, including real world shape when available; frame-to-frame tiny steps can no longer make slow movement look stationary. At least 1.2s +650ms quiet or the existing 4.9s cap; explicit release still required, tracking loss still aborts. Initial dictionary preparation now processes richer samples and can take longer; it yields between labels. Actual timings and tests are in IMPLEMENTATION_PLAN. Physical-device accuracy remains unmeasured.

## Current automatic transcript and reset override

User explicitly superseded per-word confirmation. `recognizeSequence` returns accepted candidate with requiresConfirmation=false; distance .3/margin .055 rejection is unchanged. Conversation appends only candidates, never unknown/uncertain/quality results, with no choice/confirmation cards. Synchronous processing lock is released after every attempt, so recognition continues. `lib/signs/transcript.js` provides a bounded session reducer: append completion-event ID once, genuine repeats with new IDs allowed, manual edit, exact undo, reset, and preservation/rebasing of words arriving while online send awaits ACK. Same editable text appears in a camera caption overlay; no auto sending to another device.

`createLiveSession` now re-arms from a sustained >.12 normalized pose/wrist/world-shape change for ≥160ms and ≥3 observations after completion. It preserves transition frames and starts another take without hiding hands. Unchanged held pose cannot re-emit; ≥600ms hand release still re-arms repeats. Existing quality, quiet completion, pause/hidden/unmount resets remain. These provisional boundaries do not constitute fluent continuous-language segmentation or measured accuracy.

Learn storage inventory: only `signcontributions`, including private/community states; no local persistent dictionary or trained-model file. `resetLearnData` previews status counts, snapshots Learn IDs and deletes only those IDs in ≤500-item batches; newly arriving records are preserved. CLI defaults to dry-run, requires --apply to mutate, prints counts only and uses existing MONGODB_URI. No public delete endpoint, collection/database drop or other collection mutation. Actual configured database operation on 2026-12-03: before private=10, deleted=10, remaining=0. No backup copy was made by this operation. Reload Learn/Conversation to discard any pre-reset in-memory dictionary.


## One-project Vercel preparation — 2026-12-03

Production now supports one Vercel project: `pages/api/[...path].js` delegates to lazy `handleApi`; `api/realtime.js` exports the native Node HTTP server. `ensureBackend`/`ensureRealtime` avoid DB/listen side effects during build. `lib/shared-realtime-store.js` provides transactionally persisted rooms and rate counters; `shared-games.js`/`shared-conversations.js` implement shared lifecycle; official Mongo adapter broadcasts across instances. Local standalone memory handlers remain available. Clients use `lib/client-server.js` for same-origin websocket transport, heartbeat and rejoin. Runtime Node24, maxDuration300, daily authenticated maintenance. See deploy/VERCEL.md for collections, deadlines and envs.

Validation: Node24.23.0 full suite **66/66 passed**; independent-server kill/rejoin, atomic coin settlement/refund and private API pagination on temporary Mongo replica set. Production Webpack build, Vercel CLI68.5.0 Turbopack build and generated routing/runtime/duration checks passed. Chromium159 synthetic Learn and Conversation fixtures passed; production HTTP smoke passed including same-origin API and camera/security headers. Initial sandbox listeners were blocked (EPERM), then tests ran with permission. A shared fixture initially raced stake acceptance against ready and timed out; corrected ordering passed in the full run. No synthetic results are webcam accuracy. Local Vercel dev with synthetic project ID returned PROJECT_UNAUTHORIZED; live deployment, actual phone, Atlas production access and Gmail delivery remain unverified. No real secrets bundled or live data changed.


## Live conversation latency — 2026-12-04

`lib/signs/recognition.js` now uses recognition version `personal-image-dtw-v3-live`. `repeatedCycle` derives one real, medoid-selected complete cycle only when at least three cycles have agreeing recurrence, meaningful excursion, return-to-start and DTW consistency. Retain the full template; max 500 templates (50 labels × 5 examples × full/cycle). No saved-schema change. `prepareSequence` caches motion ranges/excursion. `recognizeSequence(..., early=true)` checks complete trajectory, endpoint, stricter distance/margin and shared-prefix competitors.

`live-session.js` exposes probes after >=360ms, >=10 frames, >=180ms quiet, >=120ms since prior probe. `live-recognizer.js` requires two same-label probes >=120ms apart; accepted early result locks the existing held-pose/re-arm lifecycle. Existing 1200ms/650ms or 4900ms completion stays as fallback. Missing tracking resets evidence.

`recognition.worker.js` owns dictionary and live matching. `recognition-client.js` uses one in-flight + one newest queued frame, explicit finish after queued frame, generation checks and termination on dictionary/account replacement. Worker load failure has an explicit main-thread fallback; runtime failure is surfaced and stops camera. Model detection/drawing remain in the existing camera hook on the main thread. Matching worker is separate from MediaPipe model execution. Conversation updates text directly and exposes processing mode/cycle count/local timing only inside diagnostics.

Validation and benchmark results: see the 2026-12-04 implementation evidence in SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md. No database migration or live-data mutation.


## Simple camera-to-sentence surface — 2026-12-04

Conversation JSX/CSS now uses a compact header, camera and editable live sentence as the default two-panel view (stacked on phones). The duplicate video caption, prominent chat history and mode selection were removed from the default surface. Existing local/online text room/history/reply/send controls remain under a closed native details disclosure. Recognition worker, dictionary loading and insertion logic are reused unchanged.


## Camera-first Learn redesign — 2026-12-04

Learn now has its own scoped .learn-shell layout: compact navigation, Meaning/Record/Save progress, two bilingual inputs and one persistent camera/video/landmark viewport. Camera start is centered inside that viewport; tracking/stop and record/progress are camera overlays. A new reviewing state overlays LandmarkSequence replay in the same viewport after a valid take; original video/canvas refs remain mounted. Camera stop or successful save clears the review surface. Existing capture/model/codec/API logic remains.


## Shared Learn-style UI — 2026-12-04

Shared presentation now lives in components/studio/: PageHeader (compact navigation/actions), CameraStage (persistent mirrored video/canvas, centered start/loading and corner stop), CameraCountdown (centered countdown with accessible status), and LandmarkPlayer (v1/v2/v3 replay, example selection, play/pause/replay, no frame slider). Learn, Conversation and game matches reuse CameraStage; Learn/matches reuse CameraCountdown; Learn/library/community reuse LandmarkPlayer. app/studio.css is imported after globals.css by layout and supplies the common green surface tokens, Home/match/dialog controls and Rules accordion style. Camera/model lifecycle remains owned by each existing consumer.

Shared UI verification completed: 75/75 Node24 regression tests, Webpack and isolated Vercel/Turbopack builds, three headless Chromium interaction fixtures and production HTTP smoke passed. Screenshots reviewed; actual test cases, environment restrictions and provider/device limits are recorded in SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md.


## Realtime transport and mobile rooms — 2026-12-07

Native `api/realtime.js` and the frontend now share slashless Engine.IO transport (`addTrailingSlash:false`); the server also accepts legacy slash paths. Next automatic trailing-slash redirects are disabled because the observed live upgrade returned 308. GET `/api/realtime/health` checks shared backend/adapter readiness without exposing credentials. `lib/game-connection.js` owns bounded connection/room receipts; Home owns a single pending request and foreground reconnect. Free/no-challenge guests start accepted; wagers/challenges still require consent. No sample/schema change. [Exact files, evidence and deployment boundary](docs/REALTIME_FIX_2026-12-07.md).


## Account database readiness — 2026-12-07

server.js retains one bootstrap/client/store and calls lib/database-readiness.js after bootstrap. Healthy requests skip probing; stale requests share one client.connect + ping and await a fresh Mongoose connection/driver heartbeat. Shared socket authentication uses the same readiness boundary. No schema change.


## Browser and API efficiency — 2026-12-08

Added lib/client-requests.js (in-flight private read sharing / short public cache), lib/browser-storage.js (safe preferences and versioned tab-scoped room resume), components/use-page-title.js and lib/site-metadata.js. Learn lazily loads Community and mounts open-library players; account changes clear private page/worker state. Server adds ranking/sign-page indexes and a database-free guest account check. Root/route metadata, static OG PNG and icon are now present. [Implementation, measurements and rollback](docs/CLIENT_PERFORMANCE_2026-12-08.md).


## Provisional live text and fresh dictionary — 2026-12-08

Current recognition profile is personal-image-dtw-v4-live. Earlier endpoint probes (240ms / 8 observations / 100ms quiet / 80ms interval) expose a provisional word; >=2 agreeing checks over >=80ms plus the existing successful ten-frame finish commit it automatically. Resumed movement/tracking loss clears provisional evidence. Conversation uses the new video-loop scheduler and source media timestamps; MediaPipe remains synchronous and matching remains in its bounded worker. Saved schemas/codecs are unchanged. The user explicitly reset six sign documents; accounts remained 3→3. [Exact changes, reset result, measurements and limits](docs/LIVE_TRANSLATION_2026-12-08.md).


## Once-only continuous gestures — 2026-12-08

Current profile is personal-image-dtw-v5-continuous. New lib/signs/gesture-spotter.js runs ahead of quiet matching: bounded rolling windows / recent endpoints / configuration starts, strong whole-pattern gates, shared dictionary ambiguity ranking, boundary consumption and retained next-sign frames. Immutable weak feature caches avoid repeating raw extraction across windows; recognizePreparedSequence reuses prepared queries. The existing worker/backpressure, samples and stable-preview path remain. [Implementation and actual evidence](docs/CONTINUOUS_GESTURES_2026-12-08.md).


## Game gesture timing — 2026-12-08

New lib/game-gesture-lock.js reads camera quality and applies temporal class evidence. Home uses source-video scheduling, fresh per-phase evidence, one-send guards and an in-camera progress line. Paper/scissors ignore thumb state only in RPS. No server, storage or personalized-recognition change in this phase. [Files, policy, tests, measured timings and rollback](docs/GAME_GESTURE_LOCK_2026-12-08.md).
