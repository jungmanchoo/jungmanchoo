# Prisma가 표를 바꿀 때 OpenSSL을 쓴다. 두 단계가 같아야 build에서 받은 실행 파일을 그대로 쓴다.
FROM node:22-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# 빌드가 끝나면 실행에 필요 없는 패키지를 지운다. prisma version은 표를 바꾸는 실행 파일을 미리 받는다. 서버에서는 읽기 전용이라 받을 수 없다.
RUN pnpm build && CI=true pnpm prune --prod && node_modules/.bin/prisma version

FROM base
ENV NODE_ENV=production CHECKPOINT_DISABLE=1
COPY --from=build /app/package.json /app/prisma.config.ts ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# 새 api를 켜기 전에 deploy.sh가 이 이미지로 DB의 표를 바꾼다.
COPY --from=build /app/prisma ./prisma
# node 이미지의 기본 사용자(1000)는 서버에 있는 계정과 번호가 겹친다.
USER 10001:10001
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --start-interval=2s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4000/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/main.js"]
