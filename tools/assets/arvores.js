const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const S='/tmp/claude-0/s/816426342551/scratchpad/',map={'/nm/':'/home/user/bigfoot/node_modules/','/ez/':S+'dl/ez/package/'};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0],f=S+'bake'+(u=='/'?'/index.html':u);for(const k in map)if(u.startsWith(k))f=map[k]+u.slice(k.length);
 fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream'});r.end(d)})}).listen(8123);
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage();p.on('console',m=>console.log(m.text()));p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8123/');await p.waitForFunction('window.OUT',null,{timeout:90000});const o=await p.evaluate('window.OUT');
const O='/home/user/bigfoot/game/assets/';const meta={};let bufs=[],off=0;const put=a=>{const b=Buffer.from(a.buffer);const r=[off,a.length];bufs.push(b);off+=b.length;const pad=(4-off%4)%4;if(pad){bufs.push(Buffer.alloc(pad));off+=pad}return r};
for(const k in o){const t=o[k];console.log(k,t.tris,t.size.map(x=>x.toFixed(1)),t.bt,t.lt);fs.writeFileSync(S+'bake/'+k+'.png',Buffer.from(t.img.split(',')[1],'base64'));
 const m=meta[k]={h:t.h,hw:t.hw,cx:t.cx,cz:t.cz,bt:t.bt,lt:t.lt};for(const q of['B','L']){const g=t[q];m[q]={p:put(new Float32Array(g.p)),n:put(Int8Array.from(g.n,x=>Math.round(x*127))),u:put(new Float32Array(g.u)),i:put(new Uint16Array(g.i))}}}
fs.writeFileSync(O+'trees.bin',Buffer.concat(bufs));fs.writeFileSync(O+'trees.json',JSON.stringify(meta));console.log('bytes',off);await b.close();srv.close()})()
