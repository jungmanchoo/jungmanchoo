// 상의를 그리기 직전에 톱니처럼 튀어나온 점만 이웃 쪽으로 옮긴다. 소매를 몸통에 단 자리는 삼각형이 길쭉해서, 팔을 내리면 점이 번갈아 튀어나와 찢어진 것처럼 보인다
// 그릴 때만 쓰는 위치다. 천 계산에는 돌려주지 않아서 옷이 줄어들거나 움직임이 달라지지 않는다
const LIMIT=.0022,RIM=.0003,PASS=4;
export class Smooth{
  /** ix: 삼각형, map: 그리는 점 -> 묶은 점, n: 묶은 점 수, near: 점마다 고칠 정도(0~1) */
  constructor(ix,map,n,near){const E=new Map();for(let i=0;i<ix.length;i+=3)for(let k=0;k<3;k++){const a=map[ix[i+k]],b=map[ix[i+(k+1)%3]];if(a===b)continue;const q=a<b?a*1e6+b:b*1e6+a;E.set(q,(E.get(q)||0)+1)}
    const N=Array.from({length:n},()=>[]),R=Array.from({length:n},()=>[]);for(const[q,c]of E){const a=Math.floor(q/1e6),b=q%1e6;N[a].push(b);N[b].push(a);if(c===1){R[a].push(b);R[b].push(a)}}
    // 목둘레와 밑단의 점은 가장자리를 따라서만 고른다. 안쪽 점과 섞으면 가장자리가 말려 들어간다
    this.at=[];this.nb=[];this.w=[];this.lim=[];for(let i=0;i<n;i++){const g=R[i].length?R[i]:N[i];if(near[i]<.02||g.length<2)continue;this.at.push(i);this.nb.push(Int32Array.from(g));this.w.push(near[i]);this.lim.push(R[i].length?RIM:LIMIT)}this.out=new Float32Array(3*n);this.d=new Float32Array(3*this.at.length)}
  /** x를 바꾸지 않고, 고른 위치를 돌려준다 */
  step(x){const{at,nb,w,lim,out,d}=this;out.set(x);for(let p=0;p<PASS;p++){for(let q=0;q<at.length;q++){const g=nb[q],i=3*at[q];let X=0,Y=0,Z=0;for(const b of g){X+=out[3*b];Y+=out[3*b+1];Z+=out[3*b+2]}const l=1/g.length;X=X*l-out[i];Y=Y*l-out[i+1];Z=Z*l-out[i+2];const s=Math.sqrt(X*X+Y*Y+Z*Z),k=s>lim[q]?w[q]*.6*(1-lim[q]/s):0;d[3*q]=X*k;d[3*q+1]=Y*k;d[3*q+2]=Z*k}
      for(let q=0;q<at.length;q++){const i=3*at[q];out[i]+=d[3*q];out[i+1]+=d[3*q+1];out[i+2]+=d[3*q+2]}}return out}}
