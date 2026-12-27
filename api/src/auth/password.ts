import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { HttpException } from "@nestjs/common";

// OWASP가 권하는 scrypt 값. 한 번 계산하는 데 메모리 32MB를 쓴다.
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

const compute = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => {
    // 같은 글자라도 기기마다 다른 방식으로 보낼 수 있어서 하나로 맞춘다. 맥은 한글을 자모로 나눠 보내기도 한다.
    scrypt(password.normalize("NFC"), salt, 32, COST, (error, key) => (error ? reject(error) : resolve(key)));
  });

// 동시에 계산하는 수. 하나에 32MB를 쓰므로, 늘리려면 배포 설정의 메모리 한도(300MB)에서 다시 재야 한다.
const AT_ONCE = 2;
// 계산 중인 사람까지 더한 수. 끝없이 쌓이지 않게 막는다.
const MAX_PEOPLE = 500;
let running = 0;
const queue: (() => void)[] = [];

/** 두 개까지만 함께 계산하고 나머지는 온 순서대로 기다린다. 한꺼번에 계산하면 메모리가 모자라 서버가 꺼질 수 있다. */
async function derive(password: string, salt: Buffer) {
  if (running + queue.length >= MAX_PEOPLE) throw new HttpException({ code: "TOO_MANY_REQUESTS", message: "지금 로그인하는 분이 많아요. 잠시 뒤에 다시 해 주세요." }, 429);
  if (running >= AT_ONCE) await new Promise<void>((start) => queue.push(start));
  else running++;
  try {
    return await compute(password, salt);
  } finally {
    // 다음 사람이 있으면 자리를 그대로 넘긴다.
    const next = queue.shift();
    if (next) next();
    else running--;
  }
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString("hex")}:${(await derive(password, salt)).toString("hex")}`;
}

/** 회원이 없어도(stored가 null이어도) 똑같이 계산한다. 답이 빨리 오는지로 가입한 이메일을 알아낼 수 없게 한다. */
export async function checkPassword(password: string, stored: string | null) {
  const [, salt = "", key = ""] = stored?.split(":") ?? [];
  const given = await derive(password, Buffer.from(salt, "hex"));
  const saved = Buffer.from(key, "hex");
  return saved.length === given.length && timingSafeEqual(saved, given);
}
