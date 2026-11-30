#!/usr/bin/env bash
set -euo pipefail

LAN_IP="${1:-}"
DOMAIN="${2:-}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CERT_DIR="${REPO_ROOT}/docker/nginx/certs"
CERT_PATH="${CERT_DIR}/server.crt"
KEY_PATH="${CERT_DIR}/server.key"

mkdir -p "${CERT_DIR}"

if [[ -z "${LAN_IP}" ]] && command -v hostname >/dev/null 2>&1; then
  LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
fi

if command -v mkcert >/dev/null 2>&1; then
  HOSTS=("localhost" "127.0.0.1")
  [[ -n "${LAN_IP}" ]] && HOSTS+=("${LAN_IP}")
  [[ -n "${DOMAIN}" ]] && HOSTS+=("${DOMAIN}")
  echo "[SSL] Generating trusted certificate with mkcert for: ${HOSTS[*]}"
  mkcert -cert-file "${CERT_PATH}" -key-file "${KEY_PATH}" "${HOSTS[@]}"
  echo "[SSL] Done: ${CERT_PATH} & ${KEY_PATH}"
  exit 0
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "Error: Neither mkcert nor openssl was found." >&2
  exit 1
fi

SAN_LIST="DNS:localhost,IP:127.0.0.1"
[[ -n "${LAN_IP}" ]] && SAN_LIST="${SAN_LIST},IP:${LAN_IP}"
[[ -n "${DOMAIN}" ]] && SAN_LIST="${SAN_LIST},DNS:${DOMAIN}"

TMP_CONF="$(mktemp)"
trap 'rm -f "${TMP_CONF}"' EXIT

cat > "${TMP_CONF}" <<EOF
[req]
default_bits = 2048
prompt = no
default_md = sha256
x509_extensions = v3_req
distinguished_name = dn

[dn]
C = VN
ST = HoChiMinh
L = HoChiMinh
O = ProMessagesApp
OU = Team17
CN = localhost

[v3_req]
subjectAltName = ${SAN_LIST}
EOF

echo "[SSL] Generating self-signed certificate with OpenSSL (${SAN_LIST})..."
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout "${KEY_PATH}" \
  -out "${CERT_PATH}" \
  -config "${TMP_CONF}"

chmod 600 "${KEY_PATH}"
echo "[SSL] Done: ${CERT_PATH} & ${KEY_PATH}"
