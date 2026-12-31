// 원단 숫자와 털·장면 그리기. 옷 화면(webcam_tryon.html)과 원단 만져 보기(fabric.html)가 같이 쓴다.
import * as T from "three";
import{stretchOf,giveOf}from"./stretch.js";

// stretch: 손으로 당겼을 때 늘어나는 정도(%). hand가 없는 천(바꿔 보기, 치마, 원피스)은 재지 않은 값이라 뻣뻣함을 전부터 쓰던 식으로 구한다. 상품은 stretch.js가 정하고, 여기 값은 "다른 원단으로 바꿔 보기"에만 쓴다. bend: 뻣뻣함 0~1, damp: 1/60초마다 남는 속도, gsm: 무게, fuzz: 털 길이(cm)
// air 통풍 · rough 까슬함은 0~5. 상품에 적힌 값이 없을 때 쓰는 소재별 가정값이다(실험값 아님)
export const KIND={
  denim:  {ko:"데님",        stretch:2, bend:.95,damp:.80,gsm:440,fuzz:0,  air:2,rough:2},
  suit:   {ko:"정장 원단",   stretch:4, bend:.45,damp:.88,gsm:230,fuzz:0,  air:3,rough:1},
  jersey: {ko:"면 티셔츠",   stretch:22,bend:.12,damp:.90,gsm:180,fuzz:0,  air:4,rough:1},
  sweat:  {ko:"맨투맨 원단", stretch:18,bend:.40,damp:.84,gsm:340,fuzz:0,  air:2,rough:1},
  knit:   {ko:"니트",        stretch:35,bend:.22,damp:.86,gsm:300,fuzz:.22,air:3,rough:3},
  shirting:{ko:"셔츠 원단",   stretch:5, bend:.42,damp:.86,gsm:140,fuzz:0,  air:4,rough:1},
  canvas: {ko:"작업복 원단", stretch:3, bend:.88,damp:.80,gsm:340,fuzz:0,  air:2,rough:3},
  cord:   {ko:"코듀로이",    stretch:4, bend:.72,damp:.82,gsm:330,fuzz:0,  air:2,rough:2},
  wool:   {ko:"울 재킷 원단",stretch:4, bend:.78,damp:.82,gsm:380,fuzz:0,  air:2,rough:3},
  angora: {ko:"앙골라 니트", stretch:38,bend:.15,damp:.87,gsm:300,fuzz:1.1,air:3,rough:1},
  fur:    {ko:"부츠 털(양털)",stretch:4, bend:.80,damp:.80,gsm:800,fuzz:2.2,air:1,rough:1}};

/** 비스듬히 볼 때 가장자리가 보송하게 밝아지는 정도(가정). 잔털이 있는 천일수록 크다 */
export const SOFT_EDGE={wool:.55,angora:.6,fur:.6,knit:.45,cord:.4,sweat:.25,suit:.12,jersey:.1};
/** 상의의 종류. 이름만으로 정한다 */
const TEE=/티\s*셔츠|t-?shirts?|\btee\b|맨투맨|스[웨웻]트?\s*셔츠|sweat|피케|폴로|카라티/gi,JACKET=/재킷|자켓|블레이저|블루종|코트|점퍼|jacket|blazer|blouson|coat|jumper/i,SHIRT=/셔츠|남방|shirt/i;
/** 울이라는 낱말. 겨울, 서울, 거울, 방울, 어울처럼 울이 아닌 말은 먼저 지우고 찾는다 */
const WOOL={test:cloth=>/울|순모|모\s*[:(]?\s*\d|wool|모직|캐시미어|cashmere/i.test(cloth.replace(/[겨서거어방]울|울트라|[면기]모/g,""))};
const topKind=(name,cloth)=>{const n=name.replace(TEE,""),denim=/데님|청\s*(?:재킷|자켓|셔츠|남방)|denim/i.test(n),cord=/코듀로이|corduroy|골덴/i.test(n);
  if(JACKET.test(n))return denim?"denim":cord?"cord":WOOL.test(cloth)?"wool":/정장|수트|suit/i.test(n)?"suit":"canvas";
  if(SHIRT.test(n))return denim||cord?"cord":"shirting";return"jersey"};
/** 상품에 말로 적힌 뻣뻣함을 0~1로 바꾼다(가정) */
export const BEND={부드러움:.15,보통:.4,빳빳함:.9};
/** p.fabric: 상품마다 따로 적은 {stretch, bend, gsm, from}. from이 "예시"면 시연하려고 채운 값이라 상품에 적힌 값으로 보여 주지 않는다 */
export function fabricOf(p,item){
  const t=`${p.name} ${p.note||""}`,pull=stretchOf(p);
  const k=/앙골라/.test(t)?"angora":/니트|스웨터/.test(t)?"knit":/맨투맨|스웻/.test(t)?"sweat":p.kind!=="top"&&/데님|진(?=\s|$)|청바지|부츠컷|denim|jean/i.test(t)?"denim":p.kind==="top"?topKind(p.name,t):"suit",f={...KIND[k],kind:k,known:[],hand:true};
  const own=p.fabric??{};if(own.gsm&&!item?.cloth?.gsm){f.gsm=own.gsm;if(own.from!=="예시")f.known.push("무게")}
  if(item?.cloth?.gsm){f.gsm=item.cloth.gsm;f.known.push("무게")}
  if(item?.cloth?.stretch){f.stretch=item.cloth.stretch*100;f.known.push("신축성")}
  else{f.stretch=pull.pct;f.from=pull.from}/* 쇼핑몰이 말로 적은 것을 숫자로 바꾼 값도 짐작이라 known에 넣지 않는다. 화면에 "약"이 붙는다 */
  f.give=giveOf(p,KIND[k].stretch,item?.cloth?.stretch&&item.cloth.stretch*100);
  /* 안감을 댄 옷은 더 빳빳하다(가정) */f.bend=BEND[own.bend]??Math.min(1,f.bend*Math.sqrt(f.gsm/KIND[k].gsm)*(p.kind==="top"&&/안감|lining/i.test(p.note??"")?1.15:1));return f}

// 털: 같은 옷을 조금씩 부풀려 여러 겹 겹쳐 그린다. 바깥 겹일수록 털이 성기게 남는다
export const FUR_VERT="attribute vec2 hair;varying vec2 vHair;\n",
FUR_FRAG=`varying vec2 vHair;uniform float layer;uniform float furLen;uniform vec2 comb;
float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float strand(vec2 q,float cell,float l){vec2 c=floor(q/cell),f=fract(q/cell)-.5;float r=hh(c),h=.45+.55*hh(c+7.1);vec2 o=(vec2(hh(c+1.7),hh(c+3.3))-.5)*.5;return l<h?smoothstep(.42*(1.-l/h)+.08,.0,length(f-o)):0.;}
`;
export const FUR_BODY=`{float w=max(length(dFdx(vHair)),length(dFdy(vHair)));
  vec2 q=vHair+comb*layer*layer*furLen+vec2(sin(vHair.y*1.7+vHair.x),cos(vHair.x*1.3))*.12*furLen*layer;
  float a=max(strand(q,.10,layer),strand(q+4.3,.17,layer)),soft=pow(1.-layer,1.8)*.32;a=mix(a,soft,smoothstep(.03,.12,w));
  if(a<.02)discard;diffuseColor.a=a*mix(1.,.55,layer);diffuseColor.rgb*=mix(.62,1.22,layer);}`;

// ---------- 장면: 배경과 조명 ----------
// 옷 네 벌을 상품 사진과 견주어, 원래 조명보다 사진의 색에 가까운 값으로 골랐다
const BRIGHT_LIGHT={sky:"#ffffff",ground:"#c4bdb3",sun:"#fffaf2",sunI:2.1,amb:1.7,at:[-2.2,3.2,2.8]};
export const ROOMS={
  fit:   {ko:"피팅룸",  wall:"#d9d2c6",floor:"#9b7a58",sky:"#fff6ea",ground:"#a08a74",sun:"#fff1dd",sunI:2.1,amb:1.5,at:[1.2,3.4,2.6],curtain:"#b9ab97"},
  office:{ko:"사무실",  wall:"#c9d0d6",floor:"#7c838a",sky:"#f1f6ff",ground:"#8b9298",sun:"#f2f7ff",sunI:1.7,amb:1.9,at:[0,4,1.5]},
  cafe:  {ko:"저녁 카페",wall:"#5b4334",floor:"#3a2a20",sky:"#ffc98f",ground:"#3c2a1e",sun:"#ffb46b",sunI:2.3,amb:.75,at:[2.2,2.4,1.6]},
  out:   {ko:"맑은 야외",wall:"#a9cdec",floor:"#b9b4a6",sky:"#cfe6ff",ground:"#a79f8c",sun:"#fff7e2",sunI:3.4,amb:1.5,at:[2.6,4,2.2],open:true}};
/* 사무실도 상품 사진의 색에 가까운 조명으로 비춘다 */Object.assign(ROOMS.office,BRIGHT_LIGHT);
// 상품 화면과 옷장에 끼워 넣은 아바타(guest.js가 bright를 붙인다)는 커튼과 마루 없이 밝은 무채색에 세운다. 비교 화면과 웹캠 화면은 피팅룸을 그리되 조명만 밝게 한다
if(document.documentElement.classList.contains("shop"))ROOMS.fitting={...ROOMS.fit,...BRIGHT_LIGHT};// 상품 화면과 옷장에서 배경으로 고르는 원래 피팅룸
if(document.documentElement.classList.contains("bright"))Object.assign(ROOMS.fit,document.documentElement.classList.contains("shop")?{wall:"#f1efec",floor:"#eae7e2",curtain:null,plain:true}:{},BRIGHT_LIGHT);
const tex=(w,h,f)=>{const c=document.createElement("canvas");c.width=w;c.height=h;f(c.getContext("2d"),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t};
export function makeRoom(name){const r=ROOMS[name],g=new T.Group(),flat=(geo,o)=>{const m=new T.Mesh(geo,new T.MeshBasicMaterial({fog:false,...o}));g.add(m);return m};
  const wall=tex(1024,512,(x,w,h)=>{const q=x.createLinearGradient(0,0,0,h);q.addColorStop(0,r.wall);q.addColorStop(1,"#"+new T.Color(r.wall).multiplyScalar(r.open?1.12:r.plain?.94:.8).getHexString());x.fillStyle=q;x.fillRect(0,0,w,h);
    if(r.open){x.fillStyle="#ffffff88";for(const[a,b,s]of[[180,120,60],[250,135,80],[700,90,70],[770,110,50]]){x.beginPath();x.ellipse(a,b,s,s*.3,0,0,7);x.fill()}}
    else{const l=x.createRadialGradient(w/2,60,20,w/2,120,420);l.addColorStop(0,"#ffffff66");l.addColorStop(1,"#ffffff00");x.fillStyle=l;x.fillRect(0,0,w,h);if(!r.plain){x.strokeStyle="#00000018";x.lineWidth=3;for(let i=0;i<6;i++)x.strokeRect(i*w/6+18,60,w/6-36,h-120)}}});
  const W=flat(new T.PlaneGeometry(9,4.4),{map:wall});W.position.set(0,2.2,-2.1);
  const fl=tex(1024,1024,(x,w,h)=>{x.fillStyle=r.floor;x.fillRect(0,0,w,h);if(!r.plain)for(let i=0;i<16;i++){x.fillStyle=i%2?"#00000010":"#ffffff0c";x.fillRect(i*w/16,0,w/16,h);x.fillStyle="#00000030";x.fillRect(i*w/16,0,2,h)}
    const s=x.createRadialGradient(w/2,h*.42,10,w/2,h*.42,150);s.addColorStop(0,r.plain?"#00000050":"#000000a0");s.addColorStop(.35,r.plain?"#00000024":"#00000050");s.addColorStop(1,"#00000000");x.fillStyle=s;x.fillRect(0,0,w,h)});
  const F=flat(new T.PlaneGeometry(9,6),{map:fl});F.rotation.x=-Math.PI/2;F.position.set(0,-.004,.42);
  if(r.curtain)for(const s of[-1,1]){const c=new T.PlaneGeometry(1,3.2,60,1),p=c.attributes.position,k=new Float32Array(p.count*3),col=new T.Color(r.curtain);for(let i=0;i<p.count;i++){const z=Math.sin(p.getX(i)*44);p.setZ(i,z*.05);col.clone().multiplyScalar(.72+.38*z).toArray(k,3*i)}c.setAttribute("color",new T.BufferAttribute(k,3));const m=flat(c,{vertexColors:true,side:T.DoubleSide});m.position.set(s*1.75,1.6,-1.7)}
  g.userData=r;return g}
