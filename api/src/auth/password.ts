import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { HttpException } from "@nestjs/common";

// OWASP가 권하는 scrypt 값. 한 번 계산하는 데 메모리 32MB를 쓴다.
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

const compute = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => {
    // 같은 글자라도 기기마다 다른 방식으로 보낼 수 있어서 하나로 맞춘다. 맥은 한글을 자모로 나눠 보내기도 한다.
    scrypt(password.normalize("NFC"), salt, 32, COST, (error, key) => (error ? reject(error) : resolve(key)));
  });

const MAX_WAITING = 20;
let waiting = 0;
let last: Promise<unknown> = Promise.resolve();

/** 한 번에 하나씩만 계산한다. 여러 개를 동시에 계산하면 메모리가 모자라 서버가 꺼질 수 있다. */
async function derive(password: string, salt: Buffer) {
  if (waiting >= MAX_WAITING) throw new HttpException({ code: "TOO_MANY_REQUESTS", message: "지금 로그인하는 분이 많아요. 잠시 뒤에 다시 해 주세요." }, 429);
  waiting++;
  const mine = last.then(() => compute(password, salt));
  last = mine.catch(() => {});
  try {
    return await mine;
  } finally {
    waiting--;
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
