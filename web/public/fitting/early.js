// 첫 아바타가 빨리 나오게, 화면 코드(webcam_tryon.html)를 읽는 동안 옷 목록과 주소에 적힌 옷을 미리 받기 시작한다.
// 받은 것은 once가 나눠 준다. 여기서 실패해도 화면이 같은 파일을 다시 받으므로 잘못은 화면 쪽에서 알린다
import {glb,once} from "./parts.js?v=3";
const Q=new URLSearchParams(location.search),out="/photos/3d/out/",fresh={cache:"no-cache"},get=(...a)=>once(...a).catch(()=>null);
const items=get(out+"items.json",fresh);
get(out+"comfort.json",fresh);get(out+"dress/list.json",fresh);
for(const[id,size]of[[Q.get("product"),Q.get("size")],[Q.get("other"),Q.get("os")]])if(id&&size)items.then(r=>r?.json()).then(D=>{
  const name=`${Q.get("body")}/${id}_${size}`,item=D?.items?.[name];if(!item)return;
  const u=`${out}${name}.glb`;item.parts?glb(u).catch(()=>null):get(u);
  get(`${out}feel/${name}.bin`);
}).catch(()=>null);
