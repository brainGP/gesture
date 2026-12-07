# -*- coding: utf-8 -*-
"""Build requested report, editable PPTX, handout and previews. No app changes.
Requires python-pptx, python-docx, reportlab, Pillow, pypdf.
"""
from pathlib import Path
import sys, json, re, shutil, textwrap, math, html, hashlib
from io import BytesIO
from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from docx import Document
from docx.shared import Inches as DI, Pt as DP, RGBColor as DC
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from reportlab.pdfgen import canvas as pdfcanvas
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image as RI, Preformatted, Table, TableStyle, PageBreak, KeepTogether
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.enums import TA_LEFT
sys.dont_write_bytecode=True
from content import SECTIONS, SOURCES

BASE=Path(__file__).resolve().parent
ROOT=BASE.parents[1]
ASSETS=BASE/'assets'; PREVIEW=BASE/'slide-previews'
ASSETS.mkdir(exist_ok=True); PREVIEW.mkdir(exist_ok=True)
FONT='/System/Library/Fonts/Supplemental/Arial.ttf'
BOLD='/System/Library/Fonts/Supplemental/Arial Bold.ttf'
MONO='/System/Library/Fonts/Menlo.ttc'
if not Path(FONT).exists():
    FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; MONO='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
BG='#0C1813'; CARD='#142C20'; GREEN='#92F2AC'; WHITE='#F0F8F1'; MUTED='#ABC2B3'; BLUE='#85D6EE'; ORANGE='#FFC88C'
def font(size,bold=False,mono=False): return ImageFont.truetype(MONO if mono else BOLD if bold else FONT,size)
def wrap(t,size,width,bold=False,mono=False):
    f=font(size,bold,mono); result=[]
    for paragraph in t.split('\n'):
        if not paragraph: result.append('');continue
        line=''
        for word in paragraph.split(' '):
            candidate=(line+' '+word).strip()
            if f.getlength(candidate)>width and line:result.append(line);line=word
            else:line=candidate
        result.append(line)
    return result
def drawtext(d,xy,t,size=28,fill=WHITE,width=1400,bold=False,mono=False,spacing=1.2):
    x,y=xy
    for line in wrap(t,size,width,bold,mono): d.text((x,y),line,font=font(size,bold,mono),fill=fill);y+=size*spacing
    return y
def figure(name, title, renderer):
    im=Image.new('RGB',(1500,1000),BG);d=ImageDraw.Draw(im)
    drawtext(d,(65,40),title,38,bold=True,width=1370)
    renderer(d)
    im.save(ASSETS/f'{name}.png')
def box(d,rect,text,color=GREEN,size=30):
    d.rounded_rectangle(rect,radius=22,fill=CARD,outline='#345441',width=2)
    x1,y1,x2,y2=rect
    lines=wrap(text,size,x2-x1-40,True)
    y=y1+(y2-y1-len(lines)*size*1.2)/2
    drawtext(d,(x1+20,y),text,size,color,x2-x1-40,True)
def arrow(d,a,b,color=GREEN,width=5):
    d.line([a,b],fill=color,width=width);theta=math.atan2(b[1]-a[1],b[0]-a[0]);L=17
    d.polygon([b,(b[0]-L*math.cos(theta-.5),b[1]-L*math.sin(theta-.5)),(b[0]-L*math.cos(theta+.5),b[1]-L*math.sin(theta+.5))],fill=color)

links=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]]
coords=[(560,860),(380,730),(265,615),(175,505),(105,405),(430,540),(400,370),(385,235),(375,125),(565,510),(560,320),(555,170),(550,65),(690,535),(710,355),(720,225),(730,135),(800,595),(850,460),(890,365),(920,280)]
def handdiagram(d):
    for a,b in links:d.line([(coords[a][0]+70,coords[a][1]+90),(coords[b][0]+70,coords[b][1]+90)],fill='#4A8964',width=13)
    palette=[ORANGE,GREEN,BLUE,'#DBB5FF','#FF9FA4']
    for i,(x,y) in enumerate(coords):
        x+=70;y+=90;color=WHITE if i==0 else palette[(i-1)//4]
        d.ellipse((x-22,y-22,x+22,y+22),fill=color)
        label=str(i);d.text((x-font(25,True).getlength(label)/2,y-15),label,font=font(25,True),fill=BG)
    for n,(label,col) in enumerate(zip(['1–4  Эрхий','5–8  Долоовор','9–12  Дунд','13–16  Ядам','17–20  Чигчий'],palette)):
        drawtext(d,(1050,280+n*95),label,29,col,width=420,bold=True)
    drawtext(d,(1050,790),'0 = бугуй\nСхем зураг: бодит\nкамерын frame биш',24,MUTED,width=400)
figure('landmarks','Гарын 21 цэг · тогтсон индекс',handdiagram)
def pipeline(d):
    items=[('01  CAMERA','video frame'),('02  MEDIAPIPE','21 × (x,y,z)'),('03  PROJECT CODE','geometry / DTW')]
    for i,(a,b) in enumerate(items):
        x=60+i*490;box(d,(x,220,x+410,440),a+'\n'+b,size=30)
        if i<2:arrow(d,(x+420,330),(x+470,330))
    box(d,(150,610,690,830),'Тоглоом\nrock / paper / scissors',BLUE)
    box(d,(810,610,1350,830),'Conversation\nхувийн дохио → текст',GREEN)
    arrow(d,(1265,455),(1080,590));arrow(d,(1080,460),(430,590))
    drawtext(d,(70,910),'Бэлэн neural model + төслийн дүрэм + хувийн template matching',26,MUTED)
figure('pipeline','Нэг камер, утга тайлбарлах хоёр арга',pipeline)
def architecture(d):
    box(d,(70,180,1430,550),'БРАУЗЕР · Next.js / React\nКамер → MediaPipe → features\nDTW worker → текст / тоглоомын move',size=36)
    arrow(d,(450,565),(450,660));arrow(d,(1050,660),(1050,565))
    box(d,(70,680,740,880),'NODE / API / SOCKET.IO\nөрөө · validation · хадгалалт',BLUE)
    box(d,(830,680,1430,880),'MONGODB ATLAS\nuser · private sign · sample',GREEN)
    arrow(d,(755,780),(815,780))
    drawtext(d,(80,925),'Camera frame бүр backend руу явдаггүй.',27,MUTED)
figure('architecture','Өгөгдөл хаана боловсруулагдах вэ?',architecture)
def angle(d):
    for x,deg,col,label in [(250,165,GREEN,'Сунгасан: 165°'),(950,90,ORANGE,'Нугарсан: 90°')]:
        j=(x+100,520);a=(x-80,650);theta=math.atan2(a[1]-j[1],a[0]-j[0])-math.radians(deg);b=(j[0]+260*math.cos(theta),j[1]+260*math.sin(theta))
        d.line([a,j,b],fill=col,width=16)
        for p,t in [(a,'base'),(j,'joint'),(b,'tip')]:d.ellipse((p[0]-13,p[1]-13,p[0]+13,p[1]+13),fill=WHITE);drawtext(d,(p[0]+20,p[1]+15),t,25,MUTED,width=200)
        drawtext(d,(x-120,770),label,38,col,width=600,bold=True)
    drawtext(d,(120,880),'Бодит код: хоёр үеийн min angle ≥145° БА forwardReach ≥0.2',29,MUTED,width=1300)
figure('angle','Үеийн өнцөг · сургалтын схем',angle)
def rps(d):
    for x,y,a,b in [(550,180,'ROCK','00000'),(80,650,'SCISSORS','01100'),(1030,650,'PAPER','11111')]:box(d,(x,y,x+370,y+160),a+'\n'+b,size=34)
    arrow(d,(580,355),(390,630));arrow(d,(470,730),(1000,730));arrow(d,(1190,620),(950,350))
    drawtext(d,(580,510),'дийлнэ',35,GREEN,width=420,bold=True)
    drawtext(d,(60,920),'Boolean дараалал: эрхий, долоовор, дунд, ядам, чигчий',28,MUTED)
figure('rps','Дохио ангилах ба ялагч бодох нь тусдаа',rps)
def online(d):
    for x,t in [(200,'PLAYER A'),(740,'SERVER'),(1280,'PLAYER B')]:
        drawtext(d,(x-120,170),t,32,GREEN,width=350,bold=True);d.line((x,240,x,870),fill='#345441',width=4)
    for y,a,b,t in [(330,200,740,'round:move = rock'),(460,1280,740,'round:move = scissors'),(650,740,200,'result: A wins'),(780,740,1280,'result: A wins')]:
        arrow(d,(a,y),(b,y),BLUE);drawtext(d,(min(a,b)+30,y-48),t,24,WHITE,width=500)
    drawtext(d,(80,930),'Шийдвэрийг сервер гаргана. Camera anti-cheat-ийн нотолгоо биш.',27,MUTED)
figure('online','Онлайн үеийн хялбаршуулсан sequence',online)
def normalization(d):
    for x,t in [(100,'RAW'),(850,'LOCAL SHAPE')]:
        box(d,(x,260,x+500,640),t+'\npᵢ − wrist\n÷ palm scale',size=35)
    arrow(d,(630,450),(810,450))
    box(d,(110,760,1390,900),'Orientation + image motion + two-hand relation тусдаа үлдэнэ',BLUE,30)
figure('normalization','Хэлбэрийг normalize хийнэ, утгатай хөдөлгөөнийг үлдээнэ',normalization)
def dtw(d):
    n=13;cell=48;start=(210,190)
    for i in range(n):
        for j in range(n):
            inband=abs(i-j)<=3; shade=40+int(60*(1-min(1,abs(i-j)/5)))
            color=(20,shade,45) if inband else (20,32,25)
            d.rectangle((start[0]+j*cell,start[1]+i*cell,start[0]+(j+1)*cell-3,start[1]+(i+1)*cell-3),fill=color)
    path=[(0,0),(1,1),(2,1),(3,2),(4,3),(5,4),(5,5),(6,6),(7,7),(8,8),(8,9),(9,10),(10,11),(11,12),(12,12)]
    d.line([(start[0]+(j+.5)*cell,start[1]+(i+.5)*cell) for i,j in path],fill=GREEN,width=8)
    drawtext(d,(920,260),'d(i,j) + min\n↑  ←  ↖\n\nХурд өөр ч\nзам төстэй',38,WHITE,width=500,bold=True)
    drawtext(d,(150,900),'Сургалтын matrix зураг. Бодит validation-ийн distance map биш.',27,MUTED)
figure('dtw','Dynamic Time Warping · хугацааг уян хатан тааруулах',dtw)
def live(d):
    stages=['Камер / landmarks','Хөдөлгөөн цуглуулах','DTW + evidence gate','Текст нэмэх']
    for i,t in enumerate(stages):
        y=170+i*180;box(d,(200,y,1300,y+120),f'{i+1:02d}  {t}',GREEN if i!=2 else BLUE,36)
        if i<3:arrow(d,(750,y+128),(750,y+168))
    drawtext(d,(140,930),'Unknown / uncertain үед текст нэмэхгүй.',29,MUTED)
figure('live','Conversation · асуултгүйгээр зөвшөөрсөн label нэмэх',live)
def latency(d):
    for i,(name,p50,p95) in enumerate([('10 label / 50 template',7.683,7.866),('25 label / 125 template',14.357,16.305),('50 label / 250 template',27.751,30.489)]):
        y=220+i*220;drawtext(d,(80,y),name,30,WHITE,width=800,bold=True)
        d.rounded_rectangle((80,y+60,80+p95*32,y+112),radius=8,fill='#2A5140')
        d.rounded_rectangle((80,y+60,80+p50*32,y+112),radius=8,fill=GREEN)
        drawtext(d,(80+p95*32+25,y+62),f'{p50:.2f} / {p95:.2f} ms',26,BLUE,width=400)
    drawtext(d,(80,900),'p50 / p95 · Apple M2 · Node 26.13.1 · synthetic matching CPU\nMediaPipe FPS, phone latency, accuracy БИШ.',25,MUTED,width=1300)
figure('latency','Template тоо өсөхөд matching-ийн хугацаа өснө',latency)
def storage(d):
    for i,(label,raw,stored) in enumerate([('1 гар',77250,34896),('2 гар',153750,69289)]):
        y=230+i*300;drawtext(d,(80,y),label,36,WHITE,width=300,bold=True)
        for j,(v,c) in enumerate([(raw,BLUE),(stored,GREEN)]):
            yy=y+65+j*70;d.rounded_rectangle((80,yy,80+v/160,yy+45),radius=8,fill=c);drawtext(d,(80+v/160+20,yy),f'{v:,} B',27,WHITE,width=500)
    drawtext(d,(80,900),'Цэнхэр: raw binary · Ногоон: DEFLATE-1\n150 frame synthetic fixture; metadata/base64 оруулаагүй.',26,MUTED,width=1350)
figure('storage','Хадгалалтын хэмжилт · хоёр төрлийн жишээ',storage)

# Source snapshots are intentionally unchanged; hashes are in the evidence manifest.
for src,dest in [('lib/hand-recognition.js','hand-recognition.snapshot.js'),('lib/game-rules.js','game-rules.snapshot.js')]:shutil.copyfile(ROOT/src,BASE/'examples'/dest)
def lines(path,a,b):return '\n'.join((ROOT/path).read_text().splitlines()[a-1:b])
CODES={
 'baseline':("examples/02-baseline.js",(BASE/'examples/02-baseline.js').read_text()),
 'drawing':('lib/signs/drawing.js:20–25',lines('lib/signs/drawing.js',20,25)),
 'geometry':('lib/hand-recognition.js:22–28',lines('lib/hand-recognition.js',22,28)),
 'rps':('lib/hand-recognition.js:95–100',lines('lib/hand-recognition.js',95,100)),
 'serialization':('lib/signs/sample-codec.js:22–35',lines('lib/signs/sample-codec.js',22,35)),
 'features':('lib/signs/features.js:10–26',lines('lib/signs/features.js',10,26)),
 'dtw':('lib/signs/recognition.js:119–125',lines('lib/signs/recognition.js',119,125)),
 'live':('lib/signs/live-recognizer.js:10–17',lines('lib/signs/live-recognizer.js',10,17))}
# readable pedagogical snippets for slides; full unmodified source in report appendix
SLIDE_CODES={
 'baseline': 'const indexUp = p[8].y < p[6].y;\n// Босоо гарын сургалтын baseline\n// Production ангилагч биш.',
 'drawing': 'for (const [a, b] of handLinks) {\n  ctx.moveTo(p[a].x * width,\n             p[a].y * height);\n  ctx.lineTo(p[b].x * width,\n             p[b].y * height);\n  ctx.stroke();\n}',
 'geometry': 'u = a - joint;\nv = b - joint;\nangle = acos(dot(u,v) / (|u|*|v|));\n\nextended = angle >= 145\n        && forwardReach >= 0.2;\n// Томьёоны псевдокод',
 'rps': 'if (extended.every(v => !v))\n  return { id: "rock" };\nif (extended.every(Boolean))\n  return { id: "paper" };\n// 01100 -> scissors\n// Хялбаршуулсан тайлбар',
 'serialization':'frame: [timeMs:f32, handCount:u8]\nhand:  [side:u8, score:f32,\n        worldFlag:u8]\npoints: 21 × 3 × Float32\nworld:  21 × 3 × Float32 (optional)\n// binary layout; JSON биш',
 'features':'relative = point - wrist;\nscale = length(p[9] - p[0]);\nlocal = project(relative, axes)\n      / scale;\n\n// pose, motion тусдаа үлдэнэ\n// Томьёоны псевдокод',
 'dtw':'D(i,j) = distance(i,j)\n  + min(D(i-1,j),\n        D(i,j-1),\n        D(i-1,j-1));\n\n// 32 frame, band = 6\n// Recurrence-ийн псевдокод',
 'live':'if (candidate !== previous)\n  resetEvidence();\nif (sameCandidateTwice\n    && elapsed >= 120)\n  appendWord(label);\n\n// Хялбаршуулсан тайлбар'}

# Existing fixture screenshots, clearly attributed as such. No real-camera claims.
screens=[('/tmp/hand-games-learn-simple-desktop.png','ui-learn'),('/tmp/hand-games-conversation-desktop.png','ui-conversation'),('/tmp/handplay-home-desktop.png','ui-games')]
for src,name in screens:
    if Path(src).exists():
        im=Image.open(src).convert('RGB');im.thumbnail((1600,1100));im.save(ASSETS/f'{name}.png')
if (ASSETS/'ui-learn.png').exists():
    im=Image.open(ASSETS/'ui-learn.png');w,h=im.size
    im.crop((int(w*.17),int(h*.09),int(w*.85),int(h*.58))).save(ASSETS/'ui-learn-camera.png')

# Detailed Markdown report.
md=['# Камераас харилцан яриа хүртэл\n\n## Төслийн дэлгэрэнгүй тайлан\n\n2026-12-07 · эх код c6dd8d8 · Монгол тайлбар\n\nГүйцэтгэсэн: __________\n\nЭнэ хавтас зөвхөн танилцуулгын материал. Аппликейшний behavior өөрчлөгдөөгүй.\n\n## Агуулга\n']
for i,s in enumerate(SECTIONS,1):md.append(f'{i}. {s["title"]}')
for i,s in enumerate(SECTIONS,1):
    md.append(f'\n## {i}. {s["title"]}\n')
    md.append('\n\n'.join(s['body']))
    if s.get('figure'):md.append(f'\n![{s["title"]}](assets/{s["figure"]}.png)\n')
    if s.get('code'):
        label,code=CODES[s['code']];md.append(f'\nКодын эх: `{label}`. Доорх нь эх кодын хэсэг; импорт болон гаднах хувьсагч шаардлагатай байж болно.\n\n```js\n{code}\n```\n')
    md.append(f'\nЭх код / нотолгоо: `{s["source"]}`.\n')
md.append('\n## Хавсралт A. Өөрчлөлтгүй эх код ба мөр тус бүрийн тайлбар\n')
APPENDIX=[
 ('lib/hand-recognition.js',1,109,'Бүрэн production ангилагч. 1–4: нэр/индекс/координат. 6–20: vector helper. 22–28: өнцөг. 30–36: validation. 38–55: дөрвөн хуруу. 57–70: эрхий. 72–93: алганы тэнхлэг ба heuristic confidence. 95–109: тоглоомын ID.'),
 ('lib/signs/drawing.js',1,33,'1: edge topology. 3–14: canvas хэмжээ ба DPR. 15–20: гарын өнгө. 21–27: сегмент. 28–32: landmark цэг. Энэ функц detection хийдэггүй.'),
 ('lib/game-rules.js',1,33,'7–11: target таах. 12–16: их тоо. 17–21: RPS. 22–27: хуруудах мөчлөг. 29–33: сервер хүлээн авах move validation. Танилт ба дүрэм тусдаа.'),
 ('lib/signs/features.js',1,31,'10–25: raw shape → local axes, scale; orientation ба image wrist үлдээнэ. 29–31: handedness-аар association. Гаралтын localShape нь анхны хадгалсан raw points-ийг өөрчлөхгүй.'),
 ('lib/signs/recognition.js',112,130,'DTW recurrence. previous, row хоёр мөр. Band хязгаарлалт. Non-negative cost bound. max(n,m)-д normalize. Дээрх prepareSequence болон frameDistance функцийг бүтэн модуль дотроос хэрэглэнэ.'),
 ('lib/signs/live-recognizer.js',1,27,'createLiveSession хөдөлгөөний хил, recognizeSequence DTW-г хариуцна. Evidence хоёр probe нийцэхийг шалгана. finish() fallback. Matching latency нь sensor хугацаанаас тусдаа.'),
 ('lib/signs/recording.js',24,46,'Шинэ detection л record хийнэ. Бодит capturedAt хадгална. Gap үед хоосон hands. v3 encode. 180 frame cap-тай.'),
 ('lib/signs/sample-codec.js',21,34,'Float32 little-endian binary encode. Array index-ийн дарааллыг nested loop хадгалдаг. world flag=1 үед нэмэлт 21×3 координат. Metadata-г normalize дахин шалгана.')]
for path,a,b,explain in APPENDIX:
    md.append(f'\n### {path}:{a}–{b}\n\n{explain}\n\n```js\n{lines(path,a,b)}\n```\n')
md.append('\n## Хавсралт B. Төхөөрөмж, туршилт, дахин ажиллуулах\n\n')
md.append('75/75 regression test: Node24, macOS, локал test database; duration 36.18 s. Бодит Atlas болон имэйл хүргэлтийг шалгаагүй. Synthetic benchmark: Node26.13.1, Apple M2. Эх лог өөрчлөлтгүй evidence/ дотор. Шинэ build/deploy хийх нь энэ баримтжуулалтын ажлын хүрээнд шаардлагагүй тул дахин хийгээгүй.\n\n')
md.append('```sh\nnode --version\nnode --test\nnode scripts/measure-live-recognition.mjs\nnode scripts/measure-sign-recognition.mjs --high-rate\nnode scripts/measure-sign-storage.mjs --high-rate\n```\n\nЭхний test команд төсөлд заасан Node24-өөр ажиллуулах ёстой; benchmark дахин ажиллуулахад өөр тоо гарч болно.\n')
md.append('\n## Хавсралт C. Үзүүлэнгийн screenshot\n\nЭдгээр зураг нь өмнөх локал browser fixture шалгалтын UI харагдац. Камер, account эсвэл model өгөгдөл simulated байж болно; шинэ бодит webcam accuracy эсвэл live deployment-ийн нотолгоо биш.\n')
for _,name in screens:
    if (ASSETS/f'{name}.png').exists():md.append(f'\n![{name} — fixture UI](assets/{name}.png)\n')
md.append('\n## Нэр томьёоны толь\n\n')
GLOSSARY=[('Landmark','Гарын тогтсон анатомийн байрлалын загварын таамагласан цэг.'),('Handedness','Зүүн/баруун гарын anatomical шошго; массивын индекс биш.'),('Feature','Цэгүүдээс гаргаж харьцуулахад зориулсан хэлбэр, чиглэл, хөдөлгөөний тоон шинж.'),('Normalization','Байрлал, хэмжээний нөлөөг тодорхой хэмжээнд багасгах хувиргалт.'),('Template','Хадгалсан demonstration-оос гаргасан recognition хэв загвар.'),('DTW','Өөр хэмнэлтэй хоёр sequence-г уян хатан хугацаагаар тааруулах арга.'),('Distance','Хоёр дохионы ялгааны тоо; бага байх нь төстэй. Probability биш.'),('Margin','Хамгийн сайн ба дараагийн өөр label-ийн distance-ийн зөрүү.'),('FPS / Hz','Нэг секундэд илрүүлсэн frame / observation-ийн тоо; target болон actual ялгаатай.'),('Latency','Тодорхой эхлэлээс тодорхой төгсгөл хүртэлх хугацаа; CPU ба end-to-end тусдаа.'),('Lossless','Шахалтад өгсөн bytes-ийг яг адил буцаах. Өмнөх quantization-г буцаахгүй.'),('Validation','Сурах/template үүсгэхэд ашиглаагүй тусдаа demonstration-оор шалгах.'),('Unknown / uncertain','Танихгүй / ялгалт эргэлзээтэй; систем үг нэмэхгүй татгалзана.')]
for a,b in GLOSSARY:md.append(f'- **{a}:** {b}')
md.append('\n## Судалгааны эх сурвалж\n\n2026-12-07-нд шалгасан. Төслийн source analysis нь дээрх кодын мөр, manifest, локал логт тулгуурлав.\n')
for key,label,url in SOURCES:md.append(f'\n- [{key}] [{label}]({url})')
md.append('\n\n## Хэлж болохгүй дүгнэлтүүд\n\n- “75 тест тэнцсэн тул 100% танина.”\n- “Би MediaPipe neural model-ийг өөрөө сургасан.”\n- “Бүх Монгол/Англи дохионы хэлийг орчуулна.”\n- “Нэг webcam харагдахгүй бүх талыг хэмжинэ.”\n- “DTW 8 ms тул camera-to-text үргэлж 8 ms.”\n- “Бүх төхөөрөмж дээр 30 FPS баталгаатай.”\n- “DEFLATE Float32-оос өмнөх бүх precision-ийг сэргээнэ.”\n')
(BASE/'Төслийн_дэлгэрэнгүй_тайлан.md').write_text('\n'.join(md))

# Speaker script and slide data. All main slide text remains editable in PPTX.
script=['# Илтгэгчийн тэмдэглэл\n\n35 орчим слайдыг 25–35 минутын тайлбарт ашиглаж болно. 15–20 минутын хувилбарт доорх үндсэн маршрут ашиглаад нарийн код, хадгалалт, metrics-ийн слайдыг асуултын үеэр нээнэ. Камерын live demo-д тусдаа 3–5 минут төлөвлө.\n']
core_titles=['Камераас харилцан яриа хүртэл','Шийдэх асуудал ба хүрээ','Өмнө ба одоо: Git-ээр батлагдах өөрчлөлт','Ямар аргууд байж болох вэ?','MediaPipe яг юуг хийдэг вэ?','21 цэгийн индексийг унших нь','Камер дээрх шугам яаж үүсдэг вэ?','Бодит ангилагч: үеийн өнцөг','Чулуу · Даавуу · Хайч','Онлайн тоглоомын lifecycle','Яагаад хөдөлгөөний түүх хэрэгтэй вэ?','Learn: хэрэглэгч юу хийх вэ?','Sample-ийн бүтэц ба индекс хадгалалт','DTW: удаан ба хурдан хөдөлгөөнийг тааруулах','Толь ба эргэлзээтэй үр дүн','Conversation: дохионоос шууд текст','Conversation интерфэйс: камер ба текст','Одоогийн хэмжсэн хурд','Танилт хэдэн хувьтай вэ?','Давуу тал ба бодит хязгаар','Дараагийн хөгжүүлэлтийн дараалал']
core=[i for i,s in enumerate(SECTIONS,1) if s['title'] in core_titles]
script.append('Үндсэн маршрут (слайдын дугаар): '+', '.join(map(str,core))+'.\n')
for i,s in enumerate(SECTIONS,1):
    script.append(f'\n## Слайд {i:02d}. {s["title"]}\n\n'+ '\n\n'.join(s['body'])+f'\n\nКодын тулгуур: {s["source"]}.\n\nШилжилт: '+('Дараагийн слайд энэ мэдээллийн дараагийн давхаргыг тайлбарлана.' if i<len(SECTIONS) else 'Демо ба асуулт. Accuracy-г хэмжээгүй гэдгийг дахин тодруулна.')+'\n')
script.append('''\n## Багш асууж болох асуулт\n\n**Өөрийн AI model-ийг сургасан уу?** — Үгүй. Бэлэн MediaPipe landmark model ашигласан. Миний боловсруулсан давхарга нь геометр, тоглоомын дүрэм, хувийн sequence matching, capture/storage, live lifecycle юм.\n\n**Зураг яагаад хадгалахгүй вэ?** — Одоогийн matching-д landmark sequence хангалттай, хэмжээ бага, raw video түгээхгүй. Гэхдээ нүүр/бие болон MediaPipe-ийн анхны алдааг дараа шинээр тооцох мэдээлэл дутна.\n\n**Яагаад DTW, LSTM биш вэ?** — Хувийн цөөн жишээгээр шинэ label нэмэхэд retraining шаардахгүй. Бодит dataset томорч DTW хангалтгүй нь хэмжигдвэл дараа classifier/temporal model-ийг харьцуулна.\n\n**Яагаад шууд нэг frame дээр үг болохгүй вэ?** — Хөдөлгөөн бүрэн болох, төстэй эхлэлтэй үгүүдийг ялгах, давхардлыг дарах нотолгоо шаардлагатай. Хэт эрт гаргасан буруу текстээс богино зөв хүлээлт дээр.\n\n**Хэдэн хувь зөв таньдаг вэ?** — Бодит камерын validation accuracy хараахан хэмжээгүй. 75 тест тэнцсэн, synthetic latency хэмжсэн; эдгээр нь өөр үзүүлэлт.\n\n**Интернетгүй ажиллах уу?** — Landmark/DTW тооцоолол локал. Гэхдээ анхны CDN/model таталт, login, Atlas хадгалалт сүлжээнээс хамаарна. Бүрэн offline flow баталгаажаагүй.\n\n**Утасны камер ажиллахгүй бол?** — HTTPS, permission, системийн camera privacy, өөр app, browser console-ийг шалгана. Браузерын хоригийг JavaScript хүчээр нээхгүй.\n''')
(BASE/'Илтгэгчийн_тэмдэглэл.md').write_text('\n'.join(script))

# Presentation with matching raster previews and handout pages.
prs=Presentation();prs.slide_width=Inches(13.333333);prs.slide_height=Inches(7.5)
prs.core_properties.title='Камераас харилцан яриа хүртэл';prs.core_properties.subject='Hand Games · MediaPipe · DTW';prs.core_properties.author='Төслийн эзэмшигч';prs.core_properties.keywords='Монгол, MediaPipe, landmark, DTW, тайлан'
slides_pdf=pdfcanvas.Canvas(str(BASE/'Танилцуулга.pdf'),pagesize=(960,540))
layout_checks=[]
def ppt_text(slide,x,y,w,h,t,size,color=WHITE,bold=False,mono=False):
    sh=slide.shapes.add_textbox(Inches(x/120),Inches(y/120),Inches(w/120),Inches(h/120));tf=sh.text_frame
    tf.word_wrap=True;tf.margin_left=0;tf.margin_right=0;tf.margin_top=0;tf.margin_bottom=0
    for i,line in enumerate(t.split('\n')):
        p=tf.paragraphs[0] if i==0 else tf.add_paragraph();p.text=line;p.font.name='Menlo' if mono else 'Arial';p.font.size=Pt(size*.6);p.font.bold=bold;p.font.color.rgb=RGBColor.from_string(color.strip('#'));p.space_after=Pt(size*.12);p.line_spacing=1.1
    return sh
def ppt_rect(slide,rect,fill):
    x,y,x2,y2=rect;shape=slide.shapes.add_shape(5,Inches(x/120),Inches(y/120),Inches((x2-x)/120),Inches((y2-y)/120));shape.fill.solid();shape.fill.fore_color.rgb=RGBColor.from_string(fill.strip('#'));shape.line.fill.background()
for i,s in enumerate(SECTIONS,1):
    slide=prs.slides.add_slide(prs.slide_layouts[6]);slide.background.fill.solid();slide.background.fill.fore_color.rgb=RGBColor.from_string(BG.strip('#'))
    im=Image.new('RGB',(1600,900),BG);d=ImageDraw.Draw(im)
    # exactly same frame in PPT and preview
    tag='HANDPLAY / '+('FOUNDATIONS' if i<=11 else 'GAME → SIGN' if i<=20 else 'PERSONAL RECOGNITION' if i<=28 else 'EVIDENCE & NEXT STEPS')
    drawtext(d,(70,42),tag,23,GREEN,width=1450,bold=True);ppt_text(slide,70,42,1450,40,tag,23,GREEN,True)
    title_size=53
    while len(wrap(s['title'],title_size,1450,True))>2:title_size-=1
    title_lines='\n'.join(wrap(s['title'],title_size,1450,True))
    drawtext(d,(70,108),title_lines,title_size,WHITE,width=1450,bold=True);ppt_text(slide,70,108,1450,140,title_lines,title_size,WHITE,True)
    has_visual=bool(s.get('figure') or s.get('code'));left_w=710 if has_visual else 1460
    points=s['points'];top=285
    if has_visual:
        for k,point in enumerate(points):
            y=top+k*165;rect=(70,y,750,y+142);d.rounded_rectangle(rect,radius=16,fill=CARD);ppt_rect(slide,rect,CARD)
            drawtext(d,(94,y+17),f'{k+1:02d}',21,GREEN,width=70,bold=True);ppt_text(slide,94,y+17,70,40,f'{k+1:02d}',21,GREEN,True)
            sz=30
            while len(wrap(point,sz,615,True))*sz*1.2>95:sz-=1
            txt='\n'.join(wrap(point,sz,615,True));drawtext(d,(94,y+49),txt,sz,WHITE,width=615,bold=True);ppt_text(slide,94,y+49,615,98,txt,sz,WHITE,True)
    else:
        for k,point in enumerate(points):
            x=70+k*498;rect=(x,300,x+465,680);d.rounded_rectangle(rect,radius=20,fill=CARD);ppt_rect(slide,rect,CARD)
            drawtext(d,(x+28,330),f'{k+1:02d}',39,GREEN,width=380,bold=True);ppt_text(slide,x+28,330,380,70,f'{k+1:02d}',39,GREEN,True)
            sz=36
            while len(wrap(point,sz,405,True))*sz*1.2>228:sz-=1
            txt='\n'.join(wrap(point,sz,405,True));drawtext(d,(x+28,425),txt,sz,WHITE,width=405,bold=True);ppt_text(slide,x+28,425,405,240,txt,sz,WHITE,True)
        foot='Дэлгэрэнгүй тайлбар, кодын хэсгүүд нь speaker notes болон тайланд бий.'
        drawtext(d,(70,750),foot,23,MUTED,width=1460);ppt_text(slide,70,750,1460,50,foot,23,MUTED)
    # Code takes priority on code slides; diagrams remain in report + other slides.
    if s.get('code'):
        rect=(790,280,1530,785);d.rounded_rectangle(rect,radius=20,fill='#0A120E');ppt_rect(slide,rect,'#0A120E')
        drawtext(d,(820,305),'CODE / '+s['code'].upper(),22,GREEN,width=660,bold=True);ppt_text(slide,820,305,660,40,'CODE / '+s['code'].upper(),22,GREEN,True)
        code=SLIDE_CODES[s['code']];sz=26
        while any(font(sz,mono=True).getlength(line)>665 for line in code.splitlines()):sz-=1
        drawtext(d,(820,370),code,sz,WHITE,width=665,mono=True,spacing=1.5);ppt_text(slide,820,370,665,375,code,sz,WHITE,False,True)
        cap='Эх кодын бүтэн хэсэг тайлангийн хавсралтад.';drawtext(d,(820,748),cap,19,MUTED,width=660);ppt_text(slide,820,748,660,35,cap,19,MUTED)
    elif s.get('figure'):
        fp=ASSETS/f'{s["figure"]}.png';pic=Image.open(fp);pic.thumbnail((740,493));px=790+(740-pic.width)//2;py=282+(493-pic.height)//2
        im.paste(pic,(px,py));slide.shapes.add_picture(str(fp),Inches(px/120),Inches(py/120),width=Inches(pic.width/120),height=Inches(pic.height/120))
        if s['figure'].startswith('ui-'):
            cap='Өмнөх simulated browser fixture · бодит камерын хэмжилт биш'
            drawtext(d,(790,790),cap,17,MUTED,width=740);ppt_text(slide,790,790,740,45,cap,17,MUTED)
    source=s['source'];short=source if len(source)<120 else source[:117]+'…'
    drawtext(d,(70,846),short,17,MUTED,width=1370);ppt_text(slide,70,846,1370,30,short,17,MUTED)
    drawtext(d,(1460,835),f'{i:02d}',28,GREEN,width=90,bold=True);ppt_text(slide,1460,835,90,45,f'{i:02d}',28,GREEN,True)
    slide.notes_slide.notes_text_frame.text=f'Слайд {i}: {s["title"]}\n\n'+'\n\n'.join(s['body'])+f'\n\nЭх код: {s["source"]}.\nЗураг/код: схем болон псевдокод гэж тэмдэглэсэн хэсэг нь тайлбарын зориулалттай. Бодит source snapshot тайланд бий.'
    out=PREVIEW/f'{i:02d}.png';im.save(out);slides_pdf.drawImage(str(out),0,0,width=960,height=540);slides_pdf.showPage()
    layout_checks.append({'slide':i,'title':s['title'],'shapes':len(slide.shapes),'notes':len(slide.notes_slide.notes_text_frame.text),'preview':out.name})
slides_pdf.save();prs.save(BASE/'Танилцуулга.pptx')
(BASE/'evidence/slide-layout.json').write_text(json.dumps(layout_checks,ensure_ascii=False,indent=2))
# Contact sheets aid visual review.
for start in range(0,len(SECTIONS),12):
    sheet=Image.new('RGB',(1600,math.ceil(min(12,len(SECTIONS)-start)/3)*330),'#DFE7E1')
    for j in range(start,min(start+12,len(SECTIONS))):
        thumb=Image.open(PREVIEW/f'{j+1:02d}.png').resize((510,287));x=15+(j-start)%3*530;y=15+(j-start)//3*330;sheet.paste(thumb,(x,y));ImageDraw.Draw(sheet).text((x,y+290),str(j+1),fill=BG,font=font(22,True))
    sheet.save(ASSETS/f'contact-{start//12+1}.jpg')

# DOCX and searchable Cyrillic report PDF generated from same Markdown.
doc=Document();sec=doc.sections[0];sec.top_margin=DI(.7);sec.bottom_margin=DI(.7);sec.left_margin=DI(.8);sec.right_margin=DI(.8)
normal=doc.styles['Normal'];normal.font.name='Arial';normal.font.size=DP(10.5);normal.paragraph_format.space_after=DP(7)
for name in ['Title','Heading 1','Heading 2','Heading 3']:
    doc.styles[name].font.name='Arial';doc.styles[name].font.color.rgb=DC.from_string('176B40')
header=sec.header.paragraphs[0];header.text='HANDPLAY  /  ТӨСЛИЙН ТАЙЛАН';header.style='Caption'
footer=sec.footer.paragraphs[0];footer.text='2026-12-07  ·  c6dd8d8  ·  '
fld=OxmlElement('w:fldSimple');fld.set(qn('w:instr'),'PAGE');footer._p.append(fld)
pdfmetrics.registerFont(TTFont('MN',FONT));pdfmetrics.registerFont(TTFont('MN-Bold',BOLD));pdfmetrics.registerFontFamily('MN',normal='MN',bold='MN-Bold',italic='MN',boldItalic='MN-Bold')
styles=getSampleStyleSheet()
styles.add(ParagraphStyle(name='MNBody',fontName='MN',fontSize=10,leading=15,spaceAfter=8))
styles.add(ParagraphStyle(name='MNTitle',fontName='MN-Bold',fontSize=25,leading=31,spaceAfter=18,textColor=colors.HexColor('#176B40')))
styles.add(ParagraphStyle(name='MNH1',fontName='MN-Bold',fontSize=18,leading=23,spaceBefore=15,spaceAfter=10,textColor=colors.HexColor('#176B40'),keepWithNext=True))
styles.add(ParagraphStyle(name='MNH2',fontName='MN-Bold',fontSize=13,leading=18,spaceBefore=12,spaceAfter=8,keepWithNext=True))
styles.add(ParagraphStyle(name='MNCode',fontName='MN',fontSize=7.5,leading=10,backColor=colors.HexColor('#F0F4F1'),borderPadding=7,spaceBefore=5,spaceAfter=8))
styles.add(ParagraphStyle(name='MNTOC',fontName='MN',fontSize=10,leading=13,spaceAfter=3))
story=[];in_code=False;codebuf=[];parbuf=[];in_toc=False
def flush():
    if not parbuf:return
    t=' '.join(parbuf);parbuf.clear();clean=re.sub(r'\*\*(.*?)\*\*',r'\1',t);clean=re.sub(r'`([^`]+)`',r'\1',clean);clean=re.sub(r'\[([^]]+)\]\(([^)]+)\)',r'\1 — \2',clean)
    doc.add_paragraph(clean)
    story.append(Paragraph(html.escape(clean),styles['MNBody']))
def codeblock(text):
    for l in text.splitlines():
        p=doc.add_paragraph();p.paragraph_format.space_after=DP(0);p.paragraph_format.line_spacing=1.0;r=p.add_run(l or ' ');r.font.name='Menlo';r.font.size=DP(7.5)
        shd=OxmlElement('w:shd');shd.set(qn('w:fill'),'F0F4F1');p._p.get_or_add_pPr().append(shd)
    # Wrap long source lines visually only; source snapshots remain unchanged.
    wrapped=[]
    for l in text.splitlines():wrapped+=textwrap.wrap(l,95,replace_whitespace=False,drop_whitespace=False) or [' ']
    # Break chunks to allow page splitting; no monolithic oversized table.
    for k in range(0,len(wrapped),25):story.append(Preformatted('\n'.join(wrapped[k:k+25]),styles['MNCode']))
for line in '\n'.join(md).splitlines():
    if line.startswith('```'):
        flush()
        if in_code:codeblock('\n'.join(codebuf));codebuf=[]
        in_code=not in_code;continue
    if in_code:codebuf.append(line);continue
    image=re.match(r'!\[([^]]*)\]\(([^)]+)\)',line)
    if image:
        flush();p=BASE/image[2]
        if p.exists():
            doc.add_picture(str(p),width=DI(6.6));doc.add_paragraph(image[1],style='Caption')
            img=Image.open(p);scale=min(440/img.width,480/img.height);w=img.width*scale;h=img.height*scale
            story.append(RI(str(p),width=w,height=h));story.append(Paragraph(html.escape(image[1]),styles['MNBody']))
        continue
    m=re.match(r'^(#{1,3}) (.*)',line)
    if m:
        flush();level=len(m[1]);text=m[2]
        if text=='Агуулга':doc.add_page_break();story.append(PageBreak());in_toc=True
        elif in_toc:doc.add_page_break();story.append(PageBreak());in_toc=False
        doc.add_heading(text,level=0 if level==1 else level-1);story.append(Paragraph(html.escape(text),styles['MNTitle' if level==1 else 'MNH1' if level==2 else 'MNH2']));continue
    if in_toc and re.match(r'^\d+\. ',line):
        flush();p=doc.add_paragraph(line);p.paragraph_format.space_after=DP(3);p.paragraph_format.line_spacing=1
        story.append(Paragraph(html.escape(line),styles['MNTOC']));continue
    if not line.strip():flush()
    elif line.startswith('- '):flush();parbuf.append('• '+line[2:]);flush()
    else:parbuf.append(line)
flush()
doc.core_properties.title='Камераас харилцан яриа хүртэл — Төслийн дэлгэрэнгүй тайлан';doc.core_properties.author='Төслийн эзэмшигч';doc.save(BASE/'Төслийн_дэлгэрэнгүй_тайлан.docx')
def report_footer(c,d):
    c.setFont('MN',8);c.setFillColor(colors.HexColor('#567061'));c.drawString(44,25,'HANDPLAY · 2026-12-07 · c6dd8d8');c.drawRightString(550,25,str(d.page))
pdf=SimpleDocTemplate(str(BASE/'Төслийн_дэлгэрэнгүй_тайлан.pdf'),pagesize=(595.28,841.89),rightMargin=44,leftMargin=44,topMargin=40,bottomMargin=44,title='Камераас харилцан яриа хүртэл',author='Төслийн эзэмшигч')
pdf.build(story,onFirstPage=report_footer,onLaterPages=report_footer)
print(json.dumps({'sections':len(SECTIONS),'slides':len(prs.slides),'markdownCharacters':len('\n'.join(md)),'output':str(BASE)},ensure_ascii=False))
