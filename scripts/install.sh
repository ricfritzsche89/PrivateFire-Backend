#!/bin/bash
# ═══════════════════════════════════════════════
# PrivateFire – Ein-Klick Installationsskript
# Funktioniert von jedem Speicherort aus
# ═══════════════════════════════════════════════

# Farben
R='\033[0;31m'
G='\033[0;32m'
Y='\033[1;33m'
B='\033[0;34m'
C='\033[0;36m'
N='\033[0m'

# Projektordner ermitteln (egal von wo das Skript gestartet wird)
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

echo ""
echo -e "${C}  ╔═══════════════════════════════════╗${N}"
echo -e "${C}  ║       PrivateFire Installer        ║${N}"
echo -e "${C}  ╚═══════════════════════════════════╝${N}"
echo ""
echo -e "  Projektordner: ${B}$PROJECT_DIR${N}"
echo ""

# ── Root prüfen ─────────────────────────────────
if [ "$EUID" -ne 0 ]; then
  echo -e "  ${R}Bitte als root ausführen:${N}"
  echo -e "  ${Y}sudo bash $0${N}"
  echo ""
  exit 1
fi

# ── Schritt-Funktion ────────────────────────────
step() {
  echo ""
  echo -e "  ${C}[$1/8]${N} ${B}$2${N}"
  echo -e "  ${C}─────────────────────────────────${N}"
}

ok()   { echo -e "  ${G}✓${N} $1"; }
warn() { echo -e "  ${Y}⚠${N} $1"; }
fail() { echo -e "  ${R}✗${N} $1"; }

# ══════════════════════════════════════════════════
# SCHRITT 1: System prüfen
# ══════════════════════════════════════════════════
step 1 "System prüfen"

ARCH=$(uname -m)
ok "Architektur: $ARCH"

TOTAL_MEM=$(free -m 2>/dev/null | awk '/^Mem:/{print $2}' || echo "unbekannt")
ok "RAM: ${TOTAL_MEM} MB"

FREE_DISK=$(df -m / 2>/dev/null | awk 'NR==2{print $4}' || echo "unbekannt")
ok "Freier Speicher: ${FREE_DISK} MB"

# ══════════════════════════════════════════════════
# SCHRITT 2: System aktualisieren
# ══════════════════════════════════════════════════
step 2 "System aktualisieren & Pakete installieren"

echo -e "  Aktualisiere Paketlisten..."
apt-get update -y > /dev/null 2>&1 && ok "Paketlisten aktualisiert" || warn "Paketlisten konnten nicht aktualisiert werden"

echo -e "  Installiere benötigte Pakete..."
apt-get install -y curl wget ca-certificates gnupg lsb-release \
  ntfs-3g exfat-fuse exfatprogs usbutils util-linux openssl > /dev/null 2>&1 \
  && ok "Pakete installiert" \
  || {
    # Fallback für ältere Systeme (exfat-utils statt exfatprogs)
    apt-get install -y curl wget ca-certificates gnupg lsb-release \
      ntfs-3g exfat-fuse exfat-utils usbutils util-linux openssl > /dev/null 2>&1 \
      && ok "Pakete installiert (Fallback)" \
      || warn "Einige Pakete konnten nicht installiert werden"
  }

# ══════════════════════════════════════════════════
# SCHRITT 3: Docker installieren
# ══════════════════════════════════════════════════
step 3 "Docker installieren"

if command -v docker &> /dev/null; then
  ok "Docker bereits installiert: $(docker --version 2>/dev/null | head -1)"
else
  echo -e "  Docker wird heruntergeladen und installiert..."
  echo -e "  ${Y}(Das kann 2-5 Minuten dauern)${N}"
  
  curl -fsSL https://get.docker.com -o /tmp/get-docker.sh
  if [ $? -ne 0 ]; then
    fail "Docker-Installationsskript konnte nicht heruntergeladen werden"
    fail "Prüfe die Internetverbindung!"
    exit 1
  fi
  
  sh /tmp/get-docker.sh > /dev/null 2>&1
  if [ $? -ne 0 ]; then
    fail "Docker-Installation fehlgeschlagen"
    exit 1
  fi
  rm -f /tmp/get-docker.sh
  
  ok "Docker installiert"
fi

# Docker-Dienst starten
systemctl enable docker > /dev/null 2>&1
systemctl start docker > /dev/null 2>&1
ok "Docker-Dienst läuft"

# Aktuellen Benutzer zur Docker-Gruppe hinzufügen
REAL_USER="${SUDO_USER:-$(whoami)}"
usermod -aG docker "$REAL_USER" > /dev/null 2>&1
ok "Benutzer '$REAL_USER' zur Docker-Gruppe hinzugefügt"

# Docker Compose prüfen
if docker compose version > /dev/null 2>&1; then
  ok "Docker Compose: $(docker compose version 2>/dev/null | head -1)"
else
  echo -e "  Installiere Docker Compose Plugin..."
  apt-get install -y docker-compose-plugin > /dev/null 2>&1
  
  if docker compose version > /dev/null 2>&1; then
    ok "Docker Compose installiert"
  else
    fail "Docker Compose konnte nicht installiert werden"
    exit 1
  fi
fi

# ══════════════════════════════════════════════════
# SCHRITT 4: USB-Storage suchen
# ══════════════════════════════════════════════════
step 4 "USB-Storage einrichten"

MOUNT_PATH="/mnt/usb-storage"
mkdir -p "$MOUNT_PATH"

# USB-Geräte suchen
USB_FOUND=false
for device in /sys/block/sd*; do
  [ -d "$device" ] || continue
  DEVNAME=$(basename "$device")
  DEVPATH=$(readlink -f "$device" 2>/dev/null || echo "")
  REMOVABLE=$(cat "$device/removable" 2>/dev/null || echo "0")
  
  if [[ "$REMOVABLE" == "1" ]] || [[ "$DEVPATH" == *"usb"* ]]; then
    for part in /dev/${DEVNAME}*; do
      if [[ "$part" =~ [0-9]$ ]]; then
        FSTYPE=$(blkid -s TYPE -o value "$part" 2>/dev/null || echo "")
        LABEL=$(blkid -s LABEL -o value "$part" 2>/dev/null || echo "kein Label")
        ok "USB gefunden: $part ($FSTYPE, $LABEL)"
        
        if ! mountpoint -q "$MOUNT_PATH" 2>/dev/null; then
          mount "$part" "$MOUNT_PATH" 2>/dev/null && ok "Gemountet nach $MOUNT_PATH" || warn "Mount fehlgeschlagen"
        fi
        USB_FOUND=true
        break 2
      fi
    done
  fi
done

if [ "$USB_FOUND" = false ]; then
  warn "Keine USB-Festplatte gefunden"
  ok "Verwende lokales Verzeichnis: $MOUNT_PATH"
fi

chmod 777 "$MOUNT_PATH"
mkdir -p "$MOUNT_PATH/minio-data"
chmod 777 "$MOUNT_PATH/minio-data"

# ══════════════════════════════════════════════════
# SCHRITT 5: Konfiguration erstellen
# ══════════════════════════════════════════════════
step 5 "Konfiguration erstellen"

ENV_FILE="$PROJECT_DIR/.env"

if [ -f "$ENV_FILE" ]; then
  warn ".env existiert bereits – wird nicht überschrieben"
else
  # Zufällige sichere Werte generieren
  JWT_SECRET=$(openssl rand -hex 32)
  PG_PASS=$(openssl rand -hex 16)
  MINIO_PASS=$(openssl rand -hex 16)
  ADMIN_PASS=$(openssl rand -base64 12 | tr -d '=/+' | head -c 12)
  
  cat > "$ENV_FILE" << EOF
NODE_ENV=production
PLATFORM_NAME=PrivateFire
PLATFORM_PORT=3000

POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_DB=privatefire
POSTGRES_USER=privatefire
POSTGRES_PASSWORD=$PG_PASS

JWT_SECRET=$JWT_SECRET
JWT_EXPIRES_IN=24h
JWT_REFRESH_EXPIRES_IN=7d

MINIO_ROOT_USER=privatefire
MINIO_ROOT_PASSWORD=$MINIO_PASS
MINIO_ENDPOINT=minio
MINIO_PORT=9000
MINIO_CONSOLE_PORT=9001
MINIO_USE_SSL=false

USB_MOUNT_PATH=$MOUNT_PATH

NGINX_HTTP_PORT=80
NGINX_HTTPS_PORT=443

EXTERNAL_ACCESS=none
CLOUDFLARE_TUNNEL_TOKEN=
LETSENCRYPT_DOMAIN=
LETSENCRYPT_EMAIL=

ADMIN_EMAIL=admin@privatefire.local
ADMIN_PASSWORD=$ADMIN_PASS
EOF

  ok "Konfiguration erstellt"
  echo ""
  echo -e "  ${Y}╔════════════════════════════════════════╗${N}"
  echo -e "  ${Y}║  ZUGANGSDATEN – UNBEDINGT MERKEN!      ║${N}"
  echo -e "  ${Y}╠════════════════════════════════════════╣${N}"
  echo -e "  ${Y}║${N}  E-Mail:   ${G}admin@privatefire.local${N}    ${Y}║${N}"
  echo -e "  ${Y}║${N}  Passwort: ${G}$ADMIN_PASS${N}               ${Y}║${N}"
  echo -e "  ${Y}╚════════════════════════════════════════╝${N}"
  echo ""
  
  # Zugangsdaten auch in Datei speichern
  echo "Admin E-Mail: admin@privatefire.local" > "$PROJECT_DIR/ZUGANGSDATEN.txt"
  echo "Admin Passwort: $ADMIN_PASS" >> "$PROJECT_DIR/ZUGANGSDATEN.txt"
  ok "Zugangsdaten gespeichert in: ZUGANGSDATEN.txt"
fi

# ══════════════════════════════════════════════════
# SCHRITT 6: Skripte ausführbar machen
# ══════════════════════════════════════════════════
step 6 "Berechtigungen setzen"

find "$PROJECT_DIR/scripts" -name "*.sh" -exec chmod +x {} \; 2>/dev/null
ok "Skripte ausführbar gemacht"

# Zeilenenden korrigieren (Windows → Linux)
if command -v sed &> /dev/null; then
  find "$PROJECT_DIR" -name "*.sh" -exec sed -i 's/\r$//' {} \; 2>/dev/null
  find "$PROJECT_DIR" -name "*.js" -exec sed -i 's/\r$//' {} \; 2>/dev/null
  find "$PROJECT_DIR" -name "*.json" -exec sed -i 's/\r$//' {} \; 2>/dev/null
  find "$PROJECT_DIR" -name "*.yml" -exec sed -i 's/\r$//' {} \; 2>/dev/null
  find "$PROJECT_DIR" -name "*.conf" -exec sed -i 's/\r$//' {} \; 2>/dev/null
  find "$PROJECT_DIR" -name "Dockerfile" -exec sed -i 's/\r$//' {} \; 2>/dev/null
  find "$PROJECT_DIR" -name "Makefile" -exec sed -i 's/\r$//' {} \; 2>/dev/null
  find "$PROJECT_DIR" -name "*.css" -exec sed -i 's/\r$//' {} \; 2>/dev/null
  find "$PROJECT_DIR" -name "*.jsx" -exec sed -i 's/\r$//' {} \; 2>/dev/null
  find "$PROJECT_DIR" -name "*.html" -exec sed -i 's/\r$//' {} \; 2>/dev/null
  find "$PROJECT_DIR" -name "*.md" -exec sed -i 's/\r$//' {} \; 2>/dev/null
  ok "Zeilenenden korrigiert (Windows → Linux)"
fi

# ══════════════════════════════════════════════════
# SCHRITT 7: Docker-Images bauen & starten
# ══════════════════════════════════════════════════
step 7 "Docker-Images bauen & Container starten"

cd "$PROJECT_DIR"

echo -e "  ${Y}Das Bauen dauert beim ersten Mal 5-15 Minuten...${N}"
echo ""

# Bauen mit Ausgabe damit man Fortschritt sieht
echo -e "  ${B}[1/3]${N} Baue Backend-API..."
docker compose build api 2>&1 | tail -5
if [ ${PIPESTATUS[0]} -ne 0 ]; then
  fail "Backend-Build fehlgeschlagen!"
  echo -e "  ${Y}Vollständige Logs: sudo docker compose build api${N}"
  exit 1
fi
ok "Backend gebaut"

echo -e "  ${B}[2/3]${N} Baue Admin-Dashboard..."
docker compose build admin 2>&1 | tail -5
if [ ${PIPESTATUS[0]} -ne 0 ]; then
  fail "Admin-Build fehlgeschlagen!"
  echo -e "  ${Y}Vollständige Logs: sudo docker compose build admin${N}"
  exit 1
fi
ok "Admin-Dashboard gebaut"

echo -e "  ${B}[3/3]${N} Baue Nginx..."
docker compose build nginx 2>&1 | tail -5
if [ ${PIPESTATUS[0]} -ne 0 ]; then
  fail "Nginx-Build fehlgeschlagen!"
  exit 1
fi
ok "Nginx gebaut"

echo ""
echo -e "  Starte alle Container..."
docker compose up -d 2>&1
ok "Container gestartet"

# ══════════════════════════════════════════════════
# SCHRITT 8: Prüfen ob alles läuft
# ══════════════════════════════════════════════════
step 8 "System prüfen"

echo -e "  Warte auf API-Server (max. 60 Sekunden)..."
READY=false
for i in $(seq 1 30); do
  if curl -s http://localhost:3000/api/system/health > /dev/null 2>&1; then
    READY=true
    break
  fi
  sleep 2
  echo -ne "  ${Y}...$((i*2))s${N}\r"
done

echo ""

if [ "$READY" = true ]; then
  ok "API-Server ist bereit!"
else
  warn "API-Server antwortet noch nicht – braucht evtl. noch etwas"
fi

# Container-Status anzeigen
echo ""
echo -e "  ${B}Container-Status:${N}"
docker compose ps --format "table {{.Name}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null || docker compose ps

# IP ermitteln
IP=$(hostname -I 2>/dev/null | awk '{print $1}')

echo ""
echo -e "  ${G}═══════════════════════════════════════════════${N}"
echo -e "  ${G}✓ PrivateFire Installation abgeschlossen!${N}"
echo -e "  ${G}═══════════════════════════════════════════════${N}"
echo ""
echo -e "  Dashboard:   ${C}http://$IP${N}"
echo -e "  API:         ${C}http://$IP/api${N}"
echo -e "  WebSocket:   ${C}ws://$IP/ws${N}"
echo ""
echo -e "  Zugangsdaten stehen in: ${Y}$PROJECT_DIR/ZUGANGSDATEN.txt${N}"
echo ""
echo -e "  ${B}Nützliche Befehle:${N}"
echo -e "    sudo docker compose -f $PROJECT_DIR/docker-compose.yml ps      # Status"
echo -e "    sudo docker compose -f $PROJECT_DIR/docker-compose.yml logs     # Logs"
echo -e "    sudo docker compose -f $PROJECT_DIR/docker-compose.yml restart  # Neustart"
echo ""

# Falls nicht erreichbar, Diagnose-Hinweise
if [ "$READY" = false ]; then
  echo -e "  ${Y}Falls das Dashboard nicht erreichbar ist:${N}"
  echo -e "    sudo docker compose -f $PROJECT_DIR/docker-compose.yml logs api"
  echo -e "    sudo docker compose -f $PROJECT_DIR/docker-compose.yml logs postgres"
  echo ""
fi
