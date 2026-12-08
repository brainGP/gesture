# Sign language system audit — 2026-12-03

Latest user override: accepted gesture matches append directly without confirmation. See the final automatic-transcript section; older confirmation requirements are superseded.

Current status: later user-approved compression and personal conversation are implemented; see the final follow-up section. Earlier Phase 0/1 limitations are historical unless explicitly retained.

## Phase 0 baseline and Phase 1 status

The code has two separate capabilities: a geometric recognizer for fixed game gestures, and a community sign collection/playback page. `/learn` has two-hand tracking, five separate timed recordings, compact validated landmark storage, account-gated contribution, consent UI, reviewer access checks, and approved-only publication. These are source-verified paths, not end-to-end device proof. See PROJECT_ARCHITECTURE for functions and endpoints.

Personal dictionaries, private create/edit/delete/retrain/export, similarity search, practice scoring, live text recognition and conversation history are **not implemented**. A free-text meaning is already possible; its validation message asks for Mongolian but does not enforce a script. Community approval is not personal training.

## Baseline findings and remaining work

Phase 1 now addresses technical capture gates, explicit hand configuration, per-take review/retry/delete, v2 image/world/timing metadata, local metrics, Learn SDK/WASM alignment, and preview aspect matching. These were source and automated-test validated. Physical camera calibration and full device testing remain pending. The original findings below retain the baseline evidence; they must not be read as saying these implemented capture changes are absent. See PROJECT_ARCHITECTURE for the current sample/quality contract and IMPLEMENTATION_PLAN for actual results.

| Priority | Evidence and failure mode | Required action before release |
| --- | --- | --- |
| High | Existing contributions become public on approval; a private personal sample must not enter that route | Separate private models/APIs; explicit opt-in publication that creates a reviewed copy |
| High | Eight frames can pass despite partial hand, gaps, wrong hand count or inconsistent repetitions | Record missing detections and expected configuration; quality gate on client and server; reject visibly |
| High | Image landmarks only; no stored world coordinates, pose descriptors or per-frame confidence | Introduce versioned sample format; keep image trajectories plus local hand shape and orientation |
| High | Each frame follows SDK hand-array order; labels are not persistent identities | Track anatomical left/right with continuity and ambiguity rejection; never rely on array index |
| High | No segmentation, background-negative dataset or unknown class | Add start/end state, distance/margin rejection and no-output-on-uncertainty |
| High | Current 30-frame/10 Hz recording can miss fast transitions and truncate long gestures | New duration-aware capture policy; retain timestamps; benchmark adaptive 15–30 Hz targets |
| High | No private ownership tests or sign API integration tests found | Exercise two-user CRUD/sample/export access and reviewer isolation on an isolated database |
| Medium | Package resolves 1.2.3 while WASM URL fixes 1.2.2 | Pin compatible JS/WASM/model assets together before extracting shared camera logic |
| Medium | detectForVideo is synchronous on the UI loop | Measure frame cost/long tasks, throttle latest frames; use a worker only after compatibility testing |
| Medium | Model/WASM require external CDN; no asset cache/offline profile | Local assets with licensing/version metadata; offline feature detection and explicit unavailable state |
| Medium | UI records then resets all; no per-sample removal, search, progress, practice or sentence correction | Add staged workflow within existing /learn, camera dominant during capture |
| Medium | x/y drawing scales to the canvas while video uses object-fit:cover | Apply the video's actual crop transform to overlays; verify portrait/landscape device ratios |
| Medium | z clips at ±1 despite accepting ±1.5; playback clamps timing gaps | Report clipping, retain validity/timing in v2, preserve v1 reader; do not interpret playback as quality |
| Medium | Five-pending limit is count-then-create; no global sample/storage budget or pagination | Atomic quota reservation, bounded duration/bytes, paginated metadata and on-demand samples |
| Medium | GMAIL_* is unused; OTP route still requires Resend | Add explicit provider selection in a separately approved phase; no silent send/fallback |

## Recognition limitations

Distance and hand size: normalized image coordinates remove image resolution, not subject scale. Rotation: the game uses joint geometry, but learned examples have no orientation-aware matching. Left/right: handedness is stored but no canonicalization or explicit handedness policy exists. Two hands: detected and encoded, but no inter-hand dynamics/identity model. Movement: retained at sampled timestamps, not matched; missing detections can disappear from a sequence. Occlusion: predicted depth is not a sensor observing hidden fingers. Lighting/background: landmark robustness is unmeasured; no acceptance check for failures under these changes. Similar signs: there is no negative-class evaluation or ambiguity threshold.

Facial expression, body-relative location, head and torso motion are not captured. Hand-only personalized mappings can represent a limited user vocabulary, including arbitrary phrase labels, but cannot establish full MSL understanding or translation. Identical hand traces with different facial/body meaning cannot be resolved from the existing inputs.

## Privacy and security

Keep personal samples private by default; landmarks are movement data and must not be described as anonymous. Existing community consent is a UI boolean, not a persisted/versioned server consent record. Approved sample responses are intentionally public. Private sign ownership must be session-derived on every operation, including sample downloads and export; no supplied ownerId may authorize access. Ensure logout/user-switch clears client caches and workers. Export/retraining/deletion must invalidate cached templates. Bound points, timestamps, frames, samples, labels and rate limits before decode/DTW. Do not fetch a submitted source URL on the backend. Existing source links are user-supplied references, not verified linguistic evidence.

Use short retention for optional diagnostics; no raw video by default. Never put sequences, email credentials or OTPs in logs. Conversations may contain sensitive communication: start session-only, explicit save/export and clear controls. CORS is not authorization. Review cookie/CSRF/origin behavior before adding modifying APIs, especially credentialed cross-origin production access.

## Runtime and testing evidence

On 2026-12-03 the existing contribution/hand-recognition test files passed **11 tests**. They use synthetic geometric fixtures; they prove codec/shape logic, not real-world recognition accuracy. No held-out sign corpus, live FPS, measured latency, false positive rate or camera/device matrix exists in the inspected project. Do not reuse historical 15-test results as present-day validation of the newer learning code.

Capture still requests approximately 10 observations/sec through a timer. Actual detection FPS and stage timings are now measured locally in the browser; no physical webcam FPS or accuracy has been established during this implementation. Synthetic module measurements and simulated-browser evidence are recorded in IMPLEMENTATION_PLAN. The proposed measurement matrix and release gates are in IMPLEMENTATION_PLAN.

## Cleanup audit and executed cleanup

Keep `public/gestures/hand-atlas.png`: referenced by globals.css; all six components/ui modules are imported by app/page.jsx. Keep sign-contributions, hand-recognition, coin-wallet and resend-errors: runtime/test references exist. Keep learning CSS/page/client, lockfile and tests. At audit time no source file was proven redundant. A later explicit cleanup request authorized the removals recorded below. Layered CSS contains repeated selectors, but deleting a repeated rule can alter cascade/breakpoints; inspect computed styles before consolidating.

`node_modules/` and `.next/` are reproducible generated directories, not unwanted product source; removing them forces reinstall/build and may interrupt a running process. Proposed cleanup is limited to a verified reference inventory plus dry-run generated-artifact list. Do not remove the surrounding freeCodeCamp files: they are another application's source. Mail changes remain deferred. The later cleanup request authorized removal of proven unused project code; its scope and evidence are recorded below.

## Phase 1 remaining risks

Quality checks identify technical unusability rather than correct sign meaning or full anatomical visibility. Hand labels can still be wrong consistently; absent/duplicate/changing labels are conservatively rejected. Dynamic signs that intentionally change visible hand count are explicitly unsupported, not forced into one fixed count. Fast movements and edge-on poses may need retry; threshold calibration remains a device task. Five slots are preserved with optional slight-angle guidance; this is not a multi-camera dataset or a trained profile. Browser memory/drop counters are limited and no global performance claim is made.

Existing community contributions remain public only through the existing reviewer flow. Private dictionaries, quota races, consent persistence, pagination, recognition, background-negative evaluation, model offline caching and Gmail transport remain later work. Enlarging the body cap to 512 KiB is confined to the existing bounded sign contribution endpoint; general API body limits are unchanged.

### Authorized cleanup — 2026-12-03

- Deleted `app/rules/page 2.jsx`: older, superseded rules copy with no imports, route, build-manifest or runtime-trace references. The actual Next route is `app/rules/page.jsx`. The duplicate was tracked, so its history remains recoverable in Git.
- Removed 36 unused CSS selector branches for the retired LIVE badge, side-game icon, finger-bar illustration, old move icon and numbered badges. Mixed selectors retain the still-used branches. Active cascade rules and responsive overrides were not broadly consolidated. `app/globals.css` decreased from 46467 to 44363 bytes.
- Removed unused CardHeader, CardFooter, CardTitle, CardAction, CardDescription and CardContent definitions/exports from `components/ui/card.jsx`; repository consumers import only Card. Removed unused React namespace imports from card/input wrappers. Existing React JSX transformation was verified by production compilation.
- Retained `lib/utils.js` because `components.json` explicitly declares its tooling alias; retained all six UI wrapper files, runtime libraries, sign modules, artwork, tests and documented scripts. No unused dependency was established.
- Retained generated node_modules/.next directories because they are needed for installed tooling/current previews. No parent freeCodeCamp source, secret, dependency version or unfinished Phase 1 change was deleted.

Validation: production Webpack build passed; production HTTP smoke passed for home/rules/Learn and camera/security headers. Chromium 159 fixture checks passed for recording/review/retry/delete/submission, permission denial/retry, track-ended and countdown cleanup, mobile overflow, and no runtime errors. One initial navigation wait timed out; the test now waits for DOMContentLoaded and rerun passed. This change affects the test harness only. `git diff --check` and documentation checks passed. No physical-camera accuracy or performance claim is made.

## Simplified Learn follow-up

The user reported rejected recordings despite visible hands and requested automatic detection plus English/Mongolian meanings only. The old strict frame gate treated hand-count changes, low handedness confidence and a degenerate world palm basis as unusable capture; the UI also stacked correlated frame/coverage/gap errors. The new automatic configuration evaluates actual image-hand visibility independently, permits natural one/two-hand transitions and short gaps, and shows one actionable message. Strict explicit-count legacy configurations remain supported. Real-camera accuracy is still not established; permissive auto capture metadata must not be assumed to be recognition-ready or linguistically consistent.

The primary flow now saves private motion examples with both labels, using session-owned queries in the existing collection. No reference, mandatory five repetitions or public-review consent is required for private save. Owner-isolation and exclusion from public lessons are covered by the local MongoDB integration test. Limits remain: latest 50 private records returned, no edit/delete/export UI yet, no classifier, no continuous sign recognition. Existing community quota/privacy issues remain separate from private recording. Current acceptance/validation is recorded in IMPLEMENTATION_PLAN.

## Gmail delivery maintenance update

The later user request replaces the baseline Resend-only finding: Gmail SMTP is now implemented through Nodemailer and lib/email-delivery.js. The unused Resend classifier/tests were removed. The actual saved project .env had neither Gmail variable during verification; credentials must be saved in hand-games/.env (or supplied to the backend process). App password values were never printed. SMTP behavior is tested with transport stubs; actual delivery to an inbox remains pending. Dependency audit also reported five high-severity Socket.IO/engine.io/ws findings outside the new Nodemailer dependency; these were not auto-fixed or downgraded as part of the mail change.

## Current follow-up audit: compression, recognition and conversation

The later user-authorized follow-up implements personal template matching and phone/online conversation; old absent-feature findings above are baseline history. New data is compressed losslessly relative to canonical encoded bytes; no v1/v2 migration or re-quantization. Maximum inflation length, exact-size checks, checksum, raw fallback and backward read paths are tested. GET responses can gzip; no raw video or extra inference requests.

Recognition is an uncalibrated personal template matcher. Synthetic tests prove branching, codec behavior and controlled geometry only. No held-out real signer data, phone-camera accuracy, precision/recall, background false-positive rate or live model FPS was measured. Thresholds are provisional and confirmation is mandatory. Image-only features have depth/viewpoint limitations; unknown/ambiguous handedness, similar signs, occlusion, transitions and body/facial distinctions remain risks. Quiet-hold segmentation can finish a multi-part sign early; use manual finish/retry and additional examples. Continuous fluent signing is not claimed.

Privacy: private API derives owner from cookie session; template cache stays in page memory, resets on account changes; messages/presentation cleared on logout, camera stops on hidden/unmount/presentation. Online rooms revalidate sessions per event, bind messages to membership, rate-limit authenticated accounts, cap two peers/text/room count and expire after 30 idle minutes. Only sent text leaves the device. Codes are access invitations, not cryptographic identities; share privately. No durable/replay history or delivery exactly-once guarantee. Clear removes only local history. Single-instance backend and no automatic reconnect recovery. Existing collection quota/pagination/public consent concerns are not solved here.

Validation evidence and synthetic timing results are recorded in IMPLEMENTATION_PLAN. Existing Socket.IO dependency audit findings from mail maintenance remain separate; no claim of complete security or universal device support.

## Fidelity/speed follow-up findings and remediation

Verified bottlenecks: timer-driven 10Hz capture discarded most decoded frames; v2 capped at 60; 24 uniformly selected matching frames could miss a short articulation; quiet checks compared adjacent frames, letting slow motion finish early; world points were saved but never used by live matching; callback-heavy DTW recomputed complete distance paths for every template. Addressed with separate v3 detection-driven 30Hz-target capture, 180-frame bound, supported-time quality, 32-frame time/path resampling, cumulative quiet anchors, optional real world-shape channel and exact early-abandon/reused-row DTW. V1/v2 are not migrated. Tests cover these specific source failure modes, not population-level signing accuracy.

Remaining risks: model and camera FPS vary; main-thread MediaPipe remains synchronous; high-rate storage/load and initial profile preparation cost more memory/time. Raw Float32 is unchanged and cannot recover older quantization or infer occluded anatomy. Handedness score measures side classification, not anatomical landmark correctness. Low-pass and resampling remain derived heuristics and can affect very small articulation; physical evaluation is required. 1.2s quiet segmentation can still finish a multi-part sign before a later segment. No accuracy percentage, universal FPS, lighting robustness or complete sign-language understanding is claimed. More independent examples plus held-out negatives are still necessary; all words require confirmation. Existing owner/publication/room authorization and raw-video exclusion remain intact.

## Automatic transcript and dataset reset evidence

The user explicitly removed the confirmation requirement. Accepted matches now insert directly; wrong candidates can therefore become incorrect words before correction. Unknown/ambiguity thresholds remain; no artificial confidence or threshold relaxation. Undo/edit remain available and held-pose/completion-event duplication is blocked. Sustained pose change enables consecutive isolated signs without hiding hands, but short transitional poses and incomplete multi-part signing remain physical-test risks. No measured real-world accuracy is implied by browser fixtures.

Maintenance reset was requested explicitly: dry-run found 10 private Learn records in the configured database; apply deleted 10, remaining 0. Only signcontributions snapshot IDs were targeted; account, session, coin and match collections were not mutated by the tool. Temporary MongoDB tests verify protected collections and preservation of a newly inserted post-snapshot example. No raw recordings, secret values or labels were printed, and no backup was created by this reset. Previously open tabs may retain their page-memory dictionary until reload; no persistent user model cache exists.


## One-project Vercel preparation — 2026-12-03

Resolved deployment blockers: process-local cloud rooms, startup-wide shared-pot refunds, different-instance broadcasts, reconnect state and oversized sign-list responses. Security additions: shared event/handshake rate limits, per-event session checks, coin reconnect ownership, resume-key redaction and authenticated maintenance. Remaining risks: real Vercel upgrade/reconnect, Atlas permissions/network and Gmail delivery require external verification; best-effort broadcasts can be lost, chat has no replay. Broker stores text transiently with TTL. Existing dependency audit reports 5 high findings; no claim of a clean security audit. No real camera/recognition accuracy change or measurement.

Validation: Node24.23.0 full suite **66/66 passed**; independent-server kill/rejoin, atomic coin settlement/refund and private API pagination on temporary Mongo replica set. Production Webpack build, Vercel CLI68.5.0 Turbopack build and generated routing/runtime/duration checks passed. Chromium159 synthetic Learn and Conversation fixtures passed; production HTTP smoke passed including same-origin API and camera/security headers. Initial sandbox listeners were blocked (EPERM), then tests ran with permission. A shared fixture initially raced stake acceptance against ready and timed out; corrected ordering passed in the full run. No synthetic results are webcam accuracy. Local Vercel dev with synthetic project ID returned PROJECT_UNAUTHORIZED; live deployment, actual phone, Atlas production access and Gmail delivery remain unverified. No real secrets bundled or live data changed.


## Live conversation latency — 2026-12-04

Resolved measured sources of latency: matching started only after >=1.2s plus quiet endpoint, repeated demonstrations were compared as a single long clip, and template matching shared the camera/UI thread. New early endpoint probes, verified-cycle derivation and recognition worker address these. No model-quality or real-world accuracy claim.

Remaining limitations: cycle extraction requires >=3 consistent closed repetitions; irregular/noncyclic demonstrations remain full templates. Repetition can carry linguistic meaning, which this heuristic cannot infer. Some common prefixes must wait for distinguishing motion; early insertion cannot predict future movement. Quiet endpoint remains required (180ms plus repeated evidence), so this is not zero-latency arbitrary continuous sign translation. Fixed hand-only features/thresholds need physical-camera negative and held-out tests. Main-thread fallback can still block during matching; synchronous MediaPipe inference itself remains on UI thread. No network frame upload or raw video introduced.

Validation and benchmark results: see the 2026-12-04 implementation evidence in SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md. No database migration or live-data mutation.


## Simple camera-to-sentence surface — 2026-12-04

Simplified the translator surface to remove competing game branding, large chat history, mode tabs, duplicate captions and manual finish from the primary workflow. Retained explicit camera start, feedback/error states, labels/focus targets, editable text and all secondary conversation actions. Existing recognition/accuracy limitations remain. No data/model/backend changes in this UI phase.


## Camera-first Learn redesign — 2026-12-04

Removed Learn explanatory hero, duplicated camera controls below the preview and separate large review surface from the primary workflow. Centered start/loading action and camera-contained record/stop/countdown improve action placement. Kept quality/error feedback, explicit camera permission, accessible button/input labels, five optional repetition slots and existing recording guards. No accuracy, FPS or production-provider claims result from this UI redesign.


## Shared Learn-style UI — 2026-12-04

Removed the competing Home marketing/duel hero, duplicated camera placeholders/buttons and the landmark frame slider. Consolidated repeated UI into presentation-only components, preserving acquisition refs and matching/recording algorithms. Kept manual game input, readiness/stake acceptance, result/rematch, email OTP, optional repeats, library and community review. Primary behavior change: permission requests in matches now require the centered camera button instead of firing automatically on room entry. Backend/rules/wallet/dictionary schemas are unchanged.

Shared UI verification completed: 75/75 Node24 regression tests, Webpack and isolated Vercel/Turbopack builds, three headless Chromium interaction fixtures and production HTTP smoke passed. Screenshots reviewed; actual test cases, environment restrictions and provider/device limits are recorded in SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md.


## Vercel realtime follow-up — 2026-12-07

Live game upgrades reproduced 308 redirect, then 500 for the old server's unsupported slashless path. The local fix aligns both Engine.IO endpoints and removes the Next redirect. Learn detection is browser-local and did not establish game-server readiness. Formatted room-code paste truncation and unnecessary free-room acceptance were also fixed. 82/82 Node24 tests, isolated Vercel production build and independent desktop/mobile browser contexts passed; physical camera and updated public deployment remain separate verification. One live account probe returned 503 and a later probe 401: provider availability was not claimed fixed. [Evidence](docs/REALTIME_FIX_2026-12-07.md).


## Account database readiness — 2026-12-07

Reproduced false account 503 while the same MongoClient successfully answered ping: Mongoose 8.24.8 reports disconnected after a stale heartbeat in a frozen instance, while ensureBackend previously reused a fulfilled bootstrap promise. Local recovery is fixed; the public deployment still needs the user to deploy this change. Actual Atlas outage/authentication/network failures remain possible and are not diagnosed without provider logs.


## Browser and API efficiency — 2026-12-08

Removed unconditional closed-Community fetches and hidden landmark decoding. Fixture startup requests 3→2; hidden canvases 2→0. Three real temporary-Mongo query plans used compound indexes with 20 documents examined for 20 results. Private sign/auth responses remain no-store; no offline dictionary was introduced. Production Atlas timings, field loading metrics and social-platform cache refresh remain unverified. [Implementation, measurements and rollback](docs/CLIENT_PERFORMANCE_2026-12-08.md).


## Provisional live text and fresh dictionary — 2026-12-08

Addressed invisible first predictions, avoidable endpoint waiting and callback-time camera cadence. Full 105/105 tests, final production/browser checks passed. Synthetic sensor timeline: static 500→366.7ms committed (266.7ms provisional); one-second motion 1320→1200ms committed (1120ms provisional). No universal matching CPU speedup or real phone accuracy improvement is established. Existing general-language/occlusion/handedness/unknown limitations remain. Explicit Atlas reset removed six private sign documents and preserved all three users; fresh held-out validation data is now needed. [Exact changes, reset result, measurements and limits](docs/LIVE_TRANSLATION_2026-12-08.md).


## Once-only continuous gestures — 2026-12-08

Reproduced the remaining v4 pause dependence: two complete once-only moving signs yielded no words without endpoint holds. Fixed with continuous spotting and consumed boundaries. Added whole-motion checks for late live candidates, retention bounds and long-held-pose departure deduplication. 115 tests and both continuous/regression browser suites passed; no physical-camera accuracy percentage is available. Similar prefixes/count-sensitive cycles, occlusion, very brief gestures, large dictionaries and natural coarticulation remain validation risks. [Implementation and actual evidence](docs/CONTINUOUS_GESTURES_2026-12-08.md).


## Game gesture timing — 2026-12-08

Game locking independently required 1100ms and reset after one bad frame. Replaced with supported-time confidence/dominance gating, brief-gap tolerance, clear choice switching and fresh room/game/phase context. Physical-camera accuracy remains unmeasured; 127 regressions, production build and 12 game-camera browser cases passed, as did existing Studio regression. [Files, policy, tests, measured timings and rollback](docs/GAME_GESTURE_LOCK_2026-12-08.md).
