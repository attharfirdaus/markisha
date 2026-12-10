FROM node:26-bookworm-slim AS build

RUN npm install -g pnpm@12.26.0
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

WORKDIR /app
COPY --from=build /app /app
WORKDIR /app/apps/web

ENV NODE_ENV=production
EXPOSE 3000

CMD ["./node_modules/.bin/next", "start"]
