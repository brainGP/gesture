# Vercel realtime болон утасны өрөө — 2026-12-07

## Before: бодит сайт дээр давтсан алдаа

Хэрэглэгчийн хаяг: `https://gesture-red-pi.vercel.app`.

- `wss://gesture-red-pi.vercel.app/api/realtime/socket.io/?EIO=4&transport=websocket` → **308**, `Location: /api/realtime/socket.io?EIO=4&transport=websocket`.
- Slash-гүй URL-ийг тухайн хуучин deployment дээр шууд оролдоход **500** ирсэн. Зөвхөн client-ийн slash-ийг авахад хангалтгүй: хуучин Engine.IO server нь slash-тэй prefix хүлээж байсан.
- `/api/auth/me` эхний probe-д **503**, дараагийн probe-д **401 / account:null** буцаасан. Иймээс бодит Atlas үргэлж offline гэж дүгнээгүй. Provider log/credential өөрчлөөгүй.
- Learn-ийн MediaPipe браузерт ажилладаг. Камер ажиллах нь Socket.IO холболт амжилттай гэсэн баталгаа биш.

## After: хэрэгжүүлсэн өөрчлөлт

| Файл | Өөрчлөгдсөн функц / зан төлөв |
| --- | --- |
| `next.config.mjs` | `skipTrailingSlashRedirect:true`: WebSocket-ийн өмнөх автомат slash redirect арилсан. Хуучин slash-тэй client дахин холбогдох боломжийг хадгална. |
| `lib/client-server.js` | `socketOptions`: `addTrailingSlash:false`, WebSocket-only хэвээр, cold-start timeout 30 секунд. Home болон online Conversation ижил тохиргоо хэрэглэнэ. |
| `server.js` | Engine.IO `addTrailingSlash:false` нь slash-гүй болон slash-тэй хуучин URL-ийг хүлээн авна. `handleApi` нь GET `/api/realtime/health` дээр shared backend/adapter readiness-г шалгана; unavailable үед secret-гүй 503/code буцаана. Initialization log зөвхөн error name/code-той. |
| `lib/game-connection.js` | `waitForGameConnection`, `requestGameRoom`: transient reconnect-ийг хүлээх, нэг удаа command илгээх, receipt/error/timeout/abort listener-үүдийг цэвэрлэх. Create command-ийг disconnect дараа автоматаар replay хийхгүй. |
| `app/page.jsx` | Create/join нэг pending request-тэй. Холболтын байнгын status + retry, online/pageshow/visible үед reconnect/resume. `123-456` болон зайтай кодыг paste хийхэд 6 цифр бүтнээр орно. Хоёр хүн орсон үед “READY WHEN YOU ARE”. |
| `server.js`, `lib/shared-games.js` | Шинэ тоглогч бооцоо/сорилтгүй өрөөнд accepted=true; шууд ready дарна. Coin болон friendly challenge үед explicit consent хэвээр. |
| `app/studio.css` | Responsive, keyboard-accessible connection status/retry. |
| `.vercelignore` | `docs` presentation/report материалыг deployment upload-аас хассан. |

Өгөгдлийн schema, Learn sample format, MediaPipe/classifier, balances болон хадгалсан дохиог өөрчлөөгүй. Бодит database руу reset/migration хийгээгүй.

## Action: шалгасан зүйлс

- Node **24.23.0**, macOS, temporary MongoDB replica set: **82/82 tests passed**, 0 failed, ойролцоогоор **35.95 s**.
- `tests/game-connection.test.js`: transient connect error, connect дараа нэг emit, unsent abort, disconnect/no replay, зөв code-ийн receipt, immediate response, timeout cleanup.
- `tests/realtime-transport.test.js`: **native `api/realtime.js` export**-ыг хоёр process дээр cold start хийж, шинэ/хуучин socket path, health, foreign Origin rejection, guest code join, full room, best-of-three, reconnect, bot best-of-three, challenge consent, 4-player elimination, unavailable backend шалгасан.
- Full suite-ийн эхний run-д 81/82: шинэ test нь direct finished snapshot-оос хойш ирж болох cross-instance `match:finished` broadcast-ийг хүлээхдээ event-order race-тай байсан. Committed snapshot-ийн result-ийг авч зассаны дараа бүх **82/82** тэнцсэн. Runtime-ийн fake accuracy гэж тайлагнаагүй.
- Vercel CLI **68.5.0**, synthetic env, тусдаа temporary source copy дээр **production build passed**. Secrets/.env ашиглаж build хийгээгүй.
- `scripts/check-realtime-build.mjs`: generated routes-д socket-ийн хоёр хэлбэрт redirect байхгүй; Next catch-all-аас өмнө native Node24 / 300s function рүү очиж байгааг шалгасан.
- `scripts/check-multiplayer-browser.mjs`: Chromium-ийн **хоёр тусдаа context** — desktop 1280×960, mobile 390×844; бодит Socket.IO + temporary shared Mongo backend. Delayed handshake, bot best-of-three, rematch, formatted-code paste, human code join, phone reload/seat resume, human match, invalid code recovery, horizontal overflow шалгалт **passed**. Account reads mocked; камер ашиглаагүй.
- Өмнөх Studio, Learn, Conversation browser fixtures бүгд **passed** (Chromium 159). Camera permission denied/retry, centered access/countdown, cleanup, Learn record/save, Conversation worker/local/online text-ийг synthetic camera/model, mocked accounts-тай шалгасан. Socket bridge glob-уудыг slash-гүй path, JS chunk substitution-ийг Next immutable chunk path-д нийцүүлсэн.
- Browser fixture-ийн анхны proxy text frame-ийг binary болгон дамжуулсан алдаа болон formatted display code-ийг raw digit гэж үзсэн assertion-ийг зассан. Эцсийн run дээр runtime page error гараагүй. Formatted paste-ийн жинхэнэ UI асуудлыг мөн зассан.

Эдгээр нь физик iPhone/Android камер, production Atlas/Gmail эсвэл шинэ live deployment-ийн баталгаа биш. Өөрчлөлт publish/redeploy болоогүй үед хуучин live сайт дээрх 308 хэвээр байна.

## Дахин шалгах

```sh
npm test
node scripts/check-realtime-build.mjs .vercel/output
PLAYWRIGHT_MODULE=/path/to/playwright REALTIME_FRONTEND_DIR=/path/to/built/project node scripts/check-multiplayer-browser.mjs
node scripts/check-live-realtime.mjs https://gesture-red-pi.vercel.app
```

Publish/redeploy дараа зочин өрөөнүүдээр bot + хоёр client-ийг live шалгах:

```sh
node scripts/check-live-realtime.mjs https://gesture-red-pi.vercel.app --play
```

`--play` нь 0 coin, шинэ guest test rooms ашиглана; existing account/room-уудыг ашиглахгүй. Guest match-ийн үр дүн ердийн lifecycle-аар хадгалагдаж, өрөө TTL-аар арилна. Cookie/token/playerKey-г хэвлэхгүй. Diagnostic handshake нь ердийн rate counters-д тоологдоно.

## Deployment / rollback

Энэ засварт шинэ env эсвэл hosting service хэрэггүй. `NEXT_PUBLIC_GAME_SERVER_URL` нэг-project Vercel дээр unset, `APP_ORIGIN` бодит HTTPS origin; Fluid Compute асаалттай байна. Env өөрчилбөл rebuild/redeploy шаардлагатай.

Runtime өөрчлөлтүүдийг хамтад нь publish хийнэ: server/client `addTrailingSlash:false` болон Next redirect flag гурвын аль нэгийг орхиж болохгүй. Data migration байхгүй. Rollback хийвэл өмнөх URL redirect асуудал буцаж гарахыг анхаар; одоо байгаа live coin match-ийг таслахгүйгээр deployment солих шаардлагатай.

## Албан ёсны суурь

- [Vercel WebSockets: native Node / Socket.IO, Fluid Compute, duration](https://vercel.com/docs/functions/websockets)
- [Next.js skipTrailingSlashRedirect](https://nextjs.org/docs/app/api-reference/file-conventions/proxy#advanced-proxy-flags)

Canary deployment болон бодит утасны public URL дээр дахин тоглох шалгалт publish-ийн дараах алхам хэвээр.
