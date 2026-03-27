#!/bin/bash
# ═══════════════════════════════════════════════
# PrivateFire – Cloudflare Tunnel Einrichtung
# Einfacher externer Zugriff ohne Port-Freigabe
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

log_info() { echo -e "  ${BLUE}[TUNNEL]${NC} $1"; }
log_ok()   { echo -e "  ${GREEN}[TUNNEL]${NC} $1"; }
log_warn() { echo -e "  ${YELLOW}[TUNNEL]${NC} $1"; }
log_err()  { echo -e "  ${RED}[TUNNEL]${NC} $1"; }

echo ""
echo -e "${BLUE}  Cloudflare Tunnel Einrichtung${NC}"
echo -e "${BLUE}  ─────────────────────────────${NC}"
echo ""

# Anleitung
echo -e "  So richtest du einen Cloudflare Tunnel ein:"
echo ""
echo -e "  1. Gehe zu ${YELLOW}https://one.dash.cloudflare.com${NC}"
echo -e "  2. Navigiere zu ${YELLOW}Access → Tunnels${NC}"
echo -e "  3. Klicke auf ${YELLOW}'Create a Tunnel'${NC}"
echo -e "  4. Wähle ${YELLOW}'Cloudflared'${NC} als Connector"
echo -e "  5. Gib einen Namen ein (z.B. 'privatefire')"
echo -e "  6. Kopiere den ${YELLOW}Tunnel-Token${NC}"
echo -e "  7. Richte die Route ein:"
echo -e "     - Domain: ${YELLOW}deine-domain.de${NC}"
echo -e "     - Service: ${YELLOW}http://pf-nginx:80${NC}"
echo ""

# Token abfragen
read -p "  Cloudflare Tunnel-Token eingeben: " TUNNEL_TOKEN

if [ -z "$TUNNEL_TOKEN" ]; then
  log_err "Kein Token eingegeben. Abbruch."
  exit 1
fi

# Token in .env speichern
if [ -f "$ENV_FILE" ]; then
  sed -i "s/CLOUDFLARE_TUNNEL_TOKEN=.*/CLOUDFLARE_TUNNEL_TOKEN=$TUNNEL_TOKEN/" "$ENV_FILE"
  sed -i "s/EXTERNAL_ACCESS=.*/EXTERNAL_ACCESS=cloudflare/" "$ENV_FILE"
  log_ok "Token in .env gespeichert."
else
  log_err ".env-Datei nicht gefunden. Bitte erst 'bash scripts/install.sh' ausführen."
  exit 1
fi

# Tunnel-Container starten
log_info "Starte Cloudflare Tunnel..."
cd "$PROJECT_DIR"
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile cloudflare up -d cloudflared

# Status prüfen
sleep 3
if docker ps | grep -q pf-cloudflared; then
  log_ok "Cloudflare Tunnel läuft!"
  echo ""
  echo -e "  ${GREEN}✓ Dein System ist jetzt über deine Cloudflare-Domain erreichbar.${NC}"
  echo -e "  ${GREEN}  Prüfe den Status im Cloudflare Dashboard.${NC}"
else
  log_err "Tunnel konnte nicht gestartet werden. Prüfe den Token."
  echo -e "  Logs: ${YELLOW}docker logs pf-cloudflared${NC}"
fi

echo ""
