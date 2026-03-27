// PrivateFire – App Routes
// CRUD-Operationen für App-Verwaltung.

const { Router } = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth');
const appManager = require('../services/appManager');
const { sanitizeName } = require('../utils/helpers');

const router = Router();

// Alle Routes erfordern Admin-Rechte
router.use(authenticate, requireAdmin);

// GET /api/apps – Alle Apps auflisten
router.get('/', async (req, res, next) => {
  try {
    const apps = await appManager.listApps();
    res.json({ apps });
  } catch (err) {
    next(err);
  }
});

// GET /api/apps/:id – Einzelne App mit Statistik
router.get('/:id', async (req, res, next) => {
  try {
    const app = await appManager.getAppStats(req.params.id);
    if (!app) {
      return res.status(404).json({ error: 'App nicht gefunden.' });
    }
    res.json({ app });
  } catch (err) {
    next(err);
  }
});

// POST /api/apps – Neue App erstellen
router.post('/', async (req, res, next) => {
  try {
    const { name, displayName, description } = req.body;

    if (!name || !displayName) {
      return res.status(400).json({ error: 'Name und Anzeigename sind erforderlich.' });
    }

    const safeName = sanitizeName(name);
    if (safeName.length < 2) {
      return res.status(400).json({ error: 'Name muss mindestens 2 Zeichen haben.' });
    }

    const app = await appManager.createApp({
      name: safeName,
      displayName,
      description: description || '',
      createdBy: req.user.id,
    });

    res.status(201).json({
      message: `App "${displayName}" erstellt.`,
      app,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/apps/:id – App aktualisieren
router.put('/:id', async (req, res, next) => {
  try {
    const { displayName, description, isActive } = req.body;

    const app = await appManager.updateApp(req.params.id, {
      displayName,
      description,
      isActive,
    });

    if (!app) {
      return res.status(404).json({ error: 'App nicht gefunden.' });
    }

    res.json({
      message: 'App aktualisiert.',
      app,
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/apps/:id – App löschen
router.delete('/:id', async (req, res, next) => {
  try {
    const app = await appManager.deleteApp(req.params.id);
    if (!app) {
      return res.status(404).json({ error: 'App nicht gefunden.' });
    }

    res.json({
      message: `App "${app.display_name}" gelöscht.`,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/apps/:id/regenerate-key – API-Key erneuern
router.post('/:id/regenerate-key', async (req, res, next) => {
  try {
    const { v4: uuidv4 } = require('uuid');
    const newKey = `pfk_${uuidv4().replace(/-/g, '')}`;
    const db = require('../services/database');

    const result = await db.query(
      'UPDATE apps SET api_key = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [newKey, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'App nicht gefunden.' });
    }

    res.json({
      message: 'API-Key erneuert.',
      apiKey: newKey,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
