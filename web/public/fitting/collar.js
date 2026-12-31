// 상의의 목을 입체로 만든다. 옷의 목둘레를 매끈한 곡선으로 고르고, 그 위에 띠(crew), 올라온 목(mock), 셔츠 깃(shirt)을 붙인다
// 옷이 움직이면 목둘레 점을 따라가고, 목을 돌리면 목뼈를 따라간다
import * as T from "three";
const N=96,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
export class Collar{
  // S: 상의 천(p 처음 위치, ix, map, neckD), body: 몸, kind: crew | mock | shirt, look: 재질 만들기
  constructor(S,body,kind,color){
    this.S=S;this.kind=kind;const{p,ix,map,n,neckD}=S,on=k=>neckD[k]===0,E=new Map();
    for(let i=0;i<ix.length;i+=3)for(let k=0;k<3;k++){const a=map[ix[i+k]],b=map[ix[i+(k+1)%3]];if(a===b||!on(a)||!on(b))continue;const q=Math.min(a,b)+"_"+Math.max(a,b);E.set(q,(E.get(q)||0)+1)}
    const nb=new Map();for(const[q,c]of E)if(c===1){const[a,b]=q.split("_").map(Number);for(const[u,v]of[[a,b],[b,a]]){if(!nb.has(u))nb.set(u,[]);nb.get(u).push(v)}}
    let best=[];const seen=new Set();for(const s of nb.keys()){if(seen.has(s))continue;const L=[s];seen.add(s);for(let c=s;;){const t=nb.get(c).find(q=>!seen.has(q));if(t===undefined)break;seen.add(t);L.push(t);c=t}if(L.length>best.length)best=L}
    if(best.length<10)throw new Error("목둘레를 찾지 못했습니다");this.ring=Uint32Array.from(best);
    // 목뼈 좌표와 목의 굵기: 각도 36칸 x 높이 1cm
    const bone=q=>body.skeleton.bones.find(b=>b.name.replace(".","")===q)||body.skeleton.bones.find(b=>b.name.startsWith(q));this.bone=bone("neck02")||bone("neck01");const inv=body.skeleton.boneInverses[body.skeleton.bones.indexOf(this.bone)],rest=inv.clone().invert(),o=V().setFromMatrixPosition(body.skeleton.boneInverses[body.skeleton.bones.indexOf(bone("neck01"))].clone().invert()),h=V().setFromMatrixPosition(body.skeleton.boneInverses[body.skeleton.bones.indexOf(bone("head"))].clone().invert());
    const up=h.sub(o).normalize(),side=V(1,0,0).addScaledVector(up,-up.x).normalize(),fw=side.clone().cross(up).normalize();this.frame=new T.Matrix4().makeBasis(side,up,fw).setPosition(o);this.inv=inv;const loc=this.frame.clone().invert(),B=body.geometry.attributes.position,H=30,R=this.R=new Float32Array(36*H),t=V();this.H=H;
    for(let i=0;i<B.count;i++){t.set(B.getX(i),B.getY(i),B.getZ(i)).applyMatrix4(loc);const r=Math.hypot(t.x,t.z),q=Math.round((t.y+.08)*100);if(q<0||q>=H||r>.13||r<.02)continue;const a=Math.floor((Math.atan2(t.x,t.z)/Math.PI/2+1)%1*36);R[a*H+q]=Math.max(R[a*H+q],r)}
    for(let q=0;q<H;q++){const row=[];for(let a=0;a<36;a++)row.push(R[a*H+q]);const ok=row.filter(x=>x);const mean=ok.length?ok.reduce((x,y)=>x+y)/ok.length:.065;for(let a=0;a<36;a++)if(!row[a]){let l=0,r=0;for(let d=1;d<9&&!(l&&r);d++){l=l||row[(a+36-d)%36];r=r||row[(a+d)%36]}R[a*H+q]=l&&r?(l+r)/2:l||r||mean}}
    // 처음 자세의 목둘레에서 앞쪽을 0도로 고정한 순서를 만든다
    const C=this.curve(p);this.top=new Float32Array(N);const Q=C.map(c=>c.clone().applyMatrix4(loc)),hs=Q.map(q=>q.y),back=Math.max(...hs);this.ang=Q.map(q=>Math.atan2(q.x,q.z));
    for(let i=0;i<N;i++){const f=(1+Math.cos(this.ang[i]))/2;this.top[i]=back+(kind==="mock"?.028-.012*f:.022-.034*f*f)}this.back=back;
    // 셔츠 깃이 내려앉는 자리: 옷 표면의 점 네 개로 적어 둔다
    if(kind==="shirt"){this.rest=[];const M=loc.clone().invert();for(let i=0;i<N;i++){const a=this.ang[i],b=Math.abs(a),k=smooth(.12,1.15,b),r=this.radius(a,this.top[i])+.006,s=Math.sign(a)||1,x=T.MathUtils.lerp(s*.050,Math.sin(a)*(r+.022),k),z=T.MathUtils.lerp(Math.cos(a)*r+.012,Math.cos(a)*(r+.022),k),y=this.top[i]-T.MathUtils.lerp(.066,.044,k),w=V(x,y,z).applyMatrix4(M),near=[];
      for(let q=0;q<n;q++){const d=Math.hypot(p[3*q]-w.x,p[3*q+1]-w.y,p[3*q+2]-w.z);if(d<.09)near.push([d,q])}near.sort((u,v)=>u[0]-v[0]);const L=near.slice(0,5).map(([d,q])=>[1/(d*d+4e-5),q]),W=L.reduce((u,v)=>u+v[0],0);this.rest.push(L.map(([d,q])=>[d/W,q]))}}
    const rows=this.rows={crew:7,mock:9,shirt:16}[kind],pos=new Float32Array(N*rows*3),uv=new Float32Array(N*rows*2),id=[];for(let r=0;r<rows;r++)for(let i=0;i<N;i++){uv[2*(r*N+i)]=i/N;uv[2*(r*N+i)+1]=r/(rows-1);if(r<rows-1){const a=r*N+i,b=r*N+(i+1)%N;if(kind==="shirt"&&r>=6&&this.ang[i]*this.ang[(i+1)%N]<0&&Math.abs(this.ang[i])<1)continue;id.push(a,b,a+N,b,b+N,a+N)}}
    const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(pos,3));g.setAttribute("normal",new T.BufferAttribute(new Float32Array(pos.length),3));g.setAttribute("uv",new T.BufferAttribute(uv,2));g.setIndex(id);
    const m=new T.MeshStandardMaterial({color,roughness:.95,side:T.DoubleSide});this.lift={value:V()};this.size={value:1};
    // 상의는 몸 앞으로 당겨 그린다. 목도 같은 만큼 당겨야 가려지지 않는다
    m.onBeforeCompile=s=>{s.uniforms.lift=this.lift;s.uniforms.size=this.size;s.vertexShader="uniform vec3 lift;uniform float size;\n"+s.vertexShader.replace("#include <project_vertex>","#include <project_vertex>\nmvPosition.xyz+=(viewMatrix*vec4(lift,0.)).xyz;gl_Position=projectionMatrix*mvPosition;vec4 fr=projectionMatrix*(mvPosition+vec4(0.,0.,.062*size,0.));gl_Position.z=fr.z/fr.w*gl_Position.w;")};
    if(kind!=="shirt"){const c=document.createElement("canvas");c.width=16;c.height=4;const x=c.getContext("2d");for(let i=0;i<16;i++){const v=Math.round(232+22*Math.sin(i/16*Math.PI*2));x.fillStyle=`rgb(${v},${v},${v})`;x.fillRect(i,0,1,4)}m.map=new T.CanvasTexture(c);m.map.colorSpace=T.SRGBColorSpace;m.map.wrapS=T.RepeatWrapping;m.map.repeat.set(110,1);m.map.anisotropy=8}
    this.mesh=new T.Mesh(g,m);this.mesh.frustumCulled=false}
  radius(a,y){const H=this.H,q=Math.min(H-1.01,Math.max(0,(y+.08)*100)),k=((a/Math.PI/2+1)%1)*36-.5,i=(Math.floor(k)+36)%36,f=k-Math.floor(k),h=Math.floor(q),g=q-h,R=this.R,G=(u,v)=>R[u*H+v];return(G(i,h)*(1-f)+G((i+1)%36,h)*f)*(1-g)+(G(i,h+1)*(1-f)+G((i+1)%36,h+1)*f)*g}
  // 목 가까운 천을 매끈한 목둘레로 끌어당긴다. 멀어질수록 덜 당긴다
  fair(F){const{map,neckD,x}=this.S,L=this.ring,c=this.line;if(!this.near){this.near=[];const p=this.S.p;for(let i=0;i<map.length;i++){const k=map[i];if(neckD[k]>=5)continue;let b=9,q=0;L.forEach((r,j)=>{const d=Math.hypot(p[3*r]-p[3*k],p[3*r+1]-p[3*k+1],p[3*r+2]-p[3*k+2]);if(d<b){b=d;q=j}});this.near.push([i,q,1-smooth(0,5,neckD[k])])}}
    const D=[...L].map(r=>{let b=9,v=null;for(const e of c){const d=Math.hypot(e.x-x[3*r],e.y-x[3*r+1],e.z-x[3*r+2]);if(d<b){b=d;v=e}}return[v.x-x[3*r],v.y-x[3*r+1],v.z-x[3*r+2]]});
    for(const[i,q,w]of this.near)for(let m=0;m<3;m++)F[3*i+m]+=D[q][m]*w}
  // 목둘레 점을 같은 간격 N개로 나누고 고르게 편다. 줄어들지 않게 밀고 당긴다
  curve(x){const L=this.ring,m=L.length,P=[];let c=[];for(const k of L)P.push(V(x[3*k],x[3*k+1],x[3*k+2]));const s=[0];for(let i=0;i<m;i++)s.push(s[i]+P[i].distanceTo(P[(i+1)%m]));for(let i=0,k=0;i<N;i++){const d=s[m]*i/N;while(s[k+1]<d)k++;c.push(P[k].clone().lerp(P[(k+1)%m],(d-s[k])/(s[k+1]-s[k]||1)))}
    for(let t=0;t<24;t++){const w=t%2?-.52:.5,b=c.map(q=>q.clone());for(let i=0;i<N;i++){const u=b[(i+N-2)%N],v=b[(i+2)%N];for(const e of["x","y","z"])c[i][e]=b[i][e]+w*((u[e]+v[e]+b[(i+N-1)%N][e]+b[(i+1)%N][e])/4-b[i][e])}}return c}
  step(lift,size){const{S,kind}=this,x=S.x,c=this.line=this.curve(x),o=this.mesh.geometry.attributes.position.array,F=this.bone.matrixWorld.clone().multiply(this.inv).multiply(this.frame),I=F.clone().invert(),sc=F.getMaxScaleOnAxis(),q=V(),put=(r,i,v)=>{const j=3*(r*N+i);o[j]=v.x;o[j+1]=v.y;o[j+2]=v.z};this.lift.value.copy(lift);this.size.value=size;
    const mid=V();for(const v of c)mid.addScaledVector(v,1/N);const up=V(0,1,0).transformDirection(F),ax=V(0,1,0);
    let Z;if(kind==="shirt"){Z=this.rest.map((R,i)=>{const z=V(),nn=V(),a=this.ang[i];for(const[w,k]of R){z.x+=w*x[3*k];z.y+=w*x[3*k+1];z.z+=w*x[3*k+2];nn.x+=w*S.nr[3*k];nn.y+=w*S.nr[3*k+1];nn.z+=w*S.nr[3*k+2]}nn.normalize();const o2=V(Math.sin(a),.8,Math.cos(a)).transformDirection(F);if(nn.dot(o2)<0)nn.negate();return z.addScaledVector(nn,.009*size)});
      // 끝선을 고르게 편다. 앞의 두 깃 끝은 서로 잇지 않는다
      for(let t=0;t<30;t++){const B=Z.map(v=>v.clone());for(let i=0;i<N;i++){const u=(i+N-1)%N,v=(i+1)%N,cut=j=>Math.abs(this.ang[j])<.9&&this.ang[i]*this.ang[j]<0;if(cut(u)||cut(v))continue;Z[i].copy(B[u]).add(B[v]).multiplyScalar(.5)}}}
    for(let i=0;i<N;i++){const e=c[i],l=e.clone().applyMatrix4(I),a=Math.atan2(l.x,l.z),out=V(Math.sin(a),0,Math.cos(a)).transformDirection(F),down=out.clone().multiplyScalar(.75).addScaledVector(up,-.66).normalize(),n=out.clone().multiplyScalar(.66).addScaledVector(up,.75).normalize();
      if(kind==="crew"){// 도톰한 띠: 바깥 아래에서 위로 올라와 안쪽으로 넘어간다
        const w=[[.018,.0004],[.0165,.0026],[.009,.0034],[.0015,.0032],[-.0018,.0012],[-.0012,-.0016],[.010,-.0035]];for(let r=0;r<7;r++)put(r,i,e.clone().addScaledVector(down,w[r][0]*size).addScaledVector(n,w[r][1]*size))}
      else{/* 웹캠에서는 목 뒤쪽이 옆으로 뿔처럼 올라와 턱에 닿는다. 앞뒤 높이를 같게 하고 조금 낮춘다 */const ty=this.top[i]-(kind==="mock"&&this.low?.018-.012*(1+Math.cos(this.ang[i]))/2:0),b=this.ang[i],near=this.radius(b,ty)+(kind==="mock"?.0055:.007),t=V(Math.sin(b)*near,ty,Math.cos(b)*near).applyMatrix4(F),low=e.clone().addScaledVector(down,.006*size).addScaledVector(n,.004*size);
        const K=kind==="mock"?7:5;for(let r=0;r<K;r++){const f=r/(K-1),v=low.clone().lerp(t,f),u=v.clone().applyMatrix4(I),rr=Math.hypot(u.x,u.z),need=this.radius(Math.atan2(u.x,u.z),u.y)+(kind==="mock"?.0055:.007);if(rr<need){u.x*=need/rr;u.z*=need/rr;v.copy(u.applyMatrix4(F))}put(r,i,v)}
        const inn=V(Math.sin(b)*(near-.004),ty-.001,Math.cos(b)*(near-.004)).applyMatrix4(F);if(kind==="mock"){put(7,i,inn);put(8,i,V(Math.sin(b)*(near-.0045),ty-.014,Math.cos(b)*(near-.0045)).applyMatrix4(F))}
        else{put(5,i,inn);const z=Z[i];
          // 깃: 위에서 둥글게 접혀 어깨와 가슴 위로 내려온다
          const crest=t.clone().addScaledVector(up,.004*size).addScaledVector(out,.003*size),A=crest.clone().addScaledVector(out,.012*size).addScaledVector(up,-.004*size);for(let r=6;r<16;r++){const f=(r-6)/9,g=1-f;put(r,i,crest.clone().multiplyScalar(g*g).addScaledVector(A,2*f*g).addScaledVector(z,f*f))}}}}
    const g=this.mesh.geometry;g.attributes.position.needsUpdate=true;g.computeVertexNormals()}
}
/** 재킷처럼 접힌 깃(피팅 서버가 옷과 함께 만든다). 물리 계산에 맡기면 옷 속으로 가라앉으므로, 바로 밑의 천 조각에 붙여 같은 높이로 떠 있게 한다. from: 깃의 첫 점 번호 */
export class Lapel{
  constructor(S,geo,from){this.S=S;const P=geo.attributes.position,ix=geo.index.array,tri=[],a=V(),b=V(),c=V(),n=V(),q=V();for(let i=0;i<ix.length;i+=3)if(ix[i]<from&&ix[i+1]<from&&ix[i+2]<from&&P.getY(ix[i])>.6)tri.push([ix[i],ix[i+1],ix[i+2]]);
    const mid=tri.map(t=>[0,1,2].map(m=>(P.getComponent(t[0],m)+P.getComponent(t[1],m)+P.getComponent(t[2],m))/3));this.on=[];
    for(let i=from;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i);let d=9,k=0;mid.forEach((m,j)=>{const e=(m[0]-x)**2+(m[1]-y)**2+(m[2]-z)**2;if(e<d){d=e;k=j}});const t=tri[k];a.fromBufferAttribute(P,t[0]);b.fromBufferAttribute(P,t[1]).sub(a);c.fromBufferAttribute(P,t[2]).sub(a);n.crossVectors(b,c).normalize();q.set(x,y,z).sub(a);
      const h=q.dot(n);q.addScaledVector(n,-h);const bb=b.dot(b),bc=b.dot(c),cc=c.dot(c),qb=q.dot(b),qc=q.dot(c),D=bb*cc-bc*bc||1e-12;this.on.push([i,...t.map(v=>S.map[v]),(qb*cc-qc*bc)/D,(qc*bb-qb*bc)/D,h])}}
  /** F: 화면용 점마다 더할 거리 */
  fair(F,size){const{x,skin,map}=this.S,a=V(),b=V(),c=V(),n=V();for(const[i,p,q,r,u,v,h]of this.on){a.set(x[3*p],x[3*p+1],x[3*p+2]);b.set(x[3*q],x[3*q+1],x[3*q+2]).sub(a);c.set(x[3*r],x[3*r+1],x[3*r+2]).sub(a);n.crossVectors(b,c).normalize();const k=map[i];for(let m=0;m<3;m++){const e=["x","y","z"][m];F[3*i+m]=a[e]+b[e]*u+c[e]*v+n[e]*h*size-skin[3*k+m]}}}}
