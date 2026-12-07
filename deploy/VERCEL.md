# Vercel дээр нэг project-оор байрлуулах

Frontend, REST API, Socket.IO нь нэг HTTPS домэйн дээр ажиллана. Redis болон тусдаа backend hosting шаардлагагүй; одоогийн MongoDB Atlas ашиглана. Камер/MediaPipe браузер дээрээ ажиллана.

## Тохиргоо

1. Git repository-оо Vercel-д import хийнэ. Root Directory нь **hand-games-ийн package.json байрладаг хавтас**: hand-games өөрөө repository бол `.`, эцэг repository бол `hand-games`.
2. Node.js **24.x**, **Fluid Compute** асаалттай байна. `vercel.json` нь Next болон native Node realtime function-ийг хамт build хийнэ. `builds` тохиргоо dashboard-ийн build тохиргоог орлодог тул output directory-г гараар солихгүй.
3. Production Environment Variables нэмнэ:

| Нэр | Утга |
| --- | --- |
| `MONGODB_URI` | Одоогийн Atlas URI, database нэртэй |
| `AUTH_SECRET` | Placeholder биш, санамсаргүй 32+ тэмдэгт |
| `GMAIL_USER` | OTP илгээх Gmail хаяг |
| `GMAIL_APP_PASSWORD` | Google app password, 16 тэмдэгт; Gmail-ийн энгийн password биш |
| `CRON_SECRET` | Тусдаа санамсаргүй 32+ тэмдэгт |
| `APP_ORIGIN` | Сонголттой: бодит `https://your-domain.com`, төгсгөлд `/` байхгүй. Байхгүй бол Vercel домэйныг авна |
| `MSL_REVIEWER_EMAILS` | Сонголттой reviewer имэйлүүд |

**`NEXT_PUBLIC_GAME_SERVER_URL`-ийг Vercel дээр үүсгэхгүй/устгана.** Local `.env`-ийн localhost URL-г хуулж болохгүй. `PORT`, `RESEND_API_KEY`, `RESEND_FROM` шаардлагагүй. Нууц утгуудыг Git-д оруулахгүй. Preview environment ашиглавал тусад нь variables болон боломжтой бол тусдаа database тохируулна.

4. Atlas database user-д унших/бичих, index үүсгэх, change streams ашиглах эрх хэрэгтэй. Atlas replica set нь transactions/change streams дэмжинэ; энгийн standalone MongoDB хангалтгүй. Atlas Network Access-аас Vercel-ийн гарах холболтыг зөвшөөрнө; тогтмол IP ашиглах бол hosting network тохиргоотой тааруулна.
5. Deploy дарна. Build нь хувьсагчдын хэлбэрийг шалгах боловч бодит Atlas/SMTP credential-ийг батлахгүй. Env өөрчилбөл дахин deploy хийнэ.

## Deploy дараах шалгалт

Account API түр `503` өгч байвал [database readiness засварын тайлбар](../docs/DATABASE_READINESS_FIX_2026-12-07.md)-ыг үзнэ. Шинэ `lib/database-readiness.js`-ийг `server.js`-тэй хамт deploy хийнэ; энэ засварт env өөрчлөх шаардлагагүй. Хэсэг idle байлгасны дараа login/account хүсэлтийг давтан шалгана.

- `/`, `/learn`, `/conversation` нээгдэх; Gmail OTP ирж нэвтрэх.
- Утаснаас HTTPS хаягаар камер зөвшөөрч шинэ gesture хадгалах, conversation дээр таних.
- Хоёр өөр төхөөрөмжөөр өрөө үүсгэж нэгдэх, тоглох, conversation текст солилцох.
- 5 минутаас удаан онлайн байж дахин холболт/өрөө сэргээхийг шалгах. Function maxDuration нь 300 секунд; reconnect автоматаар хийгдэнэ. Тоглолтын 20 секундийн хугацаа тасалдлын үед ч явна.
- Coin тоглолт дуусахад ганц удаа тооцоо хийгдэх; Logs дээр MongoDB/change-stream алдаагүй байх.
- Vercel Cron `/api/maintenance`-ийг өдөр бүр 00:00 UTC дуудах; CRON_SECRET нь bearer authorization болно. Нууцгүй хүсэлт 401. Тасалдсан өрөөний cleanup нь энэ cron хүртэл хүлээгдэж болно; идэвхтэй realtime instance үед 250ms tick явна.

## Хадгалалт, аюулгүй шилжилт

`handplay_rooms` нь shared өрөө/хугацаа; `handplay_rates` нь TTL rate counters; `handplay_socket_events` нь Mongo adapter-ийн түр event broker. Adapter event-үүд TTL ойролцоогоор 60 секунд (Mongo TTL устгал шууд биш) хадгалагдана; дамжуулсан conversation текст энд түр байж болно. Энэ нь байнгын conversation history биш. Raw видео дамжуулах/хадгалахгүй.

Өрөөний өөрчлөлт, coin reserve/settlement, match/statistics нэг Mongo transaction дотор хийгдэнэ. `matchKey` unique sparse index; pot runtime/roomKey metadata нэмэгдэнэ. Шинэ instance shared тоглолтын бүх pot-ыг шууд буцаахгүй. Дууссан өрөө TTL нэг цаг. Тоглолт хамгийн ихдээ 200 үетэй; цааш тэнцэж буцаана. Reconnect-д private key болон coin room-д анхны account шаардлагатай. Chat текст тасарсан хугацаанд replay хийхгүй.

Өмнөх standalone тоглолтуудыг дуусгасны дараа hosting шилжүүлнэ. Local хөгжүүлэлт өмнөх хоёр терминалын командтай; shared горимыг local турших бол `REALTIME_MODE=mongo` болон replica-set database ашиглана. Өмнөх deployment руу rollback хийхээс өмнө shared coin тоглолтуудыг дуусгах/maintenance-аар хаах хэрэгтэй; хуучин runtime-ийн blanket refund нь шинэ shared өрөөг ойлгохгүй байж болно.

Learn v1/v2/v3 формат, compression, recognition өөрчлөгдөөгүй. Том жагсаалт cursor-тэй ~3MiB хуудсуудаар татагдана; upload cap хэвээр. Энэ ажлаар бодит database-ийн өгөгдөл устгаагүй/шилжүүлээгүй.

## Баталгаажуулалт — 2026-12-03

Node 24.23.0: 66/66 тест; temporary Mongo replica set дээр independent process, instance kill/rejoin, duplicate settlement prevention, abandoned-pot refund, auth isolation, legacy samples, paginated responses шалгасан. Production Webpack build болон Vercel CLI 68.5.0 Turbopack build амжилттай. Generated functions нь Node24/300s; realtime routing шалгасан. Synthetic credentials болон localhost backend URL production client bundle-д байхгүй, function-д `.env` ороогүй.

Chromium 159 synthetic Learn/Conversation browser fixtures болон production HTTP smoke (дөрвөн page, same-origin API, camera/security headers) давсан. Эдгээр нь жинхэнэ камерын accuracy, live Gmail delivery эсвэл бодит Vercel deployment-ийн нотолгоо биш. Local `vercel dev` нь synthetic project binding дээр PROJECT_UNAUTHORIZED буцаасан; бодит project/account холбож deploy хийгээгүй.

Албан ёсны суурь: [Vercel WebSockets](https://vercel.com/docs/functions/websockets), [Socket.IO Mongo adapter](https://socket.io/docs/v4/mongo-adapter/). Холболт function lifetime-тай, shared state зайлшгүй.


## Realtime upgrade redirect засвар — 2026-12-07

`next.config.mjs`-ийн `skipTrailingSlashRedirect:true` болон server/client `addTrailingSlash:false`-ийг хамтад нь deploy хийнэ. Socket.IO-ийн default slash-тай хүсэлт Next routing дээр 308 авбал browser WebSocket холбогдохгүй. Хуучин slash-тай client server дээр дэмжигдсэн хэвээр.

GET `/api/realtime/health` нь shared Mongo/adapter бэлэн үед 200, initialization unavailable үед safe 503/code буцаана. 503 гарвал Vercel logs, Atlas Network Access, database user permissions, Mongo change streams-ийг шалгана; камер ажиллах нь realtime бэлэн гэсэн үг биш. Handshake 30 секундийн cold-start allowance-тай.

Generated build routing шалгах: `node scripts/check-realtime-build.mjs .vercel/output`. Public guest bot/code-join smoke: `node scripts/check-live-realtime.mjs https://your-domain.com --play`. 0 coin тестийн шинэ өрөөнүүд ашиглана. Local proof болон live verification-ийн ялгааг [засварын бүртгэл](../docs/REALTIME_FIX_2026-12-07.md)-ээс харна уу.


### Энэ засварыг өөрөө push хийх

2026-12-07: хэрэглэгч өөрөө commit/push/deploy хийхээр сонгосон. Доорх нь зөвхөн энэ realtime засварын файлууд; presentation/Canva материалуудыг бүхэлд нь stage хийх шаардлагагүй. Ялангуяа шинэ `lib/game-connection.js` файлыг орхиж болохгүй.

```sh
git add .vercelignore app/page.jsx app/studio.css lib/client-server.js lib/game-connection.js lib/shared-games.js next.config.mjs server.js
git add scripts/check-live-realtime.mjs scripts/check-multiplayer-browser.mjs scripts/check-realtime-build.mjs scripts/check-studio-browser.mjs scripts/check-conversation-browser.mjs scripts/check-sign-capture-browser.mjs tests/game-connection.test.js tests/realtime-transport.test.js
git add README.md PROJECT_ARCHITECTURE.md SIGN_LANGUAGE_SYSTEM_AUDIT.md SIGN_LANGUAGE_SYSTEM_DESIGN.md SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md SIGN_LANGUAGE_TECH_DECISIONS.md deploy/VERCEL.md docs/REALTIME_FIX_2026-12-07.md
git diff --cached --check
git commit -m "Fix Vercel realtime transport and mobile room flow"
git push origin main
```

Vercel deployment Ready болсны дараа:

```sh
node scripts/check-live-realtime.mjs https://gesture-red-pi.vercel.app --play
```

Дараа нь хоёр төхөөрөмж дээр сайтаа refresh хийж bot, 6 оронтой code join-ийг туршина. `/api/realtime/health` 503 байвал шинэ runtime-ийн Vercel logs болон Atlas connectivity-ийг шалгана; энэ нь redirect засвар publish болсон эсэхээс тусдаа readiness асуудал юм.

Тайлан/PPT/Canva материал болон `docs/realtime-evidence-2026-12-07/` нь `.gitignore`-д орсон, зөвхөн локал хадгална. Тэдгээрийг push хийх command-д нэмэхгүй.
