// PrivateFire – Hauptserver
// Express API + WebSocket auf einem HTTP-Server.

const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const bcrypt = require('bcryptjs');

const config = require('./config');
const db = require('./services/database');
const wsService = require('./services/websocket');
const errorHandler = require('./middleware/errorHandler');

// Routes
const authRoutes = require('./routes/auth');
const appRoutes = require('./routes/apps');
const userRoutes = require('./routes/users');
const storageRoutes = require('./routes/storage');
const systemRoutes = require('./routes/system');
const dataRoutes = require('./routes/data');

async function start() {
  console.log('');
  console.log('  ╔═══════════════════════════════════╗');
  console.log('  ║        PrivateFire API             ║');
  console.log('  ║   Selbstgehostetes Backend-System  ║');
  console.log('  ╚═══════════════════════════════════╝');
  console.log('');

  // ── Express App ──────────────────────────────────
  const app = express();

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors());
  app.use(compression());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(morgan('short'));

  // ── Routes ───────────────────────────────────────
  app.use('/api/auth', authRoutes);
  app.use('/api/apps', appRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/storage', storageRoutes);
  app.use('/api/system', systemRoutes);
  app.use('/api/data', dataRoutes);

  // Root-Route
  app.get('/api', (req, res) => {
    res.json({
      name: config.name,
      version: '1.0.0',
      status: 'online',
      timestamp: new Date().toISOString(),
    });
  });

  // 404 Handler
  app.use('/api/*', (req, res) => {
    res.status(404).json({ error: 'Endpunkt nicht gefunden.' });
  });

  // Error Handler
  app.use(errorHandler);

  // ── HTTP + WebSocket Server ──────────────────────
  const server = http.createServer(app);
  wsService.initialize(server);

  // ── Datenbank initialisieren ─────────────────────
  await db.initializeDatabase();

  // ── Admin-Benutzer erstellen (falls nicht vorhanden) ──
  await createAdminUser();

  // ── Server starten ───────────────────────────────
  server.listen(config.port, '0.0.0.0', () => {
    console.log(`[Server] API läuft auf Port ${config.port}`);
    console.log(`[Server] Umgebung: ${config.env}`);
    console.log(`[Server] WebSocket: ws://0.0.0.0:${config.port}/ws`);
    console.log('');
  });

  // ── Graceful Shutdown ────────────────────────────
  const shutdown = async (signal) => {
    console.log(`\n[Server] ${signal} empfangen. Fahre herunter...`);
    server.close(async () => {
      await db.shutdown();
      console.log('[Server] Heruntergefahren.');
      process.exit(0);
    });

    // Timeout nach 10 Sekunden
    setTimeout(() => {
      console.error('[Server] Erzwungenes Herunterfahren.');
      process.exit(1);
    }, 10000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

/**
 * Admin-Benutzer beim ersten Start erstellen
 */
async function createAdminUser() {
  try {
    const result = await db.query(
      'SELECT id FROM users WHERE email = $1',
      [config.admin.email]
    );

    if (result.rows.length === 0) {
      const passwordHash = await bcrypt.hash(config.admin.password, 12);
      await db.query(
        `INSERT INTO users (email, password_hash, name, role)
         VALUES ($1, $2, $3, $4)`,
        [config.admin.email, passwordHash, 'Administrator', 'admin']
      );
      console.log(`[Server] Admin-Benutzer erstellt: ${config.admin.email}`);
    }
  } catch (err) {
    console.error('[Server] Fehler beim Erstellen des Admin-Benutzers:', err.message);
  }
}

// Start
start().catch((err) => {
  console.error('[Server] Kritischer Fehler beim Starten:', err);
  process.exit(1);
});
