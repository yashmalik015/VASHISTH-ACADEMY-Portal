import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import api, { getAuthToken, setAuthToken, setCsrfToken } from '../services/api';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);
  const socketRef = useRef(null);
  const toast = useToast();

  const applyPayload = useCallback((data) => {
    if (data?.csrfToken) setCsrfToken(data.csrfToken);
    setUser(data?.user || null);
    setProfile(data?.profile || null);
    setUnreadNotifications(data?.unreadNotifications || 0);
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      applyPayload(data);
      return data.user;
    } catch {
      setUser(null);
      setProfile(null);
      setUnreadNotifications(0);
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyPayload]);

  useEffect(() => {
    refreshMe();
    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        refreshMe();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [refreshMe]);

  useEffect(() => {
    if (!user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return;
    }

    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const configuredSocketUrl = import.meta.env.VITE_SOCKET_URL || '';
    const isVercelServerlessBackend = configuredSocketUrl.includes('.vercel.app');

    // Vercel serverless functions do not support persistent Socket.IO WebSockets; use focus/visibility sync there
    if ((!configuredSocketUrl && !isLocalHost) || isVercelServerlessBackend) {
      return undefined;
    }

    const socketUrl = configuredSocketUrl || '/';
    const token = getAuthToken();
    const socket = io(socketUrl, {
      withCredentials: true,
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('notification:new', (notif) => {
      setUnreadNotifications((prev) => prev + 1);
      toast.info(`${notif.title}: ${notif.message}`);
    });

    socket.on('portal:refresh', (payload) => {
      refreshMe();
      window.dispatchEvent(new CustomEvent('portal:refresh', { detail: payload }));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user?._id, refreshMe]);

  const login = async (email, password, mfa = {}) => {
    const payload = { email, password };
    if (mfa?.totpCode) payload.totpCode = mfa.totpCode;
    if (mfa?.recoveryCode) payload.recoveryCode = mfa.recoveryCode;
    const { data } = await api.post('/auth/login', payload);
    applyPayload(data);
    return data.user;
  };

  const register = async (form) => {
    const { data } = await api.post('/auth/register', form);
    applyPayload(data);
    return data.user;
  };

  const googleLogin = async (credential, classSelection = null) => {
    const payload = { credential };
    if (classSelection) {
      if (/^[0-9a-fA-F]{24}$/.test(String(classSelection))) {
        payload.classId = classSelection;
      } else if (/^\d+$/.test(String(classSelection))) {
        payload.classNumber = Number(classSelection);
      }
    }
    const { data } = await api.post('/auth/google', payload);
    applyPayload(data);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setAuthToken('');
      setCsrfToken('');
      setUser(null);
      setProfile(null);
      setUnreadNotifications(0);
    }
  };

  const changePassword = async (currentPassword, newPassword) => {
    const { data } = await api.post('/auth/change-password', { currentPassword, newPassword });
    setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
    return data;
  };

  const completeOnboarding = async (form) => {
    const { data } = await api.post('/auth/complete-onboarding', form);
    applyPayload(data);
    return data.user;
  };

  const decrementUnread = useCallback((count = 1) => {
    setUnreadNotifications((prev) => Math.max(0, prev - count));
  }, []);

  const clearUnread = useCallback(() => {
    setUnreadNotifications(0);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        unreadNotifications,
        loading,
        login,
        register,
        googleLogin,
        logout,
        refreshMe,
        changePassword,
        completeOnboarding,
        decrementUnread,
        clearUnread,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
