# Builds the Android app. android/docker.sh starts this with the right settings.
FROM node:22-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY build.mjs ./
COPY src ./src
COPY assets ./assets
RUN npm run build

FROM ubuntu:24.04 AS tools
RUN apt-get update && apt-get install -y --no-install-recommends openjdk-21-jdk-headless aapt dalvik-exchange zipalign apksigner libandroid-23-java zip && rm -rf /var/lib/apt/lists/*

FROM tools AS apk
WORKDIR /app
COPY package.json ./
COPY android ./android
COPY --from=web /app/dist/public ./dist/public
ARG GAME_SERVER=
RUN --mount=type=secret,id=key,required=true --mount=type=secret,id=password,required=true \
    KEYSTORE=/run/secrets/key KEYSTORE_PASS=/run/secrets/password OUT=/out android/build.sh

FROM scratch
COPY --from=apk /out/ /
