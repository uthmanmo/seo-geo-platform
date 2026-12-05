# Host-agnostic image for Rasad. One image, three commands (see docs/runbooks/deploy-checklist.md):
#   web      (default)  next start on $PORT (default 3000)
#   worker              pg-boss worker
#   release             pnpm deploy:prepare (database migrations, then queue install). Run once per deploy.
# No secrets are baked in. All configuration comes from environment variables at run time.
# Base image: Node 22.23.5 on Debian bookworm-slim, pinned by index digest (see docs/STATE.md version table).
FROM node:22.23.5-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS base
ENV CI=true HUSKY=0 NEXT_TELEMETRY_DISABLED=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@12.22.0 --activate
WORKDIR /app

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build

FROM base AS runtime
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
# The workspace keeps its dependencies: the worker and the release step run through tsx.
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["web"]
