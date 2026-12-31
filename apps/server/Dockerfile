FROM node:26-alpine AS deps
WORKDIR /app
RUN npm install --global pnpm@12.31.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
RUN pnpm install --frozen-lockfile --ignore-scripts --prod --filter @murr/server

FROM deps AS build
RUN pnpm install --frozen-lockfile --ignore-scripts --filter murr --filter @murr/server
COPY apps/server/ apps/server/
RUN pnpm --filter @murr/server build

# The Prisma CLI is a dev dependency, so migrations run from their own image.
FROM build AS migrate
WORKDIR /app/apps/server
USER node
CMD ["node_modules/.bin/prisma", "db", "migrate", "--no-advance-ref"]

FROM node:26-alpine
WORKDIR /app/apps/server
ENV NODE_ENV=production
COPY --from=deps /app/ /app/
COPY --from=build /app/apps/server/build build
USER node
CMD ["node", "build/main.js"]
