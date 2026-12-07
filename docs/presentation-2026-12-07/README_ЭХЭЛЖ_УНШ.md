# Илтгэл, тайлангийн багц

Монгол хэлээр, энэ repository-ийн `c6dd8d8` эх кодод тулгуурлан 2026-12-07-нд бэлтгэв. **Аппликейшний ажиллах код, тохиргоо, өгөгдлийн санг өөрчлөөгүй.**

## Аль файлыг нээх вэ?

| Файл | Зориулалт |
| --- | --- |
| [Танилцуулга.pptx](Танилцуулга.pptx) | Засварлаж болох PowerPoint. Слайд бүр Монгол speaker notes-той. |
| [Танилцуулга.pdf](Танилцуулга.pdf) | Слайдын харагдацын handout. PowerPoint export биш, ижил content/layout-аас үүсгэсэн PDF. |
| [Төслийн_дэлгэрэнгүй_тайлан.docx](Төслийн_дэлгэрэнгүй_тайлан.docx) | Word дээр засварлах тайлан, зураг, кодын хавсралт, эх сурвалж. |
| [Төслийн_дэлгэрэнгүй_тайлан.pdf](Төслийн_дэлгэрэнгүй_тайлан.pdf) | Кирилл font суулгасан, текст хайх боломжтой тайлан. |
| [Төслийн_дэлгэрэнгүй_тайлан.md](Төслийн_дэлгэрэнгүй_тайлан.md) | Эх текст, source мөрүүд, зураг ба code block. |
| [Илтгэгчийн_тэмдэглэл.md](Илтгэгчийн_тэмдэглэл.md) | Слайд бүр дээр ярих тайлбар, богино маршрут, асуулт/хариулт. |
| [examples/README.md](examples/README.md) | Камерын demo, 4 шатны код, validation хэрэгсэл ажиллуулах. |
| [evidence/](evidence/) | Test log, benchmark JSONL, source hash, Git түүх, материалын шалгалт. |
| [slide-previews/](slide-previews/) | Слайд бүрийн ижил layout-аас гаргасан PNG. Native PowerPoint render биш. |

## Ярих үндсэн дараалал

1. Зорилго, боломжит аргууд, сонголтын шалтгаан.
2. MediaPipe-ийн бэлэн загвар гарын 21 цэгийг олно.
3. Индекс, canvas шугам, энгийн y-baseline ба бодит өнцөгт ангилагч.
4. Boolean → чулуу/даавуу/хайч; серверийн онлайн дүрэм.
5. Learn → sequence, quality, versioned Float32, lossless wrapper.
6. Normalization → DTW → threshold/margin → live segmentation → текст.
7. Хэмжсэн хурд, хэмжээгүй accuracy, давуу/сул тал, дараагийн ажил.

15–20 минутын богино хувилбарын слайдын дугааруудыг Илтгэгчийн тэмдэглэлээс авна. Бүх нарийн слайдыг ярих бол 25–35 минут болон demo-д 3–5 минут төлөвлө. PowerPoint-ийн **View → Notes** эсвэл Presenter View-ээр дэлгэрэнгүй тайлбараа харна.

Нэр, сургууль, хичээл, багшийн мэдээлэл өгөөгүй тул тайланд нөхөх зай үлдээсэн. PPTX-ийн эхний слайдад өөрийн нэрийг нэмнэ.

## Тоон үзүүлэлтийг зөв тайлбарлах

- **75/75**: Node24 дээрх кодын regression тест. Танилтын 100% accuracy биш.
- **500 ms / 1320 ms**: synthetic sensor timestamp дээрх live decision. Утасны бодит camera-to-screen latency биш.
- **7.68–30.49 ms**: Apple M2, Node26 дээрх DTW matching-ийн сонгосон timing; MediaPipe detection FPS биш.
- **54.8% / 54.9%**: fixture binary sample DEFLATE-1-ээр шахсан хэмнэлт. Бүх бодит бичлэгийн баталгаат хувь биш.
- **Бодит камерын held-out accuracy: хэмжээгүй.** Хоосон validation CSV-ээс хувь зохиохгүй.
- 12-bit → Float32 хувилбар нь өмнөх quantization-д алдагдсан мэдээллийг сэргээхгүй. DEFLATE нь орсон binary bytes дээрээ lossless.

Анхны Git commit-д өнцөгт ангилагч байсан бөгөөд одоогийнхтой ижил. y-baseline бол сургалтын жишээ. “Анх production-д y дүрэм ашиглаад дараа сольсон” гэж хэлэхгүй. Хөгжлийн бодит харьцуулалт `evidence/history.json`-д бий.

Screenshot-ууд нь өмнөх browser fixture шалгалтын UI харагдац; simulated гар, account, model байж болно. Жинхэнэ webcam validation гэж ашиглахгүй.

## Материалыг дахин үүсгэх

Application dependency өөрчлөх шаардлагагүй. Тусдаа Python 3.9+ virtual environment ашиглана:

```sh
python3 -m venv /tmp/handplay-report-tools
/tmp/handplay-report-tools/bin/pip install -r docs/presentation-2026-12-07/requirements.txt
/tmp/handplay-report-tools/bin/python docs/presentation-2026-12-07/build_materials.py
```

`content.py` нь слайд/тайлангийн нэг эх. Builder macOS Arial/Menlo, Linux DejaVu font ашиглана. Шинээр ажиллуулахад өмнөх screenshot `/tmp`-д байхгүй бол аль хэдийн assets дотор байгаа зургийг ашиглана. Assets-аа хадгал. Диаграм болон preview нь builder-ээс үүснэ. Source код өөрчлөгдвөл excerpt-ийн мөр болон manifest-ийг дахин нягтал.

## Баталгаажуулалтын хүрээ

PPTX/Word файлын бүтэц, slide notes, source snapshot, PDF-ийн кирилл текст, слайдын preview, тайлангийн сонгосон PDF хуудсуудыг шалгасан. PowerPoint/Word-ийн native app энэ орчинд байгаагүй тул тэдгээрийн өөрийн renderer дээр layout-ийг баталгаажуулаагүй. Проектор дээр үзүүлэхийн өмнө өөрийн PowerPoint-оор нэг удаа нээж font/layout-аа шалга; PDF handout fallback бэлэн.

Камерын demo-г simulated Chromium fixture-ээр start/stop, алдаа, mobile layout шалгасан. Бодит камерын дүрс, remote CDN download болон шинэ recognition accuracy-г энэ ажилд хэмжээгүй. Бодит Atlas мэдээлэл, OTP, Vercel deployment өөрчлөөгүй.
