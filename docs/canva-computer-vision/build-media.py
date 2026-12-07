# -*- coding: utf-8 -*-
"""Two original synthetic teaching videos. No camera/video dataset accuracy claims."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json,math,io,subprocess
B=Path(__file__).resolve().parent;data=json.loads((B/'evidence/demo-data.json').read_text())
FFMPEG='/tmp/handplay-ui-browsers/ffmpeg-1013/ffmpeg-mac'
F='/System/Library/Fonts/Supplemental/Arial.ttf';FB='/System/Library/Fonts/Supplemental/Arial Bold.ttf'
def f(n,b=False):return ImageFont.truetype(FB if b else F,n)
WHITE='#FFFFFF';BLUE='#009CF3';NAVY='#173568';BLACK='#17212A';GRAY='#53606D';LIGHT='#F0F5F9'
links=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]]
logo=Image.open(B/'assets/num-logo.png').convert('RGBA');logo.thumbnail((85,85))
def base(title):
 im=Image.new('RGB',(1280,720),WHITE);d=ImageDraw.Draw(im)
 d.text((55,40),title,font=f(35,True),fill=BLACK);im.paste(logo,(1145,20),logo)
 d.text((55,672),'СХЕМ АНИМЕЙШН · Synthetic fixture · Бодит камерын accuracy хэмжилт биш',font=f(20,True),fill=GRAY)
 return im,d
def skeleton(d,points,numbers=True):
 for a,b in links:d.line([points[a],points[b]],fill='#ABC4DB',width=6)
 colors=[BLUE,'#23A079','#8C70C9','#D08C27','#D36679']
 for i,(x,y) in enumerate(points):
  c=NAVY if i==0 else colors[(i-1)//4];d.ellipse((x-9,y-9,x+9,y+9),fill=c)
  if numbers:d.text((x+11,y-14),str(i),font=f(18,True),fill=NAVY)
def rps_frame(t):
 phase=min(2,int(t/4));case=data['rps'][phase];im,d=base('21 ЦЭГ → ГЕОМЕТР → ТОГЛООМ')
 pts=[(115+(p['x']+.6)*590,625-p['y']*420) for p in case['points']]
 skeleton(d,pts)
 d.rectangle((720,175,1210,610),fill=LIGHT)
 d.text((755,210),'Таван хурууны төлөв',font=f(29,True),fill=NAVY)
 d.text((755,285),case['bits'],font=f(62,True),fill=BLUE)
 d.text((755,385),case['label'],font=f(51,True),fill=BLACK)
 d.text((755,470),'move ID: '+case['result']['id'],font=f(29),fill=GRAY)
 d.text((755,535),'Production classifyHand()',font=f(25),fill=GRAY)
 for i,label in enumerate(['Даавуу','Хайч','Чулуу']):
  x=70+i*185;d.rectangle((x,135,x+160,180),fill=BLUE if i==phase else LIGHT);d.text((x+15,141),label,font=f(24,True),fill=WHITE if i==phase else NAVY)
 return im
event=next(e for e in data['conversation']['events'] if e['status']=='candidate')
def conversation_frame(t):
 learn=t<3;im,d=base('LEARN → ХАДГАЛСАН ХӨДӨЛГӨӨН → ТЕКСТ')
 if learn:
  frames=data['conversation']['recorded'];idx=min(len(frames)-1,int(t/3*(len(frames)-1)));frame=frames[idx];accepted=False
 else:
  frames=data['conversation']['query'];sensor=(t-3)*500;frame=min(frames,key=lambda x:abs(x['timeMs']-sensor));accepted=sensor>=event['timeMs']
 pts=[(85+(p[0]-.12)*900,130+(p[1]-.2)*650) for p in frame['hands'][0]['points']]
 skeleton(d,pts,False)
 d.rectangle((720,175,1210,610),fill=LIGHT)
 d.text((755,205),'01 · LEARN' if learn else '02 · CONVERSATION',font=f(28,True),fill=BLUE)
 if learn:
  d.text((755,285),'Сайн уу / Hello',font=f(37,True),fill=BLACK)
  d.text((755,365),f'{idx+1} / 150 frame',font=f(31),fill=GRAY)
  d.text((755,435),'Float32 v3 sequence',font=f(28),fill=GRAY)
  d.text((755,505),'Үг + хөдөлгөөн хадгална',font=f(28),fill=NAVY)
 else:
  d.text((755,285),'Сайн уу' if accepted else 'Хөдөлгөөн цуглуулж…',font=f(45 if accepted else 28,True),fill=BLACK)
  d.text((755,385),'DTW candidate' if accepted else 'DTW + evidence gate',font=f(29),fill=BLUE)
  d.text((755,465),'sensor time: 1320 ms' if accepted else f'sensor time: {int(sensor)} ms',font=f(27),fill=GRAY)
  d.text((755,535),'Synthetic self-match',font=f(25),fill=GRAY)
 return im
def make(name,duration,render):
 fps=15;out=B/f'media/{name}.webm'
 cmd=[FFMPEG,'-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-r',str(fps),'-i','pipe:0','-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','5','-b:v','700k',str(out)]
 process=subprocess.Popen(cmd,stdin=subprocess.PIPE,stderr=subprocess.PIPE)
 gif=[]
 for i in range(duration*fps):
  im=render(i/fps);buf=io.BytesIO();im.save(buf,format='JPEG',quality=88);process.stdin.write(buf.getvalue())
  if i%3==0:gif.append(im.resize((960,540)).quantize(colors=128))
 process.stdin.close();err=process.stderr.read();code=process.wait()
 if code:raise RuntimeError(err.decode())
 gif[0].save(B/f'media/{name}.gif',save_all=True,append_images=gif[1:],duration=200,loop=0,optimize=False,disposal=2)
 render(1.5 if name.startswith('01') else 6).save(B/f'assets/{name}-poster.png')
 return {'file':out.name,'durationSeconds':duration,'fps':fps,'dimensions':[1280,720],'format':'WebM VP9','classification':'synthetic teaching animation','realCamera':False}
results=[make('01_landmarks_rps',12,rps_frame),make('02_gesture_to_text',10,conversation_frame)]
(B/'evidence/media.json').write_text(json.dumps(results,ensure_ascii=False,indent=2));print(json.dumps(results,ensure_ascii=False))
