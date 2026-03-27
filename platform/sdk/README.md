# PrivateFire JavaScript SDK

Einfaches SDK zur Integration mit dem PrivateFire Backend.

## Installation

```bash
npm install ./platform/sdk
```

## Schnellstart

```javascript
const { PrivateFireClient } = require('privatefire-sdk');

const client = new PrivateFireClient({
  host: 'http://192.168.1.100',
});

// Anmelden
await client.auth.login('admin@privatefire.local', 'passwort');

// App erstellen
await client.apps.create({
  name: 'meine-app',
  displayName: 'Meine App',
  description: 'Beschreibung',
});

// Datei hochladen
const buffer = Buffer.from('Hallo Welt');
await client.storage.upload('meine-app', 'test.txt', buffer, 'text/plain');

// Dateien auflisten
const { files } = await client.storage.list('meine-app');

// Echtzeit
await client.realtime.connect();
client.realtime.subscribe('meine-app:updates', (data) => {
  console.log('Neue Nachricht:', data);
});
client.realtime.send('meine-app:updates', { aktion: 'update' });

// Abmelden
await client.auth.logout();
```

## API-Referenz

### `auth.login(email, password)` – Anmelden
### `auth.logout()` – Abmelden
### `auth.me()` – Aktueller Benutzer
### `auth.refresh()` – Token erneuern
### `apps.list()` – Apps auflisten
### `apps.create(data)` – App erstellen
### `apps.update(id, data)` – App aktualisieren
### `apps.delete(id)` – App löschen
### `storage.upload(app, filename, buffer, mimeType)` – Datei hochladen
### `storage.list(app, prefix)` – Dateien auflisten
### `storage.delete(app, key)` – Datei löschen
### `storage.getUrl(app, key, expiry)` – Presigned URL
### `realtime.connect()` – WebSocket verbinden
### `realtime.subscribe(channel, callback)` – Channel abonnieren
### `realtime.send(channel, data)` – Nachricht senden
### `realtime.disconnect()` – Verbindung trennen
