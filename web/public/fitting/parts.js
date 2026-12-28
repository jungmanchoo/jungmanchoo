// 조각으로 나눠 저장한 옷(share.py)을 합쳐 GLB로 돌려준다. 한 번 받은 조각은 다시 받지 않는다: 사이즈를 바꾸면 좌표만 새로 받는다
const got=new Map(),stat={bytes:0,files:0};
const piece=(root,h)=>{const u=root+"parts/"+h+".bin";if(!got.has(u))got.set(u,fetch(u).then(r=>{if(!r.ok)throw new Error("옷 조각을 받지 못했습니다: "+h);return r.arrayBuffer()}).then(b=>{stat.bytes+=b.byteLength;stat.files++;return new Uint8Array(b)}).catch(e=>{got.delete(u);throw e}));return got.get(u)};
const small=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function glb(url){const r=await fetch(url.replace(/\.glb$/,".parts"));if(!r.ok)throw new Error("옷 목록이 없습니다: "+url);const text=await r.text();stat.bytes+=text.length;stat.files++;const m=JSON.parse(text),root=url.replace(/[^/]+\/[^/]+$/,""),L=await Promise.all(m.parts.map(p=>p[0]==="="?small(p.slice(1)):piece(root,p))),out=new Uint8Array(m.size);let o=0;for(const x of L){out.set(x,o);o+=x.length}if(o!==m.size)throw new Error("옷 조각의 길이가 맞지 않습니다: "+url);return out.buffer}
export {stat};
