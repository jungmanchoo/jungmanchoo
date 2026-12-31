// 아바타와 옷에 그림자를 드리운다: 팔이 옷에, 상의가 바지에, 접힌 천이 아래 천에. 그림자가 없으면 옷이 종이처럼 납작해 보인다
// 바닥과 벽은 빛을 받지 않는 그림이라 그대로다. 내 영상에 옷을 겹치는 화면(ar)에서는 끈다
import * as T from "three";
const SIZE=1024,HALF=.62,TALL=1.06;
/** 그림자를 만들 때도 화면과 같은 겉면을 쓴다. 마네킹은 매끈하게 다듬은 자리(dollP)를, 상의는 천을 계산한 자리(fix)를 셰이더에서 더해 그리는데,
    그림자는 다듬기 전의 몸으로 만들고 있어서 마네킹의 얼굴과 가슴에 얼룩이 졌다 */
const depthOf=(name,put)=>{const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});m.onBeforeCompile=s=>{s.vertexShader=`attribute vec3 ${name};\n`+put(s.vertexShader)};m.customProgramCacheKey=()=>"shade-"+name;return m};
const DOLLY=depthOf("dollP",v=>v.replace("#include <begin_vertex>","#include <begin_vertex>\ntransformed+=dollP;")),FIXED=depthOf("fix",v=>v.replace("#include <project_vertex>","#include <project_vertex>\nmvPosition.xyz+=(viewMatrix*vec4(fix,0.)).xyz;gl_Position=projectionMatrix*mvPosition;"));
export class Shade{
  /** change: 그림자를 켜고 끌 때 부른다. 그림자가 있으면 둘레의 빛을 줄이고 해를 밝게 해서 접힌 곳이 또렷하다 */
  constructor(R,scene,sun,change){this.R=R;this.change=change;this.sun=sun;this.scene=scene;this.on=false;this.t=0;R.shadowMap.type=T.PCFSoftShadowMap;R.shadowMap.enabled=true;R.shadowMap.autoUpdate=false;
    const s=sun.shadow;s.mapSize.set(SIZE,SIZE);s.bias=-.0011;s.normalBias=0;Object.assign(s.camera,{left:-HALF,right:HALF,top:TALL,bottom:-TALL,near:.5,far:9});s.camera.updateProjectionMatrix();s.intensity=.75;scene.add(sun.target)}
  /** 새로 입은 옷도 그림자를 만들고 받게 한다 */
  mark(A){const set=o=>{if(!o.isMesh||!o.material||o.material.isMeshBasicMaterial||o.material.isShaderMaterial)return;const hide=o===A.occ||o.material.transparent&&o.renderOrder>=10;o.castShadow=!hide;o.receiveShadow=!hide};A.root.traverse(set);if(A.body.geometry.attributes.dollP)A.body.customDepthMaterial=DOLLY;if(A.upper?.geometry.attributes.fix)A.upper.customDepthMaterial=FIXED;for(const o of[A.cloth,A.skirt?.mesh,A.collar?.mesh])o?.traverse?.(set)}
  /** slow: 화면이 느리면 그림자를 끄고, 페이지를 다시 열 때까지 켜지 않는다. 켰다 껐다 하면 깜박인다 */
  step(A,want,slow){if(slow)this.off=true;const on=want&&!!A&&!this.off;if(on!==this.on){this.on=on;this.sun.castShadow=on;this.change()}if(!on)return;
    if(this.t++%30===0)this.mark(A);
    // 빛의 방향은 장소마다 정한 그대로 두고, 그림자를 볼 상자만 아바타를 따라가게 한다
    const c=A.root.position;this.sun.target.position.set(c.x,.92,c.z);this.R.shadowMap.needsUpdate=true}}
