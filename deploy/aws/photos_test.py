"""photos.py를 가짜 S3로 시험합니다. AWS도 vips도 부르지 않습니다.

사용법: python3 deploy/aws/photos_test.py
"""
import gzip
import io
import os
import re
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import photos


class FakeS3:
    """S3처럼 받은 차례대로 시각이 늘어나는 저장소. 시각은 정수다."""

    def __init__(self, **files):
        self.files, self.clock = {}, 0
        for name, body in files.items():
            self.put_object(Key=name, Body=body)

    def put_object(self, Key, Body, Bucket=None, **kind):
        self.clock += 1
        self.files[Key] = {"Body": Body, "LastModified": self.clock, "ETag": f'"{hash(Body)}"', **kind}

    def get_object(self, Bucket, Key):
        return {**self.files[Key], "Body": io.BytesIO(self.files[Key]["Body"])}

    def head_object(self, Bucket, Key):
        return self.files[Key]

    def delete_object(self, Bucket, Key):
        del self.files[Key]

    def list_objects_v2(self, Bucket, Prefix):
        found = [{"Key": k, **v} for k, v in self.files.items() if k.startswith(Prefix)]
        return {"Contents": found} if found else {}

    def get_paginator(self, _):
        return self

    def paginate(self, Bucket, Prefix):
        # 한 쪽에 하나씩 준다. 첫 쪽만 읽으면 테스트가 실패한다.
        found = self.list_objects_v2(Bucket, Prefix).get("Contents", [])
        return [{"Contents": [item]} for item in found] or [{}]

    def small(self):
        return {k.removeprefix("small/photos/"): v for k, v in self.files.items() if k.startswith("small/")}


def shop():
    s3 = FakeS3()
    for name in ("a.jpg", "b.jpg", "c.png", "d.HEIC", "e.gif", "f.webp", "g.avif", "h.svg", "3d/a.glb", "3d/out/look.jpg", "3d/out/look.png", "3d/bodies/models.json"):
        s3.put_object(Key=f"original/photos/{name}", Body=f"{name} 1".encode())
    return s3


def fake(data, mode, gif=False):
    return mode.encode() + b":" + data


def run(s3, mode="webp", make=fake, models=None):
    return photos.run(s3, "bucket", mode, models, make)


class Photos(unittest.TestCase):
    def test_새_파일을_줄인다(self):
        s3 = shop()
        self.assertEqual(run(s3), 0)
        small = s3.small()
        # 3d 폴더의 사진과 이미 WebP나 AVIF인 사진, SVG는 원본이 나간다.
        self.assertEqual(sorted(small), ["3d/a.glb", "3d/bodies/models.json", "a.jpg", "b.jpg", "c.png", "d.HEIC", "e.gif"])
        self.assertEqual({small[name]["ContentType"] for name in ("c.png", "d.HEIC", "e.gif")}, {"image/webp"})
        self.assertEqual((small["a.jpg"]["Body"], small["a.jpg"]["ContentType"]), (b"webp:a.jpg 1", "image/webp"))
        self.assertNotIn("ContentEncoding", small["a.jpg"])
        glb = small["3d/a.glb"]
        self.assertEqual((gzip.decompress(glb["Body"]), glb["ContentType"], glb["ContentEncoding"]), (b"3d/a.glb 1", "model/gltf-binary", "gzip"))

    def test_바뀐_것이_없으면_아무것도_넣지_않는다(self):
        s3 = shop()
        run(s3)
        before = s3.clock
        run(s3)
        self.assertEqual(s3.clock, before)

    def test_새벽에_AVIF로_바꾸고_다시_하지_않는다(self):
        s3 = shop()
        run(s3)
        run(s3, "avif")
        self.assertEqual((s3.small()["a.jpg"]["Body"], s3.small()["a.jpg"]["ContentType"]), (b"avif:a.jpg 1", "image/avif"))
        before = s3.clock
        run(s3, "avif")
        run(s3)
        self.assertEqual(s3.clock, before)

    def test_GIF는_모든_장면을_담은_WebP로_둔다(self):
        s3, gifs = shop(), []

        def make(data, mode, gif):
            if gif:
                gifs.append((data, mode))
            return fake(data, mode)

        s3.put_object(Key="original/photos/e.gif", Body=b"GIF89a 1")
        # 이름만 GIF인 사진은 장면을 물으면 실패한다.
        s3.put_object(Key="original/photos/fake.gif", Body=b"jpeg")
        run(s3, make=make)
        run(s3, "avif", make=make)
        self.assertEqual(gifs, [(b"GIF89a 1", "webp")])
        self.assertEqual(s3.small()["e.gif"]["ContentType"], "image/webp")

    def test_GIF일_때만_vips에_모든_장면을_달라고_한다(self):
        with tempfile.TemporaryDirectory() as folder:
            vips, log = Path(folder, "vips"), Path(folder, "log")
            vips.write_text(f'#!/bin/sh\necho "$2" >> {log}\necho made > "${{3%%[*}}"\n')
            vips.chmod(0o755)
            with mock.patch.dict(os.environ, {"PATH": f"{folder}:{os.environ['PATH']}"}):
                self.assertEqual([photos.convert(b"x", "webp", gif) for gif in (True, False)], [b"made\n"] * 2)
            self.assertEqual(log.read_text().split(), ["./photo.jpg[fail_on=truncated,n=-1]", "./photo.jpg[fail_on=truncated]"])

    def test_사진의_종류가_Gate와_같다(self):
        kinds = re.search(r"const photo = /\\\.\(([a-z0-9|]+)\)\$/i\.test", Path(photos.__file__).with_name("stack.yml").read_text(encoding="utf-8"))[1]
        self.assertEqual(tuple(f".{kind}" for kind in kinds.split("|")), photos.IMAGES)

    def test_원본을_바꾸면_새것으로_만든다(self):
        s3 = shop()
        run(s3)
        run(s3, "avif")
        s3.put_object(Key="original/photos/a.jpg", Body=b"a.jpg 2")
        run(s3)
        self.assertEqual(s3.small()["a.jpg"]["Body"], b"webp:a.jpg 2")

    def test_원본을_지우면_줄인_것도_지운다(self):
        s3 = shop()
        run(s3)
        s3.delete_object("bucket", "original/photos/a.jpg")
        run(s3)
        self.assertNotIn("a.jpg", s3.small())

    def test_만드는_동안_원본이_바뀌거나_없어지면_남기지_않는다(self):
        def replaced(data, mode, gif):
            s3.put_object(Key="original/photos/a.jpg", Body=b"a.jpg 2")
            return fake(data, mode)

        def deleted(data, mode, gif):
            s3.files.pop("original/photos/a.jpg", None)
            return fake(data, mode)

        for change in (replaced, deleted):
            s3 = FakeS3(**{"original/photos/a.jpg": b"a.jpg 1"})
            run(s3, make=change)
            self.assertEqual(s3.small(), {})

    def test_하나가_깨져도_나머지는_하고_실패를_알린다(self):
        def broken(data, mode, gif):
            if data.startswith(b"a.jpg"):
                raise ValueError("깨진 사진")
            return fake(data, mode)

        s3 = shop()
        run(s3)
        s3.put_object(Key="original/photos/a.jpg", Body=b"a.jpg 2")
        s3.put_object(Key="original/photos/b.jpg", Body=b"b.jpg 2")
        self.assertEqual(run(s3, make=broken), 1)
        # 옛 사진이 계속 나가지 않고 원본이 나간다.
        self.assertNotIn("a.jpg", s3.small())
        self.assertEqual(s3.small()["b.jpg"]["Body"], b"webp:b.jpg 2")

    def test_원본이_하나도_없으면_지우지_않고_멈춘다(self):
        s3 = FakeS3(**{"small/photos/a.jpg": b"webp"})
        with self.assertRaises(SystemExit):
            run(s3)
        self.assertIn("a.jpg", s3.small())

    def test_models_json을_디스크에_둔다(self):
        with tempfile.TemporaryDirectory() as folder:
            s3 = shop()
            path = Path(folder, "bodies", "models.json")
            run(s3, models=path.parent)
            self.assertEqual(path.read_bytes(), b"3d/bodies/models.json 1")
            s3.put_object(Key="original/photos/3d/bodies/models.json", Body=b"new")
            run(s3, models=path.parent)
            self.assertEqual(path.read_bytes(), b"new")


if __name__ == "__main__":
    unittest.main()
