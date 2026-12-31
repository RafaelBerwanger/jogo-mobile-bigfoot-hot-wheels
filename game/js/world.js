import * as T from 'three';
import {ceuProcedural,domoCeu,montarCidade} from './cidade.js';
import {grama,concreto} from './procedural.js';
import {clamp,lerp,smooth,rng,noise2,tex,bytes,image,canvasTex,noiseTex,merge,disposeTree} from './util.js';

export const SIZE=400,N=512,CELL=SIZE/N,W1=N+1;
const HALF=SIZE/2;

// ── Pré-carrega o céu e a luz da pista ────────────────────────
async function loadEnv(renderer,def){
  const im=await image(`env_${def.sky}.png`),W=256,H=128,c=document.createElement('canvas');c.width=W;c.height=H;
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);const px=x.getImageData(0,0,W,H).data,d=new Float32Array(W*H*4);
  for(let i=0;i<W*H;i++){const row=H-1-(i/W|0),col=i%W,o=(row*W+col)*4;
    for(let k=0;k<3;k++){const e=Math.pow(px[i*4+k]/255,2.2);d[o+k]=e/Math.max(1-e,.004)}d[o+3]=1}
  if(def.arena){ // refletores do estádio pintados no mapa de luz
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){const o=(j*W+i)*4,el=(j+.5)/H*180-90,az=i/W*360;let r=.035,g=.04,b=.055;
      if(el>-6&&el<17){const n=.5+.5*Math.sin(i*2.7+j*5);r=.10+.08*n;g=.09+.07*n;b=.09+.08*n}
      if(el<=-6){r=.13;g=.10;b=.075}
      for(let k=0;k<8;k++){const da=Math.abs(((az-k*45-22+540)%360)-180),de=Math.abs(el-31);if(da<7&&de<4){r+=15;g+=16;b+=18}else{const q=Math.exp(-(da*da+de*de*2)/240);r+=q*.55;g+=q*.6;b+=q*.75}}
      d[o]=r;d[o+1]=g;d[o+2]=b}}
  const t=new T.DataTexture(d,W,H,T.RGBAFormat,T.FloatType);t.mapping=T.EquirectangularReflectionMapping;t.minFilter=t.magFilter=T.LinearFilter;t.wrapS=T.RepeatWrapping;t.needsUpdate=true;
  const pm=new T.PMREMGenerator(renderer),rt=pm.fromEquirectangular(t);pm.dispose();t.dispose();return rt;
}

const SUN={day:[.6724,.5568,.4876],sunset:[.5044,.0445,.8623],winter:[.7825,.1996,.5897],night:[.5427,.4,-.8398]};

export class World{
  constructor(def,renderer,q){this.def=def;this.renderer=renderer;this.q=q;this.scene=new T.Scene();this.time={value:0};this.rand=rng(def.seed);this.cars=[];this.props=[];this.solids=[];this.hash=new Map()}

  async build(progress){
    const {def,scene}=this,step=async(p,f)=>{await f();progress(p);await new Promise(r=>setTimeout(r))};
    this.noise=noise2(def.seed);
    await step(.12,()=>this.makeTrack());
    await step(.3,()=>this.makeHeights());
    await step(.42,async()=>{this.direcaoSol();if(def.cidade){this.ceuRT=ceuProcedural(this.renderer,this.sunDir);const pm=new T.PMREMGenerator(this.renderer);this.envRT=pm.fromEquirectangular(this.ceuRT.texture);pm.dispose()}else this.envRT=await loadEnv(this.renderer,def);scene.environment=this.envRT.texture;scene.environmentIntensity=def.env;
      scene.fog=new T.FogExp2(def.fog[0],def.fog[1]);if(def.cidade)scene.add(this.domo=domoCeu(this.ceuRT,def));else await this.makeSky();this.makeLights()});
    await step(.62,()=>this.makeTerrain());
    await step(.7,()=>{this.makeCrushCars();if(def.cidade)montarCidade(this)});
    await step(.85,async()=>{if(def.trees.n)await this.makeTrees();if(def.rocks)await this.makeRocks();if(def.grass.n)this.makeGrass()});
    await step(.95,()=>{if(def.arena)this.makeStadium();this.makeDecor();this.makeProps();if(def.cidade)this.refletirCena()});
  }

  // ── Traçado ────────────────────────────────────────────────
  makeTrack(){
    const {def}=this,curve=new T.CatmullRomCurve3(def.pts.map(p=>new T.Vector3(p[0],0,p[1])),true,'centripetal');
    this.len=curve.getLength();const M=this.M=Math.round(this.len),P=curve.getSpacedPoints(M).slice(0,M);
    this.ds=this.len/M;const hw=this.hw=def.width/2;
    this.S=P.map((p,i)=>{const a=P[(i+M-1)%M],b=P[(i+1)%M],l=Math.hypot(b.x-a.x,b.z-a.z);return{x:p.x,z:p.z,tx:(b.x-a.x)/l,tz:(b.z-a.z)/l,y:0,k:0,f:0}});
    for(let i=0;i<M;i++){const a=this.S[(i+M-5)%M],b=this.S[(i+5)%M];this.S[i].k=(a.tx*b.tz-a.tz*b.tx)/(10*this.ds)} // curvatura (+ = direita)
    const raw=this.S.map(s=>this.base(s.x,s.z)),R=26;
    for(let i=0;i<M;i++){let s=0,w=0;for(let j=-R;j<=R;j++){const g=Math.exp(-j*j/260);s+=raw[(i+j+M)%M]*g;w+=g}this.S[i].y=s/w}
    this.features=def.features.map(f=>this.feature(f,f.t*this.len));
  }
  feature(f,s0){ // devolve {len, prof(ds)} e agenda os carros velhos
    const h=f.h,r={k:f.k,s0,h};
    if(f.k==='whoops'){r.len=f.n*7.5;r.prof=s=>h*.5*(1-Math.cos(s/7.5*Math.PI*2))}
    else if(f.k==='table'){const a=h*3.7,t=7,b=h*4.6;r.len=a+t+b;r.prof=s=>s<a?h*Math.pow(s/a,1.25):s<a+t?h:h*smooth(0,1,1-(s-a-t)/b)}
    else{const a=h*3.6,g=1.3,c=f.n*2.15+1.2,u=2.6,b=h*4.4,h2=h*.72;r.len=a+g+c+u+b;r.cars=[a+g+.6,f.n];
      r.prof=s=>s<a?h*Math.pow(s/a,1.25):s<a+g?h*(1-(s-a)/g):s<a+g+c?0:s<a+g+c+u?h2*smooth(0,1,(s-a-g-c)/u):h2*smooth(0,1,1-(s-a-g-c-u)/b)}
    return r;
  }
  featAt(s){for(const f of this.features){let d=s-f.s0;if(d<0)d+=this.len;if(d<f.len)return f.prof(d)}return 0}
  base(x,z){
    const d=this.def,r=d.relief,n=this.noise,R=Math.hypot(x,z);
    if(d.cidade)return 0;if(d.arena)return n(x*.09,z*.09)*.12;
    let h=n.fbm(x*r.f,z*r.f,4)*r.a*2;
    const m=smooth(150,620,R);
    if(r.mesa){const q=n.fbm(x*.0062+9,z*.0062,4),t=smooth(.10,.2,q)*13+smooth(.3,.38,q)*16;h=h*.6+t;if(m>0){const v=n.fbm(x*.0035,z*.0035+4,4);h+=(smooth(-.05,.06,v)*.5+smooth(.14,.22,v)*.5)*r.mount*smooth(165,330,R)+m*20}}
    else h+=m*r.mount*(.75+n.fbm(x*.004+3,z*.004,4)*1.9)+smooth(300,1000,R)*r.mount*.8*Math.abs(n.fbm(x*.0021,z*.0021,4))*2;
    return h;
  }
  makeHeights(){
    const H=this.H=new Float32Array(W1*W1),D=this.D=new Float32Array(W1*W1).fill(99),SI=this.SI=new Int16Array(W1*W1).fill(-1),Ds=new Float32Array(W1*W1).fill(99),{S,M,hw,def}=this;
    const rad=hw+20,rc=Math.ceil(rad/CELL);
    for(let k=0;k<M;k++){const p=S[k],ci=Math.round((p.x+HALF)/CELL),cj=Math.round((p.z+HALF)/CELL);
      for(let j=Math.max(0,cj-rc);j<=Math.min(N,cj+rc);j++)for(let i=Math.max(0,ci-rc);i<=Math.min(N,ci+rc);i++){
        const dx=i*CELL-HALF-p.x,dz=j*CELL-HALF-p.z,d2=dx*dx+dz*dz,o=j*W1+i;if(d2<Ds[o]*Ds[o]){Ds[o]=Math.sqrt(d2);SI[o]=k}}}
    const plano=def.cidade?0:1,berm=def.arena?.25:.55*plano;
    for(let j=0;j<W1;j++)for(let i=0;i<W1;i++){const o=j*W1+i,x=i*CELL-HALF,z=j*CELL-HALF;let h=this.base(x,z);const k=SI[o];
      if(k>=0){const p=S[k],dx=x-p.x,dz=z-p.z,along=dx*p.tx+dz*p.tz,lat=-dx*p.tz+dz*p.tx; // lat + = direita
        D[o]=lat;const a=Math.abs(lat),s=k*this.ds+along,q=along>0?S[(k+1)%M]:S[(k+M-1)%M],t=Math.min(1,Math.abs(along)/this.ds);
        let y=lerp(p.y,q.y,t);const kk=lerp(p.k,q.k,t),bank=clamp(-kk*5.5,-.16,.16)*plano;
        y+=bank*clamp(lat,-hw,hw);
        y+=this.featAt(((s%this.len)+this.len)%this.len)*(1-smooth(hw*.74,hw*.74+2.2,a));
        y+=berm*Math.exp(-((a-hw-1.4)**2)/2.2)*(.6+.6*this.noise(x*.2,z*.2));
        y+=this.noise(x*.35,z*.35)*.05*plano;
        h=lerp(h,y,1-smooth(hw+2,hw+19,a))}
      H[o]=h}
    if(def.show)for(const w of def.show){const f=this.feature(w,0);f.show=w;this.features.push(f);const c=Math.cos(w.yaw),s=Math.sin(w.yaw);
      for(let o=0;o<H.length;o++){const x=(o%W1)*CELL-HALF-w.x,z=(o/W1|0)*CELL-HALF-w.z,u=x*c-z*s+f.len/2,v=x*s+z*c;if(u>0&&u<f.len&&Math.abs(v)<8)H[o]+=f.prof(u)*(1-smooth(5,7,Math.abs(v)))}}
  }
  h(x,z){const u=clamp((x+HALF)/CELL,0,N-.001),v=clamp((z+HALF)/CELL,0,N-.001),i=u|0,j=v|0,a=u-i,b=v-j,o=j*W1+i,H=this.H;
    return (H[o]*(1-a)+H[o+1]*a)*(1-b)+(H[o+W1]*(1-a)+H[o+W1+1]*a)*b}
  normal(x,z,out){const e=.7,a=this.h(x-e,z)-this.h(x+e,z),b=this.h(x,z-e)-this.h(x,z+e);return out.set(a,2*e,b).normalize()}
  // Altura com os carros amassáveis por cima
  surf(x,z){let y=this.h(x,z);this.hit=null;const L=this.hash.get((Math.floor(x/8))*1000+Math.floor(z/8));
    if(L)for(const c of L){const dx=x-c.x,dz=z-c.z,u=dx*c.c-dz*c.s,v=dx*c.s+dz*c.c,av=Math.abs(v),au=Math.abs(u);if(av<1.15&&au<2.55){
      let t=u>1?.95:u>.45?lerp(1.42,.95,(u-.45)/.55):u>-.95?1.42:u>-1.5?lerp(1.02,1.42,(u+1.5)/.55):1.02;
      t*=(1-smooth(.8,1.15,av))*(1-smooth(2.1,2.55,au))*(1-.56*c.crush);const yy=c.y+t;if(yy>y){y=yy;this.hit=c}}}
    return y}
  nearest(x,z,hint=-1,span=40){let b=0,bd=1e9;const{S,M}=this;const f=i=>{const p=S[i],d=(p.x-x)**2+(p.z-z)**2;if(d<bd){bd=d;b=i}};
    if(hint<0)for(let i=0;i<M;i++)f(i);else for(let k=-span;k<=span;k++)f((hint+k+M)%M);return b}

  // ── Céu, luz ───────────────────────────────────────────────
  async makeSky(){
    const t=await tex(`sky_${this.def.sky}.jpg`,{mip:false,aniso:1});t.wrapT=T.ClampToEdgeWrapping;
    const m=this.skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{t:{value:t},f:{value:new T.Color(this.def.fog[0])},g:{value:this.def.skyGain},n:{value:this.def.arena?1:0},lo:{value:this.def.horizon||0}},
      vertexShader:`varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
      fragmentShader:`varying vec3 d;uniform sampler2D t;uniform vec3 f;uniform float g,n,lo;
      void main(){vec3 q=normalize(d);float el=degrees(asin(q.y));vec2 uv=vec2(atan(q.z,q.x)/6.2831853+.5,(clamp(el,-5.9,90.)+6.)/96.);
      vec3 c=texture2D(t,uv).rgb;float l=dot(c,vec3(.3,.6,.1));c*=g;c+=c*smoothstep(.72,1.,l)*3.5*(1.-n);
      c=mix(c,f*(1.-.4*n),(1.-smoothstep(lo,mix(lo+7.,24.,n),el))*mix(.82,1.,n));gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`});
    const s=new T.Mesh(new T.SphereGeometry(10,48,32),m);s.frustumCulled=false;s.renderOrder=-10;this.scene.add(s);
  }
  // Reflexos do carro: cubemap tirado da própria cena já pronta, no meio da rua
  refletirCena(){const pm=new T.PMREMGenerator(this.renderer),s=this.S[Math.round(this.M*.02)],l=this.espelho.liga;l.value=0;const rt=pm.fromScene(this.scene,0,.3,900,{position:new T.Vector3(s.x,2.6,s.z)});l.value=1;pm.dispose();this.envRT.dispose();this.envRT=rt;this.scene.environment=rt.texture}
  direcaoSol(){
    const d=this.def,v=new T.Vector3(...(d.sun.dir||SUN[d.sky])).normalize();
    if(d.sun.el){const a=Math.atan2(v.z,v.x),e=d.sun.el*Math.PI/180;v.set(Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e))}
    this.sunDir=v}
  makeLights(){
    const d=this.def,L=this.sun=new T.DirectionalLight(d.sun.c,d.sun.i);L.castShadow=true;const s=this.q.shadow;L.shadow.mapSize.set(s,s);
    const c=L.shadow.camera,r=this.shadowR=d.sombra?.r||30,dl=this.sombraD=d.sombra?.d||95;this.sombraF=d.sombra?.f||16;c.left=c.bottom=-r;c.right=c.top=r;c.near=1;c.far=dl*2;L.shadow.bias=-.0004;L.shadow.normalBias=d.cidade?.11:.05;L.shadow.radius=2.5;
    this.scene.add(L,L.target);
    if(d.arena){for(const[x,z,i]of[[-.6,-.5,1.1],[.5,-.7,.8]]){const f=new T.DirectionalLight('#dfe8ff',i);f.position.set(x*100,70,z*100);this.scene.add(f)}}
  }
  follow(p,fx,fz){ // sombra acompanha o carro, encaixada no grid do mapa
    const r=this.shadowR,t=2*r/this.q.shadow,L=this.sun,c=new T.Vector3(p.x+fx*this.sombraF,p.y,p.z+fz*this.sombraF);
    const m=new T.Matrix4().lookAt(this.sunDir,new T.Vector3(),new T.Vector3(0,1,0)),mi=m.clone().invert();c.applyMatrix4(mi);c.x=Math.round(c.x/t)*t;c.y=Math.round(c.y/t)*t;c.applyMatrix4(m);
    L.target.position.copy(c);L.position.copy(c).addScaledVector(this.sunDir,this.sombraD);
  }

  // ── Terreno ────────────────────────────────────────────────
  async makeTerrain(){
    const {def,H,D,hw}=this,[g,t,r]=def.layers;
    if(def.cidade){const a=grama(),b=concreto();this.procT=[...a,...b,...b]}
    const T6=this.procT||await Promise.all([tex(g+'_d.jpg'),tex(g+'_n.jpg',{srgb:false}),tex(t+'_d.jpg'),tex(t+'_n.jpg',{srgb:false}),tex(r+'_d.jpg'),tex(r+'_n.jpg',{srgb:false})]);
    const U=this.terrU={gD:{value:T6[0]},gN:{value:T6[1]},tD:{value:T6[2]},tN:{value:T6[3]},rD:{value:T6[4]},rN:{value:T6[5]},nz:{value:noiseTex()},c0:{value:new T.Vector3(...def.tint[0])},c1:{value:new T.Vector3(...def.tint[1])},c2:{value:new T.Vector3(...def.tint[2])},wet:{value:def.wet||0},snow:{value:def.snow||0},strata:{value:def.strata||0},hw:{value:def.cidade?hw+22:hw},tr:{value:[0,1,2,3].map(()=>new T.Vector4(0,0,0,0))}};
    const mat=this.terrMat=new T.MeshStandardMaterial({roughness:1,metalness:0});
    mat.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 lat;varying float vL;varying float vA;varying vec3 vW;varying vec3 vN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvL=lat.x;vA=lat.y;vW=position;vN=normal;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
        varying float vL;varying float vA;varying vec3 vW;varying vec3 vN;uniform sampler2D gD,gN,tD,tN,rD,rN,nz;uniform vec3 c0,c1,c2;uniform float wet,snow,strata,hw;uniform vec4 tr[4];
        vec3 gNrm;float gRgh;
        vec3 two(sampler2D s,vec2 p,float k){vec3 a=texture2D(s,p).rgb,b=texture2D(s,p.yx*.27+.37).rgb;return mix(a,b,k);}`)
      .replace('#include <map_fragment>',`
        vec3 N0=normalize(vN);vec2 P=vW.xz;
        vec4 n1=texture2D(nz,P*.0065),n2=texture2D(nz,P*.047),n3=texture2D(nz,P*.31);
        float dist=length(vViewPosition),far=smoothstep(12.,90.,dist);
        float al=vA+(n2.r-.5)*4.2+(n3.g-.5)*1.4;
        float wt=1.-smoothstep(hw-1.2,hw+1.6,al);
        float sl=1.-N0.y+(n2.g-.5)*.12;float wr=smoothstep(.17,.30,sl)*(1.-wt*.8);
        vec3 cg=two(gD,P*.17,.25+.5*far)*c0,ct=two(tD,P*.21,.2+.5*far)*c1;
        vec3 an=abs(N0);float bx=an.x/(an.x+an.z+1e-4);bx=smoothstep(.35,.65,bx);
        vec3 cr=(mix(texture2D(rD,vW.xy*.085).rgb,texture2D(rD,vW.zy*.085).rgb,bx))*c2;
        if(strata>0.){float b=vW.y*.42+(n1.r-.5)*3.+(n2.b-.5)*.8;float st=texture2D(nz,vec2(b*.09,.3)).g;cr*=mix(vec3(.62,.50,.46),vec3(1.25,1.02,.86),st);cr*=.82+.3*texture2D(nz,vec2(b*.45,.7)).b;}
        // chão de terra mais escuro no meio e nas trilhas das rodas
        float rut=exp(-pow((abs(vL+(n1.b-.5)*5.)-1.35)/.62,2.))+.7*exp(-pow((abs(vL-2.6+(n1.g-.5)*6.)-1.35)/.6,2.));
        ct*=1.-.30*rut*wt*(.5+n2.b);ct*=.78+.5*n1.g;
        if(snow>0.){vec3 sn=two(gD,P*.13,.3)*c0;ct=mix(ct*.9,sn*.86,clamp(.70-rut*.5+(n2.r-.5)*1.1,0.,1.));cr=mix(cr,sn,smoothstep(.62,.80,N0.y+(n3.r-.5)*.25));}
        cg*=.70+.62*n1.r;if(snow<.5)cg*=mix(vec3(1.),vec3(1.12,1.,.78),n1.b);
        float hb=dot(ct,vec3(.4))-dot(cg,vec3(.4));wt=clamp(wt+(n3.b-.5)*.55*wt*(1.-wt)*4.,0.,1.);
        vec3 col=mix(cg,ct,wt);col=mix(col,cr,wr);
        // relevo fino + aspereza
        vec3 ng=texture2D(gN,P*.17).rgb,nt=texture2D(tN,P*.21).rgb;vec3 nr=mix(texture2D(rN,vW.xy*.085).rgb,texture2D(rN,vW.zy*.085).rgb,bx);
        vec3 nn=mix(mix(ng,nt,wt),nr,wr);vec2 nd=(nn.rg*2.-1.)*mix(1.25,.55,far);
        gRgh=clamp(nn.b*.35+.62,0.,1.);if(snow>0.)gRgh=mix(gRgh,.55,.6*(1.-wr));
        // poças: água lisa que reflete o céu
        float pud=wet*wt*smoothstep(.56,.70,n2.a*.55+n1.a*.35+rut*.13)*smoothstep(.985,.997,N0.y);
        float damp=wet*wt*smoothstep(.40,.62,n2.a*.55+n1.a*.35+rut*.13);
        if(snow>0.){col=mix(col,vec3(.42,.55,.66),pud*.75);gRgh=mix(gRgh,.10,pud);nd*=1.-.85*pud;}
        else{col*=1.-.42*damp;col=mix(col,col*.38,pud);gRgh=mix(mix(gRgh,.55,damp*.8),.045,pud);nd*=1.-.96*pud;}
        vec3 tx=normalize(vec3(1.,0.,0.)-N0*N0.x),bz=normalize(vec3(0.,0.,1.)-N0*N0.z);
        gNrm=normalize(N0+tx*nd.x+bz*nd.y);
        float occ=1.;for(int i=0;i<4;i++){float q=length(P-tr[i].xy);occ*=1.-tr[i].z*.62*(1.-smoothstep(.6,2.9,q));}
        diffuseColor.rgb=col*occ;`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=gRgh;')
      .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gNrm,0.)).xyz);')
      .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=occ;')};
    // blocos com 3 níveis de detalhe
    const C=32,mk=(st)=>{const I=[],n=C/st,R=C+1;for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*st*R+i*st,b=a+st,c=a+st*R,d=c+st;I.push(a,c,b,b,c,d)}
      const sk=R*R;const edge=(k,e)=>e===0?k:e===1?C*R+k:e===2?k*R:k*R+C;for(let e=0;e<4;e++)for(let k=0;k<C;k+=st){const a=edge(k,e),b=edge(k+st,e),A=sk+e*R+k,B=A+st;if(e===0||e===3)I.push(a,b,A,b,B,A);else I.push(a,A,b,b,A,B)}return new T.BufferAttribute(new Uint16Array(I),1)};
    this.lod=[mk(1),mk(2),mk(4)];this.chunks=[];const nrm=new T.Vector3(),R=C+1;
    for(let cj=0;cj<N/C;cj++)for(let ci=0;ci<N/C;ci++){const nv=R*R+4*R,p=new Float32Array(nv*3),n=new Float32Array(nv*3),l=new Float32Array(nv*2);let mn=1e9,mx=-1e9;
      const put=(k,i,j,dy)=>{const o=j*W1+i,x=i*CELL-HALF,z=j*CELL-HALF,y=H[o]-(def.cidade&&Math.abs(D[o])<hw+1.6?.6:0);p[k*3]=x; // na cidade o chão desce sob o asfalto
        p[k*3+1]=y-dy;p[k*3+2]=z;
        const a=H[j*W1+Math.max(0,i-1)]-H[j*W1+Math.min(N,i+1)],b=H[Math.max(0,j-1)*W1+i]-H[Math.min(N,j+1)*W1+i];nrm.set(a,2*CELL,b).normalize();n[k*3]=nrm.x;n[k*3+1]=nrm.y;n[k*3+2]=nrm.z;l[k*2]=D[o];l[k*2+1]=Math.min(40,Math.abs(D[o]));mn=Math.min(mn,y);mx=Math.max(mx,y)};
      const i0=ci*C,j0=cj*C;for(let j=0;j<R;j++)for(let i=0;i<R;i++)put(j*R+i,i0+i,j0+j,0);
      const sk=R*R;for(let k=0;k<R;k++){put(sk+k,i0+k,j0,3);put(sk+R+k,i0+k,j0+C,3);put(sk+2*R+k,i0,j0+k,3);put(sk+3*R+k,i0+C,j0+k,3)}
      const G=new T.BufferGeometry();G.setAttribute('position',new T.BufferAttribute(p,3));G.setAttribute('normal',new T.BufferAttribute(n,3));G.setAttribute('lat',new T.BufferAttribute(l,2));G.setIndex(this.lod[0]);
      const w=C*CELL,cx=i0*CELL-HALF+w/2,cz=j0*CELL-HALF+w/2;G.boundingSphere=new T.Sphere(new T.Vector3(cx,(mn+mx)/2,cz),Math.hypot(w*.71,(mx-mn)/2+3));
      const m=new T.Mesh(G,mat);m.receiveShadow=true;m.cx=cx;m.cz=cz;this.chunks.push(m);this.scene.add(m)}
    if(!def.arena){ // montanhas até o horizonte
      const A=220,B=46,p=[],n=[],l=[],I=[],v=new T.Vector3();for(let b=0;b<=B;b++)for(let a=0;a<=A;a++){const r=196*Math.pow(1500/196,b/B),t=a/A*Math.PI*2,x=Math.cos(t)*r,z=Math.sin(t)*r,ins=Math.max(Math.abs(x),Math.abs(z))<HALF-1;
        const h=this.base(x,z);p.push(x,h-(ins?6:0),z);const e=Math.max(1.5,r*.012);v.set(this.base(x-e,z)-this.base(x+e,z),2*e,this.base(x,z-e)-this.base(x,z+e)).normalize();n.push(v.x,v.y,v.z);l.push(99,40);
        if(b<B&&a<A){const o=b*(A+1)+a;I.push(o,o+1,o+A+1,o+1,o+A+2,o+A+1)}}
      const G=new T.BufferGeometry();G.setAttribute('position',new T.Float32BufferAttribute(p,3));G.setAttribute('normal',new T.Float32BufferAttribute(n,3));G.setAttribute('lat',new T.Float32BufferAttribute(l,2));G.setIndex(I);const o=this.anel=new T.Mesh(G,mat);this.scene.add(o)}
  }

  // ── Carros velhos para amassar ─────────────────────────────
  makeCrushCars(){
    for(const f of this.features)if(f.cars)for(let k=0;k<f.cars[1];k++)for(const sd of f.show?[-1,1]:[-1,1]){
      const ds=f.cars[0]+k*2.15+.6+(this.rand()-.5)*.15;let x,z,tx,tz;
      if(f.show){const w=f.show;tx=Math.cos(w.yaw);tz=-Math.sin(w.yaw);const u=ds-f.len/2;x=w.x+tx*u;z=w.z+tz*u}
      else{const i=Math.round((f.s0+ds)/this.ds)%this.M,p=this.S[i];x=p.x;z=p.z;tx=p.tx;tz=p.tz}
      x+=-tz*sd*2.4;z+=tx*sd*2.4;const yaw=Math.atan2(-tz,tx)+Math.PI/2*(this.rand()<.5?1:-1)+(this.rand()-.5)*.09;
      const c={x,z,y:0,c:Math.cos(yaw),s:Math.sin(yaw),yaw,crush:0,id:this.cars.length};c.y=this.h(x,z)-.03;this.cars.push(c);
      const seen=new Set();for(let a=-3;a<=3;a+=3)for(let b=-3;b<=3;b+=3){const q=(Math.floor((x+a)/8))*1000+Math.floor((z+b)/8);if(!seen.has(q)){seen.add(q);if(!this.hash.has(q))this.hash.set(q,[]);this.hash.get(q).push(c)}}}
    if(!this.cars.length)return;
    const g=sedan(),m=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.42,metalness:.35,clearcoat:.5,clearcoatRoughness:.3,side:T.DoubleSide});
    const cr=this.crA=new T.InstancedBufferAttribute(new Float32Array(this.cars.length),1);g.setAttribute('crush',cr);
    m.onBeforeCompile=s=>{s.uniforms.nz={value:noiseTex()};
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float crush;varying vec3 vO;varying float vC;').replace('#include <begin_vertex>',`vec3 transformed=position;vO=position;vC=crush;
        float up=max(0.,position.y-.42),q=sin(position.x*5.3+position.z*3.1)*sin(position.z*6.1-position.x*2.);transformed.y-=up*.66*crush;transformed.y+=q*.11*crush*step(.45,position.y);transformed.xz*=1.+.07*crush*smoothstep(.2,.7,position.y);transformed.x+=sin(position.z*7.)*.08*crush;transformed.y-=crush*.12;`);
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vO;varying float vC;uniform sampler2D nz;').replace('#include <color_fragment>',`#include <color_fragment>
        vec4 rn=texture2D(nz,vO.xz*.33+vO.y*.4),r2=texture2D(nz,vO.xy*1.7);float ru=smoothstep(.55,.72,rn.r*.7+r2.g*.4);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.085,.035)*(.6+r2.b),ru*.85);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.18,.13),(1.-smoothstep(.2,.8,vO.y))*.6*rn.g);`)
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nif(vC>.05){normal=normalize(mix(normal,normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)))*sign(dot(normal,normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))))),min(1.,vC*1.3)));}')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.9,ru);')};
    const I=this.carMesh=new T.InstancedMesh(g,m,this.cars.length),M=new T.Matrix4(),cols=['#8d1f1b','#d8d5cc','#27466e','#4c6a45','#c9a23a','#6e6f73','#23262b','#a8b4bd','#7a3b1d'],n=new T.Vector3();
    this.cars.forEach((c,i)=>{M.makeRotationY(c.yaw);M.setPosition(c.x,c.y,c.z);I.setMatrixAt(i,M);I.setColorAt(i,new T.Color(cols[this.rand()*cols.length|0]))});
    I.castShadow=I.receiveShadow=true;I.frustumCulled=false;this.scene.add(I);
  }
  setCrush(c,v){c.crush=v;this.crA.setX(c.id,v);this.crA.needsUpdate=true}
  resetCars(){for(const c of this.cars){c.crush=0;this.crA.setX(c.id,0)}if(this.crA)this.crA.needsUpdate=true}

  // ── Vegetação ──────────────────────────────────────────────
  free(x,z,m){const u=Math.round((x+HALF)/CELL),v=Math.round((z+HALF)/CELL);if(u<0||v<0||u>N||v>N)return true;return Math.abs(this.D[v*W1+u])>this.hw+m}
  async makeTrees(){
    const {def,rand}=this,pack=JSON.parse(await (await bytes('trees.json')).text()),meta=pack.meta,buf=Uint8Array.from(atob(pack.data),c=>c.charCodeAt(0)).buffer,keys=Object.keys(meta),snow={value:def.snow||0};
    const imp=await tex('impostors.webp',{repeat:false});
    const bark={},leaf={};for(const k of def.trees.kinds){const m=meta[keys[k]];bark[m.bt]??=await tex(`bark_${m.bt}.jpg`);leaf[m.lt]??=await tex(`leaf_${m.lt}.webp`,{repeat:false})}
    const patch=(mat,sway)=>{mat.customProgramCacheKey=()=>'arvore'+sway;mat.onBeforeCompile=s=>{s.uniforms.uT=this.time;s.uniforms.uS=snow;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uT;varying vec3 wn;varying float hh;'+(sway==='imp'?'attribute float col;':'')).replace('#include <uv_vertex>',sway==='imp'?'#include <uv_vertex>\nvMapUv.x=(vMapUv.x+col)*.25;':'#include <uv_vertex>').replace('#include <begin_vertex>',`#include <begin_vertex>
        wn=mat3(instanceMatrix)*normal;hh=uv.y;${sway===1?'float ph=instanceMatrix[3].x+instanceMatrix[3].z;transformed.x+=sin(uT*1.3+ph+position.y*.12)*.012*position.y;transformed.z+=sin(uT*2.1+ph+position.x*.5)*.12;':''}`);
        s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uS;varying vec3 wn;varying float hh;').replace('#include <color_fragment>',`#include <color_fragment>
        ${sway==='imp'?'float sw=uS*smoothstep(.10,.22,dot(diffuseColor.rgb,vec3(.4,.5,.1))+.02)*.5;':'float sw=uS*smoothstep(.15,.75,normalize(wn).y-.05)*.6;'}diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.92),sw);`);
        if(sway)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')}};
    this.kinds=[];const maxNear=this.q.trees;
    for(const k of def.trees.kinds){const m=meta[keys[k]],geo=(q,leafy)=>{const g=new T.BufferGeometry(),p=new Float32Array(buf,q.p[0],q.p[1]).slice(),n=new Int8Array(buf,q.n[0],q.n[1]),f=new Float32Array(n.length);
        for(let i=0;i<n.length;i+=3){let a=n[i]/127,b=n[i+1]/127,c=n[i+2]/127;if(leafy){const y=p[i+1]/m.h,rx=p[i]/m.hw,rz=p[i+2]/m.hw;a=a*.15+rx*1.3;b=Math.abs(b)*.15+.45+(y-.5)*.7;c=c*.15+rz*1.3;const l=Math.hypot(a,b,c);a/=l;b/=l;c/=l}f[i]=a;f[i+1]=b;f[i+2]=c}
        g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(f,3));g.setAttribute('uv',new T.BufferAttribute(new Float32Array(buf,q.u[0],q.u[1]).slice(),2));g.setIndex(new T.BufferAttribute(new Uint16Array(buf,q.i[0],q.i[1]).slice(),1));return g};
      const mb=new T.MeshStandardMaterial({map:bark[m.bt],roughness:.95}),ml=new T.MeshStandardMaterial({map:leaf[m.lt],alphaTest:.42,side:T.DoubleSide,roughness:.78});patch(mb,0);patch(ml,1);
      const B=new T.InstancedMesh(geo(m.B,0),mb,maxNear),L=new T.InstancedMesh(geo(m.L,1),ml,maxNear);for(const q of[B,L]){q.frustumCulled=false;q.castShadow=q.receiveShadow=true;q.count=0;this.scene.add(q)}
      L.instanceColor=new T.InstancedBufferAttribute(new Float32Array(maxNear*3).fill(1),3);this.kinds.push({k,m,B,L})}
    // posições
    this.trees=[];let tries=0;const total=def.trees.n*3,cum=def.trees.w.map((s=>v=>s+=v)(0));
    // na cidade as árvores ficam na calçada e nas praças (posições vindas de cidade.js)
    if(this.locais){for(const[x,z]of this.locais){const ki=rand()<cum[0]?0:1,s=.20+rand()*.07,g=.8+rand()*.35;this.trees.push({x,z,y:0,ki,s,c:new T.Color(g,g,g*.88),M:new T.Matrix4().compose(new T.Vector3(x,.1,z),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),rand()*6.283),new T.Vector3(s,s,s))})}}
    else while(this.trees.length<total&&tries++<total*14){const near=this.trees.length<def.trees.n,r=near?0:215+rand()*330,a=rand()*6.283,x=near?(rand()-.5)*392:Math.cos(a)*r,z=near?(rand()-.5)*392:Math.sin(a)*r;
      if(!this.free(x,z,7+rand()*9))continue;if(this.noise.fbm(x*.02+50,z*.02,2)<-.12+(near?0:-.1))continue;const y=near&&Math.max(Math.abs(x),Math.abs(z))<HALF?this.h(x,z):this.base(x,z);
      const e=2,sl=Math.hypot(this.base(x+e,z)-this.base(x-e,z),this.base(x,z+e)-this.base(x,z-e))/(2*e);if(sl>.95)continue;
      const u=rand()*cum.at(-1),ki=cum.findIndex(c=>u<=c),K=this.kinds[ki],s=(.21+rand()*.14)*(K.m.lt==='pine'?1.05:.85),g=.72+rand()*.45;
      const M=new T.Matrix4().compose(new T.Vector3(x,y-.25,z),new T.Quaternion().setFromEuler(new T.Euler((rand()-.5)*.06,rand()*6.283,(rand()-.5)*.06)),new T.Vector3(s,s*(.9+rand()*.25),s));
      this.trees.push({x,z,y,M,ki,s,c:new T.Color(g*(.9+rand()*.2),g,g*.9)});if(near)this.solids.push({x,z,r:.45,y,h:14})}
    // impostores distantes: dois planos cruzados
    const P=[];for(let a=0;a<2;a++){const g=new T.PlaneGeometry(2,1);g.translate(0,.5,0);g.rotateY(a*Math.PI/2);P.push(g)}const ig=merge(P),n=ig.attributes.normal;for(let i=0;i<n.count;i++)n.setXYZ(i,0,.85,.5);
    this.impCol=new T.InstancedBufferAttribute(new Float32Array(this.trees.length),1);ig.setAttribute('col',this.impCol);
    const im=new T.MeshStandardMaterial({map:imp,alphaTest:.38,side:T.DoubleSide,roughness:1});patch(im,'imp');
    this.imp=new T.InstancedMesh(ig,im,this.trees.length);this.imp.frustumCulled=false;this.imp.setColorAt(0,new T.Color());this.scene.add(this.imp);this.treeT=0;
  }
  updateTrees(cam,force){
    if(!this.trees||(!force&&(this.treeT-=1)>0))return;this.treeT=8;const F=this.q.treeDist,n=this.kinds.map(()=>0),f=cam.getWorldDirection(new T.Vector3()),m=new T.Matrix4(),e=new T.Matrix4();let k=0;
    for(const t of this.trees)t.d=(t.x-cam.position.x)**2+(t.z-cam.position.z)**2;
    this.trees.sort((a,b)=>a.d-b.d); // as mais próximas ganham o modelo completo
    for(const t of this.trees){const d=Math.sqrt(t.d),dot=(t.x-cam.position.x)*f.x+(t.z-cam.position.z)*f.z;if(d>32&&dot<d*.2)continue;const K=this.kinds[t.ki];
      if(d<F&&n[t.ki]<this.q.trees){const i=n[t.ki]++;K.B.setMatrixAt(i,t.M);K.L.setMatrixAt(i,t.M);K.L.setColorAt(i,t.c)}
      else{e.makeScale(K.m.hw,K.m.h,K.m.hw);m.multiplyMatrices(t.M,e);this.imp.setMatrixAt(k,m);this.imp.setColorAt(k,t.c);this.impCol.setX(k,K.k);k++}}
    this.kinds.forEach((K,i)=>{K.B.count=K.L.count=n[i];K.B.instanceMatrix.needsUpdate=K.L.instanceMatrix.needsUpdate=K.L.instanceColor.needsUpdate=true});
    this.imp.count=k;this.imp.instanceMatrix.needsUpdate=this.imp.instanceColor.needsUpdate=this.impCol.needsUpdate=true;
  }
  makeGrass(){
    const {def}=this,n=Math.round(def.grass.n*this.q.grass);if(!n)return;const d=new Float32Array(W1*W1*2);
    for(let j=0;j<W1;j++)for(let i=0;i<W1;i++){const o=j*W1+i,x=i*CELL-HALF,z=j*CELL-HALF,H=this.H,sl=Math.abs(H[o]-H[Math.min(H.length-1,o+1)])+Math.abs(H[o]-H[Math.min(H.length-1,o+W1)]);d[o*2]=H[o];
      d[o*2+1]=smooth(this.hw+.2,this.hw+3,Math.abs(this.D[o]))*(1-smooth(.45,.8,sl))*smooth(-.35,.25,this.noise.fbm(x*.03+7,z*.03,3)+(def.id==='floresta'?.15:-.12))}
    const ht=new T.DataTexture(d,W1,W1,T.RGFormat,T.FloatType);ht.minFilter=ht.magFilter=T.NearestFilter;ht.needsUpdate=true;
    const r=rng(5),p=[],u=[],I=[];for(let b=0;b<8;b++){const a=r()*6.28,x=(r()-.5)*.75,z=(r()-.5)*.75,h=.55+r()*.6,w=.028+r()*.02,l=.25+r()*.4,c=Math.cos(a),s=Math.sin(a),o=p.length/3;
      for(const[t,k]of[[0,1],[.55,.8],[1,0]])for(const q of k?[-1,1]:[0]){const f=l*t*t*h;p.push(x+c*f-s*w*k*q,h*t,z+s*f+c*w*k*q);u.push(b/8,t)}I.push(o,o+1,o+2,o+1,o+3,o+2,o+2,o+3,o+4)}
    const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setAttribute('normal',new T.Float32BufferAttribute(p.map((_,i)=>i%3===1?1:0),3));g.setIndex(I);
    const PZ=70,o=new Float32Array(n*4);for(let i=0;i<n*4;i++)o[i]=r();g.setAttribute('of',new T.InstancedBufferAttribute(o,4));g.instanceCount=n;
    const m=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.85});const U=this.grassU={gH:{value:ht},gC:{value:new T.Vector3()},uT:this.time,a1:{value:new T.Color(def.grass.c1)},a2:{value:new T.Color(def.grass.c2)},gS:{value:def.grass.h}};
    m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
      attribute vec4 of;uniform sampler2D gH;uniform vec3 gC;uniform float uT,gS;varying vec3 gV;
      vec2 hs(vec2 p){vec2 q=(p+${HALF}.)/${CELL};ivec2 i=ivec2(clamp(floor(q),0.,${N-1}.));vec2 f=fract(q);vec2 a=texelFetch(gH,i,0).rg,b=texelFetch(gH,i+ivec2(1,0),0).rg,c=texelFetch(gH,i+ivec2(0,1),0).rg,d=texelFetch(gH,i+ivec2(1,1),0).rg;return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}`)
      .replace('#include <begin_vertex>',`vec2 b=of.xy*${PZ}.;b+=${PZ}.*floor((gC.xz-b)/${PZ}.+.5);vec2 hd=hs(b);float dd=distance(b,gC.xz);
        float sc=gS*(.55+of.z*.9)*step(of.w,hd.y)*(1.-smoothstep(${(PZ*.36).toFixed(1)},${(PZ*.5).toFixed(1)},dd))*step(max(abs(b.x),abs(b.y)),${HALF-2}.);
        float an=of.z*40.;mat2 ro=mat2(cos(an),sin(an),-sin(an),cos(an));vec3 transformed=vec3(ro*position.xz,position.y).xzy*vec3(sc,sc,sc);
        float wi=(sin(uT*1.7+b.x*.35+b.y*.2)+.5*sin(uT*3.9+b.x))*.09*position.y*position.y*sc;transformed.x+=wi;transformed.z+=wi*.6;transformed+=vec3(b.x,hd.x-.04,b.y);gV=vec3(uv.y,of.z,of.w);`);
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 gV;uniform vec3 a1,a2;').replace('#include <color_fragment>','diffuseColor.rgb=mix(a1*.35,mix(a1,a2,fract(gV.y*7.3)),smoothstep(0.,.8,gV.x))*(.8+.4*gV.z);').replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')};
    const M=new T.Mesh(g,m);M.frustumCulled=false;M.receiveShadow=true;this.scene.add(M);
  }
  async makeRocks(){
    const {def,rand}=this,L=def.layers[2],[a,b]=await Promise.all([tex(L+'_d.jpg'),tex(L+'_n.jpg',{srgb:false})]);
    const mat=new T.MeshStandardMaterial({map:a,roughness:.92,color:new T.Color(...def.tint[2])}),sn={value:def.snow||0};
    mat.onBeforeCompile=s=>{s.uniforms.rN={value:b};s.uniforms.uS=sn;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying float up;').replace('#include <begin_vertex>','#include <begin_vertex>\nup=normalize(mat3(instanceMatrix)*normal).y;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D rN;uniform float uS;varying float up;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=.75+.5*smoothstep(-.3,.6,up);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.87,.94),uS*smoothstep(.35,.7,up));')
      .replace('#include <normal_fragment_maps>','{vec2 q=texture2D(rN,vMapUv).rg*2.-1.;vec3 dx=normalize(dFdx(-vViewPosition)),dy=normalize(dFdy(-vViewPosition));normal=normalize(normal+(dx*q.x+dy*q.y)*.9);}')};
    const n=noise2(def.seed+5);this.rockG=[0,1,2].map(v=>{const g=new T.IcosahedronGeometry(1,5),p=g.attributes.position,u=g.attributes.uv,q=new T.Vector3();
      for(let i=0;i<p.count;i++){q.fromBufferAttribute(p,i);const s=v*9;let r=1+.38*n(q.x*1.3+s,q.y*1.3+q.z*.9)+.2*n(q.z*2.7+s,q.x*2.7+q.y*1.9);for(const[c,h]of[[[.7,.3,.6],.72],[[-.8,.5,-.2],.75],[[.1,.95,-.2],.66],[[-.2,.2,-.95],.78],[[.3,-.1,.93],.8]]){const d=q.x*c[0]+q.y*c[1]+q.z*c[2];if(d*r>h)r=lerp(r,h/d,.85)}q.multiplyScalar(r);q.y*=.78;p.setXYZ(i,q.x,q.y,q.z)}
      const flat=new T.BufferGeometry();flat.setAttribute('position',p);const m=weld(flat);m.computeVertexNormals();const N=m.attributes.normal,P=m.attributes.position,uv=new Float32Array(P.count*2);
      for(let i=0;i<P.count;i++){const ax=Math.abs(N.getX(i)),ay=Math.abs(N.getY(i)),az=Math.abs(N.getZ(i));const k=.42;if(ay>ax&&ay>az){uv[i*2]=P.getX(i)*k;uv[i*2+1]=P.getZ(i)*k}else if(ax>az){uv[i*2]=P.getZ(i)*k;uv[i*2+1]=P.getY(i)*k}else{uv[i*2]=P.getX(i)*k;uv[i*2+1]=P.getY(i)*k}}
      m.setAttribute('uv',new T.BufferAttribute(uv,2));return m});
    const by=[[],[],[]];let t=0,c=0;while(c<def.rocks&&t++<6000){const x=(rand()-.5)*385,z=(rand()-.5)*385;const big=rand()<(def.strata?.22:.1),s=big?1.8+rand()*2.6:.35+rand()*rand()*1.4;if(!this.free(x,z,s+3.5))continue;c++;
      const y=this.h(x,z),M=new T.Matrix4().compose(new T.Vector3(x,y+s*.12,z),new T.Quaternion().setFromEuler(new T.Euler(rand()*.5,rand()*6.28,rand()*.5)),new T.Vector3(s*(.8+rand()*.5),s*(.7+rand()*.6),s));by[rand()*3|0].push(M);if(s>.9)this.solids.push({x,z,r:s*.88,y,h:s})}
    by.forEach((l,i)=>{if(!l.length)return;const I=new T.InstancedMesh(this.rockG[i],mat,l.length);l.forEach((M,k)=>I.setMatrixAt(k,M));I.castShadow=I.receiveShadow=true;I.computeBoundingSphere();this.scene.add(I)});
  }

  // ── Estádio ────────────────────────────────────────────────
  makeStadium(){
    const {a,b}=this.def.arena,{scene,rand}=this,Sg=144,ring=(prof,uvS=1)=>{ // prof: [afastamento, altura, v]
      const p=[],u=[],I=[],n=prof.length;for(let i=0;i<=Sg;i++){const t=i/Sg*Math.PI*2,c=Math.cos(t),s=Math.sin(t);for(const[o,y,v]of prof){p.push(c*(a+o),y,s*(b+o));u.push(i/Sg*uvS,v)}}
      for(let i=0;i<Sg;i++)for(let k=0;k<n-1;k++){const q=i*n+k;I.push(q,q+1,q+n,q+1,q+n+1,q+n)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(I);return g};
    const conc=new T.MeshStandardMaterial({color:'#5d6066',roughness:.9,side:T.DoubleSide});
    const steps=[],rows=[];let o=4.2,y=2.2;steps.push([1.2,0,0],[1.25,1.5,0],[2,1.5,0],[2,2.2,0]);
    for(let tier=0;tier<2;tier++){for(let r=0;r<13;r++){steps.push([o,y,0],[o+.95,y,0],[o+.95,y+.52,0]);rows.push([o+.45,y]);o+=.95;y+=.52}if(!tier){steps.push([o+2,y,0],[o+2,y+3.2,0]);o+=2;y+=3.2}}
    steps.push([o+3,y,0],[o+3,y+5,0]);const st=new T.Mesh(nonIdx(ring(steps)),conc);st.receiveShadow=true;scene.add(st);
    // muro com faixas
    const ad=canvasTex(4096,128,(x,W,H)=>{x.fillStyle='#0d1526';x.fillRect(0,0,W,H);const L=[['BIGFOOT','#e9b838','#133a7c'],['MONSTER SHOW','#fff','#a3161b'],['4x4x4','#111','#f0b400'],['PISA FUNDO!','#fff','#1d6b35']];let i=0;for(let X=0;X<W;X+=512,i++){const[t,c,b]=L[i%4];x.fillStyle=b;x.fillRect(X+4,6,504,116);x.fillStyle=c;x.font='76px "Alfa Slab One"';x.textAlign='center';x.textBaseline='middle';x.fillText(t,X+256,68,470)}});ad.wrapS=T.RepeatWrapping;
    const wall=new T.Mesh(ring([[1.15,0,0],[1.15,1.45,1]],6),new T.MeshStandardMaterial({map:ad,roughness:.55,side:T.DoubleSide}));wall.receiveShadow=true;scene.add(wall);
    // público
    const ppl=canvasTex(2048,128,(x,W,H)=>{const r=rng(3),sk=['#f0c8a0','#c98d62','#8a5a3a','#5a3825','#e0ac80'],sh=['#c8242a','#2456b8','#f2f2ee','#1c1d22','#e8b024','#2e8a4a','#7a7d85','#d9682a','#16294f','#ead9c4'],pk=l=>l[r()*l.length|0];
      for(let i=0;i<62;i++){const X=(i+.5)*W/62,Y=H-r()*8,s=sh[r()*sh.length|0],k=pk(sk),up=r()<.3;x.fillStyle=pk(sh);x.fillRect(X-10,Y-34,20,40);x.fillStyle=s;x.beginPath();x.roundRect(X-13,Y-74,26,46,9);x.fill();x.strokeStyle=s;x.lineWidth=7;x.lineCap='round';
        x.beginPath();if(up){x.moveTo(X-11,Y-68);x.lineTo(X-17,Y-98);x.moveTo(X+11,Y-68);x.lineTo(X+17,Y-98)}else{x.moveTo(X-12,Y-66);x.lineTo(X-15,Y-42);x.moveTo(X+12,Y-66);x.lineTo(X+15,Y-42)}x.stroke();
        x.fillStyle=k;if(up){x.beginPath();x.arc(X-17,Y-101,4.5,0,7);x.arc(X+17,Y-101,4.5,0,7);x.fill()}x.beginPath();x.ellipse(X,Y-86,8,10,0,0,7);x.fill();x.fillStyle=pk(['#1a120c','#3b2413','#0c0c0e','#a8803c','#c8242a','#2456b8']);x.beginPath();x.arc(X,Y-89,9,Math.PI*1.02,Math.PI*1.98);x.fill();
        const g=x.createLinearGradient(X-13,0,X+13,0);g.addColorStop(0,'rgba(0,0,0,.35)');g.addColorStop(.5,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.3)');x.globalCompositeOperation='source-atop';x.fillStyle=g;x.fillRect(X-13,Y-100,26,100);x.globalCompositeOperation='source-over'}});ppl.wrapS=T.RepeatWrapping;
    const cg=[];rows.forEach(([of,yy],i)=>{const g=ring([[of,yy-.05,0],[of,yy+1.25,1]],Math.round((a+b+2*of)*Math.PI/38));const u=g.attributes.uv,s=rand();for(let k=0;k<u.count;k++)u.setX(k,u.getX(k)+s);g.computeVertexNormals();cg.push(g)});
    const cm=new T.MeshStandardMaterial({map:ppl,alphaTest:.5,side:T.DoubleSide,roughness:1,color:'#9aa0ab'});this.cheer={value:0};
    cm.onBeforeCompile=s=>{s.uniforms.uT=this.time;s.uniforms.ch=this.cheer;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uT,ch;varying vec3 vQ;').replace('#include <begin_vertex>','#include <begin_vertex>\nvQ=position;transformed.y+=(.03+.22*ch)*abs(sin(uT*(3.+4.*ch)+position.x*1.9+position.z*2.3+position.y*7.));');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uT,ch;varying vec3 vQ;').replace('#include <emissivemap_fragment>','vec2 ce=floor(vec2(vMapUv.x*62.,vQ.y*1.9));float fl=fract(sin(dot(ce,vec2(12.98,78.23))+floor(uT*7.)*3.7)*43758.5);totalEmissiveRadiance+=vec3(5.)*step(.9985-ch*.002,fl)*smoothstep(.6,.7,fract(vQ.y*1.9));')};
    scene.add(new T.Mesh(merge(cg),cm));
    // cobertura e refletores
    const roof=new T.Mesh(ring([[o+3,y+5,0],[o-9,y+8.6,0],[o-9.2,y+8.1,0],[o+3,y+4.4,0]]),new T.MeshStandardMaterial({color:'#2b2f38',roughness:.6,metalness:.4,side:T.DoubleSide}));roof.geometry.computeVertexNormals();scene.add(roof);
    const glow=canvasTex(128,128,(x)=>{const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.18,'rgba(225,236,255,.42)');g.addColorStop(1,'rgba(200,220,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128)});
    const lm=new T.MeshBasicMaterial({color:new T.Color(9,9.6,11)}),pole=new T.MeshStandardMaterial({color:'#3a3e46',roughness:.5,metalness:.7}),gm=new T.SpriteMaterial({map:glow,blending:T.AdditiveBlending,depthWrite:false,fog:false,opacity:.75});
    const cone=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,vertexShader:'varying vec2 u;varying vec3 n,v;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec2 u;varying vec3 n,v;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),2.5);gl_FragColor=vec4(vec3(.62,.72,1.)*f*pow(u.y,2.2)*.17,1.);}'});
    for(let k=0;k<8;k++){const t=(k*45+22)*Math.PI/180,c=Math.cos(t),s=Math.sin(t),x=c*(a+o-7),z=s*(b+o-7),Y=y+13,g=new T.Group();g.position.set(x,Y,z);g.lookAt(0,-4,0);
      const fr=new T.Mesh(new T.BoxGeometry(9,4.6,.5),pole);g.add(fr);const cells=[];for(let i=0;i<7;i++)for(let j=0;j<3;j++){const q=new T.CircleGeometry(.52,14);q.translate(-3.7+i*1.23,-1.35+j*1.35,.3);cells.push(q)}g.add(new T.Mesh(merge(cells),lm));scene.add(g);
      const sp=new T.Sprite(gm);sp.position.set(x*.985,Y,z*.985);sp.scale.set(26,18,1);scene.add(sp);const po=new T.Mesh(new T.CylinderGeometry(.35,.5,14,8),pole);po.position.set(x*1.02,Y-7,z*1.02);scene.add(po);
      const L=Math.hypot(x,Y,z)*.9,cg=new T.CylinderGeometry(2.4,15,L,28,1,true);cg.translate(0,-L/2,0);cg.rotateX(-Math.PI/2);const cn=new T.Mesh(cg,cone);cn.position.set(x,Y,z);cn.lookAt(x*.1,0,z*.1);scene.add(cn)}
    const scr=canvasTex(1024,384,(x,W,H)=>{const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#0a2a66');g.addColorStop(1,'#030b1e');x.fillStyle=g;x.fillRect(0,0,W,H);x.textAlign='center';x.font='190px "Alfa Slab One"';const q=x.createLinearGradient(0,90,0,250);q.addColorStop(0,'#d9f0ff');q.addColorStop(.48,'#3d86cc');q.addColorStop(.52,'#7a4a12');q.addColorStop(1,'#ffe066');x.fillStyle=q;x.fillText('BIGFOOT',W/2,235,940);x.fillStyle='#fff';x.font='800 64px "Saira Condensed"';x.fillText('AO VIVO NA ARENA',W/2,330);x.fillStyle='rgba(0,0,0,.22)';for(let i=0;i<H;i+=4)x.fillRect(0,i,W,1.5)});
    for(const s of[-1,1]){const m=new T.Mesh(new T.PlaneGeometry(26,9.75),new T.MeshBasicMaterial({map:scr,color:new T.Color(1.7,1.7,1.7)}));m.position.set(0,y+2,s*(b+o-10));m.lookAt(0,y-8,0);scene.add(m);const f=new T.Mesh(new T.BoxGeometry(27.4,11,.8),pole);f.position.copy(m.position).addScaledVector(new T.Vector3(0,0,s),.6);f.quaternion.copy(m.quaternion);scene.add(f)}
  }

  // ── Largada, placas, cones e caixas ────────────────────────
  makeDecor(){
    const {S,hw,scene}=this,p=S[0],g=new T.Group(),steel=new T.MeshStandardMaterial({color:'#b9bec6',metalness:.85,roughness:.35}),w=hw+2.2,H=8.2,bars=[];
    const tube=(a,b,r=.07)=>{const v=b.clone().sub(a),l=v.length(),c=new T.CylinderGeometry(r,r,l,6);c.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));c.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);bars.push(c)},V=(x,y,z)=>new T.Vector3(x,y,z);
    for(const s of[-1,1]){for(const[a,b]of[[-.35,-.35],[.35,-.35],[-.35,.35],[.35,.35]])tube(V(a,-2,s*w+b),V(a,H,s*w+b));for(let y=0;y<H-.5;y+=.8)for(const q of[-.35,.35]){tube(V(-.35,y,s*w+q),V(.35,y+.8,s*w+q),.035);tube(V(q,y,s*w-.35),V(q,y+.8,s*w+.35),.035)}}
    for(const y of[H-1.9,H])for(const q of[-.35,.35])tube(V(q,y,-w),V(q,y,w));for(let z=-w;z<w-.5;z+=1)for(const q of[-.35,.35])tube(V(q,H-1.9,z),V(q,H,z+1),.035);
    const tr=new T.Mesh(merge(bars),steel);tr.castShadow=true;g.add(tr);
    const bn=canvasTex(2048,256,(x,W,h)=>{x.fillStyle='#103c82';x.fillRect(0,0,W,h);for(let i=0;i<8;i++)for(let j=0;j<8;j++){x.fillStyle=(i+j)%2?'#fff':'#0b0c0f';x.fillRect(i*32,j*32,32,32);x.fillRect(W-256+i*32,j*32,32,32)}x.textAlign='center';x.textBaseline='middle';x.font='180px "Alfa Slab One"';const q=x.createLinearGradient(0,50,0,210);q.addColorStop(0,'#fff');q.addColorStop(.5,'#8fc3ee');q.addColorStop(.54,'#8a5a10');q.addColorStop(1,'#ffe26a');x.fillStyle=q;x.fillText('LARGADA',W/2,138,1300)});
    for(const s of[-1,1]){const m=new T.Mesh(new T.PlaneGeometry(2*w-1.2,1.75),new T.MeshStandardMaterial({map:bn,roughness:.6}));m.position.set(s*.42,H-.95,0);m.rotation.y=s*Math.PI/2;g.add(m)}
    g.position.set(p.x,p.y,p.z);g.rotation.y=Math.atan2(-p.tz,p.tx);scene.add(g);for(const s of[-1,1])this.solids.push({x:p.x-p.tz*s*w,z:p.z+p.tx*s*w,r:.6,y:p.y,h:H});
    // linha quadriculada
    const ln=canvasTex(512,64,(x)=>{for(let i=0;i<32;i++)for(let j=0;j<4;j++){x.fillStyle=(i+j)%2?'rgba(240,240,235,.9)':'rgba(15,15,18,.85)';x.fillRect(i*16,j*16,16,16)}});
    const lg=new T.PlaneGeometry(1.6,2*hw-.6,2,24);lg.rotateX(-Math.PI/2);lg.rotateY(g.rotation.y);const lp=lg.attributes.position;for(let i=0;i<lp.count;i++){const X=lp.getX(i)+p.x,Z=lp.getZ(i)+p.z;lp.setXYZ(i,X,this.h(X,Z)+(this.def.cidade?.075:.045),Z)}ln.rotation=Math.PI/2;ln.center.set(.5,.5);
    const lm=new T.Mesh(lg,new T.MeshStandardMaterial({map:ln,transparent:true,roughness:.9,polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false}));lm.receiveShadow=true;scene.add(lm);
    // setas nas curvas fortes e pilhas de pneus
    const ar=canvasTex(256,256,(x)=>{x.fillStyle='#f0b400';x.fillRect(0,0,256,256);x.fillStyle='#101114';for(const o of[0,100]){x.beginPath();x.moveTo(40+o,30);x.lineTo(90+o,30);x.lineTo(140+o,128);x.lineTo(90+o,226);x.lineTo(40+o,226);x.lineTo(90+o,128);x.fill()}});
    const sg=[],tg=[],tm=new T.MeshStandardMaterial({color:'#17181a',roughness:.85});let last=-99;
    const post=new T.BoxGeometry(.1,2.2,.1);post.translate(0,1.1,0);const tor=new T.TorusGeometry(.42,.2,8,16);tor.rotateX(Math.PI/2);
    for(let i=0;i<this.M;i+=3){const q=S[i];if(Math.abs(q.k)<.026||i-last<16)continue;last=i;const s=q.k>0?-1:1,d=hw+(this.def.arena?1.6:3.4),x=q.x-q.tz*s*d,z=q.z+q.tx*s*d;if(!this.def.arena&&!this.free(x,z,1))continue;const y=this.h(x,z);
      const n=new T.PlaneGeometry(1.7,1.7);if(q.k<0){const u=n.attributes.uv;for(let k=0;k<4;k++)u.setX(k,1-u.getX(k))}n.translate(0,2.1,.06);const M=new T.Matrix4().makeRotationY(Math.atan2(-q.tx,-q.tz));M.setPosition(x,y,z);n.applyMatrix4(M);sg.push(n);tg.push(post.clone().applyMatrix4(M));
      for(let k=0;k<3;k++)for(let h=0;h<3;h++){const c=tor.clone();c.translate((k-1)*1.25,.2+h*.4,.75);c.applyMatrix4(M);tg.push(c)}this.solids.push({x,z,r:1.1,y,h:2.2})}
    if(sg.length){const a=new T.Mesh(merge(sg),new T.MeshStandardMaterial({map:ar,roughness:.5,side:T.DoubleSide})),b=new T.Mesh(merge(tg),tm);a.castShadow=b.castShadow=b.receiveShadow=true;scene.add(a,b)}
  }
  makeProps(){
    const {S,M,hw,rand,scene}=this,cg=new T.ConeGeometry(.27,.85,18,1,true);cg.translate(0,.45,0);const bs=new T.BoxGeometry(.66,.06,.66);bs.translate(0,.03,0);const cone=merge([cg,bs]);cone.translate(0,-.3,0);
    const ct=canvasTex(64,64,x=>{x.fillStyle='#ee4a12';x.fillRect(0,0,64,64);x.fillStyle='#f4f4f0';x.fillRect(0,18,64,12)}),wd=canvasTex(128,128,(x)=>{const r=rng(2);for(let i=0;i<4;i++){x.fillStyle=['#a8774a','#96683e','#b08456','#9c7045'][i];x.fillRect(0,i*32,128,31);for(let k=0;k<26;k++){x.fillStyle=`rgba(60,35,15,${r()*.25})`;x.fillRect(r()*128,i*32+r()*30,10+r()*60,1)}}x.strokeStyle='#6d4826';x.lineWidth=14;x.strokeRect(7,7,114,114);x.beginPath();x.moveTo(10,10);x.lineTo(118,118);x.stroke()});
    const K=[{g:cone,m:new T.MeshStandardMaterial({map:ct,roughness:.6}),r:.3},{g:new T.BoxGeometry(1.15,1.15,1.15),m:new T.MeshStandardMaterial({map:wd,roughness:.85}),r:.575}],list=[[],[]];
    const add=(k,x,z,up=0)=>list[k].push({k,x0:x,z0:z,up,p:new T.Vector3(),v:new T.Vector3(),q:new T.Quaternion(),w:new T.Vector3(),on:false});
    for(let i=20;i<M-10;i+=9){const p=S[i];if(Math.abs(p.k)>.014)for(const s of[-1,1]){const d=hw-(this.def.cidade?.9:.2);add(0,p.x-p.tz*s*d,p.z+p.tx*s*d)}}
    for(let c=0;c<(this.def.arena?5:9);c++){const i=(M*(c+.45)/(this.def.arena?5:9)|0)%M,p=S[i];if(this.featAt(i*this.ds)>.05)continue;const s=rand()<.5?-1:1,d=hw*.62,x=p.x-p.tz*s*d,z=p.z+p.tx*s*d;for(let a=0;a<3;a++)add(1,x+p.tx*(a-1)*1.2,z+p.tz*(a-1)*1.2,0);for(let a=0;a<2;a++)add(1,x+p.tx*(a-.5)*1.2,z+p.tz*(a-.5)*1.2,1);add(1,x,z,2)}
    this.propM=K.map((k,i)=>{const I=new T.InstancedMesh(k.g,k.m,Math.max(1,list[i].length));I.count=list[i].length;I.castShadow=I.receiveShadow=true;I.frustumCulled=false;scene.add(I);return I});this.propR=K.map(k=>k.r);this.propL=list;this.resetProps();
  }
  resetProps(){const m=new T.Matrix4(),o=new T.Vector3(1,1,1);this.propL.forEach((l,k)=>{l.forEach((p,i)=>{const r=this.propR[k];p.p.set(p.x0,this.h(p.x0,p.z0)+r+p.up*r*2,p.z0);p.q.identity();p.v.set(0,0,0);p.w.set(0,0,0);p.on=false;p.hit=false;m.compose(p.p,p.q,o);this.propM[k].setMatrixAt(i,m)});this.propM[k].instanceMatrix.needsUpdate=true})}
  stepProps(dt,trucks,onHit){const m=new T.Matrix4(),o=new T.Vector3(1,1,1),dq=new T.Quaternion(),ax=new T.Vector3();
    this.propL.forEach((l,k)=>{const r=this.propR[k];let dirty=false;l.forEach((p,i)=>{
      for(const t of trucks){const dx=p.p.x-t.p.x,dz=p.p.z-t.p.z,dy=p.p.y-t.p.y;if(dx*dx+dz*dz<(2.35+r)**2&&dy<1.7&&dy>-2.6){const sp=t.v.length();if(sp<1)continue;const d=Math.hypot(dx,dz)||1;p.on=true;p.v.set(t.v.x*1.05+dx/d*(2+sp*.22),2.2+sp*.28*Math.random()+1,t.v.z*1.05+dz/d*(2+sp*.22));p.w.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(6+sp);if(!p.hit){p.hit=true;onHit(t,k,p)}
        if(p.up<2&&k)for(const q of l)if(!q.on&&Math.abs(q.x0-p.x0)<2.6&&Math.abs(q.z0-p.z0)<2.6)q.on=true}}
      if(!p.on)return;dirty=true;p.v.y-=15*dt;p.p.addScaledVector(p.v,dt);const g=this.h(p.p.x,p.p.z)+r*.95;if(p.p.y<g){p.p.y=g;if(p.v.y<0)p.v.y*=-.36;const f=Math.exp(-3.2*dt);p.v.x*=f;p.v.z*=f;p.w.multiplyScalar(f);if(p.v.lengthSq()<.05)p.on=false}
      const w=p.w.length();if(w>.01){dq.setFromAxisAngle(ax.copy(p.w).divideScalar(w),w*dt);p.q.premultiply(dq)}m.compose(p.p,p.q,o);this.propM[k].setMatrixAt(i,m)});if(dirty)this.propM[k].instanceMatrix.needsUpdate=true})}

  update(dt,cam,trucks){this.time.value+=dt;if(this.cheer)this.cheer.value=Math.max(0,this.cheer.value-dt*.35);
    for(const c of this.chunks){const d=Math.max(0,Math.hypot(c.cx-cam.position.x,c.cz-cam.position.z)-18)*this.q.lod,l=d<48?0:d<110?1:2;if(c.l!==l){c.l=l;c.geometry.setIndex(this.lod[l])}}
    this.updateTrees(cam);if(this.grassU){const f=cam.getWorldDirection(new T.Vector3());f.y=0;f.normalize();this.grassU.gC.value.copy(cam.position).addScaledVector(f,24)}
    this.terrU.tr.value.forEach((v,i)=>{const t=trucks[i];if(t){const g=t.p.y-this.h(t.p.x,t.p.z);v.set(t.p.x,t.p.z,1-smooth(1.6,4,g),0)}else v.set(0,0,0,0)})}
  dispose(){const done=new Set();this.scene.traverse(o=>{for(const m of[].concat(o.material||[])){if(done.has(m))continue;done.add(m);for(const k in m)if(m[k]?.isCanvasTexture)m[k].dispose();for(const k in m.uniforms||{})if(m.uniforms[k].value?.isCanvasTexture)m.uniforms[k].value.dispose();m.dispose()}});this.grassU?.gH.value.dispose();disposeTree(this.scene);this.envRT.dispose();this.ceuRT?.dispose();this.espelho?.rt.dispose();this.procT?.forEach(t=>t.dispose());this.sun.shadow.map?.dispose()}
}

function nonIdx(g){const n=g.toNonIndexed();n.computeVertexNormals();return n}
function weld(g){const p=g.attributes.position,map=new Map(),v=[],I=[];for(let i=0;i<p.count;i++){const k=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1e3)).join();let o=map.get(k);if(o===undefined){o=v.length/3;map.set(k,o);v.push(p.getX(i),p.getY(i),p.getZ(i))}I.push(o)}const n=new T.BufferGeometry();n.setAttribute('position',new T.Float32BufferAttribute(v,3));n.setIndex(I);return n}

// Sedã velho: casco contínuo por seções
function sedan(){
  const st=[],C=[],I=[],p=[];const top=u=>u>2.1?lerp(.82,.6,(u-2.1)/.15):u>.95?lerp(.94,.82,(u-.95)/1.15):u>.3?lerp(1.42,.94,(u-.3)/.65):u>-.85?1.42+.03*Math.sin((u+.85)/1.15*3.14):u>-1.45?lerp(1.0,1.42,(u+1.45)/.6):u>-2.1?1.0:lerp(1.0,.62,(-2.1-u)/.15);
  const US=[-2.25,-2.2,-2.1,-1.75,-1.45,-1.25,-1.05,-.85,-.5,-.28,-.22,0,.3,.52,.74,.95,1.3,1.7,2.1,2.2,2.25],sh=.86;
  for(const u of US){const t=top(u),cab=t>1.02,e=Math.abs(u)>2.15?.93:1,s=Math.min(sh,t-.06);const R=[[-.82,.24],[-.9,.36],[-.93,.6],[-.88,s],[cab?-.66:-.78,cab?lerp(s,t,.94):t-.02],[cab?-.5:-.5,t],[0,t+.025],[.5,t],[cab?.66:.78,cab?lerp(s,t,.94):t-.02],[.88,s],[.93,.6],[.9,.36],[.82,.24]];st.push(R.map(q=>[u,q[1],q[0]*e]))}
  const paint=[1,1,1],glass=[.018,.022,.028],blk=[.02,.02,.02],tri=(a,b,c,col)=>{for(const q of[a,b,c]){p.push(...q);C.push(...col)}},quad=(a,b,c,d,col)=>{tri(a,b,c,col);tri(a,c,d,col)};
  const mix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
  for(let i=0;i<st.length-1;i++)for(let k=0;k<12;k++){const a=st[i][k],b=st[i+1][k],c=st[i+1][k+1],d=st[i][k+1],u=(US[i]+US[i+1])/2,side=k===3||k===8,topf=k>=4&&k<=7;let col=paint;
    if(side&&u>-1.3&&u<.8&&!(u>-.29&&u<-.2))col=glass;if(topf&&((u>.33&&u<.92)||(u<-.88&&u>-1.4)))col=glass;if(k===0||k===11)col=blk;quad(a,d,c,b,col)}
  const cap=(R,f)=>{for(let k=1;k<11;k++)f?tri(R[0],R[k+1],R[k],paint):tri(R[0],R[k],R[k+1],paint)};cap(st[0],1);cap(st.at(-1),0);
  const box=(x,y,z,a,b,c,col)=>{const g=new T.BoxGeometry(a,b,c).toNonIndexed(),q=g.attributes.position;for(let i=0;i<q.count;i++){p.push(q.getX(i)+x,q.getY(i)+y,q.getZ(i)+z);C.push(...col)}};
  for(const s of[-1,1]){box(2.25,.66,s*.62,.06,.16,.34,[.9,.9,.85]);box(-2.25,.7,s*.64,.06,.18,.32,[.5,.02,.02]);box(0,.5,s*.935,3.6,.04,.02,[.1,.1,.1])}box(2.3,.42,0,.12,.17,1.7,[.35,.35,.37]);box(-2.3,.42,0,.12,.17,1.7,[.35,.35,.37]);box(2.26,.64,0,.05,.18,.78,blk);
  for(const x of[-1.38,1.4])for(const s of[-1,1]){const w=new T.CylinderGeometry(.33,.33,.24,18).toNonIndexed();w.rotateX(Math.PI/2);w.translate(x,.3,s*.83);const q=w.attributes.position;for(let i=0;i<q.count;i++){p.push(q.getX(i),q.getY(i),q.getZ(i));C.push(.02,.02,.022)}const h=new T.CylinderGeometry(.18,.18,.26,12).toNonIndexed();h.rotateX(Math.PI/2);h.translate(x,.3,s*.835);const r=h.attributes.position;for(let i=0;i<r.count;i++){p.push(r.getX(i),r.getY(i),r.getZ(i));C.push(.4,.4,.42)}
    const ar=new T.CylinderGeometry(.41,.41,.02,20).toNonIndexed();ar.rotateX(Math.PI/2);ar.translate(x,.36,s*.932);const z=ar.attributes.position;for(let i=0;i<z.count;i++){p.push(z.getX(i),z.getY(i),z.getZ(i));C.push(.012,.012,.012)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));
  crease(g,.72);return g;
}
// Normais suaves, mantendo as quinas
function crease(g,cos){const p=g.attributes.position,n=p.count,f=[],map=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),o=new Float32Array(n*3);for(let i=0;i<n;i+=3){a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1).sub(a);c.fromBufferAttribute(p,i+2).sub(a);const q=b.clone().cross(c),l=q.length();f.push({q,u:q.clone().divideScalar(l||1)})}
  const key=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*500)).join();for(let i=0;i<n;i++){const k=key(i);if(!map.has(k))map.set(k,[]);map.get(k).push(i/3|0)}
  for(let i=0;i<n;i++){const u=f[i/3|0].u;a.set(0,0,0);for(const t of map.get(key(i)))if(f[t].u.dot(u)>cos)a.add(f[t].q);a.normalize();o[i*3]=a.x;o[i*3+1]=a.y;o[i*3+2]=a.z}g.setAttribute('normal',new T.BufferAttribute(o,3))}
