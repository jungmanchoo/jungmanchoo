// 바지의 겉면을 다듬어 그린다. 옷 계산은 점을 줄여서 하므로 옆선이 계단처럼 꺾이고, 밑단은 옷 파일부터 들쭉날쭉하다.
// 화면에 그리는 점만 옮긴다. 옷 계산, 착용감, 여유를 재는 점(A.x)은 그대로다

/**
 * 한 번 옮길 때마다 이웃 쪽으로 가는 비율. 음수는 되돌리기다. 더하면 거의 0이라 바지통이 가늘어지지 않는다.
 * 겉면은 점이 많아 네 번만 옮긴다. 0.6과 -0.62를 네 번 되풀이한 것과 비슷하게 매끈해지는 값을 찾아 넣었다
 */
const FACE = [0.743, -1.571, 0.647, 0.16], RIM = Array.from({ length: 32 }, (_, i) => (i % 2 ? -0.62 : 0.6));

/** tri: 삼각형, rest: 옷본의 점 자리. 점 자리 x를 받아 다듬은 자리를 돌려주는 함수를 만든다 */
export function outline(tri, rest) {
  const n = rest.length / 3, near = Array.from({ length: n }, () => new Map()), sides = new Map();
  const side = (a, b) => [0, 1, 2].map((c) => rest[3 * b + c] - rest[3 * a + c]);
  const link = (list, a, b, w) => { list[a].set(b, (list[a].get(b) ?? 0) + w); list[b].set(a, (list[b].get(a) ?? 0) + w); };
  for (let i = 0; i < tri.length; i += 3) {
    const t = [tri[i], tri[i + 1], tri[i + 2]];
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], u = side(c, a), v = side(c, b), key = Math.min(a, b) * n + Math.max(a, b);
      const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2], cross = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
      // 옷본의 모양에 맞춘 비율(코탄젠트)로 섞는다. 이웃을 똑같이 섞으면 옆줄 같은 무늬가 함께 밀린다
      link(near, a, b, Math.min(3, Math.max(0.05, dot / (cross || 1e-9))));
      sides.set(key, (sides.get(key) ?? 0) + 1);
    }
  }
  // 밑단과 허리의 테두리는 테두리끼리만 섞어 한 줄로 고르게 잇는다
  const rim = Array.from({ length: n }, () => new Map());
  for (const [key, count] of sides) if (count === 1) {
    const a = Math.floor(key / n), b = key % n;
    link(rim, a, b, 1);
  }
  const edge = [], face = [], start = new Uint32Array(n + 1), next = [], share = [];
  for (let a = 0; a < n; a++) {
    const list = rim[a].size > 1 ? rim[a] : near[a];
    if (list.size) (rim[a].size > 1 ? edge : face).push(a);
    let sum = 0;
    for (const w of list.values()) sum += w;
    for (const [b, w] of list) { next.push(3 * b); share.push(w / sum); }
    start[a + 1] = next.length;
  }
  const to = Uint32Array.from(next), part = Float32Array.from(share), y = new Float32Array(3 * n), moved = new Float32Array(3 * n);
  const blend = (list, steps) => {
    for (const k of steps) {
      for (const a of list) {
        let X = 0, Y = 0, Z = 0;
        for (let i = start[a], end = start[a + 1]; i < end; i++) { const b = to[i], w = part[i]; X += y[b] * w; Y += y[b + 1] * w; Z += y[b + 2] * w; }
        const j = 3 * a;
        moved[j] = y[j] + (X - y[j]) * k; moved[j + 1] = y[j + 1] + (Y - y[j + 1]) * k; moved[j + 2] = y[j + 2] + (Z - y[j + 2]) * k;
      }
      for (const a of list) { const j = 3 * a; y[j] = moved[j]; y[j + 1] = moved[j + 1]; y[j + 2] = moved[j + 2]; }
    }
  };
  const rims = Uint32Array.from(edge), faces = Uint32Array.from(face);
  return (x) => { y.set(x); blend(rims, RIM); blend(faces, FACE); return y; };
}
