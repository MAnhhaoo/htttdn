import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../api/axiosClient';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('employee_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return null;
      }
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    localStorage.removeItem('employee_token');
    if (user) {
      localStorage.setItem('employee_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('employee_user');
    }
  }, [user]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener('miva:employee-unauthorized', handleUnauthorized);
    return () => window.removeEventListener('miva:employee-unauthorized', handleUnauthorized);
  }, []);

  // Verify httpOnly cookie session and fetch fresh profile on app start
  useEffect(() => {
    authApi
      .me()
      .then((profile) => {
        if (profile) {
          setUser(profile);
        }
      })
      .catch(() => {
        setUser(null);
      });
  }, []);

  const login = async (email, password) => {
    setIsLoading(true);
    try {
      await authApi.login(email, password);

      // Fetch fresh authenticated profile from DB via httpOnly cookie
      const profile = await authApi.me();
      setUser(profile);
      setIsLoading(false);
      return { success: true, user: profile };
    } catch (err) {
      setIsLoading(false);
      const message =
        err.response?.data?.message ||
        err.response?.data?.error ||
        'Đăng nhập không thành công. Vui lòng kiểm tra lại email và mật khẩu.';
      return { success: false, error: message };
    }
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore
    }
    setUser(null);
    localStorage.removeItem('employee_user');
    localStorage.removeItem('employee_token');
  };

  const updateUser = useCallback((patch) => {
    setUser((prev) => {
      if (!prev) return prev;
      return { ...prev, ...patch };
    });
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const profile = await authApi.me();
      if (profile) {
        setUser(profile);
      }
      return profile;
    } catch {
      return null;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        updateUser,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
