import numpy as np, sys, json, math
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
S='/tmp/claude-0/s/816426342551/scratchpad/dl/env/package/asset/'; O='/home/user/bigfoot/game/assets/'
def hdr(f):
    b=open(f,'rb').read(); i=b.index(b'\n\n')+2; j=b.index(b'\n',i); t=b[i:j].split(); H,W=int(t[1]),int(t[3]); p=j+1
    out=np.zeros((H,W,4),np.uint8); a=np.frombuffer(b,np.uint8)
    for y in range(H):
        assert a[p]==2 and a[p+1]==2; p+=4
        for c in range(4):
            x=0
            while x<W:
                n=int(a[p]);p+=1
                if n>128: n-=128; out[y,x:x+n,c]=a[p];p+=1
                else: out[y,x:x+n,c]=a[p:p+n];p+=n
                x+=n
    e=out[...,3].astype(np.float32); return out[...,:3]*np.exp2(e-136)[...,None]
skies={'day':('abandoned_tank_farm_02_2k','abandoned_tank_farm_02'),'sunset':('the_sky_is_on_fire_2k','the_sky_is_on_fire'),'winter':('winter_lake_01_2k','winter_lake_01'),'night':('dikhololo_night_edit_1k','dikhololo_night_edit')}
info={}
for k,(h,j) in skies.items():
    v=hdr(S+'hdris/'+h+'.hdr'); H,W=v.shape[:2]; L=v.mean(2); y,x=np.unravel_index(np.argmax(L),L.shape)
    el=90-(y+.5)/H*180
    # three equirect: u=atan2(z,x)/2pi+.5
    phi=((x+.5)/W-.5)*2*math.pi; d=[math.cos(math.radians(el))*math.cos(phi),math.sin(math.radians(el)),math.cos(math.radians(el))*math.sin(phi)]
    f=H//128; w=np.cos((np.arange(H)+.5)/H*math.pi-math.pi/2)
    q=np.minimum(v,12); s=q.reshape(128,f,256,f,3).mean((1,3)); enc=(s/(1+s))**(1/2.2)
    Image.fromarray((enc*255+.5).astype(np.uint8)).save(O+f'env_{k}.png',optimize=True)
    info[k]=dict(sun=[round(a,4) for a in d],el=round(el,1),peak=float(L.max()),mean=[float(a) for a in (v*w[:,None,None]).mean((0,1))/w.mean()],col=[float(a) for a in v[y,x]/v[y,x].max()],horizon=[float(a) for a in v[int(H*.47):int(H*.495)].mean((0,1))])
    im=Image.open(S+'backstops/'+j+'.jpg').convert('RGB'); w0,h0=im.size
    im=im.crop((0,0,w0,int(h0*96/180))).resize((4096,1092),Image.LANCZOS); im.save(O+f'sky_{k}.jpg',quality=84)
print(json.dumps(info,indent=1))
def g(f,n=1024,m='L'): return np.asarray(Image.open(S+f).convert(m).resize((n,n),Image.LANCZOS)).astype(np.float32)
layers={'grass':('aerial_grass_rock_2k_jpg/aerial_grass_rock_','diff','nor','rough','ao'),'dirt':('forrest_ground_03_2k_jpg/forrest_ground_03_','diff','nor','rough','AO'),
'sand':('sandstone_cracks_2k_jpg/sandstone_cracks_','diff','nor','rough','AO'),'rock':('rock_05_2k_jpg/rock_05_','diff','nor','rough','ao'),'mossy':('mossy_rock_2k_jpg/mossy_rock_','diff','nor','rough','ao')}
def save(k,d,nr,ro,ao,dsp=None):
    ref=dsp if dsp is not None else ao
    gy=np.gradient(ref,axis=0);gx=np.gradient(ref,axis=1); cg=np.corrcoef(gy.ravel(),nr[...,1].ravel())[0,1];cx=np.corrcoef(gx.ravel(),nr[...,0].ravel())[0,1]
    print(k,'corr G',round(cg,3),'R(neg ok)',round(cx,3)); 
    if cg<0: nr[...,1]=255-nr[...,1]; print('  flipped G')
    d=d*(.55+.45*(ao/ max(1,np.percentile(ao,90))).clip(0,1))[...,None]
    Image.fromarray(d.clip(0,255).astype(np.uint8)).save(O+k+'_d.jpg',quality=82)
    Image.fromarray(np.dstack([nr[...,0],nr[...,1],ro]).astype(np.uint8)).save(O+k+'_n.jpg',quality=84,subsampling=0)
for k,(p,*n) in layers.items():
    e='_2k.jpg'; dsp=None
    try: dsp=g(p+'disp'+e)
    except FileNotFoundError: pass
    save(k,g(p+n[0]+e,m='RGB'),g(p+n[1]+e,m='RGB').copy(),g(p+n[2]+e),g(p+n[3]+e),dsp)
p='Snow003_2K-JPG/Snow003_2K_'; dsp=g(p+'Displacement.jpg'); save('snow',g(p+'Color.jpg',m='RGB'),g(p+'Normal.jpg',m='RGB').copy(),g(p+'Roughness.jpg'),dsp*0+255,dsp)
