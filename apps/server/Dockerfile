FROM node:26-alpine AS deps
WORKDIR /app
RUN npm install --global pnpm@12.31.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY libs/contracts/package.json libs/contracts/
COPY apps/web/patches/ apps/web/patches/
RUN pnpm install --frozen-lockfile --ignore-scripts --prod --filter @murr/server...

FROM deps AS build
RUN pnpm install --frozen-lockfile --ignore-scripts --filter murr --filter @murr/server...
COPY libs/contracts/ libs/contracts/
COPY apps/server/ apps/server/
RUN pnpm --filter @murr/server build

FROM node:26-alpine
WORKDIR /app/apps/server
ENV NODE_ENV=production
COPY --from=deps /app/ /app/
COPY --from=build /app/apps/server/build build
COPY libs/contracts/src /app/libs/contracts/src
COPY apps/server/migrations migrations
USER node
CMD ["node", "build/main.js"]
