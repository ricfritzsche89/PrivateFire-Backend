// PrivateFire – Storage Service
// MinIO S3-kompatibles Storage mit Bucket-pro-App Isolation.

const Minio = require('minio');
const config = require('../config');

let client = null;

/**
 * MinIO-Client abrufen oder erstellen
 */
function getClient() {
  if (!client) {
    client = new Minio.Client({
      endPoint: config.minio.endPoint,
      port: config.minio.port,
      useSSL: config.minio.useSSL,
      accessKey: config.minio.accessKey,
      secretKey: config.minio.secretKey,
    });
  }
  return client;
}

/**
 * Bucket für eine App erstellen
 */
async function createBucket(bucketName) {
  const mc = getClient();
  const exists = await mc.bucketExists(bucketName);
  if (!exists) {
    await mc.makeBucket(bucketName, 'eu-west-1');
    console.log(`[Storage] Bucket "${bucketName}" erstellt.`);
  }
  return bucketName;
}

/**
 * Bucket löschen (inkl. aller Dateien)
 */
async function deleteBucket(bucketName) {
  const mc = getClient();
  const exists = await mc.bucketExists(bucketName);
  if (!exists) return;

  // Alle Objekte im Bucket löschen
  const objects = [];
  const stream = mc.listObjects(bucketName, '', true);
  
  await new Promise((resolve, reject) => {
    stream.on('data', (obj) => objects.push(obj.name));
    stream.on('error', reject);
    stream.on('end', resolve);
  });

  if (objects.length > 0) {
    await mc.removeObjects(bucketName, objects);
  }

  await mc.removeBucket(bucketName);
  console.log(`[Storage] Bucket "${bucketName}" gelöscht.`);
}

/**
 * Datei hochladen
 */
async function uploadFile(bucketName, objectName, stream, size, metaData = {}) {
  const mc = getClient();
  await mc.putObject(bucketName, objectName, stream, size, metaData);
  return {
    bucket: bucketName,
    key: objectName,
    size,
  };
}

/**
 * Datei herunterladen (gibt einen Stream zurück)
 */
async function downloadFile(bucketName, objectName) {
  const mc = getClient();
  return mc.getObject(bucketName, objectName);
}

/**
 * Datei-Informationen abrufen
 */
async function getFileInfo(bucketName, objectName) {
  const mc = getClient();
  return mc.statObject(bucketName, objectName);
}

/**
 * Dateien in einem Bucket auflisten
 */
async function listFiles(bucketName, prefix = '', recursive = true) {
  const mc = getClient();
  const files = [];

  const exists = await mc.bucketExists(bucketName);
  if (!exists) return files;

  const stream = mc.listObjects(bucketName, prefix, recursive);

  return new Promise((resolve, reject) => {
    stream.on('data', (obj) => {
      files.push({
        key: obj.name,
        size: obj.size,
        lastModified: obj.lastModified,
        etag: obj.etag,
      });
    });
    stream.on('error', reject);
    stream.on('end', () => resolve(files));
  });
}

/**
 * Datei löschen
 */
async function deleteFile(bucketName, objectName) {
  const mc = getClient();
  await mc.removeObject(bucketName, objectName);
}

/**
 * Presigned URL für temporären Zugriff generieren (1 Stunde)
 */
async function getPresignedUrl(bucketName, objectName, expiry = 3600) {
  const mc = getClient();
  return mc.presignedGetObject(bucketName, objectName, expiry);
}

/**
 * Storage-Statistik für einen Bucket
 */
async function getBucketStats(bucketName) {
  const files = await listFiles(bucketName);
  const totalSize = files.reduce((sum, f) => sum + (f.size || 0), 0);
  return {
    bucket: bucketName,
    fileCount: files.length,
    totalSize,
    totalSizeMB: (totalSize / 1024 / 1024).toFixed(2),
  };
}

module.exports = {
  getClient,
  createBucket,
  deleteBucket,
  uploadFile,
  downloadFile,
  getFileInfo,
  listFiles,
  deleteFile,
  getPresignedUrl,
  getBucketStats,
};
