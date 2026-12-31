import * as T from 'three';
import {clamp,lerp,smooth,rng,canvasTex,noiseTex,merge} from './util.js';
// Eixos do modelo: x = frente, y = cima, z = direita. Metros.
export const TIRE_R=.95,TIRE_W=1.02,AXLE=1.66,TRACK=1.2;

// ── Construtor de superfícies ─────────────────────────────────
class GB{constructor(){this.p=[];this.u=[];this.i=[];this.parts=[]}
  grid(f,nu,nv,flip){const p=[],u=[],I=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const q=f(i/nu,j/nv);p.push(q[0],q[1],q[2]);u.push(q[3]??.004,q[4]??.004)}
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1;flip?I.push(a,c,b,b,c,d):I.push(a,b,c,b,d,c)}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(I);g.computeVertexNormals();this.parts.push(g);return this}
  add(g,uv=true){if(uv){const n=g.attributes.position.count;g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(n*2).fill(.004),2))}this.parts.push(g);return this}
  box(x,y,z,a,b,c,r=0){let g;if(r){const s=new T.Shape(),w=a/2-r,h=b/2-r;s.moveTo(-w,-h);s.lineTo(w,-h);s.lineTo(w,h);s.lineTo(-w,h);s.closePath();g=new T.ExtrudeGeometry(s,{depth:c-2*r,bevelSize:r,bevelThickness:r,bevelSegments:3});g.translate(0,0,-(c-2*r)/2)}else g=new T.BoxGeometry(a,b,c);g.translate(x,y,z);return this.add(g)}
  tube(a,b,r=.05,n=8){const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A),l=v.length(),g=new T.CylinderGeometry(r,r,l,n);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));g.translate(...A.add(B).multiplyScalar(.5).toArray());return this.add(g)}
  cyl(x,y,z,r1,r2,h,ax='y',n=20){const g=new T.CylinderGeometry(r1,r2,h,n);if(ax==='z')g.rotateX(Math.PI/2);if(ax==='x')g.rotateZ(Math.PI/2);g.translate(x,y,z);return this.add(g)}
  plate(shape,depth,map){const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:6}),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setXYZ(i,...map(p.getX(i),p.getY(i),p.getZ(i)));g.computeVertexNormals();return this.add(g)}
  done(){return merge(this.parts)}}

// ── Pintura (telas de decalques) ──────────────────────────────
const BX=2.72,Y0=-.02,Y1=.86; // faixa coberta pela tela lateral
function chrome(x,t,X,Y,size,maxW,out='#0c1a30'){x.font=`${size}px "Alfa Slab One"`;x.textAlign='center';x.textBaseline='alphabetic';const g=x.createLinearGradient(0,Y-size*.75,0,Y);g.addColorStop(0,'#eaf6ff');g.addColorStop(.42,'#4f9ede');g.addColorStop(.5,'#fff7d2');g.addColorStop(.58,'#8a5411');g.addColorStop(.75,'#f7c21c');g.addColorStop(1,'#fff08a');x.lineJoin='round';x.lineWidth=size*.12;x.strokeStyle=out;x.strokeText(t,X,Y,maxW);x.fillStyle=g;x.fillText(t,X,Y,maxW)}
function sideArt(x,W,H,spec,dir){ // dir=+1: frente à direita. px(X) converte metros
  const px=X=>(dir*X+BX)/(2*BX)*W,py=Y=>(1-(Y-Y0)/(Y1-Y0))*H,pm=W/(2*BX);x.save();
  if(spec.paint==='bigfoot'){
    const line=(y,h,c)=>{x.fillStyle=c;x.fillRect(0,py(y)-h*pm/2,W,h*pm)};
    line(.60,.075,'#c9d3dd');line(.60,.042,'#0b0c10');line(.045,.10,'#c3ccd6');
    x.fillStyle='#e08a1e';x.fillRect(px(2.40)-.15*pm,py(.60)-.028*pm,.30*pm,.056*pm);
    x.fillStyle='#c2202a';x.fillRect(px(-2.42)-.15*pm,py(.60)-.028*pm,.30*pm,.056*pm);
    chrome(x,'BIGFOOT',px(.62),py(.31),.235*pm,1.15*pm);x.fillStyle='#fff';x.font=`800 ${.13*pm}px "Saira Condensed"`;x.textAlign='center';chrome(x,'4x4x4',px(.62),py(.15),.125*pm,.6*pm);
    x.fillStyle='#fff';x.font=`${.235*pm}px "Pirata One"`;x.fillText('Firestone',px(-.36),py(.665));
    x.font=`${.115*pm}px "Kaushan Script"`;x.fillText('Bob Chandler',px(.52),py(.70));
    // chama vermelha e amarela
    const fx=px(-1.62),fy=py(.695),s=pm;x.fillStyle='#d9211c';x.beginPath();x.moveTo(fx-.34*s,fy+.065*s);x.quadraticCurveTo(fx-.38*s,fy-.02*s,fx-.29*s,fy-.055*s);x.quadraticCurveTo(fx,fy-.05*s,fx+.18*s,fy-.10*s);x.lineTo(fx+.16*s,fy-.055*s);x.quadraticCurveTo(fx+.26*s,fy-.06*s,fx+.36*s,fy-.12*s);x.quadraticCurveTo(fx+.3*s,fy+.0*s,fx+.2*s,fy+.035*s);x.quadraticCurveTo(fx-.1*s,fy+.03*s,fx-.34*s,fy+.065*s);x.fill();x.lineWidth=.008*s;x.strokeStyle='#ffe9b0';x.stroke();
    x.save();x.translate(fx-.04*s,fy+.018*s);x.rotate(-.1);x.font=`${.092*s}px "Alfa Slab One"`;x.fillStyle='#ffd21a';x.strokeStyle='#6a0d0a';x.lineWidth=.014*s;x.strokeText('Hot Wheels',0,0,.5*s);x.fillText('Hot Wheels',0,0,.5*s);x.restore();
    x.font=`800 ${.09*pm}px "Saira Condensed"`;x.fillStyle='#fff';x.fillText('MONSTER',px(-2.38),py(.44));x.font=`${.085*pm}px "Alfa Slab One"`;x.fillStyle='#f5c518';x.fillText('TRUCKS',px(-2.38),py(.35));
    // desenho do carrinho na porta
    const tx=px(-.42),ty=py(.27);x.fillStyle='#0a0b0d';for(const q of[-.15,.15]){x.beginPath();x.arc(tx+q*pm,ty+.07*pm,.075*pm,0,7);x.fill()}x.fillStyle='#dfe3e8';for(const q of[-.15,.15]){x.beginPath();x.arc(tx+q*pm,ty+.07*pm,.03*pm,0,7);x.fill()}x.fillStyle='#4c8fe0';x.fillRect(tx-.23*pm,ty-.06*pm,.46*pm,.07*pm);x.fillRect(tx-.06*pm,ty-.13*pm,.15*pm,.08*pm);x.fillStyle='#0a0b0d';x.fillRect(tx-.035*pm,ty-.115*pm,.1*pm,.045*pm);
  }else if(spec.paint==='flames'){
    const f=(k,c)=>{x.fillStyle=c;x.beginPath();x.moveTo(px(2.72),py(-.02));x.lineTo(px(2.72),py(.8-.05*k));const r=rng(5);let X=2.6;while(X>-1.9){const l=.35+r()*.5,y=.12+r()*.55;x.bezierCurveTo(px(X-.1),py(y+.13-.03*k),px(X-l*.6),py(y+.12),px(X-l*1.5+.2*k),py(y+.07));x.bezierCurveTo(px(X-l*.6),py(y),px(X-l*.4),py(y-.12+.02*k),px(X-l*.42),py(y-.14));X-=l*.55}x.lineTo(px(-1),py(-.02));x.closePath();x.fill()};
    f(0,'#c81e0a');f(1,'#f06a0c');f(2.2,'#ffc21f');chrome(x,'VULCÃO',px(-.75),py(.30),.27*pm,1.5*pm,'#1a0503');
  }else if(spec.paint==='claws'){
    x.fillStyle='#174a10';const r=rng(8);for(let i=0;i<260;i++){x.globalAlpha=.55;x.beginPath();const X=r()*W,Y=r()*H*.75,s=.05*pm;x.ellipse(X,Y,s*1.2,s*.7,0,0,7);x.fill()}x.globalAlpha=1;x.fillStyle='#e9dfa9';x.fillRect(0,py(.13),W,.2*pm);x.fillStyle='#f5f2e2';for(let X=-2.6;X<2.7;X+=.17){x.beginPath();x.moveTo(px(X),py(.13));x.lineTo(px(X+.17),py(.13));x.lineTo(px(X+.085),py(.24));x.fill()}chrome(x,'JACARÉ',px(.05),py(.40),.27*pm,1.5*pm,'#0b2407');
  }else{x.fillStyle='#16181d';x.beginPath();const z=[[2.72,.42],[1.1,.68],[1.3,.47],[-.6,.72],[-.35,.5],[-2.72,.62],[-2.72,.40],[-.1,.27],[-.4,.44],[1.55,.2],[1.3,.4],[2.72,.22]];z.forEach((q,i)=>x[i?'lineTo':'moveTo'](px(q[0]),py(q[1])));x.closePath();x.fill();x.strokeStyle='#fff';x.lineWidth=.02*pm;x.stroke();chrome(x,'TROVÃO',px(-.45),py(.10),.24*pm,1.4*pm)}
  x.restore();
}
function topArt(x,W,H,spec){ // metade de cima: capô (frente embaixo); metade de baixo: tampa traseira
  if(spec.paint==='bigfoot'){chrome(x,'BIGFOOT',W/2,H*.455,W*.095,W*.36);
    const y=H*.5;x.strokeStyle='#c9d3dd';x.lineWidth=5;x.strokeRect(W*.07,y+H*.045,W*.86,H*.40);x.fillStyle='#c9d3dd';x.fillRect(W*.1,y+H*.075,W*.8,H*.075);x.fillStyle='#101114';x.fillRect(W*.108,y+H*.087,W*.784,H*.05);
    x.fillStyle='#aab6c4';x.fillRect(W*.16,y+H*.215,W*.68,H*.15);chrome(x,'BIGFOOT',W/2,y+H*.335,W*.115,W*.42)}
  else{const n={flames:'VULCÃO',claws:'JACARÉ',bolt:'TROVÃO'}[spec.paint];if(spec.paint==='flames'){for(const[c,k]of[['#c81e0a',1],['#f06a0c',.75],['#ffc21f',.45]]){x.fillStyle=c;x.beginPath();x.moveTo(0,H*.5);for(let i=0;i<=10;i++){const X=i/10*W,t=i%2?H*(.5-.36*k*(.6+.4*Math.sin(i*2.1))):H*(.5-.06*k);x.quadraticCurveTo(X-W*.05,t+H*.05,X,t)}x.lineTo(W,H*.5);x.fill()}}
    if(spec.paint==='bolt'){x.fillStyle='#16181d';x.fillRect(W*.2,0,W*.14,H*.5);x.fillRect(W*.66,0,W*.14,H*.5)}if(spec.paint==='claws'){x.fillStyle='#174a10';const r=rng(8);x.globalAlpha=.55;for(let i=0;i<200;i++){x.beginPath();x.ellipse(r()*W,r()*H*.5,20,12,0,0,7);x.fill()}x.globalAlpha=1}
    chrome(x,n,W/2,H*.455,W*.1,W*.4);chrome(x,n,W/2,H*.8,W*.14,W*.6)}
}

export const dirtU=()=>({value:0});
function dirty(mat,U,color){mat.onBeforeCompile=s=>{s.uniforms.uD=U.d;s.uniforms.uDc={value:new T.Color(...color)};s.uniforms.nz={value:noiseTex()};
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>','#include <begin_vertex>\nvO=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vO;uniform float uD;uniform vec3 uDc;uniform sampler2D nz;float gDm;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    {vec4 a=texture2D(nz,vec2(vO.x*.55,vO.y*.8+vO.z*.5)),b=texture2D(nz,vec2(vO.x*2.7+vO.z,vO.y*2.9));float lo=1.-smoothstep(-.1,1.25,vO.y);gDm=smoothstep(.62,.80,a.r*.45+b.g*.35+lo*.38*uD+uD*.24-.10)*uD;diffuseColor.rgb=mix(diffuseColor.rgb,uDc*(.7+.6*b.b),gDm*.92);}`)
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor*=1.-gDm;').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.95,gDm);')
   .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-gDm;\n#endif')};return mat}

let tireGeo,rimGeo,shared;
function buildTire(){
  // carcaça
  const R=TIRE_R,w=TIRE_W/2,pr=[[.47,-w*.80],[.53,-w*.95],[.66,-w*1.0],[.78,-w*.97],[.845,-w*.86],[.872,-w*.6],[.878,-w*.25],[.88,0],[.878,w*.25],[.872,w*.6],[.845,w*.86],[.78,w*.97],[.66,w*1.0],[.53,w*.95],[.47,w*.80]];
  const g=new GB();g.grid((u,v)=>{const k=Math.min(pr.length-1,Math.round(v*(pr.length-1))),[r,z]=pr[k],a=u*Math.PI*2,q=r/.95*R;return[Math.cos(a)*q,Math.sin(a)*q,z,(Math.cos(a)*r*(z<0?1:-1)*-1/.95*.5+.5)*.5+(0),(Math.sin(a)*r/.95*.5+.5)]},48,pr.length-1,false);
  // garras em V
  const prof=t=>t<.62?.872+.006*(1-t):t<.86?lerp(.874,.848,(t-.62)/.24):lerp(.848,.755,(t-.86)/.14),nL=17,seg=7;
  const p=[],u=[],I=[];for(const s of[-1,1])for(let n=0;n<nL;n++){const a0=(n+(s>0?.5:0))/nL*Math.PI*2;let base=p.length/3;
    for(let k=0;k<=seg;k++){const t=-.03+k/seg*1.03,z=s*t*w*.995,r0=prof(Math.max(0,t)),a=a0+.34*Math.pow(Math.max(0,t),1.35),th=lerp(.058,.082,t),h=t>.99?.05:.078;
      for(const[da,dr]of[[-th*1.12,-.03],[-th*.82,h],[th*.82,h],[th*1.12,-.03]]){const r=(r0+dr)/.95*R,A=a+da;p.push(Math.cos(A)*r,Math.sin(A)*r,z*(dr>0&&t>.8?1.025:1));u.push(.9,.9)}}
    for(let k=0;k<seg;k++)for(let e=0;e<3;e++){const a=base+k*4+e,b=a+1,c=a+4,d=c+1;s>0?I.push(a,b,c,b,d,c):I.push(a,c,b,b,c,d)}
    const e=base+seg*4;s>0?I.push(e,e+1,e+2,e,e+2,e+3):I.push(e,e+2,e+1,e,e+3,e+2)}
  let l=new T.BufferGeometry();l.setAttribute('position',new T.Float32BufferAttribute(p,3));l.setAttribute('uv',new T.Float32BufferAttribute(u,2));l.setIndex(I);l=l.toNonIndexed();l.computeVertexNormals();g.parts.push(l);
  return g.done();
}
function buildRim(){ // roda funda de plástico branco (lado externo +z)
  const w=TIRE_W/2,L=[[.02,.02],[.10,.02],[.12,-.04],[.20,-.05],[.30,-.07],[.36,-.02],[.405,.20],[.43,w*.72],[.445,w*.86],[.50,w*.90],[.525,w*.86],[.53,w*.7],[.50,-w*.5],[.52,-w*.84],[.49,-w*.88],[.44,-w*.84],[.40,-.2],[.30,-.14],[.02,-.14]].map(a=>new T.Vector2(a[0],a[1]));
  const g=new T.LatheGeometry(L,36);g.rotateX(Math.PI/2);const p=[g];for(let i=0;i<18;i++){const a=i/18*Math.PI*2,c=new T.CylinderGeometry(.014,.014,.03,6);c.rotateX(Math.PI/2);c.translate(Math.cos(a)*.472,Math.sin(a)*.472,w*.895);p.push(c)}
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2,c=new T.CylinderGeometry(.026,.026,.05,6);c.rotateX(Math.PI/2);c.translate(Math.cos(a)*.2,Math.sin(a)*.2,-.02);p.push(c)}const h=new T.CylinderGeometry(.095,.11,.14,18);h.rotateX(Math.PI/2);h.translate(0,0,.05);p.push(h);return merge(p)}

function wallTex(){ // letras em relevo na lateral do pneu
  return canvasTex(1024,1024,(x,W)=>{x.fillStyle='#777';x.fillRect(0,0,W,W);x.save();x.scale(2,1);x.translate(W/4,W/2);x.scale(.5,1);x.fillStyle='#fff';x.textAlign='center';x.font='800 88px "Saira Condensed"';for(const[t,a0]of[['HOT WHEELS',0],['HOT WHEELS',Math.PI]]){const n=t.length;for(let i=0;i<n;i++){x.save();x.rotate(a0+(i-(n-1)/2)*.17);x.fillText(t[i],0,-352);x.restore()}}x.strokeStyle='#aaa';x.lineWidth=4;for(const r of[300,425]){x.beginPath();x.arc(0,0,r,0,7);x.stroke()}x.restore();x.fillStyle='#777';x.fillRect(W*.55,0,W*.45,W)},false)}

function shockGeo(){const g=new GB();for(const[x,z]of[[-.33,0],[-.12,.02],[.12,-.02],[.33,0]]){g.cyl(x,.25,z,.035,.035,.5,'y',8);g.cyl(x,.72,z,.058,.058,.5,'y',8);const pts=[];for(let i=0;i<=80;i++){const a=i/80*Math.PI*2*8;pts.push(new T.Vector3(x+Math.cos(a)*.082,.14+i/80*.74,z+Math.sin(a)*.082))}g.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),110,.016,4))}return g.done()}

// ── Carroceria ────────────────────────────────────────────────
function buildBody(spec){
  const suv=spec.body==='suv',P=new GB(),S=new GB(),K=new GB(),C=new GB(),GL=new GB(),L=new GB(),Rd=new GB(),In=new GB();
  const belt=X=>X>.75?lerp(.80,.765,(X-.75)/1.85):.80,hw=X=>.985-.045*smooth(1.9,2.62,X)-.02*smooth(-2.1,-2.62,X);
  const arch=(X,c)=>{const t=Math.abs(X-c)/.66;return t<1?.52*Math.pow(1-Math.pow(t,2.7),1/2.7):0},low=X=>Math.max(0,arch(X,AXLE),arch(X,-AXLE));
  const cols=[];for(let X=-2.62;X<=2.621;X+=.13)cols.push(X);for(const c of[AXLE,-AXLE])for(let k=0;k<=16;k++)cols.push(c-.6605*Math.cos(k/16*Math.PI));cols.sort((a,b)=>a-b);const X=cols.filter((v,i)=>!i||v-cols[i-1]>.002&&v<=2.62);
  const zf=(x,y)=>hw(x)-.042*Math.pow((y-.46)/.46,2)+.010*Math.exp(-Math.pow((y-.60)/.05,2)),n=X.length-1;
  for(const s of[1,-1]){S.grid((u,v)=>{const x=X[Math.round(u*n)],a=low(x),y=lerp(a,belt(x),v),U=(s*x+BX)/(2*BX),V=(y-Y0)/(Y1-Y0);return[x,y,s*zf(x,y),U,s>0?.5+V*.5:V*.5]},n,10,s<0);
    P.grid((u,v)=>{const x=X[Math.round(u*n)],a=low(x),z=zf(x,a);return[x,a+(v>0&&v<1?-.012:0),s*(z+(v===0?0:v<1?.012:-.16))]},n,2,s>0); // friso do para-lama
    // canto arredondado entre lateral e capô/caçamba
    const xe=suv?-2.62:-2.62;P.grid((u,v)=>{const x=lerp(xe,2.62,u),b=belt(x),a=v*Math.PI/2,r=.05,z=zf(x,b);return[x,b+Math.sin(a)*r,s*(z-r+Math.cos(a)*r)]},30,4,s<0)}
  // capô com vincos
  const hood=(x,z)=>belt(x)+.05+.045*(1-Math.pow(Math.abs(z)/.95,3))+.018*smooth(.50,.42,Math.abs(z))-.06*smooth(2.48,2.63,x);
  P.grid((u,v)=>{const x=lerp(.74,2.63,u),z=lerp(-1,1,v)*(zf(x,belt(x))-.05);return[x,hood(x,z),z,v,.5+.5*(1-u)]},24,24,false);
  P.grid((u,v)=>{const z=lerp(-1,1,u)*.935,y=lerp(hood(2.63,z),.66,v);return[2.63+.02*Math.sin(v*3.14),y,z]},16,3,true);
  // cabine
  const xr=suv?-2.48:-.80,rr=suv?-2.30:-.72,y0=.84,y1=1.47,wz=y=>lerp(.945,.775,clamp((y-y0)/(y1-y0),0,1.1)),xf=y=>lerp(.76,.26,(y-y0)/(y1-y0)),xb=y=>lerp(xr,rr,(y-y0)/(y1-y0));
  const poly=(s,pts)=>{pts.forEach((p,i)=>s[i?'lineTo':'moveTo'](p[0],p[1]));s.closePath();return s},rpoly=pts=>{const h=new T.Path(),n=pts.length,r=.05;pts.forEach((p,i)=>{const a=pts[(i+n-1)%n],b=pts[(i+1)%n],d1=Math.hypot(a[0]-p[0],a[1]-p[1]),d2=Math.hypot(b[0]-p[0],b[1]-p[1]),q=[p[0]+(a[0]-p[0])*r/d1,p[1]+(a[1]-p[1])*r/d1],w=[p[0]+(b[0]-p[0])*r/d2,p[1]+(b[1]-p[1])*r/d2];h[i?'lineTo':'moveTo'](...q);h.quadraticCurveTo(p[0],p[1],...w)});h.closePath();return h};
  const wins=[[[.60,.90],[.20,1.40],[-.58,1.40],[-.60,.90]]];if(suv)wins.push([[-.74,.90],[-.72,1.40],[-1.50,1.40],[-1.52,.90]],[[-1.65,.90],[-1.63,1.40],[-2.18,1.40],[-2.30,.90]]);
  const mkSide=()=>{const s=poly(new T.Shape(),[[.76,y0-.01],[.26,y1],[rr,y1],[xr,y0-.01]]);wins.forEach(w=>s.holes.push(rpoly(w)));return s};
  for(const s of[1,-1]){P.plate(mkSide(),.05,(x,y,z)=>[x,y,s>0?wz(y)-.05+z:-(wz(y)-z)]);
    wins.forEach((w,i)=>{const pane=i?w:[[.60,.90],[.20,1.40],[.10,1.40],[.10,.90]];GL.plate(poly(new T.Shape(),pane),.008,(x,y,z)=>[x,y,s*(wz(y)-.03)+z]);if(!i)K.tube([.10,.90,s*(wz(.9)-.02)],[.10,1.40,s*(wz(1.4)-.02)],.014,6)});
    P.box(.52,.99,s*1.09,.10,.17,.17,.03);C.tube([.55,.92,s*.94],[.52,.97,s*1.05],.012,5);
    K.box(-.42,.70,s*.985,.20,.035,.03)}
  const wf=()=>{const s=poly(new T.Shape(),[[-.945,0],[.945,0],[.775,1],[-.775,1]]);s.holes.push(rpoly([[-.84,.10],[.84,.10],[.71,.90],[-.71,.90]]));return s},yy=t=>lerp(y0-.01,y1,t);
  P.plate(wf(),.05,(z,t,d)=>[xf(yy(t))-.05+d,yy(t),z]);P.plate(wf(),.05,(z,t,d)=>[xb(yy(t))+.05-d,yy(t),z]);
  GL.plate(poly(new T.Shape(),[[-.86,.08],[.86,.08],[.73,.92],[-.73,.92]]),.008,(z,t,d)=>[xf(yy(t))-.028+d,yy(t),z]);if(suv)GL.plate(poly(new T.Shape(),[[-.86,.08],[.86,.08],[.73,.92],[-.73,.92]]),.008,(z,t,d)=>[xb(yy(t))+.028-d,yy(t),z]);
  P.grid((u,v)=>{const x=lerp(rr-.015,.275,u),z=lerp(-1,1,v),e=Math.max(Math.pow(Math.abs(z),8),Math.pow(Math.abs(u*2-1),suv?26:12));return[x,y1+.075-.03*z*z-.075*e,z*.792]},24,18,false);
  if(!suv)P.grid((u,v)=>[lerp(-.80,-.80,u),lerp(.30,.86,v),lerp(-.94,.94,u)],2,2,false);else K.box(-1.6,.80,0,1.7,.06,1.8);
  // interior: banco, gaiola, piloto
  In.box(-.42,.98,0,.16,.62,1.3,.05);In.box(-.12,.72,0,.6,.16,1.3,.05);In.box(.55,.86,0,.35,.12,1.7,.03);
  for(const z of[-.66,.66]){In.tube([-.6,.6,z],[-.55,1.42,z],.03);In.tube([-.55,1.42,z],[.2,1.42,z*.98],.03)}In.tube([-.55,1.42,-.66],[-.55,1.42,.66],.03);
  // caçamba
  if(!suv){for(const s of[1,-1]){P.grid((u,v)=>{const x=lerp(-2.56,-.82,u);return[x,lerp(.86,.40,v),s*.86]},8,2,s>0);P.grid((u,v)=>{const x=lerp(-2.60,-.82,u),z=zf(x,.8)-.05;return[x,.852,s*lerp(z,.86,v)]},8,1,s<0);
      In.tube([-.95,1.22,s*.42],[-2.15,.90,s*.42],.045);In.tube([-.95,1.22,s*.42],[-.95,.4,s*.42],.045);In.tube([-2.15,.90,s*.42],[-2.40,.42,s*.42],.045);In.tube([-1.55,1.06,s*.42],[-2.1,.42,s*.42],.032)}
    In.tube([-.95,1.22,-.42],[-.95,1.22,.42],.045);In.tube([-2.15,.90,-.42],[-2.15,.90,.42],.045);In.box(-1.7,.40,0,1.76,.05,1.74);In.box(-1.25,.58,0,.55,.34,.6,.06);In.cyl(-1.85,.60,0,.17,.17,.95,'z',18);
    P.grid((u,v)=>[-2.55,lerp(.86,.42,v),lerp(-.86,.86,u)],1,1,true);P.grid((u,v)=>[lerp(-2.62,-2.55,v),.852,lerp(-.94,.94,u)],1,1,true)}
  // traseira
  P.grid((u,v)=>[-2.625-.012*Math.sin(v*3.14),lerp(.04,suv?.845:.853,v),lerp(-.945,.945,u),u,.5*v],8,8,false);
  for(const s of[1,-1])Rd.box(-2.635,.45,s*.875,.03,.40,.13,.012);P.box(-2.72,.02,0,.17,.19,2.02,.03);
  // frente: grade, faróis e para-choque cromados
  K.box(2.60,.44,0,.06,.50,1.84);C.box(2.655,.685,0,.05,.045,1.86,.012);C.box(2.655,.215,0,.05,.045,1.86,.012);for(let i=0;i<7;i++)C.box(2.65,.275+i*.058,0,.035,.022,1.16);for(const s of[1,-1]){C.box(2.655,.45,s*.60,.05,.46,.04,.012);C.box(2.655,.45,s*.91,.05,.46,.045,.012);L.box(2.645,.455,s*.755,.05,.30,.25,.02);C.box(2.65,.645,s*.755,.04,.05,.27);C.box(2.65,.265,s*.755,.04,.05,.27)}
  C.box(2.75,.06,0,.20,.23,2.02,.05);C.box(2.86,.07,0,.06,.13,.60,.02);for(const s of[1,-1])C.box(2.62,.06,s*.97,.35,.22,.09,.03);
  // sopradores no capô (dois filtros em linha)
  C.box(1.62,.88,0,.72,.10,.36,.03);for(const x of[1.42,1.80]){C.box(x,.97,0,.26,.13,.24,.03);C.cyl(x,1.055,0,.13,.10,.06);C.cyl(x,1.10,0,.185,.185,.09,'y',28);for(let i=0;i<22;i++){const a=i/22*6.283;C.box(x+Math.cos(a)*.187,1.10,Math.sin(a)*.187,.018,.085,.018)}K.cyl(x,1.155,0,.165,.195,.035,'y',28);K.cyl(x,1.178,0,.03,.05,.02,'y',10)}
  // chassi tubular
  K.box(0,.10,0,4.6,.14,1.5);K.box(1.62,.40,0,1.7,.5,1.35);if(suv)K.box(-1.6,.4,0,1.7,.6,1.35);
  const cz=.5,yt=-.02,yb=-.50;for(const s of[1,-1]){K.tube([-2.2,yt,s*cz],[2.2,yt,s*cz],.055);K.tube([-1.15,yb,s*cz],[1.15,yb,s*cz],.055);const k=[[-2.2,yt],[-1.15,yb],[-.7,yt],[0,yb],[.7,yt],[1.15,yb],[2.2,yt]];for(let i=0;i<6;i++)K.tube([k[i][0],k[i][1],s*cz],[k[i+1][0],k[i+1][1],s*cz],.038);for(const x of[AXLE,-AXLE]){K.tube([x,.05,s*.3],[x,.05,s*.95],.05);K.box(x,.06,s*.72,.86,.05,.14)}}
  for(const x of[-1.15,-.4,.4,1.15])K.tube([x,yb,-cz],[x,yb,cz],.04);K.box(.35,-.30,0,.9,.34,.42,.05);K.cyl(-.55,-.33,0,.10,.10,1.0,'x',12);
  return {P:P.done(),S:S.done(),K:K.done(),C:C.done(),GL:GL.done(),L:L.done(),Rd:Rd.done(),In:In.done()};
}
function tapeGeo(){ // tiras de fita isolante, como no carrinho de verdade
  const g=new GB(),r=rng(4),strip=(path,x0,wd,lean)=>{const L=[0];for(let i=1;i<path.length;i++)L.push(L[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));const T0=L.at(-1),at=t=>{let i=1;while(i<path.length-1&&L[i]<t*T0)i++;const k=clamp((t*T0-L[i-1])/(L[i]-L[i-1]),0,1);return[lerp(path[i-1][0],path[i][0],k),lerp(path[i-1][1],path[i][1],k)]};const jag=Array.from({length:91},()=>[(r()-.5)*.016,(r()-.5)*.016]);
    g.grid((u,v)=>{const k=Math.round(u*90),[z,y]=at(u);return[x0+lean*(y-.4)+(v-.5)*wd+jag[k][v>.5?1:0],y+.004*Math.sin(u*70),z*(1+.003*Math.sin(u*55+v*4)),u*9,v]},90,4,false)};
  const zs=(y)=>.985-.042*Math.pow((y-.46)/.46,2)+.02,low=[[.62,-.58],[.99,.02]],body=[0,.15,.3,.45,.6,.75].map(y=>[zs(y),y]);
  const cab=[[0,-.60],...low,...body,[.965,.86],[.80,1.46],[.76,1.52],[.4,1.553],[0,1.562]],bed=[[0,-.60],...low,...body,[.955,.875],[.86,.872],[.4,.868],[0,.868]],full=p=>[...p,...p.slice(0,-1).reverse().map(q=>[-q[0],q[1]])];
  strip(full(cab),-.60,.34,-.06);strip(full(bed),-1.02,.26,.10);strip([[.86,.872],[.955,.872],...body.slice().reverse(),[.97,-.03],[.8,-.05]],-2.42,.2,0);
  return g.done();
}

export function buildTruck(spec,dustColor=[.3,.22,.15]){
  shared??={tire:buildTire(),rim:buildRim(),shock:shockGeo(),wall:wallTex(),tape:tapeGeo(),bodies:{}};
  const G=shared.bodies[spec.body]??=buildBody(spec),U={d:{value:0}},root=new T.Group();
  const side=canvasTex(2048,1024,(x,W,H)=>{x.fillStyle=spec.color;x.fillRect(0,0,W,H);x.save();x.beginPath();x.rect(0,0,W,H/2);x.clip();sideArt(x,W,H/2,spec,1);x.restore();x.save();x.translate(0,H/2);x.beginPath();x.rect(0,0,W,H/2);x.clip();sideArt(x,W,H/2,spec,-1);x.restore()});
  const top=canvasTex(1024,1024,(x,W,H)=>{x.fillStyle=spec.color;x.fillRect(0,0,W,H);topArt(x,W,H,spec);x.fillStyle=spec.color;x.fillRect(0,H-20,20,20)});
  const pm=o=>dirty(new T.MeshPhysicalMaterial({metalness:.55,roughness:.32,clearcoat:1,clearcoatRoughness:.035,side:T.DoubleSide,...o}),U,dustColor);
  const dk=o=>dirty(new T.MeshStandardMaterial({color:'#121316',roughness:.62,metalness:.25,...o}),U,dustColor);
  const mats={S:pm({map:side}),P:pm({map:top}),K:dk(),In:dk({color:'#0b0c0e',roughness:.75}),C:dirty(new T.MeshStandardMaterial({color:'#e8ebee',metalness:1,roughness:.13}),{d:{get value(){return U.d.value*.5}}},dustColor),
    GL:new T.MeshPhysicalMaterial({color:'#1a2228',metalness:0,roughness:.05,transparent:true,opacity:.42,side:T.DoubleSide,envMapIntensity:1.6,depthWrite:false}),
    L:new T.MeshStandardMaterial({color:'#f4f1e2',roughness:.12,metalness:.1,emissive:'#fff2cc',emissiveIntensity:2.2}),Rd:new T.MeshStandardMaterial({color:'#a30f12',roughness:.2,emissive:'#ff1408',emissiveIntensity:.25})};
  const body=new T.Group();for(const k in G){const m=new T.Mesh(G[k],mats[k]);m.castShadow=k!=='GL'&&k!=='L'&&k!=='Rd';m.receiveShadow=true;body.add(m)}
  // piloto
  const suit=new T.Mesh(merge([new T.CapsuleGeometry(.17,.3,4,10).translate(-.22,1.0,-.36)]),new T.MeshStandardMaterial({color:spec.mine?'#c8242a':'#30343c',roughness:.8})),hel=new T.Mesh(new T.SphereGeometry(.16,20,16).translate(-.17,1.28,-.36),new T.MeshPhysicalMaterial({color:spec.mine?'#f4f6f8':spec.color,roughness:.25,clearcoat:1})),vis=new T.Mesh(new T.SphereGeometry(.163,20,8,Math.PI-.95,1.9,1.15,.6).translate(-.165,1.28,-.36),new T.MeshStandardMaterial({color:'#08090b',roughness:.08}));body.add(suit,hel,vis);
  let tape=null;if(spec.tape){tape=new T.Mesh(shared.tape,dirty(new T.MeshStandardMaterial({color:'#141416',roughness:.36,metalness:0,side:T.DoubleSide,bumpMap:noiseTex(),bumpScale:.8}),U,dustColor));tape.castShadow=tape.receiveShadow=true;body.add(tape)}
  root.add(body);
  // rodas, eixos, amortecedores
  const rub=dirty(new T.MeshStandardMaterial({color:'#17181a',roughness:.86,metalness:0,bumpMap:shared.wall,bumpScale:3}),{d:{get value(){return Math.min(1,U.d.value*1.1)}}},dustColor),rimM=dirty(new T.MeshPhysicalMaterial({color:spec.rim,roughness:.38,metalness:0,clearcoat:.4,side:T.DoubleSide}),{d:{get value(){return U.d.value*.7}}},dustColor);
  const wheels=[],axles=[],shocks=[];
  for(let a=0;a<2;a++){const X=a?-AXLE:AXLE,ag=new T.Group(),g=new GB();g.tube([0,0,-TRACK+.32],[0,0,TRACK-.32],.085,10);const sp=new T.SphereGeometry(.23,16,12);sp.scale(1.05,1,.85);g.add(sp);g.cyl(a?.25:-.25,0,0,.11,.15,.3,'x',12);g.box(0,.12,0,.12,.06,1.5);for(const s of[-1,1]){g.box(0,.02,s*.72,.82,.08,.13);g.cyl(0,0,s*(TRACK-.40),.17,.17,.12,'z',14)}
    // braços de suspensão
    for(const s of[-1,1]){g.tube([0,-.12,s*.62],[(a?1:-1)*1.05,.12,s*.42],.036);g.tube([0,.14,s*.35],[(a?1:-1)*1.0,.38,s*.38],.036)}
    const am=new T.Mesh(g.done(),mats.K);am.castShadow=true;ag.add(am);ag.position.set(X,-.6,0);root.add(ag);axles.push(ag);
    for(const s of[-1,1]){const k=new T.Group(),sn=new T.Group(),t=new T.Mesh(shared.tire,rub),r=new T.Mesh(shared.rim,rimM);if(s<0)r.rotation.y=Math.PI;t.castShadow=t.receiveShadow=true;r.castShadow=r.receiveShadow=true;sn.add(t,r);k.add(sn);k.position.set(0,0,s*TRACK);ag.add(k);wheels.push({steer:k,spin:sn});
      const q=new T.Mesh(shared.shock,mats.K);q.castShadow=true;root.add(q);shocks.push(q)}}
  // Brilho de faróis e lanternas (a luz de verdade fica em main.js, só no carro do jogador)
  const hg=new T.BufferGeometry();hg.setAttribute('position',new T.Float32BufferAttribute([2.72,.455,.755,2.72,.455,-.755,-2.68,.45,.875,-2.68,.45,-.875],3));hg.setAttribute('d',new T.Float32BufferAttribute([1,1,-1,-1],1));
  const halo=new T.Points(hg,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{fr:{value:0},h:{value:innerHeight}},vertexShader:'attribute float d;uniform float fr,h;varying vec3 c;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*vec3(d,0.,0.));float f=smoothstep(.05,.9,dot(n,normalize(-p.xyz)));c=(d>0.?vec3(1.5,1.35,1.05):vec3(1.3,.07,.03)*(.25+fr))*f;gl_PointSize=min(h*.5,(d>0.?1.5:.95)*h/-p.z);p.xyz+=normalize(-p.xyz)*.35;gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*pow(max(0.,1.-r),3.),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));halo.renderOrder=6;root.add(halo);
  return {root,body,wheels,axles,shocks,tape,dirt:U.d,mats,
    pose(t){ // t: física
      root.position.copy(t.p);root.quaternion.copy(t.q);root.translateY(.32);
      for(let a=0;a<2;a++){const l=t.w[a*2],r=t.w[a*2+1],yl=-l.L+t.anchorY-.32,yr=-r.L+t.anchorY-.32,ag=axles[a];ag.position.y=(yl+yr)/2;ag.rotation.x=-Math.atan2(yr-yl,2*TRACK);
        [l,r].forEach((w,s)=>{const W=wheels[a*2+s];W.steer.rotation.y=-w.steer;W.spin.rotation.z=-w.rot;const k=shocks[a*2+s],y=lerp(ag.position.y,s?yr:yl,.6)+.05;k.position.set(ag.position.x,y,(s?1:-1)*.72);k.scale.y=Math.max(.15,.10-y)})}
      mats.Rd.emissiveIntensity=t.braking?5:.5;halo.material.uniforms.fr.value=t.braking?1.2:0;halo.material.uniforms.h.value=innerHeight*Math.min(2,devicePixelRatio||1)*.75},
    dispose(){const fica=new Set([shared.tire,shared.rim,shared.shock,shared.tape,...Object.values(G)]);root.traverse(o=>{if(o.geometry&&!fica.has(o.geometry))o.geometry.dispose()});halo.material.dispose();side.dispose();top.dispose();for(const k in mats)mats[k].dispose();rub.dispose();rimM.dispose()}};
}
