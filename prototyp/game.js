/* Kupferpass – RTS-Prototyp. Aufbau: 1 Daten, 2 Karte, 3 Grafik, 4 Modelle, 5 Wegfindung,
   6 Simulation, 7 KI, 8 Effekte, 9 Steuerung, 10 Oberfläche, 11 Ablauf */
{
'use strict';
const $=i=>document.getElementById(i);
if(!window.THREE){$('go').textContent='3D-Bibliothek nicht geladen';throw Error('three fehlt')}
const T3=THREE,{PI,min,max,abs,hypot,atan2,sin,cos,floor,random,sqrt}=Math;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,ss=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const wrap=a=>{while(a>PI)a-=2*PI;while(a<-PI)a+=2*PI;return a};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- 1 Daten: hier lässt sich alles ausbalancieren ---------- */
// Wirkung je Waffenart gegen: inf(anterie), veh(ikel), bld (Gebäude), air
const WPN={mg:{inf:1,veh:.35,bld:.2,air:.7},can:{inf:.5,veh:1,bld:.75,air:0},rkt:{inf:.35,veh:1.25,bld:.9,air:1.4},art:{inf:1,veh:.8,bld:1.7,air:0},twr:{inf:.9,veh:1,bld:1,air:1},bomb:{inf:1,veh:1,bld:1.3,air:0}};
const U={
 schuetze:{n:'Schütze',cost:100,t:4,hp:70,sp:5,r:.7,arm:'inf',from:'kaserne',sight:9,w:{k:'mg',d:7,cd:.4,rg:11}},
 rakete:{n:'Raketentrupp',cost:250,t:6,hp:65,sp:4.6,r:.7,arm:'inf',from:'kaserne',sight:9,w:{k:'rkt',d:36,cd:2.3,rg:14}},
 fuchs:{n:'Fuchs',cost:450,t:7,hp:190,sp:11,r:1.3,arm:'veh',from:'fabrik',sight:12,turn:5,w:{k:'mg',d:8,cd:.17,rg:12}},
 bulle:{n:'Bulle',cost:800,t:10,hp:440,sp:6.4,r:1.7,arm:'veh',from:'fabrik',sight:10,turn:2.6,w:{k:'can',d:50,cd:1.7,rg:13}},
 sammler:{n:'Sammler',cost:900,t:12,hp:500,sp:7,r:1.7,arm:'veh',from:'fabrik',sight:7,turn:3},
 haubitze:{n:'Haubitze',cost:1000,t:13,hp:180,sp:4.8,r:1.7,arm:'veh',from:'fabrik',need:'labor',sight:9,turn:2,w:{k:'art',d:85,cd:4.4,rg:27,mn:7,spl:3.6,still:1}},
 falke:{n:'Falke',cost:1100,t:14,hp:210,sp:11.5,r:1.6,arm:'air',air:1,from:'fabrik',need:'labor',sight:13,turn:3.4,w:{k:'rkt',d:34,cd:1.1,rg:13}}};
const B={
 hq:{n:'Hauptquartier',s:4,hp:3200,pw:6,sight:13,t:1,h:7},
 kraftwerk:{n:'Kraftwerk',cost:500,s:3,hp:900,pw:10,t:6,sight:8,h:6},
 raffinerie:{n:'Raffinerie',cost:1400,s:4,hp:1500,pw:-3,t:10,need:'kraftwerk',sight:8,h:6},
 kaserne:{n:'Kaserne',cost:500,s:3,hp:1100,pw:-2,t:7,need:'kraftwerk',sight:8,h:4.5},
 fabrik:{n:'Fabrik',cost:1500,s:4,hp:1600,pw:-4,t:12,need:'raffinerie',sight:8,h:6},
 turm:{n:'Wachturm',cost:650,s:2,hp:950,pw:-2,t:8,need:'kaserne',sight:12,h:5,w:{k:'twr',d:34,cd:.85,rg:17}},
 labor:{n:'Techzentrum',cost:1200,s:3,hp:1000,pw:-4,t:12,need:'fabrik',sight:9,h:6}};
const P={luft:{n:'Luftschlag',cd:120,first:80},drop:{n:'Luftlandung',cd:150,first:50},rep:{n:'Feldreparatur',cd:75,first:30}};
const DIFF=[{inc:.65,first:300,gap:95,wave:4,bomb:0},{inc:1,first:200,gap:75,wave:6,bomb:210},{inc:1.5,first:130,gap:55,wave:8,bomb:130}];
const CAP=50,START=4000;

/* ---------- 2 Karte: N×N Zellen zu je 2 Einheiten, punktsymmetrisch ---------- */
const N=72,C=2,W=N*C,NN=N*N;
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const perm=Array.from({length:4096},rnd);
const vn=(x,y)=>{const i=floor(x),j=floor(y),f=ss(0,1,x-i),g=ss(0,1,y-j),h=(a,b)=>perm[((a*73+b*179)&4095)];return lerp(lerp(h(i,j),h(i+1,j),f),lerp(h(i,j+1),h(i+1,j+1),f),g)*2-1};
const fbm=(x,y)=>vn(x,y)*.55+vn(x*2.1+9,y*2.1+5)*.3+vn(x*4.3+3,y*4.3+8)*.15;
const BL=[[27,64,3.6,8],[8,41,8,3.6],[31,48,3.6,3.2],[46,61,5,2.8],[17,29,3,5]];
const BLOBS=[...BL,...BL.map(b=>[N-b[0],N-b[1],b[2],b[3]])];
const sym=(f,x,z)=>(f(x,z)+f(N-x,N-z))/2;// Rauschen symmetrisch, damit beide Seiten fair sind
function rockF(cx,cz){let v=-9;for(const[a,b,c,d]of BLOBS)v=max(v,1-(((cx-a)/c)**2+((cz-b)/d)**2));const e=min(cx,cz,N-cx,N-cz);v=max(v,(2.6-e)*.45);return v+sym((x,z)=>fbm(x*.22,z*.22),cx,cz)*.55}
const lakeF=(cx,cz)=>1-(((cx-36)/7)**2+((cz-36)/5.6)**2)+sym((x,z)=>fbm(x*.25+40,z*.25),cx,cz)*.4;
function H(x,z){const cx=x/C,cz=z/C,r=rockF(cx,cz);let h=fbm(x*.05,z*.05)*.45;if(r>0)h+=ss(0,.42,r)*(5.2+2.6*fbm(cx*.3,cz*.3))+ss(.55,.75,r)*1.8;const l=lakeF(cx,cz);if(l>-.1)h-=ss(-.1,.5,l)*2.4;return h}
const stat=new Uint8Array(NN),occ=new Int32Array(NN),near=new Uint8Array(NN);
const cellOf=(x,z)=>clamp(floor(z/C),0,N-1)*N+clamp(floor(x/C),0,N-1);
for(let z=0;z<N;z++)for(let x=0;x<N;x++)if(rockF(x+.5,z+.5)>-.04||lakeF(x+.5,z+.5)>-.02)stat[z*N+x]=1;
const HOME=[[13,58],[59,14]];
{const seen=new Uint8Array(NN),q=[HOME[0][1]*N+HOME[0][0]];seen[q[0]]=1;while(q.length){const c=q.pop();for(const d of[1,-1,N,-N]){const n=c+d;if(n>=0&&n<NN&&!seen[n]&&!stat[n]){seen[n]=1;q.push(n)}}}for(let i=0;i<NN;i++)if(!seen[i])stat[i]=1}
const ORE0=[];{const f=[[20,65,13,900],[13,48,6,800],[14,34,11,900],[38,55,12,1000]];
 for(const[a,b,n,am]of f){let k=0,g=0;while(k<n&&g++<400){const an=rnd()*7,rr=sqrt(rnd())*3.4,x=floor(a+cos(an)*rr),z=floor(b+sin(an)*rr),c=z*N+x;if(stat[c]||ORE0.some(o=>o.c===c))continue;k++;ORE0.push({c,am},{c:NN-1-c,am})}}
 for(let i=ORE0.length;i--;)if(stat[ORE0[i].c])ORE0.splice(i,1)}
let ore=[];

/* ---------- 3 Grafik ---------- */
const gl=$('gl'),ov=$('ov'),o2=ov.getContext('2d'),view=$('view');
let ren;try{ren=new T3.WebGLRenderer({canvas:gl,antialias:true,powerPreference:'high-performance'})}catch(e){$('go').textContent='Kein WebGL verfügbar';throw e}
ren.shadowMap.enabled=true;ren.shadowMap.type=T3.PCFSoftShadowMap;ren.toneMapping=T3.ACESFilmicToneMapping;ren.toneMappingExposure=1.08;
const scene=new T3.Scene();scene.background=new T3.Color('#0b2329');
const cam=new T3.PerspectiveCamera(38,1,2,400);
const sun=new T3.DirectionalLight('#ffd2a0',3.5);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0006;sun.shadow.normalBias=.06;
scene.add(sun,sun.target,new T3.HemisphereLight('#a9d3e6','#a8683c',1.35));
const fogD=new Uint8Array(NN*4).fill(255),fogTex=new T3.DataTexture(fogD,N,N);fogTex.magFilter=fogTex.minFilter=T3.LinearFilter;fogTex.needsUpdate=true;
const uni={fogTex:{value:fogTex},uT:{value:0}};
const FOGL=`float fv=texture2D(fogTex,vWP/${W.toFixed(1)}).r;gl_FragColor.rgb=mix(vec3(.043,.137,.16),gl_FragColor.rgb*mix(vec3(.42,.5,.56),vec3(1.),smoothstep(.45,1.,fv)),smoothstep(.0,.42,fv));`;
function patch(m){m.onBeforeCompile=s=>{s.uniforms.fogTex=uni.fogTex;
 s.vertexShader='varying vec2 vWP;attribute float glow;varying float vG;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvec4 w4=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw4=instanceMatrix*w4;\n#endif\nvWP=(modelMatrix*w4).xz;vG=glow;');
 s.fragmentShader='uniform sampler2D fogTex;varying vec2 vWP;varying float vG;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=diffuseColor.rgb*vG*1.6;').replace('#include <dithering_fragment>',FOGL)};return m}
const MAT=patch(new T3.MeshStandardMaterial({vertexColors:true,roughness:.68,metalness:.12}));
const WRECK=patch(new T3.MeshStandardMaterial({vertexColors:true,roughness:1,color:'#3a332e'}));
{// Gelände
 const S=200,g=new T3.PlaneGeometry(W,W,S,S);g.rotateX(-PI/2);g.translate(W/2,0,W/2);
 const p=g.attributes.position,col=new Float32Array(p.count*3),c=new T3.Color(),a=new T3.Color(),sand=new T3.Color('#c98f58'),sand2=new T3.Color('#e2b57c'),dirt=new T3.Color('#a5683f'),gr=new T3.Color('#6f7d3c'),wet=new T3.Color('#7a5a3a'),st=['#a94f30','#d8895a','#8f4129','#e6ad7c','#b8603a'].map(x=>new T3.Color(x));
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),y=H(x,z);p.setY(i,y);
  const n=fbm(x*.09+3,z*.09),l=lakeF(x/C,z/C),r=rockF(x/C,z/C);
  c.copy(sand).lerp(sand2,ss(-.4,.6,n)).lerp(dirt,ss(.15,.7,fbm(x*.035+20,z*.035))*.7);
  if(l>-1.1)c.lerp(gr,ss(-.95,-.2,l+n*.35)*.85);if(l>-.12)c.lerp(wet,ss(-.12,.1,l));
  if(r>-.15){const b=y*1.05+n*1.2,k=floor(b);a.copy(st[((k%5)+5)%5]).lerp(st[(((k+1)%5)+5)%5],ss(.6,1,b-k));c.lerp(a,ss(-.1,.06,r));if(r>.55)c.lerp(sand2,ss(.6,.85,r)*.75)}
  c.multiplyScalar(.93+.14*perm[i&4095]);col.set([c.r,c.g,c.b],i*3)}
 g.setAttribute('color',new T3.BufferAttribute(col,3));g.setAttribute('glow',new T3.BufferAttribute(new Float32Array(p.count),1));g.computeVertexNormals();
 const cv=document.createElement('canvas');cv.width=cv.height=256;const x2=cv.getContext('2d'),im=x2.createImageData(256,256);
 for(let i=0;i<65536;i++){const v=222+random()*33-(random()<.02?45:0);im.data.set([v,v,v,255],i*4)}x2.putImageData(im,0,0);
 for(let i=0;i<70;i++){x2.fillStyle=`rgba(90,60,40,${.08+random()*.16})`;x2.beginPath();x2.ellipse(random()*256,random()*256,1+random()*4,1+random()*2,random()*3,0,7);x2.fill()}
 const tx=new T3.CanvasTexture(cv);tx.wrapS=tx.wrapT=T3.RepeatWrapping;tx.repeat.set(16,16);tx.colorSpace=T3.SRGBColorSpace;tx.anisotropy=4;
 const m=new T3.Mesh(g,patch(new T3.MeshStandardMaterial({vertexColors:true,map:tx,roughness:.96})));m.receiveShadow=m.castShadow=true;scene.add(m);
 const wa=new T3.Mesh(new T3.PlaneGeometry(36,30).rotateX(-PI/2),new T3.ShaderMaterial({uniforms:uni,transparent:true,vertexShader:'varying vec2 vWP;void main(){vec4 p=modelMatrix*vec4(position,1.);vWP=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader:`uniform sampler2D fogTex;uniform float uT;varying vec2 vWP;void main(){vec2 q=vWP;float a=sin(q.x*1.3+uT*1.1+sin(q.y*.9+uT*.7)*1.5)*sin(q.y*1.7-uT*.9+sin(q.x*.7)*1.4);float b=sin(q.x*3.1-uT*1.6+a*2.)*sin(q.y*3.7+uT*1.3);vec3 c=mix(vec3(.05,.33,.36),vec3(.16,.55,.54),a*.5+.5);c+=vec3(1.,.8,.55)*smoothstep(.72,1.,a*.5+b*.55)*.55;gl_FragColor=vec4(c,.86);${FOGL}}`}));
 wa.position.set(W/2,-.75,W/2);scene.add(wa);
}

/* ---------- 4 Modelle aus Grundkörpern, zu einer Geometrie verschmolzen ---------- */
const TEAM=[{T:'#1f8fd0',H:'#8d9a94',D:'#5d6a68'},{T:'#cf3a2a',H:'#a88a62',D:'#6e5a44'}];
const TCOL=['#4fc1ff','#ff6b57'];
class Mk{constructor(tm){this.tm=tm;this.p=[];this.n=[];this.c=[];this.g=[]}
 add(g,x,y,z,col,o={}){g=g.index?g.toNonIndexed():g;const m=new T3.Matrix4().makeRotationFromEuler(new T3.Euler(o.rx||0,o.ry||0,o.rz||0)).setPosition(x,y,z);g.applyMatrix4(m);if(!o.sm)g.computeVertexNormals();
  let gw=0;if(col[0]==='*'){gw=1;col=col.slice(1)}const c=new T3.Color(this.tm[col]||col),a=g.attributes.position;
  for(let i=0;i<a.count;i++){this.c.push(c.r,c.g,c.b);this.g.push(gw)}for(const v of a.array)this.p.push(v);for(const v of g.attributes.normal.array)this.n.push(v);return this}
 // Quader mit Fase; tx/tz verjüngen die Oberseite
 b(w,h,d,x,y,z,col,o={}){const g=new T3.BoxGeometry(w,h,d),a=g.attributes.position;for(let i=0;i<a.count;i++)if(a.getY(i)>0){a.setX(i,a.getX(i)*(o.tx??.94));a.setZ(i,a.getZ(i)*(o.tz??.94)+(o.sz||0))}return this.add(g,x,y+h/2,z,col,o)}
 y(r1,r2,h,x,y,z,col,o={}){return this.add(new T3.CylinderGeometry(r1,r2,h,o.s||12),x,y,z,col,{sm:1,...o})}
 s(r,x,y,z,col,o={}){return this.add(new T3.SphereGeometry(r,12,8,0,2*PI,0,o.half?PI/2:PI),x,y,z,col,{sm:1,...o})}
 end(){const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new T3.Float32BufferAttribute(this.n,3));g.setAttribute('color',new T3.Float32BufferAttribute(this.c,3));g.setAttribute('glow',new T3.Float32BufferAttribute(this.g,1));g.computeBoundingSphere();return g}}
const K='#25292b',K2='#3b4144',ST='#b9b3a2',CN='#c9bfa9',WIN='*#ffd58a',GL='#1b3f4c';
function tracks(m,w,l,r=.46){for(const s of[-1,1]){m.b(.72,r*1.9,l,s*w,.08,0,K,{tx:1,tz:.84});m.b(.8,.14,l*.98,s*w,r*2-.02,0,'D',{tx:1});for(let i=0;i<5;i++)m.y(r*.62,r*.62,.8,s*w,r*.95,(i-2)*l*.18,K2,{rz:PI/2,s:10})}return m}
const wheels=(m,w,zs,r)=>{for(const z of zs)for(const s of[-1,1]){m.y(r,r,.5,s*w,r,z,K,{rz:PI/2});m.y(r*.5,r*.5,.54,s*w,r,z,ST,{rz:PI/2,s:8})}return m};
function soldier(m,rk){const S='D';m.b(.26,.7,.3,-.18,0,.1,S).b(.26,.7,.3,.18,0,-.12,S).b(.66,.72,.42,0,.66,0,'T',{tx:1.05}).b(.5,.5,.26,0,.76,-.32,K2).s(.25,0,1.6,0,'#d9a878').s(.31,0,1.64,0,'H',{half:1}).b(.2,.2,.62,-.36,1.0,.24,S,{rx:.1}).b(.2,.2,.62,.34,1.0,.28,S,{rx:.1});
 if(rk)m.y(.15,.15,1.9,.38,1.42,.2,K2,{rx:PI/2}).y(.2,.13,.3,.38,1.42,1.2,'T',{rx:PI/2});else m.b(.1,.17,1.25,.12,1.02,.72,K);return m}
const MODEL={
 schuetze:t=>[soldier(new Mk(t)).end()],rakete:t=>[soldier(new Mk(t),1).end()],
 fuchs(t){const m=wheels(new Mk(t),1,[-1.15,1.2],.55);m.b(1.9,.55,3.7,0,.5,0,'H',{tx:.9,tz:.95}).b(1.7,.62,1.8,0,1.02,-.25,'H',{tx:.78,tz:.68}).b(1.5,.34,.1,0,1.12,.52,GL,{rx:-.5}).b(1.94,.16,1.1,0,.92,1.2,'T',{tx:.9}).b(.3,.18,.08,-.6,.72,1.84,WIN).b(.3,.18,.08,.6,.72,1.84,WIN).y(.4,.4,.5,0,1.15,-1.75,K,{rx:PI/2}).b(1.96,.12,.5,0,.92,-1.5,'T');
  const u=new Mk(t);u.y(.42,.5,.26,0,.1,0,'D').b(.5,.36,.6,0,.18,0,'T').y(.07,.07,1.5,-.13,.4,.95,K,{rx:PI/2}).y(.07,.07,1.5,.13,.4,.95,K,{rx:PI/2}).b(.26,.3,.5,.4,.16,0,K2);return[m.end(),u.end(),[0,1.62,-.3]]},
 bulle(t){const m=tracks(new Mk(t),1.2,4.5);m.b(2,.8,4.2,0,.5,0,'H',{tz:.78}).b(2.9,.22,3.7,0,1.12,-.1,'H',{tz:.95}).b(1.6,.12,1,0,1.33,-1.35,K2).b(2.94,.2,.7,0,1.16,1.3,'T').b(.28,.18,.1,-.9,.95,1.98,WIN).b(.28,.18,.1,.9,.95,1.98,WIN).y(.16,.16,.7,-.9,1.35,-2,K,{rx:PI/2}).y(.16,.16,.7,.9,1.35,-2,K,{rx:PI/2});
  const u=new Mk(t);u.y(.85,.95,.2,0,.06,0,'D',{s:16}).b(1.9,.72,2.2,0,.12,-.1,'H',{tx:.72,tz:.66,sz:-.08}).b(1.95,.2,.9,0,.24,-.72,'T',{tx:.95}).b(.7,.42,.5,0,.28,.92,'D').y(.13,.17,2.7,0,.5,2.2,K2,{rx:PI/2}).y(.21,.21,.42,0,.5,3.45,K,{rx:PI/2}).y(.3,.34,.24,-.35,.92,-.3,'D').y(.03,.03,1.4,.6,1.4,-.8,K,{s:5});return[m.end(),u.end(),[0,1.36,-.15]]},
 sammler(t){const m=wheels(new Mk(t),1.25,[-1.7,-.3,1.6],.66);m.b(2.2,.5,5,0,.62,0,'D').b(2.4,1.3,1.4,0,1,1.7,'T',{tz:.75,sz:-.12}).b(2,.5,.1,0,1.55,2.33,GL,{rx:-.22}).b(2.7,1.35,3.2,0,1.05,-.85,'H',{tx:1.12,tz:1.08}).b(2.5,.1,2.9,0,2.36,-.85,K).b(2.75,.18,.3,0,1.5,-.85,'T',{tx:1}).b(2.2,.3,.6,0,.35,2.75,'#e8b53a').b(.3,.2,.08,-.8,1.1,2.42,WIN).b(.3,.2,.08,.8,1.1,2.42,WIN);
  const u=new Mk(t);u.add(new T3.OctahedronGeometry(.8),-.4,.2,.5,'#2fb5a0').add(new T3.OctahedronGeometry(.9),.4,.25,-.4,'#ef8a4c').add(new T3.OctahedronGeometry(.6),-.5,.2,-1,'#2fb5a0');return[m.end(),u.end(),[0,2.2,-.7],'cargo']},
 haubitze(t){const m=tracks(new Mk(t),1.15,4.6);m.b(2.1,.75,4.4,0,.5,0,'H',{tz:.82}).b(2.7,.2,4,0,1.1,0,'H').b(1.5,.7,1,0,1.25,1.35,'T',{tz:.6}).b(1.2,.25,.08,0,1.5,1.82,GL,{rx:-.3}).b(2.2,.6,.3,0,.3,-2.4,K2);
  const u=new Mk(t);u.b(1.9,.9,1.7,0,.1,-.5,'H',{tx:.8,tz:.7}).b(1.94,.18,.5,0,.4,-.8,'T',{tx:1}).y(.16,.24,4.6,0,1.55,1.4,K2,{rx:PI/2-.42}).y(.27,.27,.5,0,2.42,3.35,K,{rx:PI/2-.42}).b(.6,.6,.9,0,.5,.2,'D',{rx:-.42});return[m.end(),u.end(),[0,1.25,-.6]]},
 falke(t){const m=new Mk(t);m.b(1.15,1.1,2.9,0,0,.2,'H',{tx:.7,tz:.8}).b(.9,.7,1.1,0,.32,1.5,GL,{tx:.6,tz:.5,sz:-.2}).b(.4,.42,3.2,0,.45,-2.5,'H',{tx:.7}).b(.12,1.2,.7,0,.6,-4,'T',{sz:-.3}).b(1.4,.1,.5,0,.7,-3.8,'T').b(3.2,.14,.8,0,.35,0,'D').y(.26,.26,1.3,-1.45,.2,.1,K2,{rx:PI/2}).y(.26,.26,1.3,1.45,.2,.1,K2,{rx:PI/2}).b(1.18,.2,1,0,.55,-.4,'T',{tx:.8}).y(.12,.12,.5,0,1.25,0,K).y(.07,.07,1.1,0,-.05,1.7,K,{rx:PI/2});
  const u=new Mk(t);u.b(7,.05,.26,0,0,0,K2).b(.26,.05,7,0,0,0,K2).y(.22,.22,.18,0,0,0,K);return[m.end(),u.end(),[0,1.5,0],'rotor']},
 hq(t){const m=new Mk(t);m.b(7.6,.35,7.6,0,-.1,0,CN).b(5.6,3,4.6,-.4,.2,-.8,'H').b(3.4,1.7,3,-1.1,3.1,-1,'H').b(5.7,.35,4.7,-.4,2.2,-.8,'T',{tx:1,tz:1}).b(2.6,.55,.1,-1.1,3.7,.42,WIN).b(4.4,.5,.1,-.4,1.1,1.45,WIN).b(1.4,1.7,.2,-.4,.2,1.5,K).b(1.9,1.8,2.2,2.5,.2,1.7,'D').b(1.95,.2,2.25,2.5,1.6,1.7,'T').y(.08,.12,4,-2.4,5.8,-2,K2,{s:6}).b(1.3,.7,.05,-1.72,7,-2,'T',{tx:1,tz:1}).y(.9,1,1.2,1.4,3.6,-1.6,'D');for(const[x,z]of[[-3.4,3.2],[3.4,3.4],[3.4,-3.4],[-3.4,-3.4]])m.b(.5,1,.5,x,.2,z,ST).b(.3,.16,.3,x,1.2,z,WIN);
  const u=new Mk(t);u.y(.12,.12,1,0,.3,0,K2).add(new T3.SphereGeometry(1.5,14,6,0,2*PI,0,.9),0,1.5,-1.1,ST,{rx:-1.1,sm:1}).add(new T3.SphereGeometry(1.48,14,6,0,2*PI,0,.9).scale(-1,1,1),0,1.52,-1.06,'D',{rx:-1.1}).y(.05,.05,1.2,0,1.2,.1,K2,{rx:1.1,s:5});return[m.end(),u.end(),[1.4,4.2,-1.6],'spin']},
 kraftwerk(t){const m=new Mk(t);m.b(5.6,.3,5.6,0,-.1,0,CN);for(const x of[-1.35,1.35]){m.y(.85,1.25,2.6,x,1.5,-1,CN,{s:18}).y(1.02,.85,1.6,x,3.6,-1,CN,{s:18}).y(1.05,1.03,.3,x,4,-1,'T',{s:18}).y(.9,.9,.1,x,4.38,-1,K,{s:18})}m.b(4.4,1.6,1.9,0,.2,1.5,'H').b(4.46,.25,1.95,0,1.25,1.5,'T',{tx:1}).b(.9,.5,.1,-1.2,.7,2.45,WIN).b(.9,.5,.1,1.2,.7,2.45,WIN).y(.2,.2,3,0,1,.2,K2,{rx:PI/2});return[m.end()]},
 raffinerie(t){const m=new Mk(t);m.b(7.6,.3,7.6,0,-.1,0,CN).b(3.6,3,4.4,-1.8,.2,-1.2,'H').b(3.66,.35,4.46,-1.8,2.3,-1.2,'T',{tx:1,tz:1}).y(1.3,1.3,3.6,1.9,2,-2,ST,{s:18}).s(1.3,1.9,3.8,-2,ST,{half:1}).y(1.33,1.33,.4,1.9,2.6,-2,'T',{s:18}).y(.9,.9,2.6,1.9,1.5,.5,ST,{s:16}).y(.32,.42,5.6,-3,3,-2.8,K2).y(.36,.36,.4,-3,5.5,-2.8,'T').b(3.4,.25,2.4,0,.2,2.6,K2).b(3.4,.1,.35,0,.42,3.5,'#e8b53a').b(.3,2,.3,-1.8,.2,2.2,ST).b(.3,2,.3,1.8,.2,2.2,ST).b(4,.35,.6,0,2.2,2.2,'T').b(1.6,.5,.1,-1.8,1,1,WIN).y(.16,.16,3,.3,2.6,-1.6,K2,{rz:PI/2});return[m.end()]},
 kaserne(t){const m=new Mk(t);m.b(5.6,.3,5.6,0,-.1,0,CN).b(4.8,1.8,2.4,0,.2,-1.2,'H').add(new T3.CylinderGeometry(1.3,1.3,4.7,16,1,false,-PI/2,PI),0,1.9,-1.2,'D',{rz:PI/2,ry:0}).b(1.1,1.5,.2,0,.2,.05,K).b(.8,.5,.1,-1.5,.95,.04,WIN).b(.8,.5,.1,1.5,.95,.04,WIN).b(4.85,.25,2.45,0,1.6,-1.2,'T',{tx:1,tz:1}).y(.06,.08,3.8,2.1,2,1.8,K2,{s:6}).b(1.2,.7,.05,1.48,3.1,1.8,'T',{tx:1,tz:1});for(let i=0;i<5;i++)m.b(.7,.45,.45,-2.3+i*.72,.2,2.3,'#b99b6b',{tx:.85,tz:.8});return[m.end()]},
 fabrik(t){const m=new Mk(t);m.b(7.6,.3,7.6,0,-.1,0,CN).b(6.8,3,5.4,0,.2,-.9,'H',{tx:1,tz:1}).b(3.6,2.5,.2,0,.2,1.82,K).b(4,.4,.5,0,2.65,1.85,'T');for(let i=0;i<3;i++)m.b(2.1,1.1,5.2,-2.25+i*2.25,3.2,-.9,'D',{tx:.3,tz:1,sz:0}).b(.06,.5,4.4,-1.6+i*2.25,3.4,-.9,WIN,{rz:.7,tx:1});m.b(6.86,.3,5.46,0,2.3,-.9,'T',{tx:1,tz:1}).b(3.4,.06,2,0,.22,2.7,K2);for(const s of[-1,1])m.b(.3,.07,2,s*1.5,.26,2.7,'#e8b53a').y(.36,.44,2.6,s*2.9,4.2,-2.7,K2);return[m.end()]},
 turm(t){const m=new Mk(t);m.b(3.7,.4,3.7,0,-.1,0,CN).b(2.7,2.6,2.7,0,.3,0,'H',{tx:.66,tz:.66}).b(2.2,.4,2.2,0,2.7,0,'T',{tx:1,tz:1}).b(.6,.9,.1,0,.3,1.32,K,{rx:-.16});const u=new Mk(t);u.y(.85,1,.3,0,.1,0,'D',{s:16}).b(1.6,.95,1.8,0,.2,-.1,'H',{tx:.75,tz:.7}).b(1.64,.2,.6,0,.5,-.5,'T',{tx:1}).y(.13,.16,2.4,-.32,.7,1.6,K,{rx:PI/2}).y(.13,.16,2.4,.32,.7,1.6,K,{rx:PI/2});return[m.end(),u.end(),[0,3.1,0]]},
 labor(t){const m=new Mk(t);m.b(5.6,.3,5.6,0,-.1,0,CN).b(4.6,1.7,4.4,0,.2,-.3,'H').s(1.75,-.4,1.8,-.4,GL,{half:1}).y(1.85,1.9,.3,-.4,1.95,-.4,'T',{s:18}).b(1.2,3.6,1.2,1.6,.2,-1.6,'D').b(1.25,.3,1.25,1.6,3.2,-1.6,'T',{tx:1,tz:1}).b(3,.45,.1,0,.9,1.9,WIN).b(1,1.2,.1,1.4,.2,1.92,K);const u=new Mk(t);u.y(.08,.08,1,0,.3,0,K2).b(2.4,.6,.12,0,.7,0,ST).b(.3,.3,.3,0,.45,0,K);return[m.end(),u.end(),[1.6,3.9,-1.6],'spin']}};
const geoC={},geo=(ty,tm)=>geoC[ty+tm]??=MODEL[ty](TEAM[tm]);
function mesh(ty,tm){const[g,g2,pv,mode]=geo(ty,tm),o=new T3.Group(),b=new T3.Mesh(g,MAT);b.castShadow=b.receiveShadow=true;o.add(b);o.body=b;if(g2){const t=new T3.Mesh(g2,MAT);t.position.set(...pv);t.castShadow=true;o.add(t);o.top=t;o.mode=mode||'turret'}if(U[ty]?.arm==='inf')o.scale.setScalar(1.25);return o}
// Vorschaubilder für die Karten werden aus den echten Modellen gerendert
const THUMB={};
function thumbs(){const s=new T3.Scene();s.background=new T3.Color('#2a5f69');const l=new T3.DirectionalLight('#ffe0b8',3.6);l.position.set(3,5,4);s.add(l,new T3.HemisphereLight('#cfe8f2','#7a5a3a',1.9));const c=new T3.PerspectiveCamera(28,176/132,.1,200);ren.setPixelRatio(1);ren.setSize(176,132,false);const v=document.createElement('canvas');v.width=176;v.height=132;const x=v.getContext('2d');
 for(const k of[...Object.keys(U),...Object.keys(B)]){const o=mesh(k,0);if(k==='falke')o.top.rotation.y=.5;s.add(o);const bx=new T3.Box3().setFromObject(o),ct=bx.getCenter(new T3.Vector3()),r=bx.getSize(new T3.Vector3()).length()*(k==='falke'?.36:.5);o.position.sub(ct);const d=r/sin(14*PI/180)*.92;c.position.set(d*.55,d*.42,d*.72);c.lookAt(0,0,0);ren.render(s,c);x.drawImage(gl,0,0,176,132);THUMB[k]=v.toDataURL('image/jpeg',.86);s.remove(o)}}
// Instanzen: Deko, Kupfer, Geschosse, Trümmer, Brandflecken, Auswahlringe
const M4=new T3.Matrix4(),Q=new T3.Quaternion(),V=new T3.Vector3(),V2=new T3.Vector3(),E=new T3.Euler();
const setI=(im,i,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{E.set(rx,ry,rz,'YXZ');M4.compose(V.set(x,y,z),Q.setFromEuler(E),V2.set(sx,sy,sz));im.setMatrixAt(i,M4)};
const inst=(g,m,n,sh)=>{const i=new T3.InstancedMesh(g,m,n);i.frustumCulled=false;i.castShadow=!!sh;i.receiveShadow=!!sh;scene.add(i);return i};
const deco=[];{const t=TEAM[0],pal=new Mk(t);for(let i=0;i<5;i++)pal.y(.17-i*.015,.21-i*.015,.95,.05*i*i,.45+i*.88,0,'#8a6239',{rz:-.06*i,s:7});for(let i=0;i<8;i++){const a=i*PI/4;for(let k=0;k<3;k++)pal.b(.5-.12*k,.06,1,.8+sin(a)*(.5+k*.75),4.4-.2*k*k,cos(a)*(.5+k*.75),k%2?'#5d8a35':'#4a7a2e',{ry:a,rx:.18+.35*k,tx:.9})}
 const bu=new Mk(t);bu.add(new T3.IcosahedronGeometry(.55,0),0,.3,0,'#7d8441').add(new T3.IcosahedronGeometry(.4,0),.5,.2,.2,'#959347').add(new T3.IcosahedronGeometry(.35,0),-.35,.18,.4,'#6a7438');
 const ro=new Mk(t);ro.add(new T3.DodecahedronGeometry(.8,0),0,.25,0,'#b8683f').add(new T3.DodecahedronGeometry(.45,0),.9,.1,.3,'#d08a5c');
 const put={p:[],b:[],r:[]};let g=0;while(g++<2600){const x=rnd()*W,z=rnd()*W,c=cellOf(x,z),l=lakeF(x/C,z/C),r=rockF(x/C,z/C);if(stat[c]||ORE0.some(o=>o.c===c))continue;if(HOME.some(h=>hypot(x/C-h[0]-.5,z/C-h[1]-.5)<4))continue;if(l>-.75&&rnd()<.5&&put.p.length<70)put.p.push([x,z,c]);else if(r>-.6&&rnd()<.3&&put.r.length<150)put.r.push([x,z,c]);else if(rnd()<.05&&put.b.length<170)put.b.push([x,z,c]);if(r>-.35&&rnd()<.03)put.p.push([x,z,c])}
 for(const[k,m]of[['p',pal],['b',bu],['r',ro]]){const im=inst(m.end(),MAT,put[k].length,1);put[k].forEach(([x,z,c],i)=>{const s=.7+rnd()*.7;setI(im,i,x,H(x,z)-.05,z,s,s*(.85+rnd()*.3),s,0,rnd()*7);deco.push({im,i,c,m:M4.clone(),off:0})})}}
const hide=new T3.Matrix4().makeScale(0,0,0);
function decoSync(){for(const d of deco){const o=occ[d.c]!==0;if(o!==!!d.off){d.off=o;d.im.setMatrixAt(d.i,o?hide:d.m);d.im.instanceMatrix.needsUpdate=true}}}
const oreG=(()=>{const m=new Mk(TEAM[0]);m.add(new T3.ConeGeometry(.42,2,5),0,.9,0,'#38c4ad',{rz:.12}).add(new T3.ConeGeometry(.33,1.5,5),.55,.6,.2,'#ef8a4c',{rz:-.4}).add(new T3.ConeGeometry(.3,1.3,5),-.5,.55,.3,'#2aa792',{rz:.45}).add(new T3.ConeGeometry(.28,1.1,5),.1,.5,-.55,'#d9713a',{rx:-.4}).add(new T3.DodecahedronGeometry(.6,0),0,.05,0,'#8a4a30');for(let i=0;i<m.g.length*.6;i++)m.g[i]=.22;return m.end()})();
const oreI=inst(oreG,MAT,ORE0.length,1);
const oreSync=()=>{ore.forEach((o,i)=>{const s=o.am>0?.55+.65*o.am/o.max:0;setI(oreI,i,o.x,H(o.x,o.z)-.1,o.z,s,s,s,0,i*1.7)});oreI.instanceMatrix.needsUpdate=true};
const add=c=>new T3.MeshBasicMaterial({color:c,blending:T3.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false});
const trI=inst(new T3.BoxGeometry(.09,.09,1),add('#ffd27a'),160),prI=inst(new T3.BoxGeometry(.24,.24,.9),new T3.MeshBasicMaterial({color:'#ffe2a6',toneMapped:false}),160);
const cz=document.createElement('canvas');cz.width=cz.height=64;{const x=cz.getContext('2d'),g=x.createRadialGradient(32,32,3,32,32,31);g.addColorStop(0,'rgba(20,12,8,.85)');g.addColorStop(.5,'rgba(30,18,12,.5)');g.addColorStop(1,'rgba(30,18,12,0)');x.fillStyle=g;x.fillRect(0,0,64,64)}
const scI=inst(new T3.PlaneGeometry(1,1).rotateX(-PI/2),new T3.MeshBasicMaterial({map:new T3.CanvasTexture(cz),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}),90);scI.renderOrder=1;for(let i=0;i<90;i++)scI.setMatrixAt(i,hide);let scN=0;
const scorch=(x,z,s)=>{setI(scI,scN++%90,x,H(x,z)+.07,z,s,1,s,0,random()*7);scI.instanceMatrix.needsUpdate=true};
const rgI=inst(new T3.RingGeometry(.86,1,36).rotateX(-PI/2),new T3.MeshBasicMaterial({color:'#9ff0b0',transparent:true,opacity:.95,depthWrite:false,toneMapped:false,side:2}),80);rgI.renderOrder=2;
const dbI=inst(new T3.BoxGeometry(.4,.3,.5),new T3.MeshStandardMaterial({color:'#3a332e'}),120),deb=[];
// Partikel
class Parts{constructor(n,blend){this.n=n;this.a=[];const g=this.g=new T3.BufferGeometry();for(const[k,s]of[['position',3],['col',4],['sz',1]])g.setAttribute(k,new T3.BufferAttribute(new Float32Array(n*s),s).setUsage(T3.DynamicDrawUsage));
 this.m=new T3.ShaderMaterial({transparent:true,depthWrite:false,blending:blend,uniforms:{s:{value:600}},vertexShader:'attribute vec4 col;attribute float sz;varying vec4 c;uniform float s;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=sz*s/-p.z;}',fragmentShader:'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.15,d);if(a<.01)discard;gl_FragColor=vec4(c.rgb,c.a*a);}'});
 const p=new T3.Points(g,this.m);p.frustumCulled=false;p.renderOrder=5;scene.add(p)}
 add(x,y,z,vx,vy,vz,l,s0,s1,r,g,b,al,gr=0){if(this.a.length<this.n)this.a.push({x,y,z,vx,vy,vz,l,t:0,s0,s1,r,g,b,al,gr})}
 up(dt){const A=this.a,P=this.g.attributes.position.array,Cc=this.g.attributes.col.array,S=this.g.attributes.sz.array;let j=0;for(let i=0;i<A.length;i++){const p=A[i];p.t+=dt;if(p.t>=p.l)continue;const k=p.t/p.l;p.vy-=p.gr*dt;const f=1-1.6*dt;p.vx*=f;p.vz*=f;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;A[j]=p;P[j*3]=p.x;P[j*3+1]=p.y;P[j*3+2]=p.z;Cc[j*4]=p.r;Cc[j*4+1]=p.g;Cc[j*4+2]=p.b;Cc[j*4+3]=p.al*(1-k)*min(1,k*8+.3);S[j]=lerp(p.s0,p.s1,sqrt(k));j++}A.length=j;this.g.setDrawRange(0,j);for(const k in this.g.attributes)this.g.attributes[k].needsUpdate=true}}
const smoke=new Parts(900,T3.NormalBlending),fire=new Parts(900,T3.AdditiveBlending);

/* ---------- 5 Wegfindung: ein Flussfeld je Ziel, von ganzen Gruppen geteilt ---------- */
let gver=0;const fc=new Map(),blk=c=>stat[c]||occ[c];
function gridChanged(){gver++;fc.clear();for(let z=0;z<N;z++)for(let x=0;x<N;x++){let n=0;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const X=x+a,Z=z+b;if(X<0||Z<0||X>=N||Z>=N||blk(Z*N+X))n=1}near[z*N+x]=n}decoSync()}
const D8=[[1,0,10],[-1,0,10],[0,1,10],[0,-1,10],[1,1,14],[1,-1,14],[-1,1,14],[-1,-1,14]];
const canStep=(x,z,a,b)=>{const X=x+a,Z=z+b;if(X<0||Z<0||X>=N||Z>=N||blk(Z*N+X))return false;return !(a&&b)||(!blk(z*N+X)&&!blk(Z*N+x))};
function field(key,seeds){let f=fc.get(key);if(f)return f;f=new Uint16Array(NN).fill(65535);const bk=Array.from({length:32},()=>[]);let cnt=0;for(const s of seeds){f[s]=0;bk[0].push(s);cnt++}
 for(let d=0;cnt>0;d++){const q=bk[d&31];while(q.length){const c=q.pop();cnt--;if(f[c]!==d)continue;const x=c%N,z=(c-x)/N;for(const[a,b,w]of D8){if(!canStep(x,z,a,b))continue;const n=(z+b)*N+x+a,v=d+w+(near[n]?7:0);if(v<f[n]){f[n]=v;bk[v&31].push(n);cnt++}}}}
 if(fc.size>50)fc.delete(fc.keys().next().value);fc.set(key,f);return f}
const foot=b=>{const a=[];for(let z=0;z<b.d.s;z++)for(let x=0;x<b.d.s;x++)a.push((b.cz+z)*N+b.cx+x);return a};
const fieldTo=c=>field(c,[c]),fieldB=b=>field('b'+b.id,foot(b));
function freeNear(c,maxR=14){if(!blk(c))return c;const x=c%N,z=(c-x)/N;for(let r=1;r<maxR;r++){let best=-1,bd=1e9;for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){if(max(abs(a),abs(b))!==r)continue;const X=x+a,Z=z+b;if(X<0||Z<0||X>=N||Z>=N)continue;const n=Z*N+X;if(!blk(n)&&a*a+b*b<bd){bd=a*a+b*b;best=n}}if(best>=0)return best}return c}
function los(x0,z0,x1,z1,w=.8){const dx=x1-x0,dz=z1-z0,l=hypot(dx,dz);if(l<.01)return true;const n=Math.ceil(l/1),px=-dz/l*w,pz=dx/l*w;for(let i=1;i<=n;i++){const x=x0+dx*i/n,z=z0+dz*i/n;if(blk(cellOf(x+px,z+pz))||blk(cellOf(x-px,z-pz)))return false}return true}
const cx_=c=>(c%N+.5)*C,cz_=c=>(floor(c/N)+.5)*C;
function way(u,f){// Feld einige Schritte verfolgen und so weit wie möglich abkürzen
 let c=cellOf(u.x,u.z);if(blk(c)){c=freeNear(c);return[cx_(c),cz_(c)]}if(f[c]===65535)return null;let best=null;
 for(let i=0;i<13;i++){const x=c%N,z=(c-x)/N;let b=-1,bv=f[c];for(const[a,e]of D8){const X=x+a,Z=z+e;if(X<0||Z<0||X>=N||Z>=N)continue;const n=Z*N+X;if(f[n]<bv&&(f[n]===0||canStep(x,z,a,e))){bv=f[n];b=n}}if(b<0)break;c=b;const p=[cx_(c),cz_(c)];if(!best||los(u.x,u.z,p[0],p[1]))best=p;else if(i>3)break}
 return best}

/* ---------- 6 Simulation ---------- */
let units=[],blds=[],byId=new Map(),proj=[],strikes=[],heals=[],wrecks=[],nid=1,time=0,diff=1,over=0,mode='menu',paused=false;
let money=[0,0],pow=[[0,0],[0,0]],cool={},kills=[0,0],lost=0;const vis=new Uint8Array(NN),fogV=new Float32Array(NN);
const alive=e=>e&&!e.dead,cnt=(tm,ty)=>units.reduce((n,u)=>n+(u.team===tm&&(!ty||u.type===ty)),0),has=(tm,ty,all)=>blds.some(b=>b.team===tm&&b.type===ty&&(all||b.done));
const seen=e=>e.team===0||reveal||(e.kind==='b'?e.known:vis[cellOf(e.x,e.z)]===2),visAt=(x,z)=>reveal||vis[cellOf(x,z)]===2;let reveal=true;
function spawnU(ty,tm,x,z,o={}){const d=U[ty],u={id:nid++,kind:'u',type:ty,team:tm,d,x,z,y:d.air?7:0,hp:d.hp,max:d.hp,r:d.r,rot:tm?PI*1.25:PI*.25,tr:0,v:0,cd:0,sc:random()*.3,ord:'idle',hx:x,hz:z,xp:0,rk:0,wt:0,stk:0,cargo:0,...o};u.tr=u.rot;u.m=mesh(ty,tm);if(u.m.mode==='cargo')u.m.top.visible=false;scene.add(u.m);units.push(u);byId.set(u.id,u);if(ty==='sammler')u.ord='harvest';return u}
function spawnB(ty,tm,cx,cz,done){const d=B[ty],b={id:nid++,kind:'b',type:ty,team:tm,d,cx,cz,x:(cx+d.s/2)*C,z:(cz+d.s/2)*C,hp:done?d.hp:d.hp*.1,max:d.hp,r:d.s*C*.46,done:!!done,pr:done?1:0,q:[],qt:0,cd:0,sc:0,tr:tm?PI*1.25:PI*.25,known:tm===0};b.y=H(b.x,b.z);for(const c of foot(b))occ[c]=b.id;b.m=mesh(ty,tm);b.m.position.set(b.x,b.y+.12,b.z);scene.add(b.m);blds.push(b);byId.set(b.id,b);gridChanged();calcP();for(const u of units)u.wt=0;return b}
function calcP(){for(const t of[0,1]){let g=0,n=0;for(const b of blds)if(b.team===t&&b.done)b.d.pw>0?g+=b.d.pw:n-=b.d.pw;pow[t]=[g,n]}}
const low=t=>pow[t][1]>pow[t][0];
function canPlace(tm,ty,cx,cz){const s=B[ty].s;if(cx<1||cz<1||cx+s>=N||cz+s>=N)return false;for(let z=-1;z<=s;z++)for(let x=-1;x<=s;x++){const c=(cz+z)*N+cx+x,inn=x>=0&&z>=0&&x<s&&z<s;if(occ[c]||(inn&&(stat[c]||ore.some(o=>o.am>0&&o.c===c)))||(z===s&&stat[c]))return false;if(inn&&tm===0&&!vis[c])return false}
 return blds.some(b=>b.team===tm&&max(abs(b.cx+b.d.s/2-cx-s/2),abs(b.cz+b.d.s/2-cz-s/2))<b.d.s/2+s/2+7)}
function place(tm,ty,cx,cz){const d=B[ty];if(money[tm]<d.cost||(d.need&&!has(tm,d.need))||!canPlace(tm,ty,cx,cz))return null;money[tm]-=d.cost;const b=spawnB(ty,tm,cx,cz);if(tm===0)sfx('place',b.x,b.z);return b}
function enqueue(tm,ty){const d=U[ty];if(!has(tm,d.from))return`Dafür brauchst du: ${B[d.from].n}`;if(d.need&&!has(tm,d.need))return`Dafür brauchst du: ${B[d.need].n}`;if(money[tm]<d.cost)return'Nicht genug Kupfer';const queued=blds.reduce((n,b)=>n+(b.team===tm?b.q.length:0),0);if(cnt(tm)+queued>=CAP)return`Truppenlimit erreicht (${CAP})`;const f=blds.filter(b=>b.team===tm&&b.done&&b.type===d.from).sort((a,b)=>a.q.length-b.q.length)[0];money[tm]-=d.cost;f.q.push(ty);return''}
function dequeue(ty){for(const b of blds)if(b.team===0){const i=b.q.lastIndexOf(ty);if(i>=0){b.q.splice(i,1);if(i===0)b.qt=0;money[0]+=U[ty].cost;return true}}return false}
const door=b=>[b.x,(b.cz+b.d.s+.5)*C];
const slots=[[0,0]];for(let r=1;r<8;r++)for(let i=0;i<r*6;i++){const a=i/(r*6)*2*PI;slots.push([cos(a)*r*2.9,sin(a)*r*2.9])}
function command(us,kind,x,z,tg){us=us.filter(alive);if(!us.length)return;if(tg){for(const u of us){if(!u.d.w){goto_(u,x,z,'move');continue}u.ord='attack';u.tg=tg;u.wt=0;u.stk=0}return}
 const g=freeNear(cellOf(x,z)),gx=blk(cellOf(x,z))?cx_(g):x,gz=blk(cellOf(x,z))?cz_(g):z,left=us.slice();
 for(const[a,b]of slots){if(!left.length)break;const X=gx+a,Z=gz+b;if(X<2||Z<2||X>W-2||Z>W-2)continue;const bl=blk(cellOf(X,Z))||(a||b)&&!los(gx,gz,X,Z,.3);let i=-1,bd=1e9;left.forEach((u,k)=>{if(bl&&!u.d.air)return;const d=hypot(u.x-X,u.z-Z);if(d<bd){bd=d;i=k}});if(i<0)continue;goto_(left.splice(i,1)[0],X,Z,kind,g)}
 for(const u of left)goto_(u,gx,gz,kind,g)}
function goto_(u,x,z,kind,g){u.ord=kind;u.gx=x;u.gz=z;u.gc=g??freeNear(cellOf(x,z));u.tg=null;u.wt=0;u.stk=0;u.wp=null}
const edge=(u,t)=>hypot(u.x-t.x,u.z-t.z)-(t.kind==='b'?t.r:t.r*.5);
function hits(w,t){return WPN[w.k][t.kind==='b'?'bld':t.d.arm]}
function acquire(u,rad){const w=u.d.w;let best=null,bs=1e9;const chk=t=>{if(t.team===u.team||t.dead)return;const m=hits(w,t);if(!m)return;const d=edge(u,t);if(d>rad||(w.mn&&d<w.mn))return;if(u.team===0&&!seen(t))return;const s=d/m+(t.kind==='b'?(t.d.w?2:14):0)+(t.type==='sammler'?4:0);if(s<bs){bs=s;best=t}};units.forEach(chk);blds.forEach(chk);return best}
function move(u,tx,tz,f,dt,arr=.5){// true = angekommen
 const dd=hypot(tx-u.x,tz-u.z);if(dd<arr){u.v=0;return true}let wx=tx,wz=tz;
 if(!u.d.air){u.wt-=dt;if(u.wt<=0||!u.wp){u.wt=.16+random()*.06;u.wp=los(u.x,u.z,tx,tz)?[tx,tz]:way(u,f)}if(!u.wp){u.v=0;return true}[wx,wz]=u.wp;if(hypot(wx-u.x,wz-u.z)<.35)u.wt=0}
 const dx=wx-u.x,dz=wz-u.z,l=hypot(dx,dz)||1,a=atan2(dx,dz),df=wrap(a-u.rot),tn=u.d.turn||9;u.rot=wrap(u.rot+clamp(df,-tn*dt,tn*dt));const al=u.d.turn?max(0,cos(df))**2:1,sp=u.d.sp*al*(dd<3&&u.d.turn?max(.35,dd/3):1);u.v+=(sp-u.v)*min(1,dt*5);const st=min(u.v*dt,l),ox=u.x,oz=u.z;shift(u,dx/l*st,dz/l*st);
 const mv=hypot(u.x-ox,u.z-oz);if(mv<u.d.sp*dt*.15&&al>.5)u.stk+=dt;else u.stk=max(0,u.stk-dt*.5);if(u.stk>1){u.stk=0;if(dd<9)return true;const j=random()*7;shift(u,cos(j)*.8,sin(j)*.8);u.wt=0}return false}
function shift(u,dx,dz){let x=clamp(u.x+dx,2,W-2),z=clamp(u.z+dz,2,W-2);if(!u.d.air&&blk(cellOf(x,z))&&!blk(cellOf(u.x,u.z))){if(!blk(cellOf(x,u.z)))z=u.z;else if(!blk(cellOf(u.x,z)))x=u.x;else return}u.x=x;u.z=z}
function aim(u,t,dt,tn){const a=atan2(t.x-u.x,t.z-u.z),d=wrap(a-u.tr);u.tr=wrap(u.tr+clamp(d,-tn*dt,tn*dt));return abs(d)<.22}
const rkM=[1,1.25,1.55];
function fight(u,t,dt,moving){const w=u.d.w;if(!t||w.still&&moving)return;const ok=aim(u,t,dt,u.d.turn?4.5:12);if(!u.d.turn&&!moving)u.rot=u.tr;if(u.d.air&&!moving)u.rot=wrap(u.rot+clamp(wrap(u.tr-u.rot),-3*dt,3*dt));if(ok&&u.cd<=0){const d=edge(u,t);if(d<=w.rg&&(!w.mn||d>=w.mn)){u.cd=w.cd*(.92+random()*.16);shoot(u,t,w)}}}
function shoot(u,t,w){const dmg=w.d*(rkM[u.rk||0]),s=visAt(u.x,u.z),len=u.type==='bulle'?3.6:u.type==='haubitze'?3:u.type==='turm'?2.8:u.type==='falke'?.6:1.4,sy=u.y+(u.type==='bulle'?1.9:u.type==='haubitze'?3.7:u.type==='turm'?3.9:u.type==='falke'?0:u.type==='fuchs'?2:1.6),sd=u.type==='falke'?(u.sd=-(u.sd||1))*1.4:u.type==='turm'?(u.sd=-(u.sd||1))*.32:0,x=u.x+sin(u.tr)*len+cos(u.tr)*sd,z=u.z+cos(u.tr)*len-sin(u.tr)*sd,ty=(t.y||0)+(t.kind==='b'?1.8:1);
 if(w.k==='mg'){hurt(t,dmg,'mg',u);if(s){tracer(x,sy,z,t.x+(random()-.5),ty,t.z+(random()-.5));fire.add(x,sy,z,0,0,0,.06,1.1,.5,1,.75,.3,.9);if(random()<.4)smoke.add(t.x+random()-.5,ty*.5,t.z+random()-.5,0,1,0,.4,.4,1,.75,.6,.45,.4);sfx('mg',x,z)}return}
 const d=hypot(t.x-x,t.z-z),a=w.k==='art';proj.push({x,y:sy,z,sy,sx:x,sz:z,t,tx:t.x+(a?(random()-.5)*2.4:0),ty,tz:t.z+(a?(random()-.5)*2.4:0),k:w.k,dmg,u,spl:w.spl||0,sp:a?21:w.k==='rkt'?27:62,d0:max(d,1),g:0,s});
 if(s){const n=w.k==='mg'?1:4;for(let i=0;i<n;i++){fire.add(x,sy,z,sin(u.tr)*6*random(),random(),cos(u.tr)*6*random(),.12,1.8,.6,1,.7,.25,.9);smoke.add(x,sy,z,sin(u.tr)*3*random(),1+random(),cos(u.tr)*3*random(),.7,.7,2,.8,.74,.66,.35)}sfx(w.k==='rkt'?'rkt':a?'art':'can',x,z)}}
let lastAl=-99;
function hurt(t,d,k,src){if(t.dead)return;t.hp-=d*WPN[k][t.kind==='b'?'bld':t.d.arm]*(t.kind==='b'&&!t.done?1.3:1);t.hit=time;
 if(t.team===0&&(t.kind==='b'||t.type==='sammler')&&time-lastAl>14&&mode==='play'){lastAl=time;ping={x:t.x,z:t.z,t:time};toast(t.kind==='b'?'Basis wird angegriffen!':'Sammler wird angegriffen!');sfx('alarm')}
 if(t.team===1&&t.kind==='b')AI[1].alarm=[src?.x??t.x,src?.z??t.z,time];if(t.team===0&&autoBoth)AI[0].alarm=[src?.x??t.x,src?.z??t.z,time];
 if(t.kind==='u'&&t.d.w&&t.ord==='idle'&&!t.tg&&src?.kind&&alive(src)&&hits(t.d.w,src))t.tg=src;if(t.hp<=0)kill(t,src)}
function kill(t,src){t.dead=true;byId.delete(t.id);const v=visAt(t.x,t.z);if(src){kills[src.team]++;if(src.kind==='u'){src.xp+=(t.d.cost||2000);const n=src.xp>=src.d.cost*5?2:src.xp>=src.d.cost*1.6?1:0;if(n>src.rk){src.rk=n;src.hp=min(src.max,src.hp+src.max*.3);if(src.team===0)sfx('rank',src.x,src.z)}}}if(t.team===0)lost++;
 if(t.kind==='b'){for(const c of foot(t))occ[c]=0;gridChanged();calcP();if(v){for(let i=0;i<7;i++)boomL.push({t:i*.11,x:t.x+(random()-.5)*t.r*1.6,z:t.z+(random()-.5)*t.r*1.6,s:1.7+random()});scorch(t.x,t.z,t.r*3)}wrecks.push({m:t.m,t:0,l:2.2,sink:t.d.h/1.6});for(const u of units)u.wt=0}
 else if(t.d.arm==='inf'){if(v){for(let i=0;i<4;i++)smoke.add(t.x,.8,t.z,random()*2-1,1,random()*2-1,.6,.6,1.4,.6,.45,.35,.5)}wrecks.push({m:t.m,t:0,l:4,fall:1,sink:.5})}
 else{if(v){boom(t.x,t.y+.8,t.z,1.5);scorch(t.x,t.z,5)}t.m.body.material=WRECK;if(t.m.top){t.m.top.material=WRECK;t.m.top.rotation.x=.15;t.m.top.position.y+=.1}wrecks.push({m:t.m,t:0,l:9,sink:.7,smoke:1,x:t.x,z:t.z,air:t.d.air})}
 sel.delete(t)}
function splash(x,z,r,d,k,src){for(const t of[...units,...blds])if(!t.dead&&t.team!==src.team&&!t.d.air){const q=max(0,hypot(t.x-x,t.z-z)-t.r*.7);if(q<r)hurt(t,d*(1-.6*q/r),k,src)}}
const boomL=[];
function simUnit(u,dt){u.cd-=dt;u.sc-=dt;const d=u.d,w=d.w;if(u.rk===2&&time-(u.hit||-9)>4)u.hp=min(u.max,u.hp+u.max*.015*dt);
 if(u.type==='sammler')return harvest(u,dt);
 if(u.tg&&(u.tg.dead||(u.team===0&&!seen(u.tg)&&u.tg.kind==='u'))){u.tg=null;if(u.ord==='attack'){u.ord='idle';u.hx=u.x;u.hz=u.z}}
 if(u.sc<=0){u.sc=.25+random()*.12;if(u.ord==='move'||w.still&&u.ord==='amove'&&0){u.at=acquire(u,w.rg)}else if(u.ord!=='attack'){const n=acquire(u,w.rg+(u.ord==='amove'?5:3));if(!u.tg||n&&edge(u,u.tg)>w.rg)u.tg=n||u.tg;if(u.ord==='idle'&&u.tg&&hypot(u.x-u.hx,u.z-u.hz)>16)u.tg=null}}
 let mv=false;
 if(u.ord==='move'){mv=!move(u,u.gx,u.gz,d.air?null:fieldTo(u.gc),dt);if(!mv){u.ord='idle';u.hx=u.x;u.hz=u.z}fight(u,alive(u.at)?u.at:null,dt,mv);if(!alive(u.at))idleT(u,dt);mv&&dust(u)}
 else if(u.tg){const t=u.tg,e=edge(u,t);if(w.mn&&e<w.mn){u.tg=null}else if(e>w.rg*.93){mv=!move(u,t.x,t.z,d.air?null:t.kind==='b'?fieldB(t):fieldTo(freeNear(cellOf(t.x,t.z))),dt);dust(u);if(!mv&&e>w.rg&&u.ord==='idle')u.tg=null}else{u.v=0;u.stk=0}fight(u,t,dt,mv)}
 else if(u.ord==='amove'){mv=!move(u,u.gx,u.gz,d.air?null:fieldTo(u.gc),dt);if(!mv){u.ord='idle';u.hx=u.x;u.hz=u.z}idleT(u,dt);dust(u)}
 else{if(hypot(u.x-u.hx,u.z-u.hz)>4&&!d.air&&u.ord==='idle')goto_(u,u.hx,u.hz,'amove');u.v=0;idleT(u,dt)}
 u.mv=mv}
const idleT=(u,dt)=>{u.tr=wrap(u.tr+clamp(wrap(u.rot-u.tr),-2.5*dt,2.5*dt))};
function dust(u){if(u.d.turn&&!u.d.air&&u.v>2&&random()<.16&&visAt(u.x,u.z))smoke.add(u.x-sin(u.rot)*1.8+random()-.5,.3,u.z-cos(u.rot)*1.8+random()-.5,0,.7,0,1,.7,2.4,.85,.66,.46,.3)}
function harvest(u,dt){dust(u);if(u.ord==='move'){if(move(u,u.gx,u.gz,fieldTo(u.gc),dt)){u.ord=u.stay?'idle':'harvest';u.stay=0}return}if(u.ord!=='harvest')return;
 if(u.cargo>=300||(u.cargo>0&&u.full)){const rf=blds.filter(b=>b.team===u.team&&b.type==='raffinerie'&&b.done).sort((a,b)=>hypot(a.x-u.x,a.z-u.z)-hypot(b.x-u.x,b.z-u.z))[0];if(!rf)return;const[x,z]=door(rf);if(hypot(u.x-x,u.z-z)<2.4||move(u,x,z,fieldTo(freeNear(cellOf(x,z))),dt,2.4)&&hypot(u.x-x,u.z-z)<5){u.rot=wrap(u.rot+clamp(wrap(-u.rot),-3*dt,3*dt));const g=min(u.cargo,150*dt);u.cargo-=g;money[u.team]+=g*(u.team===1?DIFF[diff].inc:1);if(u.cargo<=0){u.full=0;u.cargo=0}else u.full=1}return}
 if(!u.o||u.o.am<=0){let b=null,bs=1e9;const rf=blds.find(q=>q.team===u.team&&q.type==='raffinerie')||u;for(const o of ore)if(o.am>0){const s=hypot(o.x-u.x,o.z-u.z)+hypot(o.x-rf.x,o.z-rf.z)*.8+units.filter(q=>q!==u&&q.o===o).length*4;if(s<bs){bs=s;b=o}}u.o=b;u.wt=0;if(!b){if(u.cargo)u.full=1;return}}
 if(hypot(u.x-u.o.x,u.z-u.o.z)<2.6){const g=min(55*dt,u.o.am,300-u.cargo);u.cargo+=g;u.o.am-=g;if(floor((u.o.am+g)/90)!==floor(u.o.am/90))oreSync();if(random()<.1&&visAt(u.x,u.z))smoke.add(u.o.x,.8,u.o.z,random()-.5,1.4,random()-.5,.7,.4,1.4,.4,.75,.66,.5)}
 else if(move(u,u.o.x,u.o.z,fieldTo(u.o.c),dt,2.5)&&hypot(u.x-u.o.x,u.z-u.o.z)>4)u.o=null}
function simB(b,dt){b.cd-=dt;b.sc-=dt;if(!b.done){b.pr+=dt/b.d.t;b.hp=min(b.max,b.hp+b.max*.9*dt/b.d.t);if(b.pr>=1){b.done=true;b.pr=1;calcP();if(b.type==='raffinerie'){const[x,z]=door(b);spawnU('sammler',b.team,x,z+1)}if(b.team===0){toast(b.d.n+' fertig',1);sfx('done')}}return}
 if(b.rep){const c=min(money[b.team],40*dt);money[b.team]-=c;b.hp+=c*3.2;if(b.hp>=b.max||c<=0){b.hp=min(b.hp,b.max);b.rep=0}}
 if(b.d.w&&!low(b.team)){if(b.tg&&(b.tg.dead||edge(b,b.tg)>b.d.w.rg||(b.team===0&&!seen(b.tg))))b.tg=null;if(!b.tg&&b.sc<=0){b.sc=.25;b.tg=acquire(b,b.d.w.rg)}if(b.tg){if(aim(b,b.tg,dt,3.5)&&b.cd<=0){b.cd=b.d.w.cd;shoot(b,b.tg,b.d.w)}}}
 if(b.q.length){b.qt+=dt/U[b.q[0]].t*(low(b.team)?.45:1);if(b.qt>=1){b.qt=0;const ty=b.q.shift(),[x,z]=door(b),u=spawnU(ty,b.team,x,z-1.6);u.rot=u.tr=0;const r=b.rally||[x+(random()-.5)*7,z+3+random()*4];if(ty!=='sammler')command([u],'amove',r[0],r[1]);if(b.team===0)sfx('ready')}}}
function simProj(dt){for(let i=proj.length;i--;){const p=proj[i];if(p.k==='rkt'&&alive(p.t)){p.tx=p.t.x;p.tz=p.t.z;p.ty=(p.t.y||0)+1}const dx=p.tx-p.x,dz=p.tz-p.z,l=hypot(dx,dz),s=p.sp*dt;if(l<=s+.3){proj.splice(i,1);const v=visAt(p.tx,p.tz);if(p.spl)splash(p.tx,p.tz,p.spl,p.dmg,p.k,p.u);else if(alive(p.t)&&hypot(p.t.x-p.tx,p.t.z-p.tz)<p.t.r+1.6)hurt(p.t,p.dmg,p.k,p.u);if(v){boom(p.tx,p.ty,p.tz,p.k==='art'?1.35:.6,p.k!=='art');if(p.k==='art')scorch(p.tx,p.tz,4)}continue}
  const oy=p.y;p.x+=dx/l*s;p.z+=dz/l*s;p.g+=s;const k=min(1,p.g/p.d0);p.y=p.k==='art'?lerp(p.sy,.3,k)+sin(k*PI)*p.d0*.36:lerp(p.sy,p.ty,k);p.rx=-atan2(p.y-oy,s);p.ry=atan2(dx,dz);if(p.k!=='twr'&&p.k!=='can'&&visAt(p.x,p.z)&&random()<dt*45)smoke.add(p.x,p.y,p.z,0,.3,0,.7,.35,1.1,.9,.86,.8,.45)}}
function airstrike(tm,x,z){strikes.push({k:'luft',tm,x,z,t:-1.6,n:0,m:[0,1,2].map(i=>{const g=jet(tm);scene.add(g);return g})});sfx('jet',x,z)}
function paradrop(tm,x,z){for(let i=0;i<6;i++){const a=i*PI/3,g=freeNear(cellOf(x+cos(a)*4,z+sin(a)*4));const u=spawnU(i%3===2?'rakete':'schuetze',tm,cx_(g),cz_(g));u.fall=9+i*1.1}sfx('jet',x,z)}
const jetC={};const jet=tm=>{const g=jetC[tm]??=(()=>{const m=new Mk(TEAM[tm]);m.b(.9,.8,6,0,0,0,'H',{tx:.6,tz:.8}).b(6,.12,2,0,.3,-.8,'H',{tz:.5,sz:-.6}).b(6.05,.13,.4,0,.32,-1.5,'T').b(.1,1.4,1.3,-.5,.5,-2.6,'T',{tz:.5,sz:-.4}).b(.1,1.4,1.3,.5,.5,-2.6,'T',{tz:.5,sz:-.4}).b(.5,.4,1.4,0,.6,1.5,GL,{tx:.5,tz:.5}).y(.35,.35,.5,0,.4,-3.1,'*#ff9a4a',{rx:PI/2});return m.end()})();const o=new T3.Mesh(g,MAT);o.castShadow=true;return o};
function simStrikes(dt){for(let i=strikes.length;i--;){const s=strikes[i];s.t+=dt;const dz=s.tm?1:-1;s.m.forEach((m,j)=>{m.position.set(s.x+(j-1)*6,15,s.z+dz*(s.t*52-(j===1?0:5)));m.rotation.y=s.tm?0:PI;if(random()<.6)fire.add(m.position.x,15.4,m.position.z-dz*3.2,0,0,0,.25,1.2,.3,1,.55,.2,.7)});
  while(s.t>-.12&&s.n<15&&s.t>-.12+s.n*.02){const j=s.n%3,o=floor(s.n/3);boomL.push({t:.34+s.n*.03,x:s.x+(j-1)*4.5+random()*1.5,z:s.z+dz*(o-2)*3.4+random()*1.5,s:2,d:130,tm:s.tm});s.n++}if(s.t>3){s.m.forEach(m=>scene.remove(m));strikes.splice(i,1)}}
 for(let i=boomL.length;i--;){const b=boomL[i];b.t-=dt;if(b.t<=0){boomL.splice(i,1);if(visAt(b.x,b.z)){boom(b.x,.8,b.z,b.s);scorch(b.x,b.z,b.s*3)}if(b.d)splash(b.x,b.z,4.4,b.d,'bomb',{team:b.tm})}}
 for(let i=heals.length;i--;){const h=heals[i];h.t-=dt;if(h.t<=0){heals.splice(i,1);continue}for(const e of[...units,...blds])if(e.team===h.tm&&hypot(e.x-h.x,e.z-h.z)<11&&(e.kind==='u'||e.done))e.hp=min(e.max,e.hp+e.max*(e.kind==='u'?.085:.03)*dt);if(random()<.5){const a=random()*7,r=random()*10;fire.add(h.x+cos(a)*r,.3,h.z+sin(a)*r,0,2.5,0,1,.5,.2,.4,1,.6,.8)}}}
function separate(){for(let i=0;i<units.length;i++){const a=units[i];if(a.dead)continue;for(let j=i+1;j<units.length;j++){const b=units[j];if(!a.d.air!==!b.d.air)continue;let dx=b.x-a.x,dz=b.z-a.z;const R=(a.r+b.r)*(a.type==='sammler'&&b.type==='sammler'?.35:a.d.air?1.6:.95);if(abs(dx)>R||abs(dz)>R)continue;let l=hypot(dx,dz);if(l>=R)continue;if(l<.01){dx=random()-.5;dz=random()-.5;l=hypot(dx,dz)}const p=(R-l)*.4,wa=b.r/(a.r+b.r);shift(a,-dx/l*p*wa,-dz/l*p*wa);shift(b,dx/l*p*(1-wa),dz/l*p*(1-wa))}}}
let vt=0,at=0;
function step(dt){time+=dt;for(const t of[0,1])if(has(t,'hq'))money[t]+=5*dt*(t?DIFF[diff].inc:1);for(const k in cool)cool[k]=max(0,cool[k]-dt);
 for(const u of units.slice())if(!u.dead){if(u.fall>0){u.fall-=dt*4;continue}simUnit(u,dt)}for(const b of blds.slice())if(!b.dead)simB(b,dt);separate();simProj(dt);simStrikes(dt);
 if(units.some(u=>u.dead))units=units.filter(u=>!u.dead);if(blds.some(b=>b.dead))blds=blds.filter(b=>!b.dead);
 vt-=dt;if(vt<=0){vt=.2;sight()}at-=dt;if(at<=0){at=1;think(1);if(autoBoth)think(0)}
 if(!over&&mode==='play'){const a=blds.some(b=>b.team===0),e=blds.some(b=>b.team===1);if(!a||!e){over=e?-1:1;overT=2.6}}}
let overT=0;
function sight(){for(let i=0;i<NN;i++)if(vis[i]===2)vis[i]=1;for(const e of[...units,...blds]){if(e.team)continue;const r=e.kind==='b'&&!e.done?4:e.d.sight,x=floor(e.x/C),z=floor(e.z/C),r2=(r+.5)**2/1;const R=Math.ceil(r);for(let b=max(0,z-R);b<=min(N-1,z+R);b++)for(let a=max(0,x-R);a<=min(N-1,x+R);a++)if((a-x)**2+(b-z)**2<=r2)vis[b*N+a]=2}
 for(const b of blds)if(b.team&&!b.known&&foot(b).some(c=>vis[c]===2))b.known=true}

/* ---------- 7 KI: spielt nach denselben Regeln wie der Mensch ---------- */
let autoBoth=false;const AI=[{},{}];
const PLAN=['kraftwerk','raffinerie','kaserne','fabrik','turm','kraftwerk','raffinerie','turm','labor','kraftwerk','turm','fabrik','turm','kraftwerk'];
function think(tm){const a=AI[tm],D=DIFF[diff],my=blds.filter(b=>b.team===tm),foe=blds.filter(b=>b.team!==tm),hq=my.find(b=>b.type==='hq')||my[0];if(!hq)return;
 let want=null,idx=0;if(my.every(b=>b.done)){const c={};for(const p of PLAN){c[p]=(c[p]||0)+1;if(my.filter(b=>b.type===p).length<c[p]){want=p;break}idx++}if(low(tm)&&has(tm,'kraftwerk'))want='kraftwerk'}
 if(want&&money[tm]>=B[want].cost){const p=spot(tm,want,hq);if(p)place(tm,want,...p)}
 const save=want&&(idx<4||a.rs);if(random()<.12)a.rs=!a.rs;
 const hv=cnt(tm,'sammler'),rf=my.filter(b=>b.type==='raffinerie'&&b.done).length;
 const inf=units.filter(u=>u.team===tm&&u.d.arm==='inf').length,veh=units.filter(u=>u.team===tm&&u.d.w&&u.d.arm!=='inf').length;
 for(const b of my){if(!b.done||b.q.length)continue;if(b.type==='fabrik'&&hv<rf*2&&!blds.some(q=>q.team===tm&&q.q.includes('sammler'))){enqueue(tm,'sammler');continue}if(save&&money[tm]<B[want].cost+500)continue;if(b.type==='kaserne'&&inf<(has(tm,'fabrik')?5+veh*1.3:6))enqueue(tm,random()<.6?'schuetze':'rakete');if(b.type==='fabrik'){const l=has(tm,'labor'),r=random();enqueue(tm,l&&r<.18?'haubitze':l&&r<.36?'falke':r<.55?'fuchs':'bulle')}}
 for(const b of my)if(b.done&&b.hp<b.max*.6&&money[tm]>600)b.rep=1;
 const army=units.filter(u=>u.team===tm&&u.d.w),home=army.filter(u=>!u.wave);
 if(a.alarm&&time-a.alarm[2]<4){const f=army.filter(u=>u.ord==='idle'&&!u.tg||(!u.wave&&u.ord==='amove'));if(f.length)command(f,'amove',a.alarm[0],a.alarm[1]);a.alarm=null}
 if(time>a.next&&home.length>=a.size&&foe.length){const t=foe.reduce((m,b)=>{const s=hypot(b.x-hq.x,b.z-hq.z)+random()*40;return s<m[0]?[s,b]:m},[1e9])[1];home.forEach(u=>u.wave=1);command(home,'amove',t.x,t.z);a.size=min(22,a.size+2);a.next=time+D.gap}
 for(const u of army)if(u.wave&&u.ord==='idle'&&!u.tg&&foe.length){const t=foe.reduce((m,b)=>{const s=hypot(b.x-u.x,b.z-u.z);return s<m[0]?[s,b]:m},[1e9])[1];command([u],'amove',t.x,t.z)}
 if(D.bomb&&tm===1&&time>a.bomb&&foe.length){a.bomb=time+D.bomb;const t=foe[floor(random()*foe.length)];airstrike(1,t.x,t.z);ping={x:t.x,z:t.z,t:time};toast('Feindlicher Luftschlag!');sfx('alarm')}}
function spot(tm,ty,hq){let best=null,bs=1e9;const s=B[ty].s,ec=HOME[1-tm],hx=hq.cx+2,hz=hq.cz+2,L=hypot(ec[0]-hx,ec[1]-hz),near_=ore.filter(o=>o.am>0);for(let z=hz-15;z<hz+15;z++)for(let x=hx-15;x<hx+15;x++){if(!canPlace(tm,ty,x,z))continue;const mx=x+s/2,mz=z+s/2;let v=hypot(mx-hx,mz-hz)+random()*2;if(ty==='raffinerie')v=v*.4+min(...near_.map(o=>hypot(o.x/C-mx,o.z/C-mz)))*1.4;if(ty==='turm'){const f=((mx-hx)*(ec[0]-hx)+(mz-hz)*(ec[1]-hz))/L;v=abs(f-8)+random()*5}if(v<bs){bs=v;best=[x,z]}}return best}

/* ---------- 8 Effekte und Ton ---------- */
const trc=[];const tracer=(x,y,z,a,b,c)=>{if(trc.length<160)trc.push({x,y,z,a,b,c,t:.07})};let shake=0;
function boom(x,y,z,s,small){const n=small?5:14;for(let i=0;i<n;i++){const a=random()*7,v=(2+random()*5)*s;fire.add(x,y,z,cos(a)*v,random()*4*s,sin(a)*v,.25+random()*.3,1.6*s,2.8*s,1,.45+random()*.35,.12,.85)}fire.add(x,y,z,0,0,0,.13,7*s,4*s,1,.85,.55,.9);for(let i=0;i<n*.7;i++){const a=random()*7,v=random()*2.4*s;smoke.add(x,y,z,cos(a)*v,1.6+random()*2*s,sin(a)*v,1+random()*1.3,1.2*s,3.6*s,.2,.17,.15,.6)}if(!small)for(let i=0;i<6*s&&deb.length<120;i++)deb.push({x,y,z,vx:(random()-.5)*12*s,vy:5+random()*7*s,vz:(random()-.5)*12*s,t:1.6,a:random()*7});if(!small&&!calm)shake=min(1,shake+.18*s*max(0,1-hypot(x-look.x,z-look.z)/45));sfx(small?'pop':'boom',x,z,s)}
let ac=null,mute=false,nb,mg;const last={};try{mute=localStorage.getItem('kp-mute')==='1'}catch(e){}
function audio(){if(ac)return ac.resume();try{ac=new(window.AudioContext||webkitAudioContext)();mg=ac.createGain();mg.gain.value=mute?0:.5;const c=ac.createDynamicsCompressor();mg.connect(c).connect(ac.destination);nb=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=random()*2-1}catch(e){ac=null}}
const GAP={mg:.05,can:.06,rkt:.08,art:.1,boom:.06,pop:.06,jet:1};
function sfx(k,x,z,s=1){if(!ac||mute||mode!=='play')return;const t=ac.currentTime;if(t-(last[k]||-9)<(GAP[k]||.03))return;last[k]=t;let v=1;if(x!==undefined)v=max(0,1-hypot(x-look.x,z-look.z)/(cdist*1.1+20));if(v<.04)return;
 const noise=(f0,f1,d,g,q=.8,ty='lowpass')=>{const n=ac.createBufferSource(),f=ac.createBiquadFilter(),a=ac.createGain();n.buffer=nb;f.type=ty;f.Q.value=q;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+d);a.gain.setValueAtTime(g*v,t);a.gain.exponentialRampToValueAtTime(.001,t+d);n.connect(f).connect(a).connect(mg);n.start(t,random()*.5);n.stop(t+d)};
 const tone=(f0,f1,d,g,ty='sine',o=0)=>{const n=ac.createOscillator(),a=ac.createGain();n.type=ty;n.frequency.setValueAtTime(f0,t+o);n.frequency.exponentialRampToValueAtTime(f1,t+o+d);a.gain.setValueAtTime(.0001,t+o);a.gain.linearRampToValueAtTime(g*v,t+o+.008);a.gain.exponentialRampToValueAtTime(.001,t+o+d);n.connect(a).connect(mg);n.start(t+o);n.stop(t+o+d)};
 ({mg(){noise(3800,900,.07,.22)},can(){noise(1500,120,.28,.7);tone(140,40,.22,.6)},twr(){noise(1500,120,.2,.5)},rkt(){noise(900,2600,.45,.28,2,'bandpass')},art(){noise(900,70,.5,.9);tone(95,30,.4,.8)},boom(){noise(1100,50,.6+.4*s,min(1.1,.6*s));tone(80,26,.5,.7)},pop(){noise(1800,150,.22,.4)},jet(){noise(500,2400,1.5,.5,1.2,'bandpass')},alarm(){tone(620,610,.16,.25,'square');tone(470,460,.2,.25,'square',.2)},done(){tone(520,520,.1,.2,'triangle');tone(780,780,.18,.2,'triangle',.1)},ready(){tone(660,660,.09,.18,'triangle')},rank(){[520,660,880].forEach((f,i)=>tone(f,f,.12,.18,'triangle',i*.09))},click(){tone(900,700,.04,.12,'triangle')},ord(){tone(360,430,.06,.16,'triangle')},atk(){tone(300,210,.1,.2,'sawtooth')},no(){tone(180,150,.14,.2,'square')},place(){noise(500,80,.3,.6);tone(110,60,.2,.5)}})[k]?.()}

/* ---------- 9 Kamera und Steuerung ---------- */
const look={x:HOME[0][0]*C+4,z:HOME[0][1]*C},sel=new Set();let cdist=60,vw=1,vh=1,ping=null,arm='',ghost=null,box=null,marks=[],pr=1;
const OFF=()=>{const p=.98;return[sin(p)*cdist,cos(p)*cdist]};
function camUp(){look.x=clamp(look.x,8,W-8);look.z=clamp(look.z,10,W-2);const[h,b]=OFF(),k=shake*shake*1.2;cam.position.set(look.x+(random()-.5)*k,h+(random()-.5)*k,look.z+b);cam.lookAt(look.x,0,look.z);cam.updateMatrixWorld();const e=clamp(cdist*.95,40,78),q=2,sx=Math.round(look.x/q)*q,sz=Math.round((look.z-6)/q)*q;sun.target.position.set(sx,0,sz);sun.position.set(sx-46,62,sz+26);if(sun.e!==e){sun.e=e;Object.assign(sun.shadow.camera,{left:-e,right:e,top:e,bottom:-e,near:5,far:190});sun.shadow.camera.updateProjectionMatrix()}}
const rc=new T3.Raycaster(),pl=new T3.Plane(new T3.Vector3(0,1,0),0),nd=new T3.Vector2();
function ground(px,py){nd.set(px/vw*2-1,1-py/vh*2);rc.setFromCamera(nd,cam);const o=new T3.Vector3();return rc.ray.intersectPlane(pl,o)?{x:o.x,z:o.z}:{x:look.x,z:look.z}}
const scr=(x,y,z)=>{V.set(x,y,z).project(cam);return[(V.x+1)*vw/2,(1-V.y)*vh/2,V.z]};
function pick(px,py,touch){let b=null,bs=touch?34:20;for(const u of units){if(!seen(u)||u.dead)continue;const s=scr(u.x,u.y+.9,u.z),d=hypot(s[0]-px,s[1]-py)-u.r*vh/cdist*.6;if(d<bs){bs=d;b=u}}if(b&&bs<(touch?16:8))return b;const g=ground(px,py);for(const q of blds)if(seen(q)&&abs(g.x-q.x)<q.r+.6&&g.z>q.z-q.r-2.5&&g.z<q.z+q.r+.6)return q;return b}
const mine=()=>[...sel].filter(e=>e.kind==='u'&&e.team===0);
function select(a,addTo){if(!addTo)sel.clear();a.forEach(e=>sel.add(e));sfx('click');ui()}
const mark=(x,z,c)=>marks.push({x,z,c,t:0});
function act(px,py,o={}){// Tippen bzw. Klick
 const g=ground(px,py);if(ghost){if(o.touch){ghostTo(g)}else confirmG();return}
 if(P[arm]){usePower(arm,g.x,g.z);return}
 const e=pick(px,py,o.touch),us=mine();
 if(arm==='amove'){arm='';if(e&&e.team)command(us,'attack',e.x,e.z,e);else command(us,'amove',g.x,g.z);mark(g.x,g.z,'#ff7a5c');sfx('atk');ui();return}
 if(e&&e.team===0&&!o.right){const now=performance.now();if(e.kind==='u'&&act.l===e.type&&now-act.t<380){select(units.filter(u=>{if(u.team||u.type!==e.type)return false;const s=scr(u.x,0,u.z);return s[0]>0&&s[0]<vw&&s[1]>0&&s[1]<vh}));act.l=null}else{select([e],o.shift);act.l=e.type;act.t=now}return}
 if(o.touch||o.right){if(us.length){if(e&&e.team&&us.some(u=>u.d.w)){command(us.filter(u=>u.d.w&&hits(u.d.w,e)),'attack',e.x,e.z,e);mark(e.x,e.z,'#ff7a5c');sfx('atk')}else{const hv=us.filter(u=>u.type==='sammler'),nr=ore.find(q=>q.am>0&&hypot(q.x-g.x,q.z-g.z)<2.6);if(hv.length&&(nr||e?.type==='raffinerie'))for(const u of hv){u.ord='harvest';u.wt=0;if(nr)u.o=nr;else u.full=u.cargo>0}else hv.forEach(u=>u.stay=1);const mv=us.filter(u=>!(u.type==='sammler'&&u.ord==='harvest'&&(nr||e?.type==='raffinerie')));command(mv,'move',g.x,g.z);mark(g.x,g.z,'#9ff0b0');sfx('ord')}return}
  const pb=[...sel].filter(b=>b.kind==='b'&&b.team===0&&(b.type==='kaserne'||b.type==='fabrik'));if(pb.length){pb.forEach(b=>b.rally=[g.x,g.z]);mark(g.x,g.z,'#ffe2a6');toast('Sammelpunkt gesetzt',1);return}}
 if(!o.shift&&!o.right){sel.clear();ui()}}
function boxSel(){const[x0,x1]=[min(box.x0,box.x1),max(box.x0,box.x1)],[y0,y1]=[min(box.y0,box.y1),max(box.y0,box.y1)];let a=units.filter(u=>{if(u.team)return false;const s=scr(u.x,u.y+.8,u.z);return s[0]>=x0&&s[0]<=x1&&s[1]>=y0&&s[1]<=y1});if(a.some(u=>u.d.w))a=a.filter(u=>u.d.w);box=null;if(arm==='box')arm='';select(a)}
function usePower(k,x,z){arm='';if(cool[k]>0)return;cool[k]=P[k].cd;mark(x,z,'#ffe2a6');if(k==='luft')airstrike(0,x,z);else if(k==='rep')heals.push({tm:0,x,z,t:8});else paradrop(0,x,z);ui()}
// Bauen: Geist startet an einer gültigen Stelle nahe der Bildmitte
let gm=null;
function startG(ty){endG();const s=B[ty].s,X=floor(look.x/C),Z=floor(look.z/C);let b=null,bs=1e9;for(let z=0;z<N;z++)for(let x=0;x<N;x++){const d=hypot(x+s/2-X,z+s/2-Z);if(d<bs&&canPlace(0,ty,x,z)){bs=d;b=[x,z]}}ghost={ty,cx:b?b[0]:X,cz:b?b[1]:Z};gm=mesh(ty,0);gm.traverse(o=>{if(o.isMesh){o.material=GH;o.castShadow=false}});scene.add(gm);if(b&&bs>9){look.x=(b[0]+s/2)*C;look.z=(b[1]+s/2)*C}arm='';sel.clear();ui()}
const GH=new T3.MeshStandardMaterial({color:'#7fd694',transparent:true,opacity:.6,depthWrite:false});
function ghostTo(g){const s=B[ghost.ty].s;ghost.cx=Math.round(g.x/C-s/2);ghost.cz=Math.round(g.z/C-s/2)}
function confirmG(){if(!ghost)return;const d=B[ghost.ty];if(money[0]<d.cost){toast('Nicht genug Kupfer');sfx('no');return}if(!canPlace(0,ghost.ty,ghost.cx,ghost.cz)){toast('Hier geht es nicht: zu weit weg oder blockiert');sfx('no');return}place(0,ghost.ty,ghost.cx,ghost.cz);endG();ui()}
function endG(){if(gm)scene.remove(gm);gm=null;ghost=null}
const pts=new Map();let g0=null,lp=0,mouse=null;const loc=e=>{const r=gl.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
gl.addEventListener('contextmenu',e=>e.preventDefault());
gl.addEventListener('pointerdown',e=>{if(mode!=='play'||paused)return;e.preventDefault();try{gl.setPointerCapture(e.pointerId)}catch(_){}const[x,y]=loc(e);pts.set(e.pointerId,[x,y]);clearTimeout(lp);const touch=e.pointerType!=='mouse';
 if(pts.size===2){const[a,b]=[...pts.values()];box=null;g0={k:'pinch',d:hypot(a[0]-b[0],a[1]-b[1]),c:cdist,m:ground((a[0]+b[0])/2,(a[1]+b[1])/2)};return}
 g0={k:'tap',x,y,touch,b:e.button,g:ground(x,y),sh:e.shiftKey};
 if(!touch&&e.button===1){g0.k='pan';return}
 if(touch&&arm==='box')g0.k='box0';else if(touch&&!ghost)lp=setTimeout(()=>{if(g0?.k==='tap'){g0.k='box0';navigator.vibrate?.(15);box={x0:x,y0:y,x1:x,y1:y}}},330)});
gl.addEventListener('pointermove',e=>{const[x,y]=loc(e);if(e.pointerType==='mouse'){mouse=[x,y,e.clientX,e.clientY];if(ghost&&mode==='play')ghostTo(ground(x,y))}if(!pts.has(e.pointerId)||!g0)return;pts.set(e.pointerId,[x,y]);
 if(g0.k==='pinch'&&pts.size===2){const[a,b]=[...pts.values()],d=hypot(a[0]-b[0],a[1]-b[1]);cdist=clamp(g0.c*g0.d/max(d,20),26,105);camUp();const m=ground((a[0]+b[0])/2,(a[1]+b[1])/2);look.x+=g0.m.x-m.x;look.z+=g0.m.z-m.z;camUp();return}
 const mv=hypot(x-g0.x,y-g0.y);if(g0.k==='tap'&&mv>(g0.touch?11:5)){clearTimeout(lp);g0.k=g0.touch?'pan':g0.b===0&&!ghost?'box0':'none'}
 if(g0.k==='pan'){const m=ground(x,y);look.x+=g0.g.x-m.x;look.z+=g0.g.z-m.z;camUp()}else if(g0.k==='box0')box={x0:g0.x,y0:g0.y,x1:x,y1:y}});
const up=e=>{if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);clearTimeout(lp);if(!g0)return;const g=g0;if(g.k==='pinch'){g0=pts.size?{k:'none'}:null;return}g0=null;if(e.type==='pointercancel'){box=null;return}if(g.k==='box0'){if(box)boxSel();return}if(g.k!=='tap')return;
 if(g.b===2){if(ghost)endG(),ui();else if(arm)arm='',ui();else act(g.x,g.y,{right:1})}else act(g.x,g.y,{touch:g.touch,shift:g.sh})};
gl.addEventListener('pointerup',up);gl.addEventListener('pointercancel',up);document.addEventListener('pointerleave',()=>mouse=null);
gl.addEventListener('wheel',e=>{e.preventDefault();if(mode==='play')cdist=clamp(cdist*(1+clamp(e.deltaY,-120,120)*.0012),26,105)},{passive:false});
const keys={},groups={};
addEventListener('keydown',e=>{if(mode!=='play')return;const k=e.key.toLowerCase();keys[k]=1;if(k.startsWith('arrow'))e.preventDefault();if(e.repeat||e.ctrlKey||e.metaKey)return;const dg=/^Digit([1-9])$/.exec(e.code);
 if(dg){if(e.shiftKey)groups[dg[1]]=mine();else{const g=(groups[dg[1]]||[]).filter(alive);if(g.length)select(g)}}
 else if(k==='escape'){if(ghost)endG();else if(arm)arm='';else if(sel.size)sel.clear();else pause(!paused);ui()}else if(k==='a')$('cAm').click();else if(k==='s')$('cStop').click();else if(k==='e')$('cArmy').click();else if(k==='h')$('cBase').click();else if(k==='p')pause(!paused)});
addEventListener('keyup',e=>delete keys[e.key.toLowerCase()]);addEventListener('blur',()=>{for(const k in keys)delete keys[k]});

/* ---------- 10 Oberfläche ---------- */
const map=$('map'),mx=map.getContext('2d'),mbg=document.createElement('canvas');mbg.width=mbg.height=N;{const x=mbg.getContext('2d');for(let i=0;i<NN;i++){const a=i%N,b=floor(i/N),l=lakeF(a+.5,b+.5);x.fillStyle=l>-.02?'#2c8d8c':stat[i]?'#8a4a30':'#d3a067';x.fillRect(a,b,1,1)}}
const mfog=document.createElement('canvas');mfog.width=mfog.height=N;const mf=mfog.getContext('2d'),mfi=mf.createImageData(N,N);for(let i=0;i<NN;i++)mfi.data.set([8,27,32],i*4);
function drawMap(){const s=216/N,k=216/W;mx.imageSmoothingEnabled=true;mx.drawImage(mbg,0,0,216,216);mx.fillStyle='#1fd0b4';for(const o of ore)if(o.am>0&&(reveal||vis[o.c]))mx.fillRect((o.x/W)*216-2,(o.z/W)*216-2,4,4);for(let i=0;i<NN;i++)mfi.data[i*4+3]=vis[i]===2?0:vis[i]?115:245;mf.putImageData(mfi,0,0);mx.drawImage(mfog,0,0,216,216);
 for(const b of blds)if(seen(b)){mx.fillStyle=TCOL[b.team];mx.fillRect(b.cx*s,b.cz*s,b.d.s*s,b.d.s*s)}for(const u of units)if(seen(u)){mx.fillStyle=u.team?'#ff3b26':sel.has(u)?'#fff':'#39b6ff';mx.fillRect(u.x*k-2,u.z*k-2,4.5,4.5)}
 mx.strokeStyle='#fff';mx.lineWidth=2;mx.beginPath();[[0,0],[vw,0],[vw,vh],[0,vh]].forEach(([a,b],i)=>{const g=ground(a,b);mx[i?'lineTo':'moveTo'](g.x*k,g.z*k)});mx.closePath();mx.stroke();
 if(ping&&time-ping.t<5){mx.strokeStyle='#ff6b57';mx.lineWidth=3;mx.beginPath();mx.arc(ping.x*k,ping.z*k,6+((time-ping.t)*18)%22,0,7);mx.stroke()}}
{const mv=e=>{const r=map.getBoundingClientRect();look.x=(e.clientX-r.left)/r.width*W;look.z=(e.clientY-r.top)/r.height*W};let dn=0;map.addEventListener('pointerdown',e=>{if(e.button===2&&mine().length){const r=map.getBoundingClientRect();command(mine(),'move',(e.clientX-r.left)/r.width*W,(e.clientY-r.top)/r.height*W);return}dn=1;map.setPointerCapture(e.pointerId);mv(e)});map.addEventListener('pointermove',e=>dn&&mv(e));map.addEventListener('pointerup',()=>dn=0);map.addEventListener('pointercancel',()=>dn=0);map.addEventListener('contextmenu',e=>e.preventDefault())}
let tt=0;function toast(s,info){if(mode!=='play')return;const t=$('toast');t.textContent=s;t.className='on'+(info?' info':'');clearTimeout(tt);tt=setTimeout(()=>t.className=info?'info':'',info?1500:2400)}
const ICO={luft:'M10 60L70 34l18-22 8 3-8 24 10 34-9 3-22-26-20 9 2 14-8 3-7-14-15-6z',drop:'M50 8C26 8 10 24 10 40c8-6 14-6 20 0 6-6 14-6 20 0 6-6 14-6 20 0 6-6 12-6 20 0C90 24 74 8 50 8zM12 42l34 30M88 42L54 72M50 42v28M42 70h16v18H42z',rep:'M38 10h24v28h28v24H62v28H38V62H10V38h28z'};
let tab='b',cards=[];
function buildCards(){const c=$('cards');c.textContent='';cards=[];const mk=(k,n,cost,img,fn,cancel,ttl)=>{const b=document.createElement('button');b.className='card';b.id='k-'+k;b.title=ttl;b.innerHTML=(img?`<img alt="" src="${img}">`:`<svg viewBox="-35 0 170 100" style="position:absolute;inset:4px 0 auto;width:100%;height:56%"><path d="${ICO[k]}" fill="#f4e7d0" stroke="#f4e7d0" stroke-width="2"/></svg>`)+`<em hidden></em><span></span><small></small><i></i>`;b.children[2].textContent=n;b.children[3].textContent=cost;let h=0,held=0;b.onpointerdown=()=>{held=0;h=setTimeout(()=>{held=1;cancel?.()},480)};b.onpointerup=b.onpointerleave=b.onpointercancel=()=>clearTimeout(h);b.oncontextmenu=e=>{e.preventDefault();if(e.pointerType==='mouse'||!held)cancel?.();held=1};b.onclick=()=>{if(held){held=0;return}fn()};c.append(b);cards.push({k,b,em:b.children[1],sm:b.children[3],i:b.children[4]})};
 if(tab==='b')for(const k in B){const d=B[k];if(d.cost)mk(k,d.n,d.cost,THUMB[k],()=>{const no=d.need&&!has(0,d.need)?`Dafür brauchst du: ${B[d.need].n}`:money[0]<d.cost?'Nicht genug Kupfer':'';if(no){toast(no);sfx('no')}else if(ghost?.ty===k)endG(),ui();else{sfx('click');startG(k)}},null,`${d.n}: Energie ${d.pw>0?'+':''}${d.pw}`)}
 if(tab==='u')for(const k in U){const d=U[k];mk(k,d.n,d.cost,THUMB[k],()=>{const r=enqueue(0,k);if(r){toast(r);sfx('no')}else sfx('click');ui()},()=>{if(dequeue(k))toast(d.n+' abgebrochen',1);ui()},`${d.n}: ${d.hp} Leben${d.w?', Reichweite '+d.w.rg:''}`)}
 if(tab==='g')for(const k in P)mk(k,P[k].n,'',null,()=>{if(cool[k]>0){toast('Noch nicht bereit');sfx('no');return}endG();arm=arm===k?'':k;if(arm)toast('Ziel auf der Karte antippen',1);ui()},null,P[k].n);
 c.scrollLeft=0;document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.t===tab));ui()}
$('tabs').onclick=e=>{const t=e.target.dataset.t;if(t){tab=t;buildCards();sfx('click')}};
const GOALS=[['kraftwerk','Baue ein <b>Kraftwerk</b>.'],['raffinerie','Baue eine <b>Raffinerie</b> nah am Kupfer.'],['kaserne','Baue eine <b>Kaserne</b> für Infanterie.'],['fabrik','Baue eine <b>Fabrik</b> für Panzer.'],['turm','Schütze die Basis mit einem <b>Wachturm</b>.'],['labor','Baue ein <b>Techzentrum</b> für Haubitze und Falke.']];
const set=(e,k,v)=>{if(e[k]!==v)e[k]=v};
function ui(){if(mode!=='play')return;set($('mon'),'textContent',String(floor(money[0])));set($('pw'),'textContent',`${pow[0][1]} / ${pow[0][0]}`);$('pwr').classList.toggle('low',low(0));
 for(const c of cards){const d=U[c.k]||B[c.k];if(P[c.k]){const w=Math.ceil(cool[c.k]);set(c.sm,'textContent',w?`${w} s`:'bereit');c.b.classList.toggle('off',w>0);c.b.classList.toggle('act',arm===c.k);c.i.style.width=(100-100*cool[c.k]/P[c.k].cd)+'%';continue}const ok=(!d.need||has(0,d.need))&&(!d.from||has(0,d.from));c.b.classList.toggle('off',!ok);c.b.classList.toggle('poor',ok&&money[0]<d.cost);let n=0,p=0;if(d.from){for(const b of blds)if(b.team===0){const m=b.q.filter(q=>q===c.k).length;n+=m;if(b.q[0]===c.k)p=max(p,b.qt)}}else{const u=blds.filter(b=>b.team===0&&b.type===c.k&&!b.done);n=u.length;p=u[0]?.pr||0;c.b.classList.toggle('act',ghost?.ty===c.k)}c.em.hidden=!n;set(c.em,'textContent',String(n));c.i.style.width=p*100+'%'}
 const us=mine(),b=[...sel].find(e=>e.kind==='b'&&e.team===0);$('cAm').hidden=$('cStop').hidden=!us.length;$('cNone').hidden=!sel.size;$('cRep').hidden=!(b&&b.done&&b.hp<b.max);$('cSell').hidden=!(b&&b.type!=='hq'&&b.done);$('cRep').classList.toggle('on',!!b?.rep);$('cAm').classList.toggle('on',arm==='amove');$('cBox').classList.toggle('on',arm==='box');
 let s=`${cnt(0)} / ${CAP} Truppen`;if(us.length===1)s=`${us[0].d.n}, ${Math.ceil(us[0].hp)} Leben`;else if(us.length)s=`${us.length} ausgewählt`;else if(b)s=b.d.n+(b.type==='kaserne'||b.type==='fabrik'?', Karte antippen = Sammelpunkt':'');set($('sel'),'textContent',s);
 $('place').hidden=!ghost;const g=low(0)?'Energie knapp: Baue ein weiteres <b>Kraftwerk</b>.':(GOALS.find(q=>!has(0,q[0],1))||[0,'Zerstöre alle Gebäude des <b>Syndikats</b> im Nordosten.'])[1];if(ui.g!==g)$('goal').innerHTML=ui.g=g}
$('cArmy').onclick=()=>{endG();select(units.filter(u=>u.team===0&&u.d.w))};$('cBox').onclick=()=>{endG();arm=arm==='box'?'':'box';if(arm)toast('Über die Einheiten ziehen',1);ui()};$('cAm').onclick=()=>{if(!mine().length)return;arm=arm==='amove'?'':'amove';if(arm)toast('Ziel antippen: kämpft sich dorthin durch',1);ui()};$('cStop').onclick=()=>{for(const u of mine()){u.ord='idle';u.tg=null;u.hx=u.x;u.hz=u.z}};$('cNone').onclick=()=>{sel.clear();arm='';ui()};$('cBase').onclick=()=>{const b=blds.find(b=>b.team===0);if(b){look.x=b.x;look.z=b.z+2}};$('cRep').onclick=()=>{for(const b of sel)if(b.kind==='b')b.rep=!b.rep;ui()};
$('cSell').onclick=()=>{for(const b of[...sel])if(b.kind==='b'&&b.type!=='hq'){money[0]+=B[b.type].cost*.5*(b.hp/b.max);for(const q of b.q)money[0]+=U[q].cost;kill(b);lost--}ui()};
$('pOk').onclick=confirmG;$('pNo').onclick=()=>{endG();ui()};$('bPause').onclick=()=>pause(true);$('bFull').onclick=()=>{try{(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())?.catch(()=>toast('Vollbild geht hier nicht',1))}catch(e){toast('Vollbild geht hier nicht',1)}};

/* ---------- 11 Ablauf ---------- */
function clearW(){for(const e of[...units,...blds])scene.remove(e.m);for(const w of wrecks)scene.remove(w.m);for(const s of strikes)s.m.forEach(m=>scene.remove(m));units=[];blds=[];wrecks=[];proj=[];strikes=[];heals=[];boomL.length=marks.length=trc.length=deb.length=0;smoke.a.length=fire.a.length=0;byId.clear();sel.clear();endG();arm='';box=null;occ.fill(0);vis.fill(0);fogV.fill(0);for(let i=0;i<90;i++)scI.setMatrixAt(i,hide);scI.instanceMatrix.needsUpdate=true;time=0;over=0;kills=[0,0];lost=0;lastAl=-99;ping=null;ore=ORE0.map(o=>({c:o.c,am:o.am,max:o.am,x:cx_(o.c),z:cz_(o.c)}))}
function newGame(d){clearW();diff=d;money=[START,START];cool={};for(const k in P)cool[k]=P[k].first;for(const t of[0,1]){const[x,z]=HOME[t];spawnB('hq',t,x-2,z-2,1);const s=t?-1:1;for(let i=0;i<4;i++)spawnU('schuetze',t,(x+(t?-4-i%2*1.2:4+i%2*1.2))*C,(z-s*(i-1))*C);spawnU('fuchs',t,(x+s*4)*C,(z-s*4)*C);AI[t]={next:DIFF[d].first,size:DIFF[d].wave,bomb:DIFF[d].bomb*1.4}}look.x=HOME[0][0]*C;look.z=HOME[0][1]*C+2;oreSync();sight();vt=0}
const save=()=>({v:1,t:time,d:diff,m:money,c:cool,k:kills,l:lost,u:units.map(u=>[u.type,u.team,+u.x.toFixed(1),+u.z.toFixed(1),Math.ceil(u.hp),u.xp,u.rk,floor(u.cargo),u.wave|0]),b:blds.map(b=>[b.type,b.team,b.cx,b.cz,Math.ceil(b.hp),b.done?1:b.pr,b.q,b.known,b.rally||0]),o:ore.map(o=>floor(o.am)),s:Array.from(vis,v=>v?1:0).join(''),a:AI.map(a=>({next:a.next,size:a.size,bomb:a.bomb})),lk:[look.x,look.z]});
function load(s){clearW();diff=s.d;money=s.m;cool=s.c;kills=s.k;lost=s.l;for(const b of s.b){const q=spawnB(b[0],b[1],b[2],b[3],b[5]===1);q.hp=b[4];q.pr=b[5];q.q=b[6];q.known=b[7];if(b[8])q.rally=b[8]}for(const u of s.u)spawnU(u[0],u[1],u[2],u[3],{hp:u[4],xp:u[5],rk:u[6],cargo:u[7],wave:u[8]});ore.forEach((o,i)=>o.am=s.o[i]??o.am);for(let i=0;i<NN;i++)vis[i]=+s.s[i];s.a.forEach((a,i)=>AI[i]=a);time=s.t;[look.x,look.z]=s.lk;oreSync();sight()}
const store=()=>{if(mode==='play'&&!over)try{localStorage.setItem('kp-save',JSON.stringify(save()))}catch(e){}},stored=()=>{try{const s=JSON.parse(localStorage.getItem('kp-save'));return s?.v===1?s:null}catch(e){return null}},drop=()=>{try{localStorage.removeItem('kp-save')}catch(e){}};
function play(){mode='play';paused=false;reveal=false;$('menu').hidden=true;$('hud').hidden=$('top').hidden=$('goal').hidden=false;size();cdist=vw<vh?66:56;buildCards()}
function pause(p){if(mode!=='play'||over)return;paused=p;$('menu').hidden=!p;if(p){store();$('mT').textContent='Pause';$('mP').textContent='Dein Spielstand ist auf diesem Gerät gespeichert.';$('go').textContent='Neu starten';$('cont').hidden=false}}
function finish(){mode='end';drop();reveal=true;$('hud').hidden=$('top').hidden=$('goal').hidden=$('place').hidden=true;$('menu').hidden=false;$('toast').className='';const m=floor(time/60),s=String(floor(time%60)).padStart(2,'0');$('mT').textContent=over>0?'Sieg':'Niederlage';$('mP').textContent=`${over>0?'Das Syndikat ist vom Pass vertrieben.':'Deine Basis ist gefallen.'} Spielzeit ${m}:${s}, ${kills[0]} Abschüsse, ${lost} Verluste.`;$('go').textContent='Neues Spiel';$('cont').hidden=true;size()}
let dSel=1;$('diff').onclick=e=>{const d=e.target.dataset.d;if(d){dSel=+d;for(const b of $('diff').children)b.setAttribute('aria-pressed',b.dataset.d===d)}};
$('go').onclick=()=>{audio();newGame(dSel);play()};$('cont').onclick=()=>{audio();if(paused){paused=false;$('menu').hidden=true;return}const s=stored();if(s){load(s);play()}};
const sndT=()=>$('snd').textContent='Ton: '+(mute?'aus':'an');$('snd').onclick=()=>{mute=!mute;if(mg)mg.gain.value=mute?0:.5;try{localStorage.setItem('kp-mute',mute?'1':'0')}catch(e){}sndT()};sndT();
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true)});
function size(){vw=view.clientWidth||1;vh=view.clientHeight||1;ren.setPixelRatio(pr);ren.setSize(vw,vh,false);const d=min(devicePixelRatio||1,2);ov.width=vw*d;ov.height=vh*d;o2.setTransform(d,0,0,d,0,0);cam.aspect=vw/vh;cam.updateProjectionMatrix();smoke.m.uniforms.s.value=fire.m.uniforms.s.value=vh*pr/(2*Math.tan(19*PI/180))}
const ro=new ResizeObserver(()=>size());

function draw(dt){uni.uT.value+=dt;
 for(const u of units){const s=seen(u);u.m.visible=s;if(!s)continue;const fl=u.fall>0?u.fall:0,h=u.d.air?7+sin(uni.uT.value*1.8+u.id)*.25:H(u.x,u.z);u.y=u.d.air?h:h+fl;const inf=u.d.arm==='inf',bob=inf&&u.v>.5?abs(sin(uni.uT.value*11+u.id))*.16:0;u.m.position.set(u.x,u.y+bob,u.z);u.m.rotation.set(u.d.air?u.v*.022:0,u.rot,inf&&u.v>.5?sin(uni.uT.value*11+u.id)*.06:0,'YXZ');const t=u.m.top;if(t){if(u.m.mode==='turret')t.rotation.y=u.tr-u.rot;else if(u.m.mode==='rotor')t.rotation.y+=dt*26;else{t.visible=u.cargo>20;t.scale.setScalar(.35+.65*u.cargo/300)}}
  if(fl)fire.add(u.x,u.y+3,u.z,0,0,0,.05,3,3,.9,.85,.7,.35);if(u.hp<u.max*.45&&!inf&&random()<dt*9)smoke.add(u.x,u.y+1.6,u.z,random()-.5,2,random()-.5,1.3,.6,2.2,.16,.14,.13,.55)}
 for(const b of blds){const s=seen(b);b.m.visible=s;if(!s)continue;b.m.position.y=b.y+.12-(1-b.pr)*b.d.h;const t=b.m.top;if(t)t.rotation.y=b.m.mode==='spin'?t.rotation.y+dt*.7:b.tr;if(!visAt(b.x,b.z))continue;if(!b.done&&random()<.4){const a=random()*7;smoke.add(b.x+cos(a)*b.r,.4,b.z+sin(a)*b.r,cos(a),1,sin(a),1,1,2.6,.86,.7,.5,.35)}if(b.done&&b.type==='kraftwerk'&&random()<dt*5)smoke.add(b.x+(random()<.5?-1.35:1.35),b.y+4.6,b.z-1,.5,1.7,0,2.6,1,3.4,.95,.93,.9,.26);if(b.done&&b.type==='raffinerie'&&random()<dt*4)smoke.add(b.x-3,b.y+6,b.z-2.8,.6,1.6,0,2,.5,2,.35,.32,.3,.4);if(b.done&&b.hp<b.max*.55&&random()<dt*12){const x=b.x+(random()-.5)*b.r,z=b.z+(random()-.5)*b.r;smoke.add(x,3,z,.3,2.4,0,2,1,3.4,.15,.13,.12,.6);if(b.hp<b.max*.3)fire.add(x,2.8,z,0,2,0,.5,1.6,.5,1,.5,.12,.8)}}
 for(let i=wrecks.length;i--;){const w=wrecks[i];w.t+=dt;w.m.visible=true;if(w.fall)w.m.rotation.x=-min(1.5,w.t*6);if(w.air&&w.m.position.y>.4)w.m.position.y=max(.4,w.m.position.y-dt*(4+w.t*14));if(w.smoke&&w.t<6&&visAt(w.x,w.z)&&random()<dt*10)smoke.add(w.x,1.6,w.z,.3,2,0,1.6,.7,2.6,.13,.12,.11,.6);if(w.smoke||w.fall)w.m.visible=visAt(w.m.position.x,w.m.position.z);if(w.t>w.l-1.6||!w.smoke&&!w.fall)w.m.position.y-=dt*w.sink*1.6;if(w.t>w.l){scene.remove(w.m);wrecks.splice(i,1)}}
 let n=0;for(let i=trc.length;i--;){const t=trc[i];t.t-=dt;if(t.t<=0){trc.splice(i,1);continue}const dx=t.a-t.x,dy=t.b-t.y,dz=t.c-t.z,l=hypot(dx,dy,dz);setI(trI,n++,t.x+dx/2,t.y+dy/2,t.z+dz/2,1,1,l*.8,-Math.asin(dy/l),atan2(dx,dz))}trI.count=n;trI.instanceMatrix.needsUpdate=true;
 n=0;for(const p of proj)if(n<160&&visAt(p.x,p.z))setI(prI,n++,p.x,p.y,p.z,1,1,p.k==='can'||p.k==='twr'?1.8:1,p.rx||0,p.ry||0);prI.count=n;prI.instanceMatrix.needsUpdate=true;
 n=0;for(let i=deb.length;i--;){const d=deb[i];d.t-=dt;if(d.t<=0){deb.splice(i,1);continue}d.vy-=22*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;if(d.y<.2){d.y=.2;d.vy*=-.3;d.vx*=.6;d.vz*=.6}setI(dbI,n++,d.x,d.y,d.z,1,1,1,d.a+d.t*5,d.a)}dbI.count=n;dbI.instanceMatrix.needsUpdate=true;
 n=0;for(const e of sel)if(n<80){const r=e.kind==='b'?e.r*1.35:e.r*1.15+.3;setI(rgI,n++,e.x,(e.kind==='b'?e.y:H(e.x,e.z))+.2,e.z,r,1,r)}rgI.count=n;rgI.instanceMatrix.needsUpdate=true;
 if(ghost&&gm){const s=B[ghost.ty].s,x=(ghost.cx+s/2)*C,z=(ghost.cz+s/2)*C;gm.position.set(x,H(x,z)+.15,z);GH.color.set(canPlace(0,ghost.ty,ghost.cx,ghost.cz)?'#7fd694':'#ff5a45')}
 for(let i=0;i<NN;i++){const g=reveal?1:vis[i]===2?1:vis[i]?.45:0;if(fogV[i]!==g){fogV[i]+=clamp(g-fogV[i],-dt*2.5,dt*2.5);fogD[i*4]=fogV[i]*255}}fogTex.needsUpdate=true;
 smoke.up(dt);fire.up(dt);shake=max(0,shake-dt*1.6);camUp();ren.render(scene,cam);overlay(dt)}
function overlay(dt){o2.clearRect(0,0,vw,vh);if(mode!=='play')return;const ppu=vh/(cdist*.69);
 for(const e of[...units,...blds]){if(!seen(e)||(!sel.has(e)&&e.hp>=e.max-1&&e.done!==false&&!e.rk))continue;const b=e.kind==='b',[x,y]=scr(e.x,(e.y||0)+(b?e.d.h+.6:e.d.arm==='inf'?2.9:3.4),e.z);if(x<-40||x>vw+40||y<-20||y>vh+20)continue;const w=max(b?44:18,e.r*2*ppu*(b?.7:.85)),f=clamp(e.hp/e.max,0,1);
  if(sel.has(e)||f<.995||e.done===false){o2.fillStyle='rgba(8,22,26,.85)';o2.fillRect(x-w/2-1,y-1,w+2,6);o2.fillStyle=f>.6?'#7fd694':f>.3?'#f2c14e':'#ff5a45';o2.fillRect(x-w/2,y,w*f,4)}
  if(e.q?.length&&e.team===0){o2.fillStyle='rgba(8,22,26,.85)';o2.fillRect(x-w/2-1,y+6,w+2,5);o2.fillStyle='#ffc093';o2.fillRect(x-w/2,y+7,w*e.qt,3)}
  for(let i=0;i<(e.rk||0);i++){o2.strokeStyle='#ffd76a';o2.lineWidth=2;o2.beginPath();o2.moveTo(x-5,y-4-i*4);o2.lineTo(x,y-8-i*4);o2.lineTo(x+5,y-4-i*4);o2.stroke()}}
 for(const e of sel)if(e.rally){const a=scr(e.x,0,e.z),b=scr(e.rally[0],0,e.rally[1]);o2.strokeStyle='#ffe2a6';o2.lineWidth=1.5;o2.setLineDash([6,5]);o2.beginPath();o2.moveTo(a[0],a[1]);o2.lineTo(b[0],b[1]);o2.stroke();o2.setLineDash([]);o2.fillStyle='#ffe2a6';o2.beginPath();o2.arc(b[0],b[1],5,0,7);o2.fill()}
 for(let i=marks.length;i--;){const m=marks[i];m.t+=dt*2.2;if(m.t>1){marks.splice(i,1);continue}const[x,y]=scr(m.x,.1,m.z),r=(1-m.t)*2.4*ppu+4;o2.strokeStyle=m.c;o2.globalAlpha=1-m.t*.6;o2.lineWidth=3;o2.beginPath();o2.ellipse(x,y,r,r*.8,0,0,7);o2.stroke();o2.globalAlpha=1}
 if(box){const x=min(box.x0,box.x1),y=min(box.y0,box.y1),w=abs(box.x1-box.x0),h=abs(box.y1-box.y0);o2.fillStyle='rgba(159,240,176,.16)';o2.fillRect(x,y,w,h);o2.strokeStyle='#9ff0b0';o2.lineWidth=2;o2.strokeRect(x,y,w,h)}
 if(P[arm]&&mouse){const g=ground(mouse[0],mouse[1]),r=9*ppu;const[x,y]=scr(g.x,0,g.z);o2.strokeStyle='#ffe2a6';o2.lineWidth=2;o2.beginPath();o2.ellipse(x,y,r,r*.8,0,0,7);o2.stroke()}}
let lt=0,uiT=0,svT=0,slow=0,fr=0;
function frame(t){requestAnimationFrame(frame);const raw=(t-lt)/1000||.016;lt=t;const dt=min(raw,.05);
 if(mode==='play'&&!paused){// Bildrate zu niedrig: Auflösung, dann Schatten reduzieren
  if(raw<.3){fr++;slow+=raw>.03?1:0;if(fr>=120){if(slow>70){if(pr>1){pr=max(1,pr-.4);size()}else if(sun.shadow.mapSize.x>1024){sun.shadow.mapSize.set(1024,1024);sun.shadow.map?.dispose();sun.shadow.map=null}else if(pr>.7){pr=.7;size()}}fr=slow=0}}
  const s=cdist*.9*dt;let X=0,Z=0;if(keys.arrowleft)X--;if(keys.arrowright)X++;if(keys.arrowup)Z--;if(keys.arrowdown)Z++;if(mouse&&!g0){if(mouse[2]<6)X--;if(mouse[2]>innerWidth-7)X++;if(mouse[3]<6)Z--;if(mouse[3]>innerHeight-7)Z++}look.x+=X*s;look.z+=Z*s;
  step(dt);if(over&&(overT-=dt)<=0)finish();uiT-=dt;if(uiT<=0){uiT=.15;ui();drawMap()}svT+=dt;if(svT>12){svT=0;store()}draw(dt)}
 else if(paused){draw(0)}
 else{look.x=(HOME[0][0]+9+sin(t*.00006)*7)*C;look.z=(HOME[0][1]-2+cos(t*.00005)*4)*C;cdist=vw<vh?64:52;if(mode==='menu')demo(dt);draw(dt)}}
function demo(dt){for(const u of units)if(u.type!=='sammler')idleT(u,dt)}
function scene0(){// Kulisse hinter dem Startbildschirm
 clearW();const[x,z]=HOME[0];spawnB('hq',0,x-2,z-2,1);spawnB('kraftwerk',0,x+4,z-6,1);spawnB('fabrik',0,x+5,z+1,1);spawnB('turm',0,x+10,z-7,1);spawnB('raffinerie',0,x-6,z-9,1);for(let i=0;i<6;i++){const u=spawnU('bulle',0,(x+12+i%3*2.4)*C,(z-1+floor(i/3)*2.6)*C);u.rot=u.tr=PI*.7}for(let i=0;i<5;i++)spawnU('schuetze',0,(x+1+i)*C,(z+6.3)*C);spawnU('falke',0,(x+9)*C,(z-3)*C);spawnU('falke',0,(x+12)*C,(z-5)*C);spawnU('haubitze',0,(x+3)*C,(z-2)*C);oreSync()}
thumbs();pr=min(devicePixelRatio||1,1.75);scene0();size();ro.observe(view);
$('go').disabled=false;$('go').textContent='Spiel starten';if(stored())$('cont').hidden=false;
window.claude?.hot?.snapshot?.(()=>mode==='play'&&!over?save():{});
const boot=d=>{if(d?.v===1){load(d);play();pause(true)}};if(window.claude?.hot?.ready)window.claude.hot.ready(boot);else boot(window.claude?.hot?.data);
if(!window.__still)requestAnimationFrame(frame);
window.kupferpass={step,draw,newGame,play,ui,drawMap,save,load,command,enqueue,place,spot,startG,confirmG,airstrike,paradrop,look,act,scr,select,think,finish,
 get s(){return{units,blds,money,time,over,pow,vis,ore,cool,mode,ghost,sel,arm}},set auto(v){autoBoth=v},set zoom(v){cdist=v},set reveal(v){reveal=v},set money(v){money=v}};
}
