'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import ThemeToggle from '@/components/ThemeToggle';
import { ArrowRight, Lock, Mail, AlertCircle, Shield, Wallet, KeyRound, CheckCircle2, Copy } from 'lucide-react';

export default function RegisterPage() {
  const router = useRouter();
  const { success, warning } = useToast();

  // Registration Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // 2FA Verification State
  const [step, setStep] = useState<'REGISTER' | 'VERIFY_2FA'>('REGISTER');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [demoCode, setDemoCode] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Step 1: Submit Account Creation
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setIsLoading(true);

    try {
      const res = await api.register(email, password);
      setDemoCode(res.demoCode || null);
      setStep('VERIFY_2FA');
      success('Account created! Please complete 2FA authentication.');
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Registration failed. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Submit 2FA Verification Code
  const handleVerify2faSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanCode = twoFactorCode.trim();
    if (cleanCode.length !== 6 || !/^\d{6}$/.test(cleanCode)) {
      setError('Please enter a valid 6-digit verification code');
      return;
    }

    setIsLoading(true);

    try {
      await api.verify2fa(email, cleanCode);
      success('2FA Verified successfully! Please sign in with your credentials.');
      // Navigate to login page with email pre-filled
      router.push(`/login?email=${encodeURIComponent(email)}`);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Verification failed. Please check your 6-digit code.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const copyDemoCode = () => {
    if (demoCode) {
      setTwoFactorCode(demoCode);
      navigator.clipboard.writeText(demoCode);
      warning(`Code ${demoCode} copied to input!`);
    }
  };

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
            href="/login"
            className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] transition-colors"
          >
            Sign in
          </Link>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          
          {step === 'REGISTER' ? (
            <>
              <div className="mb-8 text-center sm:text-left">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]">
                  Create your account
                </h1>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1.5">
                  Start tracking your income, expenses, cash flow trends, and automated anomaly alerts.
                </p>
              </div>

              <div className="bg-white dark:bg-[#111722] border border-slate-200 dark:border-[#1E293B] rounded-xl p-7 shadow-xs">
                {error && (
                  <div className="mb-5 p-3 rounded-lg bg-rose-50 dark:bg-[#F43F5E]/10 border border-rose-200 dark:border-[#F43F5E]/30 text-rose-600 dark:text-[#F43F5E] text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleRegisterSubmit} className="space-y-4">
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
                        placeholder="At least 6 characters"
                        className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-slate-400 dark:focus:border-[#94A3B8] transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1.5">
                      Confirm password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#64748B]" />
                      <input
                        type="password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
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
                      <span>Creating account...</span>
                    ) : (
                      <>
                        <span>Continue to 2FA Setup</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </form>
              </div>

              <div className="mt-6 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                Already have an account?{' '}
                <Link href="/login" className="text-slate-900 dark:text-[#F8FAFC] hover:underline font-semibold">
                  Sign in
                </Link>
              </div>
            </>
          ) : (
            <>
              {/* Step 2: 2FA Verification View */}
              <div className="mb-8 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold mb-3 border border-emerald-200 dark:border-emerald-500/20">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Two-Factor Authentication</span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]">
                  Verify your account
                </h1>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1.5">
                  Enter the 6-digit security verification code sent for <span className="font-semibold text-slate-800 dark:text-slate-200">{email}</span>.
                </p>
              </div>

              <div className="bg-white dark:bg-[#111722] border border-slate-200 dark:border-[#1E293B] rounded-xl p-7 shadow-xs">
                {error && (
                  <div className="mb-5 p-3 rounded-lg bg-rose-50 dark:bg-[#F43F5E]/10 border border-rose-200 dark:border-[#F43F5E]/30 text-rose-600 dark:text-[#F43F5E] text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Demo / Verification Code Assistant Banner */}
                {demoCode && (
                  <div className="mb-5 p-3.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/90 dark:border-indigo-800/40 text-xs flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>Security Code Generated</span>
                      </div>
                      <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300 mt-0.5">
                        Code: <span className="font-mono font-bold tracking-wider text-xs">{demoCode}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={copyDemoCode}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#111722] border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Auto-fill</span>
                    </button>
                  </div>
                )}

                <form onSubmit={handleVerify2faSubmit} className="space-y-5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-2 text-center">
                      Enter 6-digit authentication code
                    </label>
                    <div className="flex justify-center">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        autoFocus
                        value={twoFactorCode}
                        onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="••••••"
                        className="w-48 h-12 text-center tracking-[0.5em] font-mono font-bold text-xl rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-300 dark:border-[#1E293B] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-slate-500 dark:focus:border-indigo-400 transition-all"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading || twoFactorCode.trim().length !== 6}
                    className="w-full h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    {isLoading ? (
                      <span>Verifying 2FA...</span>
                    ) : (
                      <>
                        <span>Verify & Complete Registration</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>

                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => setStep('REGISTER')}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] underline cursor-pointer"
                    >
                      ← Back to registration form
                    </button>
                  </div>
                </form>
              </div>
            </>
          )}

        </div>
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
