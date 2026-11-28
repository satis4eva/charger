FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-workspace.yaml turbo.json ./
COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm install --frozen-lockfile=false
RUN pnpm --filter @charger/core build && pnpm --filter @charger/api exec prisma generate && pnpm --filter @charger/api build
RUN pnpm deploy --filter @charger/api --prod /out && cp -r apps/api/dist apps/api/prisma /out/ && cp -r packages/core/dist /out/node_modules/@charger/core/dist

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out ./
RUN npx prisma generate
USER node
EXPOSE 4000
# Apply database migrations, then start
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
