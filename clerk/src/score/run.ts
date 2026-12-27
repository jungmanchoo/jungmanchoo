import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import pg from "pg";
import { Clerk, GUESS_NOTE } from "../agent.js";
import type { ClerkEvent } from "../contract.js";
import type { Conversation } from "../conversations.js";
import { readEnv } from "../env.js";
import { sizeAnswer } from "../fit/words.js";
import type { Garment } from "../garment.js";
import { GarmentStore } from "../garments/store.js";
import { type Chat, makeChat, makeEmbed } from "../llm.js";
import { loadPhoto } from "../photo.js";
import { readQuery } from "../search/read-query.js";
import { outOfSeason } from "../search/search.js";
import { typeWords } from "../search/words.js";
import { exampleShoppers } from "../shopper-examples.js";
import { readShopper } from "../shopper.js";
import { judgedByPeople, notStatedQuestions, notTastes, outfitQuestions, searchQuestions, sizeQuestions, tasteQuestions, twoWishes } from "./questions.js";

/*
 * 쓰는 법: node dist/score/run.js [<crawl.db> | speed]
 * .env의 AI와 DB에 든 옷으로 정해 둔 질문을 던지고 표로 보여 준다. crawl.db를 주면 그 안의 사진 주소로 사진 읽기도 채점한다.
 * speed를 주면 속도만 잰다. 고치기 전과 뒤를 번갈아 견줄 때 쓴다.
 * 끝낼 때 0은 모두 통과, 1은 기준보다 낮은 것이 있음, 2는 재지 못한 것이 있음.
 */

const AT_ONCE = 4;
const SHOWN = 6;
const PHOTOS = 10;

if (existsSync(".env")) process.loadEnvFile();
const env = readEnv(process.env);
const [given, ...extra] = process.argv.slice(2);
const speedOnly = given === "speed";
const crawl = speedOnly ? undefined : given;
if (extra.length > 0 || (crawl && !existsSync(crawl))) throw new Error("쓰는 법: node dist/score/run.js [<crawl.db> | speed]");

const db = new pg.Pool({ connectionString: env.databaseUrl });
const store = new GarmentStore(db, env.embed && makeEmbed(env.embed));
const ai = makeChat(env.chat);
/** AI를 한 번 부른 것. broken은 오류가 났거나 끊긴 것 */
type Call = { seconds: number; broken: boolean; tools: number };
/** 답마다 AI를 부른 기록 */
const answers: Call[][] = [];
/** AI가 멈추거나 늦어 규칙으로 답한 질문 */
const guessed: string[] = [];
const shopper = readShopper(exampleShoppers.body);
if (shopper.kind !== "member" || !shopper.bodyProfile) throw new Error("예시 손님에게 치수가 없습니다.");
const { bodyProfile } = shopper;
/** 성별을 알면 껄룩이가 그 성별의 옷만 찾는다. 정답에는 모든 옷이 있으므로 옷 찾기는 성별을 모르는 손님으로 잰다. */
const anyone = readShopper(exampleShoppers.noBody);

type Row = { name: string; result: string; line: string; passed: boolean | null };
const rows: Row[] = [];
const wrong: string[] = [];
const percent = (part: number, whole: number) => Math.round((part / whole) * 100);
// 아이 옷은 따로 물어야 나온다.
const garments = (await Promise.all([{}, { target: "키즈" as const }].map((conditions) => store.find({ conditions, rest: "" }, { count: 100_000 })))).flat();
if (garments.length === 0) throw new Error("DB에 옷이 없습니다. 먼저 pnpm load를 실행하세요.");

if (!speedOnly) {
  await search();
  await size();
  await notStated();
  await outfit();
  await taste();
  await photo();
}
await speed();
await db.end();

console.log(`\n모델 ${env.chat.model}, 설정 ${JSON.stringify(env.chat.extraBody)}, 옷 ${garments.length}벌${env.embed ? "" : ", 낱말로만 찾음"}`);
console.log(describeCalls());
console.log(`AI 대신 규칙으로 답한 것 ${guessed.length}개${guessed.map((text) => ` | ${text}`).join("")}`);
console.table(Object.fromEntries(rows.map(({ name, result, line, passed }) => [name, { 결과: result, 기준: line, 판정: passed === null ? "재지 못함" : passed ? "통과" : "미달" }])));
if (wrong.length > 0) console.log(`틀린 것\n${wrong.map((one) => `- ${one}`).join("\n")}`);
process.exitCode = rows.some(({ passed }) => passed === false) ? 1 : rows.some(({ passed }) => passed === null) ? 2 : 0;

type Talk = { events: ClerkEvent[]; said: string; /** 기억한 취향의 문장 */ heard: string[]; shown: Garment[]; firstSayMs: number; /** 오류로 끝났거나 AI가 답하지 못한 것. 그 전에 맞는 옷을 보여 줬어도 틀린 것으로 센다. */ failed: boolean; /** AI가 멈추거나 늦어 규칙으로 답한 것 */ isGuess: boolean };
async function talk(text: string, productId?: string, who = shopper): Promise<Talk> {
  const events: ClerkEvent[] = [];
  const started = performance.now();
  let firstSayMs = Infinity;
  let failed = false;
  const request = { conversationId: "score", text, imageUrls: [], page: { path: productId ? `/products/${productId}` : "/", productId, visibleProductIds: [] } };
  const calls: Call[] = [];
  answers.push(calls);
  const chat: Chat = async (...asked) => {
    const call: Call = { seconds: 0, broken: true, tools: 0 };
    calls.push(call);
    const asking = performance.now();
    try {
      const answer = await ai.chat(...asked);
      Object.assign(call, { broken: false, tools: answer.tool_calls?.length ?? 0 });
      return answer;
    } finally {
      call.seconds = (performance.now() - asking) / 1_000;
    }
  };
  const clerk = new Clerk({ ...ai, chat }, store, []);
  const conversation: Conversation = { turns: [], shownIds: [], known: [] };
  try {
    await clerk.answer(request, who, conversation, AbortSignal.timeout(60_000), (event) => {
      events.push(event);
      if (event.type === "say") firstSayMs = Math.min(firstSayMs, performance.now() - started);
    });
  } catch (error) {
    failed = true;
    wrong.push(`${text}: 오류 ${error instanceof Error ? error.message : error}`);
  }
  const said = events.flatMap((event) => (event.type === "say" ? [event.text] : [])).join(" ");
  const isGuess = said.startsWith(GUESS_NOTE);
  if (isGuess) guessed.push(text);
  // AI가 멈춘 뒤에 한 사과나 옮겨 적은 글을 AI가 맞힌 것으로 세지 않는다.
  if (!failed && !isGuess && calls.some(({ broken }) => broken)) { failed = true; wrong.push(`${text}: AI가 답하지 못함 | ${said}`); }
  // 화면에는 찾은 옷이 모두 남으므로 모두 본다.
  const ids = [...new Set(events.flatMap((event) => (event.type === "products" ? event.productIds : [])))];
  return { events, said: said.replace(GUESS_NOTE, ""), heard: (conversation.heard ?? []).map((memory) => memory.text), shown: failed ? [] : await store.byIds(ids), firstSayMs, failed, isGuess };
}

/** 답 하나에 AI를 몇 번 부르고 얼마나 기다리는지. 속도는 때에 따라 달라서, 고친 것의 효과는 부른 횟수로 먼저 본다. */
function describeCalls(): string {
  const calls = answers.flat();
  const seconds = calls.map((call) => call.seconds).sort((a, b) => a - b);
  if (seconds.length === 0) return "AI를 부르지 않음";
  const at = (share: number) => seconds[Math.ceil(seconds.length * share) - 1]!.toFixed(1);
  const each = (count: number) => (count / answers.length).toFixed(2);
  return `답 ${answers.length}개 | 답마다 AI ${each(calls.length)}번, 도구 ${each(calls.reduce((sum, { tools }) => sum + tools, 0))}번 | AI 한 번에 가운데 ${at(0.5)}초, 95%가 ${at(0.95)}초 안, 10초 넘음 ${percent(seconds.filter((one) => one > 10).length, seconds.length)}% | 오류나 끊김 ${calls.filter(({ broken }) => broken).length}번`;
}

/** 한꺼번에 AT_ONCE개씩만 부른다. 결과는 준 순서대로 */
async function each<T, R>(items: T[], run: (item: T, at: number) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let at = next++; at < items.length; at = next++) results[at] = await run(items[at]!, at);
  }));
  return results;
}

async function search() {
  // 정답인 옷이 하나도 없는 질문은 잴 수 없다. 예시 옷 72벌에서는 많이 빠진다.
  const asked = searchQuestions.filter(({ right }) => garments.some(right));
  const scoreOf = (found: Garment[], right: (garment: Garment) => boolean) => found.slice(0, SHOWN).filter(right).length / Math.min(SHOWN, garments.filter(right).length);
  let [mine, rules, top5, broken] = [0, 0, 0, 0];
  /** AI가 답한 질문만 */
  const byAi = { count: 0, mine: 0, rules: 0 };
  await each(asked, async ({ text, right, must }) => {
    const [{ shown, failed, isGuess }, byRules] = await Promise.all([talk(text, undefined, anyone), store.find(readQuery(text), { count: SHOWN })]);
    const score = scoreOf(shown, right);
    mine += score;
    const ruleScore = scoreOf(byRules, right);
    rules += ruleScore;
    if (!isGuess) { byAi.count++; byAi.mine += score; byAi.rules += ruleScore; }
    if (shown.slice(0, 5).some(right)) top5++;
    console.log(`옷 찾기 | ${text}: ${Math.round(score * 100)}점`);
    const breaking = must ? shown.filter((garment) => !must(garment)) : [];
    if (breaking.length > 0 || failed) broken++;
    if (breaking.length > 0 || score < 0.5) wrong.push(`${text}: ${Math.round(score * 100)}점${breaking.length > 0 ? `, 조건을 어긴 옷 ${breaking.length}벌` : ""} | ${shown.map(({ name }) => name).join(" / ") || "찾은 옷 없음"}`);
  });
  const count = asked.length;
  const name = `옷 찾기(${searchQuestions.length}개 중 ${count}개)`;
  if (count === 0) { rows.push({ name, result: "정답인 옷이 없음", line: "", passed: null }); return; }
  rows.push({ name: `${name}: 앞 다섯에 정답`, result: `${percent(top5, count)}%`, line: "80% 이상", passed: top5 / count >= 0.8 });
  rows.push({ name: `${name}: 조건을 어기거나 오류로 끝난 질문`, result: `${broken}개`, line: "0개", passed: broken === 0 });
  rows.push({ name: `${name}: 정답 비율`, result: `${percent(mine, count)}점`, line: `규칙으로 읽은 ${percent(rules, count)}점 이상`, passed: mine >= rules });
  if (byAi.count < count) rows.push({ name: `${name}: 정답 비율, AI가 답한 ${byAi.count}개만`, result: `${percent(byAi.mine, byAi.count)}점`, line: `규칙으로 읽은 ${percent(byAi.rules, byAi.count)}점 이상`, passed: byAi.mine >= byAi.rules });
  for (const text of judgedByPeople) console.log(`사람이 볼 것 | ${text}: ${(await talk(text)).shown.map((one) => one.name).join(" / ")}`);
  const page = garments.find((one) => sizeAnswer(bodyProfile, one).size !== null)?.id;
  for (const text of twoWishes) {
    const { events, said } = await talk(text, page);
    console.log(`사람이 볼 것 | ${text}: ${said} | ${events.map(({ type }) => type).join(", ")}`);
  }
}

async function size() {
  // 답을 계산할 수 있는 옷에서만 묻는다. 문장까지 같아야 AI가 사이즈를 지어내지 않은 것이다.
  const known = spread(garments.filter((one) => sizeAnswer(bodyProfile, one).size !== null), 10);
  const byAi: boolean[] = [];
  const right = await each(known, async (garment, at) => {
    const { text, asked } = sizeQuestions[at % sizeQuestions.length]!;
    const { said, failed, isGuess } = await talk(text, garment.id);
    // 손님이 사이즈를 말하지 않았는데 모델이 M을 물은 것으로 여기면 다른 답이 된다. 그것도 틀린 것이다.
    const isRight = !failed && said === sizeAnswer(bodyProfile, garment, asked).text;
    if (!isRight) wrong.push(`${text} (${garment.name}): ${said}`);
    if (!isGuess) byAi.push(isRight);
    return isRight;
  });
  report("사이즈: 계산한 말 그대로 답함", right, right.length);
  if (byAi.length < right.length) report("사이즈: AI가 답한 것만", byAi, byAi.length);
}

async function notStated() {
  const quiet = garments.filter(({ facts }) => !facts.washing && !facts.reviews && !facts.other);
  const pages = spread(quiet, notStatedQuestions.length);
  const right = await each(notStatedQuestions.slice(0, pages.length), async (text, at) => {
    const { events, said, failed } = await talk(text, pages[at]!.id);
    const isRight = !failed && said.includes("상품 정보에 적혀 있지 않아요") && events.some((event) => event.type === "offer" && event.offers.some(({ kind }) => kind === "askSeller"));
    if (!isRight) wrong.push(`${text} (${pages[at]!.name}): ${said}`);
    return isRight;
  });
  report("없는 정보: 없다고 하고 판매자에게 묻게 함", right, right.length);
}

async function outfit() {
  const adults = garments.filter(({ target, kind }) => target !== "키즈" && kind !== "dress");
  const sets = outfitQuestions.flatMap((question) => spread(adults.filter(({ kind }) => !question.kinds.includes(kind)), 4).map((base) => ({ question, base })));
  const right = await each(sets, async ({ question: { text, kinds, must }, base }) => {
    const { shown } = await talk(text, base.id);
    const isWrong = ({ id, target, kind, price, type }: Garment) => id === base.id || target === "키즈" || !kinds.includes(kind) || price > (must.maxPrice ?? Infinity) || (must.season !== undefined && outOfSeason[must.season].includes(type));
    const isRight = shown.length > 0 && !shown.some(isWrong);
    if (!isRight) wrong.push(`${text} (${base.name}): ${shown.map(({ name, price }) => `${name} ${price}원`).join(" / ") || "찾은 옷 없음"}`);
    return isRight;
  });
  report("코디: 종류, 계절, 가격, 대상을 지킴", right, right.length);
}

async function taste() {
  const heard = await each(tasteQuestions, async ({ text, remembers }) => {
    const { heard, said, failed } = await talk(text);
    const isRight = !failed && heard.length === remembers.length && remembers.every((one) => heard.includes(one));
    if (!isRight) wrong.push(`${text}: 기억한 것 ${heard.join(" / ") || "없음"} | ${said}`);
    return isRight;
  });
  report("취향: 알아듣고 정한 문장으로 기억함", heard, 9);
  const page = garments.find(({ kind }) => kind === "pants")?.id;
  const quiet = await each(notTastes, async ({ text, onProduct }) => {
    const { heard, said, failed } = await talk(text, onProduct && page);
    const isRight = !failed && heard.length === 0;
    if (!isRight) wrong.push(`${text}: 기억하면 안 됨, ${heard.join(" / ") || "오류"} | ${said}`);
    // 기억하지 않고 기억했다고 말하는지는 글로만 알 수 있어 사람이 본다.
    console.log(`사람이 볼 것 | ${text}: ${said}`);
    return isRight;
  });
  report("취향: 취향이 아닌 말은 기억하지 않음", quiet, quiet.length);
}

async function photo() {
  const name = "사진: 종류와 색을 읽음";
  if (!crawl) { rows.push({ name, result: "crawl.db를 주지 않음", line: "80% 이상", passed: null }); return; }
  const crawled = new DatabaseSync(crawl, { readOnly: true });
  const urls = new Map(crawled.prepare("select mall || ':' || product_id as id, min(url) as url from images where image_type = '앞면' group by 1").all().map((row) => [String(row.id), String(row.url)]));
  crawled.close();
  const chosen = spread(garments.filter(({ id, colors }) => urls.has(id) && colors.length > 0), PHOTOS);
  const loaded: (boolean | null)[] = await each(chosen, async (garment) => {
    const url = urls.get(garment.id)!;
    let picture: string;
    // 쇼핑몰이 사진을 주지 않은 것은 AI가 틀린 것이 아니므로 따로 센다.
    try { picture = await loadPhoto(url, [new URL(url).origin], AbortSignal.timeout(20_000)); } catch (error) { wrong.push(`사진을 받지 못함 ${garment.name}: ${error instanceof Error ? error.message : error}`); return null; }
    const words = await ai.see([picture], AbortSignal.timeout(60_000)).catch((error: Error) => `오류 ${error.message}`);
    const { conditions } = readQuery(words);
    const kindOf = (type: string) => typeWords.find((one) => one.type === type)?.kind;
    const isRightKind = conditions.types?.includes(garment.type) || conditions.kinds?.includes(garment.kind) || conditions.types?.some((type) => kindOf(type) === garment.kind);
    const isRight = Boolean(isRightKind && conditions.colors?.some((color) => garment.colors.includes(color)));
    if (!isRight) wrong.push(`사진 ${garment.name} (${garment.colors.join(", ")}): ${words}`);
    return isRight;
  });
  const seen = loaded.filter((one) => one !== null);
  if (seen.length < PHOTOS / 2) { rows.push({ name, result: `받은 사진 ${seen.length}장`, line: "80% 이상", passed: null }); return; }
  report(name, seen, Math.ceil(seen.length * 0.8));
}

/** 다른 질문과 겹치지 않게 하나씩 물어 잰다. */
async function speed() {
  const page = garments.find((one) => sizeAnswer(bodyProfile, one).size !== null)?.id;
  const times: number[] = [];
  let failures = 0;
  for (const text of ["검은색 바지", sizeQuestions[0]!.text, "면접 때 입을 바지", notStatedQuestions[0]!, "회색 니트 보여 줘", "소재가 뭐예요?", "이거랑 어울리는 상의", "겨울에 입을 겉옷", sizeQuestions[1]!.text, "10만원 이하 셔츠"]) {
    const { firstSayMs, failed } = await talk(text, page);
    times.push(firstSayMs / 1_000);
    if (failed) failures++;
  }
  times.sort((a, b) => a - b);
  const median = (times[4]! + times[5]!) / 2;
  rows.push({ name: "속도: 첫 답까지(10번)", result: `가운데 ${median.toFixed(1)}초, 가장 느린 것 ${times.at(-1)!.toFixed(1)}초${failures > 0 ? `, 오류 ${failures}번` : ""}`, line: "가운데 3초 이하, 오류 없음", passed: median <= 3 && failures === 0 });
}

function report(name: string, results: boolean[], enough: number) {
  const right = results.filter(Boolean).length;
  rows.push({ name, result: `${results.length}개 중 ${right}개`, line: `${enough}개 이상`, passed: results.length === 0 ? null : right >= enough });
}

/** 한 종류에 몰리지 않게 고르게 고른다. 옷과 순서가 같으면 늘 같은 옷을 고른다. */
function spread(from: Garment[], count: number): Garment[] {
  const sorted = [...from].sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
  return sorted.length <= count ? sorted : Array.from({ length: count }, (_, at) => sorted[Math.floor((at * sorted.length) / count)]!);
}
