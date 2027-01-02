// 운동 동작: 발을 바닥에 붙여 두고 골반, 가슴, 손이 지나갈 자리를 시각마다 적는다. 무릎과 팔꿈치는 길이에 맞춰 구한다
import * as T from "three";
const V=(x,y,z)=>new T.Vector3(x,y,z),R=Math.PI/180;
// t 초, p 골반이 움직인 거리(m), h 골반이 도는 각, c 가슴이 도는 각(왼쪽이 +), b 앞으로 숙인 각, k 고개, r·l 오른손·왼손 자리(골반 높이가 0), d 채가 뻗는 방향
const golf={foot:.25,loop:5.0,tool:"club",keys:[
 {t:0,p:[0,-.05,-.06],h:0,c:0,b:30,k:0,r:[.02,-.11,.42],l:[.04,-.05,.41],d:[0,-.86,.52]},{t:.8,p:[0,-.05,-.06],h:0,c:0,b:30,k:0,r:[.02,-.11,.42],l:[.04,-.05,.41],d:[0,-.86,.52]},
 {t:1.2,p:[-.03,-.05,-.06],h:-20,c:-50,b:29,k:0,r:[-.42,.02,.30],l:[-.38,.08,.32],d:[-.5,.85,.05]},{t:1.65,p:[-.05,-.05,-.06],h:-42,c:-92,b:28,k:-8,r:[-.30,.60,.04],l:[-.27,.60,.10],d:[.85,.2,-.45]},{t:1.8,p:[-.04,-.06,-.06],h:-40,c:-92,b:28,k:-8,r:[-.30,.60,.04],l:[-.27,.60,.10],d:[.85,.2,-.45]},
 {t:2.0,p:[.03,-.07,-.05],h:0,c:-45,b:30,k:-4,r:[-.38,.04,.30],l:[-.33,.09,.33],d:[-.75,.6,-.2]},{t:2.12,p:[.06,-.05,-.04],h:35,c:8,b:30,k:0,r:[.04,-.10,.41],l:[.07,-.04,.40],d:[-.05,-.86,.5]},
 {t:2.28,p:[.09,-.03,-.02],h:55,c:55,b:24,k:20,r:[.44,.08,.30],l:[.42,.03,.26],d:[.6,.75,.1]},{t:2.7,p:[.12,-.01,0],h:85,c:115,b:4,k:75,r:[.12,.64,-.22],l:[.06,.62,-.27],d:[-.60,-.35,.72]},{t:3.6,p:[.12,-.01,0],h:85,c:115,b:4,k:75,r:[.12,.64,-.22],l:[.06,.62,-.27],d:[-.60,-.35,.72]},
 {t:4.05,p:[.07,-.03,-.03],h:42,c:58,b:18,k:35,r:[.40,.28,.26],l:[.40,.26,.20],d:[.35,.9,.1]},{t:4.7,p:[0,-.05,-.06],h:0,c:0,b:30,k:0,r:[.02,-.11,.42],l:[.04,-.05,.41],d:[0,-.86,.52]}]};
const tennis={foot:.31,loop:3.5,tool:"racket",keys:[
 {t:0,p:[0,-.09,-.04],h:0,c:0,b:20,k:0,r:[-.05,.18,.42],l:[.08,.26,.44],d:[.15,.72,.68]},{t:.45,p:[0,-.09,-.04],h:0,c:0,b:20,k:0,r:[-.05,.18,.42],l:[.08,.26,.44],d:[.15,.72,.68]},
 {t:1.0,p:[-.08,-.11,-.04],h:-45,c:-88,b:12,k:0,r:[-.56,.36,-.10],l:[-.16,.36,.58],d:[-.35,.82,-.45]},{t:1.25,p:[-.05,-.12,-.03],h:-22,c:-58,b:13,k:0,r:[-.56,.0,.0],l:[-.05,.36,.55],d:[-.62,-.35,-.7]},
 {t:1.42,p:[.03,-.09,0],h:15,c:2,b:12,k:0,r:[-.44,.12,.46],l:[.26,.34,.30],d:[-.88,.05,.32]},{t:1.6,p:[.07,-.06,.02],h:36,c:42,b:10,k:0,r:[.02,.40,.56],l:[.34,.28,.22],d:[-.15,.62,.77]},
 {t:1.95,p:[.09,-.05,.02],h:48,c:78,b:7,k:10,r:[.27,.60,.12],l:[.36,.12,.10],d:[.35,.05,-.93]},{t:2.35,p:[.09,-.05,.02],h:48,c:78,b:7,k:10,r:[.27,.60,.12],l:[.36,.12,.10],d:[.35,.05,-.93]},
 {t:3.1,p:[0,-.09,-.04],h:0,c:0,b:20,k:0,r:[-.05,.18,.42],l:[.08,.26,.44],d:[.15,.72,.68]}]};
const up={p:[0,0,0],h:0,c:0,b:2,k:0,r:[-.24,-.02,.06],l:[.24,-.02,.06],d:[0,1,0]},low={p:[0,-.43,-.24],h:0,c:0,b:38,k:0,r:[-.15,-.02,.60],l:[.15,-.02,.60],d:[0,1,0]};
const squat={foot:.2,loop:3.4,out:.35,keys:[{t:0,...up},{t:.4,...up},{t:1.4,...low},{t:1.9,...low},{t:2.8,...up}]};
// 암벽등반: 벽을 보고 밧줄을 두 손으로 번갈아 잡으며 오르내린다. fl·fr 은 왼발·오른발이 디딘 자리(바닥에서의 높이와 벽까지의 거리)
export const WALL=.58,ROPE=.24;
const G=(t,y,l,r,fl,fr,zl=.40,zr=.40)=>({t,p:[0,y,0],h:0,c:0,b:-9,k:0,l:[.025,l,ROPE],r:[-.025,r,ROPE],fl:[.2,fl,zl],fr:[-.2,fr,zr],d:[0,1,0]});
const climb={foot:.2,loop:9.6,yaw:180,out:.45,wall:true,keys:[G(0,.20,.78,.94,.36,.30),G(.5,.20,.78,.94,.36,.30),G(1.1,.24,1.16,.94,.36,.30),G(1.5,.28,1.16,.94,.36,.46,.40,.26),G(1.9,.34,1.16,.94,.36,.62),G(2.5,.40,1.16,1.34,.36,.62),G(2.9,.45,1.16,1.34,.60,.62,.26,.40),G(3.3,.50,1.16,1.34,.80,.62),G(3.9,.56,1.50,1.34,.80,.66),G(4.7,.56,1.50,1.34,.80,.66),
 G(5.3,.52,1.16,1.34,.80,.66),G(5.8,.46,1.16,1.34,.60,.62,.26,.40),G(6.2,.40,1.16,1.34,.36,.62),G(6.9,.36,1.16,.94,.36,.62),G(7.3,.30,1.16,.94,.36,.46,.40,.26),G(7.7,.26,1.16,.94,.36,.30),G(8.4,.20,.78,.94,.36,.30),G(9.6,.20,.78,.94,.36,.30)]};
// 하객: 신랑신부 쪽으로 비스듬히 서서 박수를 친다
const C=(t,g,y=.30)=>({t,p:[.01*Math.sin(t*2.6),0,0],h:0,c:4*Math.sin(t*2.6),b:3,k:0,r:[-.045-g,y,.31],l:[.045+g,y+.02,.31],d:[0,1,0]});
const guest={foot:.11,loop:2.4,yaw:-70,keys:Array.from({length:13},(_,i)=>C(i*.2,i%2?.015:.13,.30+.03*Math.sin(i*1.05)))};
// 신랑신부 인사: 두 손을 앞에 모으고 서 있다가 함께 허리를 숙인다
const N=(t,b,z=0)=>({t,p:[0,0,-z],h:0,c:0,b,k:0,r:[-.035,.02-b*.0045,.21+b*.004],l:[.035,.03-b*.0045,.23+b*.004],d:[0,1,0]});
const couple={foot:.09,loop:5,keys:[N(0,2),N(1.4,2),N(2.2,34,.05),N(2.9,34,.05),N(3.8,2),N(5,2)]};
// 면접: 의자에 앉아 무릎에 손을 얹고, 말할 때 한 손을 든다
const T_=(t,b,r,l,c=0,k=0)=>({t,p:[0,-.44,-.40],h:0,c,b,k,r,l,d:[0,1,0]}),kr=[-.13,-.30,-.02],kl=[.13,-.30,-.02];
const talk={foot:.12,loop:6,keys:[T_(0,4,kr,kl),T_(.7,4,kr,kl),T_(1.3,8,[-.20,-.02,.02],kl,3,4),T_(1.8,9,[-.27,.04,.06],kl,5,5),T_(2.3,8,[-.18,.00,.04],kl,2,2),T_(3.0,4,kr,kl),T_(3.8,8,[-.17,-.04,.04],[.17,-.04,.04],0,-4),T_(4.4,8,[-.24,.00,.06],[.24,.00,.06],0,-4),T_(5.2,4,kr,kl),T_(6,4,kr,kl)]};
// 옆에서 보기: 손을 앞에 모으고 천천히 무게를 옮긴다
const watch={foot:.13,loop:4,keys:[0,1,2,3,4].map(i=>{const q=[0,1,0,-1,0][i];return{t:i,p:[.018*q,0,0],h:3*q,c:5*q,b:2,k:3*q,r:[-.035,.02,.22],l:[.035,.03,.24],d:[0,1,0]}})};
// 물속 자유형: 몸을 엎드려 눕히고, 두 팔을 번갈아 앞으로 뻗어 물을 배 아래로 당기고, 발은 위아래로 가볍게 찬다. 몸통은 당기는 팔 쪽으로 기운다
export const SWIM={yaw:66,b:82,loop:2.4,up:.24};
const swim=(()=>{const B=SWIM.b*R,cs=Math.cos(B),sn=Math.sin(B),W=(x,y,z)=>[x,y*cs-z*sn,y*sn+z*cs],n=24;/* 몸 기준(머리 쪽 y, 배 쪽 z)을 세계 자리로 */
  const arm=(g,q)=>{const s=Math.sin(q),c=Math.cos(q);return W(g*(.17+(s<0?.13:.02)*Math.abs(s)),.50+.60*c-(s<0?.10:0)*Math.abs(s),s>0?.46*s:.26*s)},leg=(g,q)=>{const z=.10*Math.sin(q),v=W(g*.09,-.93,z);return[v[0],v[1]+.86+SWIM.up,v[2]-.12]};
  return{foot:.09,loop:SWIM.loop,out:.05,yaw:SWIM.yaw,prone:1,keys:Array.from({length:n+1},(_,i)=>{const a=i/n*2*Math.PI,r=-24*Math.sin(a);return{t:i*SWIM.loop/n,p:[0,SWIM.up+.02*Math.sin(2*a),-.12],h:r*.7,c:r,b:SWIM.b,k:r*.2,l:arm(1,a),r:arm(-1,a+Math.PI),fl:leg(1,a*3),fr:leg(-1,a*3+Math.PI),d:[0,1,0]}})}})();
// 산 오르기: 돌계단 한 칸(앞으로 RUN, 위로 RISE)씩 두 발을 번갈아 딛는다. 몸은 제자리에 있고 디딘 돌이 뒤로 내려가므로, 디딘 발도 돌과 똑같은 빠르기로 내려간다
export const TRAIL={run:.40,rise:.14,loop:2.0,z0:.27,yaw:62};
const hike={foot:.11,loop:TRAIL.loop,yaw:TRAIL.yaw,out:.12,keys:Array.from({length:41},(_,i)=>{const t=i/40,{run,rise,z0}=TRAIL,k=rise/run,on=.62,zb=z0-2*run*on,step=q=>{q=(q%1+1)%1;if(q<=on){const z=z0-2*run*q;return[z*k,z]}const u=(q-on)/(1-on),e=u*u*(3-2*u),f=Math.min(1,u/.62),g=f*f*(3-2*f);return[zb*k+(z0-zb)*k*g+.13*Math.sin(Math.PI*u)**1.2,zb+(z0-zb)*e]},l=step(t),r=step(t+.5),a=2*Math.PI*t,s=Math.sin(a+.5);
  return{t:t*TRAIL.loop,p:[.022*Math.cos(a-.9),-.085+.018*Math.cos(2*a-2.6),.03],h:5*Math.cos(a),c:-7*Math.cos(a),b:15,k:0,r:[-.25,.06+.05*Math.max(0,Math.cos(a)),.20+.17*Math.cos(a)],l:[.25,.06+.05*Math.max(0,-Math.cos(a)),.20-.17*Math.cos(a)],fl:[.10,...l],fr:[-.10,...r],d:[0,1,0]}})};
tennis.yaw=-146;
export const SPORT={squat,golf,tennis,climb,hike,swim,guest,couple,talk,watch};
// 시각 사이를 부드럽게 잇는다. 멈춘 곳을 지나쳐 출렁이지 않는다
function curve(K,t,get){const n=K.length;if(t>=K[n-1].t)return get(K[n-1]);let i=0;while(i<n-2&&t>=K[i+1].t)i++;const s=q=>q<0||q>n-2?0:(get(K[q+1])-get(K[q]))/(K[q+1].t-K[q].t),m=q=>{const a=s(q-1),b=s(q);return a*b<=0?0:2*a*b/(a+b)},H=K[i+1].t-K[i].t,u=(t-K[i].t)/H,a=get(K[i]),b=get(K[i+1]),u2=u*u,u3=u2*u;return(2*u3-3*u2+1)*a+(u3-2*u2+u)*H*m(i)+(3*u2-2*u3)*b+(u3-u2)*H*m(i+1)}
const v3=(K,t,k)=>V(...[0,1,2].map(i=>curve(K,t,q=>q[k][i])));
function joint(a,to,l1,l2,pole){const d=to.clone().sub(a),L=Math.min(l1+l2-.004,Math.max(Math.abs(l1-l2)+.02,d.length()));d.normalize();const x=(l1*l1-l2*l2+L*L)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-x*x)),n=pole.clone().addScaledVector(d,-pole.dot(d)).normalize();return[a.clone().addScaledVector(d,x).addScaledVector(n,h),a.clone().addScaledVector(d,L)]}
export function sportPose(act,time,A){const S=SPORT[act],K=S.keys,t=time%S.loop,L=A.limbs,s=(A.hip.y)/.93,one=k=>curve(K,t,q=>q[k])*R,P=v3(K,t,"p").multiplyScalar(s),h=one("h"),c=one("c"),b=one("b");
  const lean=new T.Quaternion().setFromAxisAngle(V(1,0,0),b),Q=lean.clone().multiply(new T.Quaternion().setFromAxisAngle(V(0,1,0),h)),C=lean.clone().multiply(new T.Quaternion().setFromAxisAngle(V(0,1,0),c)),o=[];for(let i=0;i<33;i++)o[i]={x:0,y:0,z:0,visibility:1};const set=(i,v)=>o[i]={x:v.x,y:-v.y,z:-v.z,visibility:1};
  const rel=l=>l.home.clone().sub(A.hip),ends=[];
  for(const[th,sh,hi,kn,an,g]of[[0,2,23,25,27,1],[1,3,24,26,28,-1]]){const a=P.clone().add(rel(L[th]).applyQuaternion(Q)),at=K[0].fl?v3(K,t,g>0?"fl":"fr").multiplyScalar(s):V(g*S.foot*s,0,0),foot=V(at.x,L[sh].home.y+L[sh].rest.y*L[sh].len-A.hip.y+at.y,at.z),turn=h*.5,pole=V(Math.sin(turn)+g*(S.out??.18),0,Math.cos(turn));if(S.prone)pole.applyQuaternion(lean);const[k,e]=joint(a,foot,L[th].len,L[sh].len,pole);set(hi,a);set(kn,k);set(an,e)}
  for(const[ua,fa,so,el,wr,g,key]of[[4,6,11,13,15,1,"l"],[5,7,12,14,16,-1,"r"]]){const r=rel(L[ua]),a=P.clone().add(r.clone().applyQuaternion(C)),to=v3(K,t,key).multiplyScalar(s),[e,w]=joint(a,to,L[ua].len,L[fa].len,V(g*.35,-1,-.25).applyQuaternion(C)),flat=P.clone().add(V(r.x,r.y,0).applyQuaternion(Q)),m=flat.clone().sub(a);set(so,flat);set(el,e.clone().add(m));set(wr,w.clone().add(m));ends.push(w)}
  o.toe=S.keys===talk.keys||S===guest||S===couple||S===watch?[.12,-.12]:[S.out?.3:h>0?Math.min(.5,h*.35)+.15:.15,S.out?-.3:h>0?Math.min(1.1,h*.75)-.1:-.1];o.bob=P.y;o.go=P.z;o.side=P.x;if(S.yaw){const y=S.yaw*R,cs=Math.cos(y),sn=Math.sin(y);for(const q of o){const x=q.x,z=-q.z;q.x=x*cs+z*sn;q.z=-(z*cs-x*sn)}o.go=P.z*cs-P.x*sn;o.side=P.x*cs+P.z*sn;o.toe=o.toe.map(v=>v+y)}if(S.prone)o.dip=[0,1].map(i=>b+.75+.18*Math.sin(t/S.loop*6*Math.PI+i*Math.PI));o.twist=c-h;o.look=one("k")-c;o.grip=!!S.wall;o.tool=S.tool&&{kind:S.tool,at:ends[1].clone().add(S.tool==="club"?ends[0]:ends[1]).multiplyScalar(.5).add(A.hip),dir:v3(K,t,"d").normalize().applyAxisAngle(V(0,1,0),(S.yaw??0)*R)};return o}
// 등뼈를 나눠 비틀고, 고개는 보던 곳을 보게 한다
export function twistBody(A,lm){const b=A.spine??=[["spine04","spine03","spine02","spine01"],["neck01","neck02","neck03"]].map(l=>l.map(n=>A.body.skeleton.bones.find(q=>q.name.replace(/\W/g,"")===n)).filter(Boolean).map(q=>({q,rest:q.quaternion.clone()})));
  const want=[lm?.twist??0,lm?.look??0];if(!A.bent&&!lm?.tool&&!want[0]&&!want[1]&&lm?.twist===undefined)return null;A.bent=lm?.twist!==undefined;const ax=V(0,1,0).applyQuaternion(A.root.quaternion);
  b.forEach((l,i)=>{for(const{q,rest}of l){q.quaternion.copy(rest);q.updateMatrixWorld(true);if(!want[i])continue;const w=q.getWorldQuaternion(new T.Quaternion()).premultiply(new T.Quaternion().setFromAxisAngle(ax,want[i]/l.length));q.quaternion.copy(q.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(w));q.updateMatrixWorld(true)}});
  return new T.Quaternion().setFromAxisAngle(ax,want[0])}
// 웹캠: 골반에서 가슴까지의 회전 S를 허리 뼈에 나눠 준다. 카메라는 허리를 읽지 못하므로 어깨선과 골반선의 차이로 얻은 값이다
export function curlSpine(A,S){const b=A.curl??=["spine05","spine04","spine03","spine02","spine01"].map(n=>A.body.skeleton.bones.find(q=>q.name.replace(/\W/g,"")===n)).filter(Boolean).map(q=>({q,rest:q.quaternion.clone()}));
  if(!S){if(A.curled){for(const{q,rest}of b)q.quaternion.copy(rest);b[0]?.q.updateMatrixWorld(true);A.curled=false}return null}
  A.curled=true;const part=new T.Quaternion().slerp(S,1/b.length);for(const{q,rest}of b)q.quaternion.copy(rest);b[0].q.updateMatrixWorld(true);
  for(const{q}of b){const w=q.getWorldQuaternion(new T.Quaternion()).premultiply(part);q.quaternion.copy(q.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(w));q.updateMatrixWorld(true)}return S.clone()}
// 웹캠: 뒤꿈치와 발끝으로 발의 방향을 정한다. 바닥에 닿은 발은 평평하게 두고 발끝이 향한 쪽으로만 돌린다
export function camFeet(A,lm,ok,dt){const F=A.hands_?.foot;if(!F?.length)return;if(!lm){if(A.feetOn){for(const f of F){f.b.quaternion.copy(f.rest);f.cq=null}A.feetOn=false}return}A.feetOn=true;const Q=A.root.quaternion,P=i=>V(lm[i].x,-lm[i].y,-lm[i].z),low=Math.min(P(27).y,P(28).y),fw=V(0,0,1).applyQuaternion(Q).setY(0).normalize();
  F.forEach((f,i)=>{const seen=ok(27+i)&&ok(29+i)&&ok(31+i);let w;if(seen){const d=P(31+i).sub(P(29+i)),up=T.MathUtils.smoothstep(P(27+i).y-low,.05,.16),flat=V(d.x,0,d.z);let yaw=flat.lengthSq()>1e-5?Math.atan2(fw.clone().cross(flat).y,fw.dot(flat)):0;yaw=T.MathUtils.clamp(yaw,-.9,.9)*.7;const pitch=T.MathUtils.clamp(Math.asin(T.MathUtils.clamp(d.y/(d.length()||1),-1,1))+.12,-.9,.45)*up,face=fw.clone().applyAxisAngle(V(0,1,0),yaw),side=V(0,1,0).cross(face).normalize(),z=face.clone().applyAxisAngle(side,-pitch),y=z.clone().cross(side).normalize();w=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(side,y,z)).multiply(f.q)}
    const pq=f.b.parent.getWorldQuaternion(new T.Quaternion()).invert();let l=seen?pq.multiply(w):f.rest.clone();const a=f.rest.angleTo(l);if(a>1)l=f.rest.clone().slerp(l,1/a);f.cq=f.cq?f.cq.slerp(l,1-Math.exp(-dt*12)):l;f.b.quaternion.copy(f.cq);f.b.updateMatrixWorld(true)})}
// 채: 손을 따라간다. 모양만 있고 옷과 부딪히지 않는다
export function makeTools(){const g=new T.Group(),mat=(c,m=.3,r=.4)=>new T.MeshStandardMaterial({color:c,metalness:m,roughness:r}),rod=(r0,r1,l,y,m)=>{const q=new T.Mesh(new T.CylinderGeometry(r1,r0,l,10),m);q.position.y=y+l/2;return q},club=new T.Group(),racket=new T.Group();
  club.add(rod(.013,.012,.26,-.12,mat(0x222428,0,.9)),rod(.006,.005,.72,.14,mat(0xc9ccd2,.8,.25)));const head=new T.Mesh(new T.SphereGeometry(.05,20,14),mat(0x2a2d33,.5,.3));head.scale.set(1,.62,.85);head.position.set(.035,.87,0);club.add(head);
  racket.add(rod(.016,.016,.2,-.06,mat(0x1d1f24,0,.9)),rod(.012,.012,.14,.14,mat(0xd8422f)));const hoop=new T.Mesh(new T.TorusGeometry(.125,.009,8,40),mat(0xd8422f));hoop.scale.y=1.28;hoop.position.y=.44;racket.add(hoop);const net=[];for(let i=-6;i<=6;i++){const u=i/7,w=Math.sqrt(1-u*u);net.push(u*.125,.44-.16*w,0,u*.125,.44+.16*w,0,-.125*w,.44+u*.16,0,.125*w,.44+u*.16,0)}racket.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(net,3)),new T.LineBasicMaterial({color:0xf2f2ea})));
  g.add(club,racket);g.userData={club,racket};g.visible=false;return g}
export function holdTool(g,A,lm,on){const t=on&&lm?.tool;g.visible=!!t;if(!t)return;for(const k of["club","racket"])g.userData[k].visible=k===t.kind;const p=n=>{const l=A.limbs[n];return l.bone.getWorldPosition(V()).addScaledVector(l.cur,l.len*A.scale*l.s+.05)},r=p(7);if(t.kind==="club")r.add(p(6)).multiplyScalar(.5);g.position.copy(r);const y=t.dir,x=V(0,0,1).cross(y);if(x.lengthSq()<1e-4)x.set(1,0,0);x.normalize();g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)))}
// 발바닥은 바닥에 붙이고, 채를 쥔 손은 오므린다
const clean=n=>n.replace(/\W/g,"");
export function footHand(A,lm){const B=A.body.skeleton,b=B.bones,H=A.hands_??=(()=>{const o={foot:[],fing:[]},inv=n=>{const i=b.findIndex(q=>clean(q.name)===n);return i<0?null:{b:b[i],m:B.boneInverses[i].clone().invert(),rest:b[i].quaternion.clone()}};
    for(const s of["L","R"]){const f=inv("foot"+s);if(f)o.foot.push({...f,q:new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(f.m))});const at=n=>{const q=inv(n);return q&&V().setFromMatrixPosition(q.m)},a2=at("finger21"+s),a5=at("finger51"+s),tip=at("finger13"+s),mid=at("finger22"+s);if(!a2||!a5||!tip||!mid)continue;const ax=a5.clone().sub(a2).normalize(),d=mid.clone().sub(a2).normalize();if(ax.clone().cross(d).dot(tip.clone().sub(a2))<0)ax.negate();
      for(let f=2;f<=5;f++)for(let j=1;j<=3;j++){const q=inv(`finger${f}${j}${s}`);if(!q)continue;const l=ax.clone().applyQuaternion(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(q.m)).invert());o.fing.push({b:q.b,rest:q.rest,to:q.rest.clone().multiply(new T.Quaternion().setFromAxisAngle(l,[0,62,78,45][j]*R)),s,f,j,l})}
      for(let j=2;j<=3;j++){const q=inv(`finger1${j}${s}`);if(q){const l=ax.clone().applyQuaternion(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(q.m)).invert());o.fing.push({b:q.b,rest:q.rest,to:q.rest.clone().multiply(new T.Quaternion().setFromAxisAngle(l,28*R)),s,f:1,j,l})}}}return o})();
  const k=lm?.tool?.kind,on=lm?.twist!==undefined;for(const f of H.fing)f.b.quaternion.copy(k==="club"||lm?.grip||(k==="racket"&&f.s==="R")?f.to:f.rest);
  H.foot.forEach(({b,rest,q},i)=>{if(!on){if(H.was)b.quaternion.copy(rest);return}const w=new T.Quaternion().setFromAxisAngle(V(0,1,0),(lm.toe?.[i]??0)).multiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),lm.dip?.[i]??0)).multiply(q);b.quaternion.copy(b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(w));b.updateMatrixWorld(true)});H.was=on}

// 웹캠에서 읽은 손(점 21개)으로 손목을 돌리고 손가락을 굽힌다. m: 왼손, 오른손의 실제 크기 좌표(없으면 null). 못 읽으면 편한 손으로 천천히 돌아간다
const HP={1:[1,2,3,4],2:[5,6,7,8],3:[9,10,11,12],4:[13,14,15,16],5:[17,18,19,20]};
const palm=(w,i,k)=>{const y=i.clone().add(k).multiplyScalar(.5).sub(w).normalize(),x=i.clone().sub(k);x.addScaledVector(y,-x.dot(y)).normalize();return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)))};
// 손목은 아래팔을 기준으로 돌린다. 손 사진과 아바타의 팔은 때가 달라서, 손의 방향을 그대로 쓰면 팔이 빨리 움직일 때 손만 뒤처져 꺾인다.
// 손바닥이 뒤집히는 회전은 사람처럼 아래팔 전체가 나눠 돌고, 손목은 사람이 굽힐 수 있는 만큼만 굽힌다
const FLEX=65*R,SIDE=25*R,ROLL=210*R;
export function camHands(A,m,dt,arm){const H=A.hands_;if(!H)return;const B=A.body.skeleton,W=H.wr??=["L","R"].map((s,n)=>{const g=n=>B.bones.findIndex(q=>clean(q.name)===n),i=g("wrist"+s),P=n=>{const k=g(n);return k<0?null:V().setFromMatrixPosition(B.boneInverses[k].clone().invert())};if(i<0||!P("finger21"+s)||!P("finger51"+s))return null;
    const w=P("wrist"+s),bend={};for(let f=1;f<=5;f++){const c=[f>1?w:P("finger11"+s),P(`finger${f}${f>1?1:2}${s}`),P(`finger${f}${f>1?2:3}${s}`),f>1?P(`finger${f}3${s}`):null];const a=(p,q,r)=>p&&q&&r?q.clone().sub(p).angleTo(r.clone().sub(q)):0;bend[f]=f>1?[0,a(c[0],c[1],c[2]),a(c[1],c[2],c[3]),a(c[1],c[2],c[3])]:[0,0,a(c[0],c[1],c[2]),0]}
    const l=A.limbs[6+n],low=B.bones[g("lowerarm02"+s)]??null,bq=k=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(B.boneInverses[k].clone().invert())),pq=bq(B.bones.indexOf(B.bones[i].parent));
    return{s,b:B.bones[i],rest:B.bones[i].quaternion.clone(),low,lowRest:low?.quaternion.clone(),ax:l.rest.clone().normalize(),lowQ:low?bq(g("lowerarm02"+s)):null,pq,palm0:palm(w,P("finger21"+s),P("finger51"+s)),bend,k:0,q:null,roll:0,c:{},n:0,odd:0,m:null}});
  W.forEach((h,n)=>{if(!h)return;const p=m?.[n];h.k+=((p?1:0)-h.k)*(1-Math.exp(-dt*(p?9:4)));if(h.k<.01){if(h.n){h.b.quaternion.copy(h.rest);h.low?.quaternion.copy(h.lowRest);h.n=0;h.q=null;h.m=null;h.to=null}return}h.n=1;
    if(p){const v=p.map(q=>V(q.x,-q.y,-q.z));if(p!==h.m){h.m=p;const f=arm?.[n];if(f){
        // 처음 자세(팔을 내린 몸)에서 본 손의 회전: 아래팔이 지금 방향으로 간 회전을 빼고 남은 것
        const d=f.clone().invert().multiply(palm(v[0],v[5],v[17])).multiply(h.palm0.clone().invert());if(d.w<0)d.set(-d.x,-d.y,-d.z,-d.w);
        const a=h.ax,t=d.x*a.x+d.y*a.y+d.z*a.z,tw=new T.Quaternion(a.x*t,a.y*t,a.z*t,d.w);if(tw.lengthSq()<1e-6)tw.identity();tw.normalize();const roll=2*Math.atan2(t,d.w),sw=d.clone().multiply(tw.clone().invert());if(sw.w<0)sw.set(-sw.x,-sw.y,-sw.z,-sw.w);
        // 굽힘은 손바닥 폭을 축으로, 옆으로 꺾임은 손바닥에 수직인 축으로 나눠 각각 막는다
        const S=2*Math.acos(Math.min(1,sw.w)),r=Math.sin(S/2)>1e-4?V(sw.x,sw.y,sw.z).multiplyScalar(S/Math.sin(S/2)):V(),xw=V(1,0,0).applyQuaternion(h.palm0).applyQuaternion(tw).addScaledVector(a,0);xw.addScaledVector(a,-xw.dot(a)).normalize();const zw=a.clone().cross(xw),fl=r.dot(xw),sd=r.dot(zw),e=Math.hypot(fl/FLEX,sd/SIDE);
        // 사람 손목으로 될 수 없는 모양이면 잘못 읽은 것이다. 세 번 이어질 때만 막은 값으로 따라간다
        const wrong=e>1.6;if(!wrong||++h.odd>2){if(!wrong)h.odd=0;const q=1/Math.max(1,e);
          // 반 바퀴 근처에서는 읽은 각도가 +180도와 -180도를 오간다. 지금 손목 각도와 가까운 쪽으로 읽어야 손이 반대로 돌지 않는다. 그 값이 ROLL을 넘으면 읽은 각도를 그대로 쓴다. 막아 두면 돌아간 채 멈춘다
          const near=roll+2*Math.PI*Math.round(((h.q?.roll??0)-roll)/(2*Math.PI));h.to={fl:fl*q,sd:sd*q,roll:Math.abs(near)>ROLL?roll:near};h.xw=V(1,0,0).applyQuaternion(h.palm0);h.xw.addScaledVector(a,-h.xw.dot(a)).normalize()}}
        for(let f=1;f<=5;f++){const I=HP[f],a=(x,y,z)=>v[y].clone().sub(v[x]).angleTo(v[z].clone().sub(v[y])),g=f>1?[0,a(0,I[0],I[1]),a(I[0],I[1],I[2]),a(I[1],I[2],I[3])]:[0,0,a(1,2,3),a(2,3,4)];h.t??={};h.t[f]=g.map((x,j)=>T.MathUtils.clamp(x-h.bend[f][j],-.15,1.75))}}
      const e=1-Math.exp(-dt*9);if(h.to){h.q??={fl:0,sd:0,roll:0};for(const c of["fl","sd","roll"])h.q[c]+=(h.to[c]-h.q[c])*e}for(let f=1;f<=5;f++)h.c[f]=h.t[f].map((x,j)=>{const o=h.c[f]?.[j]??0;return o+(x-o)*e})}
    if(h.q){const a=h.ax,q=(x,y)=>new T.Quaternion().setFromAxisAngle(x,y),part=h.low?.5:0,r1=q(a,h.q.roll*h.k*part),r2=q(a,h.q.roll*h.k*(1-part)),z=a.clone().cross(h.xw),b=h.xw.clone().multiplyScalar(h.q.fl*h.k).addScaledVector(z,h.q.sd*h.k),L=b.length(),bendQ=L>1e-5?q(b.multiplyScalar(1/L),L):new T.Quaternion();
      // 처음 자세의 축으로 만든 회전을 뼈의 축으로 옮긴다
      const put=(bone,rest,own,w)=>bone.quaternion.copy(rest).multiply(own.clone().invert().multiply(w).multiply(own));if(h.low){put(h.low,h.lowRest,h.lowQ,r1)}const own=h.own??=h.pq.clone().multiply(h.rest);put(h.b,h.rest,own,r2.multiply(bendQ));(h.low??h.b).updateMatrixWorld(true)}
    for(const f of H.fing)if(f.s===h.s&&h.c[f.f])f.b.quaternion.copy(f.rest).multiply(new T.Quaternion().setFromAxisAngle(f.l,h.c[f.f][f.j]*h.k))})}
