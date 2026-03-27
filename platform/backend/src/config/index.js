// PrivateFire – Konfiguration
// Lädt alle Umgebungsvariablen und stellt Standardwerte bereit.

const config = {
  env: process.env.NODE_ENV || 'development',
  name: process.env.PLATFORM_NAME || 'PrivateFire',
  port: parseInt(process.env.PLATFORM_PORT, 10) || 3000,

  postgres: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT, 10) || 5432,
    database: process.env.POSTGRES_DB || 'privatefire',
    user: process.env.POSTGRES_USER || 'privatefire',
    password: process.env.POSTGRES_PASSWORD || 'password',
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'dev-secret-change-me',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  minio: {
    endPoint: process.env.MINIO_ENDPOINT || 'localhost',
    port: parseInt(process.env.MINIO_PORT, 10) || 9000,
    accessKey: process.env.MINIO_ROOT_USER || 'privatefire',
    secretKey: process.env.MINIO_ROOT_PASSWORD || 'password',
    useSSL: process.env.MINIO_USE_SSL === 'true',
  },

  admin: {
    email: process.env.ADMIN_EMAIL || 'admin@privatefire.local',
    password: process.env.ADMIN_PASSWORD || 'admin',
  },
};

module.exports = config;
