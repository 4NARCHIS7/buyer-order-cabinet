# Сборка страницы и сервер в одном небольшом образе.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build:server

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATABASE_PATH=/data/cabinet.db
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir /data && chown node /data
# TypeScript сервера Node.js 24 запускает сам, отдельная сборка не нужна.
COPY server server
COPY src src
COPY public public
COPY --from=build /app/dist dist
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server/index.ts"]
