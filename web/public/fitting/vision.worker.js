// 몸이나 손을 화면 그리기와 다른 줄에서 읽는다. 몸과 손은 일꾼을 하나씩 따로 쓴다: 손을 읽는 동안에도 몸은 늦지 않는다
let net=null,last=0;
onmessage=async({data:m})=>{
  if(m.init){try{const M=await import(m.base+"mp/vision_bundle.mjs"),fs=await M.FilesetResolver.forVisionTasks(m.base+"mp"),make=d=>M[m.hand?"HandLandmarker":"PoseLandmarker"].createFromOptions(fs,{baseOptions:{modelAssetPath:m.model,delegate:d},runningMode:m.hand?"IMAGE":"VIDEO",...(m.hand?{numHands:1,minHandDetectionConfidence:.15,minHandPresenceConfidence:.3}:{numPoses:1})});try{net=await make("GPU")}catch{net=await make("CPU")}net.hand=m.hand;postMessage({ready:1})}catch(e){postMessage({error:String(e?.message??e)})}return}
  const t0=performance.now();let r=null;try{r=net.hand?net.detect(m.bmp):net.detectForVideo(m.bmp,last=Math.max(last+1,m.t))}catch(e){console.warn(e)}m.bmp.close();
  postMessage({ms:performance.now()-t0,landmarks:r?.landmarks??[],worldLandmarks:r?.worldLandmarks??[]})};
