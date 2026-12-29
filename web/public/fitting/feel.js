// 착용감을 눈으로 보여 준다: 조이는 곳은 빨갛게, 여유 있는 곳은 파랗게 물들고, 허리 밴드 위로 살이 올라오고, 큰 바지는 걸음마다 내려간다
// 압력 지도와 내려간 모양은 comfort/shop.py 가 계산한 값이다. 살이 올라오는 높이는 허리 압력에 비례하게 정한 표현이다
import {once} from "./parts.js?v=3";
import * as T from "three";
// 색 띠: 0 흰색, 파랑, 초록, 노랑, 빨강 순서. 옷과 메시 선과 눈금이 같은 띠를 쓴다
export const RAMP="vec3 ramp(float v){v=clamp(v,0.,1.);vec3 c=mix(vec3(.82),vec3(.1,.42,1.),smoothstep(0.,.12,v));c=mix(c,vec3(.02,.72,.62),smoothstep(.12,.32,v));c=mix(c,vec3(.12,.75,.05),smoothstep(.32,.5,v));c=mix(c,vec3(1.,.72,.01),smoothstep(.5,.72,v));return mix(c,vec3(.9,.02,.01),smoothstep(.72,1.,v));}\n";
// 닿는 곳의 흰 점. 천이 처음 놓인 자리(3cm 간격)에 찍으므로 옷이 움직이면 점도 같이 움직인다. 화면에 찍으면 옷이 점 밑으로 미끄러져 따로 논다
export const DOT="vec4 touchDot(vec4 c,vec3 p){vec3 n=abs(cross(dFdx(p),dFdy(p)));vec2 q=n.z>=n.x?p.xy:p.zy;float w=max(length(fwidth(q))*.7,1e-6),d=length(mod(q,.03)-.015),r=max(.0034,1.3*w);c=mix(c,vec4(.1,.12,.18,1.),(1.-smoothstep(r+w*.9,r+w*1.8,d))*.35);return mix(c,vec4(.92,.89,.83,1.),.7*(1.-smoothstep(r-w*.5,r+w*.5,d)));}\n";
// 여러 개를 함께 켰을 때: 조임 벽돌색, 늘어남 겨자색, 당김 청회색. 센 것의 색이 더 많이 보이고 진할수록 세다. 닿음은 점
// 옷을 칠하는 색은 모두 여기서 온다. 글 옆의 색 점은 look.css의 --press, --stretch, --pull이라 바꾸면 같이 고친다
export const HEX={press:"#b5543c",stretch:"#dfb04a",pull:"#5b8fa3"},HUE=Object.fromEntries(Object.entries(HEX).map(([k,c])=>[k,new T.Color(c).toArray()]));
export const hueGlsl=k=>`vec3(${HUE[k].map(v=>v.toFixed(4))})`;
const KEYS=["press","stretch","pull","touch"];
// 켠 것마다 0~1 값을 점마다 네 칸에 넣는다
function many(q,out,skip){const{n,N,w:W}=q;out.fill(0);KEYS.forEach((key,c)=>{if(!q.kinds?.has(key)||c&&!q.more)return;const o=c-1,m=c?q.more:q.map,k0=c?N*o:0,u=c===0?.01/RANGE.press:c===3?.1:[.2,2][o]/[RANGE.stretch,RANGE.pull][o];for(let k=0;k<N;k++){if(W[k]<=.01)continue;const at=(k0+k)*n,f=W[k]*u;for(let i=0;i<n;i++)out[4*i+c]+=f*m[at+i]}for(let i=0;i<n;i++)out[4*i+c]=c===3?(out[4*i+3]<=5?1:0):Math.min(1,out[4*i+c])*(c===0&&skip?skip(i):1)})}
const manyOf=g=>g.attributes.many??(g.setAttribute("many",new T.BufferAttribute(new Float32Array(4*g.attributes.position.count),4)),g.attributes.many);
// 지도마다 가장 진한 색이 뜻하는 값
export const RANGE={press:.6,stretch:6,pull:150};
// 계산에 쓴 메시를 옷 위에 그린다: 선은 값의 색으로, 닿는 곳은 점으로
export function overlay(geo,heat,face=-1,UI=null){const cut=UI&&geo.attributes.ry;const E=new Set(),ix=geo.index.array,L=[];for(let i=0;i<ix.length;i+=3)for(let k=0;k<3;k++){const a=ix[i+k],b=ix[i+(k+1)%3],q=a<b?a*1e6+b:b*1e6+a;if(!E.has(q)){E.add(q);L.push(a,b)}}
  const mk=(pt)=>new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:cut?{under:UI.under,und:UI.und}:{},vertexShader:(cut?"attribute float ry;attribute vec2 rxz;uniform float und[16];varying float vY;varying float vU;":"")+"attribute float heat;varying float vH;varying float vF;void main(){vH=heat;"+(cut?"vY=ry;{float a=mod(atan(rxz.x,rxz.y)*2.546479+16.,16.);int i=int(a);vU=mix(und[i],und[i==15?0:i+1],fract(a));}":"")+"vec4 p=modelViewMatrix*vec4(position,1.);vF="+face.toFixed(1)+"*dot(normalize(normalMatrix*normal),normalize(-p.xyz));p.xyz*=1.-.005/length(p.xyz);gl_Position=projectionMatrix*p;gl_PointSize="+(pt?"clamp(9./-p.z,2.,6.)":"1.")+";}",
    fragmentShader:RAMP+(cut?"uniform float under;varying float vY;varying float vU;":"")+"varying float vH;varying float vF;void main(){if(vF<0.)discard;"+(cut?"if(vY>under||vY>vU)discard;":"")+(pt?"if(vH<.5||length(gl_PointCoord-.5)>.5)discard;gl_FragColor=vec4(.02,.03,.75,1.);":"if(vH<.03)discard;gl_FragColor=vec4(ramp(max(vH,.1))*.8,.55*smoothstep(.03,.2,vH));")+"\n#include <colorspace_fragment>\n}"});
  const g=new T.BufferGeometry();g.setAttribute("position",geo.attributes.position);g.setAttribute("normal",geo.attributes.normal);g.setAttribute("heat",heat);if(cut)for(const k of["ry","rxz"])g.setAttribute(k,geo.attributes[k]);const h=g.clone();for(const k in g.attributes)h.setAttribute(k,g.attributes[k]);g.setIndex(L);
  const lines=new T.LineSegments(g,mk(false)),dots=new T.Points(h,mk(true));lines.frustumCulled=dots.frustumCulled=false;dots.visible=false;lines.renderOrder=dots.renderOrder=3;return{lines,dots}}
const sm=T.MathUtils.smoothstep,STEPS=6;
const KIND={walk:1,stairs:3,run:6};
// 지금 동작이 서기·걷기·계단·앉기·뛰기 지도 가운데 어느 것에 얼마나 가까운가
// 다리가 굽은 각도(도)로 저장된 동작의 비율을 어림한다: 두 다리가 함께 굽으면 앉기, 한쪽만 굽으면 계단
export function blend(a,b){const w=[0,0,0,0,0,0,0,0],c=v=>Math.min(1,Math.max(0,v)),d=Math.abs(a-b);w[5]=c(Math.min(a,b)/86);w[a>b?3:4]=c(d/65)*(1-w[5]);w[0]=1-w[5]-w[3]-w[4];return w}
function weights(act,phase,sit){const w=[1,0,0,0,0,0,0,0],k=KIND[act];if(k){const s=Math.sin(phase);w[k]=Math.max(0,s);w[k+1]=Math.max(0,-s);w[0]=1-Math.abs(s)}else if(act==="sit"){w[5]=sit;w[0]=1-sit}return w}
// 옷의 색과 무늬는 그대로 두고, 값이 있는 곳에만 색을 올린다
const STOP=[[0,.82,.82,.82],[.12,.1,.42,1],[.32,.02,.72,.62],[.5,.12,.75,.05],[.72,1,.72,.01],[1,.9,.02,.01]];
/* 손님용 차림(guest.js가 calm을 붙인다)에서는 조이는 곳을 한 가지 색으로 옅게 물들인다 */const isCalm=()=>document.documentElement.classList.contains("calm"),CALM=[.8,.17,.21],tint=h=>isCalm()?.62*sm(h,0,1.1)**1.5:.85*sm(h,.03,.22);
const ramp=v=>{if(isCalm())return CALM;let i=0;while(i<4&&v>STOP[i+1][0])i++;const a=STOP[i],b=STOP[i+1],t=sm(v,a[0],b[0]);return[1,2,3].map(k=>a[k]+(b[k]-a[k])*t)};
/* 손님용 차림에서만 쓴다: 물들인 곳의 가장자리가 옷에 스미듯 풀리게, 그리기 직전의 값을 이웃 점과 고르게 섞는다. 계산한 지도는 바꾸지 않는다 */
const LINK=new WeakMap(),linked=g=>{let L=LINK.get(g);if(L)return L;const P=g.attributes.position,ix=g.index.array,key=new Map(),id=new Uint32Array(P.count);let m=0;for(let i=0;i<P.count;i++){const k=Math.round(P.getX(i)*1e4)+","+Math.round(P.getY(i)*1e4)+","+Math.round(P.getZ(i)*1e4);if(!key.has(k))key.set(k,m++);id[i]=key.get(k)}
  const E=new Set();for(let i=0;i<ix.length;i+=3)for(let k=0;k<3;k++){const a=id[ix[i+k]],b=id[ix[i+(k+1)%3]];if(a!==b)E.add(a<b?a*1e6+b:b*1e6+a)}const e=new Uint32Array(2*E.size),c=new Float32Array(m);let j=0;for(const q of E){const a=Math.floor(q/1e6),b=q%1e6;e[j++]=a;e[j++]=b;c[a]++;c[b]++}LINK.set(g,L={id,e,c,v:new Float32Array(m),s:new Float32Array(m)});return L};
// 여러 개를 함께 켰을 때도 색이 끊기지 않고 번지게 한다. 이웃한 점과 값을 나누고, 줄어든 가장 큰 값은 원래대로 되돌린다. 닿음은 점이라 그대로 둔다
// 번지게 하는 계산은 세 장면에 한 번만 한다
const turn=q=>(q.turn=(q.turn??-1)+1)%3===0;
const one=new Map();function softenMany(g,t){const n=t.length/4;let a=one.get(n);if(!a)one.set(n,a=new Float32Array(n));for(let c=0;c<3;c++){let hi=0,lo=0;for(let i=0;i<n;i++){a[i]=t[4*i+c];if(a[i]>hi)hi=a[i]}if(hi<=.02)continue;soften(g,a,3);for(let i=0;i<n;i++)if(a[i]>lo)lo=a[i];const k=lo>0?Math.min(2.2,hi/lo):1;for(let i=0;i<n;i++)t[4*i+c]=Math.min(1,a[i]*k)}}
function soften(g,a,rounds=10){const{id,e,c,v,s}=linked(g);for(let i=0;i<id.length;i++)v[id[i]]=a[i];for(let t=0;t<rounds;t++){s.fill(0);for(let i=0;i<e.length;i+=2){s[e[i]]+=v[e[i+1]];s[e[i+1]]+=v[e[i]]}for(let i=0;i<v.length;i++)if(c[i])v[i]+=.6*(s[i]/c[i]-v[i])}for(let i=0;i<id.length;i++)a[i]=v[id[i]]}
export class DressFeel{
  constructor(K){this.K=K;this.c0=K.mesh.geometry.attributes.color.array.slice();this.w=new Float32Array(8);this.w[0]=1;this.heat=new T.BufferAttribute(new Float32Array(K.n),1);this.over=overlay(K.mesh.geometry,this.heat,1);K.mesh.add(this.over.lines)}
  step(dt,act,phase,sit,now=null){const w=now||weights(act,phase,sit),f=1-Math.exp(-dt*12),W=this.w,{maps,n}=this.K,c=this.K.mesh.geometry.attributes.color,a=c.array,h=this.heat.array;for(let i=0;i<8;i++)W[i]+=(w[i]-W[i])*f;
    for(let i=0;i<n;i++){let p=0;for(let k=0;k<8;k++)if(W[k]>.01)p+=W[k]*maps[k][i];h[i]=Math.min(1,p/100/RANGE.press);const q=ramp(Math.max(.1,h[i])),m=tint(h[i]);for(let k=0;k<3;k++)a[3*i+k]=this.c0[3*i+k]+(q[k]-this.c0[3*i+k])*m}c.needsUpdate=this.heat.needsUpdate=true}
  off(){const c=this.K.mesh.geometry.attributes.color;c.array.set(this.c0);c.needsUpdate=true;this.K.mesh.remove(this.over.lines)}
}
export class Feel{
  constructor(buf,A){const n=this.n=new Uint16Array(buf,0,1)[0],P=this.P=A.pants.geometry.attributes.position;if(n!==P.count)throw new Error("압력 지도와 옷의 점 수가 다르다");
    this.waist=Array.from(new Uint16Array(buf,2,8),v=>v/1000);this.D=new Int16Array(buf,18,3*n);this.map=new Uint8Array(buf,18+6*n,8*n);this.gap=new Uint8Array(buf,18+14*n,n);this.more=buf.byteLength>=18+39*n?new Uint8Array(buf,18+15*n,24*n):null;this.mode="press";read(this,buf,n);this.p0=P.array.slice();this.geo=A.cloth.geometry;this.link=A.pants.geometry;this.easy=A.cloth.geometry.attributes.easy;this.easy.array.fill(0);this.u=0;this.steps=0;this.last=null;this.t=9;this.drawn=-1;
    let top=-9;for(let i=0;i<n;i++)top=Math.max(top,this.p0[3*i+1]);this.top=top;let s=0,m=0;for(let i=0;i<n;i++)if(this.p0[3*i+1]>top-.022){s+=this.D[3*i+1];m++}this.down=-s/m/1e4;
    // 허리 둘레의 몸 점: 살이 올라오는 곳
    const B=this.B=A.body.geometry.attributes,q=B.position;this.b0=q.array.slice();this.n0=B.normal.array.slice();this.ids=[];for(let i=0;i<q.count;i++)if(Math.abs(q.getX(i))<.22&&Math.abs(q.getY(i)-top)<.14)this.ids.push(i);this.h=-1}
  // act 동작, phase 걸음 위상(라디안), sit 앉은 정도 0~1
  // now 가 있으면(내 동작을 따라 할 때) 그 비율대로 색만 바꾸고 옷 모양은 건드리지 않는다
  step(dt,act,phase,sit,now=null){const k=KIND[act],w=mix(this,now||weights(act,phase,sit));
    const f=1-Math.exp(-dt*12);for(let i=0;i<this.N;i++)this.w[i]+=(w[i]-this.w[i])*f;if(now){this.paint();return}
    // 허리선은 발을 디디는 순간에만 한 칸 내려가고, 그 사이에는 몸에 딱 붙어 있다. 늦게 따라오는 것이 아니라 흘러내리는 것으로 보인다
    if(k){const c=Math.floor(phase/Math.PI-.5);if(this.last!==null&&c!==this.last&&this.steps<STEPS){this.steps++;this.t=0}this.last=c;this.t+=dt;this.u=Math.max(this.u,(this.steps-1+sm(this.t,0,.14))/STEPS)}
    else{this.last=null;if(act==="sit")this.u=Math.max(this.u,sit);else{this.u=Math.max(0,this.u-dt/.5);this.steps=0}if(act==="sit"&&sit>.95)this.steps=STEPS}
    const u=this.down>.015?this.u:1;if(Math.abs(u-this.drawn)>1e-3){this.drawn=u;const a=this.P.array,o=this.p0,D=this.D;for(let i=0;i<this.n;i++){const g=u*1e-4*sm(o[3*i+1],.12,.45);for(let c=0;c<3;c++)a[3*i+c]=o[3*i+c]+g*D[3*i+c]}this.P.needsUpdate=true}
    this.paint();this.flesh(u)}
  // 점마다 0~1 값을 넣는다. 색은 그리는 순간 RAMP 가 정한다
  paint(){if(!this.mode){this.easy.array.fill(0);this.easy.needsUpdate=true;if(this.over)this.over.lines.visible=this.over.dots.visible=false;return}/* 색을 끈 상태 */if(this.mode==="many"){if(!turn(this))return;const t=manyOf(this.geo);many(this,t.array,i=>sm(this.p0[3*i+1],.12,.3));/* this.geo는 움직이는 천이라 처음에는 점이 한곳에 모여 있을 수 있다. 이웃은 바지의 원래 모양(link)에서 찾는다 */softenMany(this.link,t.array);t.needsUpdate=true;if(this.over)this.over.lines.visible=this.over.dots.visible=false;return}const a=this.easy.array,n=this.n,W=this.w,o=this.more?{stretch:0,pull:1,touch:2}[this.mode]:undefined;if(this.over){this.over.dots.visible=false;/* 한 가지 색으로 볼 때는 무지개색 그물이 옷 가장자리로 새어 나오지 않게 감춘다. 옷이 비치는 여유 공간 보기에서는 보인다 */this.over.lines.visible=o!==2&&(!isCalm()||document.documentElement.classList.contains("roomy"))}
    if(o!==undefined){const u=[.2,2,.1][o],top=[RANGE.stretch,RANGE.pull][o];for(let i=0;i<n;i++){let p=0;for(let k=0;k<this.N;k++)if(W[k]>.01)p+=W[k]*this.more[(this.N*o+k)*n+i];p*=u;a[i]=o===2?(p<=5?1:0):Math.min(1,p/top)}this.easy.needsUpdate=true;return}
    for(let i=0;i<n;i++){let p=0;for(let k=0;k<this.N;k++)if(W[k]>.01)p+=W[k]*this.map[k*n+i];a[i]=Math.min(1,p/100/RANGE.press)*sm(this.p0[3*i+1],.12,.3)/* 발등에 쌓인 천의 무게는 조임이 아니라서 뺀다 */}if(isCalm())soften(this.link,a);this.easy.needsUpdate=true}
  flesh(u){let p=0;for(let k=0;k<this.N;k++)p+=this.w[k]*(this.waist[k]??this.waist[0]);const h=Math.min(.012,Math.max(0,p-.5)*.0095),y=this.top-this.down*u;if(Math.abs(h-this.h)<1e-4&&Math.abs(y-this.y)<1e-3)return;this.h=h;this.y=y;const P=this.B.position.array,N=this.B.normal.array,b=this.b0,m=this.n0;
    for(const i of this.ids){const j=3*i,d=b[j+1]-y,g=(c,s)=>Math.exp(-(((d-c)/s)**2)),e=h*(g(.018,.016)-.45*g(-.02,.016)),k=h*(-2*(d-.018)/.016**2*g(.018,.016)+.9*(d+.02)/.016**2*g(-.02,.016)),l=Math.hypot(m[j],m[j+2])||1;P[j]=b[j]+m[j]/l*e;P[j+2]=b[j+2]+m[j+2]/l*e;const Y=m[j+1]-k*l,L=Math.hypot(m[j],Y,m[j+2]);N[j]=m[j]/L;N[j+1]=Y/L;N[j+2]=m[j+2]/L}this.B.position.needsUpdate=this.B.normal.needsUpdate=true}
}
// 새 동작의 순간들. 기존 지도 8장 뒤에 이어 붙인다. 동작 시각 t(초)에 어느 순간에 얼마나 가까운지로 섞는다
const bump=(t,a,b,c,d)=>sm(t,a,b)*(1-sm(t,c,d));
const MOVE={golf:t=>[[0,bump(t,.8,1.7,1.85,2.25)],[1,bump(t,2.2,2.7,3.6,4.6)]],tennis:t=>[[2,bump(t,.45,1.0,1.25,1.5)],[3,bump(t,1.5,1.95,2.35,3.1)]],climb:t=>[[4,bump(t,1.1,3.3,4.7,7)]],guest:()=>[[5,1]],talk:()=>[[6,1]]};
export function moving(act,t){const m=MOVE[act];return m?m(t):null}
export const joinMove=(buf,more)=>{const n=new Uint16Array(buf,0,1)[0];if(!more||buf.byteLength<18+39*n)return buf;const[k,M]=new Uint16Array(more,0,2);if(k!==n||more.byteLength<4+4*M*n)return buf;const o=new Uint8Array(18+15*n+(8+M)*n*4);o.set(new Uint8Array(buf));o.moves=M;const b=new Uint8Array(buf),e=new Uint8Array(more),out=new ArrayBuffer(18+15*n+4*(8+M)*n),u=new Uint8Array(out);u.set(b.subarray(0,18+15*n));let at=18+15*n;for(let q=0;q<4;q++){const src=q?18+15*n+(q-1)*8*n:18+6*n;u.set(b.subarray(src,src+8*n),at);at+=8*n;u.set(e.subarray(4+q*M*n,4+(q+1)*M*n),at);at+=M*n}out.moves=M;return out};
const read=(q,buf,n)=>{const M=buf.moves|0,K=q.N=8+M;if(M){const at=18+15*n;q.map=new Uint8Array(buf,at,K*n);q.more=new Uint8Array(buf,at+K*n,3*K*n)}q.w=new Float32Array(K);q.w[0]=1;q.at=null};
// 기존 비율 w(8장)를 새 동작의 비율만큼 줄이고 그 자리에 새 지도를 넣는다
const mix=(q,w)=>{if(q.N===8)return w;const o=new Float32Array(q.N);let s=0;if(q.at)for(const[i,v]of q.at){o[8+i]=v;s+=v}s=Math.min(1,s);for(let i=0;i<8;i++)o[i]=w[i]*(1-s);return o};
export const loadFeel=async(url,A)=>{const r=await once(url);return r.ok?new Feel(await r.arrayBuffer(),A):null};
// 상의와 테니스 스커트의 색. 바지와 같은 파일 꼴이고 모양은 바꾸지 않는다
// 상의의 지도 8장: 0 서기, 1 팔을 앞으로, 5 앉기만 쓴다. 스커트는 바지와 같다
class Heat{
  constructor(buf,n){if(new Uint16Array(buf,0,1)[0]!==n)throw new Error("지도와 옷의 점 수가 다르다");this.n=n;this.map=new Uint8Array(buf,18+6*n,8*n);this.more=buf.byteLength>=18+39*n?new Uint8Array(buf,18+15*n,24*n):null;read(this,buf,n);this.v=new Float32Array(n);this.mode="press"}
  fill(dt,w){w=mix(this,w);const f=1-Math.exp(-dt*12),W=this.w,{n,v}=this,o={stretch:0,pull:1,touch:2}[this.mode];for(let i=0;i<this.N;i++)W[i]+=(w[i]-W[i])*f;const m=o===undefined?this.map:this.more,k0=o===undefined?0:this.N*o,u=o===undefined?.01/RANGE.press:o===2?.1:[.2,2][o]/[RANGE.stretch,RANGE.pull][o];
    v.fill(0);for(let k=0;k<this.N;k++){if(W[k]<=.01)continue;const q=(k0+k)*n,c=W[k]*u;for(let i=0;i<n;i++)v[i]+=c*m[q+i]}for(let i=0;i<n;i++)v[i]=o===2?(v[i]<=5?1:0):Math.min(1,v[i])}
}
export class TopFeel extends Heat{
  constructor(buf,A){super(buf,A.upper.geometry.attributes.position.count);this.geo=A.upper.geometry;this.easy=A.upper.geometry.attributes.easy;this.e0=this.easy.array.slice()}
  // arm: 팔을 앞으로 든 정도 0~1, sit: 앉은 정도 0~1
  step(dt,arm,sit){const c=v=>Math.min(1,Math.max(0,v)),w=[0,0,0,0,0,0,0,0];w[5]=c(sit);w[1]=c(arm)*(1-w[5]);w[0]=1-w[5]-w[1];this.fill(dt,w);if(this.mode==="many"){if(!turn(this))return;const t=manyOf(this.geo);many(this,t.array);softenMany(this.geo,t.array);t.needsUpdate=true;return}this.easy.array.set(this.v);if(isCalm()&&this.mode==="press")soften(this.geo,this.easy.array);this.easy.needsUpdate=true}
  off(){this.easy.array.set(this.e0);this.easy.needsUpdate=true}
}
export class SkirtFeel extends Heat{
  constructor(buf,K){super(buf,K.n);this.K=K;const g=K.mesh.geometry,N=K.uvOf.length;this.mat=K.mesh.children[0].material;this.pic=this.mat.map;g.setAttribute("color",new T.BufferAttribute(new Float32Array(3*N),3));this.heat=new T.BufferAttribute(new Float32Array(N),1);Object.assign(this.mat,{vertexColors:true,needsUpdate:true});this.over=overlay(g,this.heat,1);const R=new Float32Array(3*N);for(let i=0;i<N;i++)for(let c=0;c<3;c++)R[3*i+c]=K.rest[3*K.uvOf[i]+c];g.setAttribute("restP",new T.BufferAttribute(R,3));g.setAttribute("tch",this.tch=new T.BufferAttribute(new Float32Array(N),1));this.mat.onBeforeCompile=q=>{q.vertexShader="attribute vec3 restP;attribute float tch;varying vec3 vRp;varying float vTch;\n"+q.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nvRp=restP;vTch=tch;");q.fragmentShader=DOT+"varying vec3 vRp;varying float vTch;\n"+q.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\nif(vTch>.5)diffuseColor=touchDot(diffuseColor,vRp);")};this.mat.customProgramCacheKey=()=>"touch";K.mesh.add(this.over.lines,this.over.dots)}
  step(dt,w){this.fill(dt,w);if(this.mode!=="many"&&this.tch.array[0]!==-1){this.tch.array.fill(-1);this.tch.needsUpdate=true}if(this.mode==="many"){const{uvOf,mesh}=this.K,c=mesh.geometry.attributes.color,a=c.array,h=this.heat.array,t=this.multi??=new Float32Array(4*this.n);many(this,t);for(let i=0;i<uvOf.length;i++){const j=4*uvOf[i],b=Math.max(t[j],t[j+1],t[j+2]),q=HUE[t[j]>=b?"press":t[j+1]>=b?"stretch":"pull"],m=.8*sm(b,.03,.5);h[i]=0;this.tch.array[i]=t[j+3];for(let k=0;k<3;k++)a[3*i+k]=1+(q[k]-1)*m}this.over.lines.visible=false;this.over.dots.visible=false;c.needsUpdate=this.tch.needsUpdate=this.heat.needsUpdate=true;return}const{uvOf,mesh}=this.K,c=mesh.geometry.attributes.color,a=c.array,h=this.heat.array,t=this.mode==="touch";this.over.dots.visible=false;this.over.lines.visible=!t&&!isCalm();for(let i=0;i<uvOf.length;i++){h[i]=this.v[uvOf[i]];const q=t?[.06,.3,1]:ramp(Math.max(.1,h[i])),m=t?(h[i]>.5?.72:0):tint(h[i]);for(let k=0;k<3;k++)a[3*i+k]=1+(q[k]-1)*m}c.needsUpdate=this.heat.needsUpdate=true}
  off(){Object.assign(this.mat,{map:this.pic,vertexColors:false,needsUpdate:true});this.K.mesh.remove(this.over.lines,this.over.dots);for(const k of["color","restP","tch"])this.K.mesh.geometry.deleteAttribute(k);this.mat.onBeforeCompile=()=>{};this.mat.customProgramCacheKey=()=>"";this.mat.needsUpdate=true}
}
