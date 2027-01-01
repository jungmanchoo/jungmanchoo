// 메시 줄이기: 옷 계산은 점을 줄인 성긴 옷으로 하고, 화면에는 원래 촘촘한 옷을 그린다.
// 짧은 변부터 한 점으로 합치며 점을 줄인다. 남은 점은 원래 점 가운데 일부라, 묶은 곳·닿는 곳·당기는 곳 같은 정보를 그대로 쓴다.
// 없앤 점은 합쳐진 자리 근처의 성긴 삼각형에 붙여 두고(가로·세로·두께 세 값), 계산이 끝나면 그 삼각형을 따라 되살린다. 그래서 잔주름은 남는다
const sub=(p,a,b)=>[p[3*a]-p[3*b],p[3*a+1]-p[3*b+1],p[3*a+2]-p[3*b+2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.sqrt(dot(a,a));
export function thin(o,ratio){const n=o.at.length/3,p=o.rest;if(!(ratio>1)||n<700)return null;
  let T=[];for(let i=0;i<o.tri.length;i+=3){const a=o.tri[i],b=o.tri[i+1],c=o.tri[i+2];if(a!==b&&b!==c&&a!==c)T.push([a,b,c])}
  const VT=Array.from({length:n},()=>new Set());T.forEach((t,i)=>{for(const v of t)VT[v].add(i)});const live=new Uint8Array(n).fill(1),to=new Int32Array(n).map((_,i)=>i),nbr=v=>{const s=new Set();for(const i of VT[v])for(const q of T[i])if(q!==v)s.add(q);return s};
  const rim=new Uint8Array(n);{const c=new Map();for(const t of T)for(let k=0;k<3;k++){const a=t[k],b=t[(k+1)%3],q=a<b?a*1e6+b:b*1e6+a;c.set(q,(c.get(q)||0)+1)}for(const[q,k]of c)if(k!==2){rim[Math.floor(q/1e6)]=1;rim[q%1e6]=1}}
  const fix=v=>rim[v]||o.held?.[v]||o.rib?.[v];let left=T.length?[...VT].filter(s=>s.size).length:0;const goal=Math.max(500,Math.round(left/ratio));let mean=0,m=0;for(const t of T)for(let k=0;k<3;k++){mean+=len(sub(p,t[k],t[(k+1)%3]));m++}mean/=m;const far=mean*Math.sqrt(ratio)*1.75;
  const nrm=(a,b,c)=>cross(sub(p,b,a),sub(p,c,a));
  for(let round=0;round<40&&left>goal;round++){const E=[],seen=new Set();for(let i=0;i<T.length;i++){const t=T[i];if(!t)continue;for(let k=0;k<3;k++){const a=t[k],b=t[(k+1)%3],q=a<b?a*1e6+b:b*1e6+a;if(seen.has(q))continue;seen.add(q);if(fix(a)&&fix(b))continue;E.push([len(sub(p,a,b))*(1+.04*(VT[a].size+VT[b].size)),a,b])}}
    E.sort((x,y)=>x[0]-y[0]);const lock=new Uint8Array(n);let did=0;
    for(const[,a0,b0]of E.slice(0,Math.ceil(E.length*.5))){if(left<=goal)break;let a=a0,b=b0;if(fix(b))[a,b]=[b,a];/* b를 없애고 a로 합친다 */if(lock[a]||lock[b])continue;const A=nbr(a),B=nbr(b);let common=0;for(const q of B)if(A.has(q))common++;if(common!==2||A.size+B.size-4>8)continue;/* 한 점에 이웃이 너무 많으면 계산이 거칠어진다 */let ok=true;
      for(const q of B)if(q!==a&&len(sub(p,a,q))>far){ok=false;break}if(!ok)continue;
      for(const i of VT[b]){const t=T[i];if(t.includes(a))continue;const u=t.map(v=>v===b?a:v),x=nrm(...t),y=nrm(...u),lx=len(x),ly=len(y);const g=Math.max(len(sub(p,u[0],u[1])),len(sub(p,u[1],u[2])),len(sub(p,u[2],u[0])));if(ly<.2*g*g/* 바늘처럼 가는 삼각형은 계산이 튄다 */||dot(x,y)<.4*lx*ly){ok=false;break}}if(!ok)continue;
      for(const i of[...VT[b]]){const t=T[i];if(t.includes(a)){for(const v of t)VT[v].delete(i);T[i]=null}else{T[i]=t.map(v=>v===b?a:v);VT[b].delete(i);VT[a].add(i)}}
      live[b]=0;to[b]=a;left--;did++;for(const q of B)lock[q]=1;lock[a]=lock[b]=1}
    if(!did)break}
  const keep=[],idx=new Int32Array(n).fill(-1);for(let i=0;i<n;i++)if(live[i]){idx[i]=keep.length;keep.push(i)}
  const root=v=>{while(to[v]!==v)v=to[v];return v},tri=[];for(const t of T)if(t)tri.push(idx[t[0]],idx[t[1]],idx[t[2]]);
  // 없앤 점을 붙일 삼각형: 합쳐진 점에서 두 칸 안의 삼각형 가운데 가장 가까운 것
  const F=[],W=[],L=[];for(let v=0;v<n;v++){if(live[v])continue;const r=root(v),C=new Set(VT[r]);for(const q of nbr(r))for(const i of VT[q])C.add(i);let best=null,bd=1e9;
    for(const i of C){const[a,b,c]=T[i],e1=sub(p,b,a),e2=sub(p,c,a),d=sub(p,v,a),N=cross(e1,e2),l=len(N);if(l<1e-10)continue;const h=dot(d,N)/l,d11=dot(e1,e1),d12=dot(e1,e2),d22=dot(e2,e2),x=dot(d,e1),y=dot(d,e2),D=d11*d22-d12*d12;let u=(d22*x-d12*y)/D,w=(d11*y-d12*x)/D;const out=Math.max(0,-u,-w,u+w-1),s=out*Math.sqrt(Math.max(d11,d22))*2+Math.abs(h);if(s<bd){bd=s;best=[a,b,c,u,w,h]}}
    if(!best){L.push([v,r]);continue}F.push(v);W.push(best)}
  const pick=(a,k)=>{if(!a)return a;const q=new a.constructor(keep.length*k);for(let i=0;i<keep.length;i++)for(let c=0;c<k;c++)q[k*i+c]=a[k*keep[i]+c];return q};
  // 치수로 만든 옷은 재단 길이가 따로 있다. 점마다 (재단 길이 / 지금 길이)를 구해 새 변에 옮긴다
  let cut=o.cut;if(cut){const s=new Float32Array(n),c=new Float32Array(n);for(let i=0;i<cut.l.length;i++){const a=cut.e[2*i],b=cut.e[2*i+1],r=cut.l[i]/Math.max(1e-6,len(sub(p,a,b)));if(r>3)continue;s[a]+=r;s[b]+=r;c[a]++;c[b]++}const S=new Set(),e=[],l=[];for(let i=0;i<tri.length;i+=3)for(let k=0;k<3;k++){const a=tri[i+k],b=tri[i+(k+1)%3],q=a<b?a*1e6+b:b*1e6+a;if(S.has(q))continue;S.add(q);const A=keep[a],B=keep[b];e.push(a,b);l.push(len(sub(p,A,B))*((s[A]/(c[A]||1)||1)+(s[B]/(c[B]||1)||1))/2)}cut={e,l}}
  // 주름진 옷은 성긴 점끼리 곧장 이으면 천보다 짧아져 옷이 말려 올라간다. 줄이기 전과 후의 넓이 차이만큼 변을 늘려 원래 천 길이를 지킨다
  if(!cut){const f=new Float32Array(n),g=new Float32Array(n);for(let i=0;i<o.tri.length;i+=3){const A=o.tri[i],B=o.tri[i+1],C=o.tri[i+2],q=len(nrm(A,B,C));for(const v of[A,B,C])f[root(v)]+=q}for(let i=0;i<tri.length;i+=3){const A=keep[tri[i]],B=keep[tri[i+1]],C=keep[tri[i+2]],q=len(nrm(A,B,C));for(const v of[A,B,C])g[v]+=q}
    const near=keep.map(v=>[...nbr(v)]);let r=Float32Array.from(keep,v=>g[v]?f[v]/g[v]:1);for(let t=0;t<4;t++)r=r.map((v,i)=>{let a=v*2,c=2;for(const q of near[i]){a+=r[idx[q]];c++}return a/c});const S=new Set(),e=[],l=[];for(let i=0;i<tri.length;i+=3)for(let k=0;k<3;k++){const a=tri[i+k],b=tri[i+(k+1)%3],q=a<b?a*1e6+b:b*1e6+a;if(S.has(q))continue;S.add(q);const A=keep[a],B=keep[b];e.push(a,b);l.push(len(sub(p,A,B))*Math.sqrt(Math.min(1.35,Math.max(1,(r[a]+r[b])/2)))*(o.rib?.[A]&&o.rib[B]?.95:1))}cut={e,l}}
  const fl=Int32Array.from(F),tr=new Int32Array(F.length*3),bw=new Float32Array(F.length*3);W.forEach((q,i)=>{for(let k=0;k<3;k++)tr[3*i+k]=q[k];bw[3*i]=q[3];bw[3*i+1]=q[4];bw[3*i+2]=Math.min(.012,Math.max(-.012,q[5]))});
  return{n,to:keep.length,cloth:{...o,at:pick(o.at,3),rest:pick(o.rest,3),tri:Uint32Array.from(tri),held:pick(o.held,1),mask:pick(o.mask,1),leash:pick(o.leash,1),rib:pick(o.rib,1),side:pick(o.side,1),cut,zip:o.zip&&Int32Array.from(o.zip,v=>idx[v])},
    down:a=>pick(a,3),down1:a=>pick(a,1),
    /* 점 번호를 성긴 옷의 번호로. 없앤 점은 합쳐진 점으로 간다 */ids:(L,both)=>{const s=new Map();L.forEach((v,i)=>{const q=idx[root(v)];if(both||live[v]||!s.has(q))s.set(q,i)});return s},
    up(x){const o=new Float32Array(n*3);for(let i=0;i<keep.length;i++){const j=3*keep[i];o[j]=x[3*i];o[j+1]=x[3*i+1];o[j+2]=x[3*i+2]}
      for(let i=0;i<fl.length;i++){const a=3*tr[3*i],b=3*tr[3*i+1],c=3*tr[3*i+2],u=bw[3*i],w=bw[3*i+1],h=bw[3*i+2],ax=o[a],ay=o[a+1],az=o[a+2],e0=o[b]-ax,e1=o[b+1]-ay,e2=o[b+2]-az,f0=o[c]-ax,f1=o[c+1]-ay,f2=o[c+2]-az;let X=e1*f2-e2*f1,Y=e2*f0-e0*f2,Z=e0*f1-e1*f0;const q=h/(Math.sqrt(X*X+Y*Y+Z*Z)||1),j=3*fl[i];o[j]=ax+u*e0+w*f0+X*q;o[j+1]=ay+u*e1+w*f1+Y*q;o[j+2]=az+u*e2+w*f2+Z*q}
      for(const[v,r]of L)for(let k=0;k<3;k++)o[3*v+k]=o[3*r+k];return o}}}
