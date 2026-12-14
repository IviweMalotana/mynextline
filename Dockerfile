# whatsmynextline - Next.js + Prisma.
# No Chromium or background worker: the app is a request/response server.
FROM node:22-slim

WORKDIR /app

RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

ENV NEXT_TELEMETRY_DISABLED=1 \
    PRISMA_HIDE_UPDATE_MESSAGE=1

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Target Postgres in production, generate the client, build.
RUN bash scripts/db-provider.sh postgresql \
 && npx prisma generate \
 && npm run build

ENV NODE_ENV=production
EXPOSE 3000

# Run as an unprivileged user; the build stays as root.
RUN groupadd --system app && useradd --system --gid app --home /app app \
 && chown -R app:app /app
USER app

CMD ["sh", "scripts/start.sh"]
