# Computer_vision — Canva-д засварлах багц

Эх загвар: `/Users/brian/Desktop/Computer_vision.pdf`, 11 хуудастай, Canva export. Нүүрэн дээрх **Э. Бат-Оргил · 24B1NUM1419**, цэнхэр МУИС-ийн лого, цагаан фон, зүүн визуал/код + баруун тайлбарын байрлалыг дагав. Хуучин fork/signal агуулгыг төслийн тайлангаар сольсон шинэ **28 слайд** бэлтгэсэн.

## Canva-д оруулах

1. **Computer_vision_edited.pptx**-ийг Canva-ийн desktop web рүү upload/import хийнэ. [Canva-ийн албан ёсны PowerPoint import заавар](https://www.canva.com/help/powerpoint-import/).
2. Текст, код, 21 цэг, шугам, хүснэгт, системийн схем, график нь PPTX дотор тусдаа native объект. Тэдгээрийг бүтэн слайдын зураг болгож нэгтгээгүй. Лого болон UI screenshot нь зургийн элемент тул тэдгээрийн доторх үгийг тусад нь edit хийхгүй; зургийг replace/resize хийж болно.
3. `media/01_landmarks_rps.webm`, `media/02_gesture_to_text.webm` файлуудаа upload хийнэ. 25, 26-р слайдын poster-ийн оронд бичлэгээ байрлуулна. GIF хувилбарууд мөн бий. Canva нь WEBM/GIF форматыг дэмждэг: [upload formats](https://www.canva.com/help/upload-formats-requirements/).
4. Зураг болгон нээх бол PDF/PNG preview бий. Засварлах үндсэн эх нь **PPTX**.
5. Canva import хийсний дараа гарчиг, кирилл үсэг, code font, шугам, холбоосоо нэг удаа шалга. Энэ орчинд Canva account руу import хийж туршаагүй; экспортын бүтэц ба харагдацыг локал шалгасан. Тусгай animation, WordArt, 3D, pattern fill ашиглаагүй.

## Файлууд

| Файл / хавтас | Юунд хэрэглэх |
| --- | --- |
| `Computer_vision_edited.pptx` | Canva-д засварлах 28 слайдын үндсэн эх; Монгол notes-той |
| `Computer_vision_edited.pdf` | Ижил загвартай vector PDF; танилцуулах/хуваалцах |
| `Computer_vision_тайлан.docx` | Word-д засварлах дэлгэрэнгүй төслийн тайлан |
| `Илтгэгчийн_тайлбар.md` | Слайд бүр дээр ярих Монгол тайлбар |
| `media/` | 12 ба 10 секундийн 1280×720 WEBM, GIF хувилбарууд |
| `assets/` | Лого, төслийн зураг, видео poster, contact sheet |
| `previews/` | Слайд бүрийн PNG preview; editable эх нь PPTX |
| `code/` | Камерын сургалтын demo, classifier snapshot, synthetic sequence demo |
| `REFERENCES.md` | Судалгааны болон видео reference, зураг/бичлэгийн гарал |
| `evidence/` | Эх PDF-ийн текст, шинэчилсэн demo data, layout/файлын шалгалт |

## Илтгэх дараалал

Камер → MediaPipe → 21 цэг → геометр → RPS/онлайн өрөө → Learn → чанар/хадгалалт → normalization → DTW → live текст → хэмжилт/хязгаар. 25, 26-р слайд нь бичлэгтэй тайлбарын хэсэг. 27-р слайдын судалгаа болон видео холбоосууд дарж нээгдэнэ. Бүх дэлгэрэнгүй тайлбар `Илтгэгчийн_тайлбар.md` болон PowerPoint Notes-д бий.

Бичлэгүүд **synthetic схем анимейшн**, бодит webcam footage биш. Эхнийх production `classifyHand` дээр geometric fixture ашигласан. Хоёр дахь нь production encode → dictionary → live recognizer-ийг ажиллуулж candidate гаргасан synthetic self-match. Шинэ хүний held-out accuracy туршилт биш.

75/75 тест болон Apple M2 timing нь өмнөх 2026-12-07-ны локал log-оос. Энэ шинэ загвар гаргах ажилд app build, test, Atlas, email, Vercel deployment-ийг дахин ажиллуулаагүй. Application code болон өгөгдөл өөрчлөгдөөгүй. Бодит камерын accuracy хэмжээгүй, зохиомол хувь оруулаагүй.

## Дахин үүсгэх

Төслийн root-оос:

```sh
node docs/canva-computer-vision/generate-demo-data.mjs
/tmp/handplay-report-tools/bin/python docs/canva-computer-vision/build-media.py
/tmp/handplay-report-tools/bin/python docs/canva-computer-vision/build.py
```

Python хэрэгслүүд өмнөх `docs/presentation-2026-12-07/requirements.txt`-д бий. Builder нь macOS Arial/Menlo font, эх PDF, өмнөх материалын зураг/тайлбар, local FFmpeg зам ашигладаг. Зөвхөн бэлэн PPTX/PDF-ийг нээхэд эдгээр хэрэгсэл шаардлагагүй.
