# Гарын тоглоом

Next.js дээрх Монгол/Англи хэлний UI-тай, олон төхөөрөмжөөс тоглодог гарын дохионы тоглоомууд.

## Бүтэц

- `app/` — Next.js App Router, Tailwind v4/shadcn UI компонентуудтай responsive UI, тоглох дүрэм, төхөөрөмж дээр ажиллах камерын гар танилт.
- `server.js` — Node.js + Socket.IO өрөө/тоглолтын realtime сервер, Mongoose ашигласан дууссан тоглолтын хадгалалт.
- Gmail SMTP-ээр OTP account, виртуал coin, рейтингийн leaderboard.
- Хуруудах, Чулуу-даавуу-хайч, 0–5 хуруу тоолох; best-of 1/3/5 болон bot өрсөлдөгч.
- `/learn` — Монгол, англи утгаа оруулаад гарын хөдөлгөөнөө бичиж, өөрийн бүртгэлд хадгалах. Камер 1–2 гарыг автоматаар илрүүлнэ; нэг бичлэг хангалттай. Нэмэлт бичлэг болон community жишээнүүд тусдаа нээгдэнэ.
- `MONGODB_URI` — MongoDB Atlas холболтын мөр. Тоглолтын үр дүнг зөвхөн тоглолт дуусахад хадгална.
- `NEXT_PUBLIC_GAME_SERVER_URL` — local тусдаа backend-ийн URL; нэг-project Vercel deployment дээр unset байна.

Энэ нь үндсэн freeCodeCamp Gatsby/Fastify аппад тусдаа байрлана. Local хөгжүүлэлтэд Next.js болон Node backend-ийг хоёр терминалаар ажиллуулна. Production-д frontend/API/realtime-ийг нэг Vercel project-д байрлуулах тохиргоотой: [deploy/VERCEL.md](deploy/VERCEL.md). Atlas shared rooms болон Mongo adapter нь олон instance хооронд төлөв дамжуулна.

## Ажиллуулах

1. `hand-games/` хавтас дотор `npm install` ажиллуул.
2. `.env.example`-ийг `.env` болгон хуулж, Atlas Database Access дээрх database user-ийн нэр/нууц үгээр `MONGODB_URI`-г солино. Нууц үгэнд `@`, `#`, `/`, `:` зэрэг тэмдэгт байвал URI encode хийнэ. Gmail-ээр код илгээхдээ `hand-games/.env` дотор `GMAIL_USER` (илгээгч Gmail хаяг), `GMAIL_APP_PASSWORD` (Google-ийн 16 тэмдэгт app password) тохируулна. Google 2-Step Verification асаалттай байх шаардлагатай. App password-ийн хоорондын зайг код автоматаар арилгана. Resend key/domain шаардлагагүй. `AUTH_SECRET`-ийг placeholder биш, дор хаяж 32 тэмдэгттэй санамсаргүй утгаар солино (macOS/Linux: `openssl rand -base64 48`). `APP_ORIGIN`, `NEXT_PUBLIC_GAME_SERVER_URL`-ийг тохируул. Contribution review эрх олгох account-ийн имэйлүүдийг `MSL_REVIEWER_EMAILS`-д таслалаар тусгаарлаж тохируул. `.env`-ээ хэзээ ч commit хийхгүй.
3. Хоёр терминал нээгээд `npm run dev` болон `npm run dev:server` ажиллуул.
4. `http://localhost:3000`-ийг нээгээд тоглоомын өрөө үүсгэ. Хоёр дахь төхөөрөмжөөс ашиглахдаа `APP_ORIGIN` болон `NEXT_PUBLIC_GAME_SERVER_URL`-ийг тухайн төхөөрөмж хүрч болох HTTPS домэйн/серверийн хаягаар тохируул.

Камерын API нь HTTPS эсвэл localhost шаардана. Өрөөнд ороод камерын төвийн «Камер асаах» товчийг дарж зөвшөөрөл өгнө. Зөвшөөрөөгүй эсвэл камераа унтраасан үед ижил товчоор дахин оролдоно. Гар танилт MediaPipe-ээр браузер дээр ажиллаж, 3D гарын цэгүүдийн хурууны үеийн өнцөг болон алганы чиглэлийг ашиглан дохиог ангилна. Тоглоомын сонголтын нэр л realtime сервер лүү явна. Камерын дүрс болон аудио дамжихгүй. Тод дохио 30Hz тестийн урсгалд ойролцоогоор 0.33 секунд, дунд зэрэг тод дохио 0.5 секундэд түгжигдэнэ. Богино tracking тасалдалд ахиц хадгалагдаж, бодитоор өөр дохио гаргахад өмнөх сонголт түгжигдэхгүй; камераа ашиглахгүй үед хүртээмжийн үүднээс сонголтын товчнууд бий.

Хоёр тоглогч эхний удаа бэлэн болсны дараа серверийн удирдлагатай 3 секундын тоолол камерын хэсгийн төвд гарна. Best-of тоглолтын үе бүрийн үр дүн, явцын оноог камер дээр харуулсны дараа дараагийн үеийн 3 секундын тоолол автоматаар эхэлнэ; дахин бэлэн товч дарах шаардлагагүй. Танигдсан дохио камерын баруун доод буланд харагдаж, сонголт түгжигдэхэд богино гэрлийн анивчилт гарна. Үе бүрийн үр дүн хадгалагдан харагдах ба эцсийн ялалт/ялагдал камерын дэлгэц дээр гарна.

## MSL learning foundation

- `/learn` нь хүний баталгаажуулсан community landmark жишээгээр сурах, шинэ дохионы жишээг хяналтад илгээх хэсэг. Баталгаатай эх сурвалж олдоогүй тул урьдчилан бэлдсэн дохио/үгс оруулаагүй.
- Contribution хийхдээ нэг утгыг таван удаа давтаж бичүүлнэ. MediaPipe нь хоёр хүртэл гар илрүүлж, камерын дүрс сервер лүү дамжихгүй. Шинэ v2 бичлэг нь image/world landmark, тасарсан frame, хугацаа ба чанарын metadata-г binary хэлбэрээр хадгална. Хуучин 12-bit v1 жишээнүүд хэвээр уншигдана. Давталт бүрийг тусад нь шалгаж, дахин бичих/устгах боломжтой; гарын тоо, кадрын багтаамж, тасалдал болон хугацааны шалгалт давсан бичлэгийг л хүлээн авна.
- `MSL_REVIEWER_EMAILS` нь sign-in хаягаар reviewer эрх олгох таслалаар тусгаарласан allowlist. Reviewer өөрийн contribution-ийг батлах боломжгүй; зөвшөөрсөн өгөгдөл суралцагчдад харагдана.
- Community хэсэг нь үгийн карт болон жишээ хөдөлгөөн харуулна. Шинэ `/conversation` хэсэг хувийн хадгалсан жишээтэй харьцуулж ялгагдаж танигдсан үгийг шууд текстэд нэмнэ. Олон гар, бие/нүүрний шинж, цаг хугацааны дараалал шаарддаг MSL translation-д хэлний мэргэжилтний зөвшөөрсөн их хэмжээний өгөгдөл болон тусдаа үнэлгээ хэрэгтэй.

## MVP тоглоомын шийдвэрүүд

- Хуруудахын эрэмбэ: Эрхий → Долоовор → Дунд → Ядам → Чигчий → Эрхий. Дараагийн хуруу өмнөхийг дийлнэ; ижил болон зэргэлдээ биш хос тэнцэнэ.
- Хуруудах өрөө 2–4 тоглогчтой. Олон тоглогчийн үед яг хоёр төрлийн хуруу гарч, нэг нь нөгөөгөө дийлбэл дийлэгдсэн хуруу гаргасан тоглогчид хасагдана. 3+ төрлийн хуруу гарвал бүгд дахин тоглоно.
- Чулуу, даавуу, хайч 2 тоглогчтой. Нэг үеийн сонголтууд сервер дээр бүх тоглогч сонгосны дараа л ил болно.
- Өрөө үүсгэгч мөнгөн бус сорилт санал болгож болно. Тоглогчид зөвшөөрсний дараа тоглолт эхэлнэ. Мөнгө хадгалах, шилжүүлэх, төлбөр хийх боломж энэ хувилбарт байхгүй.
- Best-of 1/3/5 нь хоёр тоглогчтой тоглолтод хүчинтэй; 3–4 хүний Хуруудах сүүлд үлдсэн тоглогчоор шийдэгдэнэ. Bot match рейтинг болон coin-д нөлөөлөхгүй. Account бүр Улаанбаатарын цагаар өдөрт анх орохдоо 100 coin авна; алгассан өдрүүд хуримтлагдахгүй. Хоёр бүртгэлтэй тоглогч ижил coin бооцоо тавьж, ялагч нийт санг авна (жишээ: 50+50=100). Тоглолт тэнцвэл бооцоог буцаана. Bot бооцоогүй. Цэнэглэх, татах API байхгүй.
- OTP 10 минут хүчинтэй, 5 оролдлогын дараа хүчингүй болно. `HttpOnly` session 30 хоног хүчинтэй. Coin нь зөвхөн тоглоомын оноо бөгөөд бодит мөнгөний үнэ цэнгүй.
- Одоогийн өрөөний төлөв realtime серверийн санах ойд байна. Дууссан тоглолтын үр дүн MongoDB-д хадгалагдана. Backend нэг instance дээр зориулагдсан; олон instance болгоход өрөөний төлөв/Socket.IO adapter-ийг Redis зэрэг shared системд шилжүүлэх шаардлагатай.

## Хамгаалалт ба хязгаар

- Хөдөлгөөний утга, өрөөний төлөв, ялагчийг сервер шалгаж тогтооно; клиент үр дүн илгээхгүй.
- Нэр, сорилтын текстийг цэвэрлэж уртыг хязгаарлана. Өрөө 6 оронтой random код, хувийн reconnect key ашиглана; realtime event-ийн rate limit болон strict origin шалгалттай.
- Хугацаанд сонголт өгөөгүй тоглогчийг тухайн үеэс хасна. Ижил browser-ийн reconnect key-ээр холболт тасарсны дараа дахин холбогдох боломжтой; идэвхтэй тоглолтод бусад тоглогч сонголтоо өгч үр дүн гарсан бол тоглолт үргэлжлэхгүй.
- Камер ажиллахад хэрэглэгчийн зөвшөөрөл заавал авна. Танилтын model/WASM одоогоор Google-ийн CDN-ээс татагдана; интернэтгүй үед камерын танилт ажиллахгүй боловч товчоор тоглох боломж хэвээр.
- API сервер эхний MongoDB холболт түр тасарвал дахин оролддог. Atlas authentication failure гарвал `Database Access` user-ийн нэвтрэх мэдээллээ засаж серверийг дахин асаана.
- OTP нь Gmail-ийн TLS SMTP холболтоор (smtp.gmail.com:465) илгээгдэнэ. Login, холболт, recipient болон илгээх хязгаарын алдааг тусад нь харуулна. SMTP татгалзвал тухайн OTP-г хүчингүй болгоно. Нууц үг болон SMTP response-г log-д хэвлэхгүй. Gmail хаяг өөр recipient-үүд рүү илгээх боломжтой боловч Google-ийн account/sending хязгаар хүчинтэй.
- Production-д frontend ба API өөр origin дээр байвал HTTPS хэрэгтэй. Session cookie нь production-д `Secure; SameSite=None` тохиргоотой.

## Coin wallet ба тоо таах

- Coin-ийг MongoDB transaction ашиглан хоёр данснаас зэрэг түгжиж, ялагчид нэг удаа олгоно. Үлдэгдэл хүрэлцэхгүй бол хоёр талын суутгал цуцлагдана.
- Сервер дахин асахад дуусаагүй сангуудыг автоматаар буцаана. Энэ сэргээх горим нэг backend instance-д зориулагдсан; олон instance зэрэг ажиллуулахгүй.
- Тоо таах горимд 0–5 сонгоно. Хоёр сонголт түгжигдсэний дараа сервер санамсаргүй нууц тоо гаргаж, ойр таасан тоглогч үе авна.
- `npm test` нь түр MongoDB replica set дээр coin-ийн зэрэгцээ суутгал, давхар шагнал, буцаалт, өдөр тутмын шагналыг шалгана. Эхний удаа тестийн MongoDB binary татахад интернэт хэрэгтэй.
- `public/gestures/hand-atlas.png` нь reference-ийн хэв маягаас сэдэвлэсэн шинээр үүсгэсэн 10 гарын дүрсний sprite atlas юм.

## Personalized sign system audit (2026-12-03)

Phase 1 capture quality, versioned samples, individual repetition review/retry, and local diagnostics are implemented; a later user-approved follow-up now implements personal template matching and conversation; physical-camera calibration remains pending. Start with [PROJECT_ARCHITECTURE.md](PROJECT_ARCHITECTURE.md), then [audit](SIGN_LANGUAGE_SYSTEM_AUDIT.md), [design](SIGN_LANGUAGE_SYSTEM_DESIGN.md), [implementation plan](SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md), and [technical decisions](SIGN_LANGUAGE_TECH_DECISIONS.md). These distinguish the existing community recording/review foundation from the proposed private dictionary. Gmail OTP delivery is implemented; completed evidence-based cleanup is recorded in the audit; GMAIL_USER and GMAIL_APP_PASSWORD configure the Gmail delivery path; save .env and restart the backend after changes.

Phase 1 validation and exact thresholds are in [PROJECT_ARCHITECTURE.md](PROJECT_ARCHITECTURE.md) and [the implementation evidence](SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md#phase-1-evidence--2026-12-03). Local diagnostics are inside the camera panel; they are not sign-recognition accuracy. Reproduce pure module timings with `node scripts/measure-sign-capture.mjs`. Optional browser checks require external Playwright via `PLAYWRIGHT_MODULE` and a local Chromium installation; create a production build first, then run `node scripts/check-sign-capture-browser.mjs`. The browser script uses fixtures and cannot validate physical camera accuracy.

Цэвэрлэгээ: ашиглагдахгүй хуучин rules хуулбар, дүрсний CSS болон Card туслах кодыг хассан. Ашиглаж байгаа runtime файл, гарын зураг, тест, Phase 1 код болон баримтжуулалтыг хадгалсан. Дэлгэрэнгүйг [cleanup audit](SIGN_LANGUAGE_SYSTEM_AUDIT.md#authorized-cleanup--2026-12-03)-аас харна уу.

### Learn-ийн хялбарчилсан урсгал

Монгол утга + English meaning → Record gesture → үзээд Save gesture. Гар сонгох шаардлагагүй; 5 секундийн хөдөлгөөнөөс камер 1–2 гарыг автоматаар дагана. Нэг зөв бичлэг байхад хадгална; нэмэлт давталт сонголттой. Шинэ хадгалалт хувийн бөгөөд зөвхөн тухайн бүртгэлд харагдана. Хуучин community review API хэвээр байгаа ч хувийн Save үйлдэл түүнд илгээхгүй. Энэ нь хөдөлгөөн ба утгыг хадгалдаг. `/conversation` дээр тэдгээр жишээтэй харьцуулж үгийн санал гаргана.

### Gmail OTP тохируулах

`hand-games/.env` дотор `GMAIL_USER=your-account@gmail.com`, `GMAIL_APP_PASSWORD=`-ийн ард Google app password-оо хийнэ. Chat эсвэл Git-д нууц үгээ бүү оруул. Google-ийн [app-password заавар](https://support.google.com/accounts/answer/185833)-ыг ашиглана. Backend-ийг Ctrl+C → `npm run dev:server` гэж дахин асаана. Resend-ийн хуучин env утга одоо ашиглагдахгүй. Gmail код илгээдэг; өөрөө хэрэглэгчийг Google account-аар нэвтрүүлэх боломж нэмээгүй.

### Утаснаас дохиогоор ярилцах

`/learn` дээр Монгол + English утгатай хөдөлгөөнөө хадгал → `/conversation` → **Камер асаах** → хадгалсан дохиогоо хийгээд төгсгөлд нь түр барих → **текст автоматаар нэмэгдэх** → **Хүнд харуулах**. Энэ товч нь утасны дэлгэц дүүрэн том текст харуулж, камерыг зогсооно. Дараагийн дохио руу гараа камераас гаргалгүй шилжиж болно. Ижил үгийг дахин бичүүлэхдээ гараа түр холдуулах эсвэл хөдөлгөөнөө дахин гүйцэтгэнэ. Өгүүлбэрийг засах, сүүлийн үгийг буцаах, ярианд илгээх, нөгөө хүн бичгээр хариулах боломжтой. Техникийн хэмжилтүүд тусдаа дэлгэгдэнэ.

**Онлайнаар ярилцах**: хоёр хүн бүртгэлдээ нэвтрээд `/conversation`-д нэг нь өрөө үүсгэнэ, нөгөө нь 6 оронтой кодоор нэгдэнэ. Хадгалсан дохиогүй хүн ч бичгээр хариулж болно. Зөвхөн Илгээх дарсан текст дамжина; камер, landmarks, хувийн толь дамжихгүй. Өрөөнд хоёр төхөөрөмж багтана; 30 минут идэвхгүй бол хаагдана. Сервер дахин асахад өрөө алга болно; олон backend instance/shared adapter одоогоор дэмжээгүй. Ярианы түүх төхөөрөмжийн хуудсанд хамгийн сүүлийн 50 мессежээр хязгаарлагдана; refresh/хаахад арилна. Цэвэрлэх товч зөвхөн өөрийн төхөөрөмжийн түүхийг арилгана.

Хадгалсан сүүлийн 50 бичлэгийн ижил Монгол/Англи утгуудыг нэг label болгон, label бүрээс 5 хүртэл жишээ бэлдэнэ. Хөдөлгөөн танилт браузер дээр ажиллана. Энэ бол хувийн gesture-to-text: facial/body cues, бүх дохионы хэл, чөлөөтэй үргэлжилсэн signing болон баталгаатай нарийвчлал амлахгүй. Танилтын оноо нь магадлал биш. Тодорхойгүй хөдөлгөөнийг текстэд нэмэхгүй; ялгагдаж танигдсан үгийг асуултгүйгээр шууд нэмнэ.

**Lossless хадгалалт:** шинэ бичлэгийн одоогийн binary payload-ыг сервер DEFLATE-1-ээр шахна (жижигрэхгүй бол raw хэвээр). Задлахад бүх байт яг ижил. Хуучин бичлэг өөрчлөгдөхгүй, migration байхгүй. Энэ lossless баталгаа нь аль хэдийн үүссэн v1/v2 байтад хамаарна; v1 quantization болон v2 float32-ийн өмнөх нарийвчлал буцаахгүй. Sign GET хариу gzip зөвшөөрсөн клиентэд асинхрон gzip ашиглана; JSON/schema хэвээр.

Дахин шалгах: `node scripts/measure-sign-storage.mjs`, `node scripts/measure-sign-recognition.mjs`, `npm test`, `npm run build -- --webpack`, `npm run smoke:production`. Browser fixture: `PLAYWRIGHT_MODULE=/path/to/playwright node scripts/check-conversation-browser.mjs`; тусдаа Playwright/Chromium шаардлагатай. Эдгээр нь хиймэл landmark/camera тест; бодит утасны танилтын accuracy/FPS биш.

### Бичлэгийн нарийвчлал ба хурдны шинэчлэлт

Шинэ v3 бичлэг камерын шинэ detection бүрийг бодит хугацаатай нь хадгална; зорилтот давтамж **30 Hz**, 5 секундэд ойролцоогоор 150 ажиглалт, дээд тал нь 180. Төхөөрөмж удааширвал хуучин байрлалыг давтан шинэ кадр болгож нөхөхгүй. Чанарыг кадрын тоо болон гар харагдсан хугацаагаар хамт шалгана. Хуучин v1/v2 бичлэг хэвээр уншигдана; автоматаар шинэ хувилбар болгож өөрчлөхгүй. Шинэ бичлэгийн Float32 binary дээр lossless шахалт хэвээр.

Танилт 3D world цэг хоёр талд бодитоор байгаа үед гарын хэлбэрт ашиглаж, үгүй бол image өгөгдлөөр харьцуулна. Хөдөлгөөний богино өөрчлөлтийг хадгалах derived resampling, jitter шүүх болон хурдан DTW нэмэгдсэн. Удаан хөдөлгөөнийг эрт дуусгах эрсдэлийг багасгасан. Үг бүрийг баталгаажуулахгүй; ялгагдаж танигдсан үгийг шууд нэмнэ.

Илүү найдвартай танилтад **нэг дохиог 2–3 тусдаа удаа**, байгалийн хурдаар, гар бүтнээр харагдах бага зэргийн зай/өнцгийн өөрчлөлттэй бичээрэй. Нэг бичлэгийг хуулж олшруулах нь шинэ жишээ болохгүй. Хуучин 10Hz бичлэгийн алдагдсан хөдөлгөөнийг буцааж сэргээхгүй тул хурдан дохиогоо дахин бичих нь тустай. 30Hz нь зорилт; бодит FPS/танилтын accuracy нь камераас хамаарна.

Шинэ өндөр давтамжийн өгөгдлийг хэмжих: `node scripts/measure-sign-storage.mjs --high-rate`, `node scripts/measure-sign-recognition.mjs --high-rate`. Тест/хэмжилтийн бодит үр дүн [implementation plan](SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md)-д байна; synthetic benchmark-ийг бодит webcam accuracy гэж үзэхгүй.

### Автомат gesture-to-text ба шинэ Learn өгөгдөл

Conversation нь үг бүр дээр асуухгүй: дохио → танигдсан текст. Камер дээр шууд captions болон засаж болох өгүүлбэрт зэрэг харагдана. Удаан барьсан ижил байрлалыг давтахгүй; шинэ дохио руу хангалттай хөдөлж шилжихэд дараагийн бичлэг автоматаар эхэлнэ. Тодорхойгүй/төстэй дохиог тааж нэмэхгүй. Буцаах, засах, цэвэрлэх, камераа түр зогсоох боломжтой. Онлайн руу текст дамжуулах **Илгээх** товч хэвээр.

2026-12-03 хэрэглэгчийн хүсэлтээр тухайн тохируулсан MongoDB-ийн Learn 10 хувийн бичлэгийг цэвэрлэсэн; үйлдлийн дараах үлдэгдэл 0. Шинэ дохиогоо Learn дээр хадгалаад Conversation-ийг дахин ачаална уу. Хэрэглэгч, balance, session, тоглолтын collection-д энэ үйлдэл хүрэхгүй.

Зөвхөн тусгайлан хүссэн reset-д ашиглах maintenance хэрэгсэл: `node scripts/reset-learn-data.mjs` нь тоог урьдчилан харуулна; `--apply` нь тухайн мөчийн бүх Learn record ID-г устгана. Энэ нь private/community бүх төлөвт үйлчилнэ, public API биш. Хэвийн ашиглахдаа reset хийх шаардлагагүй.


### Conversation-ийн хурдан танилт — 2026-12-04

Хөдөлгөөний төгсгөл тогтвортой таарвал бүтэн урт бичлэг дуусахыг хүлээлгүй текст нэмнэ. Хадгалсан 5 секундийн бичлэг дотор дор хаяж 3 тодорхой ижил мөчлөг байвал нэг бүтэн хөдөлгөөнийг ялгаж харьцуулна; эх бичлэг хэвээр. Давталт тодорхой биш бол бүтэн бичлэгээр харьцуулна. Танилт worker дээр ажиллаж, камерын дүрслэлээс салсан. Conversation → «Тусламж ба танилтын мэдээлэл» хэсгээс worker горим, ялгасан хөдөлгөөний тоо болон хугацааг үзнэ.

Шинэ хувилбарын дараа Conversation-ийг дахин ачаалж, «Дохиогоо шинэчлэх» дарна. Өмнөх Learn өгөгдлийг дахин хадгалах/устгах шаардлагагүй. Нэг дохиогоо бүтнээр нь хийж, төгсгөлд нь түр тогтооно. Learn-д өөр өөр дохио хольж бичихгүй; богино дохиог давтвал эхлэх байрлалд нь тодорхой буцаж давтана. Үг бүр дээр баталгаажуулахгүй, undo/edit хэвээр.

Synthetic sensor-time жишээ: тогтвортой дохио 1200→500ms, нэг секундийн хөдөлгөөн 1680→1320ms. Бодит утасны хурд/accuracy биш. Давтах: `node scripts/measure-live-recognition.mjs`; бүх үр дүн, эрсдэл, тестийн орчин [implementation plan](SIGN_LANGUAGE_IMPLEMENTATION_PLAN.md)-д байна.


Conversation-ийн үндсэн дэлгэц одоо камер + шууд үүсэх өгүүлбэртэй. Learn-д хадгалсан Монгол/English утгууд танигдах бүрд өгүүлбэрт дараалан нэмэгдэнэ. Камер асаах → дохиогоо хийх → текстээ харуулах; шаардлагатай бол засах, буцаах, цэвэрлэх боломжтой. Бичгээр хариулах, түүх болон онлайн өрөө «Бичгээр болон онлайнаар ярилцах» хэсэгт, техникийн мэдээлэл тусдаа тусламжид байна. Энэ нь хадгалсан дохионы утгуудыг залгаж харуулдаг; шинэ хэлзүй эсвэл хадгалаагүй дохиог таах загвар нэмээгүй.


Learn-ийн үндсэн харагдац: хоёр утгын input + камерын canvas. Камер асаах товч preview-ийн голд байна. Meaning → Record → Save гэсэн товч алхмуудтай; зөв бичлэгийг ижил хэсэгт replay хийж, retry эсвэл save сонгоно. Нэмэлт 5 take, хадгалсан дохио, community, diagnostics тус тус нээгддэг. Quality/permission алдаа харагдсаар байна; эх landmark хадгалалт, танилтын арга өөрчлөгдөөгүй.


### Shared UI components

Home, Learn, Conversation, matches and Rules share the same simple dark-green presentation. Camera access starts from a centered button, with a shared centered countdown and persistent video/landmark layers. Landmark replay uses play/pause + replay; there is no seek slider. The reusable components are in `components/studio/`, with shared styles in `app/studio.css`. Existing detection/recording logic remains in its original consumers. Optional stakes, rankings, repeats and help are available through disclosure controls. Local UI checks: `scripts/check-studio-browser.mjs`, `scripts/check-sign-capture-browser.mjs`, `scripts/check-conversation-browser.mjs`; provide PLAYWRIGHT_MODULE/PLAYWRIGHT_BROWSERS_PATH for external test tooling, and optionally PLAYWRIGHT_CHANNEL. These scripts use synthetic tracking and mocked mail, not physical-camera accuracy or provider-delivery proof.


### Vercel тоглоомын холболт — 2026-12-07

Socket.IO upgrade-ийн өмнөх slash redirect-ийг зассан. Client/server `addTrailingSlash:false`, Next `skipTrailingSlashRedirect:true` тохиргоонуудыг хамтад нь redeploy хийнэ. `/api/realtime/health` нь shared backend-ийн readiness-г 200/503-аар харуулна. Түр холболт тасрахад persistent reconnect status, нэг pending create/join, foreground resume ажиллана. Өрөөний `123-456` кодыг paste хийхэд бүтэн 6 цифр авна; бооцоо/сорилтгүй хүн шууд ready дарна.

82/82 Node24 regression tests, isolated Vercel production build болон хоёр browser context-ийн desktop/mobile multiplayer шалгалт давсан. Эдгээр нь шинэ public deployment/физик камерын баталгаа биш. [Бодит алдаа, өөрчлөлт, шалгалт](docs/REALTIME_FIX_2026-12-07.md). Redeploy дараах guest-only шалгалт: `node scripts/check-live-realtime.mjs https://your-domain.com --play`.


## Browser cache, session ба share preview

Account/private gesture API нь no-store; public leaderboard богино cache-тай. Өрөөний resume мэдээлэл sessionStorage-д 24 цаг хүртэл, хэлний сонголт localStorage-д хадгалагдана. Хуучин өрөөний мэдээлэл автоматаар шилжинэ; account cookie өөрчлөгдөхгүй. Learn-ийн Community хэсгийг нээхэд нь татна. Хуудас/үйлдэлд тохирсон tab title, favicon болон Open Graph/Twitter preview нэмэгдсэн. Custom domain ашиглавал APP_ORIGIN-ийг тохируулж rebuild хийнэ. [Файл, хэмжилт, тест, rollback](docs/CLIENT_PERFORMANCE_2026-12-08.md).


## Шууд танилтын шинэ урсгал — 2026-12-08

Conversation нь эхний найдвартай үгийг түр текстээр харуулаад, тогтвортой болох үед өгүүлбэрт автоматаар нэмнэ. Хэрэглэгчээс үг бүрийг батлахгүй; түр үг илгээх текстэд орохгүй. Камерын source frame-тэй тааруулсан loop болон RAF fallback ашиглана. Хэрэглэгчийн хүсэлтээр одоогийн 6 gesture/sign устгагдаж, 3 account хэвээр үлдсэн. Хуудсаа нэг удаа reload хийж шинэ дохионуудаа Learn дээр бичнэ. [Шалгалт, бодит хэмжилт ба хязгаарлалт](docs/LIVE_TRANSLATION_2026-12-08.md).


## Дохио бүрийг нэг удаа хийгээд үргэлжлүүлэх — 2026-12-08

Conversation нь тасралтгүй хөдөлгөөнөөс хадгалсан бүтэн дохиог хайж, танигдсан хэсгийн дараах кадруудыг дараагийн үгт хадгална. Нэг дохиог нэг удаа хийгээд гараа буулгалгүй дараагийнх руу шилжиж болно. Итгэлтэй динамик match шууд нэмэгдэж, бусад тохиолдолд тогтвортой/түр текстийн урсгал хэвээр ажиллана. Нэг байрлалд барьсан гар болон дутуу хөдөлгөөн үг давхар нэмэхгүй байх хамгаалалттай. [Код, 115 тест, browser нотолгоо ба хязгаарлалт](docs/CONTINUOUS_GESTURES_2026-12-08.md).
