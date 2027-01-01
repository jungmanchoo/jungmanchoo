// rsyslog가 만드는 로그가 빠짐없이 CloudWatch로 가는지, 서버의 권한이 그 밖의 곳에 쓰지 못하는지 봅니다.
// 사용법: node --test deploy/aws/logs.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const stack = read("stack.yml");
const agent = JSON.parse(read("cloudwatch-agent.json"));
const [, list] = read("../logs/rsyslog.conf").match(/^if \$programname == \[(.+)\] then/m);
const programs = [...list.matchAll(/"([^"]+)"/g)].map(([, name]) => name);

// 이름이 name인 자원의 줄들. 다음 자원이나 주석, 빈 줄 앞까지다.
const resource = (name) => stack.match(new RegExp(`^  ${name}:\\n((?:    .*\\n)+)`, "m"))[1];
// waker는 서버 밖에서 도는 함수의 것이라 rsyslog와 서버의 권한에 없어야 한다.
const { waker, ...groups } = Object.fromEntries(
  [...stack.matchAll(/^  (\w+):\n    Type: AWS::Logs::LogGroup\n    Properties: \{LogGroupName: !Sub "\/\$\{AWS::StackName\}\/([\w-]+)", RetentionInDays: 14\}$/gm)]
    .map(([, id, name]) => [name, id]),
);

test("rsyslog의 로그마다 agent의 항목과 14일 보관하는 로그 그룹이 있다", () => {
  assert.ok(programs.includes("jungmanchoo-small"), "사진을 줄이는 작업의 로그가 파일로 남지 않습니다");
  const names = programs.map((program) => program.replace(/^jungmanchoo-/, ""));
  assert.deepEqual(
    agent.logs.logs_collected.files.collect_list,
    // retention_in_days를 적으면 서버에 logs:PutRetentionPolicy가 있어야 한다.
    names.map((name) => ({ file_path: `/var/log/jungmanchoo/jungmanchoo-${name}.log`, log_group_name: `/jungmanchoo/${name}`, log_stream_name: "{instance_id}" })),
  );
  assert.deepEqual(Object.keys(groups).sort(), [...names].sort());
  assert.equal(waker, "WakerLogs");
  assert.equal(stack.match(/Type: AWS::Logs::LogGroup/g).length, names.length + 1);
});

test("서버는 그 로그 그룹과 우리 namespace에만 쓴다", () => {
  const role = resource("ServerRole");
  assert.deepEqual(role.match(/arn:aws:iam::aws:policy\/[\w/-]+/g), ["arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"]);
  assert.doesNotMatch(stack, /Type: AWS::IAM::(Policy|ManagedPolicy|RolePolicy)/);
  assert.doesNotMatch(role, /NotAction/);
  // 여러 줄로 적은 Action 목록은 아래에서 못 본다.
  assert.doesNotMatch(role, /Action:\s*$/m);
  for (const [value] of role.matchAll(/Action: (\[[^\]]*\]|"[^"]*"|[^,}\n]+)/g)) assert.ok(!value.includes("*"), value);
  assert.deepEqual(role.match(/(logs|cloudwatch):[A-Z*]\w*\*?/g), ["logs:CreateLogStream", "logs:PutLogEvents", "cloudwatch:PutMetricData"]);

  const [, resources] = role.match(/Action: \["logs:CreateLogStream", "logs:PutLogEvents"\]\n +Resource:\n((?: {18}- .*\n)+)/);
  assert.deepEqual(resources.trim().split("\n").map((line) => line.trim()).sort(), Object.values(groups).map((id) => `- !GetAtt ${id}.Arn`).sort());
  assert.match(role, /Action: cloudwatch:PutMetricData\n +Resource: "\*"\n +Condition: \{StringEquals: \{"cloudwatch:namespace": !Ref "AWS::StackName"\}\}\n/);
});

test("지표는 디스크와 메모리 하나씩이고, 알림이 보는 이름과 같다", () => {
  const { namespace, append_dimensions, aggregation_dimensions, metrics_collected } = agent.metrics;
  assert.equal(namespace, "jungmanchoo");
  assert.deepEqual(append_dimensions, { InstanceId: "${aws:InstanceId}" });
  assert.deepEqual(aggregation_dimensions, [["InstanceId"]]);
  // drop_original_metrics가 없으면 디스크 지표가 경로와 파일 시스템마다 하나씩 더 생긴다.
  assert.deepEqual(metrics_collected, {
    disk: { resources: ["/"], measurement: ["used_percent"], drop_device: true, drop_original_metrics: ["used_percent"] },
    mem: { measurement: ["mem_used_percent"] },
  });
  for (const [alarm, metric] of [["DiskAlarm", "disk_used_percent"], ["SilentAlarm", "disk_used_percent"], ["MemoryAlarm", "mem_used_percent"]]) {
    const body = resource(alarm);
    assert.ok(body.includes("Namespace: !Ref AWS::StackName\n"), alarm);
    assert.ok(body.includes(`MetricName: ${metric}\n`), alarm);
    assert.ok(body.includes("Dimensions: [{Name: InstanceId, Value: !Ref Server}]"), alarm);
  }
});

test("api가 ERROR를 남기면 알리고, 다른 줄은 세지 않는다", () => {
  const filter = resource("ApiErrors");
  assert.ok(filter.includes("LogGroupName: !Ref ApiLogs\n"));
  // 큰따옴표로 묶은 조건은 그 글자가 그대로 든 줄을 찾는다.
  const [, words] = filter.match(/FilterPattern: '"([^"]+)"'\n/);
  const line = "2026-12-31T13:08:13.6+00:00 host jungmanchoo-api[1]: ";
  assert.ok(`${line}#033[31m[Nest] 1  - #033[39m12/31/2026, 1:08:13 PM #033[31m  ERROR#033[39m #033[38;5;3m[ErrorFilter] #033[39m`.includes(words));
  assert.ok(!`${line}#033[32m[Nest] 1  - #033[39m12/31/2026, 1:08:13 PM #033[32m    LOG#033[39m #033[38;5;3m[NestFactory] #033[39m`.includes(words));
  assert.ok(!`${line}  code: 'INTERNAL_SERVER_ERROR'`.includes(words));

  const [, metric] = filter.match(/MetricName: (\w+)/);
  const alarm = resource("ApiAlarm");
  for (const part of [`MetricName: ${metric}\n`, "Namespace: !Ref AWS::StackName\n", "AlarmActions: [!Ref Alerts]\n"]) assert.ok(alarm.includes(part), part);
});

test("멈춘 서버에는 조용하고, 켜진 서버의 디스크 지표가 끊기면 알린다", () => {
  const alarm = resource("SilentAlarm");
  // StatusCheckFailed의 값은 정상일 때 0이다. 개수를 세지 않으면 agent가 죽어도 울리지 않는다.
  assert.equal(alarm.match(/Stat: SampleCount\n/g).length, 2);
  for (const part of ["Expression: IF(up, disk, 0)\n", "MetricName: StatusCheckFailed\n", "ComparisonOperator: LessThanThreshold\n", "TreatMissingData: notBreaching\n"]) assert.ok(alarm.includes(part), part);
});

test("deploy.sh가 남긴 FAIL 줄만 세고, 이어질 때 알린다", () => {
  const filter = resource("SiteFailures");
  assert.ok(filter.includes("LogGroupName: !Ref DeployLogs\n"));
  const [, words] = filter.match(/FilterPattern: '"([^"]+)"'\n/);
  const [, said] = read("../deploy.sh").match(/echo "(FAIL [^$]+)\$/);
  const line = "2026-12-31T16:33:50.2+00:00 host jungmanchoo-deploy[5758]: ";
  assert.ok(`${line}${said}`.includes(words));
  assert.ok(!`${line}web: 새 버전이 켜졌습니다.`.includes(words));
  assert.ok(!`${line}web: FAIL `.includes(words));
  const alarm = resource("SiteAlarm");
  for (const part of ["AlarmActions: [!Ref Alerts]\n", "MetricName: site_failures\n", "EvaluationPeriods: 4\n", "DatapointsToAlarm: 3\n", "TreatMissingData: notBreaching\n"]) assert.ok(alarm.includes(part), part);
  assert.ok(filter.includes("MetricName: site_failures,"));
});

test("켜지 못한 것을 Waker가 센 이름 그대로 본다", () => {
  const [, name] = stack.match(/"MetricName": "(\w+)"/);
  for (const part of [`MetricName: ${name}\n`, "AlarmActions: [!Ref Alerts]\n"]) assert.ok(resource("WakeAlarm").includes(part), part);
});

test("AlertEmail이 비어 있으면 알림과 예산을 만들지 않는다", () => {
  const made = [...stack.matchAll(/^  (\w+):\n    Type: AWS::(SNS::Topic|CloudWatch::Alarm|Logs::MetricFilter|Budgets::Budget)\n(.*)$/gm)];
  assert.equal(made.length, 14);
  for (const [, id, , next] of made) assert.equal(next, "    Condition: HasAlerts", id);
  assert.match(stack, /^  AlertEmail:\n    Type: String\n    Default: ""$/m);
});

test("대시보드에 알림이 모두 나오고, 그리는 지표가 있는 것이다", () => {
  const [, text] = resource("Dashboard").match(/DashboardBody: !Sub \|\n([\s\S]+)/);
  const [alarms, ...graphs] = JSON.parse(text).widgets;
  const made = [...stack.matchAll(/^  (\w+):\n    Type: AWS::CloudWatch::Alarm$/gm)].map(([, name]) => `\${${name}.Arn}`);
  assert.deepEqual([...alarms.properties.alarms].sort(), made.sort());
  const ours = graphs.flatMap(({ properties }) => properties.metrics).filter(([space]) => space === "${AWS::StackName}").map(([, name]) => name);
  assert.deepEqual(ours.sort(), ["api_errors", "disk_used_percent", "mem_used_percent", "small_failures"]);
  for (const name of ours) assert.match(stack, new RegExp(`MetricName: ${name}\\b`));
  for (const { properties } of graphs) assert.equal(properties.region, properties.metrics[0][0] === "AWS/CloudFront" ? "us-east-1" : "${AWS::Region}", properties.title);
});
