# 떼껄룩 (Take a Look)

사기 전에 내 몸에 입혀 볼 수 있는 패션 플랫폼입니다. 여러 브랜드가 들어와 옷을 팔고, 손님은 3D로 옷이 몸에 맞는지 확인합니다.

지금 상태와 다음 할 일은 [`docs/HANDOFF.md`](docs/HANDOFF.md), 일하는 방법과 문서 지도는 [`docs/WORKFLOW.md`](docs/WORKFLOW.md)에 있습니다.

## 폴더
| 폴더 | 내용 | 기술 | 상태 |
|---|---|---|---|
| [`web/`](web/README.md) | 화면 | Next.js, TypeScript, Tailwind | 만드는 중 |
| [`web/public/fitting/`](web/README.md#3d-피팅-화면), [`web/fitting-engine/`](web/fitting-engine) | 가상 피팅 화면과 옷 움직임 엔진 | Three.js, C(WebAssembly) | 아바타와 웹캠에 입혀 볼 수 있음 |
| [`api/`](api/README.md) | 쇼핑몰 서버 | NestJS, TypeScript, PostgreSQL | 뼈대만 있음 |
| [`clerk/`](clerk/README.md) | 껄룩이(AI 점원) 서버 | NestJS, TypeScript, PostgreSQL(pgvector) | 만드는 중 |
| [`body-3d/`](body-3d/README.md) | 체형 분석 (사진으로 치수 재기) | Python, FastAPI | 사진 두 장으로 잴 수 있음 |
| [`3D_graphics`](https://github.com/jungmanchoo/3D_graphics) (다른 레포) | 3D 변환: 상품 사진과 치수표로 3D 옷 만들기, 손님의 몸에 입히기, 착용감 계산 | Python, Three.js, C(WebAssembly) | 상의, 바지, 치마를 만들 수 있음 |
| [`deploy/`](deploy/README.md) | 팀 서버 배포와 DB 백업 | Docker, Bash, systemd | 준비하는 중 |

## 실행
화면은 Node.js 22 이상과 pnpm이 필요하고, 아래처럼 켭니다. 서버에 필요한 버전과 실행 방법은 [`api/README.md`](api/README.md), [`clerk/README.md`](clerk/README.md), [`body-3d/README.md`](body-3d/README.md)에 있습니다.

```bash
cd web
pnpm install
pnpm dev
```

브라우저에서 http://localhost:3000 을 엽니다. 확인 명령은 각 폴더의 README에 있습니다.

## 협업
브랜치, PR, 코드 약속은 [`CONTRIBUTING.md`](CONTRIBUTING.md)에 있습니다. PR을 올리면 GitHub Actions가 `web/`, `api/`, `clerk/`의 typecheck와 build, 네 폴더(`web/`, `api/`, `clerk/`, `body-3d/`)의 test, 네 폴더의 Docker 이미지가 켜지는지를 확인합니다.
