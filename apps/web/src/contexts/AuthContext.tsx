import { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import { apiFetch } from '../lib/api';

interface User {
  id: string;
  email: string;
  displayName: string | null;
  profileImageUrl?: string | null;
  authProvider?: 'local' | 'google' | 'both';
  googleId?: string | null;
  preferences?: {
    strictStreakMode: boolean;
    idleTimeoutMinutes: number;
    enableTracking: boolean;
    autoSync: boolean;
    theme: 'system' | 'light' | 'dark';
  };
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('codestreak.auth.token'));
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadUser() {
      if (!token) {
        setIsLoading(false);
        return;
      }
      try {
        const res = await apiFetch('/api/auth/me');
        if (res.success) {
          setUser(res.data.user);
        } else {
          handleLogout();
        }
      } catch (err: any) {
        if (err.status === 401) {
          handleLogout();
        }
      } finally {
        setIsLoading(false);
      }
    }
    loadUser();
  }, [token]);

  const handleLogin = (newToken: string, newUser: User) => {
    localStorage.setItem('codestreak.auth.token', newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const handleLogout = () => {
    localStorage.removeItem('codestreak.auth.token');
    setToken(null);
    setUser(null);
  };

  const handleUpdateUser = (newUser: User) => {
    setUser(newUser);
  };

  useEffect(() => {
    const theme = user?.preferences?.theme || 'system';
    localStorage.setItem('codestreak.theme', theme);
    
    const applyTheme = () => {
      const isDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      if (isDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    };

    applyTheme();

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = () => applyTheme();
      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    }
  }, [user?.preferences?.theme]);

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login: handleLogin, logout: handleLogout, updateUser: handleUpdateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
