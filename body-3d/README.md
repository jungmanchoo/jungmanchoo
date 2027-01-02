# 체형 분석 서버 (body-3d)

앞모습과 옆모습 사진 두 장과 키, 몸무게, 나이, 성별로 몸 치수를 재는 서버입니다. Python과 FastAPI를 씁니다. 주고받는 값과 오류는 [`docs/api.md` 11번](../docs/api.md#11-체형-분석)에 있습니다. 치수를 저장하는 일은 쇼핑몰 서버(`api/`)의 일입니다.

## 실행
Python 3.12가 필요합니다. 아래 명령은 `body-3d/` 폴더에서 실행합니다.

Windows(PowerShell):

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
# NVIDIA 그래픽카드가 있을 때만. 없으면 이 줄을 건너뜁니다.
pip install torch==2.16.0 torchvision==0.29.2 --index-url https://download.pytorch.org/whl/cu132
pip install -r requirements.txt
New-Item -ItemType Directory -Force models
Invoke-WebRequest https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task -OutFile models\pose_landmarker_heavy.task
python -m uvicorn main:app --port 8000
```

맥이나 리눅스:

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
mkdir -p models
curl -o models/pose_landmarker_heavy.task https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task
python -m uvicorn main:app --port 8000
```

- 관절 모델(약 31MB)은 위 명령으로 받고, 윤곽 모델(약 170MB)은 처음 켤 때 자동으로 받습니다.
- 켤 때 두 모델을 한 번씩 돌려 보므로 준비에 10초에서 1분쯤 걸립니다. `Application startup complete`가 나오면 됩니다.
- 로그인을 확인하지 않는 서버입니다. `--host 0.0.0.0`으로 밖에 열지 않습니다.

사진을 보내 봅니다. 사진은 레포 밖에 두고 커밋하지 않습니다.

```bash
python -c "
import base64, json, sys, urllib.request
photo = lambda path: base64.b64encode(open(path, 'rb').read()).decode()
info = {'sex': 'female', 'heightCm': 163, 'weightKg': 55, 'age': 28}
data = json.dumps({'info': info, 'front': photo(sys.argv[1]), 'side': photo(sys.argv[2])}).encode()
print(urllib.request.urlopen(urllib.request.Request('http://localhost:8000/measure', data, {'content-type': 'application/json'})).read().decode())
" 앞모습.jpg 옆모습.jpg
```

## Docker로 계속 켜 두기
팀 서버에는 `develop`에 합치면 그래픽카드 없이 도는 이미지(3.4GB쯤)가 자동으로 올라갑니다([`deploy/README.md`](../deploy/README.md)). 아래는 NVIDIA 그래픽카드가 있는 노트북에서 켜 둘 때 씁니다. 이미지가 11GB쯤이고, 처음 만들 때 오래 걸립니다. 모델도 이미지에 들어 있어 켤 때는 인터넷이 필요 없습니다. 레포의 맨 위에서 실행합니다.

```bash
docker build --build-arg TORCH=cu132 -t body-3d body-3d
docker run -d --name body-3d --restart unless-stopped --gpus all -p 127.0.0.1:8000:8000 body-3d
```

- 코드를 고쳤으면 `docker rm -f body-3d` 뒤에 두 명령을 다시 실행합니다.
- 로그인을 확인하지 않으므로 `-p`에서 `127.0.0.1:`을 빼지 않습니다. 팀 서버에는 `tailscale serve --bg --tcp=8000 tcp://127.0.0.1:8000`으로 사설망에만 내보냅니다. `tailscale funnel`은 쓰지 않습니다.
- 그래픽카드가 없으면 `--build-arg TORCH=cu132`와 `--gpus all`을 뺍니다.

## 사진 찍는 방법
머리부터 발까지 나오게 단순한 배경 앞에서 찍습니다. 앞모습은 팔을 몸에서 조금 벌리고, 옆모습은 완전히 옆으로 섭니다. 몸에 붙는 옷일수록 정확합니다.

## 확인
PR을 올리기 전에 테스트가 통과하는지 봅니다. 모델, torch, 그래픽카드 없이도 돌아갑니다. 관절 모델이 없으면 "사람 없음" 테스트 하나를, torch가 없으면 윤곽 계산을 견주는 테스트를 건너뜁니다.

```bash
pip install -r requirements-test.txt
python -m pytest -q
```

`requirements.txt`를 이미 설치했으면 OpenCV가 겹치지 않게 `pip install pytest httpx`만 합니다.

## 재는 방법
1. MediaPipe로 관절을 찾고 BiRefNet_lite로 몸의 윤곽을 땁니다(`photo.py`).
2. 어깨에서 골반 아래까지 20개 높이에서 앞모습의 너비와 옆모습의 두께를 잽니다.
3. 키, 몸무게, 나이, 성별로 둘레를 짐작하고(`size_model.json`), 사진의 값으로 고칩니다(`photo_model.json`). 어깨너비는 사진 속 두 어깨 관절 사이를 함께 씁니다(`shoulder_model.json`).
4. 짐작한 값과 7cm 넘게 다르면 사진을 버리고 짐작한 값을 줍니다(`sizes.py`). 사진 속 어깨 관절로 구한 어깨너비가 기본 정보로 구한 값과 2.5cm 넘게 다르면 어깨는 기본 정보로 구한 값을 쓰고 `photoParts`에서 뺍니다.
5. 다리 안쪽 길이와 팔 길이는 기본 정보로 짐작한 값을 앞모습의 관절 사이 길이(골반-무릎-발목, 어깨-팔꿈치-손목)로 고칩니다(`limb_model.json`). 짐작한 값과 다리는 1.6cm, 팔은 1.3cm 넘게 다르면 `null`로 줍니다. 허벅지둘레는 짐작한 값만 줍니다.
6. 2번에서 잰 20개 높이의 너비와 두께를 `outline`으로 줍니다.
7. 앞모습에서 위팔, 아래팔, 손목, 허벅지, 종아리의 너비를 뼈에 수직으로 재어 좌우 평균을 `limbWidths`로 줍니다. 몸통, 반대쪽 다리, 손에 붙은 부위는 `null`입니다. 옷 두께가 들어 있습니다(`photo.py`의 `LIMBS`).

다리나 팔 길이가 나쁘면 `limb_model.json`에서 그 부위(`inseam`, `arm`)의 `photo.use`를 `false`로 바꾸고 이미지를 다시 만듭니다. 그러면 그 값을 늘 `null`로 줍니다.

다리, 팔, 허벅지 식은 무헌의 실험용 레포에서, 나머지 계산식은 `jungmanchoo/body-type-analysis` 레포에서 만들었습니다. `photo.py`의 `WIDTHS`를 바꾸면 그 레포에서 식을 다시 만들어야 합니다. 둘레와 어깨 식은 BiRefNet으로 딴 윤곽으로 만들었고, 지금 쓰는 BiRefNet_lite와의 치수 차이는 1cm 안입니다(`docs/progress/2026-12-25-body-cpu-speed.md`).

## 자료 출처
- 사진 보정식과 어깨, 다리, 팔 식은 한국지능정보사회진흥원(NIA)의 사업결과인 [AI-Hub 자료](https://www.aihub.or.kr/aihubdata/data/view.do?dataSetSn=560)로 학습했습니다. 이 출처를 함께 밝혀야 합니다.
- 기본 정보로 둘레와 다리 안쪽, 팔 길이를 짐작하는 식은 [사이즈코리아](https://sizekorea.kr/) 8차 조사로 만들었습니다.
