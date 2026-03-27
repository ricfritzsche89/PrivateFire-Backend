import React, { useState, useEffect } from 'react';
import api from '../api/client';

export default function Apps() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editApp, setEditApp] = useState(null);
  const [form, setForm] = useState({ name: '', displayName: '', description: '' });
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  useEffect(() => { loadApps(); }, []);

  const loadApps = async () => {
    try {
      const data = await api.getApps();
      setApps(data.apps);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setEditApp(null);
    setForm({ name: '', displayName: '', description: '' });
    setShowModal(true);
  };

  const openEdit = (app) => {
    setEditApp(app);
    setForm({ name: app.name, displayName: app.display_name, description: app.description || '' });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editApp) {
        await api.updateApp(editApp.id, {
          displayName: form.displayName,
          description: form.description,
        });
      } else {
        await api.createApp(form);
      }
      setShowModal(false);
      loadApps();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (app) => {
    if (!confirm(`App "${app.display_name}" wirklich löschen? Schema und Bucket werden entfernt.`)) return;
    try {
      await api.deleteApp(app.id);
      loadApps();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRegenerateKey = async (app) => {
    if (!confirm('API-Key wirklich erneuern? Der alte Key wird ungültig.')) return;
    try {
      await api.regenerateApiKey(app.id);
      loadApps();
    } catch (err) {
      setError(err.message);
    }
  };

  const copyToClipboard = (text, id) => {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => {
        setCopied(id);
        setTimeout(() => setCopied(''), 2000);
      });
    } else {
      // Fallback für ungesicherte HTTP Verbindungen (lokale IP)
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.left = "-999999px";
      textArea.style.top = "-999999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        document.execCommand('copy');
        setCopied(id);
        setTimeout(() => setCopied(''), 2000);
      } catch (err) {
        console.error('Kopieren fehlgeschlagen', err);
        prompt('Bitte kopiere den Key manuell:', text);
      }
      textArea.remove();
    }
  };

  if (loading) {
    return <div className="empty-state"><p>Lade Apps...</p></div>;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Apps</h1>
          <p className="page-description">Verwalte deine Backend-Apps mit isolierten Schemas und Storage</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>+ Neue App</button>
      </div>

      {error && <div className="login-error" style={{ marginBottom: '16px' }}>{error}</div>}

      {apps.length === 0 ? (
        <div className="empty-state">
          <div className="icon">📦</div>
          <h3>Keine Apps vorhanden</h3>
          <p>Erstelle deine erste App, um ein eigenes Datenbank-Schema und Storage-Bucket zu erhalten.</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Anzeigename</th>
                <th>Status</th>
                <th>Schema</th>
                <th>API-Key</th>
                <th>Erstellt</th>
                <th>Aktionen</th>
              </tr>
            </thead>
            <tbody>
              {apps.map((app) => (
                <tr key={app.id}>
                  <td style={{ fontWeight: 600 }}>{app.name}</td>
                  <td>{app.display_name}</td>
                  <td>
                    <span className={`badge ${app.is_active ? 'badge-success' : 'badge-danger'}`}>
                      {app.is_active ? 'Aktiv' : 'Inaktiv'}
                    </span>
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{app.schema_name}</td>
                  <td>
                    <span
                      className="copy-value"
                      onClick={() => copyToClipboard(app.api_key, app.id)}
                      title="Klicken zum Kopieren"
                    >
                      {app.api_key?.substring(0, 16)}...
                      {copied === app.id ? ' ✓' : ' 📋'}
                    </span>
                  </td>
                  <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {new Date(app.created_at).toLocaleDateString('de-DE')}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => openEdit(app)}>✏️</button>
                      <button className="btn btn-secondary btn-sm" onClick={() => handleRegenerateKey(app)} title="API-Key erneuern">🔑</button>
                      <button className="btn btn-danger btn-sm" onClick={() => handleDelete(app)}>🗑️</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">{editApp ? 'App bearbeiten' : 'Neue App erstellen'}</div>
              <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>

            <form onSubmit={handleSubmit}>
              {!editApp && (
                <div className="form-group">
                  <label className="form-label">Technischer Name</label>
                  <input
                    className="form-input"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="meine-app"
                    required
                    pattern="[a-zA-Z0-9\-_]+"
                  />
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Anzeigename</label>
                <input
                  className="form-input"
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  placeholder="Meine App"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Beschreibung</label>
                <textarea
                  className="form-textarea"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Optional: Wofür ist diese App?"
                />
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Abbrechen
                </button>
                <button type="submit" className="btn btn-primary">
                  {editApp ? 'Speichern' : 'Erstellen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
