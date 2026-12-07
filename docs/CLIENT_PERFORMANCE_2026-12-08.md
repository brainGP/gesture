# Browser, API and database efficiency

## Before / Action / After

Before: Learn loaded Community even while closed and decoded/rendered hidden landmark players. Home repeated independent account/leaderboard reads. Room resume credentials lived indefinitely in localStorage. The leaderboard sort and owner/status sign pagination had no matching compound indexes. Only Learn/Conversation had individual titles, with no complete share metadata.

Action: retain the existing UI and recognition pipelines; optimize request lifecycle, storage boundaries, indexes and metadata. The earlier database-readiness repair remains intact.

After: closed Community has zero requests, closed libraries have zero mounted players, duplicate in-flight account reads share a request, and public ranking can use brief caches. Personal samples and authentication never become a persistent browser cache. All changes remain local; no push or deployment was performed.

## Storage and cache policy

| Data | Location / lifetime | Reason |
| --- | --- | --- |
| Account session | Existing HttpOnly cookie, Secure in production; SameSite=Lax on Vercel; 30-day Max-Age | Keep session tokens unavailable to JavaScript. MongoDB tokenHash remains unique, with TTL on expiresAt. |
| Account reads | Shared only while a request is in flight; HTTP no-store | Each completed read is revalidated; cached balance is not treated as authoritative. |
| Private signs, review queue, conversation | Existing in-memory state / worker; API no-store | No emails, transcript or sign samples are written to localStorage/sessionStorage. Existing owner-filtered pagination, compression and sample codecs remain. |
| Public leaderboard | 10-second client memory cache; HTTP max-age=10, CDN s-maxage=15 and stale-while-revalidate=30 | Small deliberately public response. Match completion requests a fresh client/browser read; CDN freshness windows may still apply. |
| Room resume token | Versioned sessionStorage envelope; 24-hour maximum | Survives reload within a tab without indefinite cross-tab persistence. Separate from the HttpOnly account session. |
| Language | Existing localStorage preference | Harmless preference survives revisits. Storage access failures are caught. |
| Cross-tab account event | Non-secret revision string in localStorage + same-window event | Clears pending read results and private UI/worker state after login/logout. Contains no account ID, email or token. |
| Gesture sprite | Same PNG bytes under a content-hashed filename; one-year immutable HTTP cache | New content gets a new URL; repeated visits can reuse the existing bytes. No lossy image conversion. |
| Next static chunks / camera assets | Existing framework and versioned CDN HTTP caches | Avoid a second service worker/Cache API layer that could retain old code or private responses. Game WASM now uses 1.2.3, matching the installed JS and the other camera pages. |

Browser extension storage is for an installed extension, not this normal website. No extension or additional storage dependency was added. IndexedDB is unnecessary for this change: a private offline dictionary would need explicit ownership, revocation and versioning policy before persisting personal samples.

Legacy room migration: read the old `hand-games-session`, validate it, preserve its name/code/playerKey exactly, and remove the old localStorage entry only after the versioned sessionStorage write succeeds. If storage writes are blocked, keep the valid legacy entry. Corrupt/expired entries are rejected. Leaving a room clears both keys. Authentication cookies are not migrated or reset.

## Request and UI lifecycle

- `lib/client-requests.js`: `createReadClient`, `readAccount`, `readLeaderboard`, `announceAccountChange`, `subscribeAccountChange`. Rejected reads are not cached; account generation changes reject late old responses. No automatic mutation retries.
- `lib/browser-storage.js`: safe preferences and `readRoomSession` / `saveRoomSession` / `clearRoomSession`.
- `app/page.jsx`: reuse read helpers, migrate resume state, refresh account/socket identity on account-change events, and perform one reconnect per login/logout.
- `app/learn/sign-learning-client.jsx`: fetch Community on first opening, retain successful public lessons for the page lifetime and invalidate after review. Mount previews only while the relevant library is open. Private refreshes guard owner identity and stale/unmounted results; account changes clear private recordings and stop the camera. The one-take save and optional repetition workflow are retained.
- `app/conversation/conversation-client.jsx`: deduplicate account checks; consolidate simultaneous focus/visibility verification; clear personal templates/history on logout/account change. Recognition stays in the existing worker/browser pipeline.

## MongoDB indexes

`server.js` declares three new non-unique indexes and awaits model initialization in the existing one-time bootstrap:

| Name | Keys | Query |
| --- | --- | --- |
| leaderboard_rank_v1 | rating:-1, wins:-1, _id:1 | Top 20, deterministic tie order |
| owner_sign_page_v1 | contributorId:1, status:1, _id:-1 | Personal sign pages and pending counts |
| status_sign_page_v1 | status:1, _id:-1 | Approved/review pagination |

Existing unique email/tokenHash and expiry indexes are retained. No syncIndexes, index drops, collection drops or data migrations. A guest GET /api/auth/me returns 401/no-store before database initialization, because no session exists to resolve. Other authenticated reads still verify the database/session.

New indexes are created against Atlas on the first successful initialization after deployment, subject to its index permissions/configuration. Large existing collections can take longer to build them; no Atlas index build or production query timings were measured here.

## Tab title and share preview

- `components/use-page-title.js`: Home reflects room/game state; Learn reflects recording/saving; Conversation reflects active translation. No room key, transcript, email or personal sign label is placed in a title.
- `lib/site-metadata.js` supplies canonical paths, Open Graph and Twitter summary-large-image metadata, using a validated deployment origin. Set APP_ORIGIN for a custom production domain and rebuild.
- `app/layout.jsx`, Learn/Conversation pages, `app/rules/layout.jsx`: route titles/descriptions/canonicals. Conversation is noindex.
- `app/opengraph-image.jsx`: build-generated, camera-independent 1200×630 PNG. `app/icon.svg`: small green app icon. Preview content is public and generic.

Share platforms may retain previous previews until their own cache refreshes. No external share-platform refresh or public deployment has been claimed verified.

## Actual validation

Environment: macOS arm64, Node 24.23.0, temporary Mongo replica sets; isolated Vercel production build with synthetic environment variables. Chromium 159 headless at desktop/mobile sizes. Camera/tracker/account/email browser fixtures are synthetic; no live Gmail, Atlas account or physical camera measurements.

| Check | Observed result |
| --- | --- |
| Full Node regression suite | 96 passed, 0 failed; about 36.1 seconds |
| Production Vercel build | Passed |
| Generated realtime routing | Passed: both URL forms avoid redirect, native Node24/300s retained |
| Before/after Learn fixture | Startup reads 3→2 (auth/mine retained, lessons 1→0); hidden library canvases 2→0 |
| Community reopen | One request on first open, no additional request on close/reopen |
| Real explain executionStats, 1,000 documents per collection | All three queries returned 20, examined 20 documents, used their compound index, no COLLSCAN or SORT stage |
| Cookie / private response integration | Synthetic OTP verification sets HttpOnly/Secure/SameSite=Lax/Path=/; private/guest responses no-store; leaderboard public |
| Efficiency browser | Passed: mobile lazy loading, titles, canonicals, cross-tab logout, room migration; PNG 1200×630, 49,408 bytes; immutable sprite header |
| Multiplayer browser | Passed: delayed connect, bot best-of-three, rematch, two contexts/code join, reload/resume, match, invalid code and mobile layout |
| Studio browser | Passed: desktop/mobile login/sign-out, dropdowns, help, camera/countdown, bot/rematch, friend join/leave and bilingual Rules |
| Learn browser | Passed: permission retry, recording, failed-take preservation, private save, cleanup, mobile layout |
| Conversation browser | Passed: recognition fixtures, automatic words, edit/send/undo, online conversation, camera cleanup, logout and mobile layout |

All five final browser suites passed. During verification, two efficiency-test selectors were corrected to wait for the new lazy content. The studio test bridge now handles a deliberate close during its WebSocket handshake; production login/logout duplicate reconnects were removed. A subsequent fixture retry encountered ports occupied by its earlier failed run; only those owned test servers were stopped before the final passing run. No unresolved test failure remains. The generated preview PNG was also visually inspected.

Request/document counts demonstrate reduced work in these fixtures, not a measured production speedup percentage. No Lighthouse score, field Core Web Vitals or phone inference speed is claimed.

Reproduction: `npm test`; production build per deploy/VERCEL.md. Browser commands are `scripts/check-efficiency-browser.mjs`, `scripts/check-multiplayer-browser.mjs`, `scripts/check-sign-capture-browser.mjs`, `scripts/check-conversation-browser.mjs`, `scripts/check-studio-browser.mjs`, using an external Playwright installation. Logs remain local in `/tmp/handplay-efficiency-*.log`; the browser preview is `/tmp/handplay-og-preview.png`.

## Deployment / rollback

Include the new modules, icon/OG route, rules layout, versioned sprite and updated CSS/config together when the user pushes. No new environment variable or dependency is required. Redeploy, then verify signup/account, Learn save → Conversation, room resume and share metadata on the public domain.

Rollback application changes together with the sprite reference/headers. Additive indexes can remain; reverting does not require deleting account/sign data. The room migration is versioned; an old app expecting only localStorage would require rejoining a room after rollback. No authenticated data was persisted in the new browser cache.

## References

- [MDN: sessionStorage lifecycle](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage)
- [MDN: Cache-Control and private/no-store responses](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control)
- [MongoDB: compound indexes](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-compound/)
- [Next.js: metadata and Open Graph images](https://nextjs.org/docs/app/getting-started/metadata-and-og-images)
