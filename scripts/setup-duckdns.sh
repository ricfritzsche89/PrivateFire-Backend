#!/bin/bash
# ═══════════════════════════════════════════════
# PrivateFire – DuckDNS Einrichtung
# Externer Zugriff über Port-Freigabe (Free SSL)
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

echo ""
echo -e "${BLUE}  DuckDNS Einrichtung für PrivateFire${NC}"
echo -e "${BLUE}  ───────────────────────────────────${NC}"
echo ""

echo -e "  Hol dir deine kostenlose Domain auf: ${YELLOW}https://www.duckdns.org${NC}"
echo ""
read -p "  1. Gib deinen neuen DuckDNS Domain-Namen ein (z.B. ric-shopplist): " DUCK_DOMAIN
read -p "  2. Gib deinen DuckDNS Token ein (auf der Website kopieren): " DUCK_TOKEN

if [ -z "$DUCK_DOMAIN" ] || [ -z "$DUCK_TOKEN" ]; then
  echo -e "  ${RED}Fehler: Domain oder Token fehlt.${NC}"
  exit 1
fi

# Endung hinzufügen, falls der User es vergessen hat oder nicht
DUCK_DOMAIN="${DUCK_DOMAIN%.duckdns.org}"
DUCK_FULL="${DUCK_DOMAIN}.duckdns.org"

# Write Caddyfile
cat <<EOF > "$PROJECT_DIR/Caddyfile"
$DUCK_FULL {
    reverse_proxy pf-nginx:80
}
EOF

# Setup Crontab for auto-update (Improved IPv4 and IPv6 detection)
V4_CMD="curl -s4 https://ifconfig.me || echo ''"
V6_CMD="curl -s6 https://ifconfig.me || echo ''"
CRON_CMD="V4=\$($V4_CMD); V6=\$($V6_CMD); curl -s \"https://www.duckdns.org/update?domains=${DUCK_DOMAIN}&token=${DUCK_TOKEN}&ip=\$V4&ipv6=\$V6\" > /dev/null 2>&1"

# Run the update right now once with output for debugging
echo "  Sende IPs an DuckDNS..."
CURRENT_V4=$(curl -s4 https://ifconfig.me || echo "n/a")
CURRENT_V6=$(curl -s6 https://ifconfig.me || echo "n/a")
echo "  Gefundene IPv4: $CURRENT_V4"
echo "  Gefundene IPv6: $CURRENT_V6"

UPDATE_RES=$(curl -s "https://www.duckdns.org/update?domains=${DUCK_DOMAIN}&token=${DUCK_TOKEN}&ip=${CURRENT_V4}&ipv6=${CURRENT_V6}")
if [ "$UPDATE_RES" == "OK" ]; then
  echo -e "  ${GREEN}✓ DuckDNS Update erfolgreich.${NC}"
else
  echo -e "  ${RED}✗ DuckDNS Update fehlgeschlagen: $UPDATE_RES${NC}"
fi

# Remove old duckdns job if exists
(crontab -l 2>/dev/null | grep -v "duckdns.org/update") | crontab - || true
# Add new duckdns job every 5 minutes
(crontab -l 2>/dev/null; echo "*/5 * * * * $CRON_CMD") | crontab - || true

echo -e "  ${GREEN}✓ Automatischer Hintergrund-Updater installiert.${NC}"

# Stop old cloudflared if running and start caddy
echo -e "  Starte Zertifikats-Server (Caddy) neu..."
cd "$PROJECT_DIR"
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile duckdns restart caddy


echo ""
echo -e "  ${GREEN}Fertig! Caddy Server läuft und holt sich gleich ein Zertifikat.${NC}"
echo -e "  Deine App greift ab sofort auf ${YELLOW}https://${DUCK_FULL}${NC} zu."
echo ""
