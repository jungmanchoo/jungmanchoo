FROM node:22-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# public 폴더가 아직 없어도 아래 COPY가 실패하지 않게 만들어 둔다.
RUN mkdir -p public && pnpm build

FROM node:22-slim
WORKDIR /app
# HOSTNAME을 정하지 않으면 Docker가 넣은 컨테이너 이름으로만 요청을 받는다.
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# node 이미지의 기본 사용자(1000)는 서버에 있는 계정과 번호가 겹친다.
USER 10001:10001
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --start-interval=2s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
