// PrivateFire – App Manager
// Verwaltet den Lifecycle von Apps (Schema + Bucket + API-Key).

const { v4: uuidv4 } = require('uuid');
const db = require('./database');
const storage = require('./storage');

/**
 * Neue App erstellen
 */
async function createApp({ name, displayName, description, createdBy }) {
  const schemaName = `app_${name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  const bucketName = `pf-${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  const apiKey = `pfk_${uuidv4().replace(/-/g, '')}`;

  // Datenbank-Schema erstellen
  await db.createAppSchema(schemaName);

  // Storage-Bucket erstellen
  await storage.createBucket(bucketName);

  // App in der Datenbank registrieren
  const result = await db.query(
    `INSERT INTO apps (name, display_name, description, schema_name, bucket_name, api_key, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [name, displayName, description, schemaName, bucketName, apiKey, createdBy]
  );

  console.log(`[AppManager] App "${displayName}" erstellt.`);
  return result.rows[0];
}

/**
 * App aktualisieren
 */
async function updateApp(id, { displayName, description, isActive }) {
  const fields = [];
  const values = [];
  let paramIndex = 1;

  if (displayName !== undefined) {
    fields.push(`display_name = $${paramIndex++}`);
    values.push(displayName);
  }
  if (description !== undefined) {
    fields.push(`description = $${paramIndex++}`);
    values.push(description);
  }
  if (isActive !== undefined) {
    fields.push(`is_active = $${paramIndex++}`);
    values.push(isActive);
  }

  if (fields.length === 0) return null;

  fields.push(`updated_at = NOW()`);
  values.push(id);

  const result = await db.query(
    `UPDATE apps SET ${fields.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
    values
  );

  return result.rows[0] || null;
}

/**
 * App löschen (inkl. Schema und Bucket)
 */
async function deleteApp(id) {
  const result = await db.query('SELECT * FROM apps WHERE id = $1', [id]);
  if (result.rows.length === 0) return null;

  const app = result.rows[0];

  // Schema löschen
  await db.deleteAppSchema(app.schema_name);

  // Bucket löschen
  await storage.deleteBucket(app.bucket_name);

  // Aus der Datenbank entfernen
  await db.query('DELETE FROM apps WHERE id = $1', [id]);

  console.log(`[AppManager] App "${app.display_name}" gelöscht.`);
  return app;
}

/**
 * App anhand ID finden
 */
async function getAppById(id) {
  const result = await db.query('SELECT * FROM apps WHERE id = $1', [id]);
  return result.rows[0] || null;
}

/**
 * App anhand API-Key finden
 */
async function getAppByApiKey(apiKey) {
  const result = await db.query('SELECT * FROM apps WHERE api_key = $1', [apiKey]);
  return result.rows[0] || null;
}

/**
 * Alle Apps auflisten
 */
async function listApps() {
  const result = await db.query('SELECT * FROM apps ORDER BY created_at DESC');
  return result.rows;
}

/**
 * App-Statistik abrufen
 */
async function getAppStats(id) {
  const app = await getAppById(id);
  if (!app) return null;

  const storageStats = await storage.getBucketStats(app.bucket_name);

  // Anzahl der Datensätze im Schema
  let dataCount = 0;
  try {
    const countResult = await db.query(
      `SELECT COUNT(*) as count FROM "${app.schema_name}".data`
    );
    dataCount = parseInt(countResult.rows[0].count, 10);
  } catch (err) {
    // Schema existiert möglicherweise noch nicht
  }

  return {
    ...app,
    storage: storageStats,
    dataCount,
  };
}

module.exports = {
  createApp,
  updateApp,
  deleteApp,
  getAppById,
  getAppByApiKey,
  listApps,
  getAppStats,
};
