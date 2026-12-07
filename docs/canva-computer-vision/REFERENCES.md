# Судалгаа, зураг, бичлэгийн reference

Шалгасан огноо: 2026-12-07. Source checkout: `c6dd8d8bf2d0e883d386405c86e7b79faac7f994`.

## Судалгаа ба API

1. Zhang et al. (2020), **MediaPipe Hands: On-device Real-time Hand Tracking**. https://arxiv.org/abs/2006.10214 — бэлэн palm detector + landmark model-ийн үндэс. Өгүүллийн accuracy/latency-г энэ төслийн үзүүлэлт гэж ашиглаагүй.
2. Google AI Edge, **Hand Landmarker**. https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker — 21 landmark, handedness, image/world points, API.
3. Schneider et al. (2019), **Sign Language Recognition in the Wild with a Keypoint-Based Approach**. https://arxiv.org/abs/1906.12171 — keypoint/DTW чиглэлийн судалгаа. Манай implementation-ийн хуулбар эсвэл accuracy баталгаа биш.
4. OpenCV, **Thresholding Operations using inRange**. https://docs.opencv.org/4.13.0/da/d97/tutorial_threshold_inRange.html — HSV/маск аргын суурь reference. Төсөл дээр туршсан benchmark гэж үзээгүй.
5. MDN, **getUserMedia**. https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia — камерын permission ба secure context.

## Видео ба интерактив үзүүлэн

- **Hand landmark detection — ML on Web with MediaPipe: Episode 4**: https://www.youtube.com/watch?v=hV5S4iQhNkI . Видео гарчиг/URL search-аар олдсон; видео контентыг энд download хийж хуулбарлаагүй. YouTube-ийг энэ орчны web tool бүрэн нээж чадаагүй тул transcript, timestamp, clip-ийн нарийвчилсан тайлбар зохиогоогүй.
- **Google AI Edge Samples & Demos**: https://developers.google.com/edge/mediapipe/demos — албан ёсны browser demo ба source-ийн эхлэл.
- **01_landmarks_rps.webm / GIF**: 12 секунд, өөрийн үүсгэсэн схем анимейшн. `tests/hand-recognition.test.js`-ийн geometric construction-тэй ижил зарчим + production `lib/hand-recognition.js`. Камерын бичлэг биш.
- **02_gesture_to_text.webm / GIF**: 10 секунд, өөрийн үүсгэсэн хөдөлгөөний sequence. Production `encodeSampleV3`, `buildDictionary`, `createLiveRecognizer` ашигласан. JSON event 1320 ms sensor timestamp дээр candidate болсон. Self-match тул accuracy туршилт биш.

## Зургийн гарал

- **МУИС-ийн лого**: хэрэглэгчийн `Computer_vision.pdf`-ийн 1-р хуудсанд байсан 257×257 RGBA image-ийг өөрчлөлтгүй гаргасан. Байгууллагын батламж/endorsement гэсэн тайлбар нэмээгүй.
- **Learn / Conversation / Games screenshot**: өмнөх локал simulated browser fixture-ийн project UI зураг. `docs/presentation-2026-12-07/assets/`-аас авсан. Камер, account, model simulated байж болно; бодит accuracy-ийн нотолгоо биш.
- **Rock / Paper / Scissors illustration**: төслийн `public/gestures/hand-atlas.png`-ийн 5, 6, 7-р tile. Энэ atlas нь төслийн өмнөх generated illustration asset; бодит хүний camera photo биш.
- **21 цэг, system design, flow, DTW matrix, график**: төслийн source-д тулгуурласан энэ ажлын original schematic. Native PPTX line/text/shape-уудаар зурсан, тусдаа өөрчилж болно. DTW matrix нь тайлбарын жишээ, validation dataset-ийн бодит cost matrix биш.

## Canva

- PowerPoint import: https://www.canva.com/help/powerpoint-import/
- WEBM/GIF болон PPTX upload requirements: https://www.canva.com/help/upload-formats-requirements/

PPTX дотор native text/shapes байгааг шалгасан; Canva-ийн өөрийн import engine дээр account-тай баталгаажуулаагүй.
