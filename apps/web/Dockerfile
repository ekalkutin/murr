FROM node:26-alpine AS build
WORKDIR /app
RUN npm install --global pnpm@12.31.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY libs/contracts/package.json libs/contracts/
COPY libs/link/package.json libs/link/
COPY libs/platform/package.json libs/platform/
COPY libs/ui/package.json libs/ui/
COPY apps/web/patches/ apps/web/patches/
RUN HUSKY=0 pnpm install --frozen-lockfile

COPY libs/contracts/ libs/contracts/
COPY libs/link/ libs/link/
COPY libs/platform/ libs/platform/
COPY libs/ui/ libs/ui/
COPY apps/web/ apps/web/
ARG VITE_APP_VERSION=dev
RUN pnpm --filter @murr/web build

FROM nginx:alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/build /usr/share/nginx/html
RUN nginx -t
