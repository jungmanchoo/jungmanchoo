"""서버의 3D 옷 파일(GLB)을 조각으로 나눈다. 몸과 천 사진처럼 사이즈끼리 같은 조각은 한 번만 저장하고 한 번만 받는다.

  python3 split-clothes.py /srv/jungmanchoo/photos/3d/out

원래 GLB는 그대로 둔다. 다시 합친 것이 원래와 한 글자라도 다르면 그 옷은 나누지 않는다. 여러 번 돌려도 된다.
되돌리려면 out/items.json 을 out/items_before_split.json 으로 바꾼다.
"""
import base64, hashlib, json, os, struct, sys
from pathlib import Path

SMALL = 3000  # 이보다 작은 조각은 따로 받지 않게 목록 안에 적는다


def cuts(data):
    """자르는 자리: 머리말과 자료 덩어리(bufferView)마다"""
    size = struct.unpack("<I", data[12:16])[0]
    start = 28 + size
    found = {0, start, len(data)}
    for view in json.loads(data[20:20 + size])["bufferViews"]:
        at = start + view.get("byteOffset", 0)
        found |= {at, at + view["byteLength"]}
    return sorted(x for x in found if x <= len(data))


def write(path, data):
    """다 쓴 다음에 이름을 바꾼다. 쓰는 도중에 손님이 반만 받는 일이 없다"""
    temp = path.with_name(path.name + ".tmp")
    temp.write_bytes(data)
    os.chmod(temp, 0o644)
    temp.replace(path)


def split(glb, parts):
    data = glb.read_bytes()
    marks = cuts(data)
    names = []
    for a, b in zip(marks, marks[1:]):
        piece = data[a:b]
        if len(piece) < SMALL:
            names.append("=" + base64.b64encode(piece).decode())
            continue
        name = hashlib.sha256(piece).hexdigest()[:20]
        if not (parts / f"{name}.bin").exists():
            write(parts / f"{name}.bin", piece)
        names.append(name)
    again = b"".join(base64.b64decode(n[1:]) if n[0] == "=" else (parts / f"{n}.bin").read_bytes() for n in names)
    if again != data:
        return False
    write(glb.with_suffix(".parts"), json.dumps({"size": len(data), "parts": names}).encode())
    return True


def main():
    out = Path(sys.argv[1])
    parts = out / "parts"
    parts.mkdir(exist_ok=True)
    listed = (out / "items.json").read_bytes()
    clothes = json.loads(listed)
    done = failed = 0
    for key, item in clothes["items"].items():
        glb = out / f"{key}.glb"
        if item.get("parts") or not glb.exists():
            continue
        if split(glb, parts):
            item["parts"] = 1
            done += 1
        else:
            failed += 1
            print("나누지 않음:", key)
    if done:
        before = out / "items_before_split.json"
        if not before.exists():
            write(before, listed)
        write(out / "items.json", json.dumps(clothes, ensure_ascii=False, separators=(",", ":")).encode())
    print(f"새로 나눈 옷 {done}개, 나누지 못한 옷 {failed}개, 나뉜 옷 모두 {sum(1 for i in clothes['items'].values() if i.get('parts'))}개")


if __name__ == "__main__":
    main()
