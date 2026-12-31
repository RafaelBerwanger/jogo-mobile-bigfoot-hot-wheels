import {clamp} from './util.js';
// Som todo sintetizado: motor V8, vento, pancadas, público, buzina
export class Sound{
  constructor(){this.on=true;this.ctx=null}
  start(){if(this.ctx){this.ctx.resume?.();return}try{const C=this.ctx=new(window.AudioContext||window.webkitAudioContext)(),sr=C.sampleRate;
    this.out=C.createDynamicsCompressor();this.master=C.createGain();this.master.gain.value=this.on?.8:0;this.out.connect(this.master).connect(C.destination);
    // ciclo de V8 com explosões irregulares (escape cruzado)
    const n=Math.round(sr*.24)*4,b=C.createBuffer(1,n,sr),d=b.getChannelData(0),ev=32,am=[1,.72,.93,.6,1.05,.66,.88,.78];for(let e=0;e<ev;e++){const t0=(e+(e%2?.07:-.04))/ev*n,A=am[e%8]*(.92+Math.random()*.16);for(let i=0;i<sr*.075;i++){const t=i/sr,j=Math.round(t0+i+n)%n;d[j]+=A*(Math.sin(2*Math.PI*62*t-1.3*Math.exp(-t*60))*Math.exp(-t*34)+.55*Math.sin(2*Math.PI*138*t)*Math.exp(-t*58)+.34*(Math.random()*2-1)*Math.exp(-t*105))}}
    let m=0;for(const v of d)m=Math.max(m,Math.abs(v));for(let i=0;i<n;i++)d[i]=Math.tanh(d[i]/m*2.2)*.7;
    const s=this.eng=C.createBufferSource();s.buffer=b;s.loop=true;const lp=this.lp=C.createBiquadFilter();lp.type='lowpass';lp.frequency.value=500;this.eg=C.createGain();this.eg.gain.value=0;s.connect(lp).connect(this.eg).connect(this.out);s.start();
    const nb=this.nb=C.createBuffer(1,sr*2,sr),q=nb.getChannelData(0);for(let i=0;i<q.length;i++)q[i]=Math.random()*2-1;
    const loop=(type,f,Q)=>{const s=C.createBufferSource();s.buffer=nb;s.loop=true;const F=C.createBiquadFilter();F.type=type;F.frequency.value=f;F.Q.value=Q;const g=C.createGain();g.gain.value=0;s.connect(F).connect(g).connect(this.out);s.start();return{F,g}};
    this.wind=loop('bandpass',420,.6);this.dirt=loop('lowpass',900,.4);this.crowd=loop('bandpass',850,.45);this.blow=loop('bandpass',2600,9);this.canto=loop('bandpass',950,14)}catch(e){this.ctx=null}}
  mute(v){this.on=!v;if(this.ctx)this.master.gain.setTargetAtTime(v?0:.8,this.ctx.currentTime,.05)}
  engine(sp,gas,ground,turbo,slip,arena,dt,asfalto){const g=Math.floor(clamp(sp/8.5,0,3.4)),r=clamp((sp-g*8.5)/8.5,0,1),target=(ground?.55+r*.75+g*.13+slip*.25:(gas?1.75:.9))*(gas?1.1:.92)+(turbo?.22:0);this.rpm=(this.rpm||.55)+(target-(this.rpm||.55))*Math.min(1,dt*(ground?6:4));this.marcha=g+1;if(!this.ctx)return;const t=this.ctx.currentTime;
    this.canto.g.gain.setTargetAtTime(asfalto&&ground&&slip>.3&&sp>4?clamp(slip*.28,0,.24):0,t,.06);this.canto.F.frequency.setTargetAtTime(820+sp*16+Math.random()*90,t,.05);
    this.eng.playbackRate.setTargetAtTime(this.rpm*.95,t,.03);this.lp.frequency.setTargetAtTime(380+this.rpm*900+(gas?1500:0),t,.05);this.eg.gain.setTargetAtTime(.34+(gas?.30:0),t,.06);
    this.wind.g.gain.setTargetAtTime(clamp((sp-6)/50,0,.28),t,.1);this.dirt.g.gain.setTargetAtTime(ground?clamp(sp/90+slip*.08,0,.22):0,t,.05);this.blow.g.gain.setTargetAtTime(turbo?.16:gas*.02,t,.08);this.blow.F.frequency.setTargetAtTime(1800+this.rpm*1500,t,.05);this.crowd.g.gain.setTargetAtTime(arena?.05:0,t,.5)}
  idle(){if(!this.ctx)return;const t=this.ctx.currentTime;for(const x of[this.eg,this.wind.g,this.dirt.g,this.crowd.g,this.blow.g,this.canto.g])x.gain.setTargetAtTime(0,t,.15)}
  hit(v,metal){if(!this.ctx)return;const C=this.ctx,t=C.currentTime,g=C.createGain(),s=C.createBufferSource(),f=C.createBiquadFilter();s.buffer=this.nb;f.type=metal?'bandpass':'lowpass';f.frequency.value=metal?1500+Math.random()*900:220;f.Q.value=metal?1.4:.5;g.gain.setValueAtTime(clamp(v,.1,1)*(metal?.7:1.3),t);g.gain.exponentialRampToValueAtTime(.001,t+(metal?.5:.35));s.connect(f).connect(g).connect(this.out);s.start(t,Math.random());s.stop(t+.6);
    const o=C.createOscillator(),h=C.createGain();o.frequency.setValueAtTime(metal?95:75,t);o.frequency.exponentialRampToValueAtTime(32,t+.25);h.gain.setValueAtTime(clamp(v,.1,1)*.9,t);h.gain.exponentialRampToValueAtTime(.001,t+.32);o.connect(h).connect(this.out);o.start(t);o.stop(t+.35);
    if(metal)for(let k=0;k<4;k++){const q=C.createOscillator(),w=C.createGain();q.type='square';q.frequency.value=280+Math.random()*1900;w.gain.setValueAtTime(.05*v,t+k*.03);w.gain.exponentialRampToValueAtTime(.0005,t+.25+k*.06);q.connect(w).connect(this.out);q.start(t+k*.03);q.stop(t+.6)}}
  beep(f,l=.18){if(!this.ctx)return;const C=this.ctx,t=C.currentTime,o=C.createOscillator(),g=C.createGain();o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.35,t);g.gain.exponentialRampToValueAtTime(.001,t+l);o.connect(g).connect(this.out);o.start(t);o.stop(t+l)}
  good(){[660,880,1320].forEach((f,i)=>setTimeout(()=>this.beep(f,.22),i*80))}
  cheer(){if(!this.ctx)return;const t=this.ctx.currentTime;this.crowd.g.gain.cancelScheduledValues(t);this.crowd.g.gain.linearRampToValueAtTime(.4,t+.3);this.crowd.g.gain.linearRampToValueAtTime(.05,t+2.8)}
  horn(){if(!this.ctx)return;const C=this.ctx,t=C.currentTime;for(const f of[233,294,349]){const o=C.createOscillator(),g=C.createGain();o.type='sawtooth';o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.12,t+.04);g.gain.setValueAtTime(.12,t+.55);g.gain.linearRampToValueAtTime(0,t+.7);o.connect(g).connect(this.out);o.start(t);o.stop(t+.72)}}
}
