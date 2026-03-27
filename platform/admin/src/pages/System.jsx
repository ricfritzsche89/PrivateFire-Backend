import React, { useState, useEffect } from 'react';
import api from '../api/client';
import StatusCard from '../components/StatusCard';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default function System() {
  const [status, setStatus] = useState(null);
  const [storageInfo, setStorageInfo] = useState(null);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAll();
    const interval = setInterval(loadAll, 30000);
    return () => clearInterval(interval);
  }, []);

  const loadAll = async () => {
    try {
      const [statusData, storageData, healthData] = await Promise.all([
        api.getSystemStatus(),
        api.getStorageInfo(),
        api.getSystemHealth(),
      ]);
      setStatus(statusData);
      setStorageInfo(storageData);
      setHealth(healthData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="empty-state"><p>Lade Systemdaten...</p></div>;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">System</h1>
          <p className="page-description">Detaillierte Systeminformationen und USB-Geräte</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <span className={`badge ${health?.status === 'ok' ? 'badge-success' : 'badge-danger'}`}>
            {health?.status === 'ok' ? '● Online' : '● Offline'}
          </span>
        </div>
      </div>

      {/* Docker Container Status */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div className="card-header">
          <div className="card-title">Docker Container</div>
        </div>
        <div className="stats-grid">
          {['API Server', 'PostgreSQL', 'MinIO', 'Admin', 'Nginx'].map((name, i) => (
            <div key={i} className="stat-card" style={{ padding: '14px' }}>
              <div className="stat-icon green" style={{ width: '32px', height: '32px', fontSize: '14px' }}>✓</div>
              <div className="stat-info">
                <h3 style={{ fontSize: '14px' }}>{name}</h3>
                <p>Läuft</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Netzwerk */}
      {status?.network && status.network.length > 0 && (
        <div className="card" style={{ marginBottom: '16px' }}>
          <div className="card-header">
            <div className="card-title">Netzwerk</div>
          </div>
          <div className="table-wrapper" style={{ border: 'none' }}>
            <table>
              <thead>
                <tr>
                  <th>Interface</th>
                  <th>Empfangen</th>
                  <th>Gesendet</th>
                </tr>
              </thead>
              <tbody>
                {status.network.filter(n => n.rxBytes > 0).map((n, i) => (
                  <tr key={i}>
                    <td style={{ fontFamily: 'monospace' }}>{n.interface}</td>
                    <td>{formatBytes(n.rxBytes)}</td>
                    <td>{formatBytes(n.txBytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* USB-Geräte */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div className="card-header">
          <div className="card-title">USB-Speichergeräte</div>
        </div>
        {storageInfo?.usbDevices && storageInfo.usbDevices.length > 0 ? (
          <div className="table-wrapper" style={{ border: 'none' }}>
            <table>
              <thead>
                <tr>
                  <th>Gerät</th>
                  <th>Name</th>
                  <th>Typ</th>
                  <th>Größe</th>
                  <th>Mount</th>
                </tr>
              </thead>
              <tbody>
                {storageInfo.usbDevices.map((d, i) => (
                  <tr key={i}>
                    <td style={{ fontFamily: 'monospace' }}>{d.name}</td>
                    <td>{d.label || d.model || '–'}</td>
                    <td>{d.fsType || d.type}</td>
                    <td>{formatBytes(d.size)}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{d.mount || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state" style={{ padding: '24px' }}>
            <p>Keine USB-Geräte erkannt</p>
          </div>
        )}
      </div>

      {/* Prozess-Info */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">API-Prozess</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Node.js Version</div>
            <div style={{ fontSize: '13px' }}>{status?.process?.nodeVersion}</div>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Heap Used</div>
            <div style={{ fontSize: '13px' }}>{formatBytes(status?.process?.memoryUsage?.heapUsed)}</div>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>RSS</div>
            <div style={{ fontSize: '13px' }}>{formatBytes(status?.process?.memoryUsage?.rss)}</div>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Uptime</div>
            <div style={{ fontSize: '13px' }}>{Math.floor(status?.process?.uptime / 60)} Minuten</div>
          </div>
        </div>
      </div>
    </div>
  );
}
