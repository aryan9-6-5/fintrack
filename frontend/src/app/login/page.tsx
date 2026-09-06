'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import ThemeToggle from '@/components/ThemeToggle';
import { ArrowRight, Lock, Mail, AlertCircle, Shield, Wallet } from 'lucide-react';

function LoginForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const { success } = useToast();

  useEffect(() => {
    const queryEmail = searchParams.get('email');
    if (queryEmail) {
      setEmail(queryEmail);
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await api.login(email, password);
      login(res.token, email);
      success('Signed in successfully');
    } catch (err: unknown) {
      if (err instanceof Error) {
        if (err.message.toLowerCase().includes('2fa') || err.message.toLowerCase().includes('verified')) {
          setError(err.message);
        } else if (err.message.toLowerCase().includes('bad credentials') || err.message.toLowerCase().includes('not found') || err.message.toLowerCase().includes('register')) {
          setError('User not registered. Please create an account first.');
        } else {
          setError(err.message);
        }
      } else {
        setError('User not registered. Please create an account first.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <div className="mb-8 text-center sm:text-left">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]">
          Welcome back
        </h1>
        <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1.5">
          Sign in to your account to review transactions, cash flow, and spending analytics.
        </p>
      </div>

      <div className="bg-white dark:bg-[#111722] border border-slate-200 dark:border-[#1E293B] rounded-xl p-7 shadow-xs">
        {error && (
          <div className="mb-5 p-3 rounded-lg bg-rose-50 dark:bg-[#F43F5E]/10 border border-rose-200 dark:border-[#F43F5E]/30 text-rose-600 dark:text-[#F43F5E] text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <span>{error}</span>
              {error.toLowerCase().includes('register') && (
                <Link href="/register" className="ml-1 underline font-semibold text-rose-700 dark:text-rose-300 hover:text-rose-900 dark:hover:text-rose-100 transition-colors">
                  Register here →
                </Link>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5">
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#64748B]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-slate-400 dark:focus:border-[#94A3B8] transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#64748B]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-slate-400 dark:focus:border-[#94A3B8] transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-10 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-[#F8FAFC] dark:hover:bg-[#E2E8F0] text-white dark:text-[#0B0F17] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-2 disabled:opacity-50 mt-6 cursor-pointer shadow-sm"
          >
            {isLoading ? (
              <span>Signing in...</span>
            ) : (
              <>
                <span>Sign in</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </form>
      </div>

      <div className="mt-6 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
        Don&apos;t have an account?{' '}
        <Link href="/register" className="text-slate-900 dark:text-[#F8FAFC] hover:underline font-semibold">
          Create an account
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-[#F8FAFC] flex flex-col justify-between transition-colors duration-200">
      {/* Header */}
      <header className="h-16 px-6 lg:px-12 flex items-center justify-between border-b border-slate-200 dark:border-[#1E293B]/60">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-[#161F2E] border border-slate-700 dark:border-[#334155] flex items-center justify-center text-white dark:text-[#F8FAFC]">
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <span className="font-bold text-base tracking-tight text-slate-900 dark:text-[#F8FAFC]">FinTrack</span>
        </div>
        
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link
            href="/register"
            className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] transition-colors"
          >
            Create account
          </Link>
        </div>
      </header>

      {/* Main Container with Suspense for searchParams */}
      <div className="flex-1 flex items-center justify-center p-6">
        <Suspense fallback={<div className="text-xs text-slate-400">Loading...</div>}>
          <LoginForm />
        </Suspense>
      </div>

      {/* Footer */}
      <footer className="h-12 border-t border-slate-200 dark:border-[#1E293B]/40 px-6 flex items-center justify-between text-xs text-slate-400 dark:text-[#64748B]">
        <span>FinTrack · Personal Finance Platform</span>
        <div className="flex items-center gap-1 text-[11px]">
          <Shield className="w-3 h-3 text-emerald-500" />
          <span>Encrypted Session</span>
        </div>
      </footer>
    </div>
  );
}
