# syntax=docker/dockerfile:1.7

FROM node:22.13.1-bookworm-slim AS dependencies
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

FROM node:22.13.1-bookworm-slim AS builder
WORKDIR /app

ARG NEXT_PUBLIC_SUPABASE_URL
ARG APP_BASE_URL=http://localhost:3000
ENV NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL}
ENV APP_BASE_URL=${APP_BASE_URL}
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json package-lock.json next.config.ts tsconfig.json postcss.config.mjs components.json ./
COPY public ./public
COPY src ./src
COPY docs/contracts ./docs/contracts

RUN npm run build

FROM dependencies AS runtime-dependencies
RUN npm prune --omit=dev

FROM node:22.13.1-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

RUN groupadd --system --gid 1001 nextjs \
  && useradd --system --uid 1001 --gid nextjs nextjs

COPY --from=builder --chown=nextjs:nextjs /app/public ./public
COPY --from=builder --chown=nextjs:nextjs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nextjs /app/.next/static ./.next/static
COPY --from=runtime-dependencies --chown=nextjs:nextjs /app/node_modules ./node_modules
COPY --chown=nextjs:nextjs scripts/bootstrap-startup.mjs ./scripts/bootstrap-startup.mjs
COPY --chown=nextjs:nextjs scripts/entrypoint.mjs ./scripts/entrypoint.mjs
COPY --chown=nextjs:nextjs scripts/lib ./scripts/lib
COPY --chown=nextjs:nextjs scripts/push-dispatch-worker.mjs ./scripts/push-dispatch-worker.mjs

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Run bootstrap before the standalone server. Admin and KDS failures are
# reported independently, and a failed bootstrap prevents a false healthy start.
CMD ["node", "scripts/entrypoint.mjs"]
