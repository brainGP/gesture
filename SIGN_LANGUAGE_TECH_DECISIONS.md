# Technical decisions — proposed 2026-12-03

Latest user override: accepted gesture matches append directly without confirmation. See the final automatic-transcript section; older confirmation requirements are superseded.

Current status: later user-approved compression and personal conversation are implemented; see the final follow-up section. Earlier Phase 0/1 limitations are historical unless explicitly retained.

Status: Phase 1 capture approved and implemented; later recognition and dictionary decisions remain proposals. Existing facts live in PROJECT_ARCHITECTURE, findings in AUDIT, algorithms/contracts in DESIGN, execution and evidence in IMPLEMENTATION_PLAN.

## Recognition alternatives

| Option | Fit for this source | Decision |
| --- | --- | --- |
| A: normalized geometric features | Existing joint-angle game module establishes reusable mathematical ideas; static personal sign shapes need richer features | Start here for static templates; do not turn game extension bits into a sign vocabulary |
| B: multivariate DTW | Current codec already stores timestamps/sequences; nearest templates need no global neural retrain | Use constrained DTW for bounded isolated dynamic signs; preserve orientation and motion channels |
| C: static classifier (kNN/SVM/small MLP) | Few per-user examples and new labels arrive incrementally | Nearest templates first; add a trained classifier only if held-out evaluation warrants it |
| D: LSTM/TCN | Requires enough independent temporal examples, negatives and a training/export pipeline absent here | Defer; reconsider if segmentation or vocabulary scale defeats templates |
| E: hybrid features + temporal templates + rejection | Covers existing static/dynamic goals with inspectable behavior and incremental labels | Selected; correctness depends on data, segmentation and calibration rather than model names |

DTW handles differences in sequence timing through alignment. It can also over-align unrelated movements; use bounded warping and rejection thresholds. This design conclusion is project-specific engineering judgment, not a measured accuracy guarantee. Primary background: [Keogh and Ratanamahatana, Exact indexing of dynamic time warping](https://alumni.cs.ucr.edu/~ratana/KAIS04.pdf).

## Keep orientation and hand identity explicit

Translation/scale normalization should not erase useful palm orientation, hand roles, image trajectories or inter-hand relationships. Keep shape in a local palm frame while retaining pose as a channel. Do not concatenate independent hand-centered world coordinates as if they were a shared scene frame. Verify mirror/left/right conventions on physical devices. Image-only v1 samples lack enough metadata for a trustworthy automatic feature migration; preserve reader and request retraining when necessary.

## Keep browser inference and the existing backend

Use current MediaPipe and Mongoose. New personalized features are pure modules, with optional worker after profiling. Cache representative templates by owner+dictionary revision; adding a sign updates that profile, not a shared model. Limit dictionary size, candidate count, sequence length and DTW band. No stream of frame uploads or WebSocket recognition backend. Existing Socket.IO games remain independent.

Google describes Hand Landmarker output as image landmarks, world landmarks and handedness. Its web detection calls are synchronous; background processing is an option when UI contention occurs. These are SDK capabilities, not project benchmarks. Primary references: [Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web), [MediaPipe tasks execution guidance](https://developers.google.com/edge/mediapipe/solutions/tasks). Project targets and actual measurements are deliberately separate in IMPLEMENTATION_PLAN.

## Data and publication

Reuse Atlas but create private CustomSign/SignSample collections; preserve approved SignContribution/public learning. Publication must be explicit and reviewed, never inferred from personal save. Store timestamped landmarks/versions/quality and no raw video by default. Keep v1 codec; define v2 separately to avoid corrupting existing records. Add optimistic revisions, owner checks and cache invalidation before edit/retrain/delete. Raw video may be reconsidered only for a clear evaluation need, opt-in consent, retention and access controls.

## Conversation scope

Emit a saved label after validated completion and release detection. Explicit phrases are allowed. No sentence grammar generation or full MSL translation claim. Begin history in session memory and opt into durable storage later. Continuous natural signing and linguistic nonmanual features need a different data/evaluation investment. Accuracy targets must include unknown/background motion and held-out sessions, not training playback.

## Guided angles instead of imaginary multiple views

Use sequential front/slight-left/slight-right/distance recordings from one webcam. Do not infer unobserved sides as truth. Different orientation can change a sign's meaning; collection must vary viewpoint modestly while keeping user intent and specified hand roles. A quality signal can reject uncertainty; it cannot recover missing anatomy.

## Authentication and email

Keep existing account sessions for owner isolation. Gmail variables are currently unused and absent from the inspected hand-games/.env. Implement mail-provider selection only in an approved maintenance phase. Google's [app-password guidance](https://support.google.com/accounts/answer/185833) states that app passwords require two-step verification and may be unavailable for some accounts; do not equate config presence with SMTP success. Actual OTP delivery remains unverified. Do not request secrets in chat.

## Cleanup decision

The original audit found references for all six UI wrapper files, the hand atlas and runtime libraries. A later authorized cleanup proved the old rules copy, retired CSS selectors and unused Card helper exports unnecessary; see the executed cleanup record in AUDIT. Keep tests/lockfile/sample configuration. Do not delete the host freeCodeCamp project. Defer generated-directory cleanup and repeated CSS consolidation until there is evidence and a scoped list. Phase 0 changes were Markdown only. Phase 1 changed only capture/versioning/diagnostics and related validation; later authorized cleanup is recorded in AUDIT; no cleanup was part of Phase 1 itself.

## Revisit triggers

- More than 50 labels or unacceptable measured matching latency: profile shortlist/caches, then evaluate alternative classifiers.
- Similar labels fail rejection/recall: more varied independent captures, orientation/body cues or explicit confirmation; do not simply lower threshold.
- Two-hand association failures: improve tracking and mark unsupported signs pending data.
- Mobile UI blocks: worker and model asset strategy with browser compatibility measurements.
- Need full language conversation: add linguistic expertise, nonmanual features and a representative consented corpus before choosing temporal models.
- Need offline cloud-like behavior: explicit owner-scoped local cache/sync and shared-device privacy model.

## Phase 1 decisions implemented

- Preserve camera initialization/detection lifecycle and game code; extend the Learn client rather than rewriting MediaPipe or extracting a generalized camera framework. No worker or dependency was added to the application.
- Use fixed five slots with transactional UI replacement (a failed take keeps its predecessor). No persistent private dictionary or raw video storage.
- Introduce v2 Float32 binary image/world data with 0-hand observations, metadata and server-recomputed quality. Keep v1 codec unchanged and dispatch explicitly by version. Expand only the contribution body cap to 512 KiB. This is existing-pipeline compatibility, not new community publishing.
- Expose conservative expected-count/identity/visibility/timing checks. Reject insufficient captures; require human completion review because quality cannot establish semantic start/end. Preserve orientation/wrist channels; no rotation/mirror equivalence, DTW or sign matching.
- Use real local stage timers and bounded diagnostics; report unavailable browser counters honestly. Temporary Playwright tooling was installed under /tmp, not in application package files. Browser tests deliberately substitute landmark outputs in served test responses; application code has no test model hook. These are UI/lifecycle tests, not model accuracy measurements.
- Correct a pre-existing game test race by waiting for the actual joined-player snapshot with its existing eventWhere helper; no game server behavior was altered.

## Follow-up decisions: automatic capture and private bilingual save

User requested no hand selector, fewer controls and saving a movement with English and Mongolian meanings. Use a separate auto configuration/quality policy instead of loosening existing explicit-count samples silently. Check image palm size independently from world-space feature extraction; world basis/handedness uncertainty is not equivalent to missing hands. Preserve actual per-frame hand labels/counts and do not promise robust recognition. A neutral natural variation replaces unrequested angle labels.

Use the existing SignContribution collection with a private status and session-filtered save/list APIs. Public lessons/review continue to require approved/pending status respectively, so personal Save cannot publish. This keeps the storage change narrow while allowing later extraction to separate collections if full dictionary CRUD/scaling warrants it. One accepted take is enough to store a labeled movement; multiple examples/held-out evaluation are still necessary for any future recognition claim.

## Mail decision superseding the earlier maintenance proposal

At the user's explicit request, Gmail SMTP replaces Resend rather than adding provider selection/fallback. New runtime dependency: Nodemailer. Authentication uses user/pass (not password), whitespace-stripped 16-character app password, TLS port 465 and explicit timeouts. No real mail is sent by tests. Existing account sessions and sign capture are unchanged. Old Gmail-not-implemented statements above describe the baseline; current runtime behavior is in PROJECT_ARCHITECTURE.

## Implemented follow-up decisions: lossless storage and conversation

The user's later request approves personal matching/conversation beyond Phase 1. Use existing private records, MediaPipe and Socket.IO; no neural runtime, training dependency, new database or persistent conversations. First priority is phone gesture-to-text with big-text presentation; authenticated two-device text rooms are also supported.

Compression experiment compares native DEFLATE 1/3/6 with Brotli 4. Brotli 4 was somewhat smaller/faster to encode on synthetic traces, while DEFLATE 1 decoded faster and has checksum, mature support and a simpler existing-format wrapper. Select DEFLATE 1 for fast small-record reads and minimal server work; retain raw payload when compression expands. No claim that it is universally fastest. Do not introduce lossy coordinate rounding/downsampling to make files smaller. Lossless means byte equality of existing Float32/v1 payloads, not restoring JS-double precision or hidden anatomy. Gzip level 1 for negotiated sign GET wire responses; HTTP clients keep the same decoder.

Choose consistent image-space features for all examples/live frames, preserving shape, orientation, motion and hand relationship. World data is retained losslessly but not mixed with image-only legacy/live features. Banded DTW avoids global retraining and fits bounded private examples; no generated confidence probability or auto insertion. Bootstrap thresholds are versioned but uncalibrated; each candidate needs a deliberate confirmation. Async dictionary preparation yields between signs, then matching occurs only on completed takes. Worker remains a profiling-triggered follow-up, not an unmeasured performance claim.

Primary research: [Node zlib API](https://nodejs.org/api/zlib.html) for asynchronous native codecs, compression speed/size tradeoffs and maxOutputLength; [Schneider et al., 2019](https://arxiv.org/abs/1906.12171) for keypoint+nearest-template DTW gesture matching (their results are not this app's accuracy); [Google Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web) for landmark/handedness outputs and synchronous web detection. Selection and thresholds here are engineering decisions validated only to the extent documented in implementation evidence.

## Fidelity/speed decisions (implemented)

Choose an explicit v3 high-rate contract rather than enlarging v2 silently. Preserve the existing Float32 precision/shape/metadata and lossless wrapper; improve temporal information with up to 180 real observations. Keep old quality/bounds and readers. Increase only sign upload/storage limits to their documented bounded sizes. Do not synthesize new frames from stale camera results. Evaluate quality over supported time as well as frame count, because variable observation density can otherwise conceal missing tracking.

Use actual SDK world-local shape as an optional paired channel; never fabricate it for old/image-only samples. Keep pose and two-hand motion in the image scene, because per-hand world origins are separate. Add mild elapsed-time/adaptive smoothing only to matching features and retain a fixed 32-frame time+path representation. This costs additional feature preparation but preserves brief motion and timing variation. No neural model/dependency/training pipeline.

Optimize exact DTW with numeric loops, row reuse and nonnegative-cost row-minimum early abandonment. A cost threshold of .355 is the .3 candidate boundary plus .055 ambiguity margin; paths already above it cannot affect an accepted result's competitor decision. Unit tests compare qualifying bounded/unbounded distances. Background: [Herrmann and Webb, Early Abandoning PrunedDTW](https://arxiv.org/abs/2010.05371). These are our bounded multidimensional implementation choices, not a claim to reproduce that paper's algorithm or speed results. SDK outputs and synchronous web inference: [Google Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web).

No measured real-world accuracy exists yet. Keep confirmation and rejection thresholds rather than loosening them to appear faster. Revisit worker scheduling, identity association and thresholds after physical phone/desktop measurements; actual 30Hz and confidence calibration are not established by synthetic tests.

## Latest product decision: direct text, no confirmation

The user explicitly requests a dictation-like gesture-to-text flow. This overrides previous confirmation gates while retaining accepted-distance and competing-label rejection. Insert accepted candidates directly, preserve editable/undoable text, suppress duplicate completion events and held signs, and re-arm on sustained new pose/motion or hand release. Ambiguous/unknown input produces no word and no word-choice prompt. Keep online sending explicit; local recognition does not authorize automatic message transmission.

Reset only Learn's existing collection, preserving all application code, accounts and game/wallet data. A default-dry-run CLI with an explicit apply flag and ID snapshot makes the operation inspectable and bounded; test it on temporary MongoDB before use. The user's fresh-start request authorizes deleting the inspected 10 private Learn records; no additional runtime admin API or general reset capability was introduced.


## One-project Vercel preparation — 2026-12-03

Selected official Mongo adapter + Atlas transactions over an additional Redis service: reuses existing credentials and supports broadcast plus durable room lifecycle. Vercel native Node WebSocket server export with websocket-only clients follows current official docs; bounded function lifetimes require heartbeat/rejoin. Keep memory mode for standalone/offline development, explicitly separate from shared production authority. No model, codec or recognition changes. DB events are temporary transport, not chat history. Details and official references in deploy/VERCEL.md.

Validation: Node24.23.0 full suite **66/66 passed**; independent-server kill/rejoin, atomic coin settlement/refund and private API pagination on temporary Mongo replica set. Production Webpack build, Vercel CLI68.5.0 Turbopack build and generated routing/runtime/duration checks passed. Chromium159 synthetic Learn and Conversation fixtures passed; production HTTP smoke passed including same-origin API and camera/security headers. Initial sandbox listeners were blocked (EPERM), then tests ran with permission. A shared fixture initially raced stake acceptance against ready and timed out; corrected ordering passed in the full run. No synthetic results are webcam accuracy. Local Vercel dev with synthetic project ID returned PROJECT_UNAUTHORIZED; live deployment, actual phone, Atlas production access and Gmail delivery remain unverified. No real secrets bundled or live data changed.


## Live conversation latency — 2026-12-04

Research-first decision: keep browser template DTW and add conservative cycle derivation + endpoint spotting rather than a neural temporal model or speculative prefix-to-word output. Raw landmark records stay byte-identical. Three coherent cycles and verified return-to-start reject monotonic sweeps and one long wave; medoid preserves an observed motion instead of averaging away detail. Retaining the full template supports recordings that cannot be segmented safely. This cannot infer whether repetition itself changes a sign's meaning.

Move dictionary preparation and matching to a module Web Worker, with explicit fallback and bounded newest-frame backpressure. Google documents synchronous web MediaPipe processing; this work deliberately moves matching only, preserving the working camera/model pipeline. Sensor-time output gains come primarily from removing unnecessary endpoint waiting, not claims of faster model inference. Source: https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web . Online spotting/noisy boundaries: https://jmlr.org/papers/v15/nguyendinh14a.html ; keypoint DTW: https://arxiv.org/abs/1906.12171 . These papers motivate choices; their measured results are not transferred to this project.

Validation and benchmark results: see the 2026-12-04 implementation evidence in SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md. No database migration or live-data mutation.


## Simple camera-to-sentence surface — 2026-12-04

Use progressive disclosure with native details instead of deleting working online/typed conversation functionality. One editable sentence is the primary output; avoid rendering the same sentence both over the camera and in a competing chat panel. Camera/worker lifecycle, explicit online sends, private dictionaries and auto-insertion semantics remain unchanged.


## Camera-first Learn redesign — 2026-12-04

Use one persistent camera viewport with an optional in-place replay overlay rather than mounting separate acquisition/review pages. Preserve live MediaPipe/capture logic and previous-take retention; stop stays available during review, and leaving review does not destroy stored examples. Use small step labels plus semantic input labels and icon accessibility names; “textless” applies to explanatory UI, not actionable errors or screen-reader labels. Scope CSS to Learn because Conversation imports shared learn.css.


## Shared Learn-style UI — 2026-12-04

Reuse camera presentation without merging distinct recognition pipelines: game gesture classification and personal Learn/Conversation matching retain their working lifecycle/functions. CameraStage accepts refs, active/busy state, callbacks, localized labels and overlay children. Shared countdown is informational, not a slider or model timer; authoritative match timing still comes from the server. LandmarkPlayer uses existing decoding/playback timing with play/pause/replay and optional example selection. Choose progressive disclosure for secondary controls rather than deleting existing functionality. No dependency or database change.

Shared UI verification completed: 75/75 Node24 regression tests, Webpack and isolated Vercel/Turbopack builds, three headless Chromium interaction fixtures and production HTTP smoke passed. Screenshots reviewed; actual test cases, environment restrictions and provider/device limits are recorded in SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md.


## Decision: match Engine.IO URL normalization to Vercel routing — 2026-12-07

A real upgrade returned Next's 308 removal-of-slash redirect; an old slashless probe then failed at the server. Set addTrailingSlash=false on both ends and skipTrailingSlashRedirect=true in Next. Keep compatibility with slash clients. No alternate host/Redis/WebSocket library was introduced: current Vercel supports native Node Socket.IO with Fluid Compute and Mongo already coordinates rooms. Do not automatically replay a create after a disconnect because the server may have committed it. The new readiness endpoint returns only safe status; existing Origin validation is retained. See [evidence/limits](docs/REALTIME_FIX_2026-12-07.md) and [official Vercel guidance](https://vercel.com/docs/functions/websockets).


## Account database readiness — 2026-12-07

Keep the cached bootstrap and driver pool, but independently await readiness when Mongoose reports stale/disconnected. Listen to public serverHeartbeatSucceeded as well as connected: a stale getter does not necessarily emit a new connected event. Do not patch private heartbeat fields or repeatedly call mongoose.connect, which can replace a stale client. Failure remains 503 with safe name/code logs and Retry-After; no credentials are logged.


## Browser and API efficiency — 2026-12-08

Prefer bounded public caching and private revalidation over storing account/sign responses in persistent browser caches. Use sessionStorage for room-resume scope, preserving legacy values until a successful migration write. Add only indexes matched to actual equality/sort pagination queries, retaining current unique/TTL indexes and avoiding index drops. Generate share metadata/images with Next conventions; dynamic tab titles contain only generic activity. Existing MediaPipe/CDN loading stays lazy and camera-initiated. [Implementation, measurements and rollback](docs/CLIENT_PERFORMANCE_2026-12-08.md).


## Provisional live text and fresh dictionary — 2026-12-08

Prefer speech-like provisional display plus automatic stable insertion over guessing partial trajectories or weakening distance/margin rejection. Reduce only measured endpoint/evidence waiting, keep the successful ten-frame finish requirement, and clear pending evidence when movement resumes. Source-frame scheduling avoids conflating UI scheduling delays with gesture time; detection remains on the main thread, so no detector-worker/FPS claim is made. The measured completed-match CPU run has normal variation and a worse 50-label p95, recorded without claiming a universal CPU gain. The destructive sign reset was explicitly requested and affects data separately from code rollback. [Exact changes, reset result, measurements and limits](docs/LIVE_TRANSLATION_2026-12-08.md).


## Once-only continuous gestures — 2026-12-08

Add a bounded gesture spotter around existing geometric/DTW recognition rather than merely removing the quiet timer or replacing MediaPipe. High-confidence dynamic patterns can commit directly; stable/provisional fallback remains. Whole-dictionary ranking preserves alternative-label ambiguity after cheap geometry feasibility checks. Bound context while held to prevent retrospectively re-emitting the old word during departure. Weak-cache raw descriptors but clone mutable feature arrays for each derived window. Sensor-time streaming success and CPU overhead are measured separately; no universal accuracy or phone performance claim. [Implementation and actual evidence](docs/CONTINUOUS_GESTURES_2026-12-08.md).


## Game gesture timing — 2026-12-08

Use actual supported classification intervals and recent dominance rather than a fragile continuous-label timer. Keep confidence as an uncalibrated geometric heuristic; strong poses can lock faster, weak poses wait. Preserve thumb significance in exact finger/count games while accepting relaxed-thumb paper/scissors. Use source video timestamps and fresh active-round context to prevent stale preview evidence or wall-time-only locks. [Files, policy, tests, measured timings and rollback](docs/GAME_GESTURE_LOCK_2026-12-08.md).
