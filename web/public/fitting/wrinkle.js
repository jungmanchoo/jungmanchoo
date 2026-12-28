// 우리 천 엔진(CPU)으로 미리 만든 자연스러운 모양을 바지에 입힌다. 파일은 wrinkle/drape.py 가 만든다
// 원래 점은 새 위치로 옮기고(reshape), 화면에는 네 배로 나눈 옷을 그린다. 움직임은 원래 점으로 계산하므로 느려지지 않는다
import * as T from "three";
export async function drapeFile(url){const q=await fetch(url).catch(()=>null);if(!q?.ok)return null;const b=await q.arrayBuffer(),n=new Int32Array(b,0,1)[0];return{n,at:new Float32Array(b,4,3*n),h:new Int16Array(b,4+12*n)}}
// 천을 만들기 전에 부른다. 점 수가 다르면 원래 모양을 쓴다
export function reshape(mesh,d){const P=mesh.geometry.attributes.position;if(P.count!==d.n)return false;for(let i=0;i<d.n;i++)P.setXYZ(i,d.at[3*i],d.at[3*i+1],d.at[3*i+2]);P.needsUpdate=true;mesh.geometry.computeBoundingSphere();return true}
export class Wrinkle{
  constructor(h,cloth){
    const g=cloth.geometry,ix=g.index.array,n=g.attributes.position.count,m=ix.length,key=new Float64Array(m);
    for(let i=0;i<m;i+=3)for(let k=0;k<3;k++){const a=ix[i+k],b=ix[i+(k+1)%3];key[i+k]=Math.min(a,b)*n+Math.max(a,b)}
    const u=Float64Array.from(new Set(key)).sort(),at=new Map();u.forEach((q,i)=>at.set(q,n+i));const N=n+u.length;if(h.length!==N)throw new Error("주름 파일의 점 수가 옷과 다릅니다");
    const pa=this.pa=new Uint32Array(N),pb=this.pb=new Uint32Array(N),f=new Uint32Array(4*m);for(let i=0;i<n;i++)pa[i]=pb[i]=i;u.forEach((q,i)=>{pa[n+i]=Math.floor(q/n);pb[n+i]=q%n});
    for(let i=0,o=0;i<m;i+=3){const a=ix[i],b=ix[i+1],c=ix[i+2],x=at.get(key[i]),y=at.get(key[i+1]),z=at.get(key[i+2]);for(const v of[a,x,z,x,b,y,z,y,c,x,y,z])f[o++]=v}
    const geo=this.geo=new T.BufferGeometry();geo.setIndex(new T.BufferAttribute(f,1));
    for(const[k,A]of Object.entries(g.attributes)){const s=A.itemSize,v=new Float32Array(N*s);if(k!=="position"&&k!=="normal")for(let i=0;i<N;i++)for(let j=0;j<s;j++)v[s*i+j]=(A.getComponent(pa[i],j)+A.getComponent(pb[i],j))/2;geo.setAttribute(k,new T.BufferAttribute(v,s))}
    this.h=Float32Array.from(h,v=>v*5e-5);this.N=N;this.f=f;this.src=g;this.k=1;
    const mat=cloth.material.clone();mat.onBeforeCompile=cloth.material.onBeforeCompile;this.mesh=new T.Mesh(geo,mat);this.mesh.frustumCulled=false;this.base=cloth.material;cloth.add(this.mesh)}
  // 주름의 기울기. 표면이 휘어도 삼각형 두 변의 몫으로 적어 두면 그대로 쓸 수 있다. 처음 자세(rest)에서 한 번만 구한다
  slope(rest,map){const{f,h,N,pa,pb}=this,P=(i,k)=>(rest[3*map[pa[i]]+k]+rest[3*map[pb[i]]+k])/2,W=new Map(),id=new Uint32Array(N);for(let i=0;i<N;i++){const k=[P(i,0),P(i,1),P(i,2)].map(v=>Math.round(v*1e4)).join();if(!W.has(k))W.set(k,W.size);id[i]=W.get(k)}
    const G=new Float32Array(3*W.size),w=new Float32Array(W.size),e=new T.Vector3(),q=new T.Vector3(),c=new T.Vector3(),g=new T.Vector3(),t=new T.Vector3();
    for(let i=0;i<f.length;i+=3){const[a,b,d]=[f[i],f[i+1],f[i+2]];e.set(P(b,0)-P(a,0),P(b,1)-P(a,1),P(b,2)-P(a,2));q.set(P(d,0)-P(a,0),P(d,1)-P(a,1),P(d,2)-P(a,2));c.crossVectors(e,q);const l=c.lengthSq();if(l<1e-16)continue;g.crossVectors(q,c).multiplyScalar((h[b]-h[a])/l).add(t.crossVectors(c,e).multiplyScalar((h[d]-h[a])/l));const s=Math.sqrt(l);for(const v of[a,b,d]){const j=id[v];G[3*j]+=g.x*s;G[3*j+1]+=g.y*s;G[3*j+2]+=g.z*s;w[j]+=s}}
    const ix=this.src.index.array,tri=new Int32Array(N).fill(-1),n=map.length,first=new Int32Array(n).fill(-1),E=new Map();for(let i=0;i<ix.length;i+=3){const v=[ix[i],ix[i+1],ix[i+2]];if(new Set(v.map(k=>map[k])).size<3)continue;for(let k=0;k<3;k++){if(first[v[k]]<0)first[v[k]]=i;const a=v[k],b=v[(k+1)%3],y=Math.min(a,b)*n+Math.max(a,b);if(!E.has(y))E.set(y,i)}}
    const T3=this.t3=new Uint32Array(3*N),ab=this.ab=new Float32Array(2*N);for(let i=0;i<N;i++){const s=i<n?first[i]:E.get(Math.min(pa[i],pb[i])*n+Math.max(pa[i],pb[i]))??-1;if(s<0)continue;const[a,b,d]=[0,1,2].map(k=>map[ix[s+k]]);T3.set([3*a,3*b,3*d],3*i);const R=(o,p,r)=>o.set(rest[3*p]-rest[3*r],rest[3*p+1]-rest[3*r+1],rest[3*p+2]-rest[3*r+2]);R(e,b,a);R(q,d,a);const j=id[i];g.set(G[3*j],G[3*j+1],G[3*j+2]).divideScalar(w[j]||1);const ee=e.dot(e),qq=q.dot(q),eq=e.dot(q),D=ee*qq-eq*eq,ge=g.dot(e),gq=g.dot(q);if(D>1e-14){ab[2*i]=(ge*qq-gq*eq)/D;ab[2*i+1]=(gq*ee-ge*eq)/D}}}
  show(on){this.mesh.visible=on;this.base.visible=!on}
  // x: 묶은 점의 지금 위치
  step(x){if(!this.mesh.visible)return;const p=this.src.attributes.position.array,q=this.src.attributes.normal.array,{pa,pb,h,t3,ab,N,k}=this,P=this.geo.attributes.position,Q=this.geo.attributes.normal,o=P.array,r=Q.array;
    for(let i=0;i<N;i++){const j=3*i,a=3*pa[i],b=3*pb[i],A=t3[j],B=t3[j+1],C=t3[j+2],u=k*ab[2*i],v=k*ab[2*i+1],w=-u-v;let X=q[a]+q[b],Y=q[a+1]+q[b+1],Z=q[a+2]+q[b+2],l=1/(Math.sqrt(X*X+Y*Y+Z*Z)||1);X*=l;Y*=l;Z*=l;const d=h[i]*k;
      o[j]=(p[a]+p[b])/2+X*d;o[j+1]=(p[a+1]+p[b+1])/2+Y*d;o[j+2]=(p[a+2]+p[b+2])/2+Z*d;
      X-=w*x[A]+u*x[B]+v*x[C];Y-=w*x[A+1]+u*x[B+1]+v*x[C+1];Z-=w*x[A+2]+u*x[B+2]+v*x[C+2];l=1/(Math.sqrt(X*X+Y*Y+Z*Z)||1);r[j]=X*l;r[j+1]=Y*l;r[j+2]=Z*l}
    P.needsUpdate=Q.needsUpdate=true}
}
