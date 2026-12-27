/* 껄룩이의 뼈대. 자세를 숫자로 적고, 그 숫자로 몸의 윤곽선을 그린다.
   좌표는 왼쪽을 보는 고양이 기준이고 땅이 y=0, 위쪽이 음수다. */

export const VIEW = { left: -190, top: -290, width: 380, height: 300 };

export type Pose = {
  /** 엉덩이와 가슴의 자리와 굵기, 등의 휘어짐 */
  hipX: number; hipY: number; hipR: number; chestX: number; chestY: number; chestR: number; arch: number; belly: number;
  headX: number; headY: number; tilt: number;
  /** 발. near는 보는 사람 쪽, far는 반대쪽 */
  frontX: number; frontY: number; farFrontX: number; farFrontY: number; backX: number; backY: number; farBackX: number; farBackY: number;
  /** 뒷발꿈치. 0은 땅에 붙임, 1은 세움 */
  heel: number;
  /** 꼬리가 시작하는 방향(0은 뒤, 양수는 위)과 마디마다 휘는 정도, 몸 앞으로 감는지 */
  tail: number; curl: number; wrap: number;
  eye: number; happy: number; mouth: number; lick: number; pad: number; ears: number;
  /** 옆모습은 1, 정면은 0 */
  side: number;
  pitch: number;
};
type Point = { x: number; y: number };

const stand: Pose = {
  hipX: 78, hipY: -112, hipR: 45, chestX: -56, chestY: -114, chestR: 47, arch: 0, belly: 43, headX: -112, headY: -196, tilt: 0,
  frontX: -70, frontY: 0, farFrontX: -44, farFrontY: 0, backX: 82, backY: 0, farBackX: 108, farBackY: 0, heel: 1,
  tail: 1, curl: 0.13, wrap: 0, eye: 1, happy: 0, mouth: 0, lick: 0, pad: 0, ears: 0, side: 1, pitch: 0,
};
const sit: Pose = {
  ...stand, hipX: 56, hipY: -58, hipR: 57, chestX: -12, chestY: -126, chestR: 45, arch: 2, belly: 54, headX: -34, headY: -216,
  frontX: -50, farFrontX: -30, backX: 24, farBackX: 40, heel: 0, tail: -0.35, curl: 0.06, side: 0.8,
};
const make = (base: Pose, change: Partial<Pose>): Pose => ({ ...base, ...change });

export const poses = {
  stand, sit,
  crouch: make(stand, { hipY: -72, chestX: -52, chestY: -58, headX: -108, headY: -120, frontX: -78, farFrontX: -56, backX: 74, farBackX: 96, arch: -4, tail: 0.1, curl: 0.05, heel: 0.5, ears: 0.15 }),
  leap: make(stand, { hipX: 82, hipY: -104, hipR: 42, chestX: -66, chestY: -122, chestR: 44, belly: 38, headX: -126, headY: -190, frontX: -168, frontY: -86, farFrontX: -150, farFrontY: -68, backX: 176, backY: -44, farBackX: 184, farBackY: -66, tail: 0.25, curl: 0.04, ears: 0.3 }),
  reach: make(stand, { hipX: 70, hipY: -140, chestX: -48, chestY: -112, headX: -104, headY: -186, frontX: -92, frontY: -8, farFrontX: -72, farFrontY: -14, backX: 96, backY: -44, farBackX: 116, farBackY: -54, arch: -10, tail: 1.1, curl: 0.08 }),
  land: make(stand, { hipX: 70, hipY: -92, chestX: -44, chestY: -56, chestR: 52, belly: 50, headX: -100, headY: -106, frontX: -80, farFrontX: -58, backX: 72, farBackX: 94, arch: -10, tail: 0.9, curl: 0.12, heel: 0.6, eye: 0.6 }),
  held: make(stand, { hipX: 8, hipY: -78, hipR: 47, chestX: 0, chestY: -164, chestR: 43, belly: 45, arch: 0, headX: -6, headY: -226, frontX: 62, frontY: -98, farFrontX: -74, farFrontY: -100, backX: 46, backY: -6, farBackX: -40, farBackY: -4, heel: 0.7, tail: -1.5, curl: 0.12, side: 0.35, ears: 0.5, eye: 1 }),
  fall: make(stand, { hipX: 60, hipY: -140, chestX: -48, chestY: -128, headX: -96, headY: -206, frontX: -104, frontY: -34, farFrontX: -66, farFrontY: -26, backX: 74, backY: -30, farBackX: 118, farBackY: -38, tail: 1.2, curl: -0.05, ears: 0.4, side: 0.9 }),
  loaf: make(sit, { hipX: 56, hipY: -50, hipR: 50, chestX: -34, chestY: -54, chestR: 50, arch: -10, belly: 54, headX: -58, headY: -128, frontX: -52, frontY: -4, farFrontX: -30, farFrontY: -4, backX: 40, farBackX: 60, tail: -1.3, curl: -0.6, wrap: 1, eye: 0.55, side: 0.9 }),
  sleep: make(sit, { hipX: 48, hipY: -48, hipR: 49, chestX: -36, chestY: -44, chestR: 45, arch: -14, belly: 48, headX: -72, headY: -58, tilt: -0.22, frontX: -60, frontY: -4, farFrontX: -34, farFrontY: -4, backX: 6, farBackX: 24, tail: -1.2, curl: -0.64, wrap: 1, eye: 0, side: 1, ears: 0.12 }),
  stretch: make(stand, { hipX: 74, hipY: -128, chestX: -58, chestY: -50, chestR: 45, belly: 40, arch: 8, headX: -108, headY: -92, frontX: -166, farFrontX: -146, backX: 90, farBackX: 112, tail: 1.5, curl: -0.02, eye: 0, mouth: 0.4 }),
  arched: make(stand, { hipX: 56, hipY: -118, chestX: -40, chestY: -116, arch: -34, belly: 46, headX: -92, headY: -150, frontX: -46, farFrontX: -24, backX: 58, farBackX: 82, tail: 1.45, curl: 0, eye: 0.2 }),
} satisfies Record<string, Pose>;

/** 뿌리와 끝이 정해졌을 때 가운데 관절의 자리 */
function joint(root: Point, tip: Point, a: number, b: number, bend: 1 | -1): Point {
  const dx = tip.x - root.x;
  const dy = tip.y - root.y;
  const far = Math.max(1, Math.hypot(dx, dy));
  const reach = Math.min(far, (a + b) * 0.995);
  const along = (a * a - b * b + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(0, a * a - along * along)) * bend;
  const k = far > reach ? far / reach : 1;
  return { x: root.x + (dx / far) * along * k - (dy / far) * out, y: root.y + (dy / far) * along * k + (dx / far) * out };
}

type Ring = Point & { r: number };
/** 점들을 매끄럽게 지나는 관. 점마다 굵기가 다르다. */
function tube(points: Ring[], steps = 5): Ring[] {
  const rings: Ring[] = [];
  const at = (index: number) => points[Math.max(0, Math.min(points.length - 1, index))];
  for (let index = 0; index < points.length - 1; index++) {
    const [p, q, r, s] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    for (let step = 0; step < steps; step++) {
      const t = step / steps;
      const mix = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      rings.push({ x: mix(p.x, q.x, r.x, s.x), y: mix(p.y, q.y, r.y, s.y), r: q.r + (r.r - q.r) * (t * t * (3 - 2 * t)) });
    }
  }
  return [...rings, points[points.length - 1]];
}
const n = (value: number) => value.toFixed(1);
/** 관을 채운 모양. 원과 그 사이의 사각형을 같은 방향으로 이어 겹쳐도 구멍이 나지 않는다. */
function fill(rings: Ring[]): string {
  let d = "";
  rings.forEach((ring, index) => {
    // 반지름을 먼저 반올림해야 지름과 어긋나 원이 찌그러지지 않는다.
    const r = Math.round(ring.r * 10) / 10;
    d += `M${n(ring.x - r)} ${n(ring.y)}a${r} ${r} 0 0 1 ${n(r * 2)} 0a${r} ${r} 0 0 1 ${n(-r * 2)} 0Z`;
    const next = rings[index + 1];
    if (!next) return;
    const far = Math.hypot(next.x - ring.x, next.y - ring.y);
    if (far < 0.5) return;
    const nx = (next.y - ring.y) / far;
    const ny = -(next.x - ring.x) / far;
    d += `M${n(ring.x + nx * ring.r)} ${n(ring.y + ny * ring.r)}L${n(next.x + nx * next.r)} ${n(next.y + ny * next.r)}L${n(next.x - nx * next.r)} ${n(next.y - ny * next.r)}L${n(ring.x - nx * ring.r)} ${n(ring.y - ny * ring.r)}Z`;
  });
  return d;
}
/** 몸과 겹친 다리가 보이도록 긋는 가장자리 선. 몸에 붙은 쪽과 접혀서 안으로 들어간 쪽은 긋지 않는다. */
function edge(rings: Ring[], from: number): string {
  const start = Math.floor(rings.length * from);
  const sides = [1, -1].map((side) => rings.slice(start).map((ring, at) => {
    const index = at + start;
    const a = rings[Math.max(0, index - 1)];
    const b = rings[Math.min(rings.length - 1, index + 1)];
    const far = Math.max(0.5, Math.hypot(b.x - a.x, b.y - a.y));
    return { x: ring.x + ((b.y - a.y) / far) * ring.r * side, y: ring.y - ((b.x - a.x) / far) * ring.r * side };
  }));
  const last = rings[rings.length - 1];
  const from1 = Math.atan2(sides[0][sides[0].length - 1].y - last.y, sides[0][sides[0].length - 1].x - last.x);
  const cap = Array.from({ length: 8 }, (_, index) => { const angle = from1 + ((index + 1) / 9) * Math.PI; return { x: last.x + Math.cos(angle) * last.r, y: last.y + Math.sin(angle) * last.r }; });
  let d = "";
  let drawing = false;
  for (const point of [...sides[0], ...cap, ...sides[1].reverse()]) {
    const isInside = rings.some((ring) => Math.hypot(point.x - ring.x, point.y - ring.y) < ring.r - 0.9);
    if (!isInside) d += `${drawing ? "L" : "M"}${n(point.x)} ${n(point.y)}`;
    drawing = !isInside;
  }
  return d;
}

export type Extras = {
  /** 바라보는 방향. 1은 왼쪽, -1은 오른쪽, 0은 정면 */
  facing: number;
  /** 꼬리 마디의 각도와 목도리 끝의 자리. 움직임이 몸보다 늦게 따라온다. */
  tail: number[]; scarf: { angle: number; angle2: number };
  look: Point; blink: number; earTwitch: [number, number];
  /** 들려 있을 때 잡힌 곳을 중심으로 흔들리는 각도 */
  swing: number; breath: number;
  /** 발밑 그림자까지의 거리와 줄자 선반의 길이 */
  ground: number; shelf: number;
  /** 업무 모드에서 쓰는 안경과 노트북. 0은 없음, 1은 다 꺼냄 */
  glasses: number; laptop: number;
};
export type Drawing = Record<string, Record<string, string>>;

const SEGMENT = 19;
export const GRIP = { x: -2, y: -244 };

/** 자세를 그림으로 바꾼다. 결과는 그림 조각 이름과 속성이다. */
export function draw(pose: Pose, extra: Extras): Drawing {
  const f = extra.facing * pose.side;
  const depth = Math.sqrt(Math.max(0, 1 - f * f));
  const turn = Math.sign(f) || 1;
  const cos = Math.cos(pose.pitch);
  const sin = Math.sin(pose.pitch);
  const swingCos = Math.cos(extra.swing);
  const swingSin = Math.sin(extra.swing);
  /** 옆에서 본 자리를 화면의 자리로 옮긴다. z는 보는 사람 쪽으로 얼마나 나와 있는지 */
  const place = (point: Point, z = 0): Point => {
    const px = point.x * cos - (point.y + 100) * sin;
    const py = point.x * sin + (point.y + 100) * cos - 100;
    const x = px * f + z * depth;
    if (!extra.swing) return { x, y: py };
    return { x: GRIP.x + (x - GRIP.x) * swingCos - (py - GRIP.y) * swingSin, y: GRIP.y + (x - GRIP.x) * swingSin + (py - GRIP.y) * swingCos };
  };
  const ring = (point: Point, r: number, z = 0): Ring => ({ ...place(point, z), r });

  const hip = { x: pose.hipX, y: pose.hipY };
  const chest = { x: pose.chestX, y: pose.chestY };
  const head = { x: pose.headX, y: pose.headY };
  const middle = { x: (hip.x + chest.x) / 2, y: (hip.y + chest.y) / 2 + pose.arch };
  const body = tube([ring(hip, pose.hipR), ring(middle, pose.belly + extra.breath * 1.6), ring(chest, pose.chestR + extra.breath), ring({ x: head.x + (chest.x - head.x) * 0.25, y: head.y + (chest.y - head.y) * 0.25 }, 38)], 6);

  const onGround = (point: Point, r: number): Point => (extra.ground < 2 && !extra.swing ? { x: point.x, y: Math.min(point.y, -r) } : point);
  const front = (x: number, y: number, z: number) => {
    const shoulder = { x: chest.x + 2, y: chest.y + 14 };
    const wrist = { x: x + 4, y: y - 15 };
    const elbow = onGround(joint(shoulder, wrist, 52, 50, -1), 19);
    return tube([ring(shoulder, 25, z), ring(elbow, 18, z), ring(wrist, 14.5, z), ring({ x: x - 5, y: y - 13 }, 14.5, z)]);
  };
  const back = (x: number, y: number, z: number) => {
    const root = { x: hip.x + 4, y: hip.y + 4 };
    const heel = { x: x + 34 - pose.heel * 16, y: y - 13 - pose.heel * 25 };
    const knee = onGround(joint(root, heel, 52, 50, 1), 25);
    return tube([ring(root, pose.hipR * 0.74, z), ring(knee, 24, z), ring(heel, 13.5, z), ring({ x, y: y - 13 }, 14.5, z)]);
  };
  const legs = { front: front(pose.frontX, pose.frontY, 21), farFront: front(pose.farFrontX, pose.farFrontY, -21), back: back(pose.backX, pose.backY, 24), farBack: back(pose.farBackX, pose.farBackY, -24) };

  let link = { x: hip.x + pose.hipR * 0.62, y: hip.y - pose.hipR * 0.1 };
  const links: Ring[] = [ring(link, 15)];
  extra.tail.forEach((angle, index) => {
    link = { x: link.x + Math.cos(angle) * SEGMENT, y: link.y - Math.sin(angle) * SEGMENT };
    if (extra.ground < 2 && !extra.swing) link.y = Math.min(link.y, -13);
    links.push(ring(link, 14.5 - index * 0.35));
  });
  const tail = tube(links, 4);

  const face = place(head);
  const tilt = ((pose.tilt + pose.pitch * 0.45) * turn + extra.swing * 0.5) * (180 / Math.PI);
  const headAt = `translate(${n(face.x)} ${n(face.y)}) rotate(${n(tilt)}) scale(0.82)`;
  const shut = Math.max(0, Math.min(1, pose.eye)) * (1 - extra.blink);
  const lidded = shut < 0.16;
  const eyeX = extra.look.x * 8 - f * 2;
  const eyeY = extra.look.y * 7;

  // 목도리는 머리와 가슴 사이에 두른다.
  const throat = place(chest);
  const lean = Math.max(-26, Math.min(26, (throat.x - face.x) * 0.45));
  const drop = Math.max(-14, Math.min(8, (throat.y - face.y - 88) * 0.4));
  // 엎드려 자면 턱 밑에 늘어뜨릴 자리가 없다. 머리가 낮을수록 목덜미로 돌려 두르고 끝은 몸 옆 바닥에 눕힌다.
  const low = Math.max(0, Math.min(1, (88 + face.y) / 28));
  const settle = (from: Point, x: number, y: number): Point => ({ x: from.x + (face.x + x * turn - from.x) * low, y: from.y + (face.y + y - from.y) * low });
  const a = (x: number, y: number): Point => { const r = (tilt * Math.PI) / 180; return { x: face.x + x * Math.cos(r) - y * Math.sin(r), y: face.y + x * Math.sin(r) + y * Math.cos(r) }; };
  const nape = settle(a(48 * turn + lean * 0.5, 46 + drop), 50, -38);
  const under = settle(a(lean, 86 + drop), 84, 6);
  const chin = settle(a(-48 * turn + lean * 0.5, 46 + drop), 60, 38);
  const hung = { x: face.x + lean + 22 * f, y: face.y + 72 + drop };
  const hung1 = { x: hung.x + Math.sin(extra.scarf.angle) * 26, y: hung.y + Math.cos(extra.scarf.angle) * 26 };
  const hung2 = { x: hung1.x + Math.sin(extra.scarf.angle2) * 26, y: hung1.y + Math.cos(extra.scarf.angle2) * 26 };
  const [knot, end1, end2] = [settle(hung, 56, 45), settle(hung1, 80, 47), settle(hung2, 106, 47)];
  if (extra.ground < 2 && !extra.swing) for (const end of [knot, end1, end2]) end.y = Math.min(end.y, -11);
  const bow = (from: Point, by: Point, to: Point) => `M${n(from.x)} ${n(from.y)}Q${n(by.x)} ${n(by.y)} ${n(to.x)} ${n(to.y)}`;
  const scarf = bow(nape, under, chin);
  const hang = bow(knot, end1, end2);

  const wrapped = pose.wrap > 0.5;
  const tailFill = fill(tail);
  const shapes = { body: fill(body), front: fill(legs.front), back: fill(legs.back), far: fill(legs.farFront) + fill(legs.farBack) };
  // 얼굴까지 올린 발은 얼굴 앞에 그린다.
  const overFront = pose.frontY < -135 && pose.pad < 0.5;
  const overBack = pose.backY < -90 && !extra.swing;
  const paw = legs.front[legs.front.length - 1];
  const wide = Math.max(0.35, 1 - extra.ground / 900);
  return {
    halo: { d: shapes.body + shapes.front + shapes.back + shapes.far + tailFill },
    haloHead: { transform: headAt },
    far: { d: shapes.far }, body: { d: shapes.body }, front: { d: overFront ? "" : shapes.front }, back: { d: overBack ? "" : shapes.back },
    frontEdge: { d: overFront ? "" : edge(legs.front, 0.42) }, backEdge: { d: overBack ? "" : edge(legs.back, 0.36) },
    over: { d: (overFront ? shapes.front : "") + (overBack ? shapes.back : "") }, overEdge: { d: (overFront ? edge(legs.front, 0.42) : "") + (overBack ? edge(legs.back, 0.36) : "") },
    tailBehind: { d: wrapped ? "" : tailFill }, tailBefore: { d: wrapped ? tailFill : "" }, tailEdge: { d: wrapped ? edge(tail, 0.3) : "" },
    pad: { transform: `translate(${n(paw.x)} ${n(paw.y)}) scale(${n(pose.pad * 0.8)})`, opacity: pose.pad > 0.1 ? "1" : "0" },
    scarf: { d: scarf }, scarfMarks: { d: scarf }, hang: { d: hang }, hangMarks: { d: hang },
    head: { transform: headAt },
    earLeft: { transform: `rotate(${n(-pose.ears * 34 - extra.earTwitch[0] * 16)} -46 -52)` },
    earRight: { transform: `rotate(${n(pose.ears * 34 + extra.earTwitch[1] * 16)} 46 -52)` },
    eyes: { transform: `translate(${n(-f * 5)} ${n(-4 * (1 - shut))}) scale(1 ${Math.max(0.02, shut).toFixed(2)})`, opacity: lidded || pose.happy > 0.5 ? "0" : "1" },
    pupils: { transform: `translate(${n(eyeX)} ${n(eyeY)})` },
    lids: { transform: `translate(${n(-f * 5)} 0)`, opacity: lidded && pose.happy <= 0.5 ? "1" : "0" },
    smile: { transform: `translate(${n(-f * 5)} 0)`, opacity: pose.happy > 0.5 ? "1" : "0" },
    mouth: { transform: `translate(${n(-f * 7)} 26) scale(${(0.5 + pose.mouth * 0.5).toFixed(2)} ${pose.mouth.toFixed(2)})`, opacity: pose.mouth > 0.06 ? "1" : "0" },
    tongue: { transform: `translate(${n(-f * 7)} 28) scale(1 ${pose.lick.toFixed(2)})`, opacity: pose.lick > 0.08 ? "1" : "0" },
    glasses: { transform: `translate(${n(-f * 5)} ${n(-46 * (1 - extra.glasses))})`, opacity: extra.glasses > 0.05 ? extra.glasses.toFixed(2) : "0" },
    laptop: { transform: `scale(${(turn * extra.laptop).toFixed(2)} ${extra.laptop.toFixed(2)})`, opacity: extra.laptop > 0.05 ? "1" : "0" },
    shadow: { transform: `translate(${n((face.x + place(hip).x) / 2 + 6)} ${n(extra.ground + 1)}) scale(${wide.toFixed(2)} 1)`, opacity: extra.shelf > 0.05 ? "0" : (0.2 * wide).toFixed(2) },
    shelf: { transform: `scale(${extra.shelf.toFixed(2)} 1)`, opacity: extra.shelf > 0.05 ? "1" : "0" },
  };
}
