import { useState, useEffect, useCallback } from 'react';
import { authApi } from '../api';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Kiểm tra xem user đã đăng nhập chưa (qua cookie)
  const checkAuth = useCallback(async () => {
    try {
      const res = await authApi.getProfile();
      setUser(res.data);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    authApi
      .getProfile()
      .then((res) => {
        if (active) setUser(res.data);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password) => {
    const res = await authApi.signIn({ email, password });
    // Sau khi sign-in, cookie đã được set tự động.
    // Fetch profile để lấy thông tin user
    await checkAuth();
    return res.data;
  };

  const logout = async () => {
    try {
      await authApi.signOut();
    } catch {
      // ignore error
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, checkAuth }}>
      {children}
    </AuthContext.Provider>
  );
}
