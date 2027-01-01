// 겉옷 안에 입은 반팔. 겉옷만 천으로 계산하고, 안의 옷은 몸에 붙여 같이 움직인다. 두 겹이 서로 뚫지 않게 몸 가까이로 옮기고, 겉옷에 가려지는 소매와 바지 속으로 들어가는 밑단은 그리지 않는다
import*as T from"three";

const ARM=/upperarm|lowerarm|wrist|finger|metacarpal/,OFF=.011,CELL=.05;

/** 몸 표면에서 가까운 점 넷의 자리와 방향을 섞어, p를 그 위 OFF만큼 띄운 자리와 가장 가까운 점 번호를 준다 */
export function nearBody(P,N,use){
  const grid=new Map(),k=(x,y,z)=>x+","+y+","+z,c=v=>Math.floor(v/CELL);
  for(const i of use){const q=k(c(P[3*i]),c(P[3*i+1]),c(P[3*i+2]));grid.has(q)?grid.get(q).push(i):grid.set(q,[i])}
  return(x,y,z)=>{
    for(let r=1;r<6;r++){const best=[];
      for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++)for(let e=-r;e<=r;e++)for(const i of grid.get(k(c(x)+a,c(y)+b,c(z)+e))||[])best.push([(P[3*i]-x)**2+(P[3*i+1]-y)**2+(P[3*i+2]-z)**2,i]);
      if(!best.length)continue;best.sort((a,b)=>a[0]-b[0]);if(best[0][0]>(r*CELL)**2&&r<5)continue;
      const b=[0,0,0],n=[0,0,0];let s=0;for(const[d,i]of best.slice(0,4)){const w=1/(d+1e-5);s+=w;for(let m=0;m<3;m++){b[m]+=w*P[3*i+m];n[m]+=w*N[3*i+m]}}
      const L=Math.hypot(...n)||1,q=[x,y,z];let h=0;for(let m=0;m<3;m++){b[m]/=s;n[m]/=L;h+=(q[m]-b[m])*n[m]}
      return{p:q.map((v,m)=>v-n[m]*(h-OFF)),n,i:best[0][1]}}
    return null}}

/** src: 반팔의 SkinnedMesh, body: 입힐 몸, belt: 바지 허리 높이, sx, sy: 어깨뼈 끝의 자리. 겉옷이 늘 덮는 등과 어깨 끝은 그리지 않는다 */
export function makeInner(src,body,belt,sx=.17,sy=9){
  const B=body.geometry.attributes,G=src.geometry.attributes,arm=body.skeleton.bones.map(b=>ARM.test(b.name)),ua=src.skeleton.bones.map(b=>ARM.test(b.name)),
    part=(A,i,is)=>{let w=0;for(let k=0;k<4;k++)if(is[A.skinIndex.getComponent(i,k)])w+=A.skinWeight.getComponent(i,k);return w},use=[];
  const P=new Float32Array(3*B.position.count),N=new Float32Array(P.length);for(let i=0;i<B.position.count;i++){for(let m=0;m<3;m++){P[3*i+m]=B.position.getComponent(i,m);N[3*i+m]=B.normal.getComponent(i,m)}if(part(B,i,arm)<.3)use.push(i)}
  /* 마네킹 모양으로 그릴 때는 몸이 그만큼 부풀어 있다 */if(B.dollP)for(let i=0;i<P.length;i++)P[i]+=B.dollP.array[i];
  const near=nearBody(P,N,use),n=G.position.count,p=new Float32Array(3*n),r=new Float32Array(3*n),si=new Uint16Array(4*n),sw=new Float32Array(4*n),off=new Uint8Array(n);
  for(let i=0;i<n;i++){const x=G.position.getX(i),y=G.position.getY(i),z=G.position.getZ(i),q=near(x,y,z);if(!q||part(G,i,ua)>.8||y<belt-.03){off[i]=1;if(!q)continue}if(q.n[2]<-.12||q.n[2]<.15&&Math.abs(x)>.055||Math.abs(x)>sx*.95&&y>sy-.05)off[i]=1;p.set(q.p,3*i);r.set(q.n,3*i);for(let k=0;k<4;k++){si[4*i+k]=B.skinIndex.getComponent(q.i,k);sw[4*i+k]=B.skinWeight.getComponent(q.i,k)}}
  const ix=src.geometry.index.array,keep=[];for(let i=0;i<ix.length;i+=3)if(!off[ix[i]]&&!off[ix[i+1]]&&!off[ix[i+2]])keep.push(ix[i],ix[i+1],ix[i+2]);
  const g=new T.BufferGeometry();g.setIndex(keep);g.setAttribute("position",new T.BufferAttribute(p,3));g.setAttribute("normal",new T.BufferAttribute(r,3));g.setAttribute("uv",G.uv);g.setAttribute("skinIndex",new T.BufferAttribute(si,4));g.setAttribute("skinWeight",new T.BufferAttribute(sw,4));
  const m=src.material.clone();m.side=T.DoubleSide;m.vertexColors=false;m.onBeforeCompile=s=>{/* 겉옷과 거의 같은 자리에서는 겉옷이 앞에 보이게 8mm 뒤에 그린다 */s.vertexShader=s.vertexShader.replace("#include <project_vertex>","#include <project_vertex>\n{vec4 bk=projectionMatrix*(mvPosition-vec4(0.,0.,.008,0.));gl_Position.z=bk.z/bk.w*gl_Position.w;}")};const o=new T.SkinnedMesh(g,m);o.name="inner";o.frustumCulled=false;body.parent.add(o);o.bind(body.skeleton,body.bindMatrix);return o}
