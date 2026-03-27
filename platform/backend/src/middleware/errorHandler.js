// PrivateFire – Fehlerbehandlung
// Zentraler Error Handler für die API.

function errorHandler(err, req, res, _next) {
  console.error(`[ERROR] ${req.method} ${req.path}:`, err.message);

  if (err.code === '23505') {
    // PostgreSQL Unique Constraint Violation
    return res.status(409).json({
      error: 'Datensatz existiert bereits.',
      detail: err.detail,
    });
  }

  if (err.code === '23503') {
    // PostgreSQL Foreign Key Violation
    return res.status(400).json({
      error: 'Referenzierter Datensatz nicht gefunden.',
      detail: err.detail,
    });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Ungültiges JSON im Request-Body.',
    });
  }

  const statusCode = err.statusCode || 500;
  const message = statusCode === 500
    ? 'Interner Serverfehler.'
    : err.message;

  res.status(statusCode).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

module.exports = errorHandler;
