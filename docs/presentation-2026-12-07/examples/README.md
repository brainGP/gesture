# Илтгэлд ашиглах жижиг үзүүлэн

Эндхийн demo нь ажиллаж буй app-ийг өөрчлөхгүй. Камерын жинхэнэ танилтын хувь гэж synthetic script-ийн үр дүнг ашиглаж болохгүй.

Repository root (`hand-games`) дотроос Node 24 ашиглана:

```sh
node docs/presentation-2026-12-07/examples/server.mjs
```

Компьютер дээр `http://127.0.0.1:8097` нээнэ. Эхний model/WASM татахад интернет, камерын зөвшөөрөл хэрэгтэй. Зогсоох: Ctrl+C. Энэ server зөвхөн loopback дээр сонсоно. Утсаар LAN HTTP хаяг нээхэд camera secure context шаардлага хангахгүй; утасны үзүүлэнд HTTPS дээрх үндсэн app-аа ашигла.

1. **21 цэг**: индекс ба skeleton.
2. **Baseline**: tip.y < pip.y; сургалтын хялбаршуулсан дүрэм, өмнөх production хэрэгжүүлэлт гэсэн үг биш.
3. **Геометр**: production `classifyHand`-ийн өөрчлөлтгүй snapshot.
4. **RPS demo бот**: production `beats`-ийн snapshot; онлайн room lifecycle ороогүй.

Алгоритмын synthetic self-match:

```sh
node docs/presentation-2026-12-07/examples/04-personal-signs.mjs
```

Энэ нь яг хадгалсан fixture-г өөрөөр нь танина. Accuracy биш; encode → dictionary → match алхмын smoke test юм. Бодит Learn/Conversation-д нэвтрэх, Atlas, camera хэрэгтэй.

Бодит validation хэмжихдээ `validation-template.csv`-г хуулж шинэ файл үүсгэ. Train take-ээс тусдаа оролдлого бүрт `validation,Hello,Hello,850,Android,front` гэх мэт **өөрийн хэмжсэн** мөр бич. Тольд байхгүй хөдөлгөөн ба татгалзсан үр дүнг `unknown` гэж тэмдэглэнэ. Жишээ мөрийг бодит хэмжилт мэт тайлагнахгүй. Label дотор comma хэрэглэхгүй. Хоосон template 0 attempt, null accuracy гаргана.

```sh
node docs/presentation-2026-12-07/examples/evaluate.mjs your-validation.csv
```

Precision/recall/F1 нь label тус бүр болон macro дундаж; known rejection нь бүх FN биш, зөвхөн unknown болгосон хувь. Confusion matrix-т буруу өөр label гарсныг мөн үзүүлнэ. Бүх attempt-ийн latency-д unknown timing орж болно. Танилтын хувь болон latency-г төхөөрөмж/нөхцөлөөр салгаж тайлагна.
