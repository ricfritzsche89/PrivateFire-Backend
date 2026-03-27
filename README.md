# PrivateFire

Selbstgehostetes Backend-System für den Raspberry Pi. Bietet REST-API, WebSocket-Echtzeit-Kommunikation, Datenbank, Dateispeicher und Admin-Dashboard – alles in Docker-Containern.

## Schnellstart

```bash
# 1. Repository klonen
git clone <dein-repo> && cd PrivateFire

# 2. Installationsskript ausführen
bash scripts/install.sh

# 3. System starten
make start
```

Nach dem Start ist das Admin-Dashboard unter `http://<PI-IP>` erreichbar.

## Komponenten

| Dienst | Beschreibung | Port (intern) |
|---|---|---|
| API | REST + WebSocket Server | 3000 |
| PostgreSQL | Datenbank (pro App ein Schema) | 5432 |
| MinIO | S3-kompatibler Dateispeicher | 9000 / 9001 |
| Admin | Web-Dashboard | 80 |
| Nginx | Reverse Proxy | 80 / 443 |

## Befehle

```bash
make start       # System starten
make stop        # System stoppen
make restart     # Neustart
make logs        # Logs anzeigen
make status      # Container-Status
make backup-db   # Datenbank sichern
make tunnel      # Cloudflare Tunnel starten
```

## Externer Zugriff

### Option A: Cloudflare Tunnel (empfohlen)
1. Erstelle einen Tunnel auf [dash.cloudflare.com](https://dash.cloudflare.com)
2. Trage den Token in `.env` ein: `CLOUDFLARE_TUNNEL_TOKEN=dein-token`
3. Starte den Tunnel: `make tunnel`

### Option B: Let's Encrypt
1. Trage Domain und E-Mail in `.env` ein
2. Führe aus: `bash scripts/setup-letsencrypt.sh`

## USB-Storage

Das System erkennt automatisch USB-Festplatten und mountet sie nach `/mnt/usb-storage`. Unterstützte Dateisysteme: ext4, NTFS, exFAT.

## JavaScript SDK

```bash
cd platform/sdk
npm install
```

```javascript
const { PrivateFireClient } = require('./platform/sdk');

const client = new PrivateFireClient({
  host: 'http://<PI-IP>',
  apiKey: 'dein-api-key'
});

// Anmelden
await client.auth.login('admin@privatefire.local', 'passwort');

// Datei hochladen
await client.storage.upload('meine-app', 'datei.pdf', buffer);

// Echtzeit-Kanal abonnieren
client.realtime.subscribe('meine-app:updates', (nachricht) => {
  console.log('Neue Nachricht:', nachricht);
});
```

## Lizenz

Privat – Alle Rechte vorbehalten.
