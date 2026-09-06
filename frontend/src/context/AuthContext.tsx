'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

interface AuthContextType {
  token: string | null;
  email: string | null;
  isAuthenticated: boolean;
  login: (token: string, email: string) => void;
  logout: () => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const storedToken = localStorage.getItem('fintrack_jwt');
    const storedEmail = localStorage.getItem('fintrack_email');
    if (storedToken) {
      setToken(storedToken);
      setEmail(storedEmail || 'operator@fintrack.internal');
    }
    setLoading(false);
  }, []);

  const login = (newToken: string, userEmail: string) => {
    localStorage.setItem('fintrack_jwt', newToken);
    localStorage.setItem('fintrack_email', userEmail);
    setToken(newToken);
    setEmail(userEmail);
    router.push('/');
  };

  const logout = () => {
    localStorage.removeItem('fintrack_jwt');
    localStorage.removeItem('fintrack_email');
    setToken(null);
    setEmail(null);
    router.push('/login');
  };

  return (
    <AuthContext.Provider value={{ token, email, isAuthenticated: !!token, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
