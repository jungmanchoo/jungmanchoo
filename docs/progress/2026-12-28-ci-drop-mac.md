# 2026-12-28 CI에서 맥 검사 빼기

브랜치: `chore/ci-drop-mac`

## 바꾼 것
- PR의 CI가 맥에서는 더 돌지 않습니다. Windows와 리눅스 검사는 그대로입니다. (`.github/workflows/ci.yml`의 `windows`. 앞 이름은 `team-os`)

## 까닭
- GitHub의 맥 컴퓨터가 잘 비지 않습니다. 최근 PR 실행 25번을 보니, 통과한 맥 작업은 시작하기까지 평균 13~17분, 길게는 49분을 기다렸습니다. Windows는 평균 몇 초였습니다. 맥 작업은 절반쯤이 끝나지 못하고 취소됐습니다.

## 정한 것
- 맥 검사를 빼는 것은 준호가 정했습니다. `docs/progress/2026-12-28-ci-windows-mac.md`의 "정한 것" 가운데 맥 부분을 바꿉니다.

## 고른 까닭
- Windows 검사는 계속 PR에서만 돌립니다. `api (windows)`가 평균 4분 넘게 걸려서, `develop`에서도 돌리면 다음 배포가 기다립니다.

## 확인
- `ci.yml`이 actionlint를 통과했습니다.
- `api/`는 주석만 바뀌었고 typecheck, test, build가 통과했습니다.
- 맥에서만 나는 실패는 이제 CI가 알리지 못합니다. 맥을 쓰는 사람이 확인 명령을 직접 돌려서 봅니다.
