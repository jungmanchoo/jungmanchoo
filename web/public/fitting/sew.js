// 옷이 만들어지는 모습: 평면에 놓인 옷본 조각이 하나씩 몸으로 날아와 붙는다
// 조각의 모양과 무늬는 상품 사진을 옷본 치수로 옮긴 그림(UV) 그대로다. 그리는 자리만 섞고 천 계산은 건드리지 않는다
import * as T from "three";
// 주소에 sew가 있으면 조각을 펼쳐 놓고, 바깥 화면이 시작하라고 할 때까지 기다린다
const WAIT=/[?&]sew\b/.test(location.search);
export const SEW={t:{value:WAIT?.001:9},go:!WAIT},LONG=3.1;
/** 옷의 점마다 평면에서의 자리(m)와 몇 번째로 날아올지를 넣는다. kind: top | low */
export function lay(mesh,geo,kind,shift){const uv=geo.attributes.uv,n=uv.count,f=new Float32Array(4*n),im=mesh.material.map?.image,asp=im?im.width/im.height:1,top=kind==="top",H=top?.62:.98,W=H*asp,x0=top?0:shift??0;
  // 이어진 조각끼리 묶어 한꺼번에 움직인다
  const id=new Int32Array(n).fill(-1),ix=geo.index.array,nb=Array.from({length:n},()=>[]);for(let i=0;i<ix.length;i+=3)for(let k=0;k<3;k++){nb[ix[i+k]].push(ix[i+(k+1)%3]);nb[ix[i+(k+1)%3]].push(ix[i+k])}let m=0;const mid=[];for(let s=0;s<n;s++){if(id[s]>=0)continue;const go=[s];id[s]=m;let X=0,c=0;while(go.length){const a=go.pop();X+=uv.getX(a);c++;for(const b of nb[a])if(id[b]<0){id[b]=m;go.push(b)}}mid.push(X/c);m++}
  const order=mid.map((x,i)=>[x,i]).sort((a,b)=>a[0]-b[0]).map(q=>q[1]),rank=[];order.forEach((q,i)=>{rank[q]=i/Math.max(1,m-1)});const s=Math.min(1,(top?2.0:1.5)/W);
  for(let i=0;i<n;i++){f[4*i]=x0+(uv.getX(i)-.5)*W*s;f[4*i+1]=(top?1.32:.62)+(.5-uv.getY(i))*H*s;f[4*i+2]=top?.42:.36;f[4*i+3]=rank[id[i]]}geo.setAttribute("flat4",new T.BufferAttribute(f,4))}
/** 치마와 원피스: 앞뒤로 접어 납작하게 놓은 모양에서 시작한다. rest: 입은 자리, uvOf: 그리는 점 -> 계산하는 점 */
export function layFlat({mesh:group,rest,uvOf}){const g=group.geometry,n=g.attributes.position.count,f=new Float32Array(4*n);for(let i=0;i<n;i++){const k=3*(uvOf?.[i]??i),x=rest[k],z=rest[k+2],r=Math.hypot(x,z),t=Math.atan2(x,z),a=Math.abs(t)<=Math.PI/2?t:Math.sign(t)*Math.PI-t;f[4*i]=a*r*.72;f[4*i+1]=.16+rest[k+1]*.72;f[4*i+2]=Math.abs(t)<=Math.PI/2?.37:.36;f[4*i+3]=.75}g.setAttribute("flat4",new T.BufferAttribute(f,4));
  group.traverse(o=>{if(!o.isMesh)return;const old=o.material.onBeforeCompile;o.material.onBeforeCompile=(s,R)=>{old?.call(o.material,s,R);hook(s)};o.material.needsUpdate=true})}
/** 정점 셰이더의 끝에 붙인다. 가까이 갈수록 옷의 제자리로 간다 */
export const HEAD="attribute vec4 flat4;uniform float sewT;\n",TAIL=`
if(sewT<${LONG.toFixed(1)}){float a=clamp((sewT-.7-flat4.w*.9)/1.3,0.,1.),e=a*a*a*(a*(a*6.-15.)+10.);vec4 fl=viewMatrix*vec4(flat4.x,flat4.y+.012*sin(sewT*2.4+flat4.w*5.),flat4.z+.18*sin(3.1416*e),1.);fl=mix(fl,mvPosition,e);gl_Position=projectionMatrix*fl;vNormal=normalize(mix((viewMatrix*vec4(0.,0.,1.,0.)).xyz,vNormal,e));if(e>.98){vec4 g=projectionMatrix*mvPosition;gl_Position=g;}}`;
export const hook=s=>{s.uniforms.sewT=SEW.t;s.vertexShader=HEAD+s.vertexShader.replace(/}\s*$/,TAIL+"\n}")};
