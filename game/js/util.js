import * as T from 'three';
export const clamp=(x,a,b)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
// Ruído de gradiente 2D com semente (-1..1)
export function noise2(seed){
  const r=rng(seed),P=new Uint8Array(512),g=[];
  const p=[...Array(256).keys()];for(let i=255;i>0;i--){const j=r()*(i+1)|0;[p[i],p[j]]=[p[j],p[i]]}
  for(let i=0;i<512;i++)P[i]=p[i&255];
  for(let i=0;i<256;i++){const a=r()*Math.PI*2;g.push([Math.cos(a),Math.sin(a)])}
  const n=(x,y)=>{const X=Math.floor(x),Y=Math.floor(y),fx=x-X,fy=y-Y,u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10);
    const d=(i,j)=>{const q=g[P[P[(X+i)&255]+((Y+j)&255)]];return q[0]*(fx-i)+q[1]*(fy-j)};
    return 1.5*lerp(lerp(d(0,0),d(1,0),u),lerp(d(0,1),d(1,1),u),v)};
  n.fbm=(x,y,o=4)=>{let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*n(x*f,y*f);f*=2.03;a*=.5}return s};
  return n;
}
// Tudo é lido com fetch e vira blob: funciona dentro do quadro isolado da página.
const cache=new Map();
export function bytes(name){if(!cache.has(name))cache.set(name,fetch('assets/'+name).then(r=>{if(!r.ok)throw Error(name+' '+r.status);return r.blob()}));return cache.get(name)}
export async function image(name){
  const url=URL.createObjectURL(await bytes(name)),im=new Image();
  await new Promise((ok,no)=>{im.onload=ok;im.onerror=()=>no(Error('imagem '+name));im.src=url});
  return im;
}
const texs=new Map();
export function tex(name,{srgb=true,repeat=true,mip=true,aniso=6}={}){
  if(!texs.has(name))texs.set(name,image(name).then(im=>{const t=new T.Texture(im);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;
    if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;if(!mip){t.generateMipmaps=false;t.minFilter=T.LinearFilter}t.anisotropy=aniso;t.needsUpdate=true;return t}));
  return texs.get(name);
}
export function canvasTex(w,h,draw,srgb=true){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.anisotropy=6;return t}
// Textura de ruído (4 canais, repete sem emenda)
let _noise;export function noiseTex(){
  if(_noise)return _noise;const N=128,d=new Uint8Array(N*N*4),r=rng(9);
  for(let c=0;c<4;c++){const acc=new Float32Array(N*N);
    for(const[k,a]of[[4,.5],[8,.27],[16,.15],[32,.08]]){const L=Array.from({length:k*k},r);
      for(let y=0;y<N;y++)for(let x=0;x<N;x++){const fx=x/N*k,fy=y/N*k,X=fx|0,Y=fy|0,u=smooth(0,1,fx-X),v=smooth(0,1,fy-Y),q=(i,j)=>L[((Y+j)%k)*k+(X+i)%k];
        acc[y*N+x]+=a*lerp(lerp(q(0,0),q(1,0),u),lerp(q(0,1),q(1,1),u),v)}}
    let a=9,b=-9;for(const v of acc){a=Math.min(a,v);b=Math.max(b,v)}
    for(let i=0;i<N*N;i++)d[i*4+c]=(acc[i]-a)/(b-a)*255}
  _noise=new T.DataTexture(d,N,N);_noise.wrapS=_noise.wrapT=T.RepeatWrapping;_noise.minFilter=T.LinearMipmapLinearFilter;_noise.magFilter=T.LinearFilter;_noise.generateMipmaps=true;_noise.needsUpdate=true;return _noise}
// Junta geometrias (position, normal, uv)
export function merge(list){
  let nv=0,ni=0;const L=list.map(g=>{if(!g.index){const n=g.attributes.position.count;g.setIndex([...Array(n).keys()])}nv+=g.attributes.position.count;ni+=g.index.count;return g});
  const p=new Float32Array(nv*3),n=new Float32Array(nv*3),u=new Float32Array(nv*2),I=nv>65535?new Uint32Array(ni):new Uint16Array(ni);let v=0,i=0;
  for(const g of L){const a=g.attributes;p.set(a.position.array.subarray(0,a.position.count*3),v*3);n.set(a.normal.array,v*3);if(a.uv)u.set(a.uv.array,v*2);
    for(let k=0;k<g.index.count;k++)I[i++]=g.index.getX(k)+v;v+=a.position.count}
  const o=new T.BufferGeometry();o.setAttribute('position',new T.BufferAttribute(p,3));o.setAttribute('normal',new T.BufferAttribute(n,3));o.setAttribute('uv',new T.BufferAttribute(u,2));o.setIndex(new T.BufferAttribute(I,1));return o}
export function disposeTree(o){o.traverse(m=>{if(m.geometry)m.geometry.dispose();if(m.isInstancedMesh)m.dispose()})}
