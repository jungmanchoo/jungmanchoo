"""stack.yml에 든 함수(Waker)를 그대로 꺼내 가짜 boto3로 시험합니다. AWS를 부르지 않습니다.

사용법: python3 deploy/aws/waker_test.py
"""
import contextlib
import io
import os
import re
import sys
import textwrap
import types
import unittest
from pathlib import Path
from unittest import mock

STACK = (Path(__file__).parent / "stack.yml").read_text(encoding="utf-8")
CODE = textwrap.dedent(re.search(r"^        ZipFile: \|\n((?: {10}.*\n|\n)+)", STACK, re.M)[1])
VISIT = {"version": "2.0", "rawPath": "/waking", "requestContext": {"http": {"method": "GET", "path": "/waking"}}}
SCHEDULE = {"source": "schedule"}


class Refused(Exception):
    """botocore의 ClientError처럼 까닭을 response에 담은 오류"""

    def __init__(self, code):
        super().__init__(code)
        self.response = {"Error": {"Code": code}}


class NoAnswer(Exception):
    """botocore의 ReadTimeoutError처럼 response가 있지만 비어 있는 오류"""

    response = None


class Waker(unittest.TestCase):
    def call(self, event, error=None, metric_error=None):
        """함수를 한 번 부르고 답, 오류, 켜 달라고 한 서버, 센 실패를 돌려준다."""
        started, counted = [], []

        def start_instances(InstanceIds):
            started.extend(InstanceIds)
            if error:
                raise error

        def put_metric_data(Namespace, MetricData):
            if metric_error:
                raise metric_error
            counted.append((Namespace, [(one["MetricName"], one["Value"]) for one in MetricData]))

        clients = {
            "ec2": types.SimpleNamespace(start_instances=start_instances),
            "cloudwatch": types.SimpleNamespace(put_metric_data=put_metric_data),
        }

        def client(name, config):
            # 켜기와 세기가 모두 답을 받지 못해도 함수가 끝나기 전에 화면을 돌려줘야 한다.
            tries = config["retries"]["total_max_attempts"] * (config["connect_timeout"] + config["read_timeout"])
            self.assertLess(2 * tries, int(re.search(r"^      Timeout: (\d+)$", STACK, re.M)[1]))
            return clients[name]

        modules = {"boto3": types.SimpleNamespace(client=client), "botocore": types.ModuleType("botocore"), "botocore.config": types.SimpleNamespace(Config=dict)}
        code = {}
        with mock.patch.dict(sys.modules, modules), \
                mock.patch.dict(os.environ, SERVER="i-1", NAMESPACE="shop"), contextlib.redirect_stdout(io.StringIO()):
            exec(CODE, code)
            try:
                answer, raised = code["handler"](event, None), None
            except Exception as problem:
                answer, raised = None, problem
        self.assertEqual(started, ["i-1"])
        return answer, raised, counted

    def assert_page(self, answer):
        self.assertEqual(answer["statusCode"], 200)
        self.assertEqual(answer["headers"], {"content-type": "text/html; charset=utf-8", "cache-control": "no-store"})
        self.assertIn("서버를 켜는 중입니다", answer["body"])

    FAILURE = [("shop", [("wake_failures", 1)])]

    def test_손님이_오면_서버를_켜고_화면을_돌려준다(self):
        answer, raised, counted = self.call(VISIT)
        self.assert_page(answer)
        self.assertEqual((raised, counted), (None, []))

    def test_멈추는_중에_온_손님은_화면을_받고_실패로_세지_않는다(self):
        answer, raised, counted = self.call(VISIT, Refused("IncorrectInstanceState"))
        self.assert_page(answer)
        self.assertEqual((raised, counted), (None, []))

    def test_켜지_못해도_손님은_화면을_받고_실패로_센다(self):
        for error in (Refused("InsufficientInstanceCapacity"), Refused("UnauthorizedOperation"), NoAnswer()):
            with self.subTest(error=error):
                answer, raised, counted = self.call(VISIT, error)
                self.assert_page(answer)
                self.assertEqual((raised, counted), (None, self.FAILURE))

    def test_실패를_세지_못해도_손님은_화면을_받는다(self):
        answer, raised, _ = self.call(VISIT, Refused("InsufficientInstanceCapacity"), metric_error=TimeoutError())
        self.assert_page(answer)
        self.assertIsNone(raised)

    def test_아침_예약이_켜면_조용히_끝난다(self):
        _, raised, counted = self.call(SCHEDULE)
        self.assertEqual((raised, counted), (None, []))

    def test_아침_예약이_켜지_못하면_세고_오류로_끝나_다시_불린다(self):
        for code in ("IncorrectInstanceState", "InsufficientInstanceCapacity"):
            with self.subTest(code=code):
                error = Refused(code)
                _, raised, counted = self.call(SCHEDULE, error)
                self.assertIs(raised, error)
                self.assertEqual(counted, self.FAILURE)


if __name__ == "__main__":
    unittest.main()
