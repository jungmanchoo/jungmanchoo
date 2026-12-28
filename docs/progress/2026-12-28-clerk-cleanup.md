# 2026-12-28 껄룩이 서버의 안 쓰는 코드와 겹친 코드 정리

브랜치: `refactor/clerk-cleanup`

손님에게 하는 답은 바뀌지 않습니다. 준호가 쓴 코드(`clerk/`, `deploy/`, GitHub Actions)만 살폈고, `deploy/`에서는 고칠 것을 찾지 못했습니다.

## 바꾼 것
- **안 쓰는 코드:** 결과가 달라지지 않는 두 번째 낱말 빼기(`src/search/search.ts`), 특수문자가 없는 표에 하던 정규식 처리(`src/search/read-query.ts`), 이 서버에서 쓰지 않는 ValidationPipe의 오류 처리(`src/error.filter.ts`)를 지웠습니다. 파일 안에서만 쓰는 값의 `export`도 뺐습니다.
- **겹친 코드:** "긴 말부터" 정렬과 옷 낱말 목록은 `src/search/words.ts`에, 가격 글자는 `won` 하나에 모았습니다. 채점(`src/score/run.ts`)은 보여 주는 벌 수를 `src/tools.ts`에서 가져옵니다.
- **화면에 보이는 옷(`src/agent.ts`의 `seen`):** 첫 칸만 비어 있을 수 있는 배열 대신 `{ looking, visible }`로 돌려줍니다.
- **테스트:** 여러 파일에 복사된 도우미를 `src/app.spec-util.ts`로 옮겼습니다. 기대값은 바꾸지 않았습니다.
- **옛 설명:** `web/`에 테스트가 없다는 말을 `README.md`와 `ci.yml`에서 지웠습니다. `ci.yml`은 이제 `pnpm test`를 불러서, test 스크립트가 없어지면 건너뛰지 않고 실패합니다. `GET /me`가 생기면 지운다고 적힌 예시 손님은 채점과 테스트에도 쓰고 있어서 설명을 고쳤습니다.

## 확인
- `clerk/`에서 `pnpm typecheck`, `pnpm test`, `pnpm build`가 통과했습니다. 소스를 고친 뒤 테스트 파일을 고치기 전에도 한 번 통과했습니다.
- 고치기 전과 뒤의 빌드에 채점 질문과 무작위 문장 약 4만 개를 넣어 조건 읽기, 분명한 첫 말, 취향 읽기, 지어낸 말 거르기의 결과가 모두 같은 것을 봤습니다.

## 확인하지 못한 것
- `pnpm score`는 요금이 들어 돌리지 않았습니다. 고친 채점 코드는 typecheck와 build만 했습니다.
- 바꾼 `ci.yml`은 PR의 자동 검사로 확인합니다.

## 남은 문제
- 저장된 취향에 모르는 낱말이 있으면 그 취향을 쓰지 않는데, 로그를 남기지 않습니다. (`src/memories.ts`의 `readSaved`)
- `GET /me/memories`가 404이면 오류로 남기지 않습니다. 이 주소가 없던 때를 위한 것인데 이제 주소가 있어서(#316), 주소를 잘못 적어도 알 수 없습니다. (`src/memories.ts`의 `findMemories`)
