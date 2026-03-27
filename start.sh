#!/bin/bash
# ═══════════════════════════════════════════════
# PrivateFire – Alles-in-Einem Installer
# USB-Stick einstecken → einen Befehl ausführen → fertig
# ═══════════════════════════════════════════════

R='\033[0;31m'; G='\033[0;32m'; Y='\033[1;33m'; B='\033[0;34m'; C='\033[0;36m'; N='\033[0m'

echo ""
echo -e "${C}  ╔═══════════════════════════════════╗${N}"
echo -e "${C}  ║    PrivateFire – Installer          ║${N}"
echo -e "${C}  ╚═══════════════════════════════════╝${N}"
echo ""

if [ "$EUID" -ne 0 ]; then
  echo -e "  ${R}Bitte so starten: sudo bash $0${N}"
  exit 1
fi

ok()   { echo -e "  ${G}✓${N} $1"; }
info() { echo -e "  ${B}▸${N} $1"; }
warn() { echo -e "  ${Y}⚠${N} $1"; }
fail() { echo -e "  ${R}✗ $1${N}"; }

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REAL_USER="${SUDO_USER:-$(logname 2>/dev/null || echo pi)}"
HOME_DIR="/home/$REAL_USER"
TARGET="$HOME_DIR/PrivateFire"

# ══════════════════════════════════════════════════
# 1. PrivateFire-Dateien finden und kopieren
# ══════════════════════════════════════════════════
echo -e "  ${C}[1/5] Dateien vorbereiten${N}"

# Prüfen ob PrivateFire-Ordner auf dem USB liegt (neben diesem Skript)
if [ -d "$SCRIPT_DIR/platform" ]; then
  info "PrivateFire gefunden auf: $SCRIPT_DIR"
  if [ "$SCRIPT_DIR" != "$TARGET" ]; then
    info "Kopiere nach $TARGET..."
    rm -rf "$TARGET"
    cp -r "$SCRIPT_DIR" "$TARGET"
    chown -R "$REAL_USER:$REAL_USER" "$TARGET"
    ok "Dateien kopiert"
  else
    ok "Dateien bereits am richtigen Ort"
  fi
elif [ -d "$TARGET/platform" ]; then
  ok "PrivateFire bereits vorhanden in $TARGET"
else
  # Suche auf USB-Sticks
  FOUND=""
  for dir in /media/$REAL_USER/*/PrivateFire /media/*/PrivateFire /mnt/*/PrivateFire; do
    if [ -d "$dir/platform" ]; then
      FOUND="$dir"
      break
    fi
  done
  if [ -n "$FOUND" ]; then
    info "PrivateFire gefunden auf USB: $FOUND"
    rm -rf "$TARGET"
    cp -r "$FOUND" "$TARGET"
    chown -R "$REAL_USER:$REAL_USER" "$TARGET"
    ok "Dateien kopiert"
  else
    fail "PrivateFire-Dateien nicht gefunden!"
    echo -e "  ${Y}Stelle sicher, dass der PrivateFire-Ordner auf dem USB-Stick liegt.${N}"
    exit 1
  fi
fi

# Zeilenenden reparieren (Windows → Linux)
find "$TARGET" -type f \( -name "*.sh" -o -name "*.js" -o -name "*.json" \
  -o -name "*.yml" -o -name "*.conf" -o -name "*.css" -o -name "*.jsx" \
  -o -name "*.html" -o -name "*.md" -o -name "Dockerfile" -o -name "Makefile" \) \
  -exec sed -i 's/\r$//' {} \; 2>/dev/null
chmod +x "$TARGET/scripts/"*.sh 2>/dev/null
ok "Zeilenenden & Berechtigungen korrigiert"

# ══════════════════════════════════════════════════
# 2. System aktualisieren
# ══════════════════════════════════════════════════
echo ""
echo -e "  ${C}[2/5] System vorbereiten${N}"

apt-get update -y > /dev/null 2>&1
ok "Paketlisten aktualisiert"

apt-get install -y curl wget ca-certificates gnupg lsb-release \
  ntfs-3g usbutils util-linux openssl > /dev/null 2>&1
ok "Systempakete installiert"

# exfat (verschiedene Paketnamen je nach Version)
apt-get install -y exfatprogs > /dev/null 2>&1 || apt-get install -y exfat-fuse exfat-utils > /dev/null 2>&1
ok "USB-Dateisystem-Support installiert"

# ══════════════════════════════════════════════════
# 3. Docker installieren (mit Trixie-Fix)
# ══════════════════════════════════════════════════
echo ""
echo -e "  ${C}[3/5] Docker installieren${N}"

if docker --version > /dev/null 2>&1; then
  ok "Docker bereits installiert: $(docker --version | head -1)"
else
  info "Installiere Docker..."
  echo -e "  ${Y}(Dauert 2-5 Minuten, bitte warten)${N}"

  # Alte Reste entfernen
  apt-get remove -y docker docker-engine docker.io containerd runc > /dev/null 2>&1

  # GPG-Schlüssel
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/debian/gpg 2>/dev/null | gpg --batch --yes --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg

  # Repository hinzufügen
  # Trixie-Fix: Verwende "bookworm" wenn die aktuelle Version nicht verfügbar ist
  ARCH=$(dpkg --print-architecture)
  CODENAME=$(. /etc/os-release && echo "$VERSION_CODENAME")

  # Zuerst mit erkanntem Codename versuchen
  echo "deb [arch=$ARCH signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian $CODENAME stable" > /etc/apt/sources.list.d/docker.list
  apt-get update > /dev/null 2>&1

  if ! apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin > /dev/null 2>&1; then
    warn "$CODENAME nicht verfügbar – verwende bookworm als Fallback"
    echo "deb [arch=$ARCH signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian bookworm stable" > /etc/apt/sources.list.d/docker.list
    apt-get update > /dev/null 2>&1
    apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin > /dev/null 2>&1
  fi

  if docker --version > /dev/null 2>&1; then
    ok "Docker installiert: $(docker --version | head -1)"
  else
    fail "Docker-Installation fehlgeschlagen!"
    echo -e "  ${Y}Prüfe die Internetverbindung: ping -c 3 google.com${N}"
    exit 1
  fi
fi

# Docker starten
systemctl enable docker > /dev/null 2>&1
systemctl start docker > /dev/null 2>&1
usermod -aG docker "$REAL_USER" > /dev/null 2>&1
ok "Docker-Dienst aktiv"

# Docker Compose prüfen
if docker compose version > /dev/null 2>&1; then
  ok "Docker Compose verfügbar"
else
  fail "Docker Compose fehlt!"
  exit 1
fi

# ══════════════════════════════════════════════════
# 4. Konfiguration & USB-Storage
# ══════════════════════════════════════════════════
echo ""
echo -e "  ${C}[4/5] Konfiguration erstellen${N}"

# USB-Storage
MOUNT_PATH="/mnt/usb-storage"
mkdir -p "$MOUNT_PATH"
chmod 777 "$MOUNT_PATH"
mkdir -p "$MOUNT_PATH/minio-data"
chmod 777 "$MOUNT_PATH/minio-data"
ok "Storage-Verzeichnis bereit"

# .env erstellen
ENV_FILE="$TARGET/.env"
if [ -f "$ENV_FILE" ]; then
  warn ".env existiert bereits – wird nicht überschrieben"
else
  JWT=$(openssl rand -hex 32)
  PG=$(openssl rand -hex 16)
  MN=$(openssl rand -hex 16)
  AD=$(openssl rand -base64 12 | tr -d '=/+' | head -c 12)

  cat > "$ENV_FILE" << EOF
NODE_ENV=production
PLATFORM_NAME=PrivateFire
PLATFORM_PORT=3000
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_DB=privatefire
POSTGRES_USER=privatefire
POSTGRES_PASSWORD=$PG
JWT_SECRET=$JWT
JWT_EXPIRES_IN=24h
JWT_REFRESH_EXPIRES_IN=7d
MINIO_ROOT_USER=privatefire
MINIO_ROOT_PASSWORD=$MN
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
ADMIN_PASSWORD=$AD
EOF

  ok "Konfiguration erstellt"

  # Zugangsdaten speichern
  echo "═══════════════════════════════" > "$TARGET/ZUGANGSDATEN.txt"
  echo "  PrivateFire Zugangsdaten" >> "$TARGET/ZUGANGSDATEN.txt"
  echo "═══════════════════════════════" >> "$TARGET/ZUGANGSDATEN.txt"
  echo "E-Mail:   admin@privatefire.local" >> "$TARGET/ZUGANGSDATEN.txt"
  echo "Passwort: $AD" >> "$TARGET/ZUGANGSDATEN.txt"
  echo "═══════════════════════════════" >> "$TARGET/ZUGANGSDATEN.txt"
  chown "$REAL_USER:$REAL_USER" "$TARGET/ZUGANGSDATEN.txt"

  echo ""
  echo -e "  ${Y}╔════════════════════════════════════════╗${N}"
  echo -e "  ${Y}║  ZUGANGSDATEN – MERKEN!                ║${N}"
  echo -e "  ${Y}╠════════════════════════════════════════╣${N}"
  echo -e "  ${Y}║${N}  E-Mail:   ${G}admin@privatefire.local${N}    ${Y}║${N}"
  echo -e "  ${Y}║${N}  Passwort: ${G}$AD${N}                ${Y}║${N}"
  echo -e "  ${Y}╚════════════════════════════════════════╝${N}"
fi

# ══════════════════════════════════════════════════
# 5. Docker bauen & starten
# ══════════════════════════════════════════════════
echo ""
echo -e "  ${C}[5/5] System bauen & starten${N}"
echo -e "  ${Y}(Erster Build dauert 5-15 Minuten auf dem Pi)${N}"
echo ""

cd "$TARGET"

info "Baue Backend..."
docker compose build api 2>&1 | grep -E "^(#|Step|ERROR|Successfully)" | tail -3
[ ${PIPESTATUS[0]} -eq 0 ] && ok "Backend gebaut" || { fail "Backend-Build fehlgeschlagen"; docker compose logs api; exit 1; }

info "Baue Admin-Dashboard..."
docker compose build admin 2>&1 | grep -E "^(#|Step|ERROR|Successfully)" | tail -3
[ ${PIPESTATUS[0]} -eq 0 ] && ok "Admin gebaut" || { fail "Admin-Build fehlgeschlagen"; exit 1; }

info "Baue Nginx..."
docker compose build nginx 2>&1 | grep -E "^(#|Step|ERROR|Successfully)" | tail -3
[ ${PIPESTATUS[0]} -eq 0 ] && ok "Nginx gebaut" || { fail "Nginx-Build fehlgeschlagen"; exit 1; }

echo ""
info "Starte Container..."
docker compose up -d 2>&1
ok "Container gestartet"

# Warten
info "Warte auf API..."
for i in $(seq 1 30); do
  curl -s http://localhost:3000/api/system/health > /dev/null 2>&1 && break
  sleep 2
done

echo ""
docker compose ps

IP=$(hostname -I 2>/dev/null | awk '{print $1}')

echo ""
echo -e "  ${G}══════════════════════════════════════════${N}"
echo -e "  ${G}  ✓ FERTIG! PrivateFire läuft!${N}"
echo -e "  ${G}══════════════════════════════════════════${N}"
echo ""
echo -e "  Dashboard: ${C}http://$IP${N}"
echo -e "  API:       ${C}http://$IP/api${N}"
echo ""
echo -e "  Zugangsdaten: ${Y}cat ~/PrivateFire/ZUGANGSDATEN.txt${N}"
echo ""
