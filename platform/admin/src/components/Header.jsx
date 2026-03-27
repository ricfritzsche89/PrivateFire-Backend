import React from 'react';
import { useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';

const pageTitles = {
  '/': 'Dashboard',
  '/apps': 'App-Verwaltung',
  '/users': 'Benutzerverwaltung',
  '/storage': 'Speicherverwaltung',
  '/system': 'Systemstatus',
};

export default function Header() {
  const location = useLocation();
  const { user, logout } = useAuth();

  const title = pageTitles[location.pathname] || 'PrivateFire';

  return (
    <header className="app-header">
      <h2 className="header-title">{title}</h2>
      <div className="header-actions">
        <div className="header-user">
          <span>{user?.name || user?.email}</span>
          <div className="header-avatar">
            {(user?.name || user?.email || 'A').charAt(0).toUpperCase()}
          </div>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={logout}>
          Abmelden
        </button>
      </div>
    </header>
  );
}
