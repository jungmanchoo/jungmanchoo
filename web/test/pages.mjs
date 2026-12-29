// 빌드한 앱을 켜고 /screens에 있는 모든 화면과, 로그인한 뒤에 껄룩이가 다시 답하는지를 Chrome으로 봅니다. 먼저 pnpm build를 합니다.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import { createServer } from "node:net";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const web = fileURLToPath(new URL("..", import.meta.url));

/** 빌드한 앱과 Chrome을 켠다. 테스트가 끝나면 둘 다 끈다. */
async function openApp(t) {
  const server = `${web}.next/standalone/server.js`;
  assert.ok(existsSync(server), "빌드가 없습니다. 먼저 pnpm build를 실행합니다.");
  // standalone 서버는 정적 파일을 옮겨 주어야 내보냅니다. Dockerfile과 같은 자리에 둡니다.
  cpSync(`${web}.next/static`, `${web}.next/standalone/.next/static`, { recursive: true });
  cpSync(`${web}public`, `${web}.next/standalone/public`, { recursive: true });

  const port = await new Promise((resolve) => {
    const probe = createServer().listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
  });
  const app = spawn(process.execPath, [server], { env: { ...process.env, NODE_ENV: "production", PORT: String(port), HOSTNAME: "127.0.0.1" }, stdio: ["ignore", "ignore", "inherit"] });
  t.after(() => app.kill());
  const base = `http://127.0.0.1:${port}`;
  for (let tries = 0; !(await fetch(base).then((answer) => answer.ok, () => false)); tries++) {
    assert.ok(tries < 300 && app.exitCode === null, "앱 서버가 켜지지 않았습니다.");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const context = await browser.newContext();
  // 바깥 서버(글꼴)가 느리거나 끊겨도 결과가 달라지지 않게 빈 답을 줍니다.
  await context.route((url) => url.origin !== base, (route) => route.fulfill({ contentType: "text/css", body: "" }));
  return { base, context };
}

test("모든 화면이 오류 없이 내용을 보여 준다", { timeout: 600_000 }, async (t) => {
  const { base, context } = await openApp(t);
  const first = await context.newPage();
  await first.goto(`${base}/screens`);
  await first.getByRole("button", { name: "손님과 가게 채우기" }).click();
  await first.getByRole("button", { name: "다 채웠어요" }).waitFor();
  const links = await first.locator("main a[href]").evaluateAll((all) => all.map((link) => link.getAttribute("href")));
  await first.close();
  const paths = [...new Set(["/screens", ...links])];
  // 지금은 50개쯤입니다. 목록이 비거나 크게 줄면 알아차리려고 둡니다.
  assert.ok(paths.length >= 40, `/screens에서 모은 주소가 ${paths.length}개뿐입니다.`);

  const broken = [];
  for (const path of paths) {
    const page = await context.newPage();
    const problems = [];
    page.on("pageerror", (error) => problems.push(`잡히지 않은 오류: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const { url } = message.location();
      // 3D 옷 목록(/photos/3d/)은 팀 서버에만 있고 레포에는 올리지 않아 404가 납니다.
      if (url.startsWith(`${base}/photos/3d/`) && message.text().includes("404")) return;
      // 아이콘 파일이 아직 없어 브라우저가 저절로 부르는 주소만 404가 납니다.
      if (url === `${base}/favicon.ico` && message.text().includes("404")) return;
      problems.push(`콘솔 오류: ${message.text()} ${url}`);
    });
    try {
      const answer = await page.goto(base + path);
      if (answer.status() >= 400) problems.push(`문서 상태 ${answer.status()}`);
      // 화면은 브라우저에서 그려지므로, 내용이 보이고 불러오는 중 표시가 사라질 때까지 기다립니다.
      // 목록의 다음 쪽 자리는 스크롤하기 전에는 남아 있으므로, 창 안에 있는 표시만 봅니다.
      await page.waitForFunction(() => {
        const main = document.querySelector("main");
        return main?.innerText.trim() && [...main.querySelectorAll('[aria-label$="불러오는 중"]')].every((box) => box.getBoundingClientRect().top >= innerHeight);
      }, null, { timeout: 10_000 }).catch(() => problems.push("main 영역에 내용이 보이지 않습니다"));
      // 내용이 보인 바로 뒤에 도는 effect의 오류까지 받습니다.
      await page.waitForTimeout(250);
      const text = await page.locator("body").innerText();
      if (/This page couldn’t load|This page could not be found/.test(text)) problems.push("Next의 오류 화면");
    } catch (error) {
      problems.push(error.message);
    }
    await page.close();
    if (problems.length) broken.push(`${path}\n  ${problems.join("\n  ")}`);
  }
  t.diagnostic(`화면 주소 ${paths.length}개를 열었습니다`);
  assert.equal(broken.length, 0, `깨진 화면 ${broken.length}개:\n${broken.join("\n")}`);
});

// 상품 화면에서 묻고, 필요하면 다른 화면으로 옮긴 뒤 로그인한다.
async function askAndLogin(page, base, move = async () => {}) {
  const clerk = page.getByRole("complementary", { name: "점원 껄룩이" });
  await page.goto(`${base}/products/slacks`);
  await clerk.getByRole("button", { name: "껄룩이에게 말하기" }).press("Enter");
  await clerk.getByLabel("껄룩이에게 할 말").fill("저한테 맞아요?");
  await clerk.getByLabel("껄룩이에게 할 말").press("Enter");
  await clerk.getByRole("button", { name: "내 치수 알려 주기" }).waitFor();
  await move(clerk);
  await page.getByRole("link", { name: "로그인", exact: true }).first().click();
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  return clerk;
}

test("상품 화면에서 묻고 로그인하면 껄룩이가 그 상품을 두고 다시 답한다", { timeout: 60_000 }, async (t) => {
  const { base, context } = await openApp(t);
  const page = await context.newPage();
  const clerk = await askAndLogin(page, base);
  await page.waitForURL(`${base}/products/slacks`);
  // 어느 상품인지 알고 답했을 때만 담는 단추가 나온다.
  await clerk.getByRole("button", { name: /담기$/ }).waitFor({ timeout: 10_000 });
});

test("물은 화면이 아닌 곳으로 돌아오면 못 한 답만 걷어 내고 다시 묻지 않는다", { timeout: 60_000 }, async (t) => {
  const { base, context } = await openApp(t);
  const page = await context.newPage();
  const clerk = await askAndLogin(page, base, async (clerk) => {
    await clerk.getByRole("button", { name: "말풍선 닫기" }).click();
    await page.getByRole("link", { name: /^장바구니/ }).first().click();
    await page.waitForURL(`${base}/cart`);
  });
  await page.waitForURL(`${base}/cart`);
  // 다시 묻는다면 돌아오자마자 말풍선이 열린다.
  await page.waitForTimeout(1500);
  assert.equal(await clerk.getByLabel("껄룩이에게 할 말").count(), 0, "다시 물었습니다.");
  await clerk.getByRole("button", { name: "껄룩이에게 말하기" }).press("Enter");
  await clerk.getByText("어서 오세요! 어떤 옷 찾으세요?").waitFor({ timeout: 10_000 });
});
