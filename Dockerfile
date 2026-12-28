FROM node:20-alpine

WORKDIR /app

# Chromium + dependensi untuk WhatsApp Gateway (whatsapp-web.js / Puppeteer)
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont \
    udev \
    xvfb \
    dbus

ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium \
    WA_CHROME_PATH=/usr/bin/chromium \
    TZ=Asia/Jakarta

COPY package*.json ./

RUN npm ci --omit=dev

COPY . .

RUN mkdir -p backend/uploads/profiles backend/uploads .wwebjs_auth .wwebjs_cache

EXPOSE 3000

CMD ["node", "backend/server.js"]
