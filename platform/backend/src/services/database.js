// PrivateFire – Datenbankservice
// PostgreSQL-Pool mit Schema-Isolation pro App.

const { Pool } = require('pg');
const config = require('../config');

let pool = null;

/**
 * Pool-Instanz abrufen oder erstellen
 */
function getPool() {
  if (!pool) {
    pool = new Pool({
      host: config.postgres.host,
      port: config.postgres.port,
      database: config.postgres.database,
      user: config.postgres.user,
      password: config.postgres.password,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    pool.on('error', (err) => {
      console.error('[DB] Unerwarteter Pool-Fehler:', err.message);
    });
  }
  return pool;
}

/**
 * SQL-Query ausführen
 */
async function query(text, params) {
  const client = await getPool().connect();
  try {
    return await client.query(text, params);
  } finally {
    client.release();
  }
}

/**
 * Basis-Tabellen erstellen (System-Schema)
 */
async function initializeDatabase() {
  console.log('[DB] Initialisiere Datenbank...');

  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      name VARCHAR(255),
      role VARCHAR(20) DEFAULT 'user' CHECK (role IN ('admin', 'user')),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS apps (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(100) UNIQUE NOT NULL,
      display_name VARCHAR(255) NOT NULL,
      description TEXT,
      schema_name VARCHAR(100) UNIQUE NOT NULL,
      bucket_name VARCHAR(100) UNIQUE NOT NULL,
      api_key VARCHAR(255) UNIQUE NOT NULL,
      is_active BOOLEAN DEFAULT true,
      created_by UUID REFERENCES users(id),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      token VARCHAR(500) NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id);
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token ON refresh_tokens(token);
    CREATE INDEX IF NOT EXISTS idx_apps_api_key ON apps(api_key);
  `);

  console.log('[DB] Datenbank initialisiert.');
}

/**
 * Neues Schema für eine App erstellen
 */
async function createAppSchema(schemaName) {
  const safeName = schemaName.replace(/[^a-z0-9_]/g, '');
  await query(`CREATE SCHEMA IF NOT EXISTS "${safeName}"`);

  // Beispiel-Tabellen im App-Schema
  await query(`
    CREATE TABLE IF NOT EXISTS "${safeName}".data (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      collection VARCHAR(100) NOT NULL,
      document JSONB NOT NULL DEFAULT '{}',
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_${safeName}_data_collection 
      ON "${safeName}".data(collection);
  `);

  console.log(`[DB] Schema "${safeName}" erstellt.`);
}

/**
 * App-Schema löschen
 */
async function deleteAppSchema(schemaName) {
  const safeName = schemaName.replace(/[^a-z0-9_]/g, '');
  await query(`DROP SCHEMA IF EXISTS "${safeName}" CASCADE`);
  console.log(`[DB] Schema "${safeName}" gelöscht.`);
}

/**
 * Pool herunterfahren
 */
async function shutdown() {
  if (pool) {
    await pool.end();
    pool = null;
    console.log('[DB] Verbindungspool geschlossen.');
  }
}

module.exports = {
  query,
  getPool,
  initializeDatabase,
  createAppSchema,
  deleteAppSchema,
  shutdown,
};
