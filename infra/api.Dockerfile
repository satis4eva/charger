FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-workspace.yaml turbo.json ./
COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm install --no-frozen-lockfile --filter @charger/api...
RUN pnpm --filter @charger/core build \
 && pnpm --filter @charger/api exec prisma generate \
 && pnpm --filter @charger/api build
RUN pnpm --filter @charger/api deploy --prod --legacy /out \
 && cp -r apps/api/dist apps/api/prisma /out/ \
 && rm -rf /out/node_modules/@charger/core/dist && cp -r packages/core/dist /out/node_modules/@charger/core/dist

FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production UPLOAD_DIR=/app/uploads
COPY --from=build /out ./
RUN npx prisma generate && mkdir -p /app/uploads && chown -R node:node /app
USER node
EXPOSE 4000
# Apply database migrations, then start
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
