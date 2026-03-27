import React, { useState, useEffect, useRef } from 'react';
import api from '../api/client';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default function Storage() {
  const [apps, setApps] = useState([]);
  const [selectedApp, setSelectedApp] = useState(null);
  const [files, setFiles] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => { loadApps(); }, []);

  useEffect(() => {
    if (selectedApp) {
      loadFiles(selectedApp);
      loadStats(selectedApp);
    }
  }, [selectedApp]);

  const loadApps = async () => {
    try {
      const data = await api.getApps();
      setApps(data.apps);
      if (data.apps.length > 0) setSelectedApp(data.apps[0].name);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadFiles = async (appName) => {
    try {
      const data = await api.getFiles(appName);
      setFiles(data.files);
    } catch (err) {
      setError(err.message);
    }
  };

  const loadStats = async (appName) => {
    try {
      const data = await api.getStorageStats(appName);
      setStats(data.stats);
    } catch (err) { /* ignore */ }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedApp) return;

    setUploading(true);
    setError('');
    try {
      await api.uploadFile(selectedApp, file);
      loadFiles(selectedApp);
      loadStats(selectedApp);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (key) => {
    if (!selectedApp || !confirm(`Datei "${key}" löschen?`)) return;
    try {
      await api.deleteFile(selectedApp, key);
      loadFiles(selectedApp);
      loadStats(selectedApp);
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return <div className="empty-state"><p>Lade Speicher...</p></div>;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Speicher</h1>
          <p className="page-description">Dateien verwalten – pro App isoliert in S3-Buckets</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <select
            className="form-select"
            style={{ width: 'auto' }}
            value={selectedApp || ''}
            onChange={(e) => setSelectedApp(e.target.value)}
          >
            {apps.map((a) => (
              <option key={a.name} value={a.name}>{a.display_name}</option>
            ))}
          </select>
          <input
            ref={fileInputRef}
            type="file"
            style={{ display: 'none' }}
            onChange={handleUpload}
          />
          <button
            className="btn btn-primary"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || !selectedApp}
          >
            {uploading ? '⏳ Lädt hoch...' : '⬆️ Hochladen'}
          </button>
        </div>
      </div>

      {error && <div className="login-error" style={{ marginBottom: '16px' }}>{error}</div>}

      {/* Statistik */}
      {stats && (
        <div className="stats-grid" style={{ marginBottom: '16px' }}>
          <div className="stat-card">
            <div className="stat-icon blue">📁</div>
            <div className="stat-info">
              <h3>{stats.fileCount}</h3>
              <p>Dateien</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon green">💾</div>
            <div className="stat-info">
              <h3>{stats.totalSizeMB} MB</h3>
              <p>Gesamtgröße</p>
            </div>
          </div>
        </div>
      )}

      {/* Dateiliste */}
      {(!selectedApp || apps.length === 0) ? (
        <div className="empty-state">
          <div className="icon">📦</div>
          <h3>Keine App ausgewählt</h3>
          <p>Erstelle zuerst eine App unter "Apps", um Dateien hochzuladen.</p>
        </div>
      ) : files.length === 0 ? (
        <div className="empty-state">
          <div className="icon">📂</div>
          <h3>Keine Dateien</h3>
          <p>Lade eine Datei hoch oder verwende das SDK.</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Dateiname</th>
                <th>Größe</th>
                <th>Geändert</th>
                <th>Aktionen</th>
              </tr>
            </thead>
            <tbody>
              {files.map((file) => (
                <tr key={file.key}>
                  <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{file.key}</td>
                  <td>{formatBytes(file.size)}</td>
                  <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {file.lastModified ? new Date(file.lastModified).toLocaleString('de-DE') : '–'}
                  </td>
                  <td>
                    <button className="btn btn-danger btn-sm" onClick={() => handleDelete(file.key)}>
                      🗑️
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
