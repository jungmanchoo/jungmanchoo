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
