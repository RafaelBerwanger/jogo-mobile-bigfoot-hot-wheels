import numpy as np,glob
from PIL import Image,ImageFilter
S='/tmp/claude-0/s/816426342551/scratchpad/';O='/home/user/bigfoot/game/assets/'
def fill(im):
    a=np.asarray(im).astype(np.float32);al=a[...,3:]/255; al=np.where(al>.6,al,0)
    rgb=a[...,:3]*al;w=al.copy();out=rgb.copy();ow=w.copy()
    for r in(2,6,20,60,160):
        b=np.dstack([np.asarray(Image.fromarray(np.dstack([rgb,w*255])[...,i].clip(0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) for i in range(4)])
        ww=b[...,3:]/255;c=b[...,:3]/np.maximum(ww,1e-3);m=(ow<.5)&(ww>.02);out=np.where(m,c,out);ow=np.where(m,1,ow)
    keep=al>.6;res=np.where(keep,a[...,:3],out); return Image.fromarray(np.dstack([res,a[...,3]]).clip(0,255).astype(np.uint8),'RGBA')
for n in('pine','oak','aspen'):
    fill(Image.open(f'{S}dl/ez/package/src/lib/assets/leaves/{n}_color.png').convert('RGBA').resize((512,512),Image.LANCZOS)).save(O+f'leaf_{n}.webp',quality=86,exact=True)
    
for n in('pine','oak','birch'):
    Image.open(f'{S}dl/ez/package/src/lib/assets/bark/{n}_color_1k.jpg').convert('RGB').resize((512,512)).save(O+f'bark_{n}.jpg',quality=80)
at=Image.new('RGBA',(2560,768));sh=Image.new('RGB',(2560,768),(120,140,170))
for i,k in enumerate(['pineA','pineB','oakA','aspenA']):
    im=Image.open(S+f'bake/{k}.png').convert('RGBA');at.paste(fill(im),(i*512,0));sh.paste(im,(i*512,0),im)
at.crop((0,0,2048,768)).save(O+'impostors.webp',quality=82,exact=True);sh.save(S+'sheet.png')
