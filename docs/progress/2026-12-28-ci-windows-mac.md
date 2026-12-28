# 2026-12-28 Windows와 맥에서도 확인 명령 돌려 보기

브랜치: `chore/ci-windows-mac`

## 바꾼 것
- PR의 CI가 Windows와 맥에서도 `web/`, `api/`, `clerk/`의 typecheck, test, build를 돌립니다. (`.github/workflows/ci.yml`의 `team-os`)
- `api/`의 테스트는 Docker로 DB를 켜는데, GitHub의 맥에는 Docker가 없고 Windows의 Docker는 리눅스 이미지를 켜지 못합니다. 그래서 그 둘에서는 `ikalnytskyi/action-setup-postgres`로 PostgreSQL 18을 직접 켜고 주소를 `TEST_DATABASE_URL`로 넘깁니다. 내 컴퓨터에서는 그대로 Docker를 씁니다. (`api/test/start-db.ts`)

## 버그
- **증상:** Windows에서 `api/prisma/pending.spec.ts`의 "표를 바꿀 때 다른 접속이 잡고 있으면 10초만 기다린다"가 실패했습니다. 이 검사를 처음 돌렸을 때도 같은 것이 나왔습니다.
- **원인:** 앞서 `shell`을 켜서 고치려 했지만, Windows의 명령창은 `node_modules/.bin/prisma`의 `/`를 경로로 읽지 못합니다. `pnpm exec prisma`로 부르게 했고 기대값은 바꾸지 않았습니다.

## 까닭
- 팀원이 Windows, 맥, 리눅스를 함께 쓰는데 CI는 리눅스만 봤습니다. 12월 27일에 Windows에서 `api/`의 테스트 하나가 실패했지만 CI는 통과했습니다. (`docs/progress/2026-12-27-report-3d-body.md`)

## 정한 것
- Windows와 맥에서도 검사하는 것과, `api/` 테스트를 빼지 않고 Docker 없이 돌리는 것은 준호가 정했습니다.

## 고른 까닭
- `all-checks`에는 넣지 않았습니다. 배포는 리눅스에만 하므로, 발표 전에 Windows나 맥에서만 나는 실패로 합치기와 배포가 막히지 않게 했습니다. 꾸준히 통과하면 그때 넣을지 정합니다.
- `develop`에서는 돌리지 않습니다. `develop`은 앞 실행의 모든 작업이 끝나야 다음 실행을 시작해서, `all-checks`에 없어도 맥 작업이 늦으면 다음 배포가 기다립니다. 무헌과 소망이 리뷰에서 찾았습니다. 이 PR에서도 `api (macos)`가 한 번 시작하지 못하고 15분 뒤에 취소됐습니다.
- `TEST_DATABASE_URL`은 CI에서 같은 컴퓨터의 DB를 가리킬 때만 받습니다. 연습 DB나 공유 DB에 테스트가 값을 쓰지 않게 하기 위해서입니다.
- 다른 사람이 만든 액션이라 코드를 읽어 보고, 내용이 바뀌지 않게 커밋 번호로 고정했습니다.
- `body-3d/`와 배포 스크립트는 넣지 않았습니다. `body-3d/`는 한 사람의 컴퓨터에서만 돌고, 배포 스크립트는 리눅스 서버에서만 씁니다.
- lint도 살폈지만 넣지 않았습니다. 레포 밖에서 ESLint를 돌려 보니(빠진 `await`, React 훅, Next.js 규칙) 버그로 이어질 만한 것을 코드에서 확인했을 때 고칠 버그가 없었고, 나머지는 `<img>`를 쓰지 말라는 것처럼 일부러 그렇게 쓴 곳이나 안 쓰는 이름이었습니다.

## 확인
- `ci.yml`이 actionlint를 통과했습니다.
- `api/`의 `pnpm test`가 직접 켠 DB와 Docker 두 방식 모두 통과했습니다. CI가 아니거나 다른 서버의 주소면 `TEST_DATABASE_URL`을 거절합니다.
- 고친 테스트는 `prisma.config.ts`의 10초를 9초로 바꾸면 실패합니다.
- Windows와 맥에서 도는지는 이 PR의 자동 검사로 봅니다.
