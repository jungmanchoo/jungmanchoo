// 빌드한 앱을 켜고 /screens에 있는 모든 화면을 Chrome으로 열어 봅니다. 먼저 pnpm build를 합니다.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import { createServer } from "node:net";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const web = fileURLToPath(new URL("..", import.meta.url));

test("모든 화면이 오류 없이 내용을 보여 준다", { timeout: 600_000 }, async (t) => {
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
