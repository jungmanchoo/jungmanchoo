# 2026-12-28 모든 화면이 열리는지 CI에서 확인하기

브랜치: `feature/web-page-test`

## 바꾼 것
- `web/test/pages.mjs`: 빌드한 화면을 켜고 `/screens`에서 "손님과 가게 채우기"를 누른 뒤, 거기 있는 화면 주소를 모두 엽니다. 잡히지 않은 오류, 콘솔 오류, 문서 상태 400 이상, Next의 오류 화면, `main` 영역이 빈 화면이 있으면 주소를 모두 모아 실패합니다. `pnpm test:pages`로 돌립니다.
- `.github/workflows/ci.yml`: `web` 검사에서 `pnpm build` 뒤에 `pnpm test:pages`를 돌립니다.
- `web/package.json`: 개발용 라이브러리 `playwright-core`를 더했습니다.
- `web/README.md`, `web/HANDOFF.md`: 자동 테스트가 없다고 적힌 곳을 고쳤습니다.

## 까닭
- `web/`의 테스트는 핏 규칙뿐이어서, 화면이 깨지거나 비어도 CI가 통과했습니다.

## 고른 까닭
- `playwright-core`는 컴퓨터와 GitHub의 `ubuntu-latest`에 설치된 Chrome을 써서 브라우저를 따로 받지 않습니다.
- 화면은 `Dockerfile`과 같이 standalone `server.js`로 켭니다. 배포하는 것과 같은 방식으로 확인합니다.
- 결과가 흔들리지 않게 바깥 주소(글꼴)에는 빈 답을 줍니다. 그래서 바깥 파일이 깨진 것은 이 테스트가 잡지 못합니다.
- 콘솔 오류는 두 가지만 넘깁니다. 레포에 없는 `/photos/3d/`의 404와, 아이콘 파일이 없어 나는 `/favicon.ico`의 404입니다.

## 사람이 정한 것
준호가 `playwright-core`를 더하기로 정했습니다. `web/` 담당인 소망은 PR에서 확인합니다.

## 확인
- `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test`, `pnpm build`가 통과했습니다.
- `pnpm test:pages`를 10번 돌려 모두 통과했습니다. 그 가운데 4번은 CPU 2개를 다른 반복 작업과 나눠 쓰게 했습니다. 한 번에 61~104초 걸렸습니다.
- 한 화면은 그리다가 오류를 내고 다른 화면은 아무것도 그리지 않게 잠깐 바꾸면, 두 주소가 모두 실패 목록에 나왔습니다. 확인한 뒤 되돌렸습니다.
- 환경: Linux, Google Chrome 159

## 확인하지 못한 것
- GitHub Actions에서 도는지
- `actionlint`는 설치되어 있지 않아 돌리지 않았습니다.
