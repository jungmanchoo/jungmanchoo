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
    girths, widths, shoulder, leg = photo.measure(im, im, 199.5)
    assert widths[0] == pytest.approx([40.0] * len(photo.WIDTHS))
    assert widths[1] == pytest.approx([20.0] * len(photo.WIDTHS))
    for k in ("bust", "waist", "hips"):
        assert girths[k] == pytest.approx(photo.ellipse(40, 20))
    assert shoulder == pytest.approx(30.0)
    assert leg == pytest.approx((90.0 + 90.0) / 2.0)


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
    girths, widths, shoulder, leg = photo.measure(im, im, 199.5)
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
