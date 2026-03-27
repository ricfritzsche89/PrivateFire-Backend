// PrivateFire Admin – API Client

const BASE_URL = '/api';

class ApiClient {
  constructor() {
    this.token = localStorage.getItem('pf_token') || null;
  }

  setToken(token) {
    this.token = token;
    if (token) {
      localStorage.setItem('pf_token', token);
    } else {
      localStorage.removeItem('pf_token');
    }
  }

  getToken() {
    return this.token;
  }

  async request(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const response = await fetch(`${BASE_URL}${path}`, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      this.setToken(null);
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
      throw new Error('Zugangsdaten ungültig oder Sitzung abgelaufen.');
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Ein Fehler ist aufgetreten.');
    }

    return data;
  }

  // Auth
  async login(email, password) {
    const data = await this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    this.setToken(data.accessToken);
    localStorage.setItem('pf_refresh', data.refreshToken);
    localStorage.setItem('pf_user', JSON.stringify(data.user));
    return data;
  }

  async logout() {
    const refreshToken = localStorage.getItem('pf_refresh');
    try {
      await this.request('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch (e) { /* ignore */ }
    this.setToken(null);
    localStorage.removeItem('pf_refresh');
    localStorage.removeItem('pf_user');
  }

  getUser() {
    try {
      return JSON.parse(localStorage.getItem('pf_user'));
    } catch {
      return null;
    }
  }

  async getMe() {
    return this.request('/auth/me');
  }

  // Apps
  async getApps() { return this.request('/apps'); }
  async getApp(id) { return this.request(`/apps/${id}`); }
  async createApp(data) {
    return this.request('/apps', { method: 'POST', body: JSON.stringify(data) });
  }
  async updateApp(id, data) {
    return this.request(`/apps/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  async deleteApp(id) {
    return this.request(`/apps/${id}`, { method: 'DELETE' });
  }
  async regenerateApiKey(id) {
    return this.request(`/apps/${id}/regenerate-key`, { method: 'POST' });
  }

  // Users
  async getUsers(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/users${qs ? `?${qs}` : ''}`);
  }
  async getUser(id) { return this.request(`/users/${id}`); }
  async createUser(data) {
    return this.request('/auth/register', { method: 'POST', body: JSON.stringify(data) });
  }
  async updateUser(id, data) {
    return this.request(`/users/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  async deleteUser(id) {
    return this.request(`/users/${id}`, { method: 'DELETE' });
  }

  // Storage
  async getFiles(appName, prefix = '') {
    return this.request(`/storage/${appName}/files?prefix=${prefix}`);
  }
  async deleteFile(appName, key) {
    return this.request(`/storage/${appName}/${key}`, { method: 'DELETE' });
  }
  async getStorageStats(appName) {
    return this.request(`/storage/${appName}/stats`);
  }

  // System
  async getSystemStatus() { return this.request('/system/status'); }
  async getSystemHealth() { return this.request('/system/health'); }
  async getStorageInfo() { return this.request('/system/storage'); }

  // File upload (multipart)
  async uploadFile(appName, file, prefix = '') {
    const formData = new FormData();
    formData.append('file', file);
    if (prefix) formData.append('prefix', prefix);

    const headers = {};
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;

    const response = await fetch(`${BASE_URL}/storage/${appName}/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Upload fehlgeschlagen.');
    return data;
  }
}

export const api = new ApiClient();
export default api;
