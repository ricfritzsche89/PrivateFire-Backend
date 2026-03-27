// PrivateFire – Storage Routes
// Datei-Upload, Download und Verwaltung.

const { Router } = require('express');
const multer = require('multer');
const { authenticate, authenticateApiKey } = require('../middleware/auth');
const storageService = require('../services/storage');
const appManager = require('../services/appManager');

const router = Router();

// Multer für Datei-Uploads konfigurieren (max. 100 MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
});

/**
 * App-Bucket auflösen (per ID oder API-Key)
 */
async function resolveApp(req, res) {
  // API-Key-basierter Zugriff
  if (req.app) return req.app;

  // Admin-Zugriff per App-Name
  const appName = req.params.app;
  if (!appName) {
    res.status(400).json({ error: 'App-Name erforderlich.' });
    return null;
  }

  const db = require('../services/database');
  const result = await db.query('SELECT * FROM apps WHERE name = $1', [appName]);
  if (result.rows.length === 0) {
    res.status(404).json({ error: 'App nicht gefunden.' });
    return null;
  }

  return result.rows[0];
}

// POST /api/storage/:app/upload – Datei hochladen
router.post('/:app/upload', authenticate, upload.single('file'), async (req, res, next) => {
  try {
    const app = await resolveApp(req, res);
    if (!app) return;

    if (!req.file) {
      return res.status(400).json({ error: 'Keine Datei angegeben.' });
    }

    const prefix = req.body.prefix || '';
    const objectName = prefix
      ? `${prefix}/${req.file.originalname}`
      : req.file.originalname;

    const result = await storageService.uploadFile(
      app.bucket_name,
      objectName,
      req.file.buffer,
      req.file.size,
      { 'Content-Type': req.file.mimetype }
    );

    res.status(201).json({
      message: 'Datei hochgeladen.',
      file: {
        ...result,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/storage/:app/files – Dateien auflisten
router.get('/:app/files', authenticate, async (req, res, next) => {
  try {
    const app = await resolveApp(req, res);
    if (!app) return;

    const prefix = req.query.prefix || '';
    const files = await storageService.listFiles(app.bucket_name, prefix);

    res.json({
      files,
      count: files.length,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/storage/:app/download/:key(*) – Datei herunterladen
router.get('/:app/download/*', authenticate, async (req, res, next) => {
  try {
    const app = await resolveApp(req, res);
    if (!app) return;

    const objectKey = req.params[0];
    if (!objectKey) {
      return res.status(400).json({ error: 'Dateiname erforderlich.' });
    }

    const info = await storageService.getFileInfo(app.bucket_name, objectKey);
    const stream = await storageService.downloadFile(app.bucket_name, objectKey);

    res.setHeader('Content-Type', info.metaData?.['content-type'] || 'application/octet-stream');
    res.setHeader('Content-Length', info.size);
    res.setHeader('Content-Disposition', `attachment; filename="${objectKey.split('/').pop()}"`);

    stream.pipe(res);
  } catch (err) {
    if (err.code === 'NotFound' || err.code === 'NoSuchKey') {
      return res.status(404).json({ error: 'Datei nicht gefunden.' });
    }
    next(err);
  }
});

// GET /api/storage/:app/url/:key(*) – Presigned URL
router.get('/:app/url/*', authenticate, async (req, res, next) => {
  try {
    const app = await resolveApp(req, res);
    if (!app) return;

    const objectKey = req.params[0];
    const expiry = parseInt(req.query.expiry, 10) || 3600;
    const url = await storageService.getPresignedUrl(app.bucket_name, objectKey, expiry);

    res.json({ url, expiresIn: expiry });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/storage/:app/:key(*) – Datei löschen
router.delete('/:app/*', authenticate, async (req, res, next) => {
  try {
    const app = await resolveApp(req, res);
    if (!app) return;

    const objectKey = req.params[0];
    await storageService.deleteFile(app.bucket_name, objectKey);

    res.json({ message: 'Datei gelöscht.' });
  } catch (err) {
    next(err);
  }
});

// GET /api/storage/:app/stats – Storage-Statistik
router.get('/:app/stats', authenticate, async (req, res, next) => {
  try {
    const app = await resolveApp(req, res);
    if (!app) return;

    const stats = await storageService.getBucketStats(app.bucket_name);
    res.json({ stats });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
