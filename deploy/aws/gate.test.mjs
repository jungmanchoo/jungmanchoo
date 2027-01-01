// stack.yml에 든 CloudFront Function(Gate)을 그대로 꺼내 시험하고, 비밀번호 없이 열리는 길이 없는지 봅니다.
// 사용법: node --test deploy/aws/gate.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const stack = readFileSync(new URL("stack.yml", import.meta.url), "utf8");
const [, code] = stack.match(/^ {6}FunctionCode: \|\n((?: {8}.*\n|\n)+)/m);
assert.match(code, /^\s*import cf from 'cloudfront';/);
const PASSWORD = Buffer.from("team:secret").toString("base64");

/** 함수를 한 번 부른다. stored가 null이면 저장한 비밀번호가 없는 것이다. */
async function ask(uri, headers = {}, stored = PASSWORD) {
  const groups = [];
  const cf = {
    kvs: () => ({ get: async (key) => { if (stored === null || key !== "basic") throw new Error("KeyNotFound"); return stored; } }),
    createRequestOriginGroup: (group) => groups.push(group),
  };
  const handler = new Function("cf", `${code.replace(/^\s*import cf from 'cloudfront';/, "")}\nreturn handler;`)(cf);
  const given = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name, { value }]));
  return { answer: await handler({ request: { uri, headers: given } }), groups };
}
const login = { authorization: `Basic ${PASSWORD}` };

test("비밀번호가 맞을 때만 들어간다", async () => {
  for (const headers of [{}, { authorization: "Basic wrong" }, { authorization: "Basic " }, { authorization: PASSWORD }]) {
    for (const uri of ["/", "/api/products", "/photos/a.jpg", "/photos/3d/a.glb", "/_next/static/a.js"]) {
      const { answer, groups } = await ask(uri, headers);
      assert.equal(answer.statusCode, 401);
      assert.match(answer.headers["www-authenticate"].value, /^Basic /);
      assert.equal(answer.headers["cache-control"].value, "no-store");
      assert.deepEqual(groups, []);
    }
  }
  const { answer } = await ask("/api/products", login);
  assert.equal(answer.uri, "/api/products");
  // 비밀번호를 서버로 넘기지 않는다.
  assert.equal(answer.headers.authorization, undefined);
});

test("저장한 비밀번호가 없거나 비어 있으면 아무도 들어가지 못한다", async () => {
  for (const stored of [null, ""]) {
    for (const authorization of ["Basic ", "Basic null", "Basic undefined"]) assert.equal((await ask("/", { authorization }, stored)).answer.statusCode, 401);
  }
});

test("상품 사진은 AVIF를, 3D 파일은 gzip을 받는 쪽에만 줄인 것을 먼저 찾는다", async () => {
  const smallFirst = [{ originIds: ["small", "original"], failoverCriteria: { statusCodes: [403, 404] } }];
  const cases = [
    ["/photos/a.jpg", "image/avif,image/webp,*/*", "small", smallFirst],
    ["/photos/a.jpg", "image/webp,*/*", "original", []],
    ["/photos/a.jpg", undefined, "original", []],
    ["/photos/a.jpg", undefined, "original", [], "gzip"],
    ["/photos/a.HEIC", "image/avif", "small", smallFirst],
    ["/photos/a.png", "image/avif", "small", smallFirst],
    // gzip만 받는 쪽에 AVIF가 가면 안 된다.
    ["/photos/a.gif", undefined, "original", [], "gzip"],
    ["/photos/a.png", undefined, "original", [], "gzip"],
    ["/photos/3d/out/photo/a.png", "*/*", "small", smallFirst, "gzip"],
    ["/photos/3d/out/photo/a.jpg", "*/*", "small", smallFirst, "gzip, deflate, br"],
    ["/photos/3d/bodies/a.glb", "*/*", "small", smallFirst, "gzip"],
    ["/photos/3d/bodies/a.glb", "image/avif", "original", []],
  ];
  for (const [uri, accept, key, expected, encoding] of cases) {
    const { answer, groups } = await ask(uri, { ...login, ...(accept && { accept }), ...(encoding && { "accept-encoding": encoding }) });
    assert.equal(answer.headers["x-photo"].value, key, `${uri} ${accept}`);
    assert.deepEqual(groups, expected, `${uri} ${accept}`);
  }
  const { answer, groups } = await ask("/api/a.jpg", login);
  assert.equal(answer.headers["x-photo"], undefined);
  assert.deepEqual(groups, []);
});

test("손님이 적어 보낸 x-photo를 믿지 않는다", async () => {
  const { answer } = await ask("/photos/a.jpg", { ...login, accept: "*/*", "x-photo": "small" });
  assert.equal(answer.headers["x-photo"].value, "original");
});

test("모든 behavior에 Gate가 붙어 있다", () => {
  const behaviors = stack.match(/^ +ViewerProtocolPolicy:/gm).length;
  const gates = stack.match(/^ +FunctionAssociations: \[\{EventType: viewer-request, FunctionARN: !GetAtt Gate\.FunctionARN\}\]$/gm).length;
  assert.ok(behaviors >= 3);
  assert.equal(gates, behaviors);
});

// 이름이 name인 자원의 줄들. 다음 자원이나 주석 앞까지다.
const resource = (name) => stack.match(new RegExp(`^  ${name}:\\n((?:    .*\\n|\\n)+)`, "m"))[1];

test("서버를 켜는 함수는 우리 CloudFront만 부르고, 이 서버를 켜는 것 말고는 하지 못한다", () => {
  assert.match(resource("WakerUrl"), /AuthType: AWS_IAM,/);
  assert.match(resource("WakerAccess"), /OriginAccessControlOriginType: lambda, SigningBehavior: always/);
  assert.equal(stack.match(/Type: AWS::Lambda::Url\n/g).length, 1);
  const allowed = [...stack.matchAll(/^  (\w+):\n    Type: AWS::Lambda::Permission\n/gm)].map(([, name]) => resource(name));
  assert.deepEqual(allowed.map((text) => text.match(/Action: (.+)/)[1]).sort(), ["lambda:InvokeFunction", "lambda:InvokeFunctionUrl"]);
  for (const text of allowed) {
    assert.match(text, /^ +Principal: cloudfront\.amazonaws\.com$/m);
    assert.match(text, /^ +SourceArn: !Sub "arn:aws:cloudfront::\$\{AWS::AccountId\}:distribution\/\$\{Site\}"$/m);
  }
  const role = resource("WakerRole");
  // 다른 정책을 붙이거나 Action을 여러 줄로 적으면 아래에서 못 본다.
  assert.doesNotMatch(role, /ManagedPolicyArns|NotAction|Action:\s*$/m);
  assert.deepEqual([...role.matchAll(/Action: (\[[^\]]*\]|"[^"]*"|[^,}\n]+)/g)].map(([, value]) => value.replaceAll('"', "")), [
    "sts:AssumeRole",
    "ec2:StartInstances",
    "cloudwatch:PutMetricData",
    "[logs:CreateLogStream, logs:PutLogEvents]",
  ]);
  assert.ok(role.includes('"logs:PutLogEvents"], Resource: !GetAtt WakerLogs.Arn}\n'));
  assert.match(role, /Action: "ec2:StartInstances", Resource: !Sub "arn:aws:ec2:[^"*]+:instance\/\$\{Server\}"\}/);
  // 서명하지 않으면 함수가 403으로 막아 서버가 켜지지 않는다.
  assert.match(stack, /^ +- Id: waker\n +DomainName: .*WakerUrl\.FunctionUrl.*\n +OriginAccessControlId: !Ref WakerAccess$/m);
  // 손님의 쿠키와 글을 함수에 넘기지 않는다.
  const [waking] = stack.match(/^ {10}- PathPattern: \/waking\n(?: {12}.*\n)+/m);
  assert.match(waking, /AllowedMethods: \[GET, HEAD\]\n/);
  assert.doesNotMatch(waking, /OriginRequestPolicyId/);
});

test("아침 예약은 서버를 켜 두기 시작한 뒤에 켜는 함수만 부른다", () => {
  const morning = resource("Morning");
  const [, minute, hour] = morning.match(/ScheduleExpression: cron\((\d+) (\d+) \* \* \? \*\)\n +ScheduleExpressionTimezone: Asia\/Seoul\n/);
  const idle = readFileSync(new URL("idle.sh", import.meta.url), "utf8");
  const [, from] = idle.match(/\$now < (\d{4}) \|\|/);
  // idle.sh는 UTC로 본다. 멈추는 데 30초쯤 걸려서 5분은 떨어져 있어야 한다.
  const wake = (Number(hour) - 9) * 60 + Number(minute);
  assert.ok(wake - (Number(from.slice(0, 2)) * 60 + Number(from.slice(2))) >= 5);
  assert.ok(wake < 60, "10시 전에 켜져야 합니다");
  const [, input] = morning.match(/Arn: !GetAtt Waker\.Arn, RoleArn: !GetAtt MorningRole\.Arn, Input: '(.+)'\}/);
  assert.deepEqual(JSON.parse(input), { source: "schedule" });
  assert.doesNotMatch(morning, /State:/);
  const role = resource("MorningRole");
  assert.deepEqual(role.match(/Principal: .+/g), ["Principal: {Service: scheduler.amazonaws.com}"]);
  assert.doesNotMatch(role, /ManagedPolicyArns|NotAction|Action:\s*$/m);
  assert.deepEqual([...role.matchAll(/Action: "([^"]+)"/g)].map(([, action]) => action), ["sts:AssumeRole", "lambda:InvokeFunction"]);
  assert.ok(role.includes('Action: "lambda:InvokeFunction", Resource: !GetAtt Waker.Arn}'));
});

test("백업과 사진 줄이기는 23시에 시작해, 멈출 수 있는 자정까지 켜진 서버에서 돈다", () => {
  const at = (path) => readFileSync(new URL(path, import.meta.url), "utf8").match(/^OnCalendar=\*-\*-\* (.+)$/m)[1];
  assert.equal(at("../systemd/jungmanchoo-backup.timer"), "14:00:00 UTC");
  assert.equal(at("jungmanchoo-small@avif.timer"), "14:10:00 UTC");
});

test("서버에 닿지 못할 때만 켜는 화면을 보여 주고 기억해 두지 않는다", () => {
  const pages = stack.match(/^ +- \{ErrorCode: .*\}$/gm).map((line) => line.trim());
  // 503은 api가 스스로 답하므로 넣으면 안 된다.
  assert.deepEqual(pages, [502, 504].map((code) => `- {ErrorCode: ${code}, ResponseCode: 503, ResponsePagePath: /waking, ErrorCachingMinTTL: 0}`));
});

test("서버 안에서 전원을 꺼도 디스크가 지워지지 않는다", () => {
  assert.match(resource("Server"), /^ +InstanceInitiatedShutdownBehavior: stop$/m);
});

/** 켜는 화면의 스크립트를 돌린다. answers는 주소마다 차례로 받을 상태이고, 마지막 것이 되풀이된다. */
async function wait(address, answers, minutes = 1) {
  const [, script] = resource("Waker").match(/<script>\n([\s\S]+?)<\/script>/);
  const went = [], words = {}, timers = [];
  let now = 0;
  const url = new URL(address);
  const run = new Function("location", "fetch", "setTimeout", "document", "Date", "AbortSignal", script);
  run(
    { pathname: url.pathname, href: url.href, reload: () => went.push("reload"), replace: (to) => went.push(to) },
    async (to) => { const list = answers[to] ?? [0]; const status = list.length > 1 ? list.shift() : list[0]; if (!status) throw new TypeError("no answer"); return { status }; },
    (next, after) => timers.push([next, after]),
    { getElementById: (id) => (words[id] ??= {}) },
    { now: () => now },
    AbortSignal,
  );
  while (timers.length && now <= minutes * 60_000) { const [next, after] = timers.shift(); now += after; await next(); }
  return { went, words, asking: timers.length > 0 };
}

test("켜는 화면은 서버가 답하면 보려던 주소를 다시 연다", async () => {
  const page = "https://shop.example/products/1?a=b";
  assert.deepEqual((await wait(page, { "/api/health": [503, 0, 200], [page]: [200] })).went, ["reload"]);
  // 켜진 뒤에도 없는 주소면 404다. 기다리게 하지 않는다.
  assert.deepEqual((await wait(page, { "/api/health": [200], [page]: [404] })).went, ["reload"]);
  // api만 켜졌으면 더 기다린다.
  const half = await wait(page, { "/api/health": [200], [page]: [503] });
  assert.deepEqual([half.went, half.asking], [[], true]);
  assert.deepEqual((await wait("https://shop.example/waking", { "/api/health": [200], "/": [200] })).went, ["/"]);
});

test("켜는 화면은 10분이 지나면 그만 묻고 알리라고 적는다", async () => {
  const { went, words, asking } = await wait("https://shop.example/", {}, 15);
  assert.deepEqual([went, asking], [[], false]);
  assert.match(words.text.textContent, /관리자에게 알려 주세요/);
});

test("개발하는 동안 사진과 3D 파일은 CloudFront와 브라우저가 매번 바뀌었는지 묻는다", () => {
  const [photos] = stack.match(/^ {10}- PathPattern: \/photos\/\*\n(?: {12}.*\n)+/m);
  assert.match(photos, /CachePolicyId: !Ref PhotosCache\n +ResponseHeadersPolicyId: !Ref PhotosFresh\n/);
  assert.match(stack, /^ {8}MinTTL: 0\n {8}DefaultTTL: 0\n/m);
  assert.match(stack, /^  PhotosFresh:\n(?: {4}.*\n)*? +CustomHeadersConfig: \{Items: \[\{Header: Cache-Control, Value: no-cache, Override: true\}\]\}\n/m);
});

test("서버로 가는 behavior는 모두 손님의 주소를 넘긴다", () => {
  // 앞단(front.conf)은 CloudFront-Viewer-Address가 없으면 400으로 막는다. 이 정책이 없으면 화면의 CSS와 JS가 열리지 않는다.
  const toServer = stack.split(/(?=TargetOriginId: )/).filter((part) => part.startsWith("TargetOriginId: server\n"));
  assert.equal(toServer.length, 2);
  for (const part of toServer) assert.match(part, /^ +OriginRequestPolicyId: 33f36d7e-f396-46d9-90e0-52428a34d9dc /m);
});

test("서버는 CloudFront의 그룹에서 온 것만, DB는 서버에서 온 것만 받는다", () => {
  // 127.0.0.1/32는 DB가 밖으로 나가지 못하게 막는 줄이다.
  assert.doesNotMatch(stack, /CidrIp: (?!127\.0\.0\.1\/32\})|CidrIpv6|SourcePrefixListId/);
  assert.equal(stack.match(/SourceSecurityGroupId:/g).length, 2);
  assert.match(stack, /^ +PubliclyAccessible: false$/m);
  assert.match(stack, /BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true/);
});

test("팀원은 AWS에 들어올 수 있고, 자기 계정 말고는 고치지 못한다", () => {
  const [team] = stack.match(/^  Team:\n(?:    .*\n|\n)+/m);
  assert.deepEqual(team.match(/arn:aws:iam::aws:policy\/\w+/g), ["arn:aws:iam::aws:policy/SignInLocalDevelopmentAccess", "arn:aws:iam::aws:policy/IAMUserChangePassword"]);
  // 모든 Action을 견준다. iam:만 보면 "*"나 ssm:SendCommand(서버의 셸)가 들어와도 모른다.
  assert.deepEqual([...team.matchAll(/Action: (\[[^\]]*\]|"[^"]*"|[^,}\n]+)/g)].map(([, value]) => value.replaceAll('"', "")), [
    "ssm:StartSession",
    "[ssm:TerminateSession, ssm:ResumeSession, ssmmessages:OpenDataChannel]",
    "[logs:DescribeLogStreams, logs:GetLogEvents, logs:FilterLogEvents, logs:StartLiveTail]",
    "logs:DescribeLogGroups",
    "s3:ListBucket",
    "[s3:GetObject, s3:PutObject]",
    "iam:CreateVirtualMFADevice",
    "[iam:GetUser, iam:ListMFADevices, iam:EnableMFADevice, iam:ResyncMFADevice]",
  ]);
  assert.equal(team.match(/Effect: Allow/g).length, 8);
  // 원본 사진 폴더만 연다. 줄인 사진(small/)과 버킷 전체는 열지 않는다.
  assert.ok(team.includes('Action: ["s3:GetObject", "s3:PutObject"], Resource: !Sub "${Photos.Arn}/original/photos/*"}\n'));
  // 다른 곳에서 이 그룹에 정책을 더하지 않는다. 한 번은 Outputs의 TeamGroup이다.
  assert.equal(stack.match(/!(Ref|GetAtt) Team\b|\$\{Team[.}]/g).length, 1);
  assert.match(team, /Action: s3:ListBucket\n +Resource: !GetAtt Photos\.Arn\n +Condition: \{StringLike: \{"s3:prefix": "original\/photos\/\*"\}\}\n/);
  assert.match(team, /ResyncMFADevice"\]\n +Resource: !Sub "arn:aws:iam::\$\{AWS::AccountId\}:user\/\$\{!aws:username\}"\n/);
});

test("함수가 쓰는 이름이 템플릿과 같고, 팀원은 DB를 여는 문서만 쓴다", () => {
  for (const line of ["Headers: [x-photo]", "- Id: small", "- Id: original"]) assert.ok(stack.includes(line), line);
  assert.deepEqual(stack.match(/:document\/.*/g), [':document/${DbDoor}"']);
  // 앞의 것이 없으면 문서를 적지 않고 셸을 얻고, 뒤의 것이 없으면 남의 접속을 이어받는다.
  assert.match(stack, /^ +Condition: \{BoolIfExists: \{"ssm:SessionDocumentAccessCheck": "true"\}\}$/m);
  assert.match(stack, /^ +Condition: \{StringEquals: \{"ssm:resourceTag\/aws:ssmmessages:session-id": "\$\{aws:userid\}"\}\}$/m);
});
