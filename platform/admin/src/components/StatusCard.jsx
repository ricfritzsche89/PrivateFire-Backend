import React from 'react';

export default function StatusCard({ icon, label, value, color = 'blue', subtitle }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${color}`}>
        {icon}
      </div>
      <div className="stat-info">
        <h3>{value}</h3>
        <p>{label}</p>
        {subtitle && <p style={{ marginTop: '2px', fontSize: '11px' }}>{subtitle}</p>}
      </div>
    </div>
  );
}
