"""env.py를 가짜 Parameter Store로 시험합니다. AWS를 부르지 않습니다.

사용법: python3 deploy/aws/env_test.py
"""
import contextlib
import io
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import env


class FakeStore:
    def __init__(self, **values):
        self.values = values

    def get_paginator(self, name):
        assert name == "get_parameters_by_path"
        return self

    def paginate(self, Path, Recursive, WithDecryption):
        # stack.yml의 ServerRole이 허락하는 주소와 같은지 본다. 복호화하지 않으면 암호문이 온다.
        assert Path == "/shop/env"
        assert Recursive
        # 한 쪽에 하나씩 준다. 첫 쪽만 읽으면 테스트가 실패한다.
        return [
            {"Parameters": [{"Name": f"{Path}/{name}", "Value": value if WithDecryption else "AQICAH"}]}
            for name, value in self.values.items()
        ] or [{"Parameters": []}]


class Env(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)

    def run_env(self, **values):
        """화면에 나온 것을 돌려준다. 멈췄으면 그 까닭이다."""
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            try:
                env.run(FakeStore(**values), "shop", self.folder)
            except SystemExit as error:
                return f"멈춤: {error}"
        return out.getvalue()

    def files(self):
        return {path.name: path.read_text() for path in self.folder.iterdir()}

    def test_모든_쪽을_받은_그대로_적고_이름만_보여_준다(self):
        values = {"api.env": "KEY=a$b'\"c\n# 비밀", "clerk.env": "K=1\r\n", "backup.env": "P=2\n", "alert.env": "T=3"}
        self.assertEqual(self.run_env(**values), "alert.env\napi.env\nbackup.env\nclerk.env\n")
        self.assertEqual({p.name: p.read_bytes().decode() for p in self.folder.iterdir()}, values)

    def test_관리자만_읽는다(self):
        old = os.umask(0)
        self.addCleanup(os.umask, old)
        self.run_env(**{"api.env": "KEY=1"})
        self.assertEqual((self.folder / "api.env").stat().st_mode & 0o777, 0o600)

    def test_바뀐_것만_다시_적고_없는_것은_그대로_둔다(self):
        self.run_env(**{"api.env": "KEY=1", "clerk.env": "KEY=1", "alert.env": "KEY=1"})
        kept = (self.folder / "api.env").stat().st_ino
        self.assertEqual(self.run_env(**{"api.env": "KEY=1", "clerk.env": "KEY=2"}), "clerk.env\n")
        self.assertEqual(self.files(), {"api.env": "KEY=1", "clerk.env": "KEY=2", "alert.env": "KEY=1"})
        self.assertEqual((self.folder / "api.env").stat().st_ino, kept)

    def test_누구나_읽던_파일은_내용이_같아도_닫는다(self):
        self.run_env(**{"api.env": "KEY=1"})
        (self.folder / "api.env").chmod(0o644)
        self.assertEqual(self.run_env(**{"api.env": "KEY=1"}), "api.env\n")
        self.assertEqual((self.folder / "api.env").stat().st_mode & 0o777, 0o600)

    def test_잘못된_것이_있으면_하나도_적지_않고_값도_보여_주지_않는다(self):
        (self.folder / "api.env").write_text("KEY=old")
        for name, value in (("rds.pem", "s3cret"), ("../cron.d/x", "s3cret"), ("old/api.env", "s3cret"), ("clerk.env", " \n")):
            shown = self.run_env(**{"api.env": "KEY=s3cret", name: value})
            self.assertIn("멈춤", shown)
            self.assertIn(name, shown)
            self.assertNotIn("s3cret", shown)
            self.assertEqual(self.files(), {"api.env": "KEY=old"})

    def test_아무것도_없으면_멈춘다(self):
        (self.folder / "api.env").write_text("KEY=old")
        self.assertIn("멈춤", self.run_env())
        self.assertEqual(self.files(), {"api.env": "KEY=old"})

    def test_쓰다가_실패하면_옛_파일이_남고_쓰던_파일은_지운다(self):
        (self.folder / "api.env").write_text("KEY=old")
        with mock.patch("os.fsync", side_effect=OSError("디스크가 찼습니다")), self.assertRaises(OSError):
            env.run(FakeStore(**{"api.env": "KEY=new"}), "shop", self.folder)
        self.assertEqual(self.files(), {"api.env": "KEY=old"})


if __name__ == "__main__":
    unittest.main()
