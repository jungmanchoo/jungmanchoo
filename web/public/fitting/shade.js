// 아바타와 옷에 그림자를 드리운다: 팔이 옷에, 상의가 바지에, 접힌 천이 아래 천에. 그림자가 없으면 옷이 종이처럼 납작해 보인다
// 바닥과 벽은 빛을 받지 않는 그림이라 그대로다. 내 영상에 옷을 겹치는 화면(ar)에서는 끈다
import * as T from "three";
// 촬영장에서는 바닥에 길게 지는 그림자까지 담는다
const WIDE=document.documentElement.classList.contains("studio"),SIZE=WIDE?2048:1024,HALF=WIDE?1.15:.62,TALL=WIDE?1.35:1.06;
export class Shade{
  /** change: 그림자를 켜고 끌 때 부른다. 그림자가 있으면 둘레의 빛을 줄이고 해를 밝게 해서 접힌 곳이 또렷하다 */
  constructor(R,scene,sun,change){this.R=R;this.change=change;this.sun=sun;this.scene=scene;this.on=false;this.t=0;R.shadowMap.type=WIDE?T.PCFShadowMap:T.PCFSoftShadowMap;R.shadowMap.enabled=true;R.shadowMap.autoUpdate=false;
    const s=sun.shadow;s.mapSize.set(SIZE,SIZE);s.bias=-.0011;s.normalBias=0;if(WIDE)s.radius=4;Object.assign(s.camera,{left:-HALF,right:HALF,top:TALL,bottom:-TALL,near:.5,far:9});s.camera.updateProjectionMatrix();s.intensity=.75;scene.add(sun.target)}
  /** 새로 입은 옷도 그림자를 만들고 받게 한다 */
  mark(A){const set=o=>{if(!o.isMesh||!o.material||o.material.isMeshBasicMaterial||o.material.isShaderMaterial)return;const hide=o===A.occ||o.material.transparent&&o.renderOrder>=10;o.castShadow=!hide;o.receiveShadow=!hide};A.root.traverse(set);for(const o of[A.cloth,A.skirt?.mesh,A.collar?.mesh])o?.traverse?.(set)}
  /** slow: 화면이 느리면 그림자를 끄고, 페이지를 다시 열 때까지 켜지 않는다. 켰다 껐다 하면 깜박인다 */
  step(A,want,slow){if(slow)this.off=true;const on=want&&!!A&&!this.off;if(on!==this.on){this.on=on;this.sun.castShadow=on;this.change()}if(!on)return;
    if(this.t++%30===0)this.mark(A);
    // 빛의 방향은 장소마다 정한 그대로 두고, 그림자를 볼 상자만 아바타를 따라가게 한다
    const c=A.root.position;this.sun.target.position.set(c.x,.92,c.z);this.R.shadowMap.needsUpdate=true}}
