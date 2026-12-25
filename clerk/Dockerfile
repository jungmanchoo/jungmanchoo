FROM node:22-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# 빌드가 끝나면 실행에 필요 없는 패키지를 지운다.
RUN pnpm build && CI=true pnpm prune --prod

# 옷을 넣는 명령(pnpm load)은 사람의 컴퓨터에서 실행하므로 sql/과 data/는 담지 않는다.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# node 이미지의 기본 사용자(1000)는 서버에 있는 계정과 번호가 겹친다.
USER 10001:10001
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --start-interval=2s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4100/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/main.js"]
