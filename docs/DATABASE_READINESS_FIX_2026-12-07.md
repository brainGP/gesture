# Intermittent account 503 — 2026-12-07

## Before / evidence

The public deployment returned `/api/auth/me` 503 with “Account services are unavailable. Check MongoDB Atlas connection.” At the same check, `/api/realtime/health` returned 200/database connected, and Socket.IO connected. These routes can run on different instances; this does not prove every instance or Atlas operation is healthy.

Installed Mongoose 8.24.8 reports `readyState=0` when a previously connected client's heartbeat is older than two heartbeat intervals. Its connection getter explicitly accounts for frozen Lambda containers. `ensureBackend()` previously returned its fulfilled bootstrap Promise forever, then the API rejected that stale state without awaiting recovery.

A new integration test reproduced exactly this condition using a temporary Mongo replica set and a test-only stale heartbeat timestamp: a direct database ping succeeded but account requests returned 503. No real account data or production environment values were used. This confirms a local lifecycle defect; provider logs are still needed to attribute every public incident to it.

## After / action

- `lib/database-readiness.js`: `createDatabaseReadiness` retains a single in-flight recovery; healthy state has no probe overhead. Stale state reuses `getClient().connect()`, verifies ping (5-second operation timeout), and waits for a fresh connected/heartbeat state. Readiness wait is bounded at 15 seconds; cleanup removes only its own listeners. Failed checks can be retried on a later request.
- `server.js`: `ensureBackend` separates one-time bootstrap from readiness; shared `authenticate` awaits readiness. Initialization/recovery failure logs only error name/code, returns a safe 503 and Retry-After: 5. Bootstrap still runs once; pots, stores and adapters are not recreated on a stale heartbeat.
- No production code writes Mongoose private fields. No schema/migration, account/sign deletion, balance reset, dependencies or recognition changes.

## Actual validation

Environment: macOS arm64, Node 24.23.0, Mongoose 8.24.8, temporary local Mongo replica sets. No physical device or Atlas provider outage was simulated.

- Before fix: new integration test failed (503 instead of expected unauthenticated 401).
- After fix: 5 focused tests passed. Covers healthy fast path, shared recovery, ping not bypassing stale readiness, retry/timeout listener cleanup, and real HTTP account requests.
- Full regression: **87/87 passed, 0 failed**, about 36.3 seconds. Integration sends six concurrent requests, expects 401 for guests / 200 for sessions, one recovery ping, the same MongoClient, and one daily 100-coin grant.
- Isolated `vercel build --prod`: passed. Generated routing check: passed (both Socket.IO paths, Node24/300s).
- `git diff --check`: passed. Logs remain local under `/tmp/handplay-db-readiness-*.log` and `/tmp/handplay-realtime-vercel-build.log`.

These timings are test execution times, not production recovery latency or recognition benchmarks. The focused integration took about 11.2 seconds, including waiting for a real monitor heartbeat and temporary database setup/teardown.

## Deployment and remaining checks

User will push/deploy. Include the new helper alongside server.js; no environment changes are required for this fix. After redeployment, test signup/login and revisit after several idle minutes. No updated production behavior has been claimed verified.

True Atlas authentication, network, capacity or cluster outages can still return 503. Check Vercel runtime logs for `Account database readiness failed.` and the safe error name/code if it persists. Do not post MongoDB URIs/passwords. Existing pool limit remains five per shared instance, not five across the entire deployment.

Rollback: revert server.js changes and remove the new helper/tests; no data rollback is needed. The old false-503 behavior would return.
