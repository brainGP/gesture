# Faster, steadier game gesture locking

## Before / Action / After

Before: app/page.jsx required one continuously identical classification for 1100ms. Any missing/changed frame reset the timer, so intermittent tracking could delay the choice indefinitely. Geometric confidence was returned by the classifier but did not influence locking. Lobby preview and gameplay shared candidate timing. Paper/scissors also required a specific thumb state.

Action: extract a small game-specific temporal evidence controller, quality-check camera observations, use source-frame scheduling, and retain the current one-hand MediaPipe model and server move protocol. Preserve unrelated Learn/Conversation work.

After: clear gestures normally lock in approximately 0.33 seconds at 30Hz; moderately clear gestures require about 0.5 seconds. Brief missing/misclassified frames pause evidence instead of erasing a useful hold. A sustained new choice replaces the candidate; it cannot accidentally lock the previous pose on the changing frame. A small progress line and hold/unclear feedback appear in the existing camera badge.

## Lock policy

`lib/game-gesture-lock.js` exports `readGameGesture` and `createGameGestureLock`:

- `readGameGesture` rejects absent/invalid points, excessive clipping outside [-.06,1.06], palm image span <.035 and a provided handedness score <.6. It then uses the existing 3D/world-preferred joint-angle/reach classifier.
- Classification confidence is a **geometric heuristic**, not a calibrated probability. Values below 55 cannot contribute to automatic lock.
- Recent evidence window: 240ms. The chosen ID needs >=80% recent dominance, matching current-frame evidence and enough actual observations.
- Clear evidence: recent mean >=80 and current confidence >=75; require 320ms supported time and >=6 total matching observations.
- Moderate evidence: require 500ms supported time and >=8 matching observations.
- Credit only consecutive valid observations of the same candidate, capped at 100ms per interval. Missing/conflicting observations do not earn support. A single stale frame cannot complete a timer.
- A different choice must persist >=80ms across >=2 observations before replacing the candidate; it carries only its own supported observations. During that transition the previous ID cannot lock.
- Missing classifications >150ms clear a pending candidate. A source-frame gap >250ms clears pending evidence. An already-locked active round retains its once-only latch even after a long camera gap.
- Context changes (room/game/round/phase) and active/inactive transitions clear evidence. Lobby/countdown preview never pre-arms gameplay. Reset/stop/unmount release state.

At low FPS, the observation minimum and interval cap intentionally require more elapsed time. The 0.33/0.5-second figures describe steady 30Hz synthetic input, not every phone/browser condition.

## Classification and lifecycle changes

`lib/hand-recognition.js`: Paper requires the four long fingers extended; scissors requires index/middle extended and ring/pinky folded. Thumb state is ignored for these two RPS choices, including their confidence calculation. Rock still requires a fist; a thumbs-up is not treated as rock. Exact five-finger Huruudah/count/guess semantics remain, verified for all 32 extension masks.

`app/page.jsx`: integrates the controller, requests up to 30 camera FPS and reuses `startVideoFrameLoop` (native video-frame callbacks, animation fallback). Model timestamps remain monotonic performance.now; evidence uses source video time. Malformed frames do not crash skeleton drawing. Camera stop/unmount cancels the matching scheduler before closing the model/tracks. The phase reset includes room code and game as well as round/status.

`play` now checks current phase, current player, elimination/hasPlayed state, move validity and the per-round committed key before sending. Manual and camera selections share that guard. No automatic replay, backend change or camera/frame upload was introduced. The local badge indicates the existing client submission flow; network/Atlas/server acknowledgment latency is separate.

`app/studio.css`: a thin progress indicator in the existing badge; no layout or design-language replacement. `tests/fixtures/game-hand.js` shares the existing synthetic hand geometry with unit and browser tests.

## Actual results

Environment: macOS arm64 / Apple M2, Node 24.23.0, Chromium 159.0.8154.6, isolated Vercel production build. Temporary MongoDB tests and local Socket.IO servers only; no real user data/email, production deployment or physical camera were used.

| Check | Result |
| --- | --- |
| Full Node suite | **127 passed, 0 failed/skipped**, about 36.4s |
| Production Vercel build | Passed |
| Generated realtime routing | Passed |
| Focused classifier/controller suite | 18 passed |
| Camera game browser | 12 passed: RPS, relaxed-thumb variants, all five fingers, count and guess |
| Existing Studio browser | Passed: desktop/mobile, auth fixtures, camera permission/retry, countdown, manual bot match, result/rematch, friend join/leave, cleanup and Rules |

The camera browser test captures actual outgoing round:move packets against a real local standalone Socket.IO backend. It holds the preview through lobby/countdown and asserts no premature send, the expected move ID, one send per round and track cleanup on leaving.

| Synthetic camera case | Time from server match-start event to outgoing move |
| --- | ---: |
| Paper with one missing tracking frame every seven detections | 491.7ms |
| Rock | 327.0ms |
| Scissors | 356.4ms |
| Scissors with open thumb | 356.4ms |
| Paper with folded thumb | 356.0ms |
| Thumb / index / middle / ring / pinky | 353.7 / 356.3 / 352.7 / 357.9 / 352.3ms |
| Count 3 / guess 2 | 354.7 / 366.7ms |

A separate deterministic classification-stream check observed clear=333.3ms, moderate=500ms, one missing frame=400ms and recurring missing frames=466.7ms. These timings validate scheduling/locking behavior on fixtures; they are not real webcam recognition accuracy, provider latency or a physical-device performance guarantee.

Tests also cover rapid alternating labels, low confidence, sustained change, no hands, repeated timestamps, long gaps, disabled/lobby/round/room changes, 15/10/5Hz input and unsupported game moves. Existing 3D rotation/foreshortening, bent-finger rejection and all 32 count combinations remain tested. No unresolved test failure remains.

## Reproduction and deployment

`npm test`; `node scripts/check-game-camera-browser.mjs` using the existing external Playwright setup and a production build; `scripts/check-studio-browser.mjs`; `scripts/check-realtime-build.mjs` against the emitted Vercel output. Local logs: `/tmp/handplay-game-lock-tests.log`, `/tmp/handplay-game-lock-focused.log`, `/tmp/handplay-game-lock-browser.log`, `/tmp/handplay-game-lock-studio.log`.

No dependency, schema, wallet, account, saved-sign or server rule changes. No database reset, commit, push or deployment was performed. The user should include the new module with app/page.jsx and redeploy normally. Rollback the page/controller/classifier/style changes together; no data migration is involved.

Remaining limits: quality thresholds need physical-camera validation across hands, distance, lighting, rotation and device FPS. Detection still runs synchronously on the browser thread; slow model inference, model downloads and network acknowledgment can add delay outside this hold controller. Weak/ambiguous input deliberately waits rather than forcing a choice. Manual input remains available.
