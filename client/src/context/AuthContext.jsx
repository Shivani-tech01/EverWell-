import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getStoredToken, setStoredToken, setUnauthorizedHandler } from '../services/api.js';

const AuthContext = createContext(null);

export function getHomePathForRole(role) {
  switch (role) {
    case 'PATIENT':
      return '/patient';
    case 'DOCTOR':
      return '/doctor';
    case 'HOSPITAL_ADMIN':
      return '/hospital';
    case 'SUPERADMIN':
      return '/superadmin';
    default:
      return '/';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [contextData, setContextData] = useState({});
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [integrations, setIntegrations] = useState(null);
  const [integrationsLoading, setIntegrationsLoading] = useState(true);
  const [integrationsError, setIntegrationsError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadHealth = useCallback(async () => {
    setIntegrationsLoading(true);
    setIntegrationsError('');
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const h = await api.health();
        const nextIntegrations = h?.integrations || null;
        if (
          !nextIntegrations ||
          (nextIntegrations.mode !== 'DEMO_MODE' && nextIntegrations.mode !== 'LIVE_SUPABASE')
        ) {
          setIntegrations(null);
          setIntegrationsError('Backend health endpoint did not return a valid environment mode.');
        } else {
          setIntegrations(nextIntegrations);
        }
        setIntegrationsLoading(false);
        return;
      } catch (err) {
        const transient = !err?.status || err.status === 502 || err.status === 503 || err.status === 504;
        if (attempt < maxAttempts && transient) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          continue;
        }
        setIntegrations(null);
        setIntegrationsError(err?.message || 'Unable to reach the EVERWELL backend API.');
      }
    }
    setIntegrationsLoading(false);
  }, []);

  const integrationState = integrationsLoading
    ? 'LOADING'
    : integrations?.mode === 'DEMO_MODE'
      ? 'DEMO_MODE'
      : integrations?.mode === 'LIVE_SUPABASE'
        ? 'LIVE_SUPABASE'
        : 'BACKEND_UNAVAILABLE';

  const refreshMe = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setContextData({});
      setLoading(false);
      return null;
    }
    try {
      const data = await api.me();
      setUser(data.user);
      setContextData(data.context || {});
      setUnreadNotifications(data.unreadNotifications || 0);
      return data.user;
    } catch {
      setStoredToken('');
      setUser(null);
      setContextData({});
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    setStoredToken('');
    setUser(null);
    setContextData({});
    setUnreadNotifications(0);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    loadHealth();
    refreshMe();
  }, [loadHealth, refreshMe]);

  const login = async (email, password) => {
    const res = await api.login({ email, password });
    setStoredToken(res.token);
    setUser(res.user);
    setContextData(res.context || {});
    api.me().then((me) => setUnreadNotifications(me.unreadNotifications || 0)).catch(() => {});
    return res.user;
  };

  const adminLogin = async (password) => {
    const res = await api.adminLogin({ password });
    setStoredToken(res.token);
    setUser(res.user);
    setContextData(res.context || {});
    setUnreadNotifications(0);
    return res.user;
  };

  const register = async (payload) => {
    const res = await api.register(payload);
    setStoredToken(res.token);
    setUser(res.user);
    setContextData(res.context || {});
    api.me().then((me) => setUnreadNotifications(me.unreadNotifications || 0)).catch(() => {});
    return { ...res.user, otpDispatch: res.otpDispatch || null };
  };

  const activateAccount = async (payload) => {
    const res = await api.activateAccount(payload);
    setStoredToken(res.token);
    setUser(res.user);
    setContextData(res.context || {});
    api.me().then((me) => setUnreadNotifications(me.unreadNotifications || 0)).catch(() => {});
    return res;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        contextData,
        unreadNotifications,
        integrations,
        integrationState,
        integrationsLoading,
        integrationsError,
        reloadHealth: loadHealth,
        loading,
        login,
        adminLogin,
        register,
        activateAccount,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
