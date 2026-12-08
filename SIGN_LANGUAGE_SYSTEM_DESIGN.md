# Personalized sign system — Phase 1 capture implemented; later features proposed

Latest user override: accepted gesture matches append directly without confirmation. See the final automatic-transcript section; older confirmation requirements are superseded.

Current status: later user-approved compression and personal conversation are implemented; see the final follow-up section. Earlier Phase 0/1 limitations are historical unless explicitly retained.

## Implementation boundary

Only Phase 1 is implemented. The current sample binary/metadata contract, conservative quality thresholds, per-slot review and diagnostics are specified in PROJECT_ARCHITECTURE. Sections describing private dictionaries, matching, practice, conversation and offline support remain proposals. The existing five repetitions are retained; separate held-out validation collection belongs to later phases.

## Product boundary and flow

Extend `/learn`, preserving community lessons and review as a separate tab/section. Default to **My signs** with search, Create sign and saved-label list. Recording and conversation each own the camera; only one active session at a time. Use familiar wording, large touch targets and text plus color feedback; support keyboard, visible focus, status announcements and reduced motion. Keep account access from the existing homepage until sign-in can be safely reused. Label this personalized gesture-to-text; community MSL remains separately reviewed.

```mermaid
flowchart TD
  A[My signs / custom label] --> B[Guided capture]
  B --> C[Quality check]
  C -->|retry| B
  C --> D[Review / remove / replay]
  D --> E[Private save / versioned templates]
  E --> F[Held-out practice]
  F --> G[Live conversation]
  G --> H[Candidate / uncertain / confirmed text]
```

## Browser pipeline

Camera → timestamped 1–2 hand frames → stable hand association → quality gates → versioned feature extraction → static templates or constrained DTW → reject/uncertain/stable result → phrase event. The backend stores dictionaries and validates data, not camera frames. Extract shared camera code for learn-only initially; retain game recognition independently. Add a small inference worker when profiling shows UI contention and the browser supports the frame-transfer path; use a throttled main-thread fallback.

Sample frame v2 retains image x/y/z, world landmarks when available, actual monotonic timestamp, detection/handedness score if available, presence/missing mask, stable hand slot and extraction version. SDK configuration thresholds are not per-frame quality scores. Do not invent confidence fields the SDK does not supply. CSS preview mirroring never changes source coordinates. Reset session state on camera/device switch, logout, route unmount, model error and recording cancellation.

## Normalization preserving meaning

1. Associate hand slots using handedness plus position continuity; ambiguous crossing or tracking loss creates a missing/uncertain interval, not a label swap.
2. For shape, subtract each wrist, scale by robust palm length and use world-space coordinates where reliable. Build a palm basis from wrist/middle MCP and index/pinky MCP. Reject degenerate/edge-on bases rather than dividing by tiny magnitudes.
3. Use local joint angles and normalized bone directions for shape. Retain palm normal/orientation in a **separate feature channel**, so orientation-dependent signs remain distinct. Do not globally rotate away meaningful orientation.
4. Preserve global image wrist trajectories and two-wrist displacement using a shared robust reference scale and camera aspect correction. Center/scale once per sequence, not independently each frame, to retain movement. Separate per-hand world coordinates do not give a shared global two-hand coordinate system.
5. Retain timing/speed features; resample for matching while masking gaps. Interpolate only short validated gaps; reject longer gaps. Mild smoothing must not erase rapid or small meaningful movement.
6. Handedness policy is explicit: exact left/right by default; optional mirror-equivalent variants only when the user approves. Dominant/non-dominant roles are learned metadata, not automatically interchangeable.

V1 compression is not a recognition feature space. Keep its reader for existing public samples. New personal recordings use v2; migration may derive image-only features from v1 but cannot reconstruct discarded world coordinates, quality, identity or missing frames. Require recapture before claiming v2 quality.

## Recording and quality gates

Initial guided collection: five training demonstrations (front twice, slight left rotation, slight right rotation, comfortable near/far variation) plus two separately captured validation demonstrations after saving a draft. User picks one or two hands, static/dynamic, and left/right policy. Never change hand count or handedness merely to satisfy angle variation. Keep rotations small enough to see fingers; user intentionally changes angle, the camera does not see hidden sides. Longer or ambiguous signs request more independent examples, not synthetic copies of the same capture.

Each sample has Ready → Countdown → Recording → Check → Review/Retry. For dynamic signs the user marks start/stop at first; later motion onset and completion may assist but require validation. For static signs record a stable hold plus entry/release. Show angle and coverage progress without technical sliders. Ask for complete signs, not arbitrary fixed frame count. Initial proposal: 1–6 second clips, adjustable only after measurements; capture target 15–30 Hz, not a guarantee. Capacity/version changes must not modify v1 constants.

Quality report includes detected/expected hand coverage, missing intervals, edge clipping (image landmarks near/outside bounds), minimum palm scale, extreme depth saturation, jump/velocity outliers normalized by frame interval, handedness ambiguity, usable frame count, duration, stable hold or complete motion, repetition similarity and nearest competing-label distance. A still sign is valid; do not reject it for lack of motion. Some valid two-handed signs can transition one↔two hands; support a declared phase pattern or mark unsupported rather than silently dropping the missing hand. Lighting is not directly measured from landmarks: report tracking quality or ask for a lighting adjustment, not a fabricated lux/brightness score.

Thresholds are configurable/versioned and tuned with held-out users/sessions. Block save for invalid structure, gross clipping, insufficient coverage or unresolved identity; warn and request another take for inconsistent repetitions. Present the exact reason. Allow individual remove/retry and landmark playback; no raw-video review is promised. A failed upload retains the in-memory draft, with optional explicit local draft storage and clear privacy notice.

## Recognition method

Start with per-user template matching. Static signs use robust feature summaries and nearest-template distance. Dynamic signs use multivariate, band-constrained DTW over shape, orientation and motion channels. DTW accommodates timing variation; it does not guarantee semantic recognition or good segmentation. Use hand-count/type gates, coarse descriptors and a small candidate shortlist before temporal comparison. Compare to several representative examples per label, not a single frame or an average that destroys motion.

Accept only when best distance is within that label's validated threshold **and** sufficiently separated from the next label. Otherwise show “not sure” or “no match.” A nearest known sign must never be forced when input is unrelated. Calibration uses training plus dedicated calibration examples and ordinary non-sign activity; final evaluation clips remain untouched. Uncalibrated similarity is a match score, not “95% confidence.” Without enough negatives, keep automatic insertion disabled and require confirmation.

Live state machine: paused → ready/neutral → capture candidate → completed → stable match/uncertain → emit once → wait for release/reset → ready. Tracking loss aborts the candidate; it is not completion. Static holds can repeat only after clear release, deliberate repeat control or explicit confirmation. Dynamic sequences use completion plus cooldown; a timer alone must not emit repeated held signs. Reset candidate buffers on dictionary/version changes. Record classification cost separately from MediaPipe cost.

## MongoDB models and private API

Reuse Account/AccountSession and Atlas. Keep SignContribution unchanged for community review. Proposed entities:

- **CustomSign**: ObjectId, ownerId, label (Unicode free text, 1–120 chars), description (≤500), kind static/dynamic, handConfiguration/phase pattern, handednessPolicy, sampleIds, revision, normalizationVersion, recognitionMethod, trainingStatus (draft/collecting/needs-validation/ready/needs-retraining), createdAt/updatedAt/deletedAt. Index (ownerId, updatedAt, _id); decide normalized-label uniqueness per owner in phase 1.
- **SignSample**: ownerId, signId, signRevision, role training/calibration/validation, encodingVersion, preprocessingVersion, compact landmark sequence, handedness/missing data, variation, durationMs, frameCount, qualityReport/version, capturedAt, acquisition/session/device metadata with no persistent device fingerprint. Separate collection avoids unbounded sign documents. Validate after binary decode, not only client-side.
- **RecognitionProfile**: ownerId, dictionaryRevision, featureVersion, methodVersion, label thresholds/margins, representative sample IDs, calibration state, configuration, timestamps. Derived cache, rebuildable; index owner/version. Editing/retraining publishes a new revision atomically after validation.
- **Conversation** (later opt-in): ownerId, bounded entries with event IDs/text/corrections, retention date/timestamps. Initial live text/history is session-only. Explicit clear/export, bounded server pagination if saved.
- **RecognitionEvent**: initial in-memory diagnostic (candidate, score, runner-up margin, latency, quality, emitted/rejected); persisted only with opt-in and retention. No every-frame writes, no raw camera image.

Proposed REST endpoints: `GET/POST /api/my-signs`, `GET/PATCH/DELETE /api/my-signs/:id`; `GET/POST /api/my-signs/:id/samples`; `DELETE /api/my-signs/:id/samples/:sampleId`; `POST /api/my-signs/:id/retrain`; `GET /api/recognition-profile`; `GET /api/my-signs/export`. Authenticate every call, derive ownerId from session, compound-filter owner+ID for both samples and signs, validate object IDs/enum/version before decode, return consistent 404 for another owner's record. PATCH/retrain include expected revision; reject conflicts with 409. Pagination and batch metadata load avoid repeated full dictionaries.

Initial design caps: 50 active signs/account, 20 samples/sign including held-out clips, ≤6 sec/clip at ≤30 Hz, ≤2 hands×21 points, initial 512 KiB upload cap per sample, explicit total owner storage budget. These are proposed limits to benchmark and revise, not current API constants. Export uses bounded JSON plus codec/version metadata and safe content disposition. Deletion uses a transactional tombstone then idempotent sample/profile purge; all reads exclude tombstoned signs and revoke cached revisions. Add account deletion handling before offering permanent cloud history.

## Practice and conversation

Practice selects a saved label and captures a new unseen demonstration. Show recognition result/match score with quality guidance. Track held-out outcomes separately; corrected recognition cannot silently become training data. A user explicitly opts into retraining with new recordings. Search supports custom sentences and any Unicode language, not a global fixed vocabulary.

Conversation uses a large camera and simple text strip; confirmed recognized labels append as editable text segments with undo, clear, pause/resume, manual correction and explicit repeat. Labels may contain a whole phrase. Saving/exporting history is deliberate. Dictionary swaps/logouts clear templates/history/worker state. Future two-way conversation can exchange confirmed text events over an authenticated channel with dictionary context; defer video calls, shared dictionaries and grammar generation. Hand traces alone do not translate full sign language.

## Performance and offline strategy

Measure baseline before optimization: detection FPS, matched clips/sec, p50/p95 model latency, feature and match costs, post-completion emission delay, UI long tasks and peak memory for 10/25/50 signs. DTW full cost scales with templates×sequence_length²×feature_dimension; fixed small bands/shortlists and bounded windows cap work. Use typed arrays and precomputed templates, one model instance, latest-frame scheduling and no frame queue. Worker fallback must maintain identical outputs.

Offline requires locally served compatible SDK/model/WASM assets, cached owner-scoped dictionary with permission and invalidation/version checks; until then say unavailable offline. Cloud auth/sync remains online. Do not silently enable persistent caches on shared devices. Pure camera/landmark processing stays local; upload only deliberate samples. Do not promise FPS or accuracy until measured on target mobile and desktop devices.

## Phase 1 design resolution

The plan's draft sample suggestions were resolved into a separate float32 v2 payload to avoid silently clipping depth or losing missing observations. Existing v1 data stays readable. Capture still samples at 10 Hz for 3/5-second takes while recording actual detection FPS; the proposed 15–30 Hz acquisition and continuous start/end recognition are deferred until physical-device profiling. Start/end completeness is an explicit per-take human confirmation plus duration/coverage gates, not an inferred semantic guarantee. No DTW, classifier, private collection, training or live conversation was introduced.

## Approved simplification: record a movement with two meanings

The later user request supersedes the manual hand-count selection and five-required-repetitions flow for new private recordings. Implemented: two label fields, automatic 1–2-hand capture, one-take minimum, optional extra takes/retry, playback, and private save/list within the existing collection. Retain strict configuration support for old captures. The new auto policy is a capture acceptance policy, not a recognition method; current source contract is in PROJECT_ARCHITECTURE. The rest of the dictionary CRUD, training/recognition, conversation and offline design remains future work. No label is inferred from movement yet.

## Approved implementation resolution: personal conversation and compression

The later explicit user request authorizes this follow-up, including same-device phone presentation first and a two-device online option. The current contract is in PROJECT_ARCHITECTURE; earlier private collection/retraining/profile designs remain future proposals, not deployed schemas. Reuse private SignContribution records and existing sessions instead of creating a second dictionary database.

Selected flow: Learn save → Conversation loads own examples → local image features + constrained temporal template distance → unknown/ambiguous/candidate → user confirms → editable bilingual text → big-text phone presentation or explicit room message. All first-version predictions require confirmation because no held-out calibration exists. Adding a stored example needs only a dictionary refresh; no global model retraining. Repeated saves with identical normalized meanings are one label, capped at five examples. Hand identity uncertainty can make an auto-accepted recording unsuitable for recognition; report skipped labels, preserve their saved data/playback.

Storage compression wraps existing bytes, asynchronously; recognition normalization/resampling is a separate derived cache and must never be called lossless storage compression. Existing v1/v2 payloads remain unchanged on decoding. Old records require no migration; rollback retains wrapper reader and may disable new compressed writes. Gzip-negotiated GET responses reduce wire size while preserving canonical JSON. Browser inference does not stream samples or frames to the backend.

Phone: large camera, actionable status, confirm word, editable sentence, show-to-person modal and nearby typed response. Online: authenticated two-device room using existing Socket.IO, only confirmed text explicitly sent; no camera/dictionary sharing. Sender retains text when sending fails. History is bounded, session-only and locally clearable; server has no history replay. Separate game namespace/state remains untouched.

Remaining design work: held-out calibration, negative/background clips, natural continuous-sign segmentation, optional worker under measured mobile contention, complete dictionary CRUD/export/budget/pagination and multi-instance rooms. Face/body-relative meaning cannot be reconstructed from the existing hand-only dataset.

## Fidelity/speed resolution

New v3 recording keeps up to 180 actual detections, targeting 30Hz over the existing five-second workflow. Store raw image/world Float32 values and timestamps without smoothing; new version/bounds preserve v1/v2 byte/quality compatibility. Client/server share high-rate recognition prerequisites and supported-time quality checks. Missing tracking is recorded and rejected, never filled with repeated old poses. One clear take remains savable, with 2–3 independent repetitions recommended; no manual hand choice.

Recognition v2 separates raw acquisition from derived adaptive smoothing and time+feature-path resampling to 32 frames. World-local shape augments image features only for a pair containing real world data; preserve image pose/trajectory/inter-hand position and use explicit image fallback. No fabricated depth or shared global world origin. Exact bounded DTW uses numeric loops, reused memory and safe early abandonment; candidate rejection and human confirmation remain required. Quiet completion is based on accumulated movement/time so high FPS does not prematurely end slow gestures.

Higher temporal fidelity increases payload/preparation cost; compression remains byte-lossless and size-bounded. V3 and recognition versions can evolve independently. Actual 30Hz is a target, not a device promise. Held-out real camera calibration, face/body cues, hand identity continuity under occlusion and stronger background-negative validation remain future acceptance work.

## User override: automatic text

The latest explicit request supersedes all earlier mandatory-confirmation design sections. Accepted saved-gesture candidates now append directly to text/captions; unknown and ambiguous attempts abstain without asking the user to choose. Keep edit/undo/pause and bounded memory. Completion-event deduplication plus held-pose suppression prevent accidental repeated words; sustained new motion re-arms the next isolated gesture on-camera. Deliberate sending to an online peer remains a separate action. This resembles dictation for the user's saved gestures, without claiming arbitrary/fluent sign-language translation or calibrated confidence.

The user requested a fresh Learn dataset. Only existing Learn documents are deleted by a snapshot-ID maintenance operation. Keep the recording architecture/schema, user sessions, wallets and games. Actual reset evidence is in IMPLEMENTATION_PLAN; adding new examples uses the unchanged Learn save flow.


## One-project Vercel preparation — 2026-12-03

Reuse existing Atlas for distributed room state, transactionally atomic wallet/results and official Mongo adapter change-stream broadcasts. Store durable deadlines rather than relying on instance timers; reconnect reloads snapshots. No Redis or new sign database. Personal sign formats/normalization/inference are unchanged. Private lists return ownerId plus bounded cursor pages (~3MiB); loaders enforce account identity and reject invalid/repeated cursors. Conversation text is explicit-send only; transient broker records are TTL-managed, with no durable message replay.

Validation: Node24.23.0 full suite **66/66 passed**; independent-server kill/rejoin, atomic coin settlement/refund and private API pagination on temporary Mongo replica set. Production Webpack build, Vercel CLI68.5.0 Turbopack build and generated routing/runtime/duration checks passed. Chromium159 synthetic Learn and Conversation fixtures passed; production HTTP smoke passed including same-origin API and camera/security headers. Initial sandbox listeners were blocked (EPERM), then tests ran with permission. A shared fixture initially raced stake acceptance against ready and timed out; corrected ordering passed in the full run. No synthetic results are webcam accuracy. Local Vercel dev with synthetic project ID returned PROJECT_UNAUTHORIZED; live deployment, actual phone, Atlas production access and Gmail delivery remain unverified. No real secrets bundled or live data changed.


## Live conversation latency — 2026-12-04

Pipeline: saved v1/v2/v3 examples → worker-local dictionary with original full sequence + conservatively verified representative cycle → observed camera frames → bounded worker queue → live session endpoint probes → whole-motion/endpoint and ambiguity gates → two stable predictions → direct transcript insertion. Keep existing late-completion path for ambiguous/unmatched early probes. Reject partial displacement and partial finger articulation using cached normalized range/excursion plus endpoint checks; do not lower final .3/.055 acceptance/margin. Early thresholds are stricter (.22/.075). Shared-prefix competitors block premature early words.

Derived cycles/profile exist only in page/worker memory and are rebuilt from current private records. Keep source landmarks, timestamps, codecs and storage intact. Load/stop/logout/disposal invalidate stale worker results. Worker prepares data and compares templates; camera MediaPipe/GPU lifecycle remains reused. Diagnostics distinguish comparison CPU time, observation duration, and worker round-trip; none is a recognition probability.

Validation and benchmark results: see the 2026-12-04 implementation evidence in SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md. No database migration or live-data mutation.


## Simple camera-to-sentence surface — 2026-12-04

Default workflow: load private Learn signs → choose MN/EN text → enable camera → recognized labels append directly into the editable sentence. Undo, clear and full-screen presentation are visible; no per-word approval or send action is needed for local translation. Local typed conversation and online rooms are secondary disclosures. Technical diagnostics/manual-finish are under a separate help disclosure. This joins recognized saved labels; it does not add grammar translation or arbitrary unseen-sign recognition.


## Camera-first Learn redesign — 2026-12-04

Minimal Learn path: enter MN/English meanings → centered camera start → record countdown/five seconds → replay in the same canvas area → retry/save. Only short labels and status/errors are shown; no explanatory hero or recording paragraphs. Optional five-take review/retry/delete/clear, saved library, community and diagnostics are collapsed. Camera preview remains mounted across the visual stages, preventing acquisition ref churn. Failed retries retain the previous valid sample and save remains available.


## Shared Learn-style UI — 2026-12-04

The accepted Learn visual language now extends to Home, matches, Rules and account dialogs. Home prioritizes game → create/join; optional stake/challenge and ranks/coin details are collapsed. Game roster/readiness remains above the camera, round results below; accessible manual input remains available. Camera activation is an explicit centered action in all camera routes; game rooms no longer request permission automatically on entry. Learn recording and game start countdowns share one centered overlay. Playback replaces the seek slider with play/pause and replay. Shared PageHeader keeps centered titles and compact navigation on phones.

Shared UI verification completed: 75/75 Node24 regression tests, Webpack and isolated Vercel/Turbopack builds, three headless Chromium interaction fixtures and production HTTP smoke passed. Screenshots reviewed; actual test cases, environment restrictions and provider/device limits are recorded in SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md.


## Realtime transport design correction — 2026-12-07

Preserve native Node WebSockets plus the existing Mongo shared store. Canonical client paths omit a trailing slash, and the server supports old slash clients; edge routing must never redirect an upgrade. Room creation waits for a connection and has a bounded response wait, with no automatic mutation replay after disconnect. Mobile visibility/pageshow/online events restore the saved room seat; formatted invite-code paste normalizes before maxLength. Camera/recognition remains independent and unchanged. [Transport details](docs/REALTIME_FIX_2026-12-07.md).


## Account database readiness — 2026-12-07

Database readiness is separate from one-time application initialization. Reuse the existing MongoClient and adapter; wait for fresh readiness and verify ping on stale instances. Share recovery among concurrent callers, bound the wait, remove listeners, and allow retry after failure. Do not recreate stores, refund pots, or rewrite Mongoose private state during recovery.


## Browser and API efficiency — 2026-12-08

Browser policy: HttpOnly account cookie; in-flight-only account sharing; short public leaderboard cache; versioned room token in sessionStorage (24h bound, explicit legacy migration); harmless language preference in localStorage. Cross-tab revision events carry no private identity. Private sample persistence stays in existing Mongo storage, inference stays browser-local. Titles/share metadata never include transcript, tokens or sign labels. [Implementation, measurements and rollback](docs/CLIENT_PERFORMANCE_2026-12-08.md).


## Provisional live text and fresh dictionary — 2026-12-08

Add a separate transient provisional-word channel before stable transcript insertion. Only endpoint/ambiguity-qualified matches can enter it; movement, tracking loss and lifecycle resets invalidate it. Send/presentation/undo operate on committed text. Use video presentation timestamps for camera sequence timing, native requestVideoFrameCallback with cancellation and RAF fallback, retaining the existing synchronous detector and bounded matcher worker. Same-label DTW incumbents provide an exact pruning bound; competing-label comparisons retain their margins. [Exact changes, reset result, measurements and limits](docs/LIVE_TRANSLATION_2026-12-08.md).


## Once-only continuous gestures — 2026-12-08

Spot strong complete patterns without requiring quiet. Retain <=180 frames /5.9s, probe near 64ms cadence, inspect newest plus two preceding endpoints, full/configuration/suffix candidate starts. Require ten observations, >=280ms, <=.12 distance, >=.1 competing-label margin, strict endpoint/range coverage and bounded extra-axis movement. Use cheap feasibility tests but rank against the full dictionary. Consume only the matched endpoint, replay newer frames into fallback and retain only three context frames while already-emitted hands remain held. Full-motion geometry also gates late live output. No raw sample/schema/database changes. [Implementation and actual evidence](docs/CONTINUOUS_GESTURES_2026-12-08.md).


## Game gesture timing — 2026-12-08

Game gesture locking stays separate from personalized sign matching: quality-gated geometric classification → bounded recent votes / supported intervals → confidence-based 320/500ms target → once-per-round valid client submission. Lobby/countdown cannot pre-arm it, long gaps clear pending evidence, and a current conflicting/absent pose cannot lock an old label. Share only the existing source-video scheduler; do not merge the game and conversation dictionaries. [Files, policy, tests, measured timings and rollback](docs/GAME_GESTURE_LOCK_2026-12-08.md).
