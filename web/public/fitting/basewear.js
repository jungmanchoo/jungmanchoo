// 입힌 옷이 없을 때 마네킹이 입는 기본옷(반팔과 반바지). 상품이 아니므로, 몸과 구분되지만 상품보다 튀지 않게 사이트의 회색(Tailwind stone 400, 600)으로 둔다.
// 마네킹의 겉면(position+dollP)을 몸에서 띄워 만들므로 체형마다 옷 파일이 필요 없고, 몸과 같은 뼈로 함께 움직인다. 핏 계산에는 쓰지 않는다
import * as T from "three";
const TOP = "#a8a29e", LOW = "#57534e", ANGLES = 48, ROW = 0.01;
const smooth = T.MathUtils.smoothstep, ARM = /upperarm|lowerarm|wrist|finger|metacarpal/;
const dirs = Array.from({ length: ANGLES }, (_, a) => [Math.cos((a / ANGLES) * 2 * Math.PI), Math.sin((a / ANGLES) * 2 * Math.PI)]);

/** 높이마다 몸을 바깥에서 두른 모양. hang 아래로는 천이 곧게 떨어지도록 1cm에 0.6%보다 빨리 좁아지지 않게 한다 */
function drape(points, low, high, hang) {
  const count = Math.ceil((high - low) / ROW) + 1, rows = Array.from({ length: count }, () => new Float32Array(ANGLES).fill(-9));
  for (const [x, y, z] of points) {
    const k = Math.round((y - low) / ROW);
    for (const j of [k - 1, k, k + 1]) if (rows[j]) dirs.forEach(([c, s], a) => { rows[j][a] = Math.max(rows[j][a], x * c + z * s); });
  }
  for (let j = 1; j < count; j++) if (rows[j][0] < -8) rows[j].set(rows[j - 1]);
  for (let j = count - 2; j >= 0; j--) if (rows[j][0] < -8 || low + j * ROW < hang) for (let a = 0; a < ANGLES; a++) rows[j][a] = Math.max(rows[j][a], rows[j + 1][a] * 0.994);
  for (let t = 0; t < 10; t++) for (let j = 1; j < count - 1; j++) for (let a = 0; a < ANGLES; a++) rows[j][a] = (rows[j - 1][a] + 2 * rows[j][a] + rows[j + 1][a]) / 4;
  /** 높이 y에서 (x, z) 쪽으로 나간 겉면의 자리 */
  const put = (x, y, z, ease) => {
    const f = Math.max(0, Math.min(count - 1.001, (y - low) / ROW)), j = f | 0, at = (a) => rows[j][a] * (1 - f + j) + rows[j + 1][a] * (f - j);
    const mx = (at(0) - at(ANGLES / 2)) / 2, mz = (at(ANGLES / 4) - at((3 * ANGLES) / 4)) / 2, r = Math.hypot(x - mx, z - mz) || 1, c = (x - mx) / r, s = (z - mz) / r;
    let reach = 9;
    dirs.forEach(([p, q], a) => { const d = p * c + q * s; if (d > 0.2) reach = Math.min(reach, (at(a) + ease - mx * p - mz * q) / d); });
    return [mx + c * Math.max(reach, r + 0.004), y, mz + s * Math.max(reach, r + 0.004)];
  };
  /** 그 자리에서 천이 바라보는 방향 */
  put.normal = (x, y, z) => {
    const r = Math.max(0.05, Math.hypot(x, z)), t = Math.atan2(z, x), on = (a, h) => new T.Vector3(...put(r * Math.cos(a) * 0.5, h, r * Math.sin(a) * 0.5, 0.02)), up = on(t, y + 0.02).sub(on(t, y - 0.02)), round = on(t + 0.15, y).sub(on(t - 0.15, y)), o = up.cross(round).normalize();
    return o.x * x + o.z * z < 0 ? o.negate() : o;
  };
  return put;
}

/** 몸에 기본옷 두 벌을 입힌다. mould가 dollP를 만든 뒤에 부른다. inner: 앞을 연 겉옷 안에 입힐 반팔의 색. 있으면 그것만 민소매로 만든다. 어깨는 겉옷에 가려지고, 그리면 겉옷을 뚫고 나와서 그리지 않는다. belt: 바지 허리의 높이. 그 아래는 바지에 넣어 입은 것으로 보고 그리지 않는다 */
export function basewear(body, limbs, inner = null, belt = 0) {
  const g = body.geometry, P = g.attributes.position, D = g.attributes.dollP, I = g.attributes.skinIndex, W = g.attributes.skinWeight, n = P.count;
  const isArm = body.skeleton.bones.map((b) => ARM.test(b.name)), hip = limbs[0].home.y, shoulder = limbs[4].home.y, knee = limbs[2].home.y;
  const at = Array.from({ length: n }, (_, i) => [P.getX(i) + D.getX(i), P.getY(i) + D.getY(i), P.getZ(i) + D.getZ(i)]), arm = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (isArm[I.getComponent(i, k)]) arm[i] += W.getComponent(i, k);
  let crotch = 9;
  at.forEach(([x, y]) => { if (Math.abs(x) < 0.004 && y > hip - 0.25) crotch = Math.min(crotch, y); });
  const key = new Map(), id = at.map((_, i) => { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 2e4)).join(); if (!key.has(k)) key.set(k, key.size); return key.get(k); });
  const index = (body.userData.full ?? g.index).array;

  const hem = inner ? belt - 0.004 : crotch - 0.02, cuff = 0.19;

  /** put: 점마다 옷의 자리, edge: 옷의 끝까지 남은 거리 셋(하나라도 음수면 그리지 않는다), loose: 이웃과 고르게 할 정도(0이면 put 그대로이고 방향은 face를 쓴다) */
  const sew = (use, put, edge, color, loose = () => 1, face = null, weight = W) => {
    const tri = [];
    for (let e = 0; e < index.length; e += 3) if (use(index[e]) && use(index[e + 1]) && use(index[e + 2])) tri.push(index[e], index[e + 1], index[e + 2]);
    const m = key.size, spot = new Float32Array(3 * m), to = new Float32Array(3 * m), ease = new Float32Array(m), near = Array.from({ length: m }, () => new Set()), done = new Set();
    for (const i of tri) if (!done.has(id[i])) { done.add(id[i]); spot.set(put(i), 3 * id[i]); ease[id[i]] = loose(i); }
    for (let e = 0; e < tri.length; e += 3) for (let k = 0; k < 3; k++) { const a = id[tri[e + k]], b = id[tri[e + ((k + 1) % 3)]]; if (a !== b) { near[a].add(b); near[b].add(a); } }
    // 줄이기와 되돌리기를 번갈아 해서 굵기는 두고 겉면만 고르게 한다
    for (let t = 0; t < 60; t++) {
      const k = t % 2 ? -0.62 : 0.6;
      for (const a of done) for (let c = 0; c < 3; c++) { let sum = 0; for (const b of near[a]) sum += spot[3 * b + c]; to[3 * a + c] = spot[3 * a + c] + (sum / near[a].size - spot[3 * a + c]) * k * ease[a]; }
      spot.set(to);
    }
    const normal = new Float32Array(3 * m), u = new T.Vector3(), v = new T.Vector3(), p = (a, o) => o.fromArray(spot, 3 * a);
    const A = new T.Vector3();
    for (let e = 0; e < tri.length; e += 3) { const [a, b, c] = [id[tri[e]], id[tri[e + 1]], id[tri[e + 2]]]; p(a, A); p(b, u).sub(A); p(c, v).sub(A); u.cross(v); for (const q of [a, b, c]) { normal[3 * q] += u.x; normal[3 * q + 1] += u.y; normal[3 * q + 2] += u.z; } }
    // 몸의 점이 촘촘한 곳(가슴 끝, 배꼽)이 그림자로 비치지 않게 방향도 고르게 잇는다
    for (const a of done) u.fromArray(normal, 3 * a).normalize().toArray(normal, 3 * a);
    for (let t = 0; t < 14; t++) { for (const a of done) for (let c = 0; c < 3; c++) { let sum = 0; for (const b of near[a]) sum += normal[3 * b + c]; to[3 * a + c] = (normal[3 * a + c] + sum / near[a].size) / 2; } normal.set(to); }
    if (face) for (const i of new Set(tri)) { const a = id[i], k = ease[a]; if (k < 1) u.fromArray(normal, 3 * a).normalize().multiplyScalar(k).addScaledVector(face(i), 1 - k).toArray(normal, 3 * a); }
    const pos = new Float32Array(3 * n), nor = new Float32Array(3 * n), end = new Float32Array(3 * n);
    for (const i of new Set(tri)) { for (let c = 0; c < 3; c++) { pos[3 * i + c] = spot[3 * id[i] + c]; nor[3 * i + c] = normal[3 * id[i] + c]; } end.set(edge(i, pos.subarray(3 * i, 3 * i + 3)), 3 * i); }
    const cloth = new T.BufferGeometry();
    cloth.setAttribute("position", new T.BufferAttribute(pos, 3)); cloth.setAttribute("normal", new T.BufferAttribute(nor, 3)); cloth.setAttribute("end", new T.BufferAttribute(end, 3));
    cloth.setAttribute("skinIndex", I); cloth.setAttribute("skinWeight", weight); cloth.setIndex(tri); cloth.normalizeNormals();
    const material = new T.MeshStandardMaterial({ color: color, roughness: 1, side: T.DoubleSide, transparent: color !== LOW, forceSinglePass: true });
    // 목둘레까지의 거리(collar)는 화면의 픽셀마다 잰다. 점마다 재면 삼각형의 모양대로 목선이 꺾인다
    const around = color !== LOW ? `length((vAt-vec3(0.,${(shoulder + 0.075).toFixed(4)},${(neckZ + 0.012).toFixed(4)}))*vec3(1.,1.,.5))-${neckR.toFixed(4)}` : "1.";
    // 밑단과 목둘레의 자리를 셰이더 글에 숫자로 적으므로, 체형이나 바지가 바뀌면 새로 만들게 이름을 따로 준다
    const tag = `base ${color} ${around} ${hem}`; material.customProgramCacheKey = () => tag;
    material.onBeforeCompile = (s) => {
      s.vertexShader = "attribute vec3 end;varying vec3 vEnd,vAt;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvEnd=end;vAt=position;")
        // 상의의 밑단은 1.8cm 앞에, 반바지에서 상의가 덮는 곳은 4cm 뒤에 있는 것으로 그려, 걸을 때 허벅지가 상의 밑단을 뚫고 보이지 않게 한다
        .replace("#include <project_vertex>", color !== LOW ? `#include <project_vertex>\nvec4 bk=projectionMatrix*(mvPosition+vec4(0.,0.,.012*smoothstep(${(shoulder - 0.08).toFixed(3)},${(shoulder - 0.04).toFixed(3)},position.y)*smoothstep(0.,.3,normalize(transformedNormal).z)+${inner ? "0." : ".018"}*(1.-smoothstep(${(hem + 0.04).toFixed(3)},${(hem + 0.08).toFixed(3)},position.y)),0.));gl_Position.z=bk.z/bk.w*gl_Position.w;` : `#include <project_vertex>\nvec4 bk=projectionMatrix*(mvPosition-vec4(0.,0.,.04*smoothstep(${(hem + 0.03).toFixed(3)},${(hem + 0.06).toFixed(3)},position.y),0.));gl_Position.z=bk.z/bk.w*gl_Position.w;`);

      // 끝에서 1.2cm 안쪽에 박음선을 옅게 둔다
      s.fragmentShader = "varying vec3 vEnd,vAt;\n" + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\nfloat n_=${around},e_=min(vEnd.x,min(vEnd.y,n_)),a_=clamp(n_/max(fwidth(n_),1e-5)+.5,0.,1.);if(a_<=0.||min(vEnd.x,vEnd.y)<0.)discard;diffuseColor.a*=a_;diffuseColor.rgb*=1.-.1*smoothstep(.0016,.0004,abs(e_-.012));`)
        // 뒷깃의 안쪽은 겉과 같은 밝기로 그린다. 뒤집힌 면이라 그대로 두면 목 뒤에 어두운 틈처럼 보인다
        .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nif(!gl_FrontFacing&&n_<.05)normal=-normal;");
    };
    const mesh = new T.SkinnedMesh(cloth, material);
    mesh.frustumCulled = false; body.parent.add(mesh); mesh.bind(body.skeleton, body.bindMatrix);
    return mesh;
  };

  const FAR = 0.2, along = (i) => { const l = limbs[at[i][0] * limbs[4].home.x > 0 ? 4 : 5], d = new T.Vector3(...at[i]).sub(l.home), t = d.dot(l.rest); return { l, t, out: d.addScaledVector(l.rest, -t) }; };
  const trunk = at.filter((_, i) => arm[i] < 0.12), shirt = drape(trunk, crotch - 0.09, shoulder + 0.05, shoulder - 0.1);
  // 밑단은 골반까지의 천을 아래로 늘여 만든다. 허벅지의 점을 쓰면 걸을 때 밑단이 다리를 따라 접힌다
  const fall = (y) => y - 0.075 * (1 - smooth(y, crotch + 0.045, hip + 0.16));
  // 목둘레: 목 아래쪽을 가운데로 한 공 모양으로 파서, 앞뒤가 둥글게 이어지게 한다
  const neck = at.filter(([x, y], i) => arm[i] < 0.1 && Math.abs(y - shoulder - 0.1) < 0.012), neckZ = neck.reduce((a, q) => a + q[2], 0) / neck.length, neckR = Math.max(...neck.map((q) => Math.abs(q[0]))) + 0.03;
  // 가슴이 앞으로 나온 만큼 목둘레가 네모나게 잘리지 않도록 앞뒤 거리는 반만 센다
  const collar = ([x, y, z]) => Math.hypot(x, y - shoulder - 0.075, (z - neckZ - 0.012) * 0.5) - neckR;
  // 목선 가까이의 천은 팔을 따라 움직이지 않게 한다. 팔을 내릴 때 함께 돌면 목선이 꺾인다
  const calm = new T.BufferAttribute(new Float32Array(4 * n), 4);
  for (let i = 0; i < n; i++) {
    const w = [0, 1, 2, 3].map((k) => W.getComponent(i, k) * (isArm[I.getComponent(i, k)] ? smooth(collar(at[i]), 0.01, 0.08) : 1)), sum = w[0] + w[1] + w[2] + w[3];
    for (let k = 0; k < 4; k++) calm.array[4 * i + k] = sum > 0.05 ? w[k] / sum : W.getComponent(i, k);
  }
  let thick = 0, some = 0;
  at.forEach((_, i) => { if (arm[i] > 0.9) { const { t, out } = along(i); if (t > 0.1 && t < 0.18) { thick += out.length(); some++; } } });
  thick = (thick / some) * 1.12 + 0.014;
  // 목둘레의 가장자리는 들뜨지 않게 몸에 붙여 둔다
  const top = sew((i) => at[i][1] > crotch + 0.012 && at[i][1] < shoulder + 0.13 && (inner ? arm[i] < 0.4 || at[i][1] > shoulder - 0.17 && Math.abs(at[i][0]) < 1.02 * Math.abs(limbs[4].home.x) : arm[i] < 0.5 || along(i).t < cuff + 0.05), (i) => {
    const [x, y, z] = at[i], body_ = shirt(x, inner ? y : fall(y), z, inner ? 0.004 : 0.022), high = smooth(y, shoulder - 0.12, shoulder + 0.03), w = smooth(arm[i], 0.15, 0.75) * smooth(collar(at[i]), 0, 0.05), { l, t, out } = along(i);
    const N = [0, 1, 2].map((c) => g.attributes.dollN.array[3 * i + c]), trunk_ = body_.map((v, c) => v * (1 - high) + (at[i][c] + N[c] * (inner ? 0.002 : 0.007 + 0.013 * smooth(collar(at[i]), 0, 0.05))) * high);
    if (!w) return trunk_;
    const r = out.length() || 1, wide = Math.max(r + 0.006, T.MathUtils.lerp(r + 0.012, thick, smooth(t, 0.02, 0.1))), sleeve = l.home.clone().addScaledVector(l.rest, t).addScaledVector(out, wide / r).toArray();
    return trunk_.map((v, c) => v * (1 - w) + sleeve[c] * w);
  }, (i, q) => inner ? [q[1] - hem, (0.82 + 2 * smooth(shoulder - 0.09 - q[1], 0, 0.1)) * Math.abs(limbs[4].home.x) - Math.abs(q[0]), FAR] : [arm[i] > 0.3 ? FAR : q[1] - hem, arm[i] > 0.3 ? cuff - along(i).t : FAR], inner ?? TOP, (i) => Math.max(smooth(arm[i], 0.02, 0.3), smooth(at[i][1], shoulder - 0.14, shoulder - 0.06)), (i) => shirt.normal(at[i][0], inner ? at[i][1] : fall(at[i][1]), at[i][2]), calm);

  if (inner) return [top];

  // 반바지: 다리마다 허벅지의 가장 굵은 곳에서 곧게 떨어진다
  const leg = [1, -1].map((s) => drape(at.filter(([x, y], i) => x * s > 0.002 && y < crotch + 0.07 && y > knee - 0.05 && arm[i] < 0.1), knee - 0.04, crotch + 0.06, crotch + 0.03)), waist = drape(trunk, crotch - 0.02, hip + 0.2, crotch), bottom = knee + (crotch - knee) * 0.36;
  const low = sew((i) => arm[i] < 0.1 && at[i][1] > bottom - 0.05 && at[i][1] < hip + 0.16, (i) => {
    const [x, y, z] = at[i], w = smooth(y, crotch - 0.03, crotch + 0.02), a = leg[x > 0 ? 0 : 1](x, y, z, 0.012), b = waist(x, y, z, 0.008);
    return a.map((v, c) => v * (1 - w) + b[c] * w);
  }, (i, q) => [q[1] - bottom, FAR, FAR], LOW);
  // 걸을 때 가랑이 사이로 몸이 비치지 않게, 몸에 붙는 속바지를 같은 색으로 덧댄다
  const lining = sew((i) => arm[i] < 0.1 && at[i][1] > crotch - 0.07 && at[i][1] < hip + 0.1, (i) => at[i].map((v, c) => v + g.attributes.dollN.array[3 * i + c] * 0.003), () => [FAR, FAR, FAR], LOW, () => 0);
  return [lining, low, top];
}
