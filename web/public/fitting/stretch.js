// 상품 이름과 소재 글에서 손으로 끝까지 당겼을 때 늘어나는 정도(%)를 구한다. 집에 있는 옷 5벌을 줄자로 잰 값이 기준이다
// from: "상품" 쇼핑몰이 신축성을 말로 적어 둠(없음, 약간, 보통, 있음, 좋음, 많음), "잰 값" 짠 방식과 섬유가 잰 옷과 거의 같음, "비슷한 옷" 가까운 옷의 값을 빌림, "가정" 잰 적이 없음
// 잰 옷에서는 폴리우레탄이 2%여도 19%여도 똑같이 40% 늘었다. 그래서 함량에 곱하지 않고, 짠 방식(니트인지 엮은 천인지)과 2% 이상 들었는지로 나눈다
export const MEASURED={shirt:5,/* 면 100% 셔츠 */woven:40,/* 면 98, 폴리우레탄 2 바지와 나일론 81, 폴리우레탄 19 바지 */knit:50,/* 아크릴 50, 면 50 니트 */sport:60/* 폴리에스터 100% 운동복 */};
/** 겉감의 섬유만 읽는다. 안감, 배색, 주머니의 섬유는 옷이 늘어나는 정도와 상관없다 */
const outerOf=t=>(t.split("겉감")[1]??t).split(/안감|배색|주머니|벨트|충전재/)[0];
const COTTON="면|코튼|cotton",PU="폴리우레탄|스판덱스|스판|엘라스탄|엘라스틴|polyurethane|spandex|elastane|elasthan",POLY="폴리에스터|폴리에스테르|polyester",NYLON="나일론|nylon",ACRYL="아크릴|acrylic",FIBER=`${COTTON}|${PU}|${POLY}|${NYLON}|${ACRYL}|울|모|wool|레이온|rayon|린넨|마|linen`;
/** 섬유의 비율(%). "폴리우레탄 2%", "폴리우레탄(스판): 2%", "2% 폴리우레탄"을 모두 읽는다. 숫자를 먼저 적은 글인지는 맨 앞의 섬유 앞에 숫자가 있는지로 안다 */
const pct=(t,names)=>{const first=new RegExp(`^[^%]*?\\d\\s*%\\s*(?:${FIBER})`,"i").test(t)&&!new RegExp(`(?:${FIBER})[^%]*\\d\\s*%`,"i").test(t.slice(0,t.indexOf("%")+1)),num="(\\d+(?:\\.\\d+)?)";
  return+(t.match(new RegExp(first?`${num}\\s*%\\s*(?:${names})`:`(?:${names})(?:\\s*\\([^)]*\\))?\\s*:?\\s*${num}`,"i"))?.[1]??0)};
/** fabric.stretch: 상품에 따로 적힌 신축성 말. 있으면 글에서 찾은 말보다 먼저 쓴다. fabric.from이 "예시"면 시연하려고 채운 값이다 */
export function stretchOf({name="",note="",kind="",fabric}){const t=`${name} ${note}`,body=outerOf(note),pu=pct(body,PU),poly=pct(body,POLY);
  const seller=fabric?.from==="예시"?"예시":"상품",says=fabric?.stretch??t.match(/신축성\s*[:은이]?\s*(?:거의\s*)?(없|약간|보통|있음|좋음|많음)/)?.[1].replace("없","없음"),some=/약간|보통/.test(says);
  if(says==="없음")return{pct:MEASURED.shirt,from:fabric?.stretch?seller:"상품"};
  const woven=/셔츠|재킷|자켓|블라우스|코트|바람막이|윈드브레이커|패딩|점퍼|파카/.test(name.replace(/(?:티|스[웨웻]트?|피케|폴로|카라티)\s*셔츠|크로스\s*코트|테니스\s*코트/g,"")),knit=!woven&&(kind==="top"||/니트|플리스|후리스|fleece|스웨트|스웻|스웨터|sweat|저지|트레이닝/i.test(name));
  // 쇼핑몰이 적은 말이 혼용률보다 먼저다. 말은 숫자가 아니라서, 늘어난다고 하면 같은 종류의 잰 옷만큼, 약간이나 보통이면 그 절반으로 본다(가정)
  if(says){const most=knit?MEASURED.knit:MEASURED.woven;return{pct:some?most/2:most,from:fabric?.stretch?seller:"상품"}}
  // 플리스와 털은 폴리에스터 100%여도 운동복처럼 늘어난다고 볼 수 없다. 쇼핑몰마다 없음과 좋음으로 다르게 적혀 있다
  if(knit)return poly===100&&!/플리스|후리스|fleece|쉐르파|(?:^|\s)퍼(?=\s|$)|fur\b/i.test(name)?{pct:MEASURED.sport,from:/운동|스포츠|트레이닝/.test(name)?"잰 값":"비슷한 옷"}:{pct:MEASURED.knit,from:pct(body,ACRYL)>=40&&pct(body,COTTON)>=40?"잰 값":"비슷한 옷"};
  if(pu>=2)return{pct:MEASURED.woven,from:pct(body,COTTON)>=95||pct(body,NYLON)>=75&&pu>=15?"잰 값":"비슷한 옷"};
  if(pu>0)return{pct:MEASURED.woven/2,from:"가정"};
  return{pct:MEASURED.shirt,from:woven&&/면\s*100/.test(body)?"잰 값":body.match(/\d+\s*%/)?"비슷한 옷":"가정"}}
/** 앉았을 때 끼는지 볼 때, 바지가 늘어나 준다고 보는 정도(%). 손으로 끝까지 당긴 값과 입고 견딜 만하게 늘어나는 정도는 다르다. 그래서 잰 값을 쓰지 않고 전부터 쓰던 규칙을 그대로 둔다
 * base: 소재별 가정값(KIND의 stretch), own: 상품에 숫자로 적힌 신축성 */
export function giveOf({name="",note=""},base,own){const t=`${name} ${note}`,pu=+(t.match(/(?:폴리우레탄|스판|엘라스탄)\s*(\d+)/)?.[1]??0),none=/신축성\s*없음/.test(t),s=own??(none?2:pu?Math.min(48,base+pu*2):base);return own||none||s>4.5?s/2:0}
/** 천의 뻣뻣함(N/m). 손으로 끝까지 당기는 힘은 옷감 시험의 표준 힘(353N/m)의 두 배로 본다. 착용감 엔진(comfort/fabric.json)과 같은 가정이다
 * 엔진 안에서 천 조각을 그 힘으로 당겨 보니 비스듬한 실도 함께 버텨 1.4배 뻣뻣했다. 그만큼 나눠, 당겼을 때 잰 값만큼 늘어나게 맞췄다 */
export const pullOf=hand=>353*2/(hand/100)/1.4;
