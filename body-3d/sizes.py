"""기본 정보와 사진 측정값으로 몸 치수를 계산한다."""
import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
GIRTHS = ("bust", "waist", "hips")
SIZE_MODEL = json.loads((HERE / "size_model.json").read_text(encoding="utf-8"))
PHOTO_MODEL = json.loads((HERE / "photo_model.json").read_text(encoding="utf-8"))
SHOULDER_MODEL = json.loads((HERE / "shoulder_model.json").read_text(encoding="utf-8"))
LIMB_MODEL = json.loads((HERE / "limb_model.json").read_text(encoding="utf-8"))
# 식을 만든 사진 1,242장에서 가장 큰 차이가 2.18cm였다.
SHOULDER_LIMIT = 2.5


def terms(X):
    """[키, 몸무게, 나이, 여성 여부] -> 17개 열. 앞의 8개는 공통, 다음 8개는 여성만의 차이, 마지막은 여성 여부다."""
    h, w, a, f = np.asarray(X, float).T
    # 3차항 등 더 복잡한 식은 몸무게가 늘 때 둘레가 줄어드는 구간이 생겨 쓰지 않는다.
    Z = np.c_[h, w, a, w / (h / 100) ** 2, np.log(w), h * w / 100, w * a / 100, a * a / 100]
    return np.c_[Z, Z * f[:, None], f]


def size_girths(basic):
    """기본 정보 [키, 몸무게, 나이, 여성 여부]만 쓴 둘레 식 값(반올림하지 않음)."""
    X = terms([basic])
    return {k: float((m["intercept"] + X @ np.array(m["coef"]))[0]) for k, m in SIZE_MODEL["models"].items()}


def estimate(sex, height, weight, age):
    """둘레 추정값과 평균 오차(cm)."""
    base = size_girths([height, weight, age, sex == "female"])
    return {k: (round(base[k], 1), SIZE_MODEL["models"][k]["mae"]) for k in GIRTHS}


def photo_girths(girths, widths, basic):
    """기본 정보 [키, 몸무게, 나이, 여성 여부]와 사진 측정값을 함께 넣은 학습식의 둘레."""
    seen = [*widths[0], *widths[1], *(girths[k] for k in GIRTHS)]
    base = size_girths(basic)
    return {k: round(float(base[k] + m["intercept"] + np.dot(m["basic"], basic) + np.dot(m["photo"], seen)), 1)
            for k, m in PHOTO_MODEL["models"].items()}


def blend(girths, widths, basic, guess):
    """사진과 내 정보를 함께 넣은 식의 둘레를 쓴다. 사진을 믿기 어려우면 추정값만 쓴다."""
    fit = photo_girths(girths, widths, basic)
    far = any(abs(fit[k] - guess[k][0]) > PHOTO_MODEL["limit"] for k in GIRTHS)
    if far or any(not 50 <= q <= 140 for q in fit.values()):
        return "mismatch", {k: guess[k] for k in GIRTHS}
    return None, {k: (fit[k], PHOTO_MODEL["mae"][k]) for k in GIRTHS}


def shoulder(basic, joint=None):
    """어깨너비(cm). 사진 속 두 어깨 관절 사이 값이 있으면 함께 쓴다."""
    def value(m, x):
        return float(m["intercept"] + np.dot(m["coef"], x))
    info = terms([basic])[0]
    if joint is None:
        return value(SHOULDER_MODEL["info"], info)
    return value(SHOULDER_MODEL["f" if basic[3] else "m"], [*basic[:3], joint])


def shoulder_mae(sex):
    """사진으로 잰 어깨너비의 평균 오차(cm)."""
    return SHOULDER_MODEL["f" if sex == "female" else "m"]["mae"]


def _limb_value(model, basic):
    return float(model["intercept"] + np.dot(model["coef"], terms([basic])[0]))


def _limb_length(part, basic, joints):
    """사진으로 구한 길이(cm). 사진 식을 쓰지 않거나 짐작과 너무 다르면 None."""
    guess = _limb_value(LIMB_MODEL[part]["info"], basic)
    m = LIMB_MODEL[part]["photo"]
    value = guess + m["intercept"] + np.dot(m["coef"], [*basic, joints])
    if not m["use"] or not np.isfinite(value) or abs(value - guess) > m["limit"]:
        return None
    return round(float(value), 1)


def inseam(basic, leg):
    """다리 안쪽 길이(cm)나 None. leg는 앞모습의 골반-무릎-발목 관절 사이 길이."""
    return _limb_length("inseam", basic, leg)


def arm(basic, joints):
    """어깨 끝에서 손목까지의 팔 길이(cm)나 None. joints는 앞모습의 어깨-팔꿈치-손목 관절 사이 길이."""
    return _limb_length("arm", basic, joints)


def arm_mae():
    """사진으로 잰 팔 길이의 평균 오차(cm)."""
    return LIMB_MODEL["arm"]["photo"]["mae"]


def inseam_mae():
    """사진으로 잰 다리 안쪽 길이의 평균 오차(cm)."""
    return LIMB_MODEL["inseam"]["photo"]["mae"]


def thigh(basic):
    """기본 정보만 쓴 허벅지 둘레 짐작값(cm)."""
    return round(_limb_value(LIMB_MODEL["thigh"]["info"], basic), 1)


def thigh_mae():
    """허벅지 둘레 짐작값의 평균 오차(cm)."""
    return LIMB_MODEL["thigh"]["info"]["mae"]
