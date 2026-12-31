import * as T from 'three';
import {EffectComposer} from '../lib/postprocessing/EffectComposer.js';
import {RenderPass} from '../lib/postprocessing/RenderPass.js';
import {ShaderPass} from '../lib/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from '../lib/postprocessing/UnrealBloomPass.js';
import {CARS,TRACKS} from './config.js';
import {World} from './world.js';
import {buildTruck} from './truck.js';
import {Body,collide} from './physics.js';
import {FX} from './fx.js';
import {Sound} from './audio.js';
import {clamp,lerp,smooth,bytes} from './util.js';

const $=id=>document.getElementById(id),V=(...a)=>new T.Vector3(...a);
const store={get(k,d){try{return JSON.parse(localStorage.getItem('pisafundo.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('pisafundo.'+k,JSON.stringify(v))}catch{}}};
const opt=Object.assign({gfx:'auto',level:0,help:false,tape:true,mute:false},store.get('opt',{}));
const sel=Object.assign({car:0,track:0,mode:'race'},store.get('sel',{}));if(!TRACKS[sel.track])sel.track=0;if(!CARS[sel.car])sel.car=0;

// ── Qualidade gráfica ─────────────────────────────────────────
const toque=matchMedia('(pointer:coarse)').matches,Q={ultra:{esp:.6,cada:1,luz:1,pr:2,shadow:toque?3072:4096,trees:32,treeDist:64,grass:1,particles:420,skids:320,lod:.8,post:true},medio:{esp:.4,cada:2,luz:1,pr:1.35,shadow:2048,trees:20,treeDist:46,grass:.6,particles:280,skids:220,lod:1,post:true},leve:{esp:0,cada:1,luz:0,pr:1,shadow:1024,trees:12,treeDist:32,grass:.25,particles:160,skids:120,lod:1.6,post:false}};
const small=Math.min(screen.width,screen.height)<500,weak=(navigator.hardwareConcurrency||4)<=4;
const pick=()=>opt.gfx==='auto'?(weak?'medio':'ultra'):opt.gfx;
let q=Q[pick()],renderer,composer,bloom,grade,camera=new T.PerspectiveCamera(58,1,.25,2600),pr=1;
try{renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'})}catch(e){fail('Este aparelho não conseguiu abrir gráficos 3D (WebGL). Tente em outro navegador, como Chrome ou Safari atualizado.')}
function fail(t){$('load').hidden=false;$('loadmsg').textContent=t;$('bar').hidden=true;throw Error(t)}
// Sombra suave: nesta versão do Three.js o PCFSoftShadowMap foi retirado e o PCFShadowMap já é o filtro suave (usa shadow.radius)
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;

// Névoa com espalhamento: a bruma clareia e esquenta na direção do sol (vale para todo material PBR)
T.ShaderChunk.fog_fragment=T.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',`vec3 corNevoa=fogColor;
#if defined(STANDARD) && NUM_DIR_LIGHTS > 0
 float raio=max(dot(normalize(-vViewPosition),directionalLights[0].direction),0.);corNevoa+=directionalLights[0].color*(pow(raio,5.)*.045+pow(raio,40.)*.07);
#endif
 gl_FragColor.rgb=mix(gl_FragColor.rgb,corNevoa,fogFactor);`);

const Grade={uniforms:{tDiffuse:{value:null},ex:{value:1},t:{value:0},sp:{value:0},px:{value:new T.Vector2()},gs:{value:new T.Vector3(1,1,1)},gh:{value:new T.Vector3(1,1,1)}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
fragmentShader:`varying vec2 u;uniform sampler2D tDiffuse;uniform float ex,t,sp;uniform vec2 px;uniform vec3 gs,gh;
vec3 R(vec3 v){vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return a/b;}
vec3 aces(vec3 c){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);return clamp(B*R(A*(c*ex/.6)),0.,1.);}
void main(){vec2 d=u-.5;float r=dot(d,d);vec3 c;
 // borrão de velocidade só nas bordas
 float k=sp*smoothstep(.06,.5,r)*.035;if(k>.0005){c=vec3(0.);for(int i=0;i<6;i++)c+=texture2D(tDiffuse,u-d*k*float(i)/5.*2.).rgb;c/=6.;}
 else{vec3 m=texture2D(tDiffuse,u).rgb;vec3 n=texture2D(tDiffuse,u+vec2(px.x,0.)).rgb+texture2D(tDiffuse,u-vec2(px.x,0.)).rgb+texture2D(tDiffuse,u+vec2(0.,px.y)).rgb+texture2D(tDiffuse,u-vec2(0.,px.y)).rgb;c=max(vec3(0.),m+(min(m,vec3(2.))-min(n*.25,vec3(2.)))*.22);}
 c=aces(c);c=pow(c,vec3(1./2.2));float lu=dot(c,vec3(.3,.59,.11));c*=mix(gs,gh,smoothstep(.12,.75,lu)); // sombras e luzes com tons diferentes
 c=mix(vec3(lu),c,1.10);c=mix(c,c*c*(3.-2.*c),.16);
 c*=1.-.62*r;float g=fract(sin(dot(gl_FragCoord.xy+t*61.,vec2(12.9898,78.233)))*43758.5453);c+=(g-.5)*.022;gl_FragColor=vec4(c,1.);}`};
function fecharPost(){composer?.passes.forEach(p=>p.dispose?.());composer?.dispose();composer=null}
function makePost(){fecharPost();if(!q.post)return;const rt=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:4});composer=new EffectComposer(renderer,rt);composer.addPass(new RenderPass(world.scene,camera));
  bloom=new UnrealBloomPass(new T.Vector2(256,256),world.def.arena?.42:world.def.cidade?.34:.26,.55,1.7);composer.addPass(bloom);grade=new ShaderPass(Grade);composer.addPass(grade);const g=world.def.grade;grade.uniforms.gs.value.set(...g[0]);grade.uniforms.gh.value.set(...g[1])}
function resize(){const w=innerWidth,h=innerHeight;renderer.setPixelRatio(pr);renderer.setSize(w,h,false);if(composer){composer.setPixelRatio(pr);composer.setSize(w,h);bloom.setSize(w*pr*.5,h*pr*.5);grade.uniforms.px.value.set(1/(w*pr),1/(h*pr))}if(world?.espelho){world.espelho.liga.value=q.esp?1:0;world.espelho.tamanho(w*pr*q.esp,h*pr*q.esp)}camera.aspect=w/h;camera.updateProjectionMatrix();document.body.classList.toggle('tall',h>w)}
addEventListener('resize',resize);

// ── Estado ────────────────────────────────────────────────────
let world,fx,trucks=[],me,state='load',prev='',clock=0,raceT=0,count=0,score=0,combo=0,comboT=0,cam={mode:0,yaw:0,p:V(),l:V(),shake:0,orbit:2.45,oy:.2,od:9.5,f:0,drag:false},best=store.get('best',{}),finished=[],showT=0,loading=0;
const snd=new Sound();snd.on=!opt.mute;

async function loadTrack(){
  const id=++loading,def=TRACKS[sel.track];state='load';snd.idle();$('load').hidden=false;$('loadname').textContent=def.name;$('loadmsg').textContent='Preparando a pista…';document.body.dataset.state='load';prog(.03);await new Promise(r=>setTimeout(r,30));
  try{if(world){trucks.forEach(t=>{world.scene.remove(t.vis.root);t.vis.dispose()});trucks=[];world.dispose();world=null}
    q=Q[pick()];pr=Math.min(devicePixelRatio||1,q.pr);const w=new World(def,renderer,q);await w.build(prog);if(id!==loading){w.dispose();return}world=w;fx=new FX(world,q);
    renderer.toneMappingExposure=def.exposure;Grade.uniforms.ex.value=def.exposure;makePost();if(grade)grade.uniforms.ex.value=def.exposure;setTrucks();acender();resize();
    toGrid();camera.position.set(world.S[0].x,world.S[0].y+4,world.S[0].z);orbitCam(1);world.follow(me.b.p,0,0);world.updateTrees(camera,true);try{await renderer.compileAsync(world.scene,camera)}catch{}prog(1);
  }catch(e){console.error(e);$('loadmsg').textContent='Não deu para carregar a pista. Verifique a internet e abra a página de novo.';$('bar').hidden=true;return}
  if(id!==loading)return;$('load').hidden=true;go('menu')}
function prog(p){$('fill').style.width=Math.round(p*100)+'%'}
// Faróis de verdade: um facho e uma luz vermelha de freio, sempre no carro do jogador
let farol,freio;const fp=V();
function acender(){farol=freio=null;if(!q.luz)return;farol=new T.SpotLight('#ffeccb',0,75,.50,.75,1.7);freio=new T.PointLight('#ff2412',0,9,2);world.scene.add(farol,farol.target,freio)}
function iluminar(){if(!farol)return;const b=me.b;farol.position.copy(fp.set(2.9,.85,0).applyQuaternion(b.q).add(b.p));farol.target.position.copy(fp.set(20,-1.1,0).applyQuaternion(b.q).add(b.p));farol.intensity=world.def.farol||300;freio.position.copy(fp.set(-4.1,.35,0).applyQuaternion(b.q).add(b.p));freio.intensity=b.braking?9:.8}
function setTrucks(){trucks.forEach(t=>{world.scene.remove(t.vis.root);t.vis.dispose()});const others=CARS.map((_,i)=>i).filter(i=>i!==sel.car),ids=[sel.car,...others.slice(0,3)];
  trucks=ids.map((ci,i)=>{const spec=CARS[ci],vis=buildTruck(spec,world.def.dust),b=new Body(spec,world);world.scene.add(vis.root);if(vis.tape)vis.tape.visible=opt.tape;return{spec,vis,b,i,ai:i>0,idx:0,prog:0,lane:[0,-2.6,2.4,.4][i],skill:1,stuck:0,done:0,name:spec.name}});me=trucks[0]}
function toGrid(){ // largada 2x2, atrás da linha
  const M=world.M,slots=sel.mode==='race'||state==='load'||state==='menu'?[[9,-2.9],[9,2.9],[18,-2.9],[18,2.9]]:[[9,0],[0,0],[0,0],[0,0]];const order=state==='count'&&sel.mode==='race'?[2,0,1,3]:[0,1,2,3];
  trucks.forEach((t,i)=>{let[bk,lt]=slots[order[i]];if(state==='menu'||state==='load')bk+=20;const k=(M-Math.round(bk/world.ds)+M)%M,s=world.S[k];t.b.place(s.x-s.tz*lt,s.z+s.tx*lt,Math.atan2(-s.tz,s.tx));t.idx=k;t.prog=k-M;t.done=0;t.stuck=0;t.lapT=0;t.off=0;t.vis.dirt.value=state==='menu'||state==='load'?.12:t.vis.dirt.value;t.b.turbo=1;Object.assign(t.b.in,{gas:0,brake:0,steer:0,turbo:0,hand:0});t.b.ri=-1;t.b.raspa=0;t.voltaN=0;t.voltaT=0;
    const on=i===0||sel.mode==='race'||world.def.id&&(state==='menu'||state==='load');t.active=on;t.vis.root.visible=on;for(let n=0;n<60;n++)if(on)t.b.step(1/120);t.b.v.set(0,0,0);t.b.events.length=0;t.vis.pose(t.b)})}

// ── Telas ─────────────────────────────────────────────────────
function go(s){prev=state;state=s;document.body.dataset.state=s;for(const id of['menu','hud','pause','end','opts'])$(id).hidden=true;
  if(s==='menu'){$('menu').hidden=false;snd.idle();sel.mode=sel.mode;trucks.forEach(t=>t.vis.dirt.value=.12);world.resetCars();world.resetProps();toGrid();drawMenu()}
  if(s==='count'||s==='race')$('hud').hidden=false;if(s==='pause'){$('hud').hidden=false;$('pause').hidden=false;snd.idle()}if(s==='end'){$('end').hidden=false;snd.idle()}}
function start(){store.set('sel',sel);snd.start();world.resetCars();world.resetProps();state='count';toGrid();finished=[];score=0;combo=0;raceT=0;endT=0;showT=75;count=3.4;trucks.forEach((t,i)=>{t.skill=[.80,.92,1.03][opt.level]*(1+(.03-i*.018))});cam.yaw=heading(me.b);cam.snap=true;$('mapbox').hidden=false;$('pos').parentNode.hidden=sel.mode!=='race';$('pts').parentNode.hidden=sel.mode==='race';$('time').parentNode.hidden=sel.mode==='free';drawMap();go('count');lastN=9}
let lastN=9,endT=0;
function finish(){const me0=me;let h='',sub='';if(sel.mode==='race'){const rank=finished.indexOf(me0)+1;const k=TRACKS[sel.track].id,b=best[k];const T1=me.done,rec=!b||T1<b;if(rec){best[k]=T1;store.set('best',best)}
    h=rank===1?'Você venceu!':rank===2?'Segundo lugar!':rank===3?'Terceiro lugar!':'Quarto lugar';sub=(rec?'Novo recorde: ':'Seu tempo: ')+fmt(T1);const rest=trucks.filter(t=>!finished.includes(t)).sort((a,b)=>b.prog-a.prog);
    $('table').replaceChildren(...[...finished,...rest].map((t,i)=>{const r=document.createElement('li');r.className=t===me?'me':'';const a=document.createElement('b'),n=document.createElement('span'),m=document.createElement('i');a.textContent=i+1+'º';n.textContent=t.name;m.textContent=t.done?fmt(t.done):'na pista';r.append(a,n,m);return r}));if(rank===1){snd.good();snd.cheer()}}
  else{const k=TRACKS[sel.track].id+'.show',b=best[k]||0;if(score>b){best[k]=score;store.set('best',best)}h=score+' pontos';sub=score>b?'Novo recorde do show!':'Recorde: '+b+' pontos';$('table').replaceChildren();snd.cheer()}
  $('endh').textContent=h;$('endsub').textContent=sub;go('end')}
const fmt=t=>{const m=t/60|0,s=t%60;return m+':'+s.toFixed(1).padStart(4,'0').replace('.',',')};
const heading=b=>{const f=V(1,0,0).applyQuaternion(b.q);return Math.atan2(-f.z,f.x)};

// ── Controles ─────────────────────────────────────────────────
const key={},touch={left:0,right:0,gas:0,brake:0,turbo:0,hand:0},ids=new Map();
addEventListener('keydown',e=>{if(e.repeat)return;key[e.code]=1;if(/Arrow|Space/.test(e.code)&&state!=='menu')e.preventDefault();if(state==='race'||state==='count'){if(e.code==='KeyR')rescue(me);if(e.code==='KeyC')nextCam();if(e.code==='KeyH')snd.horn();if(e.code==='KeyP'||e.code==='Escape')go('pause')}else if(state==='pause'&&(e.code==='KeyP'||e.code==='Escape'))go(count>0?'count':'race')});
addEventListener('keyup',e=>key[e.code]=0);addEventListener('blur',()=>{for(const k in key)key[k]=0;for(const k in touch)touch[k]=0;ids.clear();paint()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(state==='race'||state==='count'))go('pause');if(document.hidden)snd.ctx?.suspend?.();else snd.ctx?.resume?.()});
const pads=[...document.querySelectorAll('[data-k]')];
function hitPad(x,y){let b=null,bd=1e9;for(const p of pads){const r=p.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,d=Math.hypot(x-cx,y-cy);if(d<r.width*.78&&d<bd){bd=d;b=p.dataset.k}}return b}
function paint(){for(const k in touch)touch[k]=0;for(const k of ids.values())if(k)touch[k]=1;if(touch.turbo)touch.gas=1;for(const p of pads)p.classList.toggle('on',!!touch[p.dataset.k])}
const pd=$('pads');pd.addEventListener('pointerdown',e=>{e.preventDefault();ids.set(e.pointerId,hitPad(e.clientX,e.clientY));paint()});addEventListener('pointermove',e=>{if(ids.has(e.pointerId)){ids.set(e.pointerId,hitPad(e.clientX,e.clientY));paint()}});for(const n of['pointerup','pointercancel'])addEventListener(n,e=>{if(ids.delete(e.pointerId))paint()});
for(const n of['touchstart','touchmove'])pd.addEventListener(n,e=>e.preventDefault(),{passive:false});addEventListener('contextmenu',e=>e.preventDefault());addEventListener('gesturestart',e=>e.preventDefault());
let sSteer=0;function readInput(dt){const b=me.b.in;let s=(key.ArrowRight||key.KeyD||touch.right?1:0)-(key.ArrowLeft||key.KeyA||touch.left?1:0),g=key.ArrowUp||key.KeyW||touch.gas?1:0,k=key.ArrowDown||key.KeyS||touch.brake?1:0,h=key.Space||touch.hand?1:0,t=key.ShiftLeft||key.ShiftRight||touch.turbo?1:0;
  const gp=[...(navigator.getGamepads?.()||[])].find(Boolean);if(gp){if(Math.abs(gp.axes[0])>.12)s=gp.axes[0];g=Math.max(g,gp.buttons[7]?.value||0,gp.buttons[0]?.pressed?1:0);k=Math.max(k,gp.buttons[6]?.value||0);h=h||(gp.buttons[5]?.pressed?1:0);t=t||gp.buttons[1]?.pressed||gp.buttons[2]?.pressed}
  sSteer+=(s-sSteer)*Math.min(1,dt*(s?9:14));let st=sSteer;if(opt.help){if(!k)g=1;if(sel.mode==='race'){const a=aiSteer(me,1);st=clamp(st*1.1+a*(s?.25:.9),-1,1);if(cornerSpeed(me,.86)<me.b.speed-1&&me.b.grounded&&!t){g=.0}}}if(t)g=1;b.steer=st;b.gas=g;b.brake=k;b.turbo=t;b.hand=h}
// ── Pilotos rivais ────────────────────────────────────────────
const tf=V();function aiSteer(t,sk){const b=t.b,S=world.S,M=world.M,look=Math.round((8+Math.abs(b.speed)*.62)/world.ds),s=S[(t.idx+look)%M],hw=world.hw*.55,lane=clamp(t.ai?t.lane:0,-hw,hw),x=s.x-s.tz*lane-b.p.x,z=s.z+s.tx*lane-b.p.z;tf.set(1,0,0).applyQuaternion(b.q);const a=Math.atan2(tf.x*z-tf.z*x,tf.x*x+tf.z*z);return clamp(a*2.3,-1,1)}
function cornerSpeed(t,sk){const S=world.S,M=world.M,n=Math.round((10+t.b.speed*1.5)/world.ds);let v=60;for(let i=0;i<n;i+=3){const k=Math.abs(S[(t.idx+i)%M].k),lim=Math.sqrt(11.5*t.b.grip/Math.max(k,.002))*sk;v=Math.min(v,lim+i*world.ds*.16)}return v}
function ai(t,dt){const b=t.b,I=b.in;const d=(t.prog-me.prog)*world.ds,rub=clamp(1-d*.0022,.80,1.13);let v=Math.min(cornerSpeed(t,t.skill),27*t.skill*rub);I.steer=aiSteer(t);if(!b.grounded){I.steer=0;I.gas=0;I.brake=0;I.turbo=0;return}
  // desvia de quem está na frente
  for(const o of trucks)if(o!==t&&o.active){const g=((o.idx-t.idx+world.M*1.5)%world.M-world.M/2)*world.ds;if(g>0&&g<11){const oy=world.D?latOf(o):0,my=latOf(t);if(Math.abs(oy-my)<2.6)t.lane=clamp(t.lane+(oy>0?-1:1)*dt*3.5,-4,4)}}
  I.gas=b.speed<v?1:0;I.brake=b.speed>v+3?.7:0;I.turbo=b.speed<v-9&&b.turbo>.5&&d<-15?1:0;
  if(Math.abs(b.speed)<1.6)t.stuck+=dt;else t.stuck=Math.max(0,t.stuck-dt*2);if(t.stuck>2.6||b.upside>1.6)rescue(t)}
const latOf=t=>{const s=world.S[t.idx];return-(t.b.p.x-s.x)*s.tz+(t.b.p.z-s.z)*s.tx};
function rescue(t){const free=sel.mode!=='race'&&t===me;t.stuck=0;t.off=0;const v=t.b;if(free){v.place(v.p.x,v.p.z,heading(v))}else{let k=t.idx;for(let i=0;i<60&&world.featAt(((k*world.ds)%world.len))>.02;i++)k=(k+world.M-1)%world.M;t.prog+=((k-t.idx+world.M*1.5)%world.M)-world.M/2;t.idx=k;const s=world.S[k];v.place(s.x,s.z,Math.atan2(-s.tz,s.tx))}if(t===me)cam.snap=true;fx.burst(v.p,8,2)}

// ── Câmera ────────────────────────────────────────────────────
const CAMS=[{d:10.2,h:4.0,l:1.0,n:'Perto'},{d:14.5,h:6.4,l:.6,n:'Longe'},{d:7.6,h:1.5,l:1.7,n:'Baixa'},{hood:1,n:'No capô'}];
function nextCam(){cam.mode=(cam.mode+1)%CAMS.length;cam.snap=true;toast('Câmera: '+CAMS[cam.mode].n)}
function chase(dt){const b=me.b,c=CAMS[cam.mode],sp=Math.hypot(b.v.x,b.v.z);let want=heading(b);if(sp>5&&b.speed>0)want+=wrap(Math.atan2(-b.v.z,b.v.x)-want)*(b.grounded?.45:1);if(!b.grounded&&!b.hull&&sp<=5)want=cam.yaw;
  cam.yaw+=wrap(want-cam.yaw)*(cam.snap?1:1-Math.exp(-dt*4.2));const f=V(Math.cos(cam.yaw),0,-Math.sin(cam.yaw)),tall=innerHeight>innerWidth?1.32:1;
  if(c.hood){const p=V(.62,1.98,0).applyQuaternion(b.q).add(b.p);camera.position.copy(p);const l=V(12,.2,0).applyQuaternion(b.q).add(b.p).add(V(0,1.0,0));camera.up.set(0,1,0).lerp(V(0,1,0).applyQuaternion(b.q),.75).normalize();camera.lookAt(l);cam.snap=false}
  else{camera.up.set(0,1,0);const d=(c.d+sp*.055)*tall,g=V(b.p.x-f.x*d,0,b.p.z-f.z*d);const hy=b.p.y+c.h*tall*.96-1.0;g.y=Math.max(hy,world.h(g.x,g.z)+1.3);const k=cam.snap?1:1-Math.exp(-dt*9);cam.p.x+=(g.x-cam.p.x)*(cam.snap?1:1-Math.exp(-dt*16));cam.p.z+=(g.z-cam.p.z)*(cam.snap?1:1-Math.exp(-dt*16));cam.p.y+=(g.y-cam.p.y)*(cam.snap?1:1-Math.exp(-dt*5));cam.p.y=Math.max(cam.p.y,world.h(cam.p.x,cam.p.z)+1.0);
    const l=V(b.p.x+f.x*3.2,b.p.y+c.l,b.p.z+f.z*3.2);if(cam.snap)cam.l.copy(l);else{cam.l.x=l.x;cam.l.z=l.z;cam.l.y+=(l.y-cam.l.y)*(1-Math.exp(-dt*11))}cam.snap=false;camera.position.copy(cam.p);const s=cam.shake;if(s>.01)camera.position.add(V((Math.random()-.5)*s,(Math.random()-.5)*s,(Math.random()-.5)*s));camera.lookAt(cam.l)}
  cam.shake*=Math.exp(-dt*7);const fv=(c.hood?74:57)+clamp(sp-8,0,26)*.55+(b.usingTurbo?6:0);cam.f+=(fv-cam.f)*(1-Math.exp(-dt*4));camera.fov=cam.f*(innerHeight>innerWidth?1.12:1);camera.updateProjectionMatrix()}
function orbitCam(dt){if(!cam.drag)cam.orbit+=dt*.10;const p=me.b.p,tall=innerHeight>innerWidth,yaw=heading(me.b)+cam.orbit,d=(tall?15.5:cam.od*1.18),x=p.x+Math.cos(yaw)*d,z=p.z-Math.sin(yaw)*d;camera.up.set(0,1,0);const y=Math.max(p.y+.2+cam.oy*7,world.h(x,z)+.55);camera.position.set(x,y,z);camera.lookAt(p.x,p.y+.35,p.z);camera.fov=tall?46:42;cam.f=camera.fov;camera.updateProjectionMatrix();
  // desloca o quadro para o carro ficar acima dos painéis
  const w=innerWidth,h=innerHeight;if(state==='menu'||state==='load'){camera.setViewOffset(w,h,0,h*(tall?.24:.20),w,h)}else camera.clearViewOffset()}
const wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
{let sx=0,sy=0;const v=$('view');v.addEventListener('pointerdown',e=>{cam.drag=true;sx=e.clientX;sy=e.clientY});addEventListener('pointermove',e=>{if(!cam.drag||!(state==='menu'||state==='end'))return;cam.orbit-=(e.clientX-sx)*.008;cam.oy=clamp(cam.oy+(e.clientY-sy)*.003,.0,.85);sx=e.clientX;sy=e.clientY});addEventListener('pointerup',()=>cam.drag=false)}

// ── Pontos e avisos ───────────────────────────────────────────
let toastT=0;function toast(t,big){const e=$('toast');e.textContent=t;e.className=big?'big':'';e.hidden=false;e.style.animation='none';e.offsetWidth;e.style.animation='';toastT=big?1.7:1.2}
function points(n,t){combo=comboT>0?Math.min(5,combo+1):1;comboT=3.5;const v=n*combo;score+=v;if(state==='race')toast(sel.mode==='race'?t:`${t} +${v}${combo>1?' (x'+combo+')':''}`,n>=300)}
function events(t){for(const e of t.b.events){const mine=t===me,dist=mine?0:t.b.p.distanceTo(me.b.p),vol=mine?1:clamp(1-dist/50,0,.6);
    if(e.k==='crush'){if(vol>0)snd.hit(.8*vol,true);if(dist<60)fx.burst(t.b.p,5,3);if(mine){points(150,'Amassou!');cam.shake=.35;if(world.cheer)world.cheer.value=Math.min(1,world.cheer.value+.4)}}
    if(e.k==='thud'){if(vol>0)snd.hit(clamp(e.v/14,.15,1)*vol,false);if(mine)cam.shake=Math.min(.6,e.v*.035)}
    if(e.k==='land'){const pw=clamp(e.v/12,.1,1);if(vol>0)snd.hit(pw*vol,false);if(dist<60&&e.v>3)fx.burst(t.b.p,6+pw*16|0,2.5+pw*4);if(mine){cam.shake=pw*.45;const fl=Math.round(Math.abs(e.flip)/6.283+.12);if(fl&&e.ok){points(600*fl,fl>1?`${fl} mortais!`:'Mortal!');snd.good();if(world.cheer){world.cheer.value=1;snd.cheer()}}else if(e.air>.75&&e.ok){points(Math.round(e.air*20)*10,`Salto de ${e.air.toFixed(1).replace('.',',')} s!`);if(world.cheer){world.cheer.value=Math.min(1,world.cheer.value+.5);if(e.air>1.2)snd.cheer()}}}}}
  t.b.events.length=0}

// ── Mapa ──────────────────────────────────────────────────────
let mapT=null;function drawMap(){const S=world.S;let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const s of S){a=Math.min(a,s.x);b=Math.max(b,s.x);c=Math.min(c,s.z);d=Math.max(d,s.z)}const cv=$('map'),W=cv.width,k=(W-36)/Math.max(b-a,d-c);mapT={k,ox:W/2-(a+b)/2*k,oz:W/2-(c+d)/2*k}}
function paintMap(){const x=$('map').getContext('2d'),W=$('map').width,m=mapT,S=world.S;x.clearRect(0,0,W,W);x.lineJoin='round';for(const[w,c]of[[15,'rgba(8,14,26,.75)'],[9,'#f3f5f7']]){x.lineWidth=w;x.strokeStyle=c;x.beginPath();for(let i=0;i<S.length;i+=4)x[i?'lineTo':'moveTo'](S[i].x*m.k+m.ox,S[i].z*m.k+m.oz);x.closePath();x.stroke()}
  for(let i=trucks.length-1;i>=0;i--){const t=trucks[i];if(!t.active)continue;x.beginPath();x.arc(t.b.p.x*m.k+m.ox,t.b.p.z*m.k+m.oz,i?8:11,0,7);x.fillStyle=t.spec.color==='#15161a'?'#e2470f':t.spec.color;x.fill();x.lineWidth=i?2.5:4;x.strokeStyle=i?'#fff':'#ffd21a';x.stroke()}}

// ── Laço principal ────────────────────────────────────────────
let last=0,slow=[],hudT=0;
function frame(now){requestAnimationFrame(frame);const raw=(now-last)/1000;last=now;if(!world||state==='load'||document.hidden)return;const dt=clamp(raw,.001,1/15);tick(dt);render(dt);adapt(raw)}
function tick(dt){clock+=dt;
  if(state==='count'){const n=Math.ceil(count);count-=dt;if(n!==lastN&&n<=3){lastN=n;$('big').textContent=n>0?n:'';snd.beep(440,.2)}if(count<=0){$('big').textContent='Vai!';snd.beep(880,.5);state='race';document.body.dataset.state='race';setTimeout(()=>{if(state!=='count')$('big').textContent=''},800)}}
  const run=state==='race'||state==='count'||state==='end';
  if(run){if(state!=='end')readInput(dt);const n=Math.max(1,Math.ceil(dt*120)),h=dt/n,act=trucks.filter(t=>t.active);
    if(state==='race'){raceT+=dt;for(const t of act)if(t.ai||t.done)ai(t,dt)}else if(state==='end')for(const t of act){if(sel.mode==='race')ai(t,dt);else Object.assign(t.b.in,{gas:0,brake:0,steer:0,turbo:0,hand:0})}
    const hold=state==='count';if(hold){me.b.in.steer*=1}
    for(let k=0;k<n;k++){for(const t of act){if(hold){const g=t.b.in.gas,b=t.b.in.brake,u=t.b.in.turbo;t.b.in.gas=0;t.b.in.brake=0;t.b.in.turbo=0;t.b.step(h);t.b.v.x*=.9;t.b.v.z*=.9;t.b.in.gas=g;t.b.in.brake=b;t.b.in.turbo=u}else t.b.step(h)}for(let i=0;i<act.length;i++)for(let j=i+1;j<act.length;j++)collide(act[i].b,act[j].b)}
    for(const t of act){const b=t.b;if(!isFinite(b.p.x+b.v.x+b.q.x+b.o.x)){const s=world.S[t.idx];b.place(s.x,s.z,Math.atan2(-s.tz,s.tx))}
      const ni=world.nearest(b.p.x,b.p.z,t.idx,30),d=((ni-t.idx+world.M*1.5)%world.M)-world.M/2;t.idx=ni;t.prog+=Math.round(d);const sp=b.v.length();t.vis.dirt.value=Math.min(1,t.vis.dirt.value+(b.grounded?sp*dt*.0011*(1+(world.def.wet||0)):0));
      if(state==='race'&&sel.mode==='race'&&!t.done&&t.prog>=world.def.laps*world.M){t.done=raceT;finished.push(t);if(t===me)endT=1.1}
      // tempo de cada volta
      if(t===me&&state==='race'&&!t.done){const v=Math.floor(t.prog/world.M);if(v>t.voltaN&&v>0){const x=raceT-t.voltaT;t.voltaN=v;t.voltaT=raceT;if(v<world.def.laps||sel.mode==='free')toast('Volta '+v+': '+fmt(x))}}
      events(t);t.vis.pose(b);fx.truck(b,dt,b.p.distanceToSquared(camera.position)<6400)}
    fx.marks(me.b);world.stepProps(dt,act.map(t=>t.b),(b,k)=>{if(b===me.b){points(k?60:20,k?'Caixas!':'Cone!');snd.hit(k?.35:.15,!!k)}});
    if(state==='race'){comboT-=dt;if(endT>0&&(endT-=dt)<=0){finish();return}if(me.b.upside>1.5)rescue(me);const far=Math.abs(latOf(me))>world.hw+26||world.S[me.idx]&&Math.hypot(me.b.p.x-world.S[me.idx].x,me.b.p.z-world.S[me.idx].z)>world.hw+28;if(sel.mode==='race'&&!me.done&&far){me.off=(me.off||0)+dt;if(me.off>1.2)toast('Volte para a pista!');if(me.off>5)rescue(me)}else me.off=0;if(sel.mode==='show'){showT-=dt;if(showT<=0)finish()}}
    const b=me.b;if(state!=='end')snd.engine(Math.abs(b.speed),b.in.gas,b.grounded>0,b.usingTurbo,Math.max(...b.w.map(w=>Math.min(1,w.slip))),!!world.def.arena,dt,!!world.def.cidade);if(state==='race')derrapar(dt)}
  const orb=state==='menu'||state==='end';if(orb)orbitCam(state==='end'?dt*1.5:dt);else if(state!=='pause'){camera.clearViewOffset();chase(dt)}
  if(state!=='pause'){fx.update(dt,camera);world.update(dt,camera,trucks.filter(t=>t.active).map(t=>t.b));const f=camera.getWorldDirection(tf);world.follow(me.b.p,orb?0:f.x,orb?0:f.z)}
  for(const t of trucks)if(t.active)t.vis.root.visible=t===me||orb||t.b.p.distanceTo(camera.position)>5.8;
  hud(dt)}
function render(dt){iluminar();if(world.espelho&&q.esp)world.espelho.desenhar(renderer,world.scene,camera,q.cada);if(composer){grade.uniforms.t.value=clock%10;const s=state==='race'?smooth(17,38,me.b.v.length())+(me.b.usingTurbo?.55:0):0;grade.uniforms.sp.value+=(s-grade.uniforms.sp.value)*Math.min(1,dt*5);composer.render(dt)}else renderer.render(world.scene,camera)}
// Derrapagem longa vale ponto
let dT=0;function derrapar(dt){const b=me.b,l=tf.set(0,0,1).applyQuaternion(b.q).dot(b.v);if(b.grounded>2&&Math.abs(l)>3.2&&b.v.length()>6)dT+=dt;else{if(dT>.8)points(Math.round(dT*10)*10,'Derrapou!');dT=0}}
function hud(dt){if((toastT-=dt)<0)$('toast').hidden=true;if(state!=='race'&&state!=='count')return;if((hudT-=dt)>0)return;hudT=.04;const b=me.b;painel(b);if((mapN=!mapN))return;
  if(sel.mode==='race'){const r=me.done?finished.indexOf(me)+1:1+trucks.filter(t=>t!==me&&(t.done||(!me.done&&t.prog>me.prog))).length;$('pos').textContent=r+'º';$('lap').textContent=clamp(Math.floor(me.prog/world.M)+1,1,world.def.laps)+'/'+world.def.laps;$('time').textContent=fmt(me.done||raceT);$('lapt').textContent=fmt((me.done||raceT)-(me.done?0:me.voltaT))}else{$('pts').textContent=score;$('lap').textContent='';if(sel.mode==='show')$('time').textContent=fmt(Math.max(0,showT))}
  $('lap').parentNode.hidden=$('lapt').parentNode.hidden=sel.mode!=='race';paintMap()}
// Painel: conta-giros (ponteiro), velocidade (arco e número), marcha e turbo
let mapN=false;function painel(b){const c=$('gauge'),x=c.getContext('2d'),W=360,H=250,X=180,Y=172,A=Math.PI*.86,Z=Math.PI*2.14,at=k=>A+(Z-A)*k,v=Math.abs(b.speed)*3.6,rpm=clamp(.09+((snd.rpm||.55)-.55)*.66,.06,1);x.clearRect(0,0,W,H);x.lineCap='butt';
  const arc=(r,w,a,b,s)=>{x.beginPath();x.arc(X,Y,r,a,b);x.lineWidth=w;x.strokeStyle=s;x.stroke()};x.beginPath();x.arc(X,Y,166,0,7);const g=x.createRadialGradient(X,Y,40,X,Y,166);g.addColorStop(0,'rgba(6,14,30,.78)');g.addColorStop(.8,'rgba(6,14,30,.52)');g.addColorStop(1,'rgba(6,14,30,0)');x.fillStyle=g;x.fill();
  arc(146,12,A,Z,'rgba(255,255,255,.16)');arc(146,12,at(.8),Z,'rgba(255,50,30,.75)');arc(146,12,A,at(rpm),rpm>.8?'#ff4a2a':'#f5f8fc');x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.font='800 21px "Saira Condensed",Arial';for(let i=0;i<=8;i++){const a=at(i/8);x.fillStyle=i>6?'#ff7a5c':'#fff';x.fillText(i,X+Math.cos(a)*121,Y+Math.sin(a)*121)}
  arc(100,6,A,Z,'rgba(255,255,255,.14)');arc(100,6,A,at(clamp(v/150,0,1)),'#ffc81e');const a=at(rpm);x.beginPath();x.moveTo(X+Math.cos(a)*92,Y+Math.sin(a)*92);x.lineTo(X+Math.cos(a)*150,Y+Math.sin(a)*150);x.lineWidth=6;x.strokeStyle='#ff3b20';x.stroke();
  x.fillStyle='#fff';x.font='800 78px "Saira Condensed",Arial';x.fillText(Math.round(v),X,Y-14);x.font='600 24px "Saira Condensed",Arial';x.fillText('km/h',X,Y+31);x.font='800 28px "Saira Condensed",Arial';x.fillStyle='#ffc81e';x.fillText(b.speed<-1?'R':v<2?'N':(snd.marcha||1)+'ª',X,Y-68);
  x.fillStyle='rgba(255,255,255,.2)';x.beginPath();x.roundRect(X-62,Y+54,124,12,6);x.fill();x.fillStyle='#ff8a1c';x.beginPath();x.roundRect(X-62,Y+54,Math.max(8,124*b.turbo),12,6);x.fill()}
function adapt(raw){ // ajusta a nitidez para manter o jogo liso
  if(opt.gfx!=='auto'||raw>.25||state==='menu'&&slow.length<1&&clock<1)return;slow.push(raw);if(slow.length<50)return;slow.sort((a,b)=>a-b);const m=slow[25]*1000;slow=[];if(window.__noadapt)return;
  if(m>23&&world.espelho&&q.esp>.35){q=world.q=Object.assign({},q,{esp:.3,cada:2});resize()}else if(m>23&&pr>.8){pr=Math.max(.8,pr*.86);resize()}else if(m>27&&composer){fecharPost();resize()}else if(m>34&&q.treeDist>30){q=world.q=Object.assign({},q,{treeDist:28,lod:1.8})}else if(m<14&&composer&&pr<Math.min(devicePixelRatio||1,q.pr)){pr=Math.min(pr*1.07,Math.min(devicePixelRatio||1,q.pr));resize()}}

// ── Menu ──────────────────────────────────────────────────────
function drawMenu(){const c=CARS[sel.car];$('carname').textContent=c.name;$('carnote').textContent=c.note;for(const[k,v]of[['power',(c.power-.9)/.2],['grip',(c.grip-.9)/.2],['jump',(1.12-c.weight)/.22]])$('s-'+k).style.width=clamp(20+v*80,12,100)+'%';$('tapebtn').hidden=!c.tape;$('tapebtn').setAttribute('aria-pressed',opt.tape);
  document.querySelectorAll('[data-track]').forEach(e=>e.setAttribute('aria-pressed',+e.dataset.track===sel.track));document.querySelectorAll('[data-mode]').forEach(e=>e.setAttribute('aria-pressed',e.dataset.mode===sel.mode));const k=TRACKS[sel.track].id,b=best[k],s=best[k+'.show'];$('best').textContent=sel.mode==='race'?(b?'Recorde: '+fmt(b):world.def.laps+' voltas contra 3 rivais'):sel.mode==='show'?(s?'Recorde: '+s+' pontos':'75 segundos de saltos e mortais'):'Passeie à vontade, sem relógio'}
$('tracks').replaceChildren(...TRACKS.map((t,i)=>{const b=document.createElement('button');b.dataset.track=i;b.id='track-'+t.id;const im=document.createElement('span');im.className='pic';bytes('thumb_'+t.id+'.jpg').then(x=>im.style.backgroundImage=`url(${URL.createObjectURL(x)})`).catch(()=>{});const s=document.createElement('b'),d=document.createElement('small');s.textContent=t.name;d.textContent=t.desc;b.append(im,s,d);b.onclick=()=>{if(sel.track===i)return;sel.track=i;store.set('sel',sel);snd.start();loadTrack()};return b}));
document.querySelectorAll('[data-mode]').forEach(e=>e.onclick=()=>{sel.mode=e.dataset.mode;drawMenu()});
const swap=d=>{sel.car=(sel.car+d+CARS.length)%CARS.length;store.set('sel',sel);setTrucks();toGrid();drawMenu()};$('prev').onclick=()=>swap(-1);$('next').onclick=()=>swap(1);
const saveOpt=()=>{store.set('opt',opt);drawOpt()};$('tapebtn').onclick=()=>{opt.tape=!opt.tape;trucks.forEach(t=>t.vis.tape&&(t.vis.tape.visible=opt.tape));saveOpt();drawMenu()};
$('play').onclick=()=>{full();start()};$('optbtn').onclick=$('optbtn2').onclick=()=>{$('opts').hidden=false;drawOpt()};$('optclose').onclick=()=>{$('opts').hidden=true};
function drawOpt(){document.querySelectorAll('[data-gfx]').forEach(e=>e.setAttribute('aria-pressed',e.dataset.gfx===opt.gfx));document.querySelectorAll('[data-level]').forEach(e=>e.setAttribute('aria-pressed',+e.dataset.level===opt.level));$('help').setAttribute('aria-pressed',opt.help);$('help').textContent=opt.help?'Ligada':'Desligada';$('sound').setAttribute('aria-pressed',!opt.mute);$('sound').textContent=opt.mute?'Desligado':'Ligado'}
document.querySelectorAll('[data-gfx]').forEach(e=>e.onclick=()=>{opt.gfx=e.dataset.gfx;saveOpt();if(state==='menu')loadTrack();else toast('Vale a partir da próxima pista')});document.querySelectorAll('[data-level]').forEach(e=>e.onclick=()=>{opt.level=+e.dataset.level;saveOpt()});
$('help').onclick=()=>{opt.help=!opt.help;saveOpt()};$('sound').onclick=()=>{opt.mute=!opt.mute;snd.mute(opt.mute);saveOpt()};
$('pausebtn').onclick=()=>go('pause');$('resume').onclick=()=>go(count>0?'count':'race');$('again').onclick=$('restart').onclick=start;$('quit').onclick=$('endmenu').onclick=()=>go('menu');$('nexttrack').onclick=async()=>{sel.track=(sel.track+1)%TRACKS.length;store.set('sel',sel);await loadTrack();if(state==='menu')start()};
$('cambtn').onclick=nextCam;$('resetbtn').onclick=()=>rescue(me);$('hornbtn').onclick=()=>snd.horn();
function full(){const d=document.documentElement;if(matchMedia('(pointer:coarse)').matches&&!document.fullscreenElement){try{(d.requestFullscreen?.({navigationUI:'hide'})||Promise.resolve()).then(()=>screen.orientation?.lock?.('landscape')).catch(()=>{})}catch{}}}
$('fullbtn').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen?.();else full()};

(async()=>{await Promise.all([['Alfa Slab One','alfa-slab-one-latin-400-normal',400],['Pirata One','pirata-one-latin-400-normal',400],['Kaushan Script','kaushan-script-latin-400-normal',400],['Saira Condensed','saira-condensed-latin-600-normal',600],['Saira Condensed','saira-condensed-latin-800-normal',800]].map(async([f,n,w])=>{try{const a=await(await bytes(n+'.woff2')).arrayBuffer(),x=new FontFace(f,a,{weight:String(w)});await x.load();document.fonts.add(x)}catch(e){console.warn('fonte',f)}}));
  requestAnimationFrame(frame);await loadTrack()})();
window.__game={get s(){return{state,world,trucks,me,cam,camera,renderer,sel,opt,raceT,score,pr,composer,fx}},start,go,tick,render,rescue,loadTrack,touch,orbitCam,set state(v){state=v}};
