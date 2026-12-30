// 가까이서 볼 때 천이 종이처럼 보이지 않게 하는 것들: 밑단과 소매 끝의 두께, 몸의 그림자
// 천 계산이 끝난 점을 읽어 따라가기만 한다. 계산에는 돌려주지 않는다
import * as T from "three";
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
/** 천의 가장자리를 고리로 잇는다. ix: 묶은 점으로 바꾼 삼각형 */
function loops(ix){const E=new Map();for(let i=0;i<ix.length;i+=3)for(let k=0;k<3;k++){const a=ix[i+k],b=ix[i+(k+1)%3];if(a===b)continue;const q=a<b?a*1e6+b:b*1e6+a;E.set(q,(E.get(q)||0)+1)}
  const nb=new Map(),all=new Map(),add=(m,a,b)=>{if(!m.has(a))m.set(a,[]);m.get(a).push(b)};for(const[q,c]of E){const a=Math.floor(q/1e6),b=q%1e6;add(all,a,b);add(all,b,a);if(c===1){add(nb,a,b);add(nb,b,a)}}
  const seen=new Set(),out=[];for(const s of nb.keys()){if(seen.has(s))continue;const L=[s];seen.add(s);for(let c=s;;){const t=nb.get(c).find(q=>!seen.has(q));if(t===undefined)break;seen.add(t);L.push(t);c=t}if(L.length>7&&nb.get(L.at(-1)).includes(s))out.push({at:L,inn:L.map(k=>all.get(k).filter(q=>!nb.has(q)))})}return out}
/** 겹쳐 그리는 순서를 옷과 같게 한다. 상의는 6cm 앞에 있는 것으로 그린다 */
function same(m,top){if(top)m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace("#include <project_vertex>","#include <project_vertex>\nvec4 fr=projectionMatrix*(mvPosition+vec4(0.,0.,.0597,0.));gl_Position.z=fr.z/fr.w*gl_Position.w;")};Object.assign(m,{polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:top?0:-1380});return m}
// 단면: [안쪽으로 들어간 거리, 겉으로 나온 거리](m). 끝을 둥글게 접어 안으로 1.4cm 넘긴다
const FOLD=[[.0006,.0003],[.0001,.0007],[-.0007,-.0002],[-.0004,-.0014],[.002,-.0024],[.014,-.0022]];
/** 끝단의 두께. color: 점마다의 색(0~1 세 개씩) */
export class Rim{
  constructor(scene,ix,color,top,keep=()=>true){this.L=loops(ix).filter(l=>keep(l.at));const R=FOLD.length;let n=0;for(const l of this.L){l.o=n;n+=l.at.length*R}const p=new Float32Array(3*n),c=new Float32Array(3*n),f=[];
    for(const l of this.L){const M=l.at.length;for(let i=0;i<M;i++)for(let r=0;r<R;r++){const j=l.o+i*R+r,k=3*l.at[i],dim=r>3?.62:r===3?.8:1;for(let q=0;q<3;q++)c[3*j+q]=color[3*(l.inn[i][0]??l.at[i])+q]*dim;if(r<R-1){const a=j,b=l.o+(i+1)%M*R+r;f.push(a,b,a+1,b,b+1,a+1)}}}
    const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(p,3));g.setAttribute("normal",new T.BufferAttribute(new Float32Array(3*n),3));g.setAttribute("color",new T.BufferAttribute(c,3));g.setIndex(f);
    this.mesh=new T.Mesh(g,same(new T.MeshStandardMaterial({vertexColors:true,roughness:.92,side:T.DoubleSide}),top));this.mesh.frustumCulled=false;scene.add(this.mesh)}
  /** x: 천의 점, nr: 겉쪽 방향(길이는 상관없다), size: 아바타의 배율, move: 상의를 어깨에 맞춰 옮긴 거리, on: 그릴 고리인지 */
  step(x,nr,size,move,on){const P=this.mesh.geometry.attributes.position.array,R=FOLD.length,d=V(),n=V(),e=V();
    for(const l of this.L){const m0=move?.(l.at[0]),hide=on&&!on(l.at[0]);for(let i=0;i<l.at.length;i++){const k=3*l.at[i];if(hide){for(let r=0;r<R;r++)P.fill(0,3*(l.o+i*R+r),3*(l.o+i*R+r)+3);continue}d.set(0,0,0);for(const q of l.inn[i]){d.x+=x[3*q];d.y+=x[3*q+1];d.z+=x[3*q+2]}const m=l.inn[i].length||1;e.set(x[k],x[k+1],x[k+2]);d.divideScalar(m).sub(e).normalize();n.set(nr[k],nr[k+1],nr[k+2]).normalize();
      for(let r=0;r<R;r++){const j=3*(l.o+i*R+r),[a,b]=FOLD[r];P[j]=e.x+(d.x*a+n.x*b)*size+(m0?.x??0);P[j+1]=e.y+(d.y*a+n.y*b)*size+(m0?.y??0);P[j+2]=e.z+(d.z*a+n.z*b)*size+(m0?.z??0)}}}
    this.mesh.geometry.attributes.position.needsUpdate=true;this.mesh.geometry.computeVertexNormals()}
  off(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose()}}
/** 점마다 옷 그림의 색을 읽는다. rep: 묶은 점 -> 그리는 점 */
export function colorsOf(mesh,rep){const im=mesh.material.map?.image,out=new Float32Array(3*rep.length).fill(.8);if(!im)return out;const W=Math.min(1024,im.width),H=Math.round(im.height*W/im.width),c=new OffscreenCanvas(W,H).getContext("2d",{willReadFrequently:true});c.drawImage(im,0,0,W,H);const d=c.getImageData(0,0,W,H).data,uv=mesh.geometry.attributes.uv,q=new T.Color();
  rep.forEach((i,k)=>{const x=Math.min(W-1,Math.max(0,Math.round(uv.getX(i)*W))),y=Math.min(H-1,Math.max(0,Math.round(uv.getY(i)*H))),j=4*(y*W+x);q.setRGB(d[j]/255,d[j+1]/255,d[j+2]/255,T.SRGBColorSpace);out.set([q.r,q.g,q.b],3*k)});return out}
/** 몸의 그림자. 옷 속에 있는 팔과 몸통은 그림자를 만들지 않는다. 그러지 않으면 소매 안의 팔이 소매 겉에 그림자로 비친다 */
export function bodyShadow(cuffT,neck,doll){const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});m.onBeforeCompile=s=>{s.uniforms.cuffT=cuffT;s.uniforms.neckY=neck;s.uniforms.doll=doll;s.vertexShader="uniform vec4 doll;attribute vec3 dollP;attribute float ht;attribute float aw;varying float vHt;varying float vAw;varying float vRy;\n"+s.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nif(doll.a>.5)transformed+=dollP;vHt=ht;vAw=aw;vRy=position.y;");
  s.fragmentShader="uniform vec2 cuffT;uniform float neckY;varying float vHt;varying float vAw;varying float vRy;\n"+s.fragmentShader.replace("void main() {","void main() {\nif(cuffT.x>-8.){if(vHt>.98?vHt-1.<cuffT.x+.01:vHt<-.98?-vHt-1.<cuffT.y+.01:vRy<neckY)discard;}")};return m}
