FROM node:20-bookworm-slim AS build
WORKDIR /app
COPY package.json ./
RUN npm install
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:20-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip ffmpeg ca-certificates && pip3 install --break-system-packages --no-cache-dir yt-dlp && rm -rf /var/lib/apt/lists/*
COPY package.json ./
RUN npm install --omit=dev && npx playwright install --with-deps chromium
COPY --from=build /app/dist ./dist
RUN mkdir -p /app/data/downloads
EXPOSE 8620
CMD ["node", "dist/index.js"]
