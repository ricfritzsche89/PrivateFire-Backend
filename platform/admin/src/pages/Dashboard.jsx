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

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}T ${h}Std ${m}Min`;
  if (h > 0) return `${h}Std ${m}Min`;
  return `${m}Min`;
}

export default function Dashboard() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadStatus();
    const interval = setInterval(loadStatus, 15000);
    return () => clearInterval(interval);
  }, []);

  const loadStatus = async () => {
    try {
      const data = await api.getSystemStatus();
      setStatus(data);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="empty-state"><p>Lade Systemstatus...</p></div>;
  }

  if (error) {
    return <div className="empty-state"><p style={{ color: 'var(--danger)' }}>{error}</p></div>;
  }

  const memPercent = status?.memory ? ((status.memory.used / status.memory.total) * 100).toFixed(1) : 0;
  const cpuColor = parseFloat(status?.cpu?.usage) > 80 ? 'red' : parseFloat(status?.cpu?.usage) > 50 ? 'orange' : 'green';
  const memColor = parseFloat(memPercent) > 80 ? 'red' : parseFloat(memPercent) > 60 ? 'orange' : 'green';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-description">Übersicht über dein PrivateFire System</p>
        </div>
      </div>

      {/* Statistik-Karten */}
      <div className="stats-grid">
        <StatusCard
          icon="📦"
          label="Apps"
          value={status?.counts?.apps || 0}
          color="blue"
        />
        <StatusCard
          icon="👤"
          label="Benutzer"
          value={status?.counts?.users || 0}
          color="cyan"
        />
        <StatusCard
          icon="🔌"
          label="WebSocket"
          value={status?.websocket?.connections || 0}
          color="green"
          subtitle={`${status?.websocket?.channels || 0} Kanäle`}
        />
        <StatusCard
          icon="⏱️"
          label="Uptime"
          value={formatUptime(status?.system?.uptime || 0)}
          color="blue"
        />
      </div>

      {/* System-Info */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">CPU-Auslastung</div>
              <div className="card-subtitle">{status?.cpu?.cores || 0} Kerne</div>
            </div>
            <span style={{ fontSize: '20px', fontWeight: 700, color: `var(--${cpuColor === 'green' ? 'success' : cpuColor === 'orange' ? 'warning' : 'danger'})` }}>
              {status?.cpu?.usage || 0}%
            </span>
          </div>
          <div className="progress-bar">
            <div className={`progress-bar-fill ${cpuColor}`} style={{ width: `${status?.cpu?.usage || 0}%` }} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Arbeitsspeicher</div>
              <div className="card-subtitle">
                {formatBytes(status?.memory?.used)} / {formatBytes(status?.memory?.total)}
              </div>
            </div>
            <span style={{ fontSize: '20px', fontWeight: 700, color: `var(--${memColor === 'green' ? 'success' : memColor === 'orange' ? 'warning' : 'danger'})` }}>
              {memPercent}%
            </span>
          </div>
          <div className="progress-bar">
            <div className={`progress-bar-fill ${memColor}`} style={{ width: `${memPercent}%` }} />
          </div>
        </div>
      </div>

      {/* Festplatten */}
      {status?.disk && status.disk.length > 0 && (
        <div className="card" style={{ marginTop: '16px' }}>
          <div className="card-header">
            <div className="card-title">Festplatten</div>
          </div>
          <div className="table-wrapper" style={{ border: 'none' }}>
            <table>
              <thead>
                <tr>
                  <th>Mount</th>
                  <th>Typ</th>
                  <th>Gesamt</th>
                  <th>Belegt</th>
                  <th>Verfügbar</th>
                  <th>Nutzung</th>
                </tr>
              </thead>
              <tbody>
                {status.disk.map((d, i) => (
                  <tr key={i}>
                    <td style={{ fontFamily: 'monospace' }}>{d.mount}</td>
                    <td>{d.type}</td>
                    <td>{formatBytes(d.size)}</td>
                    <td>{formatBytes(d.used)}</td>
                    <td>{formatBytes(d.available)}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div className="progress-bar" style={{ width: '80px' }}>
                          <div
                            className={`progress-bar-fill ${parseFloat(d.usagePercent) > 90 ? 'red' : parseFloat(d.usagePercent) > 70 ? 'orange' : 'green'}`}
                            style={{ width: `${d.usagePercent}%` }}
                          />
                        </div>
                        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{d.usagePercent}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* System-Info */}
      <div className="card" style={{ marginTop: '16px' }}>
        <div className="card-header">
          <div className="card-title">Systeminformationen</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Hostname</div>
            <div style={{ fontSize: '13px' }}>{status?.system?.hostname}</div>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Betriebssystem</div>
            <div style={{ fontSize: '13px' }}>{status?.system?.distro}</div>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Architektur</div>
            <div style={{ fontSize: '13px' }}>{status?.system?.arch}</div>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Node.js</div>
            <div style={{ fontSize: '13px' }}>{status?.process?.nodeVersion}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
