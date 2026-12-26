# Two steps: build the game files, then copy only what the server needs into a small image.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY build.mjs ./
COPY src ./src
COPY assets ./assets
COPY server ./server
COPY tests ./tests
RUN npm run build && npm test

FROM node:22-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY --from=build /app/node_modules/ws ./node_modules/ws
COPY --from=build /app/dist/public ./dist/public
COPY package.json ./
COPY server ./server
COPY src/proto.js ./src/proto.js
# the Android app, when there is one, see android/build.sh
COPY app ./app
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --retries=3 CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/info" || exit 1
CMD ["node", "server/index.js"]
