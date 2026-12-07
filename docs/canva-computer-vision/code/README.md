# Тусдаа ажиллуулах сургалтын код

Энэ `code` хавтсыг ZIP-ээс дангаар нь гаргаж ажиллуулж болно. Node 24 ашиглана. Dependency install шаардлагагүй; камерын model/CDN татахад интернет хэрэгтэй.

```sh
cd code
node server.mjs
```

Компьютер дээр `http://127.0.0.1:8097` нээнэ. Stop: Ctrl+C.

1. 21 цэг болон индекс.
2. Энгийн y-baseline: гар эргэхэд алдана. Өмнөх production хэрэгжүүлэлт гэж үзэхгүй.
3. Өнцөгт production classifier-ийн snapshot.
4. RPS demo бот. Онлайн room server биш.

Sequence хадгалах/таних кодын synthetic smoke test:

```sh
node 04-personal-signs.mjs
```

`lib/` дотор үндсэн төслийн өөрчлөлтгүй pure JavaScript модулиудын хуулбар бий. Эх кодын hash нь багцын `evidence/source-copies.json`-д байна. Self-match нь accuracy хэмжилт биш. Кодын дугаарласан файлуудын зарим нь боловсролын хялбаршуулсан demo, production classifier snapshot өөрчлөгдөөгүй.

Камерын demo зөвхөн localhost дээр сонсоно. Утаснаас LAN HTTP ашиглаж camera permission ажиллана гэж хүлээхгүй; HTTPS хэрэгтэй. Main app-ийн login, Atlas, full room lifecycle, өөрийн бодит saved signs энэ demo-д ороогүй.
