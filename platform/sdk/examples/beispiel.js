// PrivateFire SDK – Beispielnutzung
// Dieses Skript zeigt die grundlegenden Funktionen des SDK.

const { PrivateFireClient } = require('../src/index');

// Konfiguration
const HOST = process.env.PF_HOST || 'http://localhost';
const EMAIL = process.env.PF_EMAIL || 'admin@privatefire.local';
const PASSWORD = process.env.PF_PASSWORD || 'admin123';

async function main() {
  console.log('PrivateFire SDK – Beispiel');
  console.log('═════════════════════════\n');

  // 1. Client erstellen
  const client = new PrivateFireClient({ host: HOST });

  // 2. Anmelden
  console.log('1. Anmeldung...');
  const loginData = await client.auth.login(EMAIL, PASSWORD);
  console.log(`   ✓ Angemeldet als: ${loginData.user.email} (${loginData.user.role})`);

  // 3. Systemstatus prüfen
  console.log('\n2. Systemstatus...');
  const health = await client.db.getHealth();
  console.log(`   ✓ Status: ${health.status}`);
  console.log(`   ✓ Uptime: ${Math.floor(health.uptime / 60)} Minuten`);

  // 4. Apps auflisten
  console.log('\n3. Apps auflisten...');
  const appsData = await client.apps.list();
  console.log(`   ✓ ${appsData.apps.length} Apps gefunden`);
  appsData.apps.forEach((app) => {
    console.log(`     - ${app.display_name} (${app.name}) [${app.is_active ? 'aktiv' : 'inaktiv'}]`);
  });

  // 5. Neue App erstellen (falls keine vorhanden)
  if (appsData.apps.length === 0) {
    console.log('\n4. Erstelle Demo-App...');
    const newApp = await client.apps.create({
      name: 'demo-app',
      displayName: 'Demo Anwendung',
      description: 'Eine Beispiel-App zum Testen',
    });
    console.log(`   ✓ App erstellt: ${newApp.app.display_name}`);
    console.log(`   ✓ API-Key: ${newApp.app.api_key}`);
    console.log(`   ✓ Schema: ${newApp.app.schema_name}`);
    console.log(`   ✓ Bucket: ${newApp.app.bucket_name}`);
  }

  // 6. WebSocket-Verbindung
  console.log('\n5. WebSocket-Verbindung...');
  try {
    await client.realtime.connect();
    console.log('   ✓ Verbunden');

    // Channel abonnieren
    const unsubscribe = client.realtime.subscribe('test:channel', (data) => {
      console.log(`   ← Empfangen: ${JSON.stringify(data)}`);
    });

    // Nachricht senden
    client.realtime.send('test:channel', {
      typ: 'begruessung',
      text: 'Hallo von der SDK-Demo!',
    });
    console.log('   → Nachricht gesendet');

    // Kurz warten und dann trennen
    await new Promise((r) => setTimeout(r, 2000));
    unsubscribe();
    client.realtime.disconnect();
    console.log('   ✓ Getrennt');
  } catch (err) {
    console.log(`   ✗ WebSocket-Fehler: ${err.message}`);
  }

  // 7. Abmelden
  console.log('\n6. Abmeldung...');
  await client.auth.logout();
  console.log('   ✓ Abgemeldet');

  console.log('\n═════════════════════════');
  console.log('Beispiel abgeschlossen!');
}

main().catch((err) => {
  console.error('Fehler:', err.message);
  process.exit(1);
});
