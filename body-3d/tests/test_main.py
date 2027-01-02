import asyncio
import base64
import json
import time
from pathlib import Path

import cv2
import httpx
import numpy as np
import pytest
from fastapi.testclient import TestClient
from starlette.exceptions import HTTPException as StarletteHTTPException

import main
import photo
import sizes

client = TestClient(main.app)


def _png(im):
    ok, buf = cv2.imencode(".png", im)
    assert ok
    return base64.b64encode(buf).decode()


PNG = _png(np.zeros((8, 8, 3), np.uint8))
PNG_BLANK = _png(np.zeros((400, 300, 3), np.uint8))
INFO = {"sex": "female", "heightCm": 163, "weightKg": 55, "age": 28}
BODY = {"info": INFO, "front": PNG, "side": PNG}
WIDTHS = [[9.0] + [30.0] * (len(photo.WIDTHS) - 1), [7.0] + [22.0] * (len(photo.WIDTHS) - 1)]

ARM = 50.0  # 여성과 남성 모두 팔 길이 식이 버리지 않는 값
LIMBS = {"upperArmCm": 9.64, "forearmCm": None, "wristCm": 5.0, "thighCm": 16.0, "calfCm": 10.8}


def _post(body):
    return client.post("/measure", content=json.dumps(body, ensure_ascii=False),
                       headers={"content-type": "application/json"})


def _korean(text):
    return any("\uac00" <= ch <= "\ud7a3" for ch in text)


@pytest.fixture
def stub_photo(monkeypatch):
    guess = sizes.estimate("female", 163, 55, 28)
    raw = {k: guess[k][0] for k in sizes.GIRTHS}
    n = len(photo.WIDTHS)
    models = {k: {"intercept": 1.0, "basic": [0.0] * 4, "photo": [0.0] * (2 * n + 3)}
              for k in sizes.GIRTHS}
    monkeypatch.setitem(sizes.PHOTO_MODEL, "models", models)
    monkeypatch.setattr(photo, "measure", lambda f, s, h: (raw, WIDTHS, 38.1, 60.0, ARM, LIMBS))
    return {"guess": guess, "raw": raw, "leg": 60.0}


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json() == {"ok": True}


def test_measure_contract_shape(stub_photo):
    r = _post(BODY)
    assert r.status_code == 200, r.text
    data = r.json()
    assert set(data) == {"body", "photoParts", "errorCm", "outline", "limbWidths"}
    assert set(data["body"]) == {"heightCm", "shoulderCm", "chestGirthCm", "waistGirthCm", "hipGirthCm",
                                 "inseamCm", "armLengthCm", "thighGirthCm"}
    assert set(data["errorCm"]) == {"shoulderCm", "chestGirthCm", "waistGirthCm", "hipGirthCm",
                                    "inseamCm", "armLengthCm", "thighGirthCm"}
    assert data["body"]["heightCm"] == 163
    basic = [163, 55, 28, True]
    assert data["body"]["inseamCm"] == sizes.inseam(basic, stub_photo["leg"])
    assert data["body"]["armLengthCm"] == sizes.arm(basic, ARM) is not None
    assert data["body"]["thighGirthCm"] == sizes.thigh(basic)
    assert data["photoParts"] == ["shoulderCm", "chestGirthCm", "waistGirthCm", "hipGirthCm", "inseamCm", "armLengthCm"]
    assert data["body"]["shoulderCm"] == round(sizes.shoulder(basic, 38.1), 1)
    base = sizes.size_girths(basic)
    for k, key in (("bust", "chestGirthCm"), ("waist", "waistGirthCm"), ("hips", "hipGirthCm")):
        assert data["body"][key] == round(base[k] + 1.0, 1)
        assert data["errorCm"][key] == sizes.PHOTO_MODEL["mae"][k]
    assert data["errorCm"]["shoulderCm"] == sizes.shoulder_mae("female") == 1.0
    assert data["errorCm"]["inseamCm"] == sizes.inseam_mae()
    assert data["errorCm"]["armLengthCm"] == sizes.arm_mae()
    assert data["errorCm"]["thighGirthCm"] == sizes.thigh_mae()
    assert data["outline"]["levels"] == [round(float(v), 2) for v in photo.WIDTHS]
    assert data["outline"]["frontWidthCm"] == [round(float(v), 1) for v in WIDTHS[0]]
    assert data["outline"]["sideDepthCm"] == [round(float(v), 1) for v in WIDTHS[1]]
    assert data["limbWidths"] == {**LIMBS, "upperArmCm": 9.6}
    assert "NaN" not in r.text


def test_measure_shape_matches_shared_example(stub_photo):
    want = json.loads((Path(__file__).parent / "measure-result.json").read_text(encoding="utf-8"))
    got = _post(BODY).json()
    assert set(got) == set(want)
    for key in ("body", "errorCm", "outline", "limbWidths"):
        assert set(got[key]) == set(want[key])
        for name, value in want[key].items():
            if name == "forearmCm":  # 재지 못한 부위는 null이다
                assert got[key][name] is None
            else:
                assert type(got[key][name]) is type(value), (key, name)
    assert isinstance(got["photoParts"], list) and all(type(x) is str for x in got["photoParts"])
    for name in ("levels", "frontWidthCm", "sideDepthCm"):
        assert len(got["outline"][name]) == len(want["outline"][name]) == 20
        assert [type(v) for v in got["outline"][name]] == [type(v) for v in want["outline"][name]]


def test_inseam_just_inside_and_outside_limit(stub_photo, monkeypatch):
    basic = [163, 55, 28, True]
    m = sizes.LIMB_MODEL["inseam"]["photo"]
    base = m["intercept"] + np.dot(m["coef"][:4], basic)
    for offset, kept in ((m["limit"] - 0.01, True), (m["limit"] + 0.01, False)):
        leg = (offset - base) / m["coef"][4]
        monkeypatch.setattr(photo, "measure", lambda f, s, h: (stub_photo["raw"], WIDTHS, 38.1, leg, ARM, LIMBS))
        r = _post(BODY)
        assert r.status_code == 200, r.text
        data = r.json()
        if kept:
            assert data["body"]["inseamCm"] == sizes.inseam(basic, leg)
            assert data["errorCm"]["inseamCm"] == sizes.inseam_mae()
            assert "inseamCm" in data["photoParts"]
        else:
            assert data["body"]["inseamCm"] is None
            assert data["errorCm"]["inseamCm"] is None
            assert "inseamCm" not in data["photoParts"]
        assert data["outline"] is not None
        assert data["body"]["thighGirthCm"] == sizes.thigh(basic)


def test_arm_far_from_guess_is_null_and_keeps_the_rest(stub_photo, monkeypatch):
    monkeypatch.setattr(photo, "measure", lambda f, s, h: (stub_photo["raw"], WIDTHS, 38.1, 60.0, 90.0, LIMBS))
    data = _post(BODY).json()
    assert data["body"]["armLengthCm"] is None and data["errorCm"]["armLengthCm"] is None
    assert data["photoParts"] == ["shoulderCm", "chestGirthCm", "waistGirthCm", "hipGirthCm", "inseamCm"]
    assert data["limbWidths"]["calfCm"] == 10.8


def test_inseam_not_used_keeps_outline_and_thigh(stub_photo, monkeypatch):
    monkeypatch.setitem(sizes.LIMB_MODEL["inseam"]["photo"], "use", False)
    r = _post(BODY)
    assert r.status_code == 200, r.text
    data = r.json()
    basic = [163, 55, 28, True]
    assert data["body"]["inseamCm"] is None and data["errorCm"]["inseamCm"] is None
    assert data["photoParts"] == ["shoulderCm", "chestGirthCm", "waistGirthCm", "hipGirthCm", "armLengthCm"]
    assert data["body"]["thighGirthCm"] == sizes.thigh(basic)
    assert data["errorCm"]["thighGirthCm"] == sizes.thigh_mae()
    assert data["outline"] is not None and len(data["outline"]["levels"]) == 20


def test_height_is_returned_as_received(stub_photo):
    r = _post({"info": {**INFO, "heightCm": 163.5}, "front": PNG, "side": PNG})
    assert r.status_code == 200 and r.json()["body"]["heightCm"] == 163.5


def test_accepts_data_url(stub_photo):
    data_url = "data:image/png;base64," + PNG
    r = _post({"info": INFO, "front": data_url, "side": data_url})
    assert r.status_code == 200, r.text


@pytest.mark.parametrize("extra", [{"fitted": True}, {"fitted": "yes"},
                                   {"bust": "130", "waist": 70, "hips": 120},
                                   {"info": {**INFO, "extra": 1}}])
def test_extra_fields_are_ignored(stub_photo, extra):
    plain = _post(BODY).json()
    body = {**BODY, **extra}
    if "info" in extra:
        body["info"] = extra["info"]
    r = _post(body)
    assert r.status_code == 200 and r.json() == plain


def test_refused_photo_uses_estimate_and_info_shoulder(stub_photo, monkeypatch):
    n = len(photo.WIDTHS)
    models = {k: {"intercept": 30.0, "basic": [0.0] * 4, "photo": [0.0] * (2 * n + 3)}
              for k in sizes.GIRTHS}
    monkeypatch.setitem(sizes.PHOTO_MODEL, "models", models)
    r = _post(BODY)
    assert r.status_code == 200, r.text
    data = r.json()
    guess = stub_photo["guess"]
    basic = [163, 55, 28, True]
    assert data["photoParts"] == []
    assert data["body"]["shoulderCm"] == round(sizes.shoulder(basic), 1)
    for k, key in (("bust", "chestGirthCm"), ("waist", "waistGirthCm"), ("hips", "hipGirthCm")):
        assert data["body"][key] == guess[k][0]
        assert data["errorCm"][key] == guess[k][1] == sizes.SIZE_MODEL["models"][k]["mae"]
    assert data["errorCm"]["shoulderCm"] is None
    assert data["body"]["inseamCm"] is None and data["errorCm"]["inseamCm"] is None
    assert data["body"]["armLengthCm"] is None and data["errorCm"]["armLengthCm"] is None
    assert data["body"]["thighGirthCm"] == sizes.thigh(basic)
    assert data["errorCm"]["thighGirthCm"] == sizes.thigh_mae()
    assert data["outline"] is None and data["limbWidths"] is None


@pytest.mark.parametrize("sex,mae", [("female", 1.0), ("male", 1.13)])
def test_shoulder_branch_through_api(stub_photo, sex, mae):
    r = _post({"info": {**INFO, "sex": sex}, "front": PNG, "side": PNG})
    assert r.status_code == 200, r.text
    data = r.json()
    basic = [163, 55, 28, sex == "female"]
    assert data["errorCm"]["shoulderCm"] == mae
    assert data["body"]["shoulderCm"] == round(sizes.shoulder(basic, 38.1), 1)


def _joint_for_shoulder(sex, shoulder):
    basic = [163, 55, 28, sex == "female"]
    m = sizes.SHOULDER_MODEL["f" if sex == "female" else "m"]
    return (shoulder - m["intercept"] - np.dot(m["coef"][:3], basic[:3])) / m["coef"][3]


@pytest.mark.parametrize("sex,joint", [("female", 25.0), ("female", 55.0), ("male", 25.0), ("male", 55.0)])
def test_shoulder_far_from_info_uses_info_shoulder(stub_photo, monkeypatch, sex, joint):
    monkeypatch.setattr(photo, "measure", lambda f, s, h: (stub_photo["raw"], WIDTHS, joint, stub_photo["leg"], ARM, LIMBS))
    r = _post({"info": {**INFO, "sex": sex}, "front": PNG, "side": PNG})
    assert r.status_code == 200, r.text
    data = r.json()
    basic = [163, 55, 28, sex == "female"]
    assert data["body"]["shoulderCm"] == round(sizes.shoulder(basic), 1)
    assert data["photoParts"] == ["chestGirthCm", "waistGirthCm", "hipGirthCm", "inseamCm", "armLengthCm"]
    assert data["errorCm"]["shoulderCm"] is None
    base = sizes.size_girths(basic)
    for k, key in (("bust", "chestGirthCm"), ("waist", "waistGirthCm"), ("hips", "hipGirthCm")):
        assert data["body"][key] == round(base[k] + 1.0, 1)
        assert data["errorCm"][key] == sizes.PHOTO_MODEL["mae"][k]


@pytest.mark.parametrize("sex", ["female", "male"])
def test_shoulder_just_inside_limit_uses_photo_shoulder(stub_photo, monkeypatch, sex):
    basic = [163, 55, 28, sex == "female"]
    joint = _joint_for_shoulder(sex, sizes.shoulder(basic) + sizes.SHOULDER_LIMIT - 0.01)
    monkeypatch.setattr(photo, "measure", lambda f, s, h: (stub_photo["raw"], WIDTHS, joint, stub_photo["leg"], ARM, LIMBS))
    r = _post({"info": {**INFO, "sex": sex}, "front": PNG, "side": PNG})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["body"]["shoulderCm"] == round(sizes.shoulder(basic, joint), 1)
    assert data["photoParts"] == ["shoulderCm", "chestGirthCm", "waistGirthCm", "hipGirthCm", "inseamCm", "armLengthCm"]
    assert data["errorCm"]["shoulderCm"] == sizes.shoulder_mae(sex)


@pytest.mark.parametrize("content", [b"{bad", b"", b"null", b"[]", b'"x"', b"1", b"NaN"])
def test_malformed_or_non_object_body(content):
    r = client.post("/measure", content=content, headers={"content-type": "application/json"})
    assert r.status_code == 400
    data = r.json()
    assert set(data) == {"code", "message", "details"}
    assert data["code"] == "BAD_REQUEST" and data["details"] == [] and _korean(data["message"])


@pytest.mark.parametrize("body,details,word", [
    ({k: v for k, v in BODY.items() if k != "info"}, ["info"], "성별"),
    ({**BODY, "info": None}, ["info"], "성별"),
    ({**BODY, "info": []}, ["info"], "성별"),
    ({**BODY, "info": {k: v for k, v in INFO.items() if k != "sex"}}, ["info.sex"], "성별"),
    ({**BODY, "info": {k: v for k, v in INFO.items() if k != "heightCm"}}, ["info.heightCm"], "키는"),
    ({**BODY, "info": {k: v for k, v in INFO.items() if k != "weightKg"}}, ["info.weightKg"], "몸무게는"),
    ({**BODY, "info": {k: v for k, v in INFO.items() if k != "age"}}, ["info.age"], "나이는"),
    ({k: v for k, v in BODY.items() if k != "front"}, ["front"], "앞모습 사진"),
    ({k: v for k, v in BODY.items() if k != "side"}, ["side"], "옆모습 사진"),
    ({**BODY, "front": None}, ["front"], "앞모습 사진"),
    ({**BODY, "side": 1}, ["side"], "옆모습 사진"),
])
def test_missing_or_bad_fields(body, details, word):
    r = _post(body)
    assert r.status_code == 400, r.text
    data = r.json()
    assert set(data) == {"code", "message", "details"}
    assert data["code"] == "BAD_REQUEST" and data["details"] == details
    assert word in data["message"] and _korean(data["message"])


@pytest.mark.parametrize("field,value,details,word", [
    ("sex", "x", ["info.sex"], "성별"), ("sex", "f", ["info.sex"], "성별"),
    ("sex", None, ["info.sex"], "성별"), ("sex", True, ["info.sex"], "성별"),
    ("heightCm", 139, ["info.heightCm"], "키는"), ("heightCm", 201, ["info.heightCm"], "키는"),
    ("heightCm", "163", ["info.heightCm"], "키는"), ("heightCm", True, ["info.heightCm"], "키는"),
    ("heightCm", False, ["info.heightCm"], "키는"), ("heightCm", None, ["info.heightCm"], "키는"),
    ("heightCm", float("nan"), ["info.heightCm"], "키는"), ("heightCm", float("inf"), ["info.heightCm"], "키는"),
    ("heightCm", float("-inf"), ["info.heightCm"], "키는"), ("heightCm", 10 ** 400, ["info.heightCm"], "키는"),
    ("weightKg", 29, ["info.weightKg"], "몸무게는"), ("weightKg", 151, ["info.weightKg"], "몸무게는"),
    ("weightKg", "55", ["info.weightKg"], "몸무게는"), ("weightKg", True, ["info.weightKg"], "몸무게는"),
    ("weightKg", float("nan"), ["info.weightKg"], "몸무게는"), ("weightKg", float("inf"), ["info.weightKg"], "몸무게는"),
    ("age", 17, ["info.age"], "나이는"), ("age", 91, ["info.age"], "나이는"),
    ("age", "28", ["info.age"], "나이는"), ("age", True, ["info.age"], "나이는"),
    ("age", float("nan"), ["info.age"], "나이는"), ("age", float("inf"), ["info.age"], "나이는"),
])
def test_invalid_values(field, value, details, word):
    body = {"info": {**INFO, field: value}, "front": PNG, "side": PNG}
    r = _post(body)
    assert r.status_code == 400, r.text
    data = r.json()
    assert data["code"] == "BAD_REQUEST" and data["details"] == details
    assert word in data["message"] and _korean(data["message"])


def test_error_body_does_not_echo_sent_values():
    cases = [
        {"info": {**INFO, "sex": "SECRET_SEX_42"}, "front": PNG, "side": PNG},
        {"info": {**INFO, "heightCm": 987654}, "front": PNG, "side": PNG},
        {"info": {**INFO, "weightKg": "SECRET_WEIGHT_42"}, "front": PNG, "side": PNG},
        {"info": {**INFO, "age": -987654}, "front": PNG, "side": PNG},
        {"info": INFO, "front": 987654, "side": PNG},
    ]
    for body in cases:
        r = _post(body)
        assert r.status_code == 400
        for secret in ("SECRET_SEX_42", "987654", "SECRET_WEIGHT_42", "-987654"):
            assert secret not in r.text
    r = client.post("/measure", content=b'{"secret": "SECRET_JSON_42"}', headers={"content-type": "application/json"})
    assert r.status_code == 400 and "SECRET_JSON_42" not in r.text
    r = _post(["SECRET_BODY_42"])
    assert r.status_code == 400 and "SECRET_BODY_42" not in r.text


def test_estimate_out_of_range():
    r = _post({"info": {"sex": "female", "heightCm": 200, "weightKg": 30, "age": 28}, "front": PNG, "side": PNG})
    assert r.status_code == 400, r.text
    data = r.json()
    assert data["code"] == "BAD_REQUEST" and data["details"] == ["info.heightCm", "info.weightKg"]
    assert data["message"] == "이 정보로는 치수를 짐작하기 어려워요. 키와 몸무게를 확인해 주세요."
    assert "200" not in r.text and "30" not in r.text


@pytest.mark.parametrize("info", [
    {"sex": "female", "heightCm": 140, "weightKg": 55, "age": 28},
    {"sex": "female", "heightCm": 200, "weightKg": 80, "age": 28},
    {"sex": "female", "heightCm": 140, "weightKg": 30, "age": 18},
    {"sex": "male", "heightCm": 163, "weightKg": 55, "age": 90},
])
def test_valid_boundaries(stub_photo, info):
    r = _post({"info": info, "front": PNG, "side": PNG})
    assert r.status_code == 200, r.text


@pytest.mark.parametrize("view", ["front", "side"])
def test_photo_unreadable(view):
    body = {"info": INFO, "front": PNG, "side": PNG}
    body[view] = "not an image"
    r = _post(body)
    assert r.status_code == 422, r.text
    data = r.json()
    assert data["code"] == "PHOTO_UNREADABLE" and data["details"] == {"view": view}
    word = "앞모습 사진을 읽지" if view == "front" else "옆모습 사진을 읽지"
    assert word in data["message"] and "정면" not in data["message"] and "옆면" not in data["message"]


def test_photo_other_format_rejected():
    ok, buf = cv2.imencode(".bmp", np.zeros((8, 8, 3), np.uint8))
    assert ok
    bmp = base64.b64encode(buf).decode()
    r = _post({"info": INFO, "front": bmp, "side": PNG})
    assert r.status_code == 422
    assert r.json()["code"] == "PHOTO_UNREADABLE" and r.json()["details"] == {"view": "front"}


@pytest.mark.parametrize("code,view", [
    ("PERSON_NOT_FOUND", "front"), ("BODY_TOO_SMALL", "side"), ("BODY_CROPPED", "front"),
    ("OUTLINE_NOT_FOUND", "side"), ("WRONG_POSE", None),
])
def test_measure_photo_error_codes(monkeypatch, code, view):
    def fail(*args):
        raise photo.PhotoError("사진을 확인해 주세요.", code, view)
    monkeypatch.setattr(photo, "measure", fail)
    r = _post(BODY)
    assert r.status_code == 422, r.text
    assert r.json() == {"code": code, "message": "사진을 확인해 주세요.", "details": {"view": view}}


def test_photo_too_large(monkeypatch):
    monkeypatch.setattr(main, "MAX_PHOTO_BYTES", 0)
    r = _post(BODY)
    assert r.status_code == 413
    data = r.json()
    assert data["code"] == "PAYLOAD_TOO_LARGE" and data["details"] == {"view": "front"}
    r = _post({**BODY, "front": ""})
    assert r.status_code == 413 and r.json()["details"] == {"view": "side"}


def test_photo_size_10mb_boundary():
    max_b64 = "A" * 13981014 + "=="
    assert len(max_b64) == 13981016
    assert not main._photo_too_large(max_b64)
    assert not main._photo_too_large("data:image/png;base64," + max_b64)
    assert main._photo_too_large("A" * 13981015 + "=")


def test_body_too_large(monkeypatch):
    monkeypatch.setattr(main, "MAX_BODY_BYTES", 50)
    r = _post(BODY)
    assert r.status_code == 413, r.text
    data = r.json()
    assert data["code"] == "PAYLOAD_TOO_LARGE" and data["details"] == {"view": None}
    def chunks():
        for _ in range(3):
            yield b"x" * 30
    r = client.post("/measure", content=chunks(), headers={"content-type": "application/json"})
    assert r.status_code == 413, r.text
    assert r.json()["code"] == "PAYLOAD_TOO_LARGE" and r.json()["details"] == {"view": None}


def test_body_limit_streaming_raises_413(monkeypatch):
    monkeypatch.setattr(main, "MAX_BODY_BYTES", 50)
    messages = iter([
        {"type": "http.request", "body": b"x" * 30, "more_body": True},
        {"type": "http.request", "body": b"x" * 30, "more_body": True},
    ])

    async def receive():
        return next(messages)

    async def app(scope, recv, send):
        await recv()
        await recv()

    async def run():
        with pytest.raises(StarletteHTTPException) as e:
            await main._BodyLimitMiddleware(app)({"type": "http", "headers": []}, receive, lambda m: None)
        return e.value.status_code

    assert asyncio.run(run()) == 413


def test_http_error_413_shape():
    response = asyncio.run(main._http_error(None, StarletteHTTPException(413)))
    assert response.status_code == 413
    assert json.loads(response.body) == {
        "code": "PAYLOAD_TOO_LARGE",
        "message": "요청이 너무 커요. 사진을 10MB 이하로 올려 주세요.",
        "details": {"view": None},
    }


def test_unsupported_media_type():
    r = client.post("/measure", content=b"{}", headers={"content-type": "text/plain"})
    assert r.status_code == 415
    data = r.json()
    assert data["code"] == "UNSUPPORTED_MEDIA_TYPE" and data["details"] is None
    assert _korean(data["message"])
    r = client.post("/measure", content=b"{}")
    assert r.status_code == 415


def test_not_found_and_docs_disabled():
    for path in ("/nope", "/docs", "/redoc", "/openapi.json"):
        r = client.get(path)
        assert r.status_code == 404
        assert r.json()["code"] == "NOT_FOUND" and r.json()["details"] is None


def test_method_not_allowed():
    r = client.get("/measure")
    assert r.status_code == 405
    assert r.json()["code"] == "METHOD_NOT_ALLOWED" and r.json()["details"] is None
    r = client.post("/health", json={})
    assert r.status_code == 405 and r.json()["code"] == "METHOD_NOT_ALLOWED"


def test_500_hides_exception(monkeypatch):
    def fail(*args):
        raise RuntimeError("SECRET_PHOTO_MEASUREMENTS_42")
    monkeypatch.setattr(photo, "measure", fail)
    c = TestClient(main.app, raise_server_exceptions=False)
    r = c.post("/measure", content=json.dumps(BODY), headers={"content-type": "application/json"})
    assert r.status_code == 500
    assert r.json() == {
        "code": "INTERNAL_SERVER_ERROR",
        "message": "서버에 문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.",
        "details": None,
    }
    for secret in ("SECRET", "RuntimeError", "Traceback", "photo", "measure"):
        assert secret not in r.text


@pytest.mark.skipif(not photo.POSE_MODEL.exists(), reason="관절 모델 파일이 없음")
def test_no_person_with_model():
    pytest.importorskip("mediapipe")
    r = _post({"info": INFO, "front": PNG_BLANK, "side": PNG_BLANK})
    assert r.status_code == 422, r.text
    data = r.json()
    assert data["code"] == "PERSON_NOT_FOUND" and data["details"] == {"view": "front"}
    assert "사람을 찾지 못했어요" in data["message"]


def test_one_measure_at_a_time_and_health_answers(monkeypatch):
    running, peak = [], []

    def slow(*args):
        running.append(1)
        peak.append(len(running))
        time.sleep(.05)
        running.pop()
        raise photo.PhotoError("다시 찍어 주세요.", "WRONG_POSE")
    monkeypatch.setattr(main, "_decode_and_measure", slow)

    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=main.app), base_url="http://test") as c:
            posts = [asyncio.create_task(c.post("/measure", json=BODY)) for _ in range(5)]
            await asyncio.sleep(.02)
            health = await c.get("/health")
            waiting = sum(not t.done() for t in posts)
            return health, waiting, await asyncio.gather(*posts)
    health, waiting, done = asyncio.run(run())
    assert health.status_code == 200 and waiting >= 4
    assert [r.status_code for r in done] == [422] * 5
    assert len(peak) == 5 and max(peak) == 1


def test_disconnected_request_is_not_measured(monkeypatch):
    async def gone(self):
        return True
    monkeypatch.setattr(main.Request, "is_disconnected", gone)
    monkeypatch.setattr(main, "_decode_and_measure", lambda *args: pytest.fail("끊긴 요청을 쟀다"))
    assert _post(BODY).status_code == 499
