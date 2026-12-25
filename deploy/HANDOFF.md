# 배포(deploy)의 지금 상태

- **기준:** 2026-12-25, `develop`의 `5cdf20f`에 `feature/deploy`를 더한 상태
- **확인:** `deploy/deploy.test.sh`와 `deploy/db.test.sh`가 `PASS`로 끝났습니다. [V] (한 사람의 컴퓨터에서 실행) GitHub Actions에서는 PR을 올릴 때 처음 돕니다.

## 상태
- 배포하는 것은 `web`과 `api`입니다. `clerk/`는 아직 넣지 않았습니다. [V] (`compose.yml`)
- 앱 서버에 스크립트를 설치했지만 자동 배포와 백업은 아직 켜지 않았습니다. [V] (앱 서버에서 `systemctl list-timers`)
- 공유 DB는 켜져 있고 Tailscale로 접속됩니다. 표는 아직 없습니다. [V] (DB 서버에서 `pg_tables` 조회)
- 앱 서버의 화면은 아직 팀원에게 열지 않았습니다. [V] (앱 서버에서 `tailscale serve status`)

## 다음 할 일
1. `develop`에 합쳐진 뒤 GitHub Actions가 이미지를 GHCR에 올렸는지 봅니다. 비공개로 만들어졌으면 관리자가 공개로 바꿉니다. 서버가 로그인하지 않고 받기 때문입니다.
2. 공유 DB에 [`api/prisma/README.md`](../api/prisma/README.md)의 순서대로 쇼핑몰 표를 만듭니다. 껄룩이 표보다 먼저 해야 합니다. 표가 없으면 `api`는 켜지지만 가입과 로그인이 안 됩니다.
3. 앱 서버의 `/etc/jungmanchoo/api.env`에 `DATABASE_URL`이 있는지 봅니다. 없으면 `api`가 켜지지 않습니다. [V] (`api/src/env.ts`)
4. 앱 서버에 `compose.yml`을 다시 설치하고, 첫 배포를 한 뒤 자동 배포와 백업을 켭니다.
5. 백업을 임시 데이터베이스에 되돌려 보고, 켜지지 않는 버전을 올려 이전 버전으로 돌아가는지 봅니다.
6. 앱 서버의 화면과, 로그를 보는 SSH 계정을 팀원에게 엽니다.

## 남은 문제
- 배포나 백업이 실패해도 알림이 오지 않습니다. 보는 방법은 `README.md`의 "관리자가 하는 일"에 있습니다. [V]
- 백업을 켜기 전까지 공유 DB의 값은 되돌릴 수 없습니다. [V]
- SSH 계정 하나가 메모리를 100MB까지만 쓰게 한 설정은 실제 SSH 접속으로 확인하지 못했습니다. [?]
