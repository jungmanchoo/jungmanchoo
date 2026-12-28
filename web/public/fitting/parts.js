// 조각으로 나눠 저장한 옷(share.py)을 합쳐 GLB로 돌려준다. 한 번 받은 조각은 다시 받지 않는다: 사이즈를 바꾸면 좌표만 새로 받는다
// 비교 화면은 아바타 세 개를 한꺼번에 띄운다. 창마다 따로 받으면 같은 몸과 사진을 세 번 받으므로, 바깥 화면에서 한 번만 받아 나눠 쓴다
const got=new Map(),stat={bytes:0,files:0};
const outer=(()=>{try{return parent.location.origin===location.origin?parent:window}catch{return window}})(),shared=outer.__fittingFiles??=new outer.Map();
/** 파일 하나를 받는다. 다른 창이 받고 있으면 기다렸다가 같은 것을 쓴다. 1분이 지나면 비워서 바깥 화면에 쌓이지 않게 한다 */
export async function once(url){const u=new URL(url,location.href).href;let r=shared.get(u);if(!r){r=outer.fetch(u);shared.set(u,r);setTimeout(()=>shared.delete(u),60000)}try{const q=await r;if(!q.ok)shared.delete(u);return q.clone()}catch(e){shared.delete(u);throw e}}
const piece=(root,h)=>{const u=root+"parts/"+h+".bin";if(!got.has(u))got.set(u,once(u).then(r=>{if(!r.ok)throw new Error("옷 조각을 받지 못했습니다: "+h);return r.arrayBuffer()}).then(b=>{stat.bytes+=b.byteLength;stat.files++;return new Uint8Array(b)}).catch(e=>{got.delete(u);throw e}));return got.get(u)};
const small=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function glb(url){const r=await fetch(url.replace(/\.glb$/,".parts"));if(!r.ok)throw new Error("옷 목록이 없습니다: "+url);const text=await r.text();stat.bytes+=text.length;stat.files++;const m=JSON.parse(text),root=url.replace(/[^/]+\/[^/]+$/,""),L=await Promise.all(m.parts.map(p=>p[0]==="="?small(p.slice(1)):piece(root,p))),out=new Uint8Array(m.size);let o=0;for(const x of L){out.set(x,o);o+=x.length}if(o!==m.size)throw new Error("옷 조각의 길이가 맞지 않습니다: "+url);return out.buffer}
export {stat};
