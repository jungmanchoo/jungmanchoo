#!/usr/bin/env python3
"""Parameter Store의 /스택/env/에 넣어 둔 비밀 값을 /etc/jungmanchoo의 파일로 옮겨 적습니다.

바뀐 파일의 이름만 보여 주고, 값은 보여 주지 않습니다. Parameter Store에 없는 파일은 그대로 둡니다.

사용법: sudo env.py [스택] [리전]   (스택은 jungmanchoo, 리전은 AWS_DEFAULT_REGION이 기본)
"""
import os
import stat
import sys
import tempfile
from pathlib import Path

NAMES = {"api.env", "clerk.env", "backup.env", "alert.env"}


def fetch(ssm, stack):
    """{파일 이름: 내용}. 모르는 이름이나 빈 값이 하나라도 있으면 멈춘다."""
    top, found = f"/{stack}/env", {}
    # 서버의 권한은 이 폴더를 읽는 것뿐이다(stack.yml의 ServerRole). 더 깊은 폴더에 잘못 넣은 것도 찾아 알린다.
    for page in ssm.get_paginator("get_parameters_by_path").paginate(Path=top, Recursive=True, WithDecryption=True):
        for item in page["Parameters"]:
            found[item["Name"].removeprefix(f"{top}/")] = item["Value"]
    if not found:
        raise SystemExit(f"{top}/에 아무것도 없습니다. 스택의 이름과 리전을 확인하세요. 아무것도 바꾸지 않았습니다.")
    if wrong := sorted(set(found) - NAMES):
        raise SystemExit(f"{top}/에 모르는 이름이 있습니다: {', '.join(wrong)}. 아무것도 바꾸지 않았습니다.")
    if empty := sorted(name for name, value in found.items() if not value.strip()):
        raise SystemExit(f"{top}/에 빈 값이 있습니다: {', '.join(empty)}. 아무것도 바꾸지 않았습니다.")
    return found


def is_same(path, data):
    if not path.is_file():
        return False
    info = path.stat()
    return stat.S_IMODE(info.st_mode) == 0o600 and info.st_uid == os.geteuid() and path.read_bytes() == data


def write(path, data):
    """읽는 쪽이 쓰다 만 파일을 보지 않게, 옆에 다 쓴 뒤 이름을 바꾼다."""
    handle, fresh = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.")  # 처음부터 600으로 만들어진다
    try:
        with os.fdopen(handle, "wb") as file:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        os.replace(fresh, path)
    except BaseException:
        os.unlink(fresh)
        raise


def run(ssm, stack, folder):
    for name, value in sorted(fetch(ssm, stack).items()):
        path, data = Path(folder, name), value.encode()
        if not is_same(path, data):
            write(path, data)
            print(name)


if __name__ == "__main__":
    stack, region = (sys.argv[1:] + ["", ""])[:2]
    region = region or os.environ.get("AWS_DEFAULT_REGION")
    if len(sys.argv) > 3 or not region or stack.startswith("-"):
        sys.exit(__doc__)
    import boto3  # 테스트는 이것 없이 돈다.

    run(boto3.client("ssm", region_name=region), stack or "jungmanchoo", "/etc/jungmanchoo")
