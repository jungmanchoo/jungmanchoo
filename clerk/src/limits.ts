const MAX_RUNNING = 10;
const MAX_PER_MINUTE = 60;
const MINUTE = 60_000;

/** IPv6는 집 한 곳이 주소를 2의 64제곱 개 쓰므로 앞의 네 묶음만 본다. */
function lineOf(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.split("::").map((part) => part.split(":").filter(Boolean));
  const zeros = tail ? Array<string>(Math.max(0, 8 - head!.length - tail.length)).fill("0") : [];
  return [...head!, ...zeros, ...(tail ?? [])].slice(0, 4).join(":");
}

/** 한 곳(IP)에서 너무 많이 부르지 못하게 한다. AI는 부를 때마다 요금이 든다. 같은 와이파이를 쓰는 여러 명은 막히지 않을 만큼만 막는다. */
export class Limits {
  private readonly clients = new Map<string, { running: number; since: number; count: number }>();

  /** 답해도 되면 답이 끝났을 때 부를 함수를, 너무 많으면 null을 준다. */
  enter(ip: string): (() => void) | null {
    const client = lineOf(ip);
    const now = Date.now();
    for (const [key, { running, since }] of this.clients) if (running === 0 && now - since >= MINUTE) this.clients.delete(key);
    const one = this.clients.get(client) ?? { running: 0, since: now, count: 0 };
    if (now - one.since >= MINUTE) Object.assign(one, { since: now, count: 0 });
    if (one.running >= MAX_RUNNING || one.count >= MAX_PER_MINUTE) return null;
    one.running++;
    one.count++;
    this.clients.set(client, one);
    return () => { one.running--; };
  }
}
