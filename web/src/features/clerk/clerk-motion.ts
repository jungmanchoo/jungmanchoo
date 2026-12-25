import { draw, type Drawing, GRIP, type Pose, poses, VIEW } from "./clerk-rig";

/* 껄룩이의 움직임. 몸무게가 있는 것처럼 속도를 올리고 줄이며, 뛰기 전에 웅크리고, 떨어지면 다리로 받는다.
   x와 y는 껄룩이 그림 왼쪽 위의 화면 좌표(px)이고 시간은 초다. */

export type Act = "sit" | "look" | "groom" | "scratch" | "yawn" | "stretch" | "loaf" | "knead" | "bat" | "chase" | "purr" | "cheer" | "shake" | "sleep" | "point" | "work";
type Mode = "ground" | "crouch" | "air" | "land" | "held" | "fall";
const seconds: Record<Act, number> = { sit: 4, look: 3, groom: 5.2, scratch: 2.4, yawn: 2.4, stretch: 3, loaf: 9, knead: 4, bat: 1.5, chase: 2.6, purr: 2.4, cheer: 0.9, shake: 0.8, sleep: Infinity, point: Infinity, work: Infinity };
/** 할 일이 없을 때 고르는 행동과 나올 비율 */
const idle: [Act, number][] = [["sit", 2], ["look", 4], ["groom", 4], ["loaf", 3], ["yawn", 2], ["stretch", 2], ["scratch", 2], ["knead", 1.5], ["chase", 1]];
const GRAVITY = 2900;
const { sin, cos, PI, abs, min, max, sign, sqrt, hypot, exp } = Math;
const clamp = (value: number, low: number, high: number) => max(low, min(high, value));
const smooth = (value: number) => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };
/** 시작과 끝에서 부드럽게 들고 나는 정도 */
const during = (t: number, from: number, to: number, ease = 0.25) => smooth((t - from) / ease) * smooth((to - t) / ease);

export class ClerkMotion {
  x = 0; y = 0; vx = 0; vy = 0;
  mode: Mode = "ground";
  act: Act = "sit";
  private pointer: { x: number; y: number } | null = null;
  /** 말풍선이 열려 있으면 큰 동작을 하지 않고 듣는다. */
  attentive = false;
  /** 돌아다녀도 될 때 다음 자리를 정해 준다. */
  wander: (() => void) | null = null;
  /** 땅에 내려앉았을 때 알린다. */
  onLand: (() => void) | null = null;
  /** 가리킬 것이 있는 쪽. 1은 왼쪽, -1은 오른쪽 */
  aim: 1 | -1 = 1;
  /** 업무 모드. 안경을 쓰고 노트북을 편다. */
  desk = false;
  private glasses = 0; private laptop = 0;
  random = Math.random;

  width = 132;
  floor = 0;
  bounds = 1000;
  private pose: Pose = { ...poses.sit };
  private speed = Object.fromEntries(Object.keys(poses.sit).map((key) => [key, 0])) as Pose;
  private clock = 0;
  private actTime = 0;
  private modeTime = 0;
  private stride = 0;
  private facing = 1;
  private facingSpeed = 0;
  private wantFacing = 1;
  private plan: { x: number; y: number; hurry: boolean } | null = null;
  private jump = { x0: 0, y0: 0, x1: 0, y1: 0, time: 1, lift: 0 };
  private impact = 0;
  private hand = { x: 0, y: 0 };
  private swing = 0; private swingSpeed = 0;
  private reach = 0; private reachSpeed = 0;
  private tail = Array.from({ length: 9 }, () => ({ angle: 0.2, speed: 0 }));
  private scarf = [{ angle: 0, speed: 0 }, { angle: 0, speed: 0 }];
  private look = { x: 0, y: 0 };
  private nextBlink = 2; private blinkAt = -1;
  private twitch = { at: -9, side: 0 };
  private shelf = 0;
  private wait = 6;
  private want: "sleep" | "point" | "work" | null = null;
  private later: Act = "sit";
  private stirred = 0;
  private petted = 0;
  private playedAt = -9;
  private oldVx = 0; private oldVy = 0;

  get scale() { return this.width / VIEW.width; }
  get height() { return this.width * (VIEW.height / VIEW.width); }
  get isMoving() { return this.mode !== "ground" || !!this.plan; }
  private get onFloor() { return abs(this.y - this.floor) < 2; }

  put(x: number, y: number) { this.x = x; this.y = y; this.vx = this.vy = 0; this.plan = null; this.mode = "ground"; this.shelf = this.onFloor ? 0 : 1; }
  /** 걷지 않고 가려던 자리에 바로 선다. */
  arrive() { if (this.plan) this.put(this.plan.x, this.plan.y); }

  /** 그 자리까지 걷거나 뛰어간다. 걸리는 시간(ms)의 어림값을 돌려준다. */
  go(x: number, y: number, hurry = false): number {
    if (this.mode === "held") return 0;
    const dx = abs(x - this.x);
    const climbs = abs(y - this.y) > 2;
    if (dx < 3 && !climbs) { this.plan = null; return 0; }
    this.plan = { x, y, hurry };
    const run = climbs ? max(0, dx - 170) : dx;
    return (run / this.topSpeed(run, hurry) + (climbs ? 0.9 : 0.25)) * 1000;
  }
  /** 다른 일이 생길 때까지 이어 가는 행동 */
  keep(want: "sleep" | "point" | "work" | null) {
    if (this.want === want) return;
    if (!want && this.want === this.act) this.do(this.act === "sleep" ? "stretch" : "sit");
    this.want = want;
  }
  /** 마우스가 움직였다. 졸고 있었으면 깨고, 가까이에서 움직이면 앞발로 건드린다. */
  notice(x: number, y: number) {
    const moved = this.pointer ? hypot(x - this.pointer.x, y - this.pointer.y) : 0;
    this.pointer = { x, y };
    this.stirred = this.clock;
    if (this.mode !== "ground" || this.plan || this.want) return;
    if (this.act === "sleep") return this.do("stretch");
    const dx = x - this.x - this.width / 2;
    const isNear = abs(dx) > this.width * 0.3 && abs(dx) < this.width * 1.05 && y > this.y - 10 && y < this.y + this.height;
    if (isNear && moved > 5 && !this.attentive && this.clock - this.playedAt > 5 && (this.act === "sit" || this.act === "look")) { this.playedAt = this.clock; this.wantFacing = dx < 0 ? 1 : -1; this.do("bat"); }
  }
  /** 쓰다듬으면 눈을 감고 머리를 비빈다. */
  pet(distance: number) {
    this.petted += distance;
    if (this.petted < 260 || this.mode !== "ground" || this.plan || this.want) return;
    if (this.act === "purr") this.actTime = min(this.actTime, 0.6); else this.do("purr");
    this.petted = 200;
  }
  do(act: Act) { if (this.act === act) return; this.act = act; this.actTime = 0; }
  /** 가는 중이면 도착해서 한다. */
  soon(act: Act) { if (this.plan) this.later = act; else this.do(act); }

  grab(x: number, y: number) { this.mode = "held"; this.modeTime = 0; this.plan = null; this.hand = { x, y }; this.vx = this.vy = 0; this.reachSpeed = 260; }
  pull(x: number, y: number) { this.hand = { x, y }; }
  release() {
    if (this.mode !== "held") return;
    this.mode = "fall"; this.modeTime = 0;
    this.vx = clamp(this.vx, -1100, 1100); this.vy = clamp(this.vy, -1300, 700);
  }

  private topSpeed(far: number, hurry: boolean) { return hurry ? (far > 260 ? 760 : 380) : far > 620 ? 430 : far > 300 ? 230 : 92; }

  tick(dt: number) {
    // 화면이 멈췄다 돌아와도 튀지 않게 짧게 나눠 계산한다.
    let left = min(dt, 0.1);
    while (left > 0) { const step = min(left, 1 / 120); this.step(step); left -= step; }
  }

  private step(dt: number) {
    this.clock += dt; this.actTime += dt; this.modeTime += dt;
    const target = this[this.mode](dt);
    this.settle(target, dt);
    this.follow(dt);
  }

  private ground(dt: number): [Pose, number] {
    const { plan } = this;
    if (!plan) {
      this.vx = 0;
      return this.perform();
    }
    const climbs = abs(plan.y - this.y) > 2;
    const dx = plan.x - this.x;
    if (climbs && (abs(dx) < 190 || !this.onFloor)) {
      this.mode = "crouch"; this.modeTime = 0; this.vx *= 0.3;
      if (abs(dx) > 12) this.wantFacing = dx < 0 ? 1 : -1;
      return [poses.crouch, 15];
    }
    const far = climbs ? abs(dx) - 150 : abs(dx);
    if (far < 2) { this.x = plan.x; this.vx = 0; this.plan = null; this.do(this.later); this.actTime = 0; this.later = "sit"; return [poses.stand, 11]; }
    const way = sign(dx);
    this.wantFacing = way < 0 ? 1 : -1;
    // 몸을 돌린 다음에 걷기 시작하고, 멈출 자리에 맞춰 미리 속도를 줄인다.
    const turned = clamp(this.facing * this.wantFacing, 0, 1);
    const top = this.topSpeed(climbs || abs(this.vx) > 300 ? 621 : far + abs(this.vx) * 0.8, plan.hurry);
    const wish = min(top, sqrt(2 * 620 * far) + 14) * turned * way;
    const push = (plan.hurry ? 1900 : 520) * dt;
    this.vx += clamp(wish - this.vx, -push * 2, push);
    const step = this.vx * dt;
    this.x += abs(step) > abs(dx) ? dx : step;
    return this.walk(dt);
  }

  /** 발이 땅에서 미끄러지지 않게, 나아간 거리만큼만 다리를 움직인다. */
  private walk(dt: number): [Pose, number] {
    const v = abs(this.vx);
    const far = v / this.scale;
    const gait = v > 330 ? "gallop" : v > 135 ? "trot" : "walk";
    const [length, duty, high] = gait === "walk" ? [200, 0.66, 20] : gait === "trot" ? [330, 0.46, 34] : [640, 0.3, 46];
    this.stride = (this.stride + (far * dt) / length) % 1;
    const starts = gait === "walk" ? [0.25, 0.75, 0, 0.5] : gait === "trot" ? [0, 0.5, 0.5, 0] : [0.5, 0.6, 0, 0.09];
    const half = (length * duty) / 2;
    const foot = (start: number) => {
      const t = (this.stride + start) % 1;
      if (t < duty) return { x: -half + (t / duty) * half * 2, y: 0 };
      const u = (t - duty) / (1 - duty);
      return { x: half - smooth(u) * half * 2, y: -sin(PI * u ** 0.85) * high };
    };
    const [a, b, c, d] = starts.map(foot);
    const wave = this.stride * PI * 2;
    const power = clamp(v / 40, 0.2, 1);
    const pose: Pose = { ...poses.stand,
      frontX: -62 + a.x, frontY: a.y, farFrontX: -54 + b.x, farFrontY: b.y, backX: 88 + c.x, backY: c.y, farBackX: 94 + d.x, farBackY: d.y,
      heel: 0.9, tail: 1.05 + sin(wave) * 0.08, curl: 0.12 + sin(wave + 1) * 0.03 };
    if (gait === "walk") {
      pose.hipY += cos(wave * 2) * 4 * power; pose.chestY += cos(wave * 2 + PI * 0.9) * 4 * power + 4;
      pose.headY += cos(wave * 2 + 2.2) * 3.5 * power + 10; pose.headX += cos(wave * 2 + 1) * 3 - 6; pose.tilt = sin(wave) * 0.03;
    } else if (gait === "trot") {
      const bob = cos(wave * 2) * 7;
      pose.hipY += bob; pose.chestY += bob; pose.headY += bob * 0.5 + 6; pose.headX -= 10; pose.tail = 0.75; pose.curl = 0.09;
    } else {
      const flex = cos(wave + 0.5);
      pose.arch = -14 + flex * 22; pose.hipX += -10 + flex * 20; pose.chestX -= 6 + flex * 14; pose.pitch = sin(wave + 0.6) * 0.13;
      pose.hipY += 8 - sin(wave) * 10; pose.chestY += 8 + sin(wave) * 10; pose.headX -= 20 + flex * 12; pose.headY += 22; pose.tail = 0.3; pose.curl = 0.03; pose.ears = 0.45;
    }
    return [pose, gait === "walk" ? 24 : 36];
  }

  private crouch(): [Pose, number] {
    const { plan } = this;
    if (!plan) { this.mode = "ground"; return [poses.stand, 12]; }
    const ready = this.facing * this.wantFacing > 0.5;
    // 뛰기 직전에 엉덩이를 좌우로 씰룩인다.
    const wait = plan.hurry ? 0.3 : 0.62;
    if (ready && this.modeTime > wait) {
      const dy = plan.y - this.y;
      const lift = dy < 0 ? 26 + abs(dy) * 0.06 : 34;
      const up = sqrt((2 * ((dy < 0 ? -dy : 0) + lift)) / GRAVITY);
      const down = sqrt((2 * ((dy > 0 ? dy : 0) + lift)) / GRAVITY);
      const time = (up + down) * 1.12;
      this.jump = { x0: this.x, y0: this.y, x1: plan.x, y1: plan.y, time, lift: up / (up + down) };
      this.mode = "air"; this.modeTime = 0; this.shelf = 0;
      this.vx = (plan.x - this.x) / time;
    }
    const wiggle = sin(this.modeTime * 30) * 5 * smooth((this.modeTime - 0.15) / 0.1);
    const down = plan.y > this.y;
    return [{ ...poses.crouch, hipX: poses.crouch.hipX + wiggle, tail: 0.1 + wiggle * 0.03, headY: poses.crouch.headY + (down ? 34 : -18), headX: poses.crouch.headX - (down ? 10 : 0) }, 17];
  }

  private air(): [Pose, number] {
    const { x0, y0, x1, y1, time, lift } = this.jump;
    const u = clamp(this.modeTime / time, 0, 1);
    const before = this.y;
    // 올라갈 때와 내려올 때의 길이가 다른 포물선
    const gravity = 1 / 1.12 ** 2 * GRAVITY;
    const speed = gravity * time * lift;
    const t = u * time;
    this.x = x0 + (x1 - x0) * u;
    this.y = y0 - speed * t + (gravity * t * t) / 2;
    if (u >= 1) {
      this.y = y1; this.x = x1; this.vx = 0; this.plan = this.plan && hypot(this.plan.x - x1, this.plan.y - y1) > 2 ? this.plan : null;
      this.touch(clamp((gravity * time * (1 - lift)) / 1500, 0.35, 1));
      this.shelf = this.onFloor ? 0 : 0.05;
    }
    this.vy = before - this.y;
    const rise = clamp((speed - gravity * t) / 900, -1, 1);
    const pitch = rise * (0.35 + 0.45 * (1 - min(1, abs(x1 - x0) / 160)));
    return u < lift + (1 - lift) * 0.35 ? [{ ...poses.leap, pitch }, 26] : [{ ...poses.reach, pitch: pitch * 0.7 }, 22];
  }

  private touch(impact: number) { this.mode = "land"; this.modeTime = 0; this.impact = impact; this.vy = 0; this.wait = 2.5; this.act = "sit"; this.actTime = 0; this.onLand?.(); }

  private land(): [Pose, number] {
    const { impact } = this;
    if (this.modeTime > 0.16 + impact * 0.2) { this.mode = "ground"; if (impact > 0.9 && !this.plan && !this.attentive) this.do("shake"); }
    // 앞발이 먼저 닿고 엉덩이가 뒤따라 내려앉는다.
    const deep = impact * smooth(1 - (this.modeTime - 0.1) / 0.3);
    const mix = { ...poses.stand };
    for (const key in mix) { const name = key as keyof Pose; mix[name] += (poses.land[name] - mix[name]) * deep; }
    return [mix, 30];
  }

  private held(dt: number): [Pose, number] {
    // 손을 조금 늦게 따라오고, 목덜미를 중심으로 몸이 흔들린다.
    const wantX = this.hand.x - (GRIP.x - VIEW.left) * this.scale;
    const wantY = this.hand.y - (GRIP.y - VIEW.top) * this.scale;
    const ax = (wantX - this.x) * 300 - this.vx * 27;
    const ay = (wantY - this.y) * 300 - this.vy * 27;
    this.vx += ax * dt; this.vy += ay * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.swingSpeed += (-52 * sin(this.swing) + (ax / 150) * cos(this.swing) - this.swingSpeed * 2.6) * dt;
    this.swing = clamp(this.swing + this.swingSpeed * dt, -1.15, 1.15);
    // 위로 당기면 몸이 길어진다.
    this.reachSpeed += (-this.reach * 210 - this.reachSpeed * 9 - ay * 0.09) * dt;
    this.reach = clamp(this.reach + this.reachSpeed * dt, -12, 40);
    const kick = sin(this.modeTime * 11) * (12 * exp(-this.modeTime * 0.9) + abs(this.swingSpeed) * 1.4);
    const { reach } = this;
    return [{ ...poses.held, hipY: poses.held.hipY + 8 + reach, belly: 45 - reach * 0.2, hipR: 47 - reach * 0.1, backY: 4 + reach * 1.25 + kick, farBackY: 6 + reach * 1.25 - kick, backX: 46 + kick * 0.6, farBackX: -40 + kick * 0.6,
      frontY: poses.held.frontY + reach * 0.3 + kick * 0.4, farFrontY: poses.held.farFrontY + reach * 0.3 - kick * 0.4, tail: -1.5 + sin(this.clock * 5) * 0.25, eye: 1.0 }, 20];
  }

  private fall(dt: number): [Pose, number] {
    this.vy += GRAVITY * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.vx *= exp(-0.5 * dt);
    if (this.x < 4 || this.x > this.bounds - this.width - 4) { this.x = clamp(this.x, 4, this.bounds - this.width - 4); this.vx *= -0.35; }
    this.swing *= exp(-11 * dt); this.swingSpeed = 0; this.reach *= exp(-12 * dt);
    if (abs(this.vx) > 60) this.wantFacing = this.vx < 0 ? 1 : -1;
    if (this.y >= this.floor && this.vy > 0) { this.y = this.floor; this.swing = 0; this.touch(clamp(this.vy / 1500, 0.3, 1)); this.vx = 0; }
    return [{ ...poses.fall, pitch: clamp(-this.vy / 5000, -0.2, 0.25) }, 17];
  }

  /** 가만히 있을 때의 행동. 끝나면 다음 행동을 고른다. */
  private perform(): [Pose, number] {
    const isBriefly = this.act === "cheer" || this.act === "shake";
    if (this.want && this.act !== this.want && !isBriefly) this.do(this.want);
    else if (this.actTime > seconds[this.act]) this.next();
    this.wait -= 1 / 120;
    const t = this.actTime;
    const { sit, stand, loaf } = poses;
    const swish = sin(this.clock * 1.7);
    const calm: Pose = { ...sit, tail: sit.tail + max(0, sin(this.clock * 0.9)) * 0.12, curl: 0.05 + swish * 0.05 };
    switch (this.act) {
      case "look": {
        const way = t < 1.4 ? -1 : 1;
        return [{ ...calm, headX: calm.headX + way * 9, headY: calm.headY - 9, chestY: calm.chestY - 5, tilt: way * 0.05, ears: -0.12 }, 11];
      }
      case "groom": {
        // 앞발을 핥고, 그 발로 귀에서 뺨까지 닦는다.
        const licking = t < 2.1 || (t > 3.5 && t < 4.5);
        const up = during(t, 0.1, 5, 0.35);
        const lap = sin(t * 15);
        const wipe = (t * 1.6) % 1;
        const paw = licking ? { x: -50, y: -148 + lap * 4 } : { x: -84 - sin(wipe * PI) * 8, y: -226 + wipe * 62 };
        return [{ ...calm, frontX: -34 + (paw.x + 34) * up, frontY: paw.y * up, headX: calm.headX - 8 * up, headY: calm.headY + (licking ? 16 + lap * 4 : 8 + wipe * 12) * up, tilt: (licking ? 0.08 : -0.2 + wipe * 0.14) * up, lick: licking ? up * (0.55 + lap * 0.45) : 0, eye: 1 - up * (licking ? 0.55 : 1), side: 0.72 }, 24];
      }
      case "scratch": {
        const up = during(t, 0.15, 2.2, 0.3);
        const quick = sin(t * 46) * up;
        return [{ ...calm, headX: calm.headX + 8 * up, headY: calm.headY + 30 * up, tilt: 0.34 * up + quick * 0.03, backX: 24 + 8 * up + quick * 7, backY: (-188 + quick * 14) * up, heel: up, eye: 1 - up * 0.9, ears: 0.3 * up, hipX: 62, tail: -0.4 }, 40];
      }
      case "yawn": {
        const wide = during(t, 0.4, 1.9, 0.5);
        return [{ ...calm, mouth: wide, eye: 1 - wide, headY: calm.headY - 12 * wide + 4, tilt: 0.14 * wide, ears: 0.55 * wide, chestY: calm.chestY - 5 * wide }, 14];
      }
      case "stretch": {
        // 앞으로 엎드려 늘이고, 일어나며 등을 둥글게 올린다.
        if (t < 1.6) { const pull = sin(min(1, t / 1.6) * PI); return [{ ...poses.stretch, frontX: poses.stretch.frontX - pull * 10, hipY: poses.stretch.hipY - pull * 8, mouth: during(t, 0.5, 1.4, 0.3) }, 9]; }
        return t < 2.5 ? [poses.arched, 10] : [stand, 10];
      }
      case "loaf": return [{ ...loaf, eye: t > 3.5 ? 0.02 : loaf.eye, headY: loaf.headY + (t > 3.5 ? 7 : 0) }, 7];
      case "sleep": return [{ ...poses.sleep, headY: poses.sleep.headY + sin(this.clock * 1.6) * 1.5 }, 6];
      case "knead": {
        const press = sin(t * 7);
        return [{ ...stand, hipX: 66, hipY: -78, chestX: -40, chestY: -104 + abs(press) * 3, headX: -80, headY: -180 + abs(press) * 4, frontX: -84, frontY: -max(0, press) * 20, farFrontX: -62, farFrontY: -max(0, -press) * 20, heel: 0.2, happy: 1, tail: 0.9, curl: 0.13, side: 0.8 }, 24];
      }
      case "bat": {
        // 마우스 쪽으로 앞발을 휘두른다.
        const hit = max(0, sin(t * 11)) * during(t, 0.05, 1.4, 0.15);
        return [{ ...calm, chestY: calm.chestY - 8, frontX: -34 - 78 * hit, frontY: -148 * hit, headX: calm.headX - 6 * hit, pad: hit, ears: -0.1, tail: 0.2, eye: 1 }, 36];
      }
      case "chase": {
        this.wantFacing = Math.floor(t / 0.36) % 2 ? 1 : -1;
        const hop = abs(sin(t * 17)) * 10;
        return [{ ...stand, hipY: stand.hipY - hop * 0.6, chestY: stand.chestY + 12, headX: -84, headY: -150, tilt: 0.16, frontY: -hop, farBackY: -hop, tail: 1.5, curl: 0.24, arch: -6 }, 26];
      }
      case "purr": {
        const rub = sin(t * 6);
        return [{ ...calm, happy: 1, headX: calm.headX + rub * 9, headY: calm.headY - 6 + abs(rub) * 5, tilt: rub * 0.14, chestX: rub * 3, ears: 0.18, tail: 0.5, curl: 0.12 }, 16];
      }
      case "cheer": {
        const hop = abs(sin(clamp(t / 0.8, 0, 1) * PI * 2));
        return [{ ...stand, hipY: stand.hipY - hop * 26, chestY: stand.chestY - hop * 34, headY: stand.headY - hop * 34, frontY: -hop * 30, farFrontY: -hop * 26, backY: -hop * 14, farBackY: -hop * 12, happy: 1, tail: 1.4 }, 32];
      }
      case "shake": {
        const quick = sin(t * 38) * during(t, 0.05, 0.75, 0.15);
        return [{ ...stand, tilt: quick * 0.24, headX: stand.headX + quick * 6, hipY: -108, eye: 0.02, ears: 0.4 + quick * 0.3, tail: 1.1 }, 44];
      }
      case "point": {
        this.wantFacing = this.aim;
        const tap = sin(min(t, 3) * 6) * (t < 3 ? 1 : 0);
        return [{ ...calm, chestX: -6, chestY: -128, headX: -26, frontX: -128 + tap * 5, frontY: -146 + tap * 12, pad: 1, tail: 0.3, curl: 0.1 + swish * 0.05, side: 0.86 }, 15];
      }
      case "work": {
        // 두 앞발로 번갈아 자판을 치다가 잠깐씩 멈추고 고개를 갸웃한다.
        const isTyping = t % 3.2 < 2.3;
        const tap = (shift: number) => (isTyping ? max(0, sin(t * 23 + shift)) * 20 : 0);
        this.wantFacing = this.aim;
        return [{ ...calm, chestX: -22, chestY: -120, headX: -50, headY: -204, frontX: -88, frontY: -10 - tap(0), farFrontX: -72, farFrontY: -12 - tap(PI), tilt: isTyping ? 0 : 0.16, ears: isTyping ? 0 : -0.1, tail: -0.25, curl: 0.08 + sin(this.clock * 4.5) * 0.1 }, 22];
      }
      default: return [calm, 10];
    }
  }

  private next() {
    if (this.clock - this.stirred > 45 && this.onFloor && !this.attentive) return this.do("sleep");
    if (this.attentive || !this.onFloor) { this.do("sit"); this.actTime = 0; return; }
    if (this.act !== "sit" && this.random() < 0.45) { this.act = "sit"; this.actTime = 1.5; return; }
    if (this.wander && this.wait <= 0) { this.wait = 9 + this.random() * 8; this.act = "sit"; this.actTime = 0; this.wander(); return; }
    let pick = this.random() * idle.reduce((sum, [, weight]) => sum + weight, 0);
    this.act = idle.find(([, weight]) => (pick -= weight) < 0)?.[0] ?? "sit";
    this.actTime = 0;
  }

  /** 자세의 숫자마다 용수철을 달아 목표로 당긴다. 자세가 바뀌어도 뚝 끊기지 않는다. */
  private settle([target, pull]: [Pose, number], dt: number) {
    for (const key in target) {
      const name = key as keyof Pose;
      const isFoot = /^(front|far|back)/.test(name);
      const w = isFoot ? pull * 1.35 : name === "eye" || name === "happy" || name === "lick" ? max(pull, 22) : pull;
      this.speed[name] += ((target[name] - this.pose[name]) * w * w - this.speed[name] * 2 * (isFoot ? 1 : 0.78) * w) * dt;
      this.pose[name] += this.speed[name] * dt;
    }
    if (this.mode !== "held" && this.mode !== "fall") { this.swing *= exp(-14 * dt); this.reach *= exp(-14 * dt); }
    const quick = this.act === "chase" ? 24 : 15;
    this.facingSpeed += ((this.wantFacing - this.facing) * quick * quick - this.facingSpeed * 2 * 0.9 * quick) * dt;
    this.facing = clamp(this.facing + this.facingSpeed * dt, -1, 1);
    if (this.shelf > 0) this.shelf = min(1, this.shelf + dt * 6);
    if (this.onFloor) this.shelf = 0;
  }

  /** 꼬리와 목도리, 눈처럼 몸을 뒤늦게 따라오는 것들 */
  private follow(dt: number) {
    const ax = clamp((this.vx - this.oldVx) / dt, -6000, 6000);
    const vyNow = this.mode === "air" ? -this.vy / dt : this.vy;
    const ay = clamp((vyNow - this.oldVy) / dt, -6000, 6000);
    this.oldVx = this.vx; this.oldVy = vyNow;
    const f = this.facing || 0.01;
    let angle = this.pose.tail + this.pose.pitch;
    this.tail.forEach((bone, index) => {
      const w = 26 - index * 1.7;
      const goal = index && !(this.pose.wrap > 0.5 && index > 3) ? angle + this.pose.curl : angle;
      const drag = (ax * f * sin(bone.angle) * 0.004 + ay * cos(bone.angle) * 0.004) * (index + 2);
      bone.speed += ((goal - bone.angle) * w * w - bone.speed * 1.25 * w + drag) * dt;
      bone.angle += bone.speed * dt;
      angle = bone.angle;
    });
    this.scarf.forEach((bone, index) => {
      const w = 15 - index * 3;
      bone.speed += (-bone.angle * w * w - bone.speed * 0.45 * w + (ax * 0.02 + this.vx * 0.09) * (index + 1)) * dt;
      bone.angle = clamp(bone.angle + bone.speed * dt, -1.7, 1.7);
    });
    this.petted *= exp(-0.8 * dt);
    const soon = 1 - exp(-11 * dt);
    this.glasses += ((this.desk ? 1 : 0) - this.glasses) * soon;
    this.laptop += ((this.desk && this.mode === "ground" && !this.plan ? 1 : 0) - this.laptop) * soon;
    this.watch(dt);
  }

  private watch(dt: number) {
    let want = { x: 0, y: 0 };
    if (this.act === "point" && this.mode === "ground" && !this.plan) want = { x: -this.wantFacing * 0.8, y: this.desk ? -0.6 : -0.1 };
    else if (this.plan || this.mode === "air") want = { x: -this.wantFacing * 0.8, y: 0.1 };
    else if (this.act === "look") want = { x: this.actTime < 1.4 ? -1 : 1, y: -0.15 };
    else if (this.act === "work" && !this.plan) want = this.actTime % 3.2 < 2.3 ? { x: -this.wantFacing * 0.7, y: 0.75 } : { x: this.wantFacing * 0.5, y: -0.8 };
    else if (this.act === "groom") want = { x: 0, y: 0.8 };
    else if (this.pointer) {
      const dx = this.pointer.x - this.x - this.width * 0.45;
      const dy = this.pointer.y - this.y - this.height * 0.3;
      const far = max(70, hypot(dx, dy));
      want = { x: dx / far, y: dy / far };
    }
    const near = 1 - exp(-14 * dt);
    this.look.x += (want.x - this.look.x) * near;
    this.look.y += (want.y - this.look.y) * near;
    if (this.clock > this.nextBlink) { this.blinkAt = this.clock; this.nextBlink = this.clock + (this.random() < 0.2 ? 0.3 : 2 + this.random() * 4); }
    if (this.clock > this.twitch.at + 2.5 && this.random() < dt * 0.35) this.twitch = { at: this.clock, side: this.random() < 0.5 ? 0 : 1 };
  }

  frame(): Drawing {
    const since = (this.clock - this.blinkAt) / 0.17;
    const blink = since < 1 && this.blinkAt > 0 ? sin(since * PI) ** 0.6 : 0;
    const flick = (this.clock - this.twitch.at) / 0.3;
    const twitch = flick < 1 ? sin(flick * PI * 3) * (1 - flick) : 0;
    const asleep = this.act === "sleep" && this.mode === "ground";
    const surface = this.shelf > 0 || this.mode === "ground" || this.mode === "land" || this.mode === "crouch" ? this.y : this.floor;
    const pose = this.pose;
    return draw({ ...pose, side: pose.side }, {
      facing: this.facing, tail: this.tail.map(({ angle }) => angle), scarf: { angle: this.scarf[0].angle, angle2: this.scarf[0].angle + this.scarf[1].angle },
      look: this.look, blink, earTwitch: this.twitch.side ? [0, twitch] : [twitch, 0], swing: this.swing,
      breath: sin(this.clock * (asleep ? 1.6 : 2.6)) * (asleep ? 2.4 : 1.1), ground: max(0, surface - this.y) / this.scale, shelf: this.shelf > 0 ? this.shelf : 0, glasses: this.glasses, laptop: this.laptop,
    });
  }
}
