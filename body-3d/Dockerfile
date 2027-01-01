FROM python:3.12-slim
WORKDIR /app
# mediapipe와 OpenCV가 쓰는 시스템 라이브러리
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libegl1 libgles2 && rm -rf /var/lib/apt/lists/*
# AWS 서버에는 그래픽카드가 없다. 그래픽카드가 있는 노트북에서는 --build-arg TORCH=cu132로 만든다.
ARG TORCH=cpu
RUN pip install --no-cache-dir torch==2.16.0 torchvision==0.29.2 --index-url https://download.pytorch.org/whl/$TORCH
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
RUN mkdir models && python -c "import urllib.request as u; u.urlretrieve('https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task', 'models/pose_landmarker_heavy.task')"
COPY *.py *.json ./
# 윤곽 모델까지 이미지에 넣어 인터넷 없이도 켜지게 한다.
ENV HF_HOME=/app/models/hf
RUN python -c "import photo; photo.warm()" && chown -R 10001:10001 models
ENV HF_HUB_OFFLINE=1 PYTHONUNBUFFERED=1
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=10s --start-period=120s --start-interval=2s --retries=3 \
  CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/health', timeout=5)"]
CMD ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
