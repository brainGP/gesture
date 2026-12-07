# -*- coding: utf-8 -*-
"""Editable Canva-oriented deck, following supplied Computer_vision.pdf.
No changes to application code. Native text/shapes in PPTX and vector PDF.
"""
from pathlib import Path
import sys,json,math,shutil,subprocess,io,textwrap,hashlib
sys.dont_write_bytecode=True
from PIL import Image,ImageDraw,ImageFont
from pypdf import PdfReader
from pptx import Presentation
from pptx.util import Inches,Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE,MSO_CONNECTOR
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from docx import Document
from docx.shared import Inches as DI,Pt as DP,RGBColor as DC
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

B=Path(__file__).resolve().parent; ROOT=B.parents[1];OLD=B.parent/'presentation-2026-12-07'
sys.path.insert(0,str(OLD));from content import SECTIONS,SOURCES
bytitle={s['title']:s for s in SECTIONS}
for p in ['assets','media','previews','evidence']:(B/p).mkdir(exist_ok=True)
F='/System/Library/Fonts/Supplemental/Arial.ttf';FB='/System/Library/Fonts/Supplemental/Arial Bold.ttf';FM='/System/Library/Fonts/Menlo.ttc'
pdfmetrics.registerFont(TTFont('ArialMN',F));pdfmetrics.registerFont(TTFont('ArialMN-B',FB));pdfmetrics.registerFont(TTFont('MenloMN',FM,subfontIndex=0))
WHITE='#FFFFFF';BLACK='#111820';GRAY='#53606D';BLUE='#009CF3';NAVY='#173568';LIGHT='#F3F6F9';LINE='#DDE5ED';GREEN='#15864B';ORANGE='#B86E14'
def font(n,bold=False,mono=False):return ImageFont.truetype(FM if mono else FB if bold else F,int(n))
def wraps(t,n,w,bold=False,mono=False):
 out=[];f=font(n,bold,mono)
 for p in t.split('\n'):
  row=''
  for word in p.split(' '):
   if row and f.getlength(row+' '+word)>w:out.append(row);row=word
   else:row=(row+' '+word).strip()
  out.append(row)
 return out
logo=B/'assets/num-logo.png';PdfReader('/Users/brian/Desktop/Computer_vision.pdf').pages[0].images[0].image.save(logo)
for name in ['ui-learn','ui-learn-camera','ui-conversation','ui-games']:
 if (OLD/f'assets/{name}.png').exists():shutil.copyfile(OLD/f'assets/{name}.png',B/f'assets/{name}.png')
atlas=Image.open(ROOT/'public/gestures/hand-atlas.png');cw,ch=atlas.width//5,atlas.height//2
for name,i in [('rock',5),('paper',6),('scissors',7)]:atlas.crop(((i%5)*cw,(i//5)*ch,(i%5+1)*cw,(i//5+1)*ch)).save(B/f'assets/{name}.png')

prs=Presentation();prs.slide_width=Inches(13.333333);prs.slide_height=Inches(7.5)
prs.core_properties.title='Компьютер харааны үндэс — Гарын дохио таних систем';prs.core_properties.author='Э. Бат-Оргил · 24B1NUM1419'
pdf=Canvas(str(B/'Computer_vision_edited.pdf'),pagesize=(1440,810));pdf.setTitle('Компьютер харааны үндэс — Гарын дохио таних систем');pdf.setAuthor('Э. Бат-Оргил · 24B1NUM1419')
renderchecks=[]
class Scene:
 def __init__(self,title,num,ref='',cover=False):
  self.num=num;self.title=title;self.ref=ref;self.slide=prs.slides.add_slide(prs.slide_layouts[6]);self.slide.background.fill.solid();self.slide.background.fill.fore_color.rgb=RGBColor(255,255,255)
  self.im=Image.new('RGB',(1440,810),WHITE);self.d=ImageDraw.Draw(self.im);self.bounds=[];self.notes=''
  if cover:
   for k in range(16):
    pts=[(x,150+k*11+60*math.sin(x/170+k*.07)) for x in range(720,1441,60)]
    for a,b in zip(pts,pts[1:]):self.line(a,b,'#EFF2F4',1)
   self.rect(1180,744,260,18,BLUE)
  self.image(logo,1255,40,112,112)
  if not cover:self.text(70,54,1150,100,title,40,BLACK,True)
  self.text(70,762,1250,32,ref,15,GRAY)
  if not cover:self.text(1340,755,48,35,f'{num:02d}',19,NAVY,True)
 def text(self,x,y,w,h,t,size=28,color=BLACK,bold=False,mono=False,url=None):
  rows=wraps(t,size,w,bold,mono);lineh=size*1.2
  if len(rows)*lineh>h+4:self.bounds.append({'text':t[:70],'needed':len(rows)*lineh,'height':h})
  tf=self.slide.shapes.add_textbox(Inches(x/108),Inches(y/108),Inches(w/108),Inches(h/108)).text_frame;tf.word_wrap=False
  tf.margin_left=tf.margin_right=tf.margin_top=tf.margin_bottom=0
  for i,row in enumerate(rows):
   p=tf.paragraphs[0] if i==0 else tf.add_paragraph();p.text=row;p.font.name='Courier New' if mono else 'Arial';p.font.size=Pt(size*2/3);p.font.bold=bold;p.font.color.rgb=RGBColor.from_string(color[1:]);p.space_after=Pt(0);p.line_spacing=1.2
   if url:
    for r in p.runs:r.hyperlink.address=url
   self.d.text((x,y+i*lineh),row,font=font(size,bold,mono),fill=color)
   pdf.setFillColor(color);pdf.setFont('MenloMN' if mono else 'ArialMN-B' if bold else 'ArialMN',size);pdf.drawString(x,810-y-size-i*lineh,row)
  if url:pdf.linkURL(url,(x,810-y-h,x+w,810-y),relative=0,thickness=0)
 def rect(self,x,y,w,h,fill=LIGHT,stroke=None,radius=0):
  sh=self.slide.shapes.add_shape(MSO_SHAPE.RECTANGLE,Inches(x/108),Inches(y/108),Inches(w/108),Inches(h/108));sh.fill.solid();sh.fill.fore_color.rgb=RGBColor.from_string(fill[1:]);sh.line.fill.background()
  self.d.rectangle((x,y,x+w,y+h),fill=fill,outline=stroke)
  pdf.setFillColor(fill);pdf.setStrokeColor(stroke or fill);pdf.rect(x,810-y-h,w,h,stroke=int(bool(stroke)),fill=1)
 def line(self,a,b,color=BLUE,width=3,arrow=False):
  self.d.line([a,b],fill=color,width=max(1,int(width)))
  pdf.setStrokeColor(color);pdf.setLineWidth(width);pdf.line(a[0],810-a[1],b[0],810-b[1])
  sh=self.slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT,Inches(a[0]/108),Inches(a[1]/108),Inches(b[0]/108),Inches(b[1]/108));sh.line.color.rgb=RGBColor.from_string(color[1:]);sh.line.width=Pt(width*2/3)
  if arrow:
   t=math.atan2(b[1]-a[1],b[0]-a[0]);p=(b[0]-15*math.cos(t-.4),b[1]-15*math.sin(t-.4));q=(b[0]-15*math.cos(t+.4),b[1]-15*math.sin(t+.4));self.line(p,b,color,width);self.line(q,b,color,width)
 def circle(self,x,y,r,fill=BLUE,stroke=None):
  sh=self.slide.shapes.add_shape(MSO_SHAPE.OVAL,Inches((x-r)/108),Inches((y-r)/108),Inches(2*r/108),Inches(2*r/108));sh.fill.solid();sh.fill.fore_color.rgb=RGBColor.from_string(fill[1:]);sh.line.fill.background()
  self.d.ellipse((x-r,y-r,x+r,y+r),fill=fill,outline=stroke);pdf.setFillColor(fill);pdf.circle(x,810-y,r,stroke=0,fill=1)
 def image(self,p,x,y,w,h):
  im=Image.open(p).convert('RGBA');scale=min(w/im.width,h/im.height);ww,hh=int(im.width*scale),int(im.height*scale);xx=x+(w-ww)/2;yy=y+(h-hh)/2
  self.slide.shapes.add_picture(str(p),Inches(xx/108),Inches(yy/108),width=Inches(ww/108),height=Inches(hh/108));self.im.paste(im.resize((ww,hh)),(int(xx),int(yy)),im.resize((ww,hh)));pdf.drawImage(str(p),xx,810-yy-hh,width=ww,height=hh,mask='auto')
 def node(self,x,y,w,h,label,color=LIGHT):
  self.rect(x,y,w,h,color);self.rect(x,y,5,h,BLUE);self.text(x+20,y+18,w-40,h-24,label,27,BLACK,True)
 def bullets(self,items,x=875,y=225,w=485,size=30):
  yy=y
  for i,t in enumerate(items,1):
   self.text(x,yy,w,36,f'{i:02d}',19,BLUE,True)
   rows=wraps(t,size,w,True);h=len(rows)*size*1.2+8;self.text(x,yy+39,w,h,t,size,BLACK,True);yy+=h+80
 def code(self,code,x=70,y=200,w=735,h=475,size=25):
  self.rect(x,y,w,h,'#1C232C');self.text(x+23,y+20,w-46,35,'JAVASCRIPT · ЭХ КОД / ТАЙЛБАР',16,'#8ED6FF',True)
  rows=code.split('\n');actual=size
  while any(font(actual,mono=True).getlength(row)>w-46 for row in rows):actual-=1
  yy=y+78
  for row in rows:
   color='#91CBFF' if row.lstrip().startswith(('const','return','export','if')) else '#C3D5E6'
   self.text(x+23,yy,w-46,actual*1.45,row,actual,color,False,True);yy+=actual*1.45
 def finish(self,notes):
  self.notes=notes;self.slide.notes_slide.notes_text_frame.text=notes+'\n\nЭх код / reference: '+self.ref
  self.im.save(B/f'previews/{self.num:02d}.png');pdf.showPage();renderchecks.append({'slide':self.num,'title':self.title,'shapes':len(self.slide.shapes),'overflow':self.bounds})

LINKS=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]]
HAND=[(560,860),(380,730),(265,615),(175,505),(105,405),(430,540),(400,370),(385,235),(375,125),(565,510),(560,320),(555,170),(550,65),(690,535),(710,355),(720,225),(730,135),(800,595),(850,460),(890,365),(920,280)]
def hand(s,x=100,y=180,w=640,h=500,numbers=True):
 pts=[(x+a/1000*w,y+b/1000*h) for a,b in HAND]
 for a,b in LINKS:s.line(pts[a],pts[b],'#9DB8D7',5)
 pal=[BLUE,'#23A079','#8C70C9','#D08C27','#D36679']
 for i,(xx,yy) in enumerate(pts):
  s.circle(xx,yy,12,NAVY if i==0 else pal[(i-1)//4]);
  if numbers:s.text(xx+14,yy-17,44,35,str(i),22,NAVY,True)
def note(title):return '\n\n'.join(bytitle[title]['body'])
slides=[]
def start(title,ref='',notes_title=None,cover=False):
 s=Scene(title,len(slides)+1,ref,cover);slides.append(s);s.base_notes=note(notes_title) if notes_title else '';return s
def end(s,extra=''):s.finish(s.base_notes+('\n\n'+extra if extra else ''))

s=start('Компьютер харааны үндэс','Э. Бат-Оргил · 24B1NUM1419 · 2026-12-07',cover=True)
s.text(70,220,1050,145,'КОМПЬЮТЕР ХАРААНЫ\nҮНДЭС',57,BLACK,True)
s.text(72,405,940,100,'Гарын дохио таних вебсистем',40,NAVY,True)
s.text(72,520,780,80,'MediaPipe → онлайн тоглоом → хувийн дохио → текст',29,GRAY)
hand(s,960,390,320,270,False)
end(s,'Эх PDF-ийн цагаан, цэнхэр МУИС загвар болон нэр, оюутны кодыг хадгалсан. Хуучин fork/signal хичээлийн агуулгыг гарын дохио таних төслөөр сольсон. Төсөл MediaPipe-ийн бэлэн Hand Landmarker ашигладаг; neural model-ийг өөрөө сургаагүй.')

s=start('ТӨСЛИЙН ХӨГЖЛИЙН ДАРААЛАЛ','Эх код: lib/hand-recognition.js; lib/signs/recognition.js', 'Камераас харилцан яриа хүртэл')
for i,(a,b) in enumerate([('01','Гарын 21 цэг'),('02','Хурууны төлөв'),('03','Онлайн тоглоом'),('04','Learn: хадгалах'),('05','Conversation: текст')]):
 y=180+i*103;s.text(80,y,80,50,a,33,BLUE,True);s.node(200,y-5,600,78,b); 
 if i<4:s.line((500,y+78),(500,y+97),BLUE,3,True)
s.bullets(['Цэгийг загвар олно.','Төслийн код утгыг тайлбарлана.','Хадгалсан хөдөлгөөнтэй харьцуулж үг гаргана.'],y=225)
end(s)

s=start('ЯМАР АСУУДЛЫГ ШИЙДЭЖ БАЙНА ВЭ?','app/learn/sign-learning-client.jsx; app/conversation/conversation-client.jsx','Шийдэх асуудал ба хүрээ')
s.image(B/'assets/ui-conversation.png',70,190,740,500);s.bullets(['Камераар дохио гаргаж тоглох.','Өөрийн дохиог өөрийн үгтэй холбох.','Утасныхаа дэлгэцээр хүссэнээ хэлэх.'],y=205)
end(s,'UI зураг нь өмнөх simulated browser fixture. Бодит камерын accuracy туршилт биш. Одоогийн систем нь байгалийн дохионы хэлийг бүхэлд нь орчуулдаг систем биш.')

s=start('АРГУУДЫН ХАРЬЦУУЛАЛТ БА СОНГОЛТ','Судалгаа: [R1] MediaPipe; [R3] OpenCV; [R4] Keypoint + DTW','Ямар аргууд байж болох вэ?')
rows=[('Арга','Давуу тал','Хязгаар / сонголт'),('HSV / контур','Энгийн маск, бага алгоритм','Гэрэл ба дэвсгэрээс хамаарна'),('CNN / temporal model','Dataset-аас ангилал сурна','Өгөгдөл, сургалт, validation хэрэгтэй'),('Landmark + геометр','Цөөн статик дохио, тайлбарлахад амар','Тоглоомд сонгосон'),('Landmark + DTW','Цөөн хувийн жишээ, retraining үгүй','Conversation-д сонгосон')]
for r,row in enumerate(rows):
 for c,t in enumerate(row):
  x=[70,370,780][c];w=[285,395,580][c];y=205+r*82;s.rect(x,y,w,72,NAVY if r==0 else LIGHT);s.text(x+15,y+15,w-30,56,t,24,WHITE if r==0 else BLACK,r==0)
s.text(70,660,1260,65,'Эдгээр бүх аргыг өөрийн dataset дээр туршиж харьцуулсан гэсэн үг биш.',26,GRAY)
end(s)

s=start('SYSTEM DESIGN: БРАУЗЕР БА СЕРВЕР','components/use-conversation-camera.js; lib/signs/recognition-client.js; server.js','Архитектур: браузер ба сервер')
s.node(70,180,770,105,'БРАУЗЕР · Next.js / React\nКамер → MediaPipe → landmarks')
s.node(70,360,360,120,'Тоглоом\nГеометр → move ID');s.node(480,360,360,120,'Conversation\nDTW worker → текст')
s.line((455,285),(250,355),BLUE,3,True);s.line((455,285),(660,355),BLUE,3,True)
s.node(70,575,360,115,'Node / Socket.IO\nӨрөө, дүрэм, validation');s.node(480,575,360,115,'MongoDB Atlas\nUser, sign, sample')
s.line((250,485),(250,570),BLUE,3,True);s.line((435,630),(475,630),BLUE,3,True)
s.bullets(['Frame бүр серверт очихгүй.','MediaPipe main thread дээр ажиллана.','Толь бэлтгэх, DTW нь worker дээр.'],y=180,size=29)
end(s)

s=start('MEDIAPIPE ЯГ ЮУ ХИЙДЭГ ВЭ?','[R1] Zhang et al., 2020; [R2] Google AI Edge Hand Landmarker','MediaPipe яг юуг хийдэг вэ?')
s.node(90,210,660,115,'01 · Palm detector\nГар хаана байгааг олно');s.node(90,425,660,135,'02 · Hand landmark model\n21 цэг + world points + handedness');s.line((420,330),(420,415),BLUE,4,True)
s.bullets(['Бэлэн сургагдсан загвар ашиглана.','Манай код цэгүүдээс gesture бодно.','Skeleton шугам өөрөө AI model биш.'],y=200)
end(s)

s=start('21 ЦЭГ БА ИНДЕКСИЙН УТГА','lib/hand-recognition.js:1–2; lib/signs/features.js:29–31','21 цэгийн индексийг унших нь')
hand(s);s.bullets(['0: бугуй. 1–4: эрхий.','5–8: долоовор; 9–12: дунд.','13–16: ядам; 17–20: чигчий.'],y=185)
s.text(90,700,1250,45,'points[8] = долооворын үзүүр. Индекс тогтмол, координат frame бүрт өөр.',25,NAVY,True)
end(s)

s=start('SKELETON ШУГАМЫГ ХЭРХЭН ЗУРДАГ ВЭ?','lib/signs/drawing.js:20–29 · Слайд дахь код хялбаршуулсан','Камер дээрх шугам яаж үүсдэг вэ?')
s.code('for (const [a, b] of handLinks) {\n  ctx.beginPath();\n  ctx.moveTo(p[a].x * width,\n             p[a].y * height);\n  ctx.lineTo(p[b].x * width,\n             p[b].y * height);\n  ctx.stroke();\n}',size=25)
s.bullets(['[5,6], [6,7], [7,8] холбоос зурна.','x, y-г canvas хэмжээгээр үржүүлнэ.','Видео ба canvas ижил mirror-тэй байна.'],y=180,size=28)
end(s)

s=start('ХУРУУ СУНГАСАН ЭСЭХИЙГ ТАНИХ','lib/hand-recognition.js:22–55 · Томьёоны тайлбар','Бодит ангилагч: үеийн өнцөг')
s.code('u = a - joint;\nv = b - joint;\nangle = acos(dot(u, v)\n             / (|u| * |v|));\n\nextended = angle >= 145\n        && forwardReach >= 0.2;\n// Псевдокод. Эрхий тусдаа дүрэмтэй.',size=26)
s.bullets(['Хоёр үеийн бага өнцөг ≥145°.','Алганы чиглэл дэх суналт ≥0.2.','Энгийн tip.y дүрмээс rotation-д уян.'],y=180,size=29)
end(s,'Энэ y-baseline нь сургалтын жишээ; анхны Git commit-д өнцөгт classifier байсан. Confidence heuristic болохоос accuracy биш. Эрхий өнцөг ≥140°, reach ≥0.12.')

s=start('ЧУЛУУ · ДААВУУ · ХАЙЧ','lib/hand-recognition.js:95–100; lib/game-rules.js:17–21','Чулуу · Даавуу · Хайч')
for i,(name,label,bits) in enumerate([('rock','Чулуу','00000'),('paper','Даавуу','11111'),('scissors','Хайч','01100')]):
 x=70+i*252;s.image(B/f'assets/{name}.png',x,215,225,240);s.text(x+10,475,220,55,label,31,NAVY,True);s.text(x+10,545,220,55,bits,31,BLUE,True,True)
s.bullets(['5 boolean: эрхий → чигчий.','Тоглоомд 1100 ms тогтвортой барина.','Ялагчийг серверийн дүрэм бодно.'],y=190,size=29)
end(s,'Эндхийн гарын зургууд public/gestures/hand-atlas.png дахь төслийн illustration. Бодит камерын зураг биш.')

s=start('ОНЛАЙН ТОГЛООМ ЯАЖ АЖИЛЛАДАГ ВЭ?','server.js; lib/shared-games.js; tests/server-flow.test.js','Онлайн тоглоомын lifecycle')
for x,label in [(180,'Тоглогч A'),(470,'Сервер'),(760,'Тоглогч B')]:s.text(x-80,210,210,50,label,26,NAVY,True);s.line((x,280),(x,650),LINE,3)
for y,a,b,t in [(330,180,470,'rock'),(440,760,470,'scissors'),(565,470,180,'A ялна'),(640,470,760,'A ялна')]:s.line((a,y),(b,y),BLUE,3,True);s.text(min(a,b)+20,y-44,250,40,t,23,BLACK,True)
s.bullets(['Өрөө үүсгэж кодоор нэгдэнэ.','Хоёр сонголт бэлэн болсны дараа ил болно.','Клиентээс move ID ирнэ; camera anti-cheat биш.'],y=180,size=28)
end(s)

s=start('ӨМНӨХ БА ОДООГИЙН ХУВИЛБАР','Git: 5919f5d (2026-11-19) → c6dd8d8 (2026-12-04)','Өмнө ба одоо: Git-ээр батлагдах өөрчлөлт')
s.node(70,210,585,350,'ӨМНӨ\n\n30 frame / take\n12-bit landmark encoding\nЗаавал 5 repetition\nDTW Conversation байгаагүй')
s.node(765,210,585,350,'ОДОО\n\nFloat32 v3 / 180 frame cap\nCapture quality + review\n1–5 сайн take\nDTW + live text')
s.line((670,385),(745,385),BLUE,4,True);s.text(70,645,1280,80,'Гарын үндсэн геометрийн classifier өөрчлөгдөөгүй. Шинэ давхаргууд нэмэгдсэн.',28,NAVY,True)
end(s)

s=start('LEARN: ДОХИОГ ҮГТЭЙ ХОЛБОХ','app/learn/sign-learning-client.jsx · Зураг: simulated browser fixture','Learn: хэрэглэгч юу хийх вэ?')
s.image(B/'assets/ui-learn-camera.png',80,180,710,520);s.bullets(['Монгол утга, Англи шошго оруулах.','3 секунд бэлтгэл → 5 секунд бичлэг.','Үзээд хадгалах; нэмэлт take сонголттой.'],y=185,size=29)
end(s)

s=start('БИЧЛЭГИЙН ЧАНАРЫГ ШАЛГАХ','lib/signs/quality.js; lib/signs/recording.js','Ямар бичлэгийг хадгалахгүй вэ?')
for i,(a,b) in enumerate([('Гар харагдаж байна уу?','21 цэг, зөв handedness, хүрээнд байх'),('Бүтэн хөдөлгөөн үү?','Хугацаа, эхлэл/төгсгөл, frame coverage'),('Тасалдал их үү?','Хуучин pose-г давтаж сайн мэт болгохгүй')]):
 y=190+i*160;s.node(70,y,730,125,a+'\n'+b)
s.bullets(['Нэг муу take-ийг л дахин бичнэ.','V3 auto: usable coverage ≥80%.','Чанарын оноо бол accuracy биш.'],y=180,size=29)
end(s)

s=start('ДОХИОНЫ МЭДЭЭЛЭЛ ХЭРХЭН ХАДГАЛАГДДАГ ВЭ?','lib/signs/sample-codec.js:22–35; lib/signs/sample-v3.js','Sample-ийн бүтэц ба индекс хадгалалт')
s.code('sample = {\n  schemaVersion: 3,\n  meaning: "Сайн уу", // sign label\n  frames: [\n    { timeMs, hands: [\n      { handedness, points[21],\n        worldPoints[21] }\n    ] }\n  ]\n}\n// Ойлголтын бүтэц; wire JSON биш.',size=24,h=515)
s.bullets(['Хугацаатай 21×xyz дараалал.','Binary Float32, version metadata.','Raw video хадгалахгүй.'],y=205,size=29)
end(s,'meaning/gloss нь sign-level metadata; v3 sample нь schema/preprocessing/format/quality/capture metadata болон binary data-тай. Индексийг массивын байрлал хадгална; point бүрт нэр давтаж бичихгүй.')

s=start('ХЭМЖЭЭ БА ШАХАЛТ','lib/signs/storage.js; evidence/storage-benchmark.jsonl · Synthetic fixture','Шахалт: яг юу lossless вэ?')
for i,(label,raw,stored) in enumerate([('Нэг гар',77250,34896),('Хоёр гар',153750,69289)]):
 y=215+i*210;s.text(70,y,710,45,label,30,NAVY,True)
 for k,(v,c,t) in enumerate([(raw,'#A7BFD6','raw'),(stored,BLUE,'DEFLATE-1')]):
  yy=y+65+k*62;s.rect(70,yy,v/250,35,c);s.text(75+v/250,yy-1,320,45,f'{t}: {v:,} B',23,BLACK)
s.bullets(['Fixture дээр ≈55% хэмжээ хэмнэсэн.','DEFLATE нь binary bytes дээр lossless.','Float32 тоймлолт ба v1 quantization тусдаа.'],y=190,size=28)
end(s)

s=start('NORMALIZATION: ХЭЛБЭР БА ХӨДӨЛГӨӨН','lib/signs/features.js:10–26; lib/signs/recognition.js:41–110','Normalization: хэмжээ, байрлалыг салгах')
s.node(70,220,330,180,'RAW POINTS\n\nx, y, z');s.node(480,220,330,180,'LOCAL SHAPE\n\n(point−wrist) / scale');s.line((415,310),(465,310),BLUE,4,True)
s.node(70,500,740,120,'Orientation + wrist motion\nХоёр гарын харьцангуй байрлал тусдаа үлдэнэ')
s.bullets(['Зай, хэмжээний нөлөөг багасгана.','Утгатай эргэлт, хөдөлгөөнийг устгахгүй.','32 derived frame; raw sample хэвээр.'],y=185,size=29)
end(s)

s=start('DTW: ӨӨР ХУРДТАЙ ХӨДӨЛГӨӨНИЙГ ТААРУУЛАХ','lib/signs/recognition.js:112–130; [R4] Schneider et al., 2019','DTW: удаан ба хурдан хөдөлгөөнийг тааруулах')
for i in range(10):
 for j in range(10):s.rect(95+j*48,200+i*43,43,38,'#CCE8FA' if abs(i-j)<3 else LIGHT)
path=[(0,0),(1,1),(2,1),(3,2),(4,3),(5,4),(5,5),(6,6),(7,7),(8,8),(9,9)]
for (i,j),(k,l) in zip(path,path[1:]):s.line((116+j*48,219+i*43),(116+l*48,219+k*43),BLUE,5)
s.text(85,665,740,70,'D(i,j)=d(i,j)+min(↑, ←, ↖)\nСургалтын matrix; бодит dataset биш.',25,NAVY,True)
s.bullets(['0.8 сек ба 1.2 сек дохио адил байж болно.','Шинэ label нэмэхэд том model retrain хийхгүй.','32 frame, band, early abandon.'],y=185,size=28)
end(s)

s=start('ХЭЗЭЭ ҮГ ГЭЖ ЗӨВШӨӨРӨХ ВЭ?','lib/signs/recognition.js:218–260','Толь ба эргэлзээтэй үр дүн')
s.node(70,190,730,115,'01 · Distance\nХамгийн сайн template хангалттай төстэй юу?');s.node(70,365,730,115,'02 · Margin\nДараагийн өөр үгээс хангалттай ялгаатай юу?');s.node(70,540,730,130,'03 · Decision\nCandidate → текст; uncertain / unknown → нэмэхгүй')
s.line((435,310),(435,357),BLUE,3,True);s.line((435,485),(435,532),BLUE,3,True)
s.bullets(['Final distance ≤0.30.','Өөр label-ийн margin ≥0.055.','Distance нь probability биш.'],y=190)
end(s)

s=start('CONVERSATION: ДОХИОНООС ШУУД ТЕКСТ','lib/signs/live-session.js; live-recognizer.js; transcript.js','Conversation: дохионоос шууд текст')
for i,t in enumerate(['Хөдөлгөөн эхлэх','Frame-үүд цуглуулах','DTW + хоёр нийцтэй probe','Текстийг шууд нэмэх']):
 y=180+i*127;s.node(80,y,710,90,f'{i+1:02d} · {t}')
 if i<3:s.line((435,y+95),(435,y+122),BLUE,3,True)
s.bullets(['“Мөн үү?” гэж асуухгүй.','Нэг pose барихад нэг л үг.','Дараагийн pose / суллалтаар дахин бэлэн.'],y=185,size=29)
end(s)

s=start('КАМЕР БА ӨГҮҮЛБЭРТ ТӨВЛӨРСӨН ИНТЕРФЭЙС','app/conversation/conversation-client.jsx · Өмнөх simulated browser fixture','Conversation интерфэйс: камер ба текст')
s.image(B/'assets/ui-conversation.png',70,175,930,540);s.text(1050,225,315,95,'Дохио → үг → өгүүлбэр',32,NAVY,True);s.text(1050,385,315,235,'Undo\nТекст засах\nЯриа цэвэрлэх\nХүнд харуулах',29,BLACK)
end(s)

s=start('ОДООГИЙН ХЭМЖСЭН ХУРД','Apple M2 · Node 26.13.1 · synthetic fixture · 2026-12-07','Одоогийн хэмжсэн хурд')
for i,(label,p50,p95) in enumerate([('10 label / 50 template',7.68,7.87),('25 label / 125 template',14.36,16.31),('50 label / 250 template',27.75,30.49)]):
 y=205+i*155;s.text(70,y,720,45,label,27,BLACK,True);s.rect(70,y+60,p95*19,35,'#D6E6F3');s.rect(70,y+60,p50*19,35,BLUE);s.text(80+p95*19,y+53,250,45,f'{p50:.2f}/{p95:.2f} ms',23,NAVY)
s.bullets(['Static fixture: 500 ms sensor time.','Хөдөлгөөнт fixture: 1320 ms.','MediaPipe FPS, утасны latency биш.'],y=185,size=29)
end(s)

s=start('ТАНИЛТЫН ХУВЬ БА БАТАЛГААЖУУЛАЛТ','Өмнөх 2026-12-07 run: Node24.23.0, 75/75 regression tests passed','Танилт хэдэн хувьтай вэ?')
s.text(80,240,720,120,'БОДИТ КАМЕРЫН\nACCURACY ХЭМЖЭЭГҮЙ',47,NAVY,True)
s.text(80,455,720,170,'Train take ≠ validation take\nPrecision · Recall · False positives\nFPS · End-to-end latency',31,GRAY)
s.bullets(['75/75 тест бол accuracy 100% биш.','Шинэ demonstration-оор хэмжинэ.','Танихгүй хөдөлгөөнийг negative test болгоно.'],y=185,size=29)
end(s)

s=start('ДАВУУ ТАЛ, ХЯЗГААР, ДАРААГИЙН АЛХАМ','SIGN_LANGUAGE_SYSTEM_AUDIT.md; SIGN_LANGUAGE_TECH_DECISIONS.md','Давуу тал ба бодит хязгаар')
for x,title,items in [(70,'ДАВУУ ТАЛ',['Тусгай hardware хэрэггүй','Хувийн үг хурдан нэмнэ','Raw video хадгалахгүй']),(515,'ХЯЗГААР',['Халхлагдсан хуруу','Ижилхэн дохио, tracking алдаа','Нүүр / бие / хэлзүй дутуу']),(960,'ДАРААГИЙН АЖИЛ',['Бодит утасны validation','Андуурал ихтэй үгийг засах','Profile-д тулгуурлан хурдсах'])]:
 s.rect(x,200,400,440,LIGHT);s.text(x+24,230,350,60,title,28,NAVY,True)
 for j,t in enumerate(items):s.text(x+24,335+j*95,350,88,t,27,BLACK)
end(s)

s=start('БИЧЛЭГ 01: 21 ЦЭГ → RPS','media/01_landmarks_rps.webm · synthetic animation · camera accuracy биш')
s.image(B/'assets/01_landmarks_rps-poster.png',70,190,790,445)
s.text(100,645,750,65,'Canva-д media/01_landmarks_rps.webm-ийг энэ хэсэгт оруул.',25,GRAY)
s.bullets(['Даавуу → хайч → чулуу.','21 цэг ба extended bits өөрчлөгдөнө.','Сургалтын synthetic animation.'],y=185,size=29)
end(s,'Энэ слайдын poster-ийг устгаад ZIP доторх WEBM эсвэл GIF-ийг Canva Uploads-оос оруулна. Видео нь жинхэнэ камерын footage биш; tests/hand-recognition.test.js-тэй ижил geometric fixture, production classifyHand ашигласан.')

s=start('БИЧЛЭГ 02: ХӨДӨЛГӨӨН → ТЕКСТ','media/02_gesture_to_text.webm · synthetic self-match · accuracy биш')
s.image(B/'assets/02_gesture_to_text-poster.png',70,190,790,445)
s.bullets(['Actual encode + dictionary + live engine ажиллана.','Sensor timestamp 1320 ms дээр candidate.','Бодит хүний validation footage биш.'],y=180,size=28)
end(s,'media/02_gesture_to_text.webm болон .gif тусдаа бэлэн. Browser frame/render latency хэмжихгүй. Хадгалсан synthetic pattern-тай төстэй synthetic query-г таньж буй алгоритмын demonstration.')

s=start('СУДАЛГАА БА ВИДЕО REFERENCE','Албан ёсны баримт, судалгааны өгүүлэл, төслийн эх код')
refs=[('MediaPipe Hands · Zhang et al., 2020','https://arxiv.org/abs/2006.10214'),('Keypoint + DTW · Schneider et al., 2019','https://arxiv.org/abs/1906.12171'),('Google AI Edge · Hand Landmarker','https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker'),('Видео · Hand landmark detection · MediaPipe Ep.4','https://www.youtube.com/watch?v=hV5S4iQhNkI'),('Албан ёсны live demo ба sample code','https://developers.google.com/edge/mediapipe/demos')]
for i,(label,url) in enumerate(refs):
 y=175+i*106;s.text(75,y,1250,40,label,27,NAVY,True,url=url);s.text(75,y+43,1250,38,url,21,GRAY,url=url)
end(s,'Холбоосууд дарж нээгдэнэ. Албан ёсны demo болон external video-г download/re-upload хийж багцлаагүй; холбоосоор attribution-тай өгсөн. Өөрийн MP4/WEBM болон GIF нь synthetic, media provenance файлд тэмдэглэсэн.')

s=start('ДҮГНЭЛТ','Э. Бат-Оргил · 24B1NUM1419 · Гарын дохио таних вебсистем')
s.text(80,230,1200,150,'Камераар цэг олно.\nКодоор утга тайлбарлана.',53,BLACK,True)
s.text(80,475,1200,120,'Геометр → тоглоом\nХувийн sequence + DTW → текст',38,NAVY,True)
s.text(80,660,1200,60,'Дараагийн зорилго: бодит хэрэглэгч, бодит утас, тусдаа validation.',28,GRAY)
end(s,'Энэ төслийн инженерийн ажил нь бэлэн landmark model дээр тоглоомын геометр, хадгалалт, чанар, normalization, DTW, live lifecycle, текстийн интерфэйсийг холбосон явдал. Бодит камерын accuracy хэмжих нь дараагийн чухал алхам.')

pdf.save();prs.save(B/'Computer_vision_edited.pptx')
(B/'evidence/layout.json').write_text(json.dumps(renderchecks,ensure_ascii=False,indent=2))
script=['# Илтгэгчийн Монгол тайлбар\n\nЗагвар: хэрэглэгчийн Computer_vision.pdf. Нэр ба оюутны код эх PDF-ээс.\n']
for s in slides:script.append(f'\n## {s.num:02d}. {s.title}\n\n{s.notes}\n\nЭх код/эх сурвалж: {s.ref}\n')
(B/'Илтгэгчийн_тайлбар.md').write_text('\n'.join(script))
# Word report following slide narrative, plus full code references.
doc=Document();sec=doc.sections[0];sec.left_margin=sec.right_margin=DI(.8);sec.top_margin=sec.bottom_margin=DI(.7)
doc.styles['Normal'].font.name='Arial';doc.styles['Normal'].font.size=DP(11)
for h in ['Title','Heading 1','Heading 2']:doc.styles[h].font.name='Arial';doc.styles[h].font.color.rgb=DC.from_string('173568')
doc.add_picture(str(logo),width=DI(.9));doc.add_heading('КОМПЬЮТЕР ХАРААНЫ ҮНДЭС',0);doc.add_heading('Гарын дохио таних вебсистем',1);doc.add_paragraph('Э. Бат-Оргил\n24B1NUM1419\n2026-12-07');doc.add_paragraph('MediaPipe · Онлайн тоглоом · Хувийн дохио → текст');doc.add_page_break()
doc.add_heading('Агуулга',1)
for s in slides[1:]:doc.add_paragraph(f'{s.num-1}. {s.title}')
doc.add_page_break()
for s in slides[1:]:
 doc.add_heading(s.title,1)
 for p in s.notes.split('\n\n'):
  if p.strip():doc.add_paragraph(p)
 if s.num in [5,7,10,13,14,18,19,21,22,23]:doc.add_picture(str(B/f'previews/{s.num:02d}.png'),width=DI(6.5))
 doc.add_paragraph('Эх код / reference: '+s.ref,style='Caption')
doc.add_heading('Эх сурвалж',1)
for key,label,url in SOURCES:doc.add_paragraph(f'[{key}] {label}\n{url}')
doc.add_heading('Кодыг ажиллуулах',1);doc.add_paragraph('Нарийвчилсан тайлан болон кодын demo: docs/presentation-2026-12-07/examples/README.md. Тусдаа камерын үзүүлэн: node docs/presentation-2026-12-07/examples/server.mjs. Дараа нь http://127.0.0.1:8097 нээнэ. Бодит камерын permission, CDN/model таталт шаардана. Энэ материалын видео нь synthetic demonstration юм.')
footer=sec.footer.paragraphs[0];footer.text='Э. Бат-Оргил · 24B1NUM1419 · '
fld=OxmlElement('w:fldSimple');fld.set(qn('w:instr'),'PAGE');footer._p.append(fld)
doc.core_properties.title='Компьютер харааны үндэс — Гарын дохио таних вебсистем';doc.core_properties.author='Э. Бат-Оргил · 24B1NUM1419'
doc.save(B/'Computer_vision_тайлан.docx')
for start in range(0,len(slides),12):
 count=min(12,len(slides)-start);sheet=Image.new('RGB',(1500,math.ceil(count/3)*310),'#DDE4E9');d=ImageDraw.Draw(sheet)
 for j in range(count):
  im=slides[start+j].im.resize((480,270));x=j%3*500+10;y=j//3*310+10;sheet.paste(im,(x,y));d.text((x,y+275),str(start+j+1),font=font(21,True),fill=BLACK)
 sheet.save(B/f'assets/contact-{start//12+1}.jpg')
print(json.dumps({'slides':len(slides),'overflow':sum(len(c['overflow']) for c in renderchecks),'PPTX':str(B/'Computer_vision_edited.pptx')},ensure_ascii=False))
