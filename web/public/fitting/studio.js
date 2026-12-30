// 촬영장 조명: 큰 조명 천 세 개가 옷에 비치게 하고, 뒤쪽 양옆에서 윤곽을 밝힌다. 해 하나만 있으면 단추와 주름에 반짝임이 없어 옷이 납작하고 뿌옇게 보인다
// 주소에 studio가 있을 때만 켠다. 빛을 한 번 그려 두고 계속 쓰므로 장면마다 드는 시간은 거의 늘지 않는다
import * as T from "three";
export const STUDIO=new URLSearchParams(location.search).has("studio");
/** 조명이 비칠 둘레를 그린다. 자리는 아바타가 가운데 있을 때의 방향과 크기(m)다 */
function around(R){
  const S=new T.Scene();S.add(new T.Mesh(new T.SphereGeometry(20,32,16),new T.MeshBasicMaterial({color:new T.Color(.16,.17,.19),side:T.BackSide})));
  const lamp=(w,h,x,y,z,k,tint=[1,1,1])=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(...tint).multiplyScalar(k),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);S.add(m)};
  lamp(7,7,5,6,6,7,[1,.98,.95]);lamp(3,9,-8,1,3,2.2,[.92,.96,1]);lamp(2,9,6,1,-7,6);lamp(2,9,-6,1,-7,6);
  const P=new T.PMREMGenerator(R),t=P.fromScene(S,.03).texture;P.dispose();S.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});return t}
export class Studio{
  constructor(R,scene){this.scene=scene;scene.environment=around(R);scene.environmentIntensity=.46;R.toneMapping=T.NeutralToneMapping;R.toneMappingExposure=1;
    // 바닥: 그림자만 받는다. 몸에서 멀어질수록 옅어진다
    const fade=new T.ShadowMaterial({color:0x1d2026,opacity:.42,depthWrite:false});fade.onBeforeCompile=s=>{s.vertexShader="varying vec3 vAt;\n"+s.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nvAt=(modelMatrix*vec4(position,1.)).xyz;");s.fragmentShader="varying vec3 vAt;\n"+s.fragmentShader.replace(/}\s*$/,"gl_FragColor.a*=1.-smoothstep(.5,1.9,length(vAt.xz));\n}")};
    this.floor=new T.Mesh(new T.PlaneGeometry(6,6),fade);this.floor.rotation.x=-Math.PI/2;this.floor.receiveShadow=true;this.floor.renderOrder=-1;scene.add(this.floor);
    for(const x of[2.6,-2.6]){const l=new T.DirectionalLight(0xffffff,1.5);l.position.set(x,1.9,-2.4);scene.add(l)}}
  /** 발바닥 높이에 바닥을 둔다. 내 영상에 겹칠 때는 숨긴다 */
  ground(y,on){this.floor.position.y=y;this.floor.visible=on}
  /** 둘레의 빛이 있으므로 고르게 퍼진 빛은 줄인다. 그래야 그늘이 남는다 */
  light(amb,sun){amb.intensity*=.24;sun.intensity*=.86}
}
