"""앞모습·옆모습 사진에서 몸의 너비와 두께를 재고 타원 둘레를 계산한다. 사진은 메모리에서만 다루고 저장하지 않는다."""
import base64, binascii, functools, os, sys
from pathlib import Path

# 작은 파일이 아주 큰 그림으로 풀려 메모리를 다 쓰지 않게 한다
os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", str(100_000_000))

import cv2
import numpy as np

POSE_MODEL = Path(__file__).resolve().parent / "models" / "pose_landmarker_heavy.task"
SEG_MODEL, SEG_REV = "ZhengPeng7/BiRefNet_lite", "2ae66b9b0d60c56f52edeb37328a1fa5e425bfcc"
# 어깨(0)와 골반(1) 관절 사이의 높이. 허리는 가장 가는 곳, 엉덩이는 가장 굵은 곳을 고른다.
LEVELS = {"bust": (np.array([.32]), np.argmin), "waist": (np.arange(.5, .86, .05), np.argmin),
          "hips": (np.arange(.9, 1.16, .05), np.argmax)}
WIDTHS = np.arange(.2, 1.16, .05)  # 학습식에 넣는 너비·두께의 높이. 바꾸면 photo_model.json까지 다시 만들어야 한다
# 팔다리의 너비를 재는 곳: 뼈의 양 끝 관절(왼쪽 번호, 오른쪽은 1을 더한다)과 그 사이의 높이(0~1)
LIMBS = {"upperArmCm": (11, 13, .6), "forearmCm": (13, 15, .3), "wristCm": (13, 15, .95),
         "thighCm": (23, 25, .5), "calfCm": (25, 27, .3)}
HAND_CM = 10  # 손 관절이 이보다 가까우면 손까지 허벅지로 잰다. 촬영실 사진 1,248장에서는 가장 가까운 손이 13cm였다
VIEW = {"front": "앞모습", "side": "옆모습"}


class PhotoError(ValueError):
    """사용자에게 그대로 보여 줄 문구와 오류 코드, 어느 사진인지 담는다."""

    def __init__(self, message, code, view=None):
        super().__init__(message)
        self.code = code
        self.view = view


@functools.cache
def _pose():
    from mediapipe.tasks.python import BaseOptions, vision
    # 경로에 한글이 있어도 열리도록 파일 내용을 넘긴다
    return vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_buffer=POSE_MODEL.read_bytes()), running_mode=vision.RunningMode.IMAGE))


def _deform_conv2d(input, offset, weight, bias=None, stride=(1, 1), padding=0, mask=None):
    """torchvision의 deform_conv2d와 같은 값을 낸다. 그쪽은 CPU에서 코어를 하나만 써서 윤곽 따기 시간의 80%를 차지했다.
    shortcut: 윤곽 모델이 쓰는 경우(사진 한 장, 정사각형 여백, 묶음 없음)만 된다. SEG_REV를 바꾸면 다시 견준다."""
    import torch
    import torch.nn.functional as F
    _, c, h, w = input.shape
    out, _, kh, kw = weight.shape
    oh, ow = offset.shape[2:]
    ky, kx = torch.meshgrid(torch.arange(kh), torch.arange(kw), indexing="ij")
    at = offset[0].view(kh * kw, 2, oh, ow)
    y = at[:, 0] + ky.reshape(-1, 1, 1) + torch.arange(oh).view(-1, 1) * stride[0] - padding
    x = at[:, 1] + kx.reshape(-1, 1, 1) + torch.arange(ow) * stride[1] - padding
    grid = torch.stack([(2 * x + 1) / w - 1, (2 * y + 1) / h - 1], -1)
    # 커널의 점마다 한 묶음으로 두면 grid_sample이 코어를 모두 쓴다
    seen = F.grid_sample(input.expand(kh * kw, -1, -1, -1), grid, align_corners=False)
    if mask is not None:
        seen *= mask[0].unsqueeze(1)
    y = weight.permute(0, 2, 3, 1).reshape(out, -1) @ seen.view(kh * kw * c, -1)
    if bias is not None:
        y += bias[:, None]
    return y.view(1, out, oh, ow)


@functools.cache
def _seg():
    import torch
    from transformers import AutoModelForImageSegmentation
    net = AutoModelForImageSegmentation.from_pretrained(SEG_MODEL, revision=SEG_REV, code_revision=SEG_REV,
                                                         trust_remote_code=True).eval()
    if torch.cuda.is_available():
        return net.half().cuda()
    sys.modules[type(net).__module__].deform_conv2d = _deform_conv2d
    return net.float()


def decode(data, view):
    try:
        if not isinstance(data, str):
            raise TypeError
        raw = base64.b64decode(data.split(",", 1)[-1], validate=True)
        if not (raw.startswith(b"\xff\xd8\xff") or raw.startswith(b"\x89PNG\r\n\x1a\n")):
            raise ValueError
        im = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)  # 휴대폰 회전 정보(EXIF)도 적용된다
    except (AttributeError, TypeError, ValueError, binascii.Error, cv2.error):
        im = None
    if im is None:
        raise PhotoError(f"{VIEW[view]} 사진을 읽지 못했어요. JPG나 PNG 사진을 올려 주세요.", "PHOTO_UNREADABLE", view)
    scale = 1600 / max(im.shape[:2])
    if scale >= 1:
        return im
    h, w = im.shape[:2]
    # 아주 가늘고 긴 그림은 줄이면 0픽셀이 되므로 1픽셀은 남긴다
    return cv2.resize(im, (max(1, round(w * scale)), max(1, round(h * scale))), interpolation=cv2.INTER_AREA)


def _detect(im):
    import mediapipe as mp
    return _pose().detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(im, cv2.COLOR_BGR2RGB)))


def _mask_prob(im):
    import torch
    x = cv2.cvtColor(cv2.resize(im, (1024, 1024)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    x = (x - np.array([.485, .456, .406], np.float32)) / np.array([.229, .224, .225], np.float32)
    with torch.inference_mode():
        net = _seg()
        q = next(net.parameters())
        return net(torch.from_numpy(x).permute(2, 0, 1)[None].to(q.device, q.dtype))[-1].sigmoid()[0, 0].float().cpu().numpy()


def warm():
    """처음 요청을 받기 전에 두 모델을 한 번씩 불러 둔다."""
    dummy = np.zeros((64, 64, 3), np.uint8)
    _detect(dummy)
    _mask_prob(dummy)


def silhouette(im, view):
    """몸 주변만 잘라 (잘린 사진, 몸 마스크, 관절 좌표)를 돌려준다."""
    r = _detect(im)
    if not r.pose_landmarks:
        raise PhotoError(f"{VIEW[view]} 사진에서 사람을 찾지 못했어요. 머리부터 발까지 나오게 찍어 주세요.", "PERSON_NOT_FOUND", view)
    h, w = im.shape[:2]
    p = np.array([[q.x * w, q.y * h] for q in r.pose_landmarks[0]])
    (x0, y0), (x1, y1) = p.min(0), p.max(0)
    m = .3 * (y1 - y0)  # 관절은 눈높이부터라 머리 위까지 넉넉히 둔다
    x0, y0, x1, y1 = int(max(0, x0 - m)), int(max(0, y0 - m)), int(min(w, x1 + m)), int(min(h, y1 + m))
    if x1 - x0 < 50 or y1 - y0 < 200:
        raise PhotoError(f"{VIEW[view]} 사진에서 몸이 너무 작게 나왔어요. 조금 더 가까이에서 찍어 주세요.", "BODY_TOO_SMALL", view)
    im, p = im[y0:y1, x0:x1].copy(), p - [x0, y0]
    h, w = im.shape[:2]
    prob = _mask_prob(im)
    mask = (cv2.resize(prob, (w, h)) > .5).astype(np.uint8)
    _, lab, st, _ = cv2.connectedComponentsWithStats(mask)
    mid = p[[11, 12, 23, 24]].mean(0).round().astype(int)
    k = lab[min(max(mid[1], 0), h - 1), min(max(mid[0], 0), w - 1)]
    if k == 0 or np.ptp(np.where((lab == k).any(1))[0]) < 100:  # 100픽셀보다 낮은 조각은 몸이 아니다
        raise PhotoError(f"{VIEW[view]} 사진에서 몸의 윤곽을 따지 못했어요. 단순한 배경 앞에서 다시 찍어 주세요.", "OUTLINE_NOT_FOUND", view)
    mask = lab == k
    rows = np.where(mask.any(1))[0]
    if rows[0] == 0 or rows[-1] == h - 1 or p[[27, 28], 1].max() > rows[-1]:
        raise PhotoError(f"{VIEW[view]} 사진에서 머리나 발이 잘렸어요. 머리부터 발까지 나오게 찍어 주세요.", "BODY_CROPPED", view)
    return im, mask, p


def _span(mask, p, t, tol, view=None):
    sh, hp = p[[11, 12]].mean(0), p[[23, 24]].mean(0)
    cx, y = sh + t * (hp - sh)
    y = int(round(min(max(y, 0), mask.shape[0] - 1)))
    d = np.diff(np.r_[0, mask[y].astype(int), 0])
    a, b = np.where(d == 1)[0], np.where(d == -1)[0]
    s = (a <= cx + tol) & (b >= cx - tol)
    if not s.any():
        raise PhotoError("몸통의 너비를 재지 못했어요. 앞모습과 옆모습을 바르게 서서 다시 찍어 주세요.", "OUTLINE_NOT_FOUND", view)
    return y, int(a[s].min()), int(b[s].max())


def _limb_width(mask, p, a, b, t, side, hand):
    """앞모습에서 뼈에 수직으로 잰 너비(픽셀). side는 0이 왼쪽, 1이 오른쪽.
    몸통이나 반대쪽 다리와 붙어 있거나, 다리에서 hand픽셀 안에 손이 있으면 None."""
    start, end = p[a + side], p[b + side]
    bone = end - start
    length = np.hypot(*bone)
    if length < 1:
        return None
    step = np.arange(-max(mask.shape), max(mask.shape) + .5, .5)
    line = start + t * bone + step[:, None] * np.array([-bone[1], bone[0]]) / length
    x, y = np.rint(line).astype(int).T
    inside = (x >= 0) & (x < mask.shape[1]) & (y >= 0) & (y < mask.shape[0])
    inside[inside] = mask[y[inside], x[inside]]
    mid = len(step) // 2
    if not inside[mid]:
        return None
    lo, hi = mid - np.argmin(inside[mid::-1]) + 1, mid + np.argmin(inside[mid:])
    # 팔은 어깨-골반 선, 다리는 두 다리의 가운데 선을 넘으면 몸통이나 반대쪽 다리까지 잰 것이다
    top, bottom = (p[11 + side], p[23 + side]) if a < 23 else (p[[23, 24]].mean(0), p[[27, 28]].mean(0))
    body = np.interp(line[lo:hi, 1], [top[1], bottom[1]], [top[0], bottom[0]])
    outward = np.sign(p[a + side, 0] - p[a + 1 - side, 0])
    if ((line[lo:hi, 0] - body) * outward <= 0).any():
        return None
    if a >= 23 and np.linalg.norm(line[lo:hi, None] - p[[15, 16, 17, 18, 19, 20, 21, 22]], axis=2).min() < hand:
        return None
    return float((hi - lo) / 2)


def ellipse(w, d):
    a, b = w / 2, d / 2
    return float(np.pi * (3 * (a + b) - np.sqrt((3 * a + b) * (a + 3 * b))))


def measure(front, side, height):
    """(부위별 타원 둘레 cm, WIDTHS 높이의 앞모습 너비와 옆모습 두께 cm, 앞모습 어깨 관절 사이 cm,
    앞모습의 골반에서 발목까지 관절 사이 cm, 앞모습의 어깨에서 손목까지 관절 사이 cm, LIMBS 부위의 앞모습 너비 cm나 None)"""
    views = []
    for im, view in ((front, "front"), (side, "side")):
        im, mask, p = silhouette(im, view)
        rows = np.where(mask.any(1))[0]
        views.append((im, mask, p, (rows[-1] - rows[0]) / height))
    shoulder = [abs(p[11, 0] - p[12, 0]) / (z * height) for _, _, p, z in views]
    if shoulder[0] < .12 or shoulder[1] > .6 * shoulder[0]:
        raise PhotoError("앞모습과 옆모습 사진을 확인해 주세요. 첫 장은 앞모습, 둘째 장은 완전히 옆으로 선 사진이어야 해요.", "WRONG_POSE", None)
    girths = {}
    widths = []
    for view, (_, mask, p, z) in zip(("front", "side"), views):
        spans = [_span(mask, p, t, .015 * z * height, view) for t in WIDTHS]
        widths.append([(b - a) / z for _, a, b in spans])
    for key, (levels, choose) in LEVELS.items():
        spans = [[_span(mask, p, t, .015 * z * height, view)
                  for view, (_, mask, p, z) in zip(("front", "side"), views)] for t in levels]
        sizes = [[(s[2] - s[1]) / v[3] for s, v in zip(row, views)] for row in spans]
        i = int(choose([ellipse(*s) for s in sizes]))
        girths[key] = ellipse(*sizes[i])
    _, mask, p, z = views[0]
    shoulder_joint = float(np.hypot(*(p[11] - p[12])) / z)

    def bones(a, b, c):
        """세 관절을 이은 길이의 좌우 평균. 식을 만들 때와 같아야 한다"""
        return float(np.mean([np.hypot(*(p[a + i] - p[b + i])) + np.hypot(*(p[b + i] - p[c + i])) for i in (0, 1)]) / z)

    limbs = {}
    for name, (a, b, t) in LIMBS.items():
        seen = [w for w in (_limb_width(mask, p, a, b, t, side, HAND_CM * z) for side in (0, 1)) if w is not None]
        limbs[name] = float(np.mean(seen) / z) if seen else None
    return girths, widths, shoulder_joint, bones(23, 25, 27), bones(11, 13, 15), limbs
