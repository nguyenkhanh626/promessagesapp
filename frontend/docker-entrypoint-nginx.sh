#!/bin/sh
set -eu

PORT="${PORT:-80}"

if [ -z "${BACKEND_ORIGIN:-}" ]; then
  if getent hosts backend >/dev/null 2>&1; then
    BACKEND_ORIGIN="http://backend:8080"
  else
    BACKEND_ORIGIN="http://127.0.0.1:8080"
  fi
fi

case "${BACKEND_ORIGIN}" in
  http://*|https://*) ;;
  *) BACKEND_ORIGIN="https://${BACKEND_ORIGIN}" ;;
esac
BACKEND_ORIGIN="${BACKEND_ORIGIN%/}"

if [ "${PORT}" = "443" ]; then
  SSL_LISTEN_DIRECTIVES=""
else
  SSL_LISTEN_DIRECTIVES="listen 443 ssl; listen [::]:443 ssl;"
fi

export PORT BACKEND_ORIGIN SSL_LISTEN_DIRECTIVES

echo "[Nginx] Rendering config with PORT=${PORT}, BACKEND_ORIGIN=${BACKEND_ORIGIN}"
envsubst '${PORT} ${SSL_LISTEN_DIRECTIVES} ${BACKEND_ORIGIN}' \
  < /etc/nginx/nginx.conf.template \
  > /etc/nginx/conf.d/default.conf
