// PrivateFire – Hilfsfunktionen

const crypto = require('crypto');

/**
 * Zufälligen String generieren
 */
function generateRandomString(length = 32) {
  return crypto.randomBytes(length).toString('hex').substring(0, length);
}

/**
 * Byte-Größe menschenlesbar formatieren
 */
function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(decimals))} ${sizes[i]}`;
}

/**
 * Name für Schema/Bucket bereinigen
 */
function sanitizeName(name) {
  return name
    .toLowerCase()
    .replace(/[äöü]/g, (match) => ({ ä: 'ae', ö: 'oe', ü: 'ue' })[match])
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Seitenweise Abfrage-Parameter extrahieren
 */
function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

module.exports = {
  generateRandomString,
  formatBytes,
  sanitizeName,
  parsePagination,
};
