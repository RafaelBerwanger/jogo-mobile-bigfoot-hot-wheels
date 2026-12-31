// ─────────────────────────────────────────────────────────────
//  Texturas procedurais: tudo aqui é desenhado em <canvas>.
//  Nenhuma delas depende de arquivo.
// ─────────────────────────────────────────────────────────────
import * as T from 'three';
import {rng,canvasTex,clamp} from './util.js';

const novo=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const textura=(c,srgb)=>{const t=new T.CanvasTexture(c);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t};

// Converte um mapa de altura (cinza) em normal. azul = aspereza, se for dada; senão, normal comum.
function normalDe(alt,forca,aspereza){
  const W=alt.width,H=alt.height,a=alt.getContext('2d').getImageData(0,0,W,H).data,o=novo(W,H),x=o.getContext('2d'),im=x.createImageData(W,H),d=im.data,h=(i,j)=>a[(((j+H)%H)*W+(i+W)%W)*4];
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){let nx=(h(i-1,j)-h(i+1,j))/255*forca,ny=(h(i,j+1)-h(i,j-1))/255*forca;const l=Math.hypot(nx,ny,1),k=(j*W+i)*4;d[k]=(nx/l*.5+.5)*255;d[k+1]=(ny/l*.5+.5)*255;d[k+2]=aspereza??(1/l*.5+.5)*255;d[k+3]=255}
  x.putImageData(im,0,0);return o;
}
// Granulado que repete sem emenda
function granulo(x,W,H,n,r,f){for(let i=0;i<n;i++){const X=r()*W,Y=r()*H,[cor,t]=f(r);x.fillStyle=cor;for(const ox of X<t*2?[0,W]:[0])for(const oy of Y<t*2?[0,H]:[0]){x.beginPath();x.arc(X+ox,Y+oy,t,0,7);x.fill()}}}

// Asfalto com faixas: cobre a largura toda da rua (u) e 16 m de comprimento (v)
export function asfalto(largura){
  const W=1024,H=1024,r=rng(77),cor=novo(W,H),alt=novo(W,H),x=cor.getContext('2d'),y=alt.getContext('2d'),pm=W/largura;
  x.fillStyle='#45474a';x.fillRect(0,0,W,H);y.fillStyle='#808080';y.fillRect(0,0,W,H);
  for(let i=0;i<70;i++){const X=r()*W,Y=r()*H,R=60+r()*170,v=r()<.5?0:255;for(const oy of[-H,0,H]){const g=x.createRadialGradient(X,Y+oy,0,X,Y+oy,R);g.addColorStop(0,`rgba(${v},${v},${v},.05)`);g.addColorStop(1,`rgba(${v},${v},${v},0)`);x.fillStyle=g;x.fillRect(X-R,Y+oy-R,2*R,2*R)}}
  granulo(x,W,H,52000,r,r=>{const v=40+r()*95|0;return[`rgba(${v},${v},${v+3},.5)`,.6+r()*1.3]});
  granulo(y,W,H,52000,r,r=>{const v=r()*255|0;return[`rgba(${v},${v},${v},.5)`,.7+r()*1.5]});
  // remendos e trincas seladas
  for(let i=0;i<3;i++){const X=120+r()*650,Y=100+r()*700,w=70+r()*110,h=60+r()*150;x.fillStyle='rgba(22,23,25,.42)';x.fillRect(X,Y,w,h);y.strokeStyle='#303030';y.lineWidth=3;y.strokeRect(X,Y,w,h)}
  for(let i=0;i<11;i++){let X=60+r()*900,Y=r()*H*.8,a=r()*6.28;x.beginPath();y.beginPath();x.moveTo(X,Y);y.moveTo(X,Y);for(let k=0;k<16;k++){a+=(r()-.5)*1.1;X+=Math.cos(a)*11;Y=clamp(Y+Math.sin(a)*11,8,H-8);x.lineTo(X,Y);y.lineTo(X,Y)}x.strokeStyle='rgba(14,14,16,.75)';x.lineWidth=2.4;x.stroke();y.strokeStyle='#151515';y.lineWidth=2.6;y.stroke()}
  // borracha acumulada onde as rodas passam
  for(const m of[-5.2,-2.7,2.7,5.2]){const X=W/2+m*pm,g=x.createLinearGradient(X-46,0,X+46,0);g.addColorStop(0,'rgba(10,10,12,0)');g.addColorStop(.5,'rgba(10,10,12,.30)');g.addColorStop(1,'rgba(10,10,12,0)');x.fillStyle=g;x.fillRect(X-46,0,92,H)}
  // faixas: bordas brancas, eixo duplo amarelo e tracejado das pistas
  const faixa=(m,l,c,y0=0,y1=H)=>{x.fillStyle=c;x.fillRect(W/2+(m-l/2)*pm,y0,l*pm,y1-y0);y.fillStyle='rgba(190,190,190,.6)';y.fillRect(W/2+(m-l/2)*pm,y0,l*pm,y1-y0)},B='rgba(226,226,218,.9)',A='rgba(226,166,24,.92)';
  const e=largura/2-.45;faixa(-e,.17,B);faixa(e,.17,B);faixa(-.16,.14,A);faixa(.16,.14,A);for(const m of[-largura/4,largura/4])for(const k of[0,.5])faixa(m,.15,B,H*k,H*(k+.25));
  // desgaste da tinta
  granulo(x,W,H,9000,r,r=>[`rgba(58,60,63,${.35+r()*.5})`,.8+r()*2]);
  return{cor:textura(cor,true),normal:textura(normalDe(alt,1.5),false)};
}
// Grama de praça/canteiro (cor + normal com aspereza no azul)
export function grama(){const W=512,r=rng(5),c=novo(W,W),a=novo(W,W),x=c.getContext('2d'),y=a.getContext('2d');x.fillStyle='#3d5524';x.fillRect(0,0,W,W);y.fillStyle='#555';y.fillRect(0,0,W,W);
  for(let i=0;i<26000;i++){const X=r()*W,Y=r()*W,l=4+r()*9,q=(r()-.5)*7,g=70+r()*75|0;x.strokeStyle=`rgba(${g*.72|0},${g},${g*.34|0},.6)`;x.lineWidth=1;const v=r()*255|0;y.strokeStyle=`rgba(${v},${v},${v},.6)`;for(const oy of Y<l?[0,W]:[0]){x.beginPath();x.moveTo(X,Y+oy);x.lineTo(X+q,Y+oy-l);x.stroke();y.beginPath();y.moveTo(X,Y+oy);y.lineTo(X+q,Y+oy-l);y.stroke()}}
  return[textura(c,true),textura(normalDe(a,1.6,225),false)]}
// Calçada de placas de concreto
export function concreto(){const W=512,r=rng(6),c=novo(W,W),a=novo(W,W),x=c.getContext('2d'),y=a.getContext('2d');y.fillStyle='#999';y.fillRect(0,0,W,W);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){const v=128+r()*26|0;x.fillStyle=`rgb(${v},${v-2},${v-7})`;x.fillRect(i*128,j*128,128,128)}
  granulo(x,W,W,16000,r,r=>{const v=70+r()*130|0;return[`rgba(${v},${v},${v},.22)`,.6+r()*1.4]});granulo(y,W,W,9000,r,r=>{const v=100+r()*120|0;return[`rgba(${v},${v},${v},.35)`,1+r()]});
  for(let i=0;i<4;i++){x.fillStyle='rgba(50,50,50,.7)';x.fillRect(i*128,0,3,W);x.fillRect(0,i*128,W,3);y.fillStyle='#222';y.fillRect(i*128,0,4,W);y.fillRect(0,i*128,W,4)}
  return[textura(c,true),textura(normalDe(a,1.5,205),false)]}
// Meio-fio de autódromo
export const zebra=()=>{const t=canvasTex(128,16,x=>{for(let i=0;i<2;i++){x.fillStyle=i?'#e9e7e0':'#b3201c';x.fillRect(i*64,0,64,16)}for(let i=0;i<220;i++){x.fillStyle=`rgba(20,20,20,${Math.random()*.22})`;x.fillRect(Math.random()*128,Math.random()*16,3,1.5)}});t.wrapS=t.wrapT=T.RepeatWrapping;return t};

// Fachadas de prédio: 8 x 8 janelas (28 m). Devolve cor, luz das janelas e aspereza/metal.
export function fachada(tipo){
  const W=1024,n=8,p=W/n,r=rng(100+tipo),c=novo(W,W),l=novo(W,W),m=novo(W,W),x=c.getContext('2d'),e=l.getContext('2d'),q=m.getContext('2d');
  const parede=['#a08468','#8e949b','#23303c','#c4b8a2'][tipo],vidro=tipo===2;
  x.fillStyle=parede;x.fillRect(0,0,W,W);e.fillStyle='#000';e.fillRect(0,0,W,W);q.fillStyle='rgb(0,215,0)';q.fillRect(0,0,W,W);
  if(tipo===0)for(let j=0;j<W;j+=10)for(let i=-20;i<W;i+=24){const v=r();x.fillStyle=v<.5?`rgba(80,40,25,${v*.5})`:`rgba(235,205,175,${(v-.5)*.35})`;x.fillRect(i+(j/10%2)*12,j,22,8.5)}
  else granulo(x,W,W,9000,r,r=>{const v=r()*255|0;return[`rgba(${v},${v},${v},.05)`,1+r()*3]});
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const X=i*p,Y=j*p,mx=vidro?4:tipo===3?20:28,mt=vidro?5:26,w=p-2*mx,h=vidro?p-26:p-54,g=x.createLinearGradient(X,Y,X+w,Y+h),b=r()*18;
    g.addColorStop(0,`rgb(${38+b},${54+b},${68+b})`);g.addColorStop(1,`rgb(${14+b},${20+b},${28+b})`);
    if(!vidro){x.fillStyle='rgba(20,16,12,.55)';x.fillRect(X+mx-6,Y+mt-6,w+12,h+12);x.fillStyle='rgba(235,230,220,.75)';x.fillRect(X+mx-7,Y+mt+h+4,w+14,6);x.fillStyle='rgba(0,0,0,.25)';x.fillRect(X+mx-4,Y+mt+h+10,w+8,10)}
    x.fillStyle=g;x.fillRect(X+mx,Y+mt,w,h);q.fillStyle=vidro?'rgb(0,18,150)':'rgb(0,22,70)';q.fillRect(X+mx,Y+mt,w,h);
    const acesa=r()<(vidro?.20:.27);if(acesa){const k=['#ffcf8a','#ffe2b0','#dfeaff','#ffb866'][r()*4|0];e.globalAlpha=.45+r()*.55;e.fillStyle=k;e.fillRect(X+mx+2,Y+mt+2,w-4,h-4);e.globalAlpha=1;e.fillStyle='rgba(0,0,0,.6)';if(r()<.6)e.fillRect(X+mx,Y+mt,w*(.2+r()*.25),h);if(r()<.4)e.fillRect(X+mx+w*.5,Y+mt+h*.55,w*.22,h*.45)}
    x.fillStyle=vidro?'#10181f':'#d5d0c6';x.fillRect(X+p/2-2,Y+mt,4,h);x.fillRect(X+mx,Y+mt+h*.42,w,3);e.fillStyle='#000';e.fillRect(X+p/2-2,Y+mt,4,h);e.fillRect(X+mx,Y+mt+h*.42,w,3);
    if(vidro){x.fillStyle='#3c4a56';x.fillRect(X,Y+p-22,p,20)}}
  if(tipo===3)for(let j=0;j<n;j++){x.fillStyle='#8f8470';x.fillRect(0,j*p+p-16,W,10);x.fillStyle='rgba(0,0,0,.35)';x.fillRect(0,j*p+p-6,W,8);for(let i=0;i<W;i+=9){x.fillStyle='rgba(30,30,30,.55)';x.fillRect(i,j*p+p-44,2,28)}}
  // escorridos de chuva
  for(let i=0;i<60;i++){const X=r()*W,Y=r()*W,g=x.createLinearGradient(0,Y,0,Y+170);g.addColorStop(0,'rgba(15,15,15,.13)');g.addColorStop(1,'rgba(15,15,15,0)');x.fillStyle=g;x.fillRect(X,Y,3+r()*9,170)}
  return{map:textura(c,true),emissiveMap:textura(l,true),roughnessMap:textura(m,false)}}
// Lojas do térreo: 32 m de largura por 4,5 m
export function lojas(){const W=2048,H=288,r=rng(31),c=novo(W,H),l=novo(W,H),x=c.getContext('2d'),e=l.getContext('2d'),N=[['PADARIA','#8c2f1b'],['OFICINA DO ZÉ','#1d3b63'],['BRINQUEDOS','#b0241f'],['PNEUS 4x4','#1c1d20'],['SORVETES','#1f7a78'],['MERCADO','#2e6a2c'],['LAVA RÁPIDO','#1758a5'],['CAFÉ','#4d3222']];
  x.fillStyle='#4a4742';x.fillRect(0,0,W,H);e.fillStyle='#000';e.fillRect(0,0,W,H);N.forEach(([t,k],i)=>{const X=i*256;x.fillStyle=k;x.fillRect(X+8,14,240,60);e.fillStyle=k;e.globalAlpha=.5;e.fillRect(X+8,14,240,60);e.globalAlpha=1;for(const q of[x,e]){q.fillStyle='#fff6df';q.font='800 42px "Saira Condensed",Arial';q.textAlign='center';q.fillText(t,X+128,59,220)}
    if(r()<.3){ // fechada: porta de enrolar
      for(let y=96;y<H;y+=8){x.fillStyle=(y/8)%2?'#7d8186':'#5f6368';x.fillRect(X+14,y,228,8)}}
    else{ // vitrine: fundo iluminado de cima, prateleiras e silhuetas
      for(const[q,m]of[[x,.55],[e,.8]]){const g=q.createLinearGradient(0,96,0,H);g.addColorStop(0,`rgb(${215*m},${170*m},${105*m})`);g.addColorStop(.5,`rgb(${120*m},${88*m},${52*m})`);g.addColorStop(1,`rgb(${38*m},${28*m},${20*m})`);q.fillStyle=g;q.fillRect(X+16,96,150,H-120);q.fillRect(X+182,96,58,H-100)}
      for(let l=0;l<3;l++){const Y=138+l*42;for(const q of[x,e]){q.fillStyle='#1a130c';q.fillRect(X+18,Y,146,4)}for(let px=X+22;px<X+156;){const w=5+r()*11,h=8+r()*20,c=`hsl(${r()*360|0} 26% ${14+r()*22|0}%)`;for(const q of[x,e]){q.fillStyle=c;q.fillRect(px,Y-h,w,h)}px+=w+2+r()*8}}
      for(const q of[x,e]){const p=X+40+r()*95;q.fillStyle='#0b0908';q.beginPath();q.arc(p,176,9,0,7);q.fill();q.beginPath();q.roundRect(p-14,186,28,80,8);q.fill();q.fillStyle='#17130f';q.fillRect(X+89,96,4,H-120);q.fillRect(X+182,180,58,3)}
      x.fillStyle='rgba(190,215,235,.10)';x.beginPath();x.moveTo(X+30,264);x.lineTo(X+90,96);x.lineTo(X+125,96);x.lineTo(X+65,264);x.fill();x.strokeStyle='#1c1c1e';x.lineWidth=6;x.strokeRect(X+16,96,150,H-120);x.strokeRect(X+182,96,58,H-94)}
    for(let j=0;j<10;j++){x.fillStyle=j%2?'#efe9da':k;x.fillRect(X+8+j*24,76,24,22)}e.fillStyle='#000';e.fillRect(X+8,76,240,22)});
  return{map:textura(c,true),emissiveMap:textura(l,true)}}
// Placas verdes de avenida
export const placa=linhas=>canvasTex(1024,320,(x,W,H)=>{x.fillStyle='#0d6a3c';x.fillRect(0,0,W,H);x.strokeStyle='#eef4ee';x.lineWidth=10;x.beginPath();x.roundRect(12,12,W-24,H-24,26);x.stroke();x.fillStyle='#fff';x.textBaseline='middle';linhas.forEach(([t,a],i)=>{const y=H*(i+.5)/linhas.length+(i?-10:10);x.textAlign='left';x.font='800 104px "Saira Condensed",Arial';x.fillText(t,190,y,700);x.save();x.translate(104,y);x.rotate(a);x.beginPath();x.moveTo(0,-46);x.lineTo(36,-4);x.lineTo(13,-4);x.lineTo(13,46);x.lineTo(-13,46);x.lineTo(-13,-4);x.lineTo(-36,-4);x.fill();x.restore()})});
export const outdoor=(t,s,a,b)=>canvasTex(1024,512,(x,W,H)=>{const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,a);g.addColorStop(1,b);x.fillStyle=g;x.fillRect(0,0,W,H);x.fillStyle='rgba(255,255,255,.09)';for(let i=-4;i<12;i+=2){x.beginPath();x.moveTo(i*110,H);x.lineTo(i*110+260,0);x.lineTo(i*110+330,0);x.lineTo(i*110+70,H);x.fill()}x.textAlign='center';x.lineJoin='round';x.font='190px "Alfa Slab One",serif';x.lineWidth=24;x.strokeStyle='#0a1326';x.strokeText(t,W/2,270,W-90);x.fillStyle='#ffd21a';x.fillText(t,W/2,270,W-90);x.fillStyle='#fff';x.font='800 76px "Saira Condensed",Arial';x.fillText(s,W/2,410,W-90)});
export const velocidade=n=>canvasTex(256,256,x=>{x.fillStyle='#c4161c';x.beginPath();x.arc(128,128,126,0,7);x.fill();x.fillStyle='#fff';x.beginPath();x.arc(128,128,98,0,7);x.fill();x.fillStyle='#111';x.textAlign='center';x.textBaseline='middle';x.font='800 128px "Saira Condensed",Arial';x.fillText(n,128,136)});
export const brilho=()=>canvasTex(128,128,x=>{const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.12,'rgba(255,255,255,.55)');g.addColorStop(.4,'rgba(255,255,255,.12)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128)});
