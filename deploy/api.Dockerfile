FROM node:26-bookworm-slim AS build

RUN corepack enable && corepack prepare pnpm@12.26.0 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json

RUN pnpm install --frozen-lockfile --filter @markisha/api...

COPY packages/contracts packages/contracts
COPY apps/api apps/api

FROM node:26-bookworm-slim AS runtime

WORKDIR /app
COPY --from=build /app /app
WORKDIR /app/apps/api

ENV NODE_ENV=production
EXPOSE 3001

CMD ["node", "src/server.ts"]
