// 몸을 읽는 모델은 손목을 팔꿈치 쪽으로 1.7cm쯤 짧게 읽는다. 손을 읽는 모델이 본 손목으로 바로잡고, 손을 못 읽을 때는 그만큼만 손끝 쪽으로 민다
// 길이는 몸통(어깨 가운데에서 골반 가운데까지)을 1로 본 값이고, 시간은 ms다
const PUSH=.035,PART=.6,MIX=.6,FAR=.2,KEEP=350,FADE=450;
const gap=(a,b,asp)=>Math.hypot((a.x-b.x)*asp,a.y-b.y);
const trunk=(q,asp)=>Math.max(.08,Math.hypot((q[23].x+q[24].x-q[11].x-q[12].x)/2*asp,(q[23].y+q[24].y-q[11].y-q[12].y)/2));
export class Wrist{
  constructor(){this.off=[0,1].map(()=>({x:0,y:0,at:-1e9}))}
  /** side: 15(왼) 또는 16(오른), q: 손 사진을 자른 그 장면의 몸 점, hand: 손 모델이 본 손목. 너무 멀거나 다른 손에 더 가까우면 버린다 */
  saw(side,q,hand,asp,now){const p=q[side],l=trunk(q,asp),d=gap(hand,p,asp)/l;if(d>FAR||gap(hand,q[31-side],asp)/l<=d)return false;const o=this.off[side-15],x=(hand.x-p.x)*asp/l*PART,y=(hand.y-p.y)/l*PART,k=now-o.at>KEEP+FADE?1:MIX;o.x+=(x-o.x)*k;o.y+=(y-o.y)*k;o.at=now;return true}
  /** 손목 두 점만 옮긴 새 배열을 준다. 받은 값은 바꾸지 않는다 */
  fix(q,asp,now){const l=trunk(q,asp),out=q.slice();for(const s of[15,16]){const o=this.off[s-15],k=Math.min(1,Math.max(0,1-(now-o.at-KEEP)/FADE)),p=q[s],e=q[s-2],n=gap(p,e,asp),u=n>.15*l?PUSH*l*(1-k)/n:0;out[s]={...p,x:p.x+(p.x-e.x)*u+o.x*k*l/asp,y:p.y+(p.y-e.y)*u+o.y*k*l}}return out}}
