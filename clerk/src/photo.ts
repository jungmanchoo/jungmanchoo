/* 손님이 보낸 사진을 읽는다. 화면은 사진을 줄여 data URL로 보내고, 서버는 저장하지 않는다.
 * 주소로 오면 받아 온다. 주소를 그대로 믿으면 서버가 안쪽 주소까지 열 수 있어서, 정해 둔 곳의 사진만 받는다. */

const MAX_BYTES = 5 * 1024 * 1024;
const WAIT_MS = 5_000;
const TOO_BIG = "사진이 너무 커요. 5MB보다 작은 사진으로 올려 주세요.";

/** 주소가 아니라 사진이 통째로 들어 있는지 */
export const isInline = (address: string) => address.startsWith("data:image/");

/** 손님에게 그대로 보여 줄 수 있는 까닭이 담긴 오류 */
export class PhotoError extends Error {}

/** 파일 이름이나 서버가 말한 종류는 믿지 않고 앞부분의 바이트로 알아낸다. */
function kindOf(bytes: Uint8Array): string | null {
  const starts = (...head: number[]) => head.every((byte, at) => bytes[at] === byte);
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

/** 사진을 AI에 넣을 수 있는 data URL로 돌려준다. */
export async function loadPhoto(address: string, origins: string[], signal: AbortSignal): Promise<string> {
  const bytes = isInline(address) ? Buffer.from(address.slice(address.indexOf(",") + 1), "base64") : await download(address, origins, signal);
  if (bytes.length > MAX_BYTES) throw new PhotoError(TOO_BIG);
  const kind = kindOf(bytes);
  if (!kind) throw new PhotoError("JPG, PNG, WEBP 사진만 볼 수 있어요.");
  return `data:${kind};base64,${bytes.toString("base64")}`;
}

async function download(address: string, origins: string[], signal: AbortSignal): Promise<Buffer> {
  if (!URL.canParse(address) || !origins.includes(new URL(address).origin)) throw new PhotoError("이 사진은 열 수 없어요. 화면에서 사진을 다시 올려 주세요.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    const response = await fetch(address, { redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(WAIT_MS)]) });
    if (!response.ok || !response.body) throw new Error(`사진 주소가 ${response.status}를 답함`);
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > MAX_BYTES) throw new PhotoError(TOO_BIG);
      chunks.push(chunk);
    }
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof PhotoError) throw error;
    throw new PhotoError("사진을 불러오지 못했어요. 다시 올려 주세요.", { cause: error });
  }
  return Buffer.concat(chunks);
}
