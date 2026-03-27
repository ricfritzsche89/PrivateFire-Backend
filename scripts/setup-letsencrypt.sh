#!/bin/bash
# ═══════════════════════════════════════════════
# PrivateFire – Let's Encrypt SSL Einrichtung
# Automatische HTTPS-Zertifikate
# ═══════════════════════════════════════════════

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="$PROJECT_DIR/.env"
NGINX_CONF="$PROJECT_DIR/platform/nginx/nginx.conf"

log_info() { echo -e "  ${BLUE}[SSL]${NC} $1"; }
log_ok()   { echo -e "  ${GREEN}[SSL]${NC} $1"; }
log_warn() { echo -e "  ${YELLOW}[SSL]${NC} $1"; }
log_err()  { echo -e "  ${RED}[SSL]${NC} $1"; }

echo ""
echo -e "${BLUE}  Let's Encrypt SSL Einrichtung${NC}"
echo -e "${BLUE}  ─────────────────────────────${NC}"
echo ""

if [ "$EUID" -ne 0 ]; then
  log_err "Bitte als root ausführen: sudo bash scripts/setup-letsencrypt.sh"
  exit 1
fi

# Domain und E-Mail abfragen
read -p "  Domain eingeben (z.B. pi.meinserver.de): " DOMAIN
read -p "  E-Mail für Zertifikat: " EMAIL

if [ -z "$DOMAIN" ] || [ -z "$EMAIL" ]; then
  log_err "Domain und E-Mail sind erforderlich."
  exit 1
fi

# .env aktualisieren
if [ -f "$ENV_FILE" ]; then
  sed -i "s/EXTERNAL_ACCESS=.*/EXTERNAL_ACCESS=letsencrypt/" "$ENV_FILE"
  sed -i "s/LETSENCRYPT_DOMAIN=.*/LETSENCRYPT_DOMAIN=$DOMAIN/" "$ENV_FILE"
  sed -i "s/LETSENCRYPT_EMAIL=.*/LETSENCRYPT_EMAIL=$EMAIL/" "$ENV_FILE"
  log_ok "Konfiguration aktualisiert."
fi

# Certbot installieren
log_info "Installiere Certbot..."
apt-get install -y -qq certbot > /dev/null 2>&1
log_ok "Certbot installiert."

# Nginx temporär stoppen für Port 80
log_info "Stoppe Nginx für Zertifikat-Anforderung..."
cd "$PROJECT_DIR"
docker compose stop nginx 2>/dev/null || true

# Zertifikat anfordern
log_info "Fordere Zertifikat an für $DOMAIN..."
certbot certonly --standalone \
  --non-interactive \
  --agree-tos \
  --email "$EMAIL" \
  -d "$DOMAIN" \
  --preferred-challenges http

if [ $? -ne 0 ]; then
  log_err "Zertifikat konnte nicht ausgestellt werden."
  log_err "Stelle sicher, dass Port 80 und 443 von außen erreichbar sind."
  docker compose start nginx 2>/dev/null || true
  exit 1
fi

log_ok "Zertifikat ausgestellt!"

# Nginx-Konfiguration für SSL aktualisieren
log_info "Aktualisiere Nginx-Konfiguration..."

cat > "$NGINX_CONF" << NGINXEOF
worker_processes auto;

events {
    worker_connections 1024;
}

http {
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;
    sendfile on;
    keepalive_timeout 65;
    client_max_body_size 100M;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml;
    gzip_min_length 256;

    limit_req_zone \$binary_remote_addr zone=api:10m rate=30r/s;
    limit_req_zone \$binary_remote_addr zone=auth:10m rate=5r/s;

    upstream api_server { server pf-api:3000; }
    upstream admin_server { server pf-admin:80; }

    # HTTP → HTTPS Redirect
    server {
        listen 80;
        server_name $DOMAIN;
        return 301 https://\$host\$request_uri;
    }

    # HTTPS Server
    server {
        listen 443 ssl http2;
        server_name $DOMAIN;

        ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
        ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
        ssl_protocols TLSv1.2 TLSv1.3;
        ssl_ciphers HIGH:!aNULL:!MD5;
        ssl_prefer_server_ciphers on;

        add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header X-Content-Type-Options "nosniff" always;

        location /api/ {
            limit_req zone=api burst=50 nodelay;
            proxy_pass http://api_server;
            proxy_http_version 1.1;
            proxy_set_header Host \$host;
            proxy_set_header X-Real-IP \$remote_addr;
            proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto \$scheme;
        }

        location /api/auth/ {
            limit_req zone=auth burst=10 nodelay;
            proxy_pass http://api_server;
            proxy_http_version 1.1;
            proxy_set_header Host \$host;
            proxy_set_header X-Real-IP \$remote_addr;
            proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto \$scheme;
        }

        location /ws {
            proxy_pass http://api_server;
            proxy_http_version 1.1;
            proxy_set_header Upgrade \$http_upgrade;
            proxy_set_header Connection "upgrade";
            proxy_set_header Host \$host;
            proxy_read_timeout 86400;
        }

        location / {
            proxy_pass http://admin_server;
            proxy_http_version 1.1;
            proxy_set_header Host \$host;
            proxy_set_header X-Real-IP \$remote_addr;
        }
    }
}
NGINXEOF

log_ok "Nginx für SSL konfiguriert."

# Nginx neu bauen und starten
log_info "Starte Nginx mit SSL..."
cd "$PROJECT_DIR"
docker compose build nginx --quiet
docker compose up -d nginx

# Auto-Renewal einrichten
log_info "Richte automatische Erneuerung ein..."
CRON_CMD="0 3 * * * certbot renew --quiet --deploy-hook 'cd $PROJECT_DIR && docker compose restart nginx'"

if ! crontab -l 2>/dev/null | grep -q "certbot renew"; then
  (crontab -l 2>/dev/null; echo "$CRON_CMD") | crontab -
  log_ok "Auto-Renewal eingerichtet (täglich um 3:00 Uhr)."
else
  log_ok "Auto-Renewal bereits konfiguriert."
fi

echo ""
echo -e "  ${GREEN}═══════════════════════════════════════════${NC}"
echo -e "  ${GREEN}✓ SSL-Zertifikat erfolgreich eingerichtet!${NC}"
echo -e "  ${GREEN}═══════════════════════════════════════════${NC}"
echo ""
echo -e "  Dashboard:  ${BLUE}https://$DOMAIN${NC}"
echo -e "  API:        ${BLUE}https://$DOMAIN/api${NC}"
echo ""
