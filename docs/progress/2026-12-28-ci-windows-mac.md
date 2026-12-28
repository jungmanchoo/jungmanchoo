# 2026-12-28 Windows와 맥에서도 확인 명령 돌려 보기

브랜치: `chore/ci-windows-mac`

## 바꾼 것
- PR과 `develop`의 CI가 Windows와 맥에서도 `web/`, `api/`, `clerk/`의 typecheck, test, build를 돌립니다. (`.github/workflows/ci.yml`의 `team-os`)

## 까닭
- 팀원이 Windows, 맥, 리눅스를 함께 쓰는데 CI는 리눅스만 봤습니다. 12월 27일에 Windows에서 `api/`의 테스트 하나가 실패했지만 CI는 통과했습니다. (`docs/progress/2026-12-27-report-3d-body.md`)

## 정한 것
- Windows와 맥에서도 검사하는 것은 준호가 정했습니다.

## 고른 까닭
- `all-checks`에는 넣지 않았습니다. 배포는 리눅스에만 하므로, 발표 전에 Windows나 맥에서만 나는 실패로 합치기와 배포가 막히지 않게 했습니다. 꾸준히 통과하면 그때 넣을지 정합니다.
- `body-3d/`와 배포 스크립트는 넣지 않았습니다. `body-3d/`는 한 사람의 컴퓨터에서만 돌고, 배포 스크립트는 리눅스 서버에서만 씁니다.
- lint도 살폈지만 넣지 않았습니다. 레포 밖에서 ESLint를 돌려 보니(빠진 `await`, React 훅, Next.js 규칙) 버그로 이어질 만한 것을 코드에서 확인했을 때 고칠 버그가 없었고, 나머지는 `<img>`를 쓰지 말라는 것처럼 일부러 그렇게 쓴 곳이나 안 쓰는 이름이었습니다.

## 확인
- `ci.yml`이 actionlint를 통과했습니다.
- Windows와 맥에서 도는지는 이 PR의 자동 검사로 봅니다.
