// ─────────────────────────────────────────────────────────────
//  Avenida Molhada: circuito urbano 100% procedural.
//  Céu com nuvens, asfalto que reflete a cena, guard-rails,
//  prédios, postes, placas e árvores de calçada.
// ─────────────────────────────────────────────────────────────
import * as T from 'three';
import {rng,merge,noiseTex,lerp} from './util.js';
import {asfalto,concreto,zebra,fachada,lojas,placa,outdoor,velocidade,brilho} from './procedural.js';

// ── Céu: desenhado uma vez numa textura e usado como fundo e como luz ──
export function ceuProcedural(renderer,sol){
  const rt=new T.WebGLRenderTarget(2048,1024,{type:T.HalfFloatType,depthBuffer:false}),t=rt.texture;t.mapping=T.EquirectangularReflectionMapping;t.wrapS=T.RepeatWrapping;
  const m=new T.ShaderMaterial({depthTest:false,uniforms:{s:{value:sol}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`varying vec2 u;uniform vec3 s;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<6;i++){v+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return v;}
    void main(){float a=(u.x-.5)*6.2831853,e=(u.y-.5)*3.14159265;vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));float y=max(d.y,0.),sd=max(dot(d,s),0.);
     vec3 c=mix(vec3(.98,.66,.42),vec3(.42,.56,.78),smoothstep(0.,.22,y));c=mix(c,vec3(.10,.22,.48),smoothstep(.12,.85,y));
     c+=vec3(1.,.55,.22)*pow(sd,6.)*.55*(1.-smoothstep(0.,.55,y))+vec3(1.,.78,.5)*pow(sd,48.)*.9;
     vec2 p=d.xz/(d.y+.16)*1.25;float q=fbm(p+3.),k=smoothstep(.46,.74,q+.05)*smoothstep(.015,.15,d.y);float lit=clamp((q-fbm(p+3.+normalize(s.xz)*.22))*3.2+.5,0.,1.);
     vec3 nu=mix(vec3(.33,.36,.47),vec3(1.35,1.02,.76),lit);nu+=vec3(1.4,.8,.4)*pow(sd,9.)*(1.-k*.5);c=mix(c,nu,k*.88);
     float ci=smoothstep(.45,.8,fbm(vec2(p.x*.5,p.y*2.4)+20.))*.32*smoothstep(.1,.35,d.y);c=mix(c,vec3(1.1,.95,.88),ci*(1.-k));
     c+=vec3(30.,22.,13.)*smoothstep(.99955,.9998,dot(d,s))*(1.-k*.8);
     c=mix(vec3(.17,.155,.15),c,smoothstep(-.02,.004,d.y));gl_FragColor=vec4(c,1.);}`});
  const q=new T.Mesh(new T.PlaneGeometry(2,2),m);q.frustumCulled=false;const cena=new T.Scene();cena.add(q);const antes=renderer.getRenderTarget();renderer.setRenderTarget(rt);renderer.render(cena,new T.Camera());renderer.setRenderTarget(antes);m.dispose();q.geometry.dispose();return rt}
export function domoCeu(rt,def){const m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{t:{value:rt.texture},f:{value:new T.Color(def.fog[0])}},vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader:'varying vec3 d;uniform sampler2D t;uniform vec3 f;void main(){vec3 q=normalize(d);vec3 c=textureLod(t,vec2(atan(q.z,q.x)/6.2831853+.5,asin(q.y)/3.14159265+.5),0.).rgb;c=mix(f,c,smoothstep(-.01,.09,q.y));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}),s=new T.Mesh(new T.SphereGeometry(10,48,32),m);s.frustumCulled=false;s.renderOrder=-10;return s}

// ── Espelho do asfalto molhado: desenha a cena vista por baixo do plano y=0 ──
export class Espelho{
  constructor(){this.rt=new T.WebGLRenderTarget(8,8,{type:T.HalfFloatType});this.cam=new T.PerspectiveCamera();this.m=new T.Matrix4();this.esconder=[];this.liga={value:1};this.uni={value:this.m};this.tex={value:this.rt.texture};this.n=0}
  tamanho(w,h){this.rt.setSize(Math.max(8,w|0),Math.max(8,h|0))}
  desenhar(r,cena,cam,a_cada=1){if(this.n++%a_cada)return;cam.updateMatrixWorld();const c=this.cam,p=cam.position,d=cam.getWorldDirection(new T.Vector3()),u=new T.Vector3(0,1,0).applyQuaternion(cam.quaternion);
    if(p.y<.05)return;c.position.set(p.x,-p.y,p.z);c.up.set(u.x,-u.y,u.z).negate();c.lookAt(p.x+d.x,-p.y-d.y,p.z+d.z);c.near=cam.near;c.far=cam.far;c.updateMatrixWorld();c.projectionMatrix.copy(cam.projectionMatrix);c.projectionMatrix.elements[9]*=-1;c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.m.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const v=this.esconder.map(o=>o.visible),s=r.shadowMap.autoUpdate,alvo=r.getRenderTarget();this.esconder.forEach(o=>o.visible=false);r.shadowMap.autoUpdate=false;r.setRenderTarget(this.rt);r.clear();r.render(cena,c);r.setRenderTarget(alvo);r.shadowMap.autoUpdate=s;this.esconder.forEach((o,i)=>o.visible=v[i])}
}

// Perfil transversal varrido ao longo do circuito: pontos [lateral, altura, u]
function varrer(W,perfil,{v=1,alt=0,passo=1,segue=false}={}){const n=perfil.length,L=Math.floor(W.M/passo),p=[],u=[],I=[];
  for(let k=0;k<=L;k++){const i=(k*passo)%W.M,s=W.S[k===L?0:i];for(const[l,y,U]of perfil){const x=s.x-s.tz*l,z=s.z+s.tx*l;p.push(x,(segue?W.h(x,z):0)+y+alt,z);u.push(U,k/L*v)}}
  for(let k=0;k<L;k++)for(let j=0;j<n-1;j++){const a=k*n+j,b=a+1,c=a+n,d=c+1;I.push(a,b,c,b,d,c)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(I);g.computeVertexNormals();
  // emenda: a primeira e a última seção usam a mesma normal
  const N=g.attributes.normal;for(let j=0;j<n;j++){const o=L*n+j,x=N.getX(j)+N.getX(o),y=N.getY(j)+N.getY(o),z=N.getZ(j)+N.getZ(o),l=Math.hypot(x,y,z)||1;N.setXYZ(j,x/l,y/l,z/l);N.setXYZ(o,x/l,y/l,z/l)}return g}

export function montarCidade(W){
  const {scene,hw,M,S,def}=W,r=rng(def.seed),som=m=>{m.castShadow=m.receiveShadow=true;scene.add(m);return m},V=(x,y,z)=>new T.Vector3(x,y,z);
  const espelho=W.espelho=new Espelho();
  // ── Rua ──
  const a=asfalto(hw*2),nv=Math.round(W.len/16),perfil=[];for(let i=0;i<=20;i++)perfil.push([lerp(-hw,hw,i/20),0,i/20]);
  const nP=W.nPostes=2*Math.round(W.len/52),rua=new T.MeshStandardMaterial({map:a.cor,normalMap:a.normal,normalScale:new T.Vector2(.9,.9),roughness:.92,metalness:0});
  rua.onBeforeCompile=s=>{Object.assign(s.uniforms,{nz:{value:noiseTex()},rf:espelho.tex,rm:espelho.uni,lig:espelho.liga,tr:W.terrU.tr,hw:{value:hw},nP:{value:nP},nV:{value:nv},luz:{value:def.postes||0}});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;varying vec4 vR;varying vec2 vU;uniform mat4 rm;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;vU=uv;vR=rm*vec4(position.x,0.,position.z,1.);');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vW;varying vec4 vR;varying vec2 vU;uniform sampler2D nz,rf;uniform vec4 tr[4];uniform float hw,nP,nV,luz,lig;float gP,gF,gO;`)
    .replace('#include <map_fragment>',`#include <map_fragment>
      {vec4 a=texture2D(nz,vW.xz*.011),b=texture2D(nz,vW.xz*.052);gF=1.-smoothstep(.03,.16,vW.y);
       // poças: juntam perto do meio-fio e nas trilhas; umidade no resto
       float la=abs(vU.x-.5)*2.;gP=smoothstep(.53,.68,a.r*.58+b.g*.42+.10*smoothstep(.8,1.,la))*gF;
       diffuseColor.rgb*=.80+.35*b.b;diffuseColor.rgb*=mix(.62,.36,gP);
       // rampas ganham faixas de aviso
       float rp=smoothstep(.25,.5,vW.y),li=step(.5,fract(vU.x*8.+vU.y*8.));diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.03),vec3(.75,.42,.02),li)*(.6+.5*b.r),rp*step(.86,la)*.9);
       gO=1.;for(int i=0;i<4;i++)gO*=1.-tr[i].z*.55*(1.-smoothstep(.6,2.9,length(vW.xz-tr[i].xy)));diffuseColor.rgb*=gO;}`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(.88,.42,gF),.05,gP);')
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,.96*gP));')
    .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=gO;reflectedLight.indirectSpecular*=gO*(1.-.85*gF*lig);')
    .replace('#include <opaque_fragment>',`{ // luz dos postes no chão
       float q=vU.y/nV*nP,ix=floor(q),l=(fract(q)-.5)*(${(W.len).toFixed(1)}/nP),sd=mod(ix,2.)<.5?1.:-1.,dl=(vU.x-.5)*2.*hw-sd*(hw-1.8);float po=exp(-(l*l*.022+dl*dl*.03));outgoingLight+=diffuseColor.rgb*vec3(1.,.72,.42)*po*luz;
       // reflexo da cena, borrado conforme a água
       vec3 vv=normalize(vViewPosition);float fr=.035+.965*pow(1.-clamp(dot(vv,nonPerturbedNormal),0.,1.),4.5);vec2 du=(normal-nonPerturbedNormal).xy*mix(.05,.012,gP);vec2 c=vR.xy/vR.w+du;float bl=mix(.020,.0012,gP);
       vec3 R=texture2D(rf,c).rgb*.32+(texture2D(rf,c+vec2(0.,bl)).rgb+texture2D(rf,c-vec2(0.,bl)).rgb)*.22+(texture2D(rf,c+vec2(bl*.35,bl*2.1)).rgb+texture2D(rf,c-vec2(bl*.35,bl*2.1)).rgb)*.12;
       float k=clamp(fr*1.15+.10*gP,0.,1.)*mix(.46,1.,gP)*gF*lig;outgoingLight=mix(outgoingLight,min(R,vec3(9.)),k);}
      #include <opaque_fragment>`)};
  const pista=new T.Mesh(varrer(W,perfil,{v:nv,alt:.03,segue:true}),rua);pista.receiveShadow=true;scene.add(pista);
  // ── Meio-fio e calçada ──
  const [cc,cn]=concreto(),calc=new T.MeshStandardMaterial({map:cc,normalMap:cn,roughness:.78}),zb=new T.MeshStandardMaterial({map:zebra(),roughness:.55}),lados=[];
  for(const s of[-1,1]){const q=p=>s>0?p:p.map(([l,y,u])=>[-l,y,u]).reverse();const c=varrer(W,q([[hw+.45,.15,0],[hw+3.7,.17,.8],[hw+3.72,-.5,1]]),{v:Math.round(W.len/4)}),z=varrer(W,q([[hw-.02,.03,0],[hw+.06,.13,.3],[hw+.46,.16,1]]),{v:Math.round(W.len/2)});const u=z.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getY(i),u.getX(i));lados.push([c,z])}
  const cal=new T.Mesh(merge(lados.map(l=>l[0])),calc),me=new T.Mesh(merge(lados.map(l=>l[1])),zb);cal.receiveShadow=me.receiveShadow=true;scene.add(cal,me);
  espelho.esconder.push(pista,cal,me,...W.chunks);if(W.anel)espelho.esconder.push(W.anel);
  // ── Guard-rails: lâmina em W + mourões ──
  const rl=hw+.95,aco=new T.MeshStandardMaterial({color:'#b4b9be',metalness:.9,roughness:.34,side:T.DoubleSide}),lam=[[0,.98],[.07,.93],[.07,.86],[-.01,.80],[.07,.74],[.07,.67],[0,.62]];
  som(new T.Mesh(merge([-1,1].map(s=>varrer(W,lam.map(([l,y],i)=>[s*(rl-l),y,i/6]),{passo:2}))),aco));
  const pg=new T.BoxGeometry(.11,1.0,.14);pg.translate(0,.5,0);const nm=Math.floor(M/4)*2,mo=new T.InstancedMesh(pg,aco,nm),m4=new T.Matrix4();for(let i=0;i<nm;i++){const s=S[(i>>1)*4],d=(i%2?1:-1)*(rl+.09);m4.makeRotationY(Math.atan2(-s.tz,s.tx));m4.setPosition(s.x-s.tz*d,0,s.z+s.tx*d);mo.setMatrixAt(i,m4)}som(mo).frustumCulled=false;
  // refletores vermelhos nos mourões
  const og=new T.BoxGeometry(.04,.12,.10);og.translate(0,1.04,0);const ol=new T.InstancedMesh(og,new T.MeshStandardMaterial({color:'#ff8a20',emissive:'#ff5a10',emissiveIntensity:1.2}),nm>>1);for(let i=0;i<nm>>1;i++){mo.getMatrixAt(i*2+(i&1),m4);ol.setMatrixAt(i,m4)}ol.frustumCulled=false;scene.add(ol);
  // ── Postes (instanciados) ──
  const tubo=(a,b,R1,R2=R1)=>{const v=b.clone().sub(a),g=new T.CylinderGeometry(R2,R1,v.length(),8);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),v.clone().normalize()));g.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);return g};
  const cab=new T.BoxGeometry(.36,.13,.95);cab.translate(0,8.62,3.5);const base=new T.CylinderGeometry(.2,.26,.7,8);base.translate(0,.35,0);
  const gp=merge([base,tubo(V(0,0,0),V(0,7.6,0),.12,.08),tubo(V(0,7.55,0),V(0,8.5,1.1),.07),tubo(V(0,8.48,1.05),V(0,8.66,3.3),.06),cab]),gl=new T.BoxGeometry(.28,.05,.8);gl.translate(0,8.54,3.5);
  const pm=new T.InstancedMesh(gp,new T.MeshStandardMaterial({color:'#3c4146',metalness:.7,roughness:.45}),nP),lm=new T.InstancedMesh(gl,new T.MeshBasicMaterial({color:new T.Color(7,4.9,2.7)}),nP),halo=[];
  for(let i=0;i<nP;i++){const s=S[Math.round((i+.5)/nP*M)%M],sd=i%2?-1:1,d=sd*(hw+1.8),x=s.x-s.tz*d,z=s.z+s.tx*d;m4.makeRotationY(Math.atan2(s.tz*sd,-s.tx*sd));m4.setPosition(x,.15,z);pm.setMatrixAt(i,m4);lm.setMatrixAt(i,m4);halo.push(...V(0,8.45,3.5).applyMatrix4(m4).toArray())}
  som(pm).frustumCulled=false;lm.frustumCulled=false;scene.add(lm);const hg=new T.BufferGeometry();hg.setAttribute('position',new T.Float32BufferAttribute(halo,3));const bt=W.brilho=brilho(),hp=new T.Points(hg,new T.PointsMaterial({map:bt,size:5.2,color:new T.Color(1.25,.86,.48),transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false}));scene.add(hp);
  // ── Prédios: poucas malhas grandes, uma por fachada ──
  const livre=(x,z,R)=>{let b=1e9;for(let i=0;i<M;i+=3){const p=S[i],d=(p.x-x)**2+(p.z-z)**2;if(d<b)b=d}return Math.sqrt(b)>hw+4.6+R},fac=[[],[],[],[]],loja=[],teto=[],topo=[];
  const paredes=(dst,x,z,w,d,y0,y1,eu,ev,ou=0)=>{for(let k=0;k<4;k++){const L=k%2?d:w,g=new T.PlaneGeometry(L,y1-y0),u=g.attributes.uv;for(let i=0;i<4;i++)u.setXY(i,u.getX(i)*L/eu+ou,ev?u.getY(i)*(y1-y0)/ev:u.getY(i));g.translate(0,(y0+y1)/2,(k%2?w:d)/2);g.rotateY(k*Math.PI/2);g.translate(x,0,z);dst.push(g)}};
  const caixa=(dst,x,y,z,a,b,c)=>{const g=new T.BoxGeometry(a,b,c);g.translate(x,y,z);dst.push(g)},vagas=[];
  const predio=(x,z,w,d,h,t)=>{paredes(loja,x,z,w+.3,d+.3,0,4.5,32,0,(r()*8|0)/8);caixa(teto,x,4.6,z,w+1.1,.22,d+1.1);const ou=(r()*8|0)/8;let W0=w,D0=d,y=4.5;const deg=h>34&&r()<.6?2:1;for(let k=0;k<deg;k++){const y1=k===deg-1?h:y+Math.round((h-y)*.62/3.5)*3.5;paredes(fac[t],x,z,W0,D0,y,y1,28,28,ou);caixa(teto,x,y1+.25,z,W0+.35,.75,D0+.35);y=y1;W0=Math.max(10.5,W0-7);D0=Math.max(10.5,D0-7)}
    for(let k=0;k<3;k++)caixa(topo,x+(r()-.5)*W0*.4,y+1.4,z+(r()-.5)*D0*.4,1.4+r()*2.6,1.2+r()*1.6,1.4+r()*2.2);if(r()<.35)topo.push(tubo(V(x,y,z),V(x,y+9+r()*8,z),.09,.03))};
  for(let gx=-182;gx<=182;gx+=26)for(let gz=-182;gz<=182;gz+=26){const x=gx+(r()-.5)*5,z=gz+(r()-.5)*5,w=3.5*(4+(r()*2|0)),d=3.5*(4+(r()*2|0));if(!livre(x,z,Math.hypot(w,d)/2)){vagas.push([x,z]);continue}if(r()<.10)continue;predio(x,z,w,d,4.5+3.5*(2+Math.floor(r()*r()*9+r()*3)),r()*4|0)}
  // linha do horizonte: torres mais altas ao redor
  for(let i=0;i<130;i++){const t=i/130*6.283+r()*.03,R=232+r()*230,w=3.5*(5+(r()*4|0));predio(Math.cos(t)*R,Math.sin(t)*R,w,w,4.5+3.5*(5+Math.floor(r()*r()*24)),r()<.4?2:r()*4|0)}
  fac.forEach((l,i)=>{const f=fachada(i),c=new T.MeshStandardMaterial({map:f.map,emissiveMap:f.emissiveMap,emissive:'#fff',emissiveIntensity:1.5,roughnessMap:f.roughnessMap,metalnessMap:f.roughnessMap,roughness:1,metalness:1});som(new T.Mesh(merge(l),c))});
  const lj=lojas();som(new T.Mesh(merge(loja),new T.MeshStandardMaterial({map:lj.map,emissiveMap:lj.emissiveMap,emissive:'#fff',emissiveIntensity:1.25,roughness:.5})));
  som(new T.Mesh(merge(teto),new T.MeshStandardMaterial({color:'#6b6964',roughness:.9})));som(new T.Mesh(merge(topo),new T.MeshStandardMaterial({color:'#83888c',roughness:.55,metalness:.4})));
  // ── Placas: pórticos, outdoors e limite de velocidade ──
  const ferro=new T.MeshStandardMaterial({color:'#7d848a',metalness:.75,roughness:.42}),traz=new T.MeshStandardMaterial({color:'#5a5f64',roughness:.7,metalness:.4}),lugar=(i,l)=>{const s=S[((i%M)+M)%M],g=new T.Group();g.position.set(s.x-s.tz*l,0,s.z+s.tx*l);g.rotation.y=Math.atan2(-s.tz,s.tx)-Math.PI/2;scene.add(g);return g};
  const face=(g,t,w,h,x,y,e=.35)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map:t,emissiveMap:t,emissive:'#fff',emissiveIntensity:e,roughness:.45})),b=new T.Mesh(new T.BoxGeometry(w+.1,h+.1,.12),traz);m.position.set(x,y,.09);b.position.set(x,y,0);b.castShadow=true;g.add(m,b)};
  for(const[t,L]of[[.16,[['CENTRO',0],['ARENA',-1.57]]],[.47,[['PRAIA',0],['OFICINA',1.57]]],[.93,[['LARGADA',0]]]]){const g=lugar(Math.round(t*M),0),q=hw+2.1,b=[tubo(V(-q,0,0),V(-q,8.4,0),.16),tubo(V(q,0,0),V(q,8.4,0),.16),tubo(V(-q,8.3,0),V(q,8.3,0),.09),tubo(V(-q,7.3,0),V(q,7.3,0),.09)];for(let x=-q;x<q-.6;x+=1.2)b.push(tubo(V(x,7.3,0),V(x+1.2,8.3,0),.04));const f=new T.Mesh(merge(b),ferro);f.castShadow=true;f.position.z=-.2;g.add(f);face(g,placa(L),6.4,2,hw*.42,7.8);face(g,placa([['PISTA MOLHADA',0]]),4.6,1.44,-hw*.45,7.8)}
  [[.05,'BIGFOOT','PISA FUNDO!','#0d3c8c','#2f7be0'],[.30,'4x4x4','PNEUS GIGANTES','#7c1410','#e0621c'],[.58,'BIGFOOT','HOJE NA ARENA','#152c54','#7a2f8e'],[.76,'TURBO','GASOLINA DE CAMPEÃO','#0c4a34','#29a06a']].forEach(([t,a,b,c,d],i)=>{const k=Math.round(t*M),s=k%2?1:-1,g=lugar(k,s*(hw+4.4));g.rotation.y+=s*-.35;const f=new T.Mesh(merge([tubo(V(-3,0,-.3),V(-3,5,-.3),.17),tubo(V(3,0,-.3),V(3,5,-.3),.17)]),ferro);f.castShadow=true;g.add(f);face(g,outdoor(a,b,c,d),9,4.5,0,7,.75)});
  for(const t of[.12,.4,.7]){const g=lugar(Math.round(t*M),hw+2);const f=new T.Mesh(tubo(V(0,0,0),V(0,3,0),.05),ferro);g.add(f);const m=new T.Mesh(new T.CircleGeometry(.5,28),new T.MeshStandardMaterial({map:velocidade(t===.4?'80':'60'),roughness:.4}));m.position.set(0,2.9,.08);g.add(m)}
  // ── Árvores: uma a cada ~17 m de calçada, e praças onde não coube prédio ──
  W.locais=[];for(let i=8;i<M;i+=17)for(const s of[-1,1]){if(r()<.18)continue;const q=S[i],d=s*(hw+5.6),x=q.x-q.tz*d,z=q.z+q.tx*d;if(W.free(x,z,4.6))W.locais.push([x,z])}
  for(const[x,z]of vagas)if(livre(x,z,2)&&r()<.75)W.locais.push([x,z]);
}
// Batida no guard-rail: devolve quanto o ponto passou do limite e a direção de volta
export function grade(W,b,x,z,raio){b.ri=W.nearest(x,z,b.ri??-1,16);const s=W.S[b.ri],lat=-(x-s.x)*s.tz+(z-s.z)*s.tx,lim=W.hw+.9-raio,p=Math.abs(lat)-lim;return p>0?{p,nx:s.tz*Math.sign(lat),nz:-s.tx*Math.sign(lat)}:null}
