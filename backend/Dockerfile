# CMS Gấu Vàng — backend (API + trang quản trị). Chạy được cả Docker Compose và Cloud Run.
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:24-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /app
RUN apk add --no-cache tini
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY scripts ./scripts
COPY migrations ./migrations
COPY admin ./admin
COPY seed ./seed
RUN mkdir -p /app/storage && chown -R node:node /app/storage
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
# Migration có khoá GET_LOCK nên an toàn khi nhiều instance cùng khởi động
CMD ["sh", "-c", "node scripts/migrate.js && node src/server.js"]
