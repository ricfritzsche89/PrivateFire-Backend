// PrivateFire – Data Routes
// CRUD-Operationen für generische JSON-Daten in App-Schemas.

const { Router } = require('express');
const db = require('../services/database');
const appManager = require('../services/appManager');

const router = Router();

/**
 * Middleware: Löst den API-Key auf und setzt Schema/App.
 */
async function authenticateApp(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey) {
    return res.status(401).json({ error: 'API-Key fehlt (Header X-API-Key).' });
  }

  try {
    const app = await appManager.getAppByApiKey(apiKey);
    if (!app) {
      return res.status(401).json({ error: 'Ungültiger API-Key.' });
    }
    if (!app.is_active) {
      return res.status(403).json({ error: 'App ist deaktiviert.' });
    }

    req.pfApp = app;
    req.schemaName = app.schema_name;
    next();
  } catch (err) {
    next(err);
  }
}

router.use(authenticateApp);

// Hilfsfunktion für JSONB Filtering
function buildWhereClause(query, params, startIndex) {
  let whereStr = '';
  // Beispiel ?eq=name:Brot&eq=is_checked:false
  const addCond = (field, operator, value, cast = '') => {
    whereStr += ` AND (document->>'${field}')${cast} ${operator} $${startIndex++}`;
    params.push(value);
  };

  ['eq', 'neq', 'ilike', 'gt', 'lt'].forEach(op => {
    if (query[op]) {
      const conditionStrings = Array.isArray(query[op]) ? query[op] : [query[op]];
      conditionStrings.forEach(cond => {
        const [field, val] = cond.split(':', 2);
        if (field && val !== undefined) {
          if (op === 'eq') addCond(field, '=', val);
          else if (op === 'neq') addCond(field, '!=', val);
          else if (op === 'ilike') addCond(field, 'ILIKE', val);
          else if (op === 'gt') addCond(field, '>', val, '::numeric');
          else if (op === 'lt') addCond(field, '<', val, '::numeric');
        }
      });
    }
  });

  return { whereStr, params, nextIndex: startIndex };
}

// GET /api/data/:appName/:collection
// Dokumente abrufen
router.get('/:appName/:collection', async (req, res, next) => {
  try {
    const { collection } = req.params;
    const { query } = req;
    
    let sql = `SELECT id, document, created_at, updated_at FROM "${req.schemaName}".data WHERE collection = $1`;
    let { whereStr, params, nextIndex } = buildWhereClause(query, [collection], 2);
    sql += whereStr;

    if (query.order) {
      const [field, dir] = query.order.split(':');
      const sortDir = (dir && dir.toLowerCase() === 'desc') ? 'DESC' : 'ASC';
      sql += ` ORDER BY (document->>'${field}') ${sortDir}`;
    } else {
      sql += ` ORDER BY created_at ASC`;
    }

    if (query.limit) {
      sql += ` LIMIT $${nextIndex++}`;
      params.push(parseInt(query.limit, 10));
    }

    const result = await db.query(sql, params);
    
    // Flatten result (merge ID with document data)
    const data = result.rows.map(row => ({
      _id: row.id,
      created_at: row.created_at,
      updated_at: row.updated_at,
      ...row.document
    }));

    res.json({ data });
  } catch (err) {
    next(err);
  }
});

// POST /api/data/:appName/:collection
// Neues Dokument einfügen
router.post('/:appName/:collection', async (req, res, next) => {
  try {
    const { collection } = req.params;
    const document = req.body;
    
    if (!document || typeof document !== 'object') {
      return res.status(400).json({ error: 'Ungültiges Dokument-Format. Muss JSON-Objekt sein.' });
    }

    // Falls ein Array geschickt wird, bulk insert
    const docsToInsert = Array.isArray(document) ? document : [document];
    const results = [];

    for (const doc of docsToInsert) {
      const result = await db.query(
        `INSERT INTO "${req.schemaName}".data (collection, document) VALUES ($1, $2::jsonb) RETURNING id, document, created_at, updated_at`,
        [collection, JSON.stringify(doc)]
      );
      const row = result.rows[0];
      results.push({ _id: row.id, created_at: row.created_at, ...row.document });
    }

    res.status(201).json({ data: Array.isArray(document) ? results : results[0] });
  } catch (err) {
    next(err);
  }
});

// PUT /api/data/:appName/:collection/:id
// Dokument aktualisieren (komplett oder partiell durch jsonb_set)
router.put('/:appName/:collection/:id', async (req, res, next) => {
  try {
    const { collection, id } = req.params;
    const updates = req.body;

    const currentRes = await db.query(
      `SELECT document FROM "${req.schemaName}".data WHERE id = $1 AND collection = $2`,
      [id, collection]
    );

    if (currentRes.rows.length === 0) {
      return res.status(404).json({ error: 'Dokument nicht gefunden.' });
    }

    // Merge old document with new updates
    const mergedObj = { ...currentRes.rows[0].document, ...updates };

    const updateRes = await db.query(
      `UPDATE "${req.schemaName}".data SET document = $1::jsonb, updated_at = NOW() WHERE id = $2 AND collection = $3 RETURNING id, document, updated_at`,
      [JSON.stringify(mergedObj), id, collection]
    );

    const row = updateRes.rows[0];
    res.json({ data: { _id: row.id, updated_at: row.updated_at, ...row.document } });
  } catch (err) {
    next(err);
  }
});

// PUT (Bulk / Query-based) 
// Umschreibung vieler Dokumente anhand eines Filters! Wichtig für "amount: x update where name = Y" in Supabase!
router.put('/:appName/:collection', async (req, res, next) => {
  try {
    const { collection } = req.params;
    const updates = req.body;
    const { query } = req;
    
    // Wir erfordern mindestens einen Filter für Bulk-Updates
    let { whereStr, params, nextIndex } = buildWhereClause(query, [collection], 2);
    if (!whereStr) return res.status(400).json({ error: 'Filter erforderlich für bulk update.' });

    // In Postgres JSONB the simplest way to update multiple properties is concatenating objects
    // data.document = data.document || updateJson
    const sql = `UPDATE "${req.schemaName}".data SET document = document || $${nextIndex++}::jsonb, updated_at = NOW() WHERE collection = $1 ${whereStr} RETURNING id, document, updated_at`;
    params.push(JSON.stringify(updates));

    const result = await db.query(sql, params);
    
    const data = result.rows.map(row => ({
      _id: row.id,
      updated_at: row.updated_at,
      ...row.document
    }));

    res.json({ data });
  } catch (err) {
    next(err);
  }
});


// DELETE /api/data/:appName/:collection/:id
// Einzelnes Dokument löschen
router.delete('/:appName/:collection/:id', async (req, res, next) => {
  try {
    const { collection, id } = req.params;
    const result = await db.query(
      `DELETE FROM "${req.schemaName}".data WHERE id = $1 AND collection = $2 RETURNING id`,
      [id, collection]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Dokument nicht gefunden.' });
    }

    res.json({ message: 'Löschen erfolgreich', data: { _id: id } });
  } catch (err) {
    next(err);
  }
});

// DELETE (Bulk / Query-based)
router.delete('/:appName/:collection', async (req, res, next) => {
  try {
    const { collection } = req.params;
    const { query } = req;
    
    let { whereStr, params } = buildWhereClause(query, [collection], 2);
    
    const result = await db.query(
      `DELETE FROM "${req.schemaName}".data WHERE collection = $1 ${whereStr} RETURNING id`,
      params
    );

    res.json({ message: 'Löschen erfolgreich', count: result.rowCount });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
