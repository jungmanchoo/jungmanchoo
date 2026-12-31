// 우리 사이트 안에서 손님이 볼 때의 아바타: 매장 마네킹. 몸 전체를 무광 한 색으로 칠하고 얼굴과 몸의 세부를 매끈하게 정리한다.
// 화면에 그리는 모양만 바꾼다(dollP, dollN). 치수, 옷, 착용감을 재는 몸(position)은 그대로다.
import * as T from "three";
export const DOLL=document.documentElement.classList.contains("bright");
export const COLOR=new T.Color("#e6ddd1");
const smooth=T.MathUtils.smoothstep,FLAT=/upperarm|lowerarm|wrist|finger|metacarpal/,HEAD=/^(head|eye|jaw|tongue|special|oris|levator|orbicularis|risorius|temporalis|oculi)/;

/** 몸의 점마다 옮길 거리와 새 방향을 만든다. from: 이 높이부터 위의 몸통을 매끈하게 한다(옷이 덮은 곳은 그대로), soft: 치마나 맨몸일 때 골반도 매끈하게 */
export function mould(body,limbs,{from=null,soft=false}){
  const g=body.geometry,P=g.attributes.position,I=g.attributes.skinIndex,W=g.attributes.skinWeight,n=P.count,names=body.skeleton.bones.map(b=>b.name),arm=new Float32Array(n),head=new Float32Array(n),hand=new Float32Array(n),foot=new Float32Array(n),at=P.array.slice(),/* 새 모양의 식에서 바로 구한 방향과 그 비율. 접힌 세부(입, 배꼽)의 면은 방향이 뒤집혀 자국이 남는다 */face=new Float32Array(3*n),sure=new Float32Array(n),hip=limbs[0].home.y,shoulder=limbs[4].home.y;
  for(let i=0;i<n;i++)for(let k=0;k<4;k++){const b=names[I.getComponent(i,k)],w=W.getComponent(i,k);if(FLAT.test(b))arm[i]+=w;if(HEAD.test(b))head[i]+=w;if(/wrist|finger|metacarpal/.test(b))hand[i]+=w;if(/^(foot|toe)/.test(b))foot[i]+=w}
  // 같은 자리의 점을 묶는다. 팔과 몸통의 경계도 이웃과 고르게 이어 겨드랑이에 주름이 남지 않게 한다
  const key=new Map(),id=new Uint32Array(n);let m=0;for(let i=0;i<n;i++){const k=Math.round(P.getX(i)*2e4)+","+Math.round(P.getY(i)*2e4)+","+Math.round(P.getZ(i)*2e4);if(!key.has(k))key.set(k,m++);id[i]=key.get(k)}
  const ix=(body.userData.full??g.index).array,ends=(()=>{const seen=new Set(),o=[];for(let e=0;e<ix.length;e+=3)for(let q=0;q<3;q++){const a=id[ix[e+q]],b=id[ix[e+(q+1)%3]],k=a<b?a*m+b:b*m+a;if(a!==b&&!seen.has(k)){seen.add(k);o.push(a,b)}}return Uint32Array.from(o)})();
  // 점마다 이웃을 한 줄로 모아 둔다. 옮길 점만 돌아 계산이 짧다
  const start=new Uint32Array(m+1);for(const a of ends)start[a+1]++;for(let a=0;a<m;a++)start[a+1]+=start[a];const next=new Uint32Array(ends.length),fill=start.slice();for(let i=0;i<ends.length;i++)next[fill[ends[i]]++]=ends[i^1];
  /** 이웃의 평균 쪽으로 옮기기를 되풀이한다. w: 점마다 옮기는 비율(없으면 k) */
  const spread=(v,w,rounds,k)=>{const z=v.length/m,own=[];for(let a=0;a<m;a++)if(start[a+1]>start[a]&&(w?w[a]:k))own.push(a);const to=new Float32Array(z*own.length);
    for(let t=0;t<rounds;t++){for(let i=0;i<own.length;i++){const a=own[i],s=start[a],e=start[a+1],r=w?w[a]:k;for(let c=0;c<z;c++){let q=0;for(let j=s;j<e;j++)q+=v[z*next[j]+c];to[z*i+c]=v[z*a+c]+(q/(e-s)-v[z*a+c])*r}}for(let i=0;i<own.length;i++)for(let c=0;c<z;c++)v[z*own[i]+c]=to[z*i+c]}};
  const near=new Float32Array(m);for(let i=0;i<n;i++)near[id[i]]=arm[i];spread(near,null,25,.6);
  // 머리: 이목구비 없이 달걀 모양
  {let y0=9,y1=-9,z0=9,z1=-9,x1=0;const own=[];for(let i=0;i<n;i++)if(head[i]>=.5){own.push(i);y0=Math.min(y0,at[3*i+1]);y1=Math.max(y1,at[3*i+1]);z0=Math.min(z0,at[3*i+2]);z1=Math.max(z1,at[3*i+2])}
    for(const i of own)if(at[3*i+1]>y0+(y1-y0)*.45)x1=Math.max(x1,Math.abs(at[3*i]));
    const H=y1-y0,cy=y0+H*.56,cz=(z0+z1)/2-.012,far=skull(H,x1),q=new T.Vector3(),o=new T.Vector3();
    for(const i of own){q.set(at[3*i],at[3*i+1]-cy,at[3*i+2]-cz).normalize();const t=far(q);at[3*i]=q.x*t;at[3*i+1]=cy+q.y*t;at[3*i+2]=cz+q.z*t;far.up(q.multiplyScalar(t),o);o.toArray(face,3*i);sure[i]=smooth(head[i],.55,.9)}}
  // 손: 벌어진 손가락을 모아 힘을 뺀 손으로 둔다
  relax(body,at,P,W,I)
  // 몸통: 높이마다 바깥을 감싼 매끈한 모양으로 옮긴다. 가슴과 배의 굴곡, 골이 남지 않는다
  if(from!==null){const DY=.01,A=48,lo=hip-.12,N=Math.ceil((shoulder+.06-lo)/DY)+1,sup=Array.from({length:N},()=>new Float32Array(A).fill(-9)),zc=new Float32Array(N),zn=new Float32Array(N),row=y=>Math.max(0,Math.min(N-1.001,(y-lo)/DY)),dirs=Array.from({length:A},(_,a)=>[Math.cos(a/A*2*Math.PI),Math.sin(a/A*2*Math.PI)]);
    for(let i=0;i<n;i++)if(arm[i]<.15&&at[3*i+1]>=lo&&at[3*i+1]<=lo+(N-1)*DY){const k=Math.round(row(at[3*i+1]));for(const j of[k-1,k,k+1])if(sup[j]){zc[j]+=at[3*i+2];zn[j]++;for(let a=0;a<A;a++)sup[j][a]=Math.max(sup[j][a],at[3*i]*dirs[a][0]+at[3*i+2]*dirs[a][1])}}
    const S=soft?8:7,flat=sup.map((_,j)=>Float32Array.from({length:A},(_,a)=>{let s=0,w=0;for(let d=-S;d<=S;d++){const q=sup[j+d];if(!q||q[a]<-8)continue;const e=Math.exp(-d*d/(2*(S*.46)**2));s+=e*q[a];w+=e}return w?s/w:0}));
    for(let j=0;j<N;j++)zc[j]=zn[j]?zc[j]/zn[j]:0;
    const reach=(j,c,s,z0)=>{let r=9;for(let a=0;a<A;a++){const d=dirs[a][0]*c+dirs[a][1]*s;if(d>.2)r=Math.min(r,(flat[j][a]-z0*dirs[a][1])/d)}return r},shell=(f,t)=>{f=Math.max(0,Math.min(N-1.001,f));const j=f|0,u=f-j,z0=zc[j]*(1-u)+zc[j+1]*u,c=Math.cos(t),s=Math.sin(t),q=reach(j,c,s,z0)*(1-u)+reach(j+1,c,s,z0)*u;return new T.Vector3(q*c,lo+f*DY,z0+q*s)};
    for(let i=0;i<n;i++){const y=at[3*i+1],k=smooth(y,from,from+(soft?.12:.05))*(1-smooth(y,shoulder-.11,shoulder-.03))*(1-smooth(near[id[i]],.18,.6));if(k<=0)continue;const f=row(y),z0=zc[f|0]*(1-f%1)+zc[(f|0)+1]*(f%1),t=Math.atan2(at[3*i+2]-z0,at[3*i]),q=shell(f,t);if(q.length()>8)continue;at[3*i]+=(q.x-at[3*i])*k;at[3*i+2]+=(q.z-at[3*i+2])*k;
      const up=shell(f+1.5,t).sub(shell(f-1.5,t)),round=shell(f,t+.12).sub(shell(f,t-.12)),o=up.cross(round).normalize();if(o.x*q.x+o.z*(q.z-z0)<0)o.negate();o.toArray(face,3*i);sure[i]=smooth(k,.94,1)}}
  // 발: 발등까지는 몸의 겉면을 매끈한 모양에 맞추고, 발가락은 안으로 접어 둔 뒤 그 앞에 둥근 앞코(feet)를 이어 그린다. 신발은 그리지 않으므로 바닥까지 신발 밑창만큼 늘린다
  body.userData.toes={};for(const side of[-1,1]){const own=[];let az=0,c=0,z1=-9;for(let i=0;i<n;i++){if(at[3*i]*side<=0||at[3*i+1]>.14||arm[i]>.05)continue;if(at[3*i+1]>.09){az+=at[3*i+2];c++}if(foot[i]>.02){own.push(i);z1=Math.max(z1,at[3*i+2])}}if(!c||!own.length)continue;az/=c;
    const N=24,front=az+.015,seam=front+.055,len=z1-front,cut=Array.from({length:N+1},(_,j)=>{const z=front+len*j/N;let a=9,b=-9,h=0;for(const i of own)if(at[3*i+1]<.1&&Math.abs(at[3*i+2]-z)<.012){a=Math.min(a,at[3*i]);b=Math.max(b,at[3*i]);h=Math.max(h,at[3*i+1])}return[a,b,h]});
    let rows=cut.map((q,j)=>q[0]>8?cut[j-1]:q);for(let t=0;t<12;t++)rows=rows.map((q,j)=>q.map((_,e)=>(rows[Math.max(0,j-1)][e]+2*q[e]+rows[Math.min(N,j+1)][e])/4));
    /** 앞뒤 자리 z에서 자른 모양: 가운데, 폭의 절반, 아래, 위 */const slice=z=>{const f=Math.max(0,Math.min(N-.001,(z-front)/len*N)),j=f|0,g=e=>rows[j][e]*(1-f%1)+rows[j+1][e]*(f%1),toe=Math.max(0,(z-z1+.05)/.05),end=Math.max(0,1-toe**2.6)**.42,h=g(2),c=.35*h;return[(g(0)+g(1))/2,(g(1)-g(0))/2*end,c*(1-end),c+(h-c)*end]};body.userData.toes[side]={slice,from:seam-.032,to:z1};
    for(const i of own){const x=at[3*i],y=at[3*i+1],z=at[3*i+2],k=smooth(z,front-.045,seam-.03)*(1-smooth(y,.075,.11)),[cx,w,lo,hi]=slice(Math.min(z,seam)),u=(x-cx)/w,v=(y-lo)/(hi-lo)*2-1,q=Math.pow(Math.abs(u)**ROUND+Math.abs(v)**ROUND,1/ROUND)||1,tuck=z>seam?.4:1/q;
      at[3*i]+=(cx+u*tuck*w-x)*k;at[3*i+1]+=((v*tuck+1)/2*(hi-lo)+lo-y)*k;if(z>seam)at[3*i+2]=seam-.004;at[3*i+1]=sole(at[3*i+1]);
      face[3*i]=Math.sign(u)*Math.abs(u/q)**(ROUND-1)/w;face[3*i+1]=Math.sign(v)*Math.abs(v/q)**(ROUND-1)*2/(hi-lo);face[3*i+2]=0;sure[i]=smooth(k,.5,1)}}
  let mid=0;{let c=0;for(let i=0;i<n;i++)if(near[id[i]]<.1&&at[3*i+1]>hip+.1&&at[3*i+1]<shoulder){mid+=at[3*i+2];c++}mid/=c||1}
  const p=new Float32Array(3*m),ease=new Float32Array(m);for(let i=0;i<n;i++){const y=at[3*i+1],k=id[i];for(let c=0;c<3;c++)p[3*k+c]=at[3*i+c];/* 골반은 여기서 줄이지 않는다. 엉덩이가 몸보다 가늘어져 허리에서 갑자기 벌어져 보인다 */const chest=from===null?0:smooth(y,from+(soft?.12:0),from+(soft?.16:.04))*(1-smooth(y,shoulder-.07,shoulder+.01)),neck=smooth(head[i],.02,.3)*(1-smooth(y,shoulder+.16,shoulder+.24));ease[k]=Math.max(chest*.7*(1-smooth(near[id[i]],.4,.8)),neck*.6)*(1-sure[i])}
  const share=new Float32Array(m),flank=new Float32Array(m);for(let i=0;i<n;i++){share[id[i]]=arm[i];flank[id[i]]=P.getX(i)}const down=hang(limbs,share);down.go(p,flank);
  spread(p,ease,36,1);
  /* 어깨, 겨드랑이, 팔꿈치, 골반, 무릎의 각진 곳을 편다. 줄이고 되돌리기를 번갈아 해서 굵기는 그대로 둔다 */
  if(from!==null){const w=new Float32Array(m),back=new Float32Array(m);for(let i=0;i<n;i++){const y=at[3*i+1],limb=smooth(arm[i],.02,.3),k=(soft?1:Math.max(limb,smooth(y,from,from+.05)))*(1-smooth(head[i],.05,.4))*(1-smooth(hand[i],.02,.4))*(1-smooth(foot[i],.05,.4));w[id[i]]=.6*k;back[id[i]]=-.62*k}for(let t=0;t<TIDY;t++){spread(p,w,1);spread(p,back,1)}
    const cap=new Float32Array(m);for(let i=0;i<n;i++){const j=limbs[at[3*i]*limbs[4].home.x>0?4:5].home,d=Math.hypot(at[3*i]-j.x,at[3*i+1]-j.y,at[3*i+2]-j.z);cap[id[i]]=.6*(1-smooth(d,.07,.15))}spread(p,cap,4)}
  {const w=new Float32Array(m);for(let i=0;i<n;i++)w[id[i]]=.6*smooth(foot[i],.02,.3)*(1-.7*sure[i]);spread(p,w,8)}
  down.back(p,flank);if(from!==null)girths(P.array,p,id,near,from-.02,shoulder-.06);down.go(p,flank);
  const nr=new Float32Array(3*m),u=new T.Vector3(),v=new T.Vector3();for(let e=0;e<ix.length;e+=3){const[a,b,c]=[id[ix[e]],id[ix[e+1]],id[ix[e+2]]];u.set(p[3*b]-p[3*a],p[3*b+1]-p[3*a+1],p[3*b+2]-p[3*a+2]);v.set(p[3*c]-p[3*a],p[3*c+1]-p[3*a+1],p[3*c+2]-p[3*a+2]);u.cross(v);for(const q of[a,b,c]){nr[3*q]+=u.x;nr[3*q+1]+=u.y;nr[3*q+2]+=u.z}}
  // 방향도 이웃과 고르게 이어, 겨드랑이 아래와 가슴 옆에 빛이 물결처럼 지지 않게 한다
  const N3=new Float32Array(3*m),calm=new Float32Array(m);for(let i=0;i<n;i++){const k=id[i],l=Math.hypot(nr[3*k],nr[3*k+1],nr[3*k+2])||1,h=Math.hypot(face[3*i],face[3*i+1],face[3*i+2])||1,y=at[3*i+1];for(let c=0;c<3;c++)N3[3*k+c]=nr[3*k+c]/l*(1-sure[i])+face[3*i+c]/h*sure[i];if(from!==null)calm[k]=.9*smooth(y,from,from+.05)*(1-smooth(y,shoulder-.11,shoulder-.02))*(1-smooth(near[k],.5,.8))}
  if(from!==null){/* 가슴의 굴곡이 그림자로 드러나지 않게, 몸통에는 매끈한 통 모양의 방향을 쓴다 */const done=new Uint8Array(m);for(let i=0;i<n;i++){const k=id[i];if(done[k])continue;done[k]=1;const w=.5*calm[k]/.9*(1-smooth(near[k],.35,.75));if(w<=0)continue;const x=p[3*k]/.0256,z=(p[3*k+2]-mid)/.0121,r=Math.hypot(x,z)||1,up=.9*smooth(p[3*k+1],shoulder-.1,shoulder+.07),l=Math.hypot(1,up);N3[3*k]+=(x/r/l-N3[3*k])*w;N3[3*k+1]+=(up/l-N3[3*k+1])*w;N3[3*k+2]+=(z/r/l-N3[3*k+2])*w}spread(N3,calm,30,1)}
  /* 다리 사이는 면이 아래를 보아 그림자가 짙게 진다. 아래를 보는 만큼을 덜고 이웃과 고르게 이어 허벅지와 비슷한 밝기로 둔다 */
  if(soft){const w=new Float32Array(m);for(let k=0;k<m;k++){const y=p[3*k+1];w[k]=.9*smooth(y,hip-.34,hip-.12)*(1-smooth(y,hip+.05,hip+.13))*(1-smooth(near[k],.02,.2));if(w[k]&&N3[3*k+1]<0)N3[3*k+1]*=1-w[k]}spread(N3,w,30)}
  down.back(p,flank);down.backN(N3,flank);
  const dP=new Float32Array(3*n),dN=new Float32Array(3*n);for(let i=0;i<n;i++){const k=id[i],l=Math.hypot(N3[3*k],N3[3*k+1],N3[3*k+2])||1;for(let c=0;c<3;c++){dP[3*i+c]=p[3*k+c]-P.array[3*i+c];dN[3*i+c]=N3[3*k+c]/l}}
  g.setAttribute("dollP",new T.BufferAttribute(dP,3));g.setAttribute("dollN",new T.BufferAttribute(dN,3));}

/** 매끈하게 다듬느라 달라진 몸통 둘레를, 높이마다 원래 몸의 둘레(줄자처럼 바깥을 두른 길이)로 되돌린다 */
function girths(P,p,id,near,lo,hi){const DY=.01,A=36,N=Math.ceil((hi-lo)/DY)+1,dirs=Array.from({length:A},(_,a)=>[Math.cos(a/A*2*Math.PI),Math.sin(a/A*2*Math.PI)]),n=id.length,
    around=at=>{const sup=Array.from({length:N},()=>new Float32Array(A).fill(-9));for(let i=0;i<n;i++){if(near[id[i]]>.1)continue;const[x,y,z]=at(i),k=Math.round((y-lo)/DY);for(const j of[k-1,k,k+1])if(sup[j])for(let a=0;a<A;a++)sup[j][a]=Math.max(sup[j][a],x*dirs[a][0]+z*dirs[a][1])}return sup.map(r=>[r.reduce((s,v)=>s+v,0),(r[A/4]-r[3*A/4])/2])},
    was=around(i=>[P[3*i],P[3*i+1],P[3*i+2]]);
  for(let t=0;t<2;t++){const now=around(i=>[p[3*id[i]],p[3*id[i]+1],p[3*id[i]+2]]);let k=now.map(([g],j)=>g>0&&was[j][0]>0?was[j][0]/g:1);for(let e=0;e<4;e++)k=k.map((v,j)=>(k[Math.max(0,j-1)]+2*v+k[Math.min(N-1,j+1)])/4);
    for(let q=0;q<near.length;q++){const f=(p[3*q+1]-lo)/DY;if(f<0||f>N-1)continue;const j=Math.min(N-2,f|0),u=f-j,w=(1-smooth(near[q],.1,.45))*smooth(f,0,4)*(1-smooth(f,N-6,N-1)),r=1+(k[j]*(1-u)+k[j+1]*u-1)*w,z=now[j][1]*(1-u)+now[j+1][1]*u;p[3*q]*=r;p[3*q+2]=z+(p[3*q+2]-z)*r}}}

/** 얼굴 없는 머리: 뒤가 둥근 머리통과 앞으로 내려오는 갸름한 턱을 매끈하게 이은 모양. 가운데에서 어느 쪽으로 얼마나 가면 겉면인지 돌려준다 */
function skull(H,x1){const E=[[0,.13*H,-.004,.80*x1,.37*H,.40*H],[0,-.17*H,.030,.66*x1,.37*H,.265*H]],K=.045,c=new T.Vector3(),
    dist=p=>{const[a,b]=E.map(([x,y,z,rx,ry,rz])=>{c.set((p.x-x)/rx,(p.y-y)/ry,(p.z-z)/rz);const l=c.length();c.set(c.x/rx,c.y/ry,c.z/rz);return l*(l-1)/(c.length()||1)}),h=Math.max(K-Math.abs(a-b),0)/K;return Math.min(a,b)-h*h*K/4},
    far=d=>{let a=0,b=H;const p=new T.Vector3();for(let t=0;t<18;t++){const m=(a+b)/2;dist(p.copy(d).multiplyScalar(m))<0?a=m:b=m}return a};
  far.up=(p,o)=>{const e=.002,q=p.clone(),g=n=>{q.copy(p);q[n]+=e;const u=dist(q);q[n]-=2*e;return u-dist(q)};return o.set(g("x"),g("y"),g("z")).normalize()};return far}

/** 손가락 뼈를 돌리는 대신 그리는 점만 옮긴다. 도구를 쥐거나 웹캠으로 손가락을 움직이는 계산은 그대로다 */
function relax(body,at,P,W,I){const B=body.skeleton,clean=n=>n.replace(/[^a-z0-9]/gi,""),find=n=>B.bones.findIndex(b=>clean(b.name)===n),home=k=>new T.Vector3().setFromMatrixPosition(B.boneInverses[k].clone().invert()),turn=new Map();
  for(const s of["L","R"]){const id=(f,j)=>find(`finger${f}${j}${s}`),w=find("wrist"+s);if(w<0||id(2,1)<0||id(5,1)<0||id(1,1)<0)continue;const wrist=home(w),i=home(id(2,1)),k=home(id(5,1)),mid=home(id(3,1)).sub(wrist).normalize(),side=i.clone().sub(k);side.addScaledVector(mid,-side.dot(mid)).normalize();const palm=side.clone().cross(mid).normalize();if(palm.dot(home(id(1,2)).sub(i))<0)palm.negate();
    const to=a=>mid.clone().multiplyScalar(Math.cos(a)).addScaledVector(palm,Math.sin(a));
    for(let f=1;f<=5;f++){const J=[1,2,3].map(j=>home(id(f,j))),ends=[J[1].clone().sub(J[0]),J[2].clone().sub(J[1]),J[2].clone().sub(J[1])],put=J[0].clone();
      for(let j=0;j<3;j++){const bend=(9+3*(f-2))*Math.PI/180,aim=f===1?mid.clone().multiplyScalar([.80,.93,.97][j]).addScaledVector(palm,[.46,.30,.20][j]).addScaledVector(side,[.36,.10,-.02][j]).normalize():to(bend+[0,.34,.58][j]).addScaledVector(side,(3.4-f)*-.035).normalize(),q=new T.Quaternion().setFromUnitVectors(ends[j].clone().normalize(),aim);
        turn.set(id(f,j+1),{from:J[j],put:put.clone(),q});if(j<2)put.add(ends[j].clone().applyQuaternion(q))}}}
  const p=new T.Vector3(),v=new T.Vector3(),sum=new T.Vector3();for(let i=0;i<P.count;i++){let w=0;sum.set(0,0,0);for(let k=0;k<4;k++){const t=turn.get(I.getComponent(i,k)),a=W.getComponent(i,k);if(!t||!a)continue;v.fromBufferAttribute(P,i).sub(t.from).applyQuaternion(t.q).add(t.put);sum.addScaledVector(v,a);w+=a}if(w>0){p.fromBufferAttribute(P,i).multiplyScalar(1-w).add(sum);p.toArray(at,3*i)}}}

/** 팔을 내린 자세로 옮기고 되돌리는 계산. 옷 가게의 마네킹처럼 서 있을 때 어깨가 매끈하도록, 다듬기는 팔을 내린 자리에서 한다 */
function hang(limbs,arm){const A=[4,5].map(n=>{const h=limbs[n].home,s=Math.sign(h.x),now=limbs[n].rest.clone().normalize(),q=new T.Quaternion().setFromUnitVectors(now,new T.Vector3(s*.2,-.98,now.z*.5).normalize());return{s,h,m:new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(q))}}),v=new T.Vector3(),M=new T.Matrix3();
  const mix=(k,x)=>{const a=A[x*A[0].s>0?0:1],w=arm[k];for(let e=0;e<9;e++)M.elements[e]=a.m.elements[e]*w+(e%4?0:1-w);return a};
  return{go(p,side){for(let k=0;k<arm.length;k++)if(arm[k]>0){const a=mix(k,side[k]);v.fromArray(p,3*k).sub(a.h).applyMatrix3(M).add(a.h).toArray(p,3*k)}},back(p,side){for(let k=0;k<arm.length;k++)if(arm[k]>0){const a=mix(k,side[k]);M.invert();v.fromArray(p,3*k).sub(a.h).applyMatrix3(M).add(a.h).toArray(p,3*k)}},backN(p,side){for(let k=0;k<arm.length;k++)if(arm[k]>0){mix(k,side[k]);M.invert();v.fromArray(p,3*k).applyMatrix3(M).normalize().toArray(p,3*k)}}}}

/** 각진 곳을 펴는 횟수. 많으면 손목, 무릎, 쇄골까지 뭉개져 몸이 소시지처럼 보인다 */
const TIDY=8,ROUND=2.3,sole=y=>y-.022*(1-smooth(y,0,.05));
/** 긴 바지의 밑단을 뚫고 나오지 않게, 발은 조금 뒤에 있는 것으로 그린다 */
export const BACK="{vec4 bk=projectionMatrix*(mvPosition-vec4(0.,0.,.075*(1.-smoothstep(.06,.1,position.y)),0.));gl_Position.z=bk.z/bk.w*gl_Position.w;}";
/** 신발(putShoes) 자리에 마네킹의 앞코를 놓는다. 발목뼈에 붙어 함께 움직이는 것은 신발과 같다 */
export function feet(shoes,body){for(const mesh of shoes){if(mesh.userData.toe)continue;mesh.geometry.computeBoundingSphere();const toe=body.userData.toes?.[mesh.geometry.boundingSphere.center.x>0?1:-1];if(!toe)continue;mesh.userData.toe=toe;
    const N=22,M=40,pos=[],ix=[];for(let i=0;i<=N;i++){const z=toe.from+(toe.to-toe.from)*Math.sin(Math.PI/2*i/N),[cx,w,lo,hi]=toe.slice(z);for(let k=0;k<M;k++){const a=2*Math.PI*k/M,c=Math.cos(a),s=Math.sin(a);pos.push(cx+w*Math.sign(c)*Math.abs(c)**(2/ROUND),sole((lo+hi)/2+(hi-lo)/2*Math.sign(s)*Math.abs(s)**(2/ROUND)),z);if(i<N){const b=i*M+(k+1)%M,d=i*M+k;ix.push(d,b,d+M,b,b+M,d+M)}}}
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();const n=g.attributes.normal;for(let k=0;k<M;k++){n.setXYZ(k,n.getX(M+k),n.getY(M+k),n.getZ(M+k));n.setXYZ(N*M+k,0,0,1)}
    mesh.geometry.dispose();mesh.geometry=g;mesh.material.dispose();mesh.material=new T.MeshStandardMaterial({color:COLOR,roughness:1});mesh.material.onBeforeCompile=q=>{q.vertexShader=q.vertexShader.replace("#include <project_vertex>","#include <project_vertex>\n"+/* 바지 앞으로 나온 앞코 끝은 뒤로 물리지 않는다. 물리면 밑단이 앞코를 덮고 발의 옆만 비죽 나온다 */BACK.replace(".075*",`.075*(1.-smoothstep(${(toe.from+.35*(toe.to-toe.from)).toFixed(4)},${(toe.from+.7*(toe.to-toe.from)).toFixed(4)},position.z))*`))}}}

/** 바지 앞밑단을 앞코 위에 얹는다. 천 계산은 발가락의 윗면만 막아서, 처음부터 발보다 아래에 있던 밑단은 앞코가 뚫고 나온 채로 남았다. 화면에 그리는 점만 옮긴다.
    y: 점 자리(x,y,z를 이어 적은 것), near: 점마다 이웃 점. 앞코에 걸린 만큼 올리고, 그 높이를 이웃으로 조금씩 옅게 퍼뜨려 둘레의 천이 함께 접혀 올라가게 한다 */
const inv=new T.Matrix4(),pt=new T.Vector3(),mv=new T.Vector3(),toW=new T.Matrix3();let up=new Float32Array(0),was=up;const kept={n:0,y:[],m:[],v:[],any:false,id:null};
export function instep(y,shoes,near){const n=y.length;if(up.length!==n){up=new Float32Array(n);was=new Float32Array(n)}let any=false;const low=[];for(let i=0;i<n;i+=3)if(y[i+1]<.3)low.push(i);
  /* 가만히 서 있으면 앞에서 구한 값을 다시 쓴다. 천이나 신발이 0.3mm 넘게 움직였을 때만 새로 구한다 */let same=kept.n===n&&kept.y.length===low.length*3&&kept.id===shoes;for(let q=0;same&&q<low.length;q++)for(let c=0;c<3;c++)if(Math.abs(kept.y[3*q+c]-y[low[q]+c])>3e-4)same=false;
  if(same)for(const[q,m]of shoes.entries()){m.updateWorldMatrix(true,false);const a=m.matrixWorld.elements,b=kept.m[q];if(m.visible!==kept.v[q]||a.some((v,k)=>Math.abs(v-b[k])>3e-4))same=false}
  if(same){if(kept.any)for(const i of low)for(let c=0;c<3;c++)y[i+c]+=up[i+c];return}
  up.fill(0);kept.n=n;kept.id=shoes;kept.y=new Float32Array(low.length*3);low.forEach((i,q)=>{for(let c=0;c<3;c++)kept.y[3*q+c]=y[i+c]});kept.m=[];kept.v=[];for(const m of shoes){m.updateWorldMatrix(true,false);kept.m.push(m.matrixWorld.elements.slice());kept.v.push(m.visible)}
  for(const m of shoes){const toe=m.userData.toe;if(!toe||!m.visible)continue;m.updateWorldMatrix(true,false);inv.copy(m.matrixWorld).invert();toW.setFromMatrix4(m.matrixWorld);
    for(const i of low){pt.fromArray(y,i).applyMatrix4(inv);if(pt.z<toe.from-.045||pt.z>toe.to+.004||pt.y>.13)continue;const[cx,w,lo,hi]=toe.slice(Math.min(pt.z,toe.to-.004)),W=w+.007,u=Math.abs(pt.x-cx)/W;if(u>=1)continue;
      const top=sole((lo+hi)/2+(hi-lo)/2*(1-u**ROUND)**(1/ROUND))+.004,d=top-pt.y;if(d<=0)continue;/* 가운데에 걸린 천은 위로, 발 옆면에 가까운 천은 옆으로 비켜난다. 옆까지 들어 올리면 옆 밑단이 함께 들려 발이 다 드러난다 */const over=1-smooth(u,.45,.8),k=smooth(pt.z,toe.from-.045,toe.from-.01);
      mv.set((pt.x<cx?-1:1)*(1-u)*W*(1-over)*k,d*over*k,0).applyMatrix3(toW).toArray(up,i);any=true}}
  kept.any=any;if(!any)return;was.set(up);for(let t=0;t<8;t++)for(const i of low){const b=near[i/3];if(!b.length||was[i]||was[i+1]||was[i+2])continue;for(let c=0;c<3;c++){let q=0;for(const k of b)q+=up[3*k+c];up[i+c]=.9*q/b.length}}
  /* 걸린 천과 비켜난 천의 경계가 톱니처럼 꺾이지 않게 고른다 */for(let t=0;t<5;t++)for(const i of low){const b=near[i/3];if(b.length)for(let c=0;c<3;c++){let q=0;for(const k of b)q+=up[3*k+c];up[i+c]=.35*up[i+c]+.65*q/b.length}}
  for(const i of low)for(let c=0;c<3;c++)y[i+c]+=up[i+c]}

/** 옷 사진의 밝기(0~1). 어울리는 무채색을 고를 때 쓴다 */
export const lightness=c=>.3*c.r+.59*c.g+.11*c.b;
/** 손님이 고르지 않은 바지(상의만 볼 때 허리 아래를 가리는 것)는 주름과 박음선만 남기고 색을 무채색으로 바꾼다. 마네킹 색으로 두면 아랫도리를 벗은 것처럼, 무늬까지 지우면 고무처럼 보였다.
    top: 상의의 색. 어두운 상의에는 밝은 회색, 밝은 상의에는 먹색을 맞춘다 */
export const MATCH=top=>new T.Color(lightness(top)<.12?"#a9a7a3":"#3a3c42");
export function plainLow(mat,color=COLOR){const im=mat.map?.image,own=new T.Color(1,1,1);if(im){const c=document.createElement("canvas");c.width=c.height=16;const x=c.getContext("2d");x.drawImage(im,im.width*.3,im.height*.25,im.width*.4,im.height*.5,0,0,16,16);const d=x.getImageData(0,0,16,16).data,s=[[],[],[]];for(let q=0;q<d.length;q+=4)for(let k=0;k<3;k++)s[k].push(d[q+k]);const[r,g,b]=s.map(v=>v.sort((a,b)=>a-b)[v.length>>1]/255);own.setRGB(r,g,b,T.SRGBColorSpace)}
  /* 사진의 색으로 나눠 두면, 사진과 곱했을 때 고른 색이 된다 */mat.color.setRGB(color.r/Math.max(own.r,.03),color.g/Math.max(own.g,.03),color.b/Math.max(own.b,.03));mat.needsUpdate=true}

/** 발밑 그림자. 빛으로 계산하지 않고 그림 한 장을 깐다. 윤곽을 살리는 뒤쪽 빛도 여기 둔다 */
export function stage(sole){const g=new T.Group(),c=document.createElement("canvas");c.width=c.height=256;const x=c.getContext("2d"),r=x.createRadialGradient(128,128,4,128,128,126);r.addColorStop(0,"rgba(40,34,28,.5)");r.addColorStop(.45,"rgba(40,34,28,.22)");r.addColorStop(1,"rgba(40,34,28,0)");x.fillStyle=r;x.fillRect(0,0,256,256);const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;const disc=new T.Mesh(new T.PlaneGeometry(1.15,.75),new T.MeshBasicMaterial({map,/* 몸보다 먼저 그려, 걸을 때 바닥에 닿는 발끝을 그림자가 덮지 않게 한다 */blending:T.CustomBlending,blendSrcAlpha:T.OneFactor,depthTest:false,depthWrite:false}));disc.rotation.x=-Math.PI/2;disc.position.set(0,-sole-.002,.06);disc.renderOrder=-2;const rim=new T.DirectionalLight(0xffffff,1.1);rim.position.set(2.5,2.2,-2);g.add(disc,rim);return g}

// 보는 자리: 입은 옷에 맞춰 하체(lower), 상체(upper), 전신(all), 앉은 모습(seat)을 잡는다. 손님이 확대하면 그대로 둔다
const FAR=8.2,NEAR=.05*(8.2/3.6)**2,YAW=28*Math.PI/180;
export class Lens{
  constructor(view,orbit,shop){Object.assign(this,{view,orbit,shop,free:true,touched:false,zoomed:false,auto:false});orbit.addEventListener("start",()=>{this.touched=true});orbit.addEventListener("change",()=>{if(!this.auto&&!this.free&&Math.abs(view.position.distanceTo(orbit.target)-FAR)>.02)this.zoomed=true})}
  goal(kind,b,aspect){const[top,low,wide,z=0]=kind==="seat"?[b.tall-.33,-.17,1,.17]:kind==="legsit"?[b.cut-.2,-.13,.86,.27]:kind==="legs"?[b.cut+.3,-.13,1.2]:kind==="lower"?[b.cut+.17,-.07,this.shop?.8:.92]:kind==="upper"?[b.tall+.03,b.hip-.24,.92]:[b.tall+.045,-.055,.9],[over,under]=this.pad??[0,0],/* 휴대폰에서는 위아래 단추에 가리는 만큼을 빼고, 남는 자리의 가운데에 세운다 */high=Math.max((top-low)/(1-over-under),wide/aspect);return{z,y:(top+low)/2+high*(over-under)/2,fov:2*Math.atan(high/2/FAR)*180/Math.PI}}
  set(y,z,fov){const{view,orbit}=this;this.auto=true;view.position.y+=y-orbit.target.y;view.position.z+=z-orbit.target.z;orbit.target.y=y;orbit.target.z=z;if(Math.abs(view.fov-fov)>1e-4){view.fov=fov;view.updateProjectionMatrix()}orbit.update();this.auto=false}
  step(dt,kind,b,free,front){const{view,orbit}=this;if(free){if(!this.free){this.free=true;view.near=.05;view.fov=35;view.updateProjectionMatrix();orbit.minDistance=.35;orbit.maxDistance=6;orbit.minPolarAngle=0;orbit.maxPolarAngle=Math.PI;if(view.position.distanceTo(orbit.target)>6){view.position.set(0,1,3.6);orbit.target.set(0,.95,0)}this.auto=true;orbit.update();this.auto=false}return}
    document.documentElement.dataset.range=kind;const g=this.goal(kind,b,view.aspect),yaw=front?0:YAW;if(this.free||front!==this.front){this.free=this.touched=this.zoomed=false;this.front=front;/* 멀리서 보면 옷을 몸 앞으로 당겨 그리는 정도(polygonOffset)가 12cm까지 커져 손이 바지에 묻힌다. 3.6m에서 볼 때와 같게 맞춘다 */view.near=NEAR;orbit.minDistance=2.4;orbit.maxDistance=FAR*1.3;orbit.minPolarAngle=.6;orbit.maxPolarAngle=Math.PI*.52;this.auto=true;orbit.target.set(0,g.y,0);view.position.set(Math.sin(yaw)*FAR,g.y+.35,Math.cos(yaw)*FAR);orbit.update();if(this.shop)orbit.minPolarAngle=orbit.maxPolarAngle=orbit.getPolarAngle();this.set(g.y,g.z,g.fov);return}
    if(this.zoomed)return;const k=1-Math.exp(-dt*5),y=orbit.target.y+(g.y-orbit.target.y)*k,z=orbit.target.z+(g.z-orbit.target.z)*k,fov=view.fov+(g.fov-view.fov)*k;if(Math.abs(y-orbit.target.y)+Math.abs(z-orbit.target.z)>1e-5||Math.abs(fov-view.fov)>1e-4)this.set(y,z,fov)}}

/** 매끈하게 다듬은 겉면의 방향을 쓴다 */
export const DOLL_N="if(doll.a>.5)objectNormal=dollN;";

/** 손이 옷에 파묻히지 않게 팔을 어깨에서 바깥으로 조금 더 벌린다. 자세를 잡은 뒤 그리는 뼈만 돌리므로 착용감 계산은 그대로다.
    옷의 옆면을 높이와 앞뒤로 2.5cm씩 나눠 가장 바깥을 재고, 손과 팔뚝이 모두 그 밖으로 나오는 가장 작은 각도를 찾는다 */
export class Arms{
  constructor(){this.k=[0,0];this.want=[0,0];this.tick=0;this.of=null}
  step(dt,A,topped){const L=A.limbs,M=new T.Matrix4().copy(A.root.matrixWorld).invert(),p=new T.Vector3(),fresh=this.of!==A;
    if(fresh){this.of=A;this.side=topped?torso(A.upper):null;this.hand=[6,7].map(n=>{const o=[];L[n].bone.traverse(b=>{if(b.isBone)o.push([b,/finger/.test(b.name)?.012:/wrist|metacarpal/.test(b.name)?.022:topped?.05:.036])});return o})}
    if(fresh||this.tick++%3===0)for(const n of[0,1]){const s=Math.sign(L[4+n].home.x),at=L[4+n].bone.getWorldPosition(new T.Vector3()).applyMatrix4(M),pts=this.hand[n].map(([b,r])=>[b.getWorldPosition(new T.Vector3()).applyMatrix4(M),r]),low=Math.min(...pts.map(([q])=>q.y))-.05,C=.025,N=64,grid=new Float32Array(N*N).fill(-9),cell=(y,z)=>{const a=Math.round((y-low)/C),b=Math.round((z-at.z)/C)+N/2;return a<0||a>=N||b<0||b>=N?-1:a*N+b},put=()=>{if(p.x*s<=0)return;const i=cell(p.y,p.z);if(i>=0)grid[i]=Math.max(grid[i],p.x*s)};
      for(const mesh of[A.skirt?.mesh,A.cloth])if(mesh?.visible){const P=mesh.geometry.attributes.position,to=new T.Matrix4().multiplyMatrices(M,mesh.matrixWorld);for(let i=0;i<P.count;i++){p.fromBufferAttribute(P,i).applyMatrix4(to);put()}}
      if(this.side)for(let i=0;i<this.side.length;i+=3){p.fromArray(this.side,i);put()}
      const clear=f=>{const c=Math.cos(f),d=Math.sin(f);for(const[q,r]of pts){const x=(q.x-at.x)*s,y=q.y-at.y,X=at.x*s+x*c-y*d,Y=at.y+x*d+y*c,a=Math.round((Y-low)/C),b=Math.round((q.z-at.z)/C)+N/2;for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++)if(i>=0&&i<N&&j>=0&&j<N&&grid[i*N+j]+r+.008>X)return false}return true};
      let f=0;const most=topped?.3:.7;while(f<most&&!clear(f))f+=.02;this.want[n]=Math.min(f,most)}
    for(const n of[0,1]){/* 걸을 때마다 팔이 들썩이지 않게, 벌릴 때는 빨리 벌리고 돌아올 때는 천천히 돌아온다 */const w=this.want[n],k=this.k[n];this.k[n]=fresh?w:k+(w-k)*(1-Math.exp(-dt*(w>k?14:.5)));if(this.k[n]<.002)continue;const b=L[4+n].bone,z=new T.Vector3(0,0,1).applyQuaternion(A.root.quaternion),turn=new T.Quaternion().setFromAxisAngle(z,Math.sign(L[4+n].home.x)*this.k[n]),now=b.getWorldQuaternion(new T.Quaternion());b.quaternion.copy(b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(turn.multiply(now)));b.updateMatrixWorld(true)}}}
/** 상의에서 소매를 뺀 몸통 쪽 점들 */
function torso(mesh){const g=mesh.geometry,P=g.attributes.position,I=g.attributes.skinIndex,W=g.attributes.skinWeight,arm=mesh.skeleton.bones.map(b=>FLAT.test(b.name)),out=[];for(let i=0;i<P.count;i++){let w=0;for(let k=0;k<4;k++)if(arm[I.getComponent(i,k)])w+=W.getComponent(i,k);if(w<.2)out.push(P.getX(i),P.getY(i),P.getZ(i))}return out}
