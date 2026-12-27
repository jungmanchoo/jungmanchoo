// 장면에 함께 나오는 사람들. 옷까지 미리 계산해 저장한 움직임(out/extra/*.bin)을 틀기만 하므로 천 계산을 하지 않는다
import * as T from "three";
const V=(x,y,z)=>new T.Vector3(x,y,z),D2=Math.PI/180;
// 장면마다 설 자리: a 할 동작, x·z 자리, r 돌아선 각도, s 시작을 늦추는 시간, who 설 사람의 순서(주인공과 이미 선 사람은 건너뛴다)
const CAST={
  tennis:[{a:"tennis",x:-4.75,z:-7.05,r:180,s:1.75,who:"pn"}],
  golf:[{a:"watch",x:-1.5,z:-.9,r:35,s:0,who:"nh"},{a:"watch",x:-2.2,z:-.35,r:55,s:1.6,who:"hn"}],
  climb:[{a:"climb",x:-1.75,z:0,r:0,s:4.2,who:"nh"}],
  guest:[{a:"couple",n:"bride",x:-1.32,z:-1.15,r:12,s:0,who:"po"},{a:"couple",n:"groom",x:-1.95,z:-1.15,r:8,s:.12,who:"qn"},{a:"guest",x:-.1,z:-1.15,r:0,s:.3,who:"honqp"},{a:"guest",x:-2.75,z:0,r:140,s:.7,who:"nohqp"},{a:"guest",x:-2.8,z:-1.15,r:140,s:1.1,who:"ohnqp"}],
  talk:[{a:"talk",x:-.85,z:0,r:0,s:3.1,who:"ponhq"},{a:"talk",x:.85,z:1.55,r:180,s:1.2,who:"hnopq"},{a:"talk",x:0,z:1.55,r:180,s:4.4,who:"nohpq"},{a:"talk",x:-.85,z:1.55,r:180,s:2.6,who:"onhpq"}]};
const files=new Map();
function read(n){if(!files.has(n))files.set(n,fetch(`/photos/3d/out/extra/${n}.bin`).then(async r=>{if(!r.ok)return null;const b=await r.arrayBuffer(),hl=new DataView(b).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,hl)));let o=4+hl;const at=h.size.map(s=>{const q=o;o+=s+(4-s%4)%4;return q}),n=h.n,im=await createImageBitmap(new Blob([new Uint8Array(b,at[5],h.size[5])],{type:"image/jpeg"})),map=new T.CanvasTexture(im);map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return{...h,ix:new Uint16Array(b,at[0],h.tri*3),uv:new Uint16Array(b,at[1],2*n),col:new Uint8Array(b,at[2],3*n),P:new Int16Array(b,at[3],3*n*h.nf),N:new Int8Array(b,at[4],3*n*h.nf),mat:new T.MeshStandardMaterial({map,vertexColors:true,roughness:.85,side:T.DoubleSide})}}).catch(()=>null));return files.get(n)}
function person(F,c){const g=new T.BufferGeometry(),n=F.n;g.setIndex(new T.BufferAttribute(F.ix,1));g.setAttribute("uv",new T.BufferAttribute(F.uv,2,true));g.setAttribute("color",new T.BufferAttribute(F.col,3,true));const p=new T.BufferAttribute(new Float32Array(3*n),3),q=new T.BufferAttribute(new Float32Array(3*n),3);p.setUsage(T.DynamicDrawUsage);q.setUsage(T.DynamicDrawUsage);g.setAttribute("position",p);g.setAttribute("normal",q);const m=new T.Mesh(g,F.mat);m.frustumCulled=false;m.position.set(c.x,0,c.z);m.rotation.y=c.r*D2;
  // 저장한 두 장면 사이를 이어 붙여 부드럽게 움직인다
  m.userData.play=t=>{const u=((t+c.s)/F.loop%1+1)%1*F.nf,a=Math.floor(u)%F.nf,b=(a+1)%F.nf,k=u-Math.floor(u),A=3*n*a,B=3*n*b,P=F.P,N=F.N,x=p.array,y=q.array,s=1/4000;for(let i=0;i<3*n;i++){x[i]=(P[A+i]+(P[B+i]-P[A+i])*k)*s;y[i]=N[A+i]+(N[B+i]-N[A+i])*k}p.needsUpdate=q.needsUpdate=true};m.userData.play(0);return m}
export class Extras{
  constructor(){this.g=new T.Group();this.key="";this.t=0}
  // 동작이나 주인공이 바뀌면 다시 세운다
  async set(act,main){const key=act+main;if(key===this.key)return;this.key=key;this.g.clear();const used=new Set([main]);for(const c of CAST[act]??[]){const w=[...c.who].find(q=>!used.has(q));if(!w)continue;used.add(w);read(`${w}_${c.n??c.a}`).then(F=>{if(F&&this.key===key)this.g.add(person(F,c))})}}
  step(dt){if(!this.g.children.length)return;this.t+=dt;for(const m of this.g.children)m.userData.play(this.t)}
}
