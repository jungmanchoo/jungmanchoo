// 조각으로 나눠 저장한 옷(share.py)을 합쳐 GLB로 돌려준다. 한 번 받은 조각은 다시 받지 않는다: 사이즈를 바꾸면 좌표만 새로 받는다
// 비교 화면은 아바타 세 개를 한꺼번에 띄운다. 창마다 따로 받으면 같은 몸과 사진을 세 번 받으므로, 바깥 화면에서 한 번만 받아 나눠 쓴다
const got=new Map(),stat={bytes:0,files:0};
const outer=(()=>{try{return parent.location.origin===location.origin?parent:window}catch{return window}})(),shared=outer.__fittingFiles??=new outer.Map();
/**
 * 파일 하나를 받는다. 다른 창이 받고 있으면 기다렸다가 같은 것을 쓴다.
 * 받은 지 30초가 지난 것은 부를 때마다 비운다. 비우는 일을 타이머에만 맡기면, 아바타 창이 먼저 닫힐 때 타이머도 사라져 바깥 화면에 계속 남는다.
 * 내용까지 다 받아 보고 돌려준다. 받다가 끊긴 것이 남으면 "다시 불러오기"를 눌러도 계속 실패한다. 실패 화면은 45초 뒤에 나오므로(avatar-view.tsx의 WAIT_MS) 그보다 먼저 비운다.
 * how는 fetch에 넘기는 설정이다. 옷 목록처럼 바뀌는 파일은 {cache:"no-cache"}를 준다.
 */
export async function once(url,how){
  const u=new URL(url,location.href).href;
  for(const[k,v]of shared)if(Date.now()-v.at>30000)shared.delete(k);
  const old=shared.get(u);let r=old;
  if(!r){r=outer.fetch(u,how);r.at=Date.now();shared.set(u,r);setTimeout(()=>{if(shared.get(u)===r)shared.delete(u)},30000)}
  try{const q=await r;if(!q.ok&&shared.get(u)===r)shared.delete(u);await q.clone().arrayBuffer();return q.clone()}
  catch(e){if(shared.get(u)===r)shared.delete(u);if(old)return once(url,how);throw e}
}
const piece=(root,h)=>{const u=root+"parts/"+h+".bin";if(!got.has(u))got.set(u,once(u).then(r=>{if(!r.ok)throw new Error("옷 조각을 받지 못했습니다: "+h);return r.arrayBuffer()}).then(b=>{stat.bytes+=b.byteLength;stat.files++;return new Uint8Array(b)}).catch(e=>{got.delete(u);throw e}));return got.get(u)};
const small=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function glb(url){const r=await once(url.replace(/\.glb$/,".parts"));if(!r.ok)throw new Error("옷 목록이 없습니다: "+url);const text=await r.text();stat.bytes+=text.length;stat.files++;const m=JSON.parse(text),root=url.replace(/[^/]+\/[^/]+$/,""),L=await Promise.all(m.parts.map(p=>p[0]==="="?small(p.slice(1)):piece(root,p))),out=new Uint8Array(m.size);let o=0;for(const x of L){out.set(x,o);o+=x.length}if(o!==m.size)throw new Error("옷 조각의 길이가 맞지 않습니다: "+url);return out.buffer}
/** 조각으로 나누지 않은 옷 파일 하나를 통째로 받는다. 바깥 화면이 받은 것을 그대로 넘기면 GLTFLoader가 파일로 알아보지 못해서, 이 창의 것으로 옮겨 담는다. */
export const whole=async url=>{const r=await once(url);if(!r.ok)throw new Error("옷 파일을 받지 못했습니다: "+url);return new Uint8Array(await r.arrayBuffer()).slice().buffer};
export {stat};
