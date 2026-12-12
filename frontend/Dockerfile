# Stage 1: Build React + Vite production bundle
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG VITE_API_BASE_URL=
ARG VITE_WS_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_WS_URL=${VITE_WS_URL}

RUN npm run build

# Stage 2: Nginx Reverse Proxy + SSL/TLS (Local Docker & Railway Cloud)
FROM nginx:1.27-alpine AS runtime

RUN apk add --no-cache openssl \
    && mkdir -p /etc/nginx/certs

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/nginx.conf.template
COPY docker-entrypoint-ssl.sh /docker-entrypoint.d/10-ensure-ssl-cert.sh
COPY docker-entrypoint-nginx.sh /docker-entrypoint.d/15-configure-nginx.sh

RUN sed -i 's/\r$//' /docker-entrypoint.d/10-ensure-ssl-cert.sh /docker-entrypoint.d/15-configure-nginx.sh \
    && chmod +x /docker-entrypoint.d/10-ensure-ssl-cert.sh /docker-entrypoint.d/15-configure-nginx.sh

EXPOSE 80 443

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:${PORT:-80}/ >/dev/null 2>&1 || exit 1
