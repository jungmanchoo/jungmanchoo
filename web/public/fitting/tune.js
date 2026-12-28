// 지연 개선: 똑같은 움직임을 설정만 바꿔 가며 다시 틀어 보고, 가장 빠른 설정을 이 브라우저에 저장한다
// 웹캠 영상은 쓰지 않는다. 방금 읽은 관절 숫자만 브라우저 메모리에 40초까지 두었다가 다시 튼다. 창을 닫으면 사라지고 서버로 보내지 않는다
const KEY = "tal_lag_best", MEMORY = 40000;

/** steps: 천을 잘게 나눠 푸는 정도, pr: 화면 선명도, lead: 다음 자세가 올 때까지 앞서 이어 주는 정도. 모두 원래 값의 몇 배인지 적는다 */
export const BASE = { steps: 1, pr: 1, lead: 1 };
const TRY = { steps: [1, 0.8, 0.6], pr: [1, 0.8], lead: [1, 0.6, 1.4] };

const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") ?? {}; } catch { return {}; } };
/** 저장한 설정. 목록에 없는 값은 원래 값으로 본다 */
export const load = (mode) => Object.fromEntries(Object.keys(BASE).map((k) => [k, TRY[k].includes(saved()[mode]?.[k]) ? saved()[mode][k] : 1]));
const save = (mode, set) => { try { localStorage.setItem(KEY, JSON.stringify({ ...saved(), [mode]: set })); return true; } catch { return false; } };

/** 관절 숫자를 모아 두고, 가장 많이 움직인 부분을 꺼낸다. 단추를 누르러 다가온 장면보다 움직인 장면으로 재야 차이가 보인다 */
export class Memory {
  list = [];
  /** t: 읽은 시각, delay: 찍고 나서 읽을 때까지 걸린 시간(ms) */
  add(one) { this.list.push(one); while (one.t - this.list[0].t > MEMORY) this.list.shift(); }
  clip(ms, ar) {
    const L = this.list.filter((q) => q.ar === ar), sure = (q) => [11, 12, 23, 24].every((i) => (q.i[i].visibility ?? 1) > 0.7);
    let best = null;
    for (let a = 0, b = 0; a < L.length; a += 5) {
      while (b < L.length && L[b].t - L[a].t < ms) b++;
      if (b >= L.length) break;
      let move = 0, bad = 0, gap = 0;
      for (let k = a + 1; k <= b; k++) {
        gap = Math.max(gap, L[k].t - L[k - 1].t);
        if (!sure(L[k])) bad++;
        for (const j of [13, 14, 15, 16, 25, 26]) move += Math.min(0.3, Math.hypot(L[k].w[j].x - L[k - 1].w[j].x, L[k].w[j].y - L[k - 1].w[j].y));
      }
      if (gap > 400 || bad > (b - a) * 0.1) continue;
      if (!best || move > best.move) best = { move, a, b };
    }
    return best && L.slice(best.a, best.b + 1).map((q) => ({ ...q, t: q.t - L[best.a].t }));
  }
}

const at = (a, k) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * k))] : NaN);
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);

const less = (a, b, k) => a < b * k; // 재지 못한 값(NaN)은 늘 거짓
const ok = (a, most) => !Number.isFinite(most) || a <= most; // 처음 설정에서도 재지 못한 값만 건너뛴다. 바꾼 설정에서만 재지 못했으면 나쁜 것으로 본다
/** 빨라도 화면이 끊기거나, 다른 시간이 늘거나, 옷이 더 떨리거나, 몸을 더 뚫으면 쓰지 않는다 */
export const sound = (r, was) => r.fps >= was.fps * 0.95 && r.late_ms <= was.late_ms * 1.05 && ok(r.e2e_ms, was.e2e_ms * 1.05) && ok(r.shake, was.shake * 1.15) && ok(r.pierce, was.pierce + 0.01) && ok(r.err_cm, was.err_cm * 1.05);
/** 무엇이 나아졌는지. 잴 때마다 조금씩 달라지므로 그보다 크게 나아졌을 때만 인정한다 */
export const gain = (r, was) => !sound(r, was) ? null
  : less(r.late_ms, was.late_ms, 0.95) && was.late_ms - r.late_ms > 2 ? "late_ms"
  : less(r.e2e_ms, was.e2e_ms, 0.95) ? "e2e_ms"
  : less(r.err_cm, was.err_cm, 0.95) ? "err_cm" : null;
const mix = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, (a[k] + b[k]) / 2]));

/**
 * 한 번에 하나씩 바꿔 보고, 마지막에 처음 설정과 고른 설정을 다시 재서 정말 나을 때만 저장한다.
 * hook: use(set) 설정을 쓴다, begin() 자세를 처음부터, feed(one) 관절 숫자를 넣는다, slot(k) 정해진 동작을 고른다, read() 이번 장면을 잰다
 */
export class Tuner {
  constructor({ mode, knobs, clip, slots, hook }) {
    Object.assign(this, { mode, clip, slots, hook, start: load(mode), n: 0 });
    this.total = 3 + knobs.reduce((s, k) => s + TRY[k].length - 1, 0);
    this.set = { ...this.start };
    this.job = this.plan(knobs);
    this.next();
  }
  *plan(knobs) {
    const first = yield this.start;
    let best = first;
    for (const k of knobs) for (const v of TRY[k]) {
      if (v === this.start[k]) continue;
      const r = yield { ...this.set, [k]: v };
      if (gain(r, best) && sound(r, first)) { best = r; this.set = { ...this.set, [k]: v }; }
    }
    const same = Object.keys(BASE).every((k) => this.set[k] === this.start[k]);
    if (same) return { before: first, after: first, changed: null };
    const before = mix(first, yield this.start), after = mix(best, yield this.set);
    const changed = gain(after, before);
    return { before, after: changed ? after : before, changed };
  }
  next(result) {
    if (result) (this.log ??= []).push({ ...this.now, ...result });
    const { value, done } = this.job.next(result);
    if (done) {
      this.result = value;
      if (!value.changed) this.set = this.start;
      this.hook.use(this.set);
      if (value.changed) this.kept = save(this.mode, this.set);
      return;
    }
    this.n++; this.now = value;
    this.hook.use(value);
    this.hook.begin();
    this.t0 = null; this.fed = 0; this.k = -1; this.last = 0;
    this.got = { frame: [], late_ms: [], cloth_ms: [], e2e_ms: [], shake: [], pierce: [], err_cm: [] };
  }
  /** 그리기 전에 부른다. 관절 숫자를 처음 읽은 때와 같은 간격으로 넣거나, 정해진 동작을 차례로 고른다 */
  before(now) {
    this.t0 ??= now;
    const e = now - this.t0;
    if (this.clip) while (this.fed < this.clip.length && this.clip[this.fed].t <= e) this.hook.feed(this.clip[this.fed++], this.t0);
    else { const k = Math.min(this.slots.length - 1, Math.floor(e / 3300)); if (k !== this.k) this.hook.slot(this.slots[(this.k = k)]); }
  }
  /** 그린 뒤에 부른다. 자세가 바뀌고 옷이 자리 잡는 처음 부분은 세지 않는다 */
  after(now) {
    const e = now - this.t0, long = this.clip ? this.clip.at(-1).t : this.slots.length * 3300, ready = this.clip ? e > 2200 : e % 3300 > 1100, d = now - this.last;
    if (this.last && d > 1500) return "stop";
    if (ready && this.last && e < long) for (const [k, v] of Object.entries({ frame: d, ...this.hook.read(e) })) if (Number.isFinite(v)) this.got[k].push(v);
    this.last = now;
    if (e < long) return "run";
    const g = this.got;
    if (g.late_ms.length < 30) return "stop";
    this.next({ fps: 1000 / at(g.frame, 0.5), broken_pct: (100 * g.frame.filter((v) => v > 34).length) / g.frame.length, late_ms: at(g.late_ms, 0.5), cloth_ms: at(g.cloth_ms, 0.5), e2e_ms: at(g.e2e_ms, 0.5), shake: at(g.shake, 0.5), pierce: mean(g.pierce), err_cm: mean(g.err_cm) });
    return this.result ? "done" : "run";
  }
}
