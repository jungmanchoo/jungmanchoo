import base64
import struct
import zlib
from types import SimpleNamespace

import cv2
import numpy as np
import pytest

import photo


def _b64(im, ext=".png"):
    ok, buf = cv2.imencode(ext, im)
    assert ok
    return base64.b64encode(buf).decode()


def test_ellipse():
    assert photo.ellipse(20, 20) == pytest.approx(np.pi * 20)


def test_decode_accepts_png_jpg_and_data_url():
    im = np.zeros((10, 12, 3), np.uint8)
    assert photo.decode(_b64(im), "front").shape == (10, 12, 3)
    assert photo.decode("data:image/png;base64," + _b64(im), "side").shape == (10, 12, 3)
    assert photo.decode(_b64(im, ".jpg"), "front").shape == (10, 12, 3)
    big = np.zeros((2000, 1000, 3), np.uint8)
    assert photo.decode(_b64(big), "front").shape[:2] == (1600, 800)


@pytest.mark.parametrize("data", [None, 123, b"bytes", "not an image", "AAAA",
                                  _b64(np.zeros((8, 8, 3), np.uint8), ".bmp")])
@pytest.mark.parametrize("view", ["front", "side"])
def test_decode_rejects_bad_input(data, view):
    with pytest.raises(photo.PhotoError) as e:
        photo.decode(data, view)
    msg = str(e.value)
    assert e.value.code == "PHOTO_UNREADABLE" and e.value.view == view
    assert photo.VIEW[view] in msg and "JPG나 PNG" in msg
    assert "정면" not in msg and "옆면" not in msg


def _huge_png():
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", 20000, 20000, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(b"\x00")) + chunk(b"IEND", b"")


def test_decode_refuses_huge_dimensions():
    data = base64.b64encode(_huge_png()).decode()
    with pytest.raises(photo.PhotoError) as e:
        photo.decode(data, "front")
    assert e.value.code == "PHOTO_UNREADABLE" and e.value.view == "front"


class _LM:
    def __init__(self, x, y):
        self.x, self.y = x, y


def _detect(points=None):
    if points is None:
        return SimpleNamespace(pose_landmarks=None)
    pts = [_LM(0.5, 0.5) for _ in range(33)]
    for i, (x, y) in points.items():
        pts[i] = _LM(x, y)
    return SimpleNamespace(pose_landmarks=[pts])


NORMAL_POINTS = {
    0: (0.5, 0.2), 11: (0.4, 0.3), 12: (0.6, 0.3), 23: (0.42, 0.55), 24: (0.58, 0.55),
    27: (0.45, 0.8), 28: (0.55, 0.8),
}


def _prob(rows=slice(5, 380), cols=slice(40, 160)):
    m = np.zeros((384, 204), np.float32)
    m[rows, cols] = 1.0
    return m


def test_silhouette_normal(monkeypatch):
    monkeypatch.setattr(photo, "_detect", lambda im: _detect(NORMAL_POINTS))
    monkeypatch.setattr(photo, "_mask_prob", lambda im: _prob())
    im, mask, p = photo.silhouette(np.zeros((400, 300, 3), np.uint8), "front")
    assert im.shape == (384, 204, 3)
    assert mask.shape == (384, 204) and mask.dtype == bool
    assert p[11] == pytest.approx([72.0, 112.0])


@pytest.mark.parametrize("points,prob,code,view,word", [
    (None, None, "PERSON_NOT_FOUND", "front", "사람을 찾지 못했어요"),
    ({i: (0.5, 0.5) for i in range(33)}, None, "BODY_TOO_SMALL", "side", "몸이 너무 작게"),
    (NORMAL_POINTS, np.zeros((384, 204), np.float32), "OUTLINE_NOT_FOUND", "front", "윤곽"),
])
def test_silhouette_errors(monkeypatch, points, prob, code, view, word):
    monkeypatch.setattr(photo, "_detect", lambda im: _detect(points))
    if prob is not None:
        monkeypatch.setattr(photo, "_mask_prob", lambda im: prob)
    with pytest.raises(photo.PhotoError) as e:
        photo.silhouette(np.zeros((400, 300, 3), np.uint8), view)
    msg = str(e.value)
    assert e.value.code == code and e.value.view == view and word in msg
    assert photo.VIEW[view] in msg
    assert "정면" not in msg and "옆면" not in msg


@pytest.mark.parametrize("rows", [slice(0, 380), slice(5, 384), slice(5, 300)])
def test_silhouette_body_cropped(monkeypatch, rows):
    monkeypatch.setattr(photo, "_detect", lambda im: _detect(NORMAL_POINTS))
    monkeypatch.setattr(photo, "_mask_prob", lambda im: _prob(rows=rows))
    with pytest.raises(photo.PhotoError) as e:
        photo.silhouette(np.zeros((400, 300, 3), np.uint8), "side")
    assert e.value.code == "BODY_CROPPED" and e.value.view == "side"
    assert "잘렸어요" in str(e.value) and "옆모습" in str(e.value)


def test_span_outline_not_found():
    mask = np.zeros((100, 100), bool)
    mask[10:90, 0:10] = True
    p = np.zeros((33, 2))
    p[11] = p[12] = (50, 20)
    p[23] = p[24] = (50, 80)
    with pytest.raises(photo.PhotoError) as e:
        photo._span(mask, p, 0.5, 5.0, "front")
    assert e.value.code == "OUTLINE_NOT_FOUND" and e.value.view == "front"
    assert "앞모습" in str(e.value) and "옆면" not in str(e.value)
    with pytest.raises(photo.PhotoError) as e:
        photo._span(mask, p, 0.5, 5.0)
    assert e.value.code == "OUTLINE_NOT_FOUND" and e.value.view is None


def _view_data(half, mask):
    p = np.zeros((33, 2))
    for i, y in ((11, 90), (13, 150), (15, 200), (23, 210), (25, 300), (27, 390)):
        p[i], p[i + 1] = (100 + half, y), (100 - half, y)
    p[[29, 30, 31, 32]] = (100, 395)
    return np.zeros((420, 200, 3), np.uint8), mask, p


def test_measure_geometry(monkeypatch):
    front = np.zeros((420, 200), bool)
    front[10:410, 60:140] = True
    side = np.zeros((420, 200), bool)
    side[10:410, 80:120] = True

    def fake(im, view):
        return _view_data(30 if view == "front" else 2, front if view == "front" else side)

    monkeypatch.setattr(photo, "silhouette", fake)
    im = np.zeros((500, 1000, 3), np.uint8)
    girths, widths, shoulder, leg, arm, limbs = photo.measure(im, im, 199.5)
    assert widths[0] == pytest.approx([40.0] * len(photo.WIDTHS))
    assert widths[1] == pytest.approx([20.0] * len(photo.WIDTHS))
    for k in ("bust", "waist", "hips"):
        assert girths[k] == pytest.approx(photo.ellipse(40, 20))
    assert shoulder == pytest.approx(30.0)
    assert leg == pytest.approx((90.0 + 90.0) / 2.0)
    assert arm == pytest.approx((60.0 + 50.0) / 2.0)
    assert limbs == dict.fromkeys(photo.LIMBS)  # 팔과 몸통이 한 덩어리라 모두 재지 못한다


def _limb_body():
    """몸통(x 70~130)에서 떨어진 팔(너비 10)과 다리(너비 16). 왼쪽은 관절 번호가 홀수이고 사진의 오른쪽이다."""
    mask = np.zeros((420, 200), bool)
    mask[10:210, 70:130] = True
    mask[90:220, 30:40] = mask[90:220, 160:170] = True
    mask[210:400, 80:96] = mask[210:400, 104:120] = True
    p = np.zeros((33, 2))
    for i, half, y in ((11, 30, 90), (13, 65, 150), (15, 65, 200), (23, 12, 210), (25, 12, 300), (27, 12, 390)):
        p[i], p[i + 1] = (99.5 + half, y), (99.5 - half, y)
    p[11], p[12] = (128, 90), (71, 90)
    return mask, p


def test_limb_width_is_perpendicular_to_the_bone():
    y, x = np.mgrid[:400, :400]
    mask = np.abs(x - y - 100) / np.sqrt(2) <= 10.5  # 45도로 벌린, 너비가 21인 팔
    p = np.zeros((33, 2))
    p[11], p[12], p[13], p[23], p[24] = (200, 100), (150, 100), (320, 220), (190, 300), (160, 300)
    assert photo._limb_width(mask, p, 11, 13, .6, 0, 20) == pytest.approx(21, abs=1)


@pytest.mark.parametrize("side", [0, 1])
def test_limb_width_is_none_when_touching(side):
    mask, p = _limb_body()
    for name, want in (("forearmCm", 10), ("thighCm", 16), ("calfCm", 16)):
        assert photo._limb_width(mask, p, *photo.LIMBS[name], side, 20) == pytest.approx(want, abs=.5)
    mask[150:215, 30:170] = True  # 아래팔이 몸통에 붙음
    mask[240:270, 80:120] = True  # 허벅지가 서로 붙음
    assert photo._limb_width(mask, p, *photo.LIMBS["forearmCm"], side, 20) is None
    assert photo._limb_width(mask, p, *photo.LIMBS["thighCm"], side, 20) is None
    assert photo._limb_width(mask, p, *photo.LIMBS["calfCm"], side, 20) == pytest.approx(16, abs=.5)


@pytest.mark.parametrize("side", [0, 1])
def test_limb_widths_at_their_levels(side):
    """아래로 갈수록 가늘어지는 팔다리라서 재는 높이가 바뀌면 값이 달라진다."""
    y, x = np.mgrid[:500, :700]
    mask = np.zeros((500, 700), bool)
    for center in (100, 290, 410, 600):
        mask |= np.abs(x - center) <= (80 - .15 * y) / 2
    p = np.zeros((33, 2))
    for left, half, top in ((11, 250, 100), (13, 250, 200), (15, 250, 300), (23, 60, 200), (25, 60, 300), (27, 60, 400)):
        p[left], p[left + 1] = (350 + half, top), (350 - half, top)
    want = {"upperArmCm": 56, "forearmCm": 45.5, "wristCm": 35.75, "thighCm": 42.5, "calfCm": 30.5}
    got = {name: photo._limb_width(mask, p, *at, side, 20) for name, at in photo.LIMBS.items()}
    assert got == pytest.approx(want, abs=1.5)


@pytest.mark.parametrize("side,body", [(0, slice(105, 170)), (1, slice(30, 95))])
def test_arm_past_its_own_side_of_the_body_is_none(side, body):
    mask, p = _limb_body()
    mask[150:215] = False
    mask[150:215, body] = True  # 가까운 쪽 어깨-골반 선만 넘고 반대쪽 선에는 닿지 않음
    assert photo._limb_width(mask, p, *photo.LIMBS["forearmCm"], side, 20) is None


@pytest.mark.parametrize("side", [0, 1])
def test_thigh_with_a_hand_on_it_is_none(side):
    mask, p = _limb_body()
    mask[240:270, 120:132] = mask[240:270, 68:80] = True  # 허벅지 바깥에 붙은 손
    p[19], p[20] = (126, 250), (74, 250)
    assert photo._limb_width(mask, p, *photo.LIMBS["thighCm"], side, 20) is None
    assert photo._limb_width(mask, p, *photo.LIMBS["calfCm"], side, 20) == pytest.approx(16, abs=.5)


def test_limb_width_is_none_off_the_body_or_without_a_bone():
    mask, p = _limb_body()
    p[15] = (500, 900)
    assert photo._limb_width(mask, p, 13, 15, .95, 0, 20) is None
    p[15] = p[13]
    assert photo._limb_width(mask, p, 13, 15, .95, 0, 20) is None


def test_measure_limbs_averages_sides_and_uses_the_measured_side(monkeypatch):
    mask, p = _limb_body()
    mask[90:220, 30:44] = True  # 사진 왼쪽 팔만 너비 14
    side_mask = np.zeros((420, 200), bool)
    side_mask[10:400, 80:120] = True

    def fake(im, view):
        if view == "front":
            return im, mask, p
        return _view_data(2, side_mask)

    monkeypatch.setattr(photo, "silhouette", fake)
    im = np.zeros((420, 200, 3), np.uint8)
    limbs = photo.measure(im, im, 389 / 2)[5]  # 1cm에 2픽셀
    assert limbs["forearmCm"] == pytest.approx(6, abs=.3)
    assert limbs["calfCm"] == pytest.approx(8, abs=.3)
    assert limbs["thighCm"] == pytest.approx(8, abs=.3)
    p[[19, 20]] = (135, 255), (64, 255)  # 두 손이 허벅지에서 8cm쯤 떨어짐
    assert photo.measure(im, im, 389 / 2)[5]["thighCm"] is None
    mask[150:215, 30:80] = True  # 그 팔을 몸통에 붙이면 반대쪽만 쓴다
    assert photo.measure(im, im, 389 / 2)[5]["forearmCm"] == pytest.approx(5, abs=.3)


def test_measure_leg_is_front_diagonal_mean_and_ignores_side(monkeypatch):
    front = np.zeros((420, 200), bool)
    front[10:410, 60:140] = True
    side = np.zeros((420, 200), bool)
    side[10:410, 80:120] = True

    def fake(side_knee_y):
        def run(im, view):
            if view == "front":
                im_, mask, p = _view_data(30, front)
                p[23], p[25], p[27] = (60, 200), (90, 290), (120, 400)
                p[24], p[26], p[28] = (140, 200), (120, 300), (110, 380)
            else:
                im_, mask, p = _view_data(2, side)
                p[25], p[26], p[27], p[28] = (80, side_knee_y), (120, side_knee_y), (70, 410), (130, 410)
            return im_, mask, p
        return run

    monkeypatch.setattr(photo, "silhouette", fake(300))
    im = np.zeros((420, 200, 3), np.uint8)
    girths, widths, shoulder, leg, arm, limbs = photo.measure(im, im, 199.5)
    # z는 앞모습 행 높이 차 399 / 199.5 = 2. 왼쪽과 오른쪽을 각각 2D 거리로 더한 뒤 평균 낸다.
    want = (np.hypot(30, 90) + np.hypot(30, 110) + np.hypot(20, 100) + np.hypot(10, 80)) / 2 / 2.0
    assert leg == pytest.approx(want)
    monkeypatch.setattr(photo, "silhouette", fake(100))
    assert photo.measure(im, im, 199.5)[3] == pytest.approx(want)


@pytest.mark.parametrize("bad_view", ["front", "side"])
def test_measure_outline_not_found_view(monkeypatch, bad_view):
    good = np.zeros((420, 200), bool)
    good[10:410, 60:140] = True
    bad = np.zeros((420, 200), bool)
    bad[10:410, 0:10] = True

    def fake(im, view):
        return _view_data(30 if view == "front" else 2, bad if view == bad_view else good)

    monkeypatch.setattr(photo, "silhouette", fake)
    im = np.zeros((420, 200, 3), np.uint8)
    with pytest.raises(photo.PhotoError) as e:
        photo.measure(im, im, 199.5)
    assert e.value.code == "OUTLINE_NOT_FOUND" and e.value.view == bad_view


@pytest.mark.parametrize("front_half,side_half", [(0, 2), (30, 50)])
def test_measure_wrong_pose(monkeypatch, front_half, side_half):
    mask = np.zeros((420, 200), bool)
    mask[10:410, 60:140] = True

    def fake(im, view):
        return _view_data(front_half if view == "front" else side_half, mask)

    monkeypatch.setattr(photo, "silhouette", fake)
    im = np.zeros((420, 200, 3), np.uint8)
    with pytest.raises(photo.PhotoError) as e:
        photo.measure(im, im, 199.5)
    msg = str(e.value)
    assert e.value.code == "WRONG_POSE" and e.value.view is None
    assert "앞모습과 옆모습" in msg and "정면" not in msg and "옆면" not in msg


def test_decode_keeps_one_pixel_of_a_thin_image():
    assert photo.decode(_b64(np.zeros((1, 4000, 3), np.uint8)), "front").shape == (1, 1600, 3)


def test_silhouette_refuses_a_sliver(monkeypatch):
    points = np.full((33, 2), 100.)
    points[:, 1] = 200
    points[0, 1], points[31, 1] = 20, 370  # 관절은 넓게 퍼졌지만 윤곽은 한 줄뿐이다
    monkeypatch.setattr(photo, "_detect", lambda im: type("R", (), {"pose_landmarks": [
        [type("P", (), {"x": x / 200, "y": y / 400}) for x, y in points]]}))

    def line(im):
        prob = np.zeros(im.shape[:2], np.float32)
        prob[199:202] = 1
        return prob
    monkeypatch.setattr(photo, "_mask_prob", line)
    with pytest.raises(photo.PhotoError) as e:
        photo.silhouette(np.zeros((400, 200, 3), np.uint8), "side")
    assert (e.value.code, e.value.view) == ("OUTLINE_NOT_FOUND", "side")


@pytest.mark.parametrize("kernel, size, stride", [(1, 16, 1), (3, 16, 1), (7, 16, 1), (3, 17, 2)])
def test_deform_conv2d_matches_torchvision(kernel, size, stride):
    torch = pytest.importorskip("torch")
    ops = pytest.importorskip("torchvision.ops")
    torch.manual_seed(0)
    n, points = (size - 1) // stride + 1, kernel * kernel
    args = dict(input=torch.randn(1, 4, size, size), offset=torch.randn(1, 2 * points, n, n) * 8,  # 그림 밖을 가리키는 점도 있다
                weight=torch.randn(6, 4, kernel, kernel), bias=torch.randn(6), stride=(stride, stride),
                padding=kernel // 2, mask=torch.rand(1, points, n, n) * 2)
    torch.testing.assert_close(photo._deform_conv2d(**args), ops.deform_conv2d(**args), rtol=1e-4, atol=1e-3)
