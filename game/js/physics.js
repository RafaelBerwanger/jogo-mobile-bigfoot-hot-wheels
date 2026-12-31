import * as T from 'three';
import {clamp,lerp,smooth} from './util.js';
import {TIRE_R as R,AXLE,TRACK} from './truck.js';
import {SIZE} from './world.js';
import {grade} from './cidade.js';
const V=()=>new T.Vector3(),G=12.8; // gravidade um pouco "de videogame"
const f=V(),u=V(),r=V(),a=V(),b=V(),c=V(),n=V(),F=V(),Tq=V(),pt=V(),vel=V(),wf=V(),wr=V(),iq=new T.Quaternion(),dq=new T.Quaternion();
const OFF=[-.72,-.42,0,.42,.72].map(k=>[k*R,Math.sqrt(1-k*k)*R]);
// Pontos do casco (relativos ao centro de massa)
const HULL=[[2.8,.35,.9],[2.8,.35,-.9],[-2.75,.35,.9],[-2.75,.35,-.9],[.3,1.82,.72],[.3,1.82,-.72],[-.75,1.82,.72],[-.75,1.82,-.72],[2.5,1.1,.85],[2.5,1.1,-.85],[-2.6,1.15,.9],[-2.6,1.15,-.9],[0,-.2,0]].map(p=>new T.Vector3(...p));
export class Body{
  constructor(spec,world){this.spec=spec;this.world=world;this.p=V();this.q=new T.Quaternion();this.v=V();this.o=V();this.anchorY=.42;this.m=4600*spec.weight;this.I=V().set(this.m*.95,this.m*2.7,this.m*2.5);
    this.w=[0,1,2,3].map(i=>({x:i<2?AXLE:-AXLE,z:i%2?TRACK:-TRACK,L:.92,on:false,steer:0,rot:0,av:0,c:0,load:0,slip:0,cp:V()}));
    this.in={gas:0,brake:0,steer:0,turbo:0};this.air=0;this.flip=0;this.roll=0;this.st=0;this.turbo=1;this.speed=0;this.upside=0;this.events=[];this.grip=spec.grip*(world.def.grip||1);this.braking=false;this.hitCool=0;this.maxAir=0}
  place(x,z,yaw){this.p.set(x,this.world.h(x,z)+1.7,z);this.q.setFromAxisAngle(a.set(0,1,0),yaw);
    // alinha ao terreno
    this.world.normal(x,z,n);iq.setFromUnitVectors(a.set(0,1,0),n);this.q.premultiply(iq);this.v.set(0,0,0);this.o.set(0,0,0);this.upside=this.air=this.flip=this.roll=0;this.w.forEach(w=>{w.L=.92;w.av=0})}
  step(dt){
    const W=this.world,I=this.in,m=this.m;f.set(1,0,0).applyQuaternion(this.q);u.set(0,1,0).applyQuaternion(this.q);r.set(0,0,1).applyQuaternion(this.q);
    F.set(0,-G*m,0);Tq.set(0,0,0);const sp=this.v.dot(f);this.speed=sp;const as=Math.abs(sp);
    const lim=lerp(.55,.13,clamp(as/30,0,1));this.st=lerp(this.st,I.steer*lim,1-Math.exp(-dt*7));
    let on=0;const turbo=I.turbo&&this.turbo>0&&I.gas>0?1:0;this.usingTurbo=turbo;
    // aderência ao freio/ré
    let drive=0;this.braking=false;const top=(29+turbo*10)*this.spec.power,P=this.spec.power*(1+turbo*.75);
    if(I.gas>0)drive=I.gas*Math.min(9.6,260/Math.max(as,1))*P*m*(sp>top?0:1);let brk=0;
    if(I.brake>0){if(sp>1.2){brk=I.brake*13*m;this.braking=true}else if(sp>-9)drive=-I.brake*7.5*m}
    if(!I.gas&&!I.brake)brk=1.5*m;
    // freio de mão: trava as rodas de trás e solta a traseira
    const mao=I.hand&&as>3?1:0,freioAr=Math.max(I.brake,I.hand||0);if(I.hand)this.braking=true;
    for(let i=0;i<4;i++){const w=this.w[i],front=i<2;w.steer=(front?1:-.55*(1-clamp(as/16,0,1)))*this.st;
      a.set(w.x,this.anchorY,w.z).applyQuaternion(this.q).add(this.p); // ancoragem
      w.on=false;const uy=u.y;let L=1.05;
      if(uy>.25){const cx=a.x-u.x*w.L,cz=a.z-u.z*w.L,fh=Math.hypot(f.x,f.z)||1,fx=f.x/fh,fz=f.z/fh;let yc=-1e9,k=2,car=null;
        for(let q=0;q<5;q++){const y=W.surf(cx+fx*OFF[q][0],cz+fz*OFF[q][0])+OFF[q][1];if(y>yc){yc=y;k=q;car=W.hit}}
        // segundo ponto na largura do pneu
        const yo=W.surf(cx+r.x*w.z*.3,cz+r.z*w.z*.3)+R;if(yo>yc){yc=yo;k=2;car=W.hit||car}
        const need=(a.y-yc)/uy;if(need<1.05){L=Math.max(need,.25);w.on=true;on++;
          const comp=1.05-need,cv=clamp((w.L-need)/dt,-9,9);let N=comp*m*31*(comp>.62?1+3*(comp-.62):1)+cv*m*(cv>0?1.75:2.3);N=clamp(N,0,m*34);w.load=N;
          const ox=OFF[k][0];if(k===2){W.normal(cx,cz,n);if(car)n.set(0,1,0)}else{n.set(-fx*ox,OFF[k][1],-fz*ox).normalize();W.normal(cx+fx*ox,cz+fz*ox,b);if(!car)n.lerp(b,.6).normalize();else n.y+=.8,n.normalize()}
          pt.set(cx,yc-R*.9,cz).sub(this.p);w.cp.set(cx+n.x*-R,yc-R,cz);F.addScaledVector(n,N);Tq.add(b.crossVectors(pt,c.copy(n).multiplyScalar(N)));
          if(car&&N>m*1.6&&car.crush<1){const old=car.crush;W.setCrush(car,Math.min(1,old+dt*3.2*Math.min(3,N/m/4)));if(old===0)this.events.push({k:'crush'})}
          // atrito
          vel.copy(this.o).cross(pt).add(this.v);const cs=Math.cos(w.steer),sn=Math.sin(w.steer);wf.copy(f).multiplyScalar(cs).addScaledVector(r,sn);wf.addScaledVector(n,-wf.dot(n)).normalize();wr.crossVectors(wf,n).normalize();
          const vl=vel.dot(wr),vf=vel.dot(wf),mu=1.18*this.grip,cap=mu*(N*.55+m*G*.25*.45)*(mao&&!front?.40:1);let fl=-vl*m*2.6,ff=drive/4*(mao&&!front?.35:1);if(mao&&!front)ff-=Math.sign(vf)*m*1.1;if(brk)ff+=-Math.sign(vf)*Math.min(brk/4,Math.abs(vf)*m*.25/dt*.5);ff-=vf*m*.012;
          const mag=Math.hypot(fl,ff);w.slip=Math.max(0,mag/cap-1)+(Math.abs(vl)>3?.4:0)+(mao&&!front?.5:0);if(mag>cap){const s=cap/mag;fl*=s;ff*=Math.max(s,.7)}
          c.copy(wr).multiplyScalar(fl);F.add(c);b.copy(pt).addScaledVector(u,.72);Tq.add(vel.crossVectors(b,c)); // força lateral aplicada mais alto: não capota à toa
          c.copy(wf).multiplyScalar(ff);F.add(c);b.copy(pt).addScaledVector(u,turbo?.2:.5);Tq.add(vel.crossVectors(b,c));
          w.av=vf/R+(drive>0?w.slip*5:0)*Math.sign(drive||1)}}
      if(!w.on){w.load=0;w.slip=0;const tgt=drive?(drive>0?44:-12):w.av*.98;w.av+=(tgt-w.av)*Math.min(1,dt*3)}
      w.L=lerp(w.L,L,L<w.L?1:1-Math.exp(-dt*9));w.rot+=w.av*dt}
    this.grounded=on;
    // casco no chão
    let hull=0;for(const h of HULL){pt.copy(h).applyQuaternion(this.q);const x=this.p.x+pt.x,y=this.p.y+pt.y,z=this.p.z+pt.z,g=W.h(x,z),d=g-y;if(d>0){hull++;W.normal(x,z,n);vel.copy(this.o).cross(pt).add(this.v);const vn=vel.dot(n),N=Math.max(0,Math.min(d,.6)*m*62-vn*m*2.6);c.copy(n).multiplyScalar(N);vel.addScaledVector(n,-vn);const l=vel.length();if(l>.01)c.addScaledVector(vel,-Math.min(.55*N,l*m*1.5)/l);F.add(c);Tq.add(b.crossVectors(pt,c));if(vn<-4&&this.hitCool<=0){this.events.push({k:'thud',v:-vn});this.hitCool=.35}}}
    this.hitCool-=dt;this.hull=hull;
    // no ar
    if(!on&&!hull){this.air+=dt;this.maxAir=Math.max(this.maxAir,this.air);const wp=this.o.dot(r);this.flip+=wp*dt;this.roll+=this.o.dot(f)*dt;
      if(freioAr>0&&this.air>.12){const t=clamp((7.4*freioAr-wp)*5,-12,26);Tq.addScaledVector(r,t*this.I.z)}
      else if(I.gas&&I.turbo&&this.air>.12&&this.frontflip){Tq.addScaledVector(r,clamp((-5.4-wp)*3.2,-14,9)*this.I.z)}
      else{ // endireita sozinho seguindo o voo
        W.normal(this.p.x+this.v.x*.35,this.p.z+this.v.z*.35,n);n.lerp(a.set(0,1,0),.45).normalize();if(u.y>-.35||Math.abs(this.flip)<1){b.crossVectors(u,n);Tq.addScaledVector(b,m*2.5*(Math.abs(this.flip)>3?26:8))}else Tq.addScaledVector(r,clamp((Math.sign(this.flip)*4-wp)*2,-9,9)*this.I.z);Tq.addScaledVector(this.o,-m*2.5*(Math.abs(this.flip)>3&&u.y>.2?8:2.4))}
      Tq.addScaledVector(a.set(0,1,0),-I.steer*m*2.6*1.1)}
    else{if(this.air>.45&&on>=1){this.events.push({k:'land',air:this.air,flip:this.flip,roll:this.roll,v:-this.v.y,ok:u.y>.5})}this.hullT=on?0:(this.hullT||0)+dt;if(on>=1||this.hullT>.5){this.air=0;this.flip=0;this.roll=0}}
    // ajuda na curva
    if(on>=2){const want=-sp*Math.tan(this.st)*1.35/(2*AXLE)*Math.min(1,this.grip+.1)*(mao?1.7*clamp(1.35-Math.atan2(Math.abs(this.v.dot(r)),as)/.62,-.6,1):1),cur=this.o.dot(u),mx=mao?2.1:1.75;Tq.addScaledVector(u,(clamp(want,-mx,mx)-cur)*this.I.y*5.5*(on/4));
      Tq.addScaledVector(f,-this.o.dot(f)*this.I.x*1.6);F.addScaledVector(u,-as*as*m*.0022)}
    // integra
    this.v.addScaledVector(F,dt/m);this.v.multiplyScalar(1-.012*dt);iq.copy(this.q).invert();b.copy(Tq).applyQuaternion(iq);b.x/=this.I.x;b.y/=this.I.y;b.z/=this.I.z;b.applyQuaternion(this.q);this.o.addScaledVector(b,dt);this.o.multiplyScalar(Math.exp(-dt*(on?1.1:.12)));const ol=this.o.length();if(ol>8)this.o.multiplyScalar(8/ol);
    this.p.addScaledVector(this.v,dt);if(ol>1e-5){dq.setFromAxisAngle(a.copy(this.o).divideScalar(this.o.length()),this.o.length()*dt);this.q.premultiply(dq).normalize()}
    // limites, árvores e pedras
    this.solids(dt);
    this.turbo=clamp(this.turbo+(turbo?-dt*.34:dt*.085),0,1);
    u.set(0,1,0).applyQuaternion(this.q);if((u.y<.35||hull>3)&&this.v.length()<3.5)this.upside+=dt;else this.upside=Math.max(0,this.upside-dt*2);
  }
  bounce(nx,nz,pen,e=.3){this.p.x+=nx*pen;this.p.z+=nz*pen;const vn=this.v.x*nx+this.v.z*nz;if(vn<0){this.v.x-=nx*vn*(1+e);this.v.z-=nz*vn*(1+e);if(vn<-3&&this.hitCool<=0){this.events.push({k:'thud',v:-vn});this.hitCool=.4}}}
  solids(dt){const W=this.world,A=W.def.arena,p=this.p;this.raspa=0;f.set(1,0,0).applyQuaternion(this.q);
    for(const o of[1.5,-1.5]){const x=p.x+f.x*o,z=p.z+f.z*o;
      if(W.def.cidade){const g=grade(W,this,x,z,1.75);if(g){const v=this.v.length();this.bounce(g.nx,g.nz,g.p,.18);
          // desliza pela lâmina: perde um pouco de velocidade e alinha a frente com a pista
          this.v.multiplyScalar(1-.55*dt);this.o.y+=Math.sign(o*(f.z*g.nx-f.x*g.nz))*Math.min(v,12)*.10*dt;this.raspa=v;this.raspaN=[x-g.nx*1.7,z-g.nz*1.7]}}
      else if(A){const ax=A.a-.6,bz=A.b-.6,e=Math.hypot(x/ax,z/bz);if(e>1){let nx=-x/(ax*ax),nz=-z/(bz*bz);const l=Math.hypot(nx,nz);nx/=l;nz/=l;this.bounce(nx,nz,Math.min(1,(e-1)*Math.min(ax,bz)),.25)}}
      else{const L=SIZE/2-14;if(x>L)this.bounce(-1,0,x-L,.1);if(x<-L)this.bounce(1,0,-L-x,.1);if(z>L)this.bounce(0,-1,z-L,.1);if(z<-L)this.bounce(0,1,-L-z,.1)}
      const S=this.near||[];for(const s of S){const dx=x-s.x,dz=z-s.z,q=s.r+1.35,d2=dx*dx+dz*dz;if(d2<q*q&&p.y<s.y+s.h+1.2){const d=Math.sqrt(d2)||1;this.bounce(dx/d,dz/d,q-d,.2)}}}
    if((this.nt=(this.nt||0)-1)<0){this.nt=30;this.near=W.solids.filter(s=>(s.x-p.x)**2+(s.z-p.z)**2<484)}}
}
export function collide(A,B){ // carro com carro: 3 esferas cada
  if(A.p.distanceToSquared(B.p)>49)return;const fa=V().set(1,0,0).applyQuaternion(A.q),fb=V().set(1,0,0).applyQuaternion(B.q);
  for(const i of[1.7,0,-1.7])for(const j of[1.7,0,-1.7]){a.copy(A.p).addScaledVector(fa,i);b.copy(B.p).addScaledVector(fb,j);c.subVectors(b,a);c.y*=.5;const d=c.length(),q=2.55;if(d<q&&d>.01){n.copy(c).divideScalar(d);n.y*=.3;n.normalize();const pen=(q-d)*.5;A.p.addScaledVector(n,-pen*.5);B.p.addScaledVector(n,pen*.5);const rv=vel.subVectors(B.v,A.v).dot(n);if(rv<0){const J=-rv*.62;A.v.addScaledVector(n,-J);B.v.addScaledVector(n,J);if(rv<-3.5){for(const t of[A,B])if(t.hitCool<=0){t.events.push({k:'thud',v:-rv});t.hitCool=.4}}}}}
}
