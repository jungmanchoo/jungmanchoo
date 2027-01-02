"""체형 분석 서버: 사진 두 장과 기본 정보로 몸 치수를 잰다."""
import asyncio
import json
import math
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

import photo
import sizes

MAX_PHOTO_BYTES = 10 * 1024 * 1024
MAX_BODY_BYTES = 28 * 1024 * 1024
# 모델과 메모리를 아끼려고 사진을 푸는 것부터 한 번에 한 요청만 한다.
# shortcut: 기다리는 요청 수를 막지 않는다. 쇼핑몰 서버 말고 다른 곳에서도 부르게 되면 막는다.
MEASURE_LOCK = asyncio.Lock()


def _error(status, code, message, details=None):
    return JSONResponse(status_code=status, content={"code": code, "message": message, "details": details})


class _BodyLimitMiddleware:
    """요청 전체 크기를 Content-Length와 실제로 받은 바이트 수로 막는다."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        length = None
        for key, value in scope.get("headers", []):
            if key.lower() == b"content-length":
                try:
                    length = int(value)
                except ValueError:
                    length = None
                break
        if length is not None and length > MAX_BODY_BYTES:
            response = _error(413, "PAYLOAD_TOO_LARGE", "요청이 너무 커요. 사진을 10MB 이하로 올려 주세요.", {"view": None})
            await response(scope, receive, send)
            return
        total = 0

        async def limited_receive():
            nonlocal total
            message = await receive()
            if message["type"] == "http.request":
                total += len(message.get("body", b""))
                if total > MAX_BODY_BYTES:
                    raise StarletteHTTPException(status_code=413)
            return message

        await self.app(scope, limited_receive, send)


@asynccontextmanager
async def lifespan(app):
    photo.warm()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(_BodyLimitMiddleware)


@app.exception_handler(StarletteHTTPException)
async def _http_error(request, exc):
    if exc.status_code == 404:
        return _error(404, "NOT_FOUND", "주소를 찾지 못했어요.")
    if exc.status_code == 405:
        return _error(405, "METHOD_NOT_ALLOWED", "허용하지 않는 요청 방식이에요.")
    if exc.status_code == 415:
        return _error(415, "UNSUPPORTED_MEDIA_TYPE", "JSON으로 보내 주세요.")
    if exc.status_code == 413:
        return _error(413, "PAYLOAD_TOO_LARGE", "요청이 너무 커요. 사진을 10MB 이하로 올려 주세요.", {"view": None})
    if exc.status_code == 400:
        return _error(400, "BAD_REQUEST", "요청 형식을 확인해 주세요.", [])
    return _error(500, "INTERNAL_SERVER_ERROR", "서버에 문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.")


@app.exception_handler(RequestValidationError)
async def _invalid_request(request, exc):
    return _error(400, "BAD_REQUEST", "요청 형식을 확인해 주세요.", [])


@app.exception_handler(Exception)
async def _server_error(request, exc):
    return _error(500, "INTERNAL_SERVER_ERROR", "서버에 문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.")


def _valid_number(value, lo, hi):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    if isinstance(value, int):
        return lo <= value <= hi
    return math.isfinite(value) and lo <= value <= hi


FIELD_MESSAGES = {
    "info": "성별, 키, 몸무게, 나이를 입력해 주세요.",
    "info.sex": "성별을 확인해 주세요.",
    "info.heightCm": "키는 140~200cm 사이로 입력해 주세요.",
    "info.weightKg": "몸무게는 30~150kg 사이로 입력해 주세요.",
    "info.age": "나이는 18~90세로 입력해 주세요.",
    "front": "앞모습 사진을 올려 주세요.",
    "side": "옆모습 사진을 올려 주세요.",
}


def _read_body(body):
    wrong = []
    info = body.get("info")
    if not isinstance(info, dict):
        wrong.append("info")
    else:
        if info.get("sex") not in ("female", "male"):
            wrong.append("info.sex")
        if not _valid_number(info.get("heightCm"), 140, 200):
            wrong.append("info.heightCm")
        if not _valid_number(info.get("weightKg"), 30, 150):
            wrong.append("info.weightKg")
        if not _valid_number(info.get("age"), 18, 90):
            wrong.append("info.age")
    front = body.get("front")
    if not isinstance(front, str):
        wrong.append("front")
    side = body.get("side")
    if not isinstance(side, str):
        wrong.append("side")
    if wrong:
        return None, wrong, FIELD_MESSAGES[wrong[0]]
    height = info["heightCm"]
    req = {
        "sex": info["sex"],
        "height": height,
        "height_f": float(height),
        "weight": float(info["weightKg"]),
        "age": float(info["age"]),
        "front": front,
        "side": side,
    }
    req["basic"] = [req["height_f"], req["weight"], req["age"], req["sex"] == "female"]
    req["guess"] = sizes.estimate(req["sex"], req["height_f"], req["weight"], req["age"])
    if any(not 50 <= req["guess"][k][0] <= 140 for k in sizes.GIRTHS):
        return None, ["info.heightCm", "info.weightKg"], "이 정보로는 치수를 짐작하기 어려워요. 키와 몸무게를 확인해 주세요."
    return req, None, None


def _photo_too_large(data):
    """base64 문자열 길이와 패딩으로 디코딩될 크기를 먼저 어림한다."""
    payload = data.split(",", 1)[-1]
    n = len(payload)
    if n > ((MAX_PHOTO_BYTES + 2) // 3) * 4:
        return True
    pad = 2 if payload.endswith("==") else 1 if payload.endswith("=") else 0
    return (n // 4) * 3 - pad > MAX_PHOTO_BYTES


def _photo_error(e):
    return _error(422, e.code, str(e), {"view": e.view})


def _decode_and_measure(front, side, height):
    front_im = photo.decode(front, "front")
    side_im = photo.decode(side, "side")
    return photo.measure(front_im, side_im, height)


@app.get("/health")
async def health():
    return {"ok": True}


@app.post("/measure")
async def measure(request: Request):
    content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if content_type != "application/json" and not content_type.endswith("+json"):
        return _error(415, "UNSUPPORTED_MEDIA_TYPE", "JSON으로 보내 주세요.")
    try:
        body = await request.json()
    except ValueError:
        return _error(400, "BAD_REQUEST", "요청 형식을 확인해 주세요.", [])
    if not isinstance(body, dict):
        return _error(400, "BAD_REQUEST", "요청 형식을 확인해 주세요.", [])
    req, wrong, message = _read_body(body)
    if wrong:
        return _error(400, "BAD_REQUEST", message, wrong)
    for view in ("front", "side"):
        if _photo_too_large(req[view]):
            return _error(413, "PAYLOAD_TOO_LARGE", "사진은 한 장에 10MB까지 올릴 수 있어요.", {"view": view})
    try:
        async with MEASURE_LOCK:
            if await request.is_disconnected():  # 기다리다 끊긴 요청은 재지 않는다
                return Response(status_code=499)
            girths, widths, shoulder_joint, leg, arm_joint, limbs = await run_in_threadpool(
                _decode_and_measure, req["front"], req["side"], req["height_f"])
    except photo.PhotoError as e:
        return _photo_error(e)
    reason, final = sizes.blend(girths, widths, req["basic"], req["guess"])
    used = reason is None
    info_shoulder = sizes.shoulder(req["basic"])
    photo_shoulder = sizes.shoulder(req["basic"], shoulder_joint)
    shoulder_from_photo = used and abs(photo_shoulder - info_shoulder) <= sizes.SHOULDER_LIMIT
    shoulder = round(photo_shoulder if shoulder_from_photo else info_shoulder, 1)
    inseam = sizes.inseam(req["basic"], leg) if used else None
    arm = sizes.arm(req["basic"], arm_joint) if used else None
    if not used:
        photo_parts = []
    elif shoulder_from_photo:
        photo_parts = ["shoulderCm", "chestGirthCm", "waistGirthCm", "hipGirthCm"]
    else:
        photo_parts = ["chestGirthCm", "waistGirthCm", "hipGirthCm"]
    if inseam is not None:
        photo_parts.append("inseamCm")
    if arm is not None:
        photo_parts.append("armLengthCm")
    outline = limb_widths = None
    if used:
        outline = {
            "levels": [round(float(v), 2) for v in photo.WIDTHS],
            "frontWidthCm": [round(float(v), 1) for v in widths[0]],
            "sideDepthCm": [round(float(v), 1) for v in widths[1]],
        }
        limb_widths = {name: None if v is None else round(v, 1) for name, v in limbs.items()}
    result = {
        "body": {
            "heightCm": req["height"],
            "shoulderCm": shoulder,
            "chestGirthCm": final["bust"][0],
            "waistGirthCm": final["waist"][0],
            "hipGirthCm": final["hips"][0],
            "inseamCm": inseam,
            "armLengthCm": arm,
            "thighGirthCm": sizes.thigh(req["basic"]),
        },
        "photoParts": photo_parts,
        "errorCm": {
            "shoulderCm": sizes.shoulder_mae(req["sex"]) if shoulder_from_photo else None,
            "chestGirthCm": final["bust"][1],
            "waistGirthCm": final["waist"][1],
            "hipGirthCm": final["hips"][1],
            "inseamCm": sizes.inseam_mae() if inseam is not None else None,
            "armLengthCm": sizes.arm_mae() if arm is not None else None,
            "thighGirthCm": sizes.thigh_mae(),
        },
        "outline": outline,
        "limbWidths": limb_widths,
    }
    return result
