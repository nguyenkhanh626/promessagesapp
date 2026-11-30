#!/bin/sh
set -eu

CERT_DIR="/etc/nginx/certs"
CERT_FILE="${CERT_DIR}/server.crt"
KEY_FILE="${CERT_DIR}/server.key"

mkdir -p "${CERT_DIR}"

if [ -s "${CERT_FILE}" ] && [ -s "${KEY_FILE}" ]; then
  echo "[SSL] Using existing certificate in ${CERT_DIR}"
  exit 0
fi

SAN_ENTRIES="DNS:localhost,IP:127.0.0.1"
if [ -n "${SSL_SAN_IP:-}" ]; then
  SAN_ENTRIES="${SAN_ENTRIES},IP:${SSL_SAN_IP}"
fi
if [ -n "${SSL_SAN_DOMAIN:-}" ]; then
  SAN_ENTRIES="${SAN_ENTRIES},DNS:${SSL_SAN_DOMAIN}"
fi

echo "[SSL] Generating self-signed certificate (${SAN_ENTRIES})..."
TMP_CONF="/tmp/openssl-san.cnf"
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
subjectAltName = ${SAN_ENTRIES}
EOF

openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout "${KEY_FILE}" \
  -out "${CERT_FILE}" \
  -config "${TMP_CONF}"

rm -f "${TMP_CONF}"
chmod 600 "${KEY_FILE}"
echo "[SSL] Generated ${CERT_FILE} and ${KEY_FILE}"
