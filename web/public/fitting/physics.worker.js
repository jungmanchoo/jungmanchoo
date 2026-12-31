// 물리 계산을 화면 그리기와 다른 스레드에서 한다: 계산이 밀려도 화면은 멈추지 않는다
import {World} from "./physics.js?v=37";
let W=null,C=[];
const send=(ms,seq)=>{const x=C.map(c=>c.x.slice());postMessage({x,ms,seq,fixed},x.map(a=>a.buffer))};
onmessage=({data:m})=>{
  if(m.init){W=new World(m.init);C=m.cloth.map(o=>W.add(o));C.forEach((c,i)=>{c.S=m.cloth[i].S??10});W.pose(m.M);W.pose(m.M);W.last=m.M.slice();return}
  if(!W)return;
  if(m.reset)for(const[i,p]of m.reset){C[i].reset(p);W.pose(m.M);W.pose(m.M);W.last=m.M.slice()}
  if(m.guide)for(const[i,p]of m.guide)C[i].pin.set(p);
  if(m.leash)C[m.leash[0]].leash.set(m.leash[1]);
  if(m.hold)for(const{i,idx,to}of m.hold){const c=C[i],w=c.w,p=c.pin,h=c.hand;if(c.held)for(const k of c.held){w[k]=c.im[k];h[k]=0}if(idx){idx.forEach((k,q)=>{w[k]=0;h[k]=1;p[3*k]=to[3*q];p[3*k+1]=to[3*q+1];p[3*k+2]=to[3*q+2]});c.held=idx}else c.held=null}
  if(m.pin)for(const[i,p]of m.pin)C[i].pin.set(p);
  // 손을 소매에 다시 넣기: 0.4초에 걸쳐 제자리로 옮긴다
  if(m.back)C[m.back.i].home={ids:m.back.ids,t:12};
  for(const c of C)if(c.home){const{ids}=c.home,x=c.x,g=c.pin,v=c.v,u=1/c.home.t;for(const k of ids){if(!c.w[k])continue;for(let j=3*k;j<3*k+3;j++){x[j]+=(g[j]-x[j])*u;v[j]*=.5}c.forget(k)}if(--c.home.t<1||c.held)c.home=null}
  if(m.wind)C.forEach(c=>W.wind(c,...m.wind));
  if(m.zip){const c=C[m.zip[0]];c.zipTo=m.zip[1];c.soft=m.zip[2]}for(const c of C)if(c.zip)zipper(c,m.dt,m.reset);
  // 화면이 늦어 dt가 길면 두 번으로 나눠 풀어 튀지 않게 한다. 속도가 모자라면 나누는 횟수를 줄인다
  if(m.steps)for(const c of C)c.S=(c.S0??=c.S)*m.steps; // 지연 개선에서 고른 만큼 덜 잘게 푼다. 가장 거친 한 단계(FINE)보다 거칠어지지는 않는다
  const ms=W.step(m.M,m.dt);
  /* 천과 팔이 같은 순간일 때 본다. 계산 전에 보면 팔만 먼저 가 있어, 빠른 동작을 뚫린 것으로 잘못 알고 멀쩡한 소매를 흩뜨린다 */fixed=0;for(const a of m.arms||[])if(!C[a.i].held)/* 손으로 집고 있을 때는 끼우지 않는다: 당긴 소매가 확 구겨진다 */tube(C[a.i],a);
  send(ms,m.seq)};
// 앞을 잠그면 밑에서부터 차례로 마주 보는 점을 당겨 붙인다. 0은 열림, 1은 잠김. 열 때는 원래 벌어져 있던 폭까지 한 번 밀어 준다
// 힘을 줄 때만 변을 마주 보는 두 점에 잇는다. 열려 있을 때 그대로 두면 변이 막대처럼 간격을 지켜, 한쪽 앞판이 움직일 때 다른 쪽도 끌려온다
function zipper(c,dt,reset){const x=c.x,L=c.zl,Q=c.ze,Z=c.zip,n=L.length,to=c.zipTo??0,was=c.zipAt??0,now=c.now??=new Float32Array(n);if(reset)now.fill(0);/* 펴 놓은 옷으로 다시 입힐 때는 바로 그 상태로 둔다. 보이던 모습에서 이어 갈 때만 차례로 여닫는다 */c.zipAt=reset&&!c.soft?to:was+Math.max(-dt/.5,Math.min(dt/.8,to-was));if(to<c.zipAt||to<was&&!(reset&&!c.soft))c.part=1.5;c.part=to||reset&&!c.soft?0:Math.max(0,(c.part??0)-dt);
  for(let i=0;i<n;i++){const a=3*Z[2*i],b=3*Z[2*i+1],d=Math.hypot(x[a]-x[b],x[a+1]-x[b+1],x[a+2]-x[b+2]),shut=i<c.zipAt*n,push=!shut&&c.part>0&&d<c.wide[i]*.9;
    if(shut||push){now[i]=shut?Math.max(.001,Math.min(now[i]||d,d)-dt*.9):Math.min(c.wide[i],Math.max(now[i],d)+dt*.5);Q[2*i]=Z[2*i];Q[2*i+1]=Z[2*i+1];L[i]=now[i]}
    else{now[i]=0;Q[2*i]=c.idle[3*i];Q[2*i+1]=c.idle[3*i+1];L[i]=c.idle[3*i+2]}}}
// 소매는 팔을 감싼 관이다. 천 조각이 팔 축을 기준으로 있어야 할 쪽의 반대편에 있으면 팔이 천을 뚫고 나간 것이다.
// 가장 가까운 면만 보는 충돌 계산은 이것을 알 수 없으므로, 그 조각을 제자리로 되돌려 팔을 다시 소매 안에 넣는다
// 조각 하나만 옮기면 이웃 천이 다시 끌고 나가므로, 한 팔에서 여러 조각이 넘어갔으면 그 소매를 통째로 다시 끼운다
let fixed=0;function tube(c,{seg,all}){const x=c.x,g=c.pin,v=c.v,w=c.w,held=c.held?new Set(c.held):null;const out=[0,0],tot=[0,0];
  const back=k=>{if(held?.has(k)||!w[k])return;const j=3*k;x[j]=g[j];x[j+1]=g[j+1];x[j+2]=g[j+2];v[j]=v[j+1]=v[j+2]=0;c.forget(k)};
  seg.forEach(([ids,ax,ay,az,bx,by,bz],s)=>{const ux=bx-ax,uy=by-ay,uz=bz-az,L=ux*ux+uy*uy+uz*uz;let n=0;
    for(const k of ids){const j=3*k,X=x[j]-ax,Y=x[j+1]-ay,Z=x[j+2]-az,t=(X*ux+Y*uy+Z*uz)/L,a=X-ux*t,b=Y-uy*t,e=Z-uz*t,P=g[j]-ax,Q=g[j+1]-ay,R=g[j+2]-az,q=(P*ux+Q*uy+R*uz)/L,p0=P-ux*q,p1=Q-uy*q,p2=R-uz*q,d=a*p0+b*p1+e*p2;if(p0*p0+p1*p1+p2*p2>.0004&&d<-.25*Math.sqrt((a*a+b*b+e*e)*(p0*p0+p1*p1+p2*p2)))n++}
    tot[s&1]=Math.max(tot[s&1],n/ids.length)});
  c.bad??=[0,0];for(const s of[0,1]){c.bad[s]=tot[s]>.06?c.bad[s]+1:0;if(c.bad[s]<2)continue;c.bad[s]=0;for(const k of all[s])back(k);fixed++}}
postMessage({ready:1});
