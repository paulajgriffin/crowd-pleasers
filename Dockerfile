# Crowd Pleasers: one image that serves the API, the photos and the built client.
# Built for the Raspberry Pi (linux/arm64); see deploy/README.md.

FROM node:26-bookworm-slim AS build
# Compilers in case a native module (better-sqlite3, sharp) has no prebuilt binary.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@12.18.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# The build's version: the git commit it is made from, kept on every event of
# the usage log (design section 5). deploy/restart.sh passes it; `dev` otherwise.
# Here it is for Vite, which hands it to the page.
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
RUN pnpm build

FROM node:26-bookworm-slim
RUN npm install -g pnpm@12.18.0
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    DATA_DIR=/data \
    BACKUP_DIR=/data-backups
# The server runs TypeScript through tsx (as `pnpm start` does), so the full
# node_modules comes along rather than a production-only install.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml /app/tsconfig.json ./
COPY --from=build /app/src ./src
RUN mkdir -p /data /data-backups && chown node:node /data /data-backups
# The same version, for the server (config.ts).
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
USER node
EXPOSE 8787
# The health check sends no cookie and none of the app's headers, so the server
# never counts it as a device (design section 5, Usage log).
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --start-interval=2s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8787/api/bootstrap').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# node directly (not pnpm) so SIGTERM from `docker stop` reaches the server,
# which closes the database and releases its lock.
CMD ["node", "--import", "tsx", "src/server/index.ts"]
