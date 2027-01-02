import numpy as np
import pytest

import photo
import sizes

GUESS = {"bust": (95.0, 2.7), "waist": (84.0, 3.1), "hips": (97.0, 2.0)}
WIDTHS = [[9.0] + [30.0] * (len(photo.WIDTHS) - 1), [7.0] + [22.0] * (len(photo.WIDTHS) - 1)]
RAW = {k: GUESS[k][0] for k in sizes.GIRTHS}


def test_size_model_shape():
    assert sizes.SIZE_MODEL["people"] == 6106
    assert set(sizes.SIZE_MODEL["models"]) == set(sizes.GIRTHS)
    for m in sizes.SIZE_MODEL["models"].values():
        assert len(m["coef"]) == 17 and m["mae"] > 0
    assert set(sizes.SHOULDER_MODEL) == {"info", "f", "m"}
    assert len(sizes.SHOULDER_MODEL["info"]["coef"]) == 17
    for k in ("f", "m"):
        assert len(sizes.SHOULDER_MODEL[k]["coef"]) == 4 and sizes.SHOULDER_MODEL[k]["mae"] > 0


def test_terms_columns():
    h, w, a, f = 170.0, 75.0, 28.0, 1.0
    row = sizes.terms([[h, w, a, f]])[0]
    z = [h, w, a, w / (h / 100) ** 2, np.log(w), h * w / 100, w * a / 100, a * a / 100]
    assert row == pytest.approx([*z, *(v * f for v in z), f])
    assert sizes.terms([[h, w, a, 0.0]])[0] == pytest.approx([*z, *([0.0] * 8), 0.0])


def test_saved_formula_grows_with_weight():
    for height in range(140, 201, 5):
        for age in (18, 20, 30, 45, 60, 75, 90):
            for female in (False, True):
                weights = [w for w in range(30, 151, 2) if 16 <= w / (height / 100) ** 2 <= 40]
                if len(weights) < 2:
                    continue
                T = sizes.terms([[height, w, age, female] for w in weights])
                for key in sizes.GIRTHS:
                    m = sizes.SIZE_MODEL["models"][key]
                    vals = m["intercept"] + T @ np.array(m["coef"])
                    assert (np.diff(vals) > 0).all(), (height, age, female, key)


def test_estimate_matches_formula_and_sex():
    got = sizes.estimate("female", 163, 55, 28)
    base = sizes.size_girths([163, 55, 28, True])
    for k in sizes.GIRTHS:
        assert got[k] == (round(base[k], 1), sizes.SIZE_MODEL["models"][k]["mae"])
    assert sizes.estimate("female", 163, 55, 28) != sizes.estimate("male", 163, 55, 28)


@pytest.fixture
def simple_model(monkeypatch):
    n = len(photo.WIDTHS)
    pick = lambda i: [float(j == i) for j in range(2 * n + 3)]
    male, female = [170, 75, 28, False], [170, 74, 27, True]
    base_m, base_f = sizes.size_girths(male), sizes.size_girths(female)
    basic = {"bust": [.5, 0, 0, 0], "waist": [0, 1, 0, 3], "hips": [0, 0, 1, 0]}
    photo_ = {"bust": pick(0), "waist": pick(n), "hips": pick(2 * n + 2)}
    p_m = {"bust": WIDTHS[0][0], "waist": WIDTHS[1][0], "hips": RAW["hips"]}
    p_f = {"bust": WIDTHS[0][0], "waist": WIDTHS[1][0], "hips": RAW["hips"]}
    models = {}
    for k in sizes.GIRTHS:
        intercept = GUESS[k][0] - base_m[k] - np.dot(basic[k], male) - p_m[k]
        fcoef = GUESS[k][0] - base_f[k] - np.dot(basic[k], female) - p_f[k] - intercept
        models[k] = {"intercept": intercept, "basic": basic[k][:3] + [basic[k][3] + fcoef],
                     "photo": photo_[k]}
    monkeypatch.setitem(sizes.PHOTO_MODEL, "models", models)


def test_tight_clothes_use_learned_formula(simple_model):
    basic = [170, 74, 27, True]
    reason, final = sizes.blend(RAW, WIDTHS, basic, GUESS)
    assert reason is None
    seen = [*WIDTHS[0], *WIDTHS[1], *(RAW[k] for k in sizes.GIRTHS)]
    base = sizes.size_girths(basic)
    for k in sizes.GIRTHS:
        m = sizes.PHOTO_MODEL["models"][k]
        want = base[k] + m["intercept"] + np.dot(m["basic"], basic) + np.dot(m["photo"], seen)
        assert final[k] == (pytest.approx(want, abs=.051), sizes.PHOTO_MODEL["mae"][k])
        assert final[k][0] == pytest.approx(GUESS[k][0])


def test_formula_result_far_from_estimate_is_refused(simple_model):
    wide = [[19.0] + WIDTHS[0][1:], WIDTHS[1]]
    ok = [170, 75, 28, False]
    assert sizes.blend(RAW, WIDTHS, ok, GUESS)[0] is None
    assert sizes.blend(RAW, wide, ok, GUESS) == ("mismatch", GUESS)


def test_loose_ellipse_far_from_estimate_uses_formula(monkeypatch):
    n = len(photo.WIDTHS)
    basic = [170, 75, 28, False]
    base = sizes.size_girths(basic)
    models = {k: {"intercept": GUESS[k][0] - base[k], "basic": [0, 0, 0, 0], "photo": [0.0] * (2 * n + 3)}
              for k in sizes.GIRTHS}
    monkeypatch.setitem(sizes.PHOTO_MODEL, "models", models)
    far = {k: GUESS[k][0] + 30 for k in sizes.GIRTHS}
    reason, final = sizes.blend(far, WIDTHS, basic, GUESS)
    assert reason is None
    for k in sizes.GIRTHS:
        assert final[k][0] == pytest.approx(GUESS[k][0], abs=.051)
        assert final[k][1] == sizes.PHOTO_MODEL["mae"][k]


def test_photo_formula_column_order(monkeypatch):
    n = len(photo.WIDTHS)
    basic = [170.0, 75.0, 28.0, False]
    girths = {"bust": 91.0, "waist": 83.0, "hips": 96.0}
    widths = [[10.0 + i for i in range(n)], [50.0 + i for i in range(n)]]
    seen = [*basic, *widths[0], *widths[1], *(girths[k] for k in sizes.GIRTHS)]
    base = sizes.size_girths(basic)["bust"]
    for i, want in enumerate(seen):
        m = {"intercept": 0.0, "basic": [0.0] * 4, "photo": [0.0] * (2 * n + 3)}
        if i < 4:
            m["basic"][i] = 1.0
        else:
            m["photo"][i - 4] = 1.0
        monkeypatch.setitem(sizes.PHOTO_MODEL, "models", {k: m for k in sizes.GIRTHS})
        assert sizes.photo_girths(girths, widths, basic)["bust"] == round(base + want, 1)


def test_photo_formula_is_size_value_plus_correction(monkeypatch):
    n = len(photo.WIDTHS)
    basic = [170, 75, 28, False]
    girths = {"bust": 91.0, "waist": 83.0, "hips": 96.0}
    models = {}
    for j, k in enumerate(sizes.GIRTHS):
        photo_ = [0.0] * (2 * n + 3)
        photo_[j] = 0.25 + j * 0.1
        models[k] = {"intercept": 0.1234 + j, "basic": [0.01, 0.02, 0.03, 0.04], "photo": photo_}
    monkeypatch.setitem(sizes.PHOTO_MODEL, "models", models)
    seen = [*WIDTHS[0], *WIDTHS[1], *(girths[k] for k in sizes.GIRTHS)]
    base = sizes.size_girths(basic)
    got = sizes.photo_girths(girths, WIDTHS, basic)
    for k, m in models.items():
        want = base[k] + m["intercept"] + np.dot(m["basic"], basic) + np.dot(m["photo"], seen)
        assert got[k] == round(want, 1)


def test_blend_accepts_exactly_7cm_and_refuses_over(monkeypatch):
    basic = [170, 75, 28, False]
    guess = sizes.estimate("male", 170, 75, 28)
    base = sizes.size_girths(basic)
    n = len(photo.WIDTHS)

    def models_with(delta):
        return {k: {"intercept": guess[k][0] + delta - base[k], "basic": [0.0] * 4, "photo": [0.0] * (2 * n + 3)}
                for k in sizes.GIRTHS}

    monkeypatch.setitem(sizes.PHOTO_MODEL, "models", models_with(7.0))
    reason, final = sizes.blend({k: guess[k][0] for k in sizes.GIRTHS}, WIDTHS, basic, guess)
    assert reason is None
    for k in sizes.GIRTHS:
        assert final[k][0] == round(guess[k][0] + 7.0, 1)
    monkeypatch.setitem(sizes.PHOTO_MODEL, "models", models_with(7.1))
    assert sizes.blend({k: guess[k][0] for k in sizes.GIRTHS}, WIDTHS, basic, guess) == ("mismatch", guess)


def test_blend_refuses_formula_outside_50_140(monkeypatch):
    n = len(photo.WIDTHS)
    basic = [170, 75, 28, False]
    base = sizes.size_girths(basic)
    guess = {"bust": (50.5, 2.42), "waist": (60.0, 2.65), "hips": (70.0, 1.82)}
    models = {}
    for k in sizes.GIRTHS:
        target = 49.9 if k == "bust" else guess[k][0]
        models[k] = {"intercept": target - base[k], "basic": [0.0] * 4, "photo": [0.0] * (2 * n + 3)}
    monkeypatch.setitem(sizes.PHOTO_MODEL, "models", models)
    assert sizes.blend({k: 90.0 for k in sizes.GIRTHS}, WIDTHS, basic, guess) == ("mismatch", guess)


@pytest.mark.parametrize("female", [False, True])
def test_shoulder_both_branches(female):
    basic = [170, 70, 30, female]
    X = sizes.terms([basic])
    info = sizes.SHOULDER_MODEL["info"]
    want_info = float((info["intercept"] + X @ np.array(info["coef"]))[0])
    assert sizes.shoulder(basic) == pytest.approx(want_info)
    model = sizes.SHOULDER_MODEL["f" if female else "m"]
    for joint in (38.0, 45.0):
        want = float(model["intercept"] + np.dot(model["coef"], [*basic[:3], joint]))
        assert sizes.shoulder(basic, joint) == pytest.approx(want)
    assert sizes.shoulder(basic, 45.0) > sizes.shoulder(basic)
    assert sizes.shoulder_mae("female" if female else "male") == model["mae"]


def test_model_file_matches_measurement():
    assert set(sizes.PHOTO_MODEL["models"]) == set(sizes.GIRTHS)
    assert "ratio" not in sizes.PHOTO_MODEL
    for k, m in sizes.PHOTO_MODEL["models"].items():
        assert len(m["basic"]) == 4 and len(m["photo"]) == 2 * len(photo.WIDTHS) + 3
        assert set(sizes.PHOTO_MODEL["shift"][k]) == {"f", "m"}


def test_limb_model_shape():
    inseam, arm, thigh = (sizes.LIMB_MODEL[part] for part in ("inseam", "arm", "thigh"))
    assert len(arm["info"]["coef"]) == 17 and len(arm["photo"]["coef"]) == 5
    assert len(inseam["info"]["coef"]) == 17 and inseam["info"]["mae"] > 0
    assert len(inseam["photo"]["coef"]) == 5 and inseam["photo"]["mae"] > 0
    assert len(thigh["info"]["coef"]) == 17 and thigh["info"]["mae"] > 0


def test_limb_guess_ranges_and_thigh_grows_with_weight():
    inseam, arm, thigh = (sizes.LIMB_MODEL[part]["info"] for part in ("inseam", "arm", "thigh"))
    for height in range(140, 201):
        for female in (0.0, 1.0):
            W, A = np.meshgrid(np.arange(30, 151), np.arange(18, 91))
            W, A = W.ravel(), A.ravel()
            bmi = W / (height / 100) ** 2
            ok = (bmi >= 16) & (bmi <= 40)
            W, A = W[ok], A[ok]
            if not len(W):
                continue
            X = sizes.terms(np.c_[np.full(len(W), height), W, A, np.full(len(W), female)])
            ins = inseam["intercept"] + X @ np.array(inseam["coef"])
            th = thigh["intercept"] + X @ np.array(thigh["coef"])
            assert ((ins >= 15) & (ins <= 250)).all(), (height, female)
            arms = arm["intercept"] + X @ np.array(arm["coef"])
            assert ((arms >= 35) & (arms <= 80)).all(), (height, female)
            assert ((th >= 0) & (th <= 300)).all(), (height, female)
            for age in np.unique(A):
                sel = A == age
                order = np.argsort(W[sel])
                assert (np.diff(th[sel][order]) > 0).all(), (height, female, age)


def test_inseam_uses_photo_when_close():
    basic = [163, 55, 28, True]
    m = sizes.LIMB_MODEL["inseam"]
    guess = float(m["info"]["intercept"] + np.dot(m["info"]["coef"], sizes.terms([basic])[0]))
    leg = 60.0
    want = guess + m["photo"]["intercept"] + np.dot(m["photo"]["coef"], [*basic, leg])
    assert sizes.inseam(basic, leg) == round(want, 1)
    assert sizes.inseam_mae() == m["photo"]["mae"]


def test_inseam_limit_compared_before_rounding():
    basic = [163, 55, 28, True]
    m = sizes.LIMB_MODEL["inseam"]["photo"]
    limit = m["limit"]
    guess = float(sizes.LIMB_MODEL["inseam"]["info"]["intercept"]
                  + np.dot(sizes.LIMB_MODEL["inseam"]["info"]["coef"], sizes.terms([basic])[0]))
    base = m["intercept"] + np.dot(m["coef"][:4], basic)
    # 0.04는 반올림한 값끼리 빼면 limit 이하로 보이는 경우다
    for delta, kept in ((limit - 0.01, True), (limit, True), (limit + 0.01, False),
                        (limit + 0.04, False), (-limit - 0.01, False)):
        leg = (delta - base) / m["coef"][4]
        got = sizes.inseam(basic, leg)
        if kept:
            assert got == round(guess + delta, 1)
        else:
            assert got is None


def test_inseam_not_used_returns_none(monkeypatch):
    monkeypatch.setitem(sizes.LIMB_MODEL["inseam"]["photo"], "use", False)
    assert sizes.inseam([163, 55, 28, True], 60.0) is None


@pytest.mark.parametrize("leg", [float("nan"), float("inf"), float("-inf")])
def test_inseam_non_finite_is_none(leg):
    assert sizes.inseam([163, 55, 28, True], leg) is None


def test_thigh_guess_and_mae():
    m = sizes.LIMB_MODEL["thigh"]["info"]
    for basic in ([163, 55, 28, True], [170, 75, 28, False]):
        want = float(m["intercept"] + np.dot(m["coef"], sizes.terms([basic])[0]))
        assert sizes.thigh(basic) == round(want, 1)
    assert sizes.thigh_mae() == m["mae"]
    assert sizes.thigh([163, 55, 28, True]) != sizes.thigh([163, 55, 28, False])


@pytest.mark.parametrize("basic", [[163, 55, 28, True], [175, 70, 30, False]])
def test_arm_uses_photo_when_close(basic):
    m = sizes.LIMB_MODEL["arm"]
    guess = m["info"]["intercept"] + np.dot(m["info"]["coef"], sizes.terms([basic])[0])
    base = m["photo"]["intercept"] + np.dot(m["photo"]["coef"][:4], basic)
    joints = (.5 - base) / m["photo"]["coef"][4]
    assert 40 < guess < 65
    assert sizes.arm(basic, joints) == round(float(guess + .5), 1)
    assert sizes.arm(basic, joints + (m["photo"]["limit"] + 1) / m["photo"]["coef"][4]) is None
    assert sizes.arm_mae() == m["photo"]["mae"] == 1.18
