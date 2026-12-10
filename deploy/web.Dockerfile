FROM node:26-bookworm-slim AS build

RUN corepack enable && corepack prepare pnpm@12.26.0 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json

RUN pnpm install --frozen-lockfile --filter @markisha/web...

COPY packages/contracts packages/contracts
COPY apps/web apps/web

RUN pnpm --filter @markisha/web build

FROM node:26-bookworm-slim AS runtime

RUN corepack enable && corepack prepare pnpm@12.26.0 --activate
WORKDIR /app
COPY --from=build /app /app
WORKDIR /app/apps/web

ENV NODE_ENV=production
EXPOSE 3000

CMD ["pnpm", "start"]
