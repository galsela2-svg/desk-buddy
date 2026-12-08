# Draws the app icon (buddy eyes on dark) and iOS splash screens into pwa/.
import os
from PIL import Image, ImageDraw, ImageFilter
BG=(14,13,18); EYE=(120,232,214)
out=os.path.join(os.path.dirname(__file__),'..','pwa')
def eyes(d,W,H,cx,cy,s):
    ew,eh,gap=s*.22,s*.34,s*.14
    for k in(-1,1):
        x=cx+k*(gap/2+ew/2)
        d.rounded_rectangle([x-ew/2,cy-eh/2,x+ew/2,cy+eh/2],radius=ew*.48,fill=EYE)
def icon(S,name,pad=0):
    S4=S*4;im=Image.new('RGB',(S4,S4),BG);g=Image.new('RGB',(S4,S4),BG)
    eyes(ImageDraw.Draw(g),S4,S4,S4/2,S4/2,S4*(1-pad))
    g=g.filter(ImageFilter.GaussianBlur(S4*.05));im=Image.blend(im,g,.55)
    eyes(ImageDraw.Draw(im),S4,S4,S4/2,S4/2,S4*(1-pad))
    im.resize((S,S),Image.LANCZOS).save(os.path.join(out,name),optimize=True)
icon(180,'apple-touch-icon.png');icon(192,'icon-192.png');icon(512,'icon-512.png')
icon(512,'icon-maskable-512.png',pad=.2);icon(32,'favicon.png')
# iPhone portrait splash sizes (device px, css w, css h, dpr)
SPL=[(1320,2868,440,956,3),(1206,2622,402,874,3),(1290,2796,430,932,3),(1179,2556,393,852,3),
     (1284,2778,428,926,3),(1170,2532,390,844,3),(1125,2436,375,812,3),(1242,2688,414,896,3),
     (828,1792,414,896,2),(750,1334,375,667,2),(1242,2208,414,736,3)]
links=[]
for w,h,cw,ch,r in SPL:
    im=Image.new('RGB',(w,h),BG);eyes(ImageDraw.Draw(im),w,h,w/2,h/2,w*.42)
    n=f'splash-{w}x{h}.png';im.save(os.path.join(out,n),optimize=True)
    links.append(f'<link rel="apple-touch-startup-image" media="(device-width: {cw}px) and (device-height: {ch}px) and (-webkit-device-pixel-ratio: {r}) and (orientation: portrait)" href="{n}">')
open(os.path.join(out,'splash-links.html'),'w').write('\n'.join(links)+'\n')
