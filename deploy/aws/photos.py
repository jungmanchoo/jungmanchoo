#!/usr/bin/env python3
"""S3의 원본(original/)을 줄여 small/에 같은 이름으로 넣습니다. CloudFront는 small에서 먼저 찾습니다.

webp는 1분마다 돌며 새 파일을 줄이고 치우는 일을 합니다. avif는 23시 10분에 돌며 WebP로 넣은 사진을 AVIF로 바꿉니다.
왜 이렇게 하는지는 docs/specs/aws.md와 docs/specs/photo-formats.md에 있습니다.

사용법: BUCKET=버킷 photos.py webp|avif [models.json을 둘 폴더]
"""
import gzip
import os
import subprocess
import sys
import tempfile
from pathlib import Path

CONVERT = Path(__file__).resolve().parent.parent / "photos-convert.sh"
MODELS = "photos/3d/bodies/models.json"
# WebP와 AVIF가 아닌 사진. SVG는 늘려도 선명하고 이미 작아서 뺀다. stack.yml의 Gate에도 같은 목록이 있고, 둘이 다르면 테스트가 실패한다.
IMAGES = (".jpg", ".jpeg", ".jpe", ".jfif", ".png", ".gif", ".bmp", ".tif", ".tiff", ".heic", ".heif", ".jxl", ".jp2")
# CloudFront는 GLB와 BIN을 스스로 압축하지 않는다. photos.conf가 압축하던 것과 같은 종류다.
TYPES = {
    ".glb": "model/gltf-binary",
    ".bin": "application/octet-stream",
    ".task": "application/octet-stream",
    ".json": "application/json",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".wasm": "application/wasm",
}


def is_photo(name):
    """바꿀 상품 사진인가. photos 폴더 바로 아래의 것만이다."""
    return name.lower().endswith(IMAGES) and name.count("/") == 1


def is_gif(name):
    """움직일 수 있는 사진인가. AVIF로는 움직임을 담지 못해서 WebP로 둔다."""
    return name.lower().endswith(".gif")


def convert(data, mode, gif=False):
    """사진을 WebP나 AVIF로 바꾼다. 바꾸는 방법은 photos-convert.sh 한 곳에만 둔다."""
    with tempfile.TemporaryDirectory() as folder:
        # vips는 이름이 아니라 내용으로 종류를 알아내서, 다른 종류도 이 이름으로 바꿀 수 있다.
        photo = Path(folder, "photo.jpg")
        photo.write_bytes(data)
        # 오래 걸리는 파일 하나가 뒤의 파일을 막지 않게 한다. 파이썬의 timeout=은 스크립트만 끄고 vips를 남긴다.
        subprocess.run(["timeout", "600", CONVERT, mode, folder], check=True, stdout=subprocess.DEVNULL, env={**os.environ, "ALL_FRAMES": "1" if gif else ""})
        return Path(f"{photo}.{mode}").read_bytes()


def listing(s3, bucket, top):
    """top/ 아래의 {이름: S3가 받은 시각}. 폴더를 나타내는 빈 것은 뺀다."""
    found = {}
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=bucket, Prefix=f"{top}/photos/"):
        for item in page.get("Contents", []):
            if not item["Key"].endswith("/"):
                found[item["Key"].removeprefix(f"{top}/")] = item["LastModified"]
    return found


def shrink(s3, bucket, name, mode, make):
    """원본 하나를 줄여 small에 넣는다. 그동안 원본이 바뀌었으면 도로 뺀다."""
    source = s3.get_object(Bucket=bucket, Key=f"original/{name}")
    data = source["Body"].read()
    if is_photo(name):
        body, kind = make(data, mode, is_gif(name) and data.startswith(b"GIF8")), {"ContentType": f"image/{mode}"}
    else:
        body, kind = gzip.compress(data, mtime=0), {"ContentType": TYPES[Path(name).suffix], "ContentEncoding": "gzip"}
    s3.put_object(Bucket=bucket, Key=f"small/{name}", Body=body, **kind)
    # small이 원본보다 새것이면 다시 보지 않는다. 옛 원본으로 만든 것을 남기면 계속 그것이 나간다.
    now = s3.list_objects_v2(Bucket=bucket, Prefix=f"original/{name}").get("Contents", [])
    if not any(item["Key"] == f"original/{name}" and item["ETag"] == source["ETag"] for item in now):
        s3.delete_object(Bucket=bucket, Key=f"small/{name}")


def run(s3, bucket, mode, models=None, make=convert):
    """한 번 돈다. 못 한 파일의 수를 돌려준다."""
    originals, smalls = listing(s3, bucket, "original"), listing(s3, bucket, "small")
    if not originals:
        raise SystemExit("original/photos/가 비어 있습니다. 버킷의 이름을 확인하세요. 아무것도 지우지 않았습니다.")

    # 원본이 없거나 더 새것이면 옛 사진이다. 다시 만드는 데 실패해도 옛것이 나가지 않게 먼저 지운다.
    for name in [name for name, made in smalls.items() if name not in originals or made <= originals[name]]:
        s3.delete_object(Bucket=bucket, Key=f"small/{name}")
        del smalls[name]

    if mode == "avif":
        todo = [n for n in smalls if is_photo(n) and not is_gif(n) and s3.head_object(Bucket=bucket, Key=f"small/{n}")["ContentType"] == "image/webp"]
    else:
        todo = [n for n in originals if n not in smalls and (is_photo(n) or Path(n).suffix in TYPES)]
    failed = 0
    for name in todo:
        try:
            shrink(s3, bucket, name, mode, make)
        except Exception as error:  # 하나가 잘못돼도 나머지는 한다. 실패는 끝의 코드로 알린다.
            print(f"FAIL {name}: {error}", file=sys.stderr)
            failed += 1
    if todo:
        print(f"{mode}: {len(todo) - failed}개를 줄였습니다.")

    # api는 이 파일을 디스크에서 읽는다(compose.yml의 /models).
    if models and MODELS in originals:
        data, path = s3.get_object(Bucket=bucket, Key=f"original/{MODELS}")["Body"].read(), Path(models, "models.json")
        if not path.exists() or path.read_bytes() != data:
            path.parent.mkdir(parents=True, exist_ok=True)
            fresh = path.with_suffix(".new")
            fresh.write_bytes(data)
            fresh.chmod(0o644)
            fresh.replace(path)
    return failed


if __name__ == "__main__":
    bucket = os.environ.get("BUCKET")
    if not bucket or len(sys.argv) not in (2, 3) or sys.argv[1] not in ("webp", "avif"):
        sys.exit(__doc__)
    import boto3  # 테스트는 이것 없이 돈다.

    sys.exit(1 if run(boto3.client("s3"), bucket, *sys.argv[1:]) else 0)
