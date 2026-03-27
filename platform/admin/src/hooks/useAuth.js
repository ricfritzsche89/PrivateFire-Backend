import { useState, useEffect, useCallback } from 'react';
import api from '../api/client';

export function useAuth() {
  const [user, setUser] = useState(api.getUser());
  const [loading, setLoading] = useState(false);

  const isAuthenticated = !!api.getToken();

  const login = useCallback(async (email, password) => {
    setLoading(true);
    try {
      const data = await api.login(email, password);
      setUser(data.user);
      return data;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
    window.location.href = '/login';
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api.getMe();
      setUser(data.user);
      localStorage.setItem('pf_user', JSON.stringify(data.user));
    } catch (err) {
      // Token ungültig
      setUser(null);
    }
  }, []);

  return { user, isAuthenticated, loading, login, logout, refreshUser };
}

export default useAuth;
