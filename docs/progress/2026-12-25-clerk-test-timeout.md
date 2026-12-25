# 2026-12-25 껄룩이 테스트의 시간 제한 늘림

브랜치: `fix/clerk-test-timeout`

## 바꾼 것
- `clerk/package.json`의 `pnpm test`에서 테스트 하나의 시간 제한을 5초에서 30초로 늘렸습니다. 테스트가 확인하는 값은 바꾸지 않았습니다.

## 까닭
- `src/garments/`의 테스트는 시험용 DB(PGlite)를 직접 켭니다. GitHub Actions에서는 이 시간이 돌릴 때마다 달라서, #74를 합친 뒤 `load.spec.ts`가 5초를 62밀리초 넘겨 실패했습니다(실행 번호 51743182846). 같은 코드가 PR에서는 통과했습니다.
- `develop`의 검사가 실패하면 배포할 이미지를 만들지 않습니다.

## 확인
CPU를 절반으로 묶고(`systemd-run --user --scope -p CPUQuota=50%`) `src/garments`의 테스트를 돌렸습니다.

- 5초일 때: `load.spec.ts`가 같은 오류(`Test timed out in 5000ms`)로 실패
- 30초일 때: 41개 모두 통과
- 묶지 않은 `pnpm test`: 142개 통과
