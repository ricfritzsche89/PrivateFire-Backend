// PrivateFire – Auth Middleware
// JWT-Verifizierung und Rollenprüfung.

const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../services/database');

/**
 * JWT-Token prüfen – blockiert unautorisierte Anfragen
 */
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Kein Authentifizierungstoken angegeben.' });
  }

  const token = authHeader.substring(7);

  try {
    const decoded = jwt.verify(token, config.jwt.secret);
    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token abgelaufen.' });
    }
    return res.status(401).json({ error: 'Ungültiger Token.' });
  }
}

/**
 * Admin-Rolle prüfen
 */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Nur Administratoren haben Zugriff.' });
  }
  next();
}

/**
 * API-Key Authentifizierung (für SDK-Zugriff)
 */
async function authenticateApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key'];

  if (!apiKey) {
    return res.status(401).json({ error: 'Kein API-Key angegeben.' });
  }

  try {
    const result = await db.query(
      'SELECT * FROM apps WHERE api_key = $1 AND is_active = true',
      [apiKey]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Ungültiger oder deaktivierter API-Key.' });
    }

    req.app = result.rows[0];
    next();
  } catch (err) {
    return res.status(500).json({ error: 'Fehler bei der API-Key Prüfung.' });
  }
}

/**
 * Optionale Authentifizierung – setzt req.user falls Token vorhanden
 */
function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const token = authHeader.substring(7);
      req.user = jwt.verify(token, config.jwt.secret);
    } catch (err) {
      // Token ungültig – weitermachen ohne User
    }
  }

  next();
}

module.exports = {
  authenticate,
  requireAdmin,
  authenticateApiKey,
  optionalAuth,
};
