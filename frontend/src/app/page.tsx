'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useTheme } from '@/context/ThemeContext';
import { api, Transaction, CategorySummary } from '@/lib/api';
import TransactionModal from '@/components/TransactionModal';
import ThemeToggle from '@/components/ThemeToggle';
import { 
  Plus, 
  Trash2, 
  AlertCircle, 
  LogOut, 
  ArrowUpRight, 
  ArrowDownRight, 
  RefreshCw, 
  Search,
  Filter,
  Download,
  Wallet,
  Sparkles,
  PieChart,
  Percent,
  CheckCircle2,
  Calendar
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';
import { ParsedTransactionDraft } from '@/lib/nlpParser';

export default function DashboardPage() {
  const { isAuthenticated, loading, email, logout } = useAuth();
  const { success, error, info } = useToast();
  const { resolvedTheme } = useTheme();
  const router = useRouter();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<CategorySummary>({});
  const [draftItems, setDraftItems] = useState<ParsedTransactionDraft[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'INCOME' | 'EXPENSE' | 'FLAGGED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [timePeriod, setTimePeriod] = useState<'month' | 'year' | 'all'>('month');


  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, loading, router]);

  const fetchData = useCallback(async () => {
    setIsLoadingData(true);
    try {
      const [txData, summaryData] = await Promise.all([
        api.getTransactions(0, 100),
        api.getCategorySummary(),
      ]);

      const txList = Array.isArray(txData) ? txData : (txData.content || []);
      setTransactions(txList);

      const summaryMap: CategorySummary = {};
      if (Array.isArray(summaryData)) {
        summaryData.forEach((item) => {
          if (item && item.category) {
            summaryMap[item.category] = Number(item.totalAmount) || 0;
          }
        });
      } else if (summaryData && typeof summaryData === 'object') {
        Object.entries(summaryData).forEach(([k, v]) => {
          summaryMap[k] = Number(v) || 0;
        });
      }
      setSummary(summaryMap);
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
      error('Could not connect to financial records');
    } finally {
      setIsLoadingData(false);
    }
  }, [error]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
    }
  }, [isAuthenticated, fetchData]);

  // Keyboard shortcut listener ('N' or '+' to add transaction)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if ((e.key === 'n' || e.key === 'N' || e.key === '+') && !isModalOpen) {
        e.preventDefault();
        setIsModalOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  // Time-period filtered transactions
  const timeFilteredTx = useMemo(() => {
    if (timePeriod === 'all') return transactions;
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    return transactions.filter((tx) => {
      const dateStr = tx.date || tx.createdAt || '';
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return true;
      if (timePeriod === 'month') return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
      if (timePeriod === 'year') return d.getFullYear() === currentYear;
      return true;
    });
  }, [transactions, timePeriod]);

  // Period display label
  const periodLabel = useMemo(() => {
    const now = new Date();
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    if (timePeriod === 'month') return `${monthNames[now.getMonth()]} ${now.getFullYear()}`;
    if (timePeriod === 'year') return `${now.getFullYear()}`;
    return 'All time';
  }, [timePeriod]);

  // Compute Core Financial Metrics (from time-filtered data)
  const metrics = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    let expenseCount = 0;
    let flaggedCount = 0;

    timeFilteredTx.forEach((tx) => {
      const amount = Number(tx.amount) || 0;
      if (tx.type === 'INCOME') {
        totalIncome += amount;
      } else {
        totalExpense += amount;
        expenseCount += 1;
      }
      if (tx.isFlagged) {
        flaggedCount += 1;
      }
    });

    const netBalance = totalIncome - totalExpense;
    const userAverage = expenseCount > 0 ? totalExpense / expenseCount : 0;
    const savingsRate = totalIncome > 0 ? Math.max(0, ((totalIncome - totalExpense) / totalIncome) * 100) : 0;

    return {
      totalIncome,
      totalExpense,
      netBalance,
      userAverage,
      savingsRate,
      flaggedCount,
      totalCount: timeFilteredTx.length
    };
  }, [timeFilteredTx]);

  // Filtered Activity List (from time-filtered, sorted newest first)
  const filteredTransactions = useMemo(() => {
    const sorted = [...timeFilteredTx].sort((a, b) => {
      const dateA = a.date || a.createdAt || '';
      const dateB = b.date || b.createdAt || '';
      return dateB.localeCompare(dateA);
    });
    return sorted.filter((tx) => {
      if (activeFilter === 'INCOME' && tx.type !== 'INCOME') return false;
      if (activeFilter === 'EXPENSE' && tx.type !== 'EXPENSE') return false;
      if (activeFilter === 'FLAGGED' && !tx.isFlagged) return false;

      if (selectedCategory !== 'ALL' && tx.category !== selectedCategory) return false;

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const descMatch = tx.description?.toLowerCase().includes(query);
        const catMatch = tx.category?.toLowerCase().includes(query);
        const idMatch = tx.id.toString().includes(query);
        return descMatch || catMatch || idMatch;
      }

      return true;
    });
  }, [timeFilteredTx, activeFilter, selectedCategory, searchQuery]);

  // Category list
  const categoriesList = useMemo(() => {
    const set = new Set<string>();
    timeFilteredTx.forEach((t) => {
      if (t.category) set.add(t.category);
    });
    return Array.from(set).sort();
  }, [timeFilteredTx]);

  // Chart Data Preparation: Group by formatted date (e.g. '01 Sep', '02 Sep')
  const chartData = useMemo(() => {
    if (timeFilteredTx.length === 0) return [];

    const map = new Map<string, { date: string; income: number; expense: number; rawDate: string }>();

    const sorted = [...timeFilteredTx].sort((a, b) => {
      const dateA = a.date || a.createdAt || '';
      const dateB = b.date || b.createdAt || '';
      return dateA.localeCompare(dateB);
    });

    sorted.forEach((tx) => {
      let rawDateStr = '';
      if (tx.date) {
        rawDateStr = tx.date.split('T')[0];
      } else if (tx.createdAt) {
        rawDateStr = tx.createdAt.split('T')[0];
      } else {
        rawDateStr = new Date().toISOString().split('T')[0];
      }

      let displayLabel = rawDateStr;
      try {
        const parts = rawDateStr.split('-');
        if (parts.length === 3) {
          const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          const mIdx = parseInt(parts[1], 10) - 1;
          const dNum = parts[2];
          if (mIdx >= 0 && mIdx < 12) {
            displayLabel = `${dNum} ${monthNames[mIdx]}`;
          }
        }
      } catch {
        displayLabel = rawDateStr.substring(5);
      }

      const amt = Number(tx.amount) || 0;
      if (!map.has(rawDateStr)) {
        map.set(rawDateStr, { date: displayLabel, income: 0, expense: 0, rawDate: rawDateStr });
      }
      const entry = map.get(rawDateStr)!;
      if (tx.type === 'INCOME') {
        entry.income += amt;
      } else {
        entry.expense += amt;
      }
    });

    const list = Array.from(map.values()).sort((a, b) => a.rawDate.localeCompare(b.rawDate));
    return list;
  }, [timeFilteredTx]);

  // Local category summary computed from time-filtered transactions
  const localCategorySummary = useMemo(() => {
    const map: Record<string, number> = {};
    timeFilteredTx.forEach((tx) => {
      if (tx.type === 'EXPENSE' && tx.category) {
        map[tx.category] = (map[tx.category] || 0) + (Number(tx.amount) || 0);
      }
    });
    return map;
  }, [timeFilteredTx]);



  // Top spending category (from local time-filtered summary)
  const topCategory = useMemo(() => {
    let topCat = '';
    let maxAmount = 0;
    Object.entries(localCategorySummary).forEach(([cat, rawAmt]) => {
      const amt = Number(rawAmt) || 0;
      if (amt > maxAmount) {
        maxAmount = amt;
        topCat = cat;
      }
    });
    return { name: topCat, amount: maxAmount };
  }, [localCategorySummary]);

  // Helper: format date string as "08 Aug 2026"
  const formatDisplayDate = (raw: string) => {
    try {
      const d = raw.split('T')[0];
      const parts = d.split('-');
      if (parts.length === 3) {
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return `${parts[2]} ${monthNames[parseInt(parts[1], 10) - 1]} ${parts[0]}`;
      }
    } catch { /* fallback */ }
    return raw;
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteTransaction(id);
      setTransactions((prev) => prev.filter((t) => t.id !== id));
      success('Transaction removed');
    } catch {
      error('Could not delete transaction');
    }
  };

  const handleTransactionCreated = (newTx: Transaction) => {
    setTransactions((prev) => {
      if (prev.some((t) => t.id === newTx.id)) return prev;
      return [newTx, ...prev];
    });
    fetchData();
  };


  // CSV Export
  const handleExportCSV = () => {
    if (transactions.length === 0) {
      info('No transactions to export yet');
      return;
    }

    const headers = ['ID', 'Date', 'Description', 'Category', 'Type', 'Amount', 'Unusual Expense'];
    const rows = transactions.map((t) => [
      t.id,
      t.date || t.createdAt || '',
      `"${(t.description || '').replace(/"/g, '""')}"`,
      `"${(t.category || '').replace(/"/g, '""')}"`,
      t.type === 'INCOME' ? 'Money In' : 'Money Out',
      Number(t.amount).toFixed(2),
      t.isFlagged ? 'YES' : 'NO'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `fintrack_history_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Downloaded financial records (CSV)');
  };

  // Starter sample demo data loader
  const handleLoadSampleData = async () => {
    const samples = [
      { amount: 5200, type: 'INCOME' as const, category: 'Salary', description: 'Monthly Salary Deposit', date: new Date().toISOString().split('T')[0] },
      { amount: 1400, type: 'EXPENSE' as const, category: 'Housing & Rent', description: 'Apartment Rent', date: new Date().toISOString().split('T')[0] },
      { amount: 165, type: 'EXPENSE' as const, category: 'Food & Groceries', description: 'Weekly Groceries', date: new Date().toISOString().split('T')[0] },
      { amount: 60, type: 'EXPENSE' as const, category: 'Utilities', description: 'Electric & Fiber Bill', date: new Date().toISOString().split('T')[0] },
      { amount: 980, type: 'EXPENSE' as const, category: 'Tech', description: 'Workstation Monitor (Unusual expense)', date: new Date().toISOString().split('T')[0] },
    ];

    try {
      setIsLoadingData(true);
      for (const s of samples) {
        await api.createTransaction(s);
      }
      await fetchData();
      success('Sample demo transactions loaded');
    } catch {
      error('Failed to load demo data');
    } finally {
      setIsLoadingData(false);
    }
  };

  if (loading || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#0B0F17] flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-slate-500 dark:text-[#94A3B8] text-xs font-medium">
          <RefreshCw className="w-4 h-4 animate-spin text-slate-700 dark:text-slate-300" />
          <span>Opening your dashboard...</span>
        </div>
      </div>
    );
  }

  const isDark = resolvedTheme === 'dark';

  return (
    <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#0B0F17] text-slate-900 dark:text-[#F8FAFC] pb-16 transition-colors duration-200">
      
      {/* 1. Header Navigation */}
      <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-[#0B0F17]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-[#1E293B] px-4 sm:px-8 flex items-center justify-between shadow-xs">
        
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-[#161F2E] border border-slate-700 dark:border-[#334155] flex items-center justify-center text-white dark:text-[#F8FAFC]">
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-[#F8FAFC]">FinTrack</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#64748B] hidden sm:block">Personal Finance & Spending Overview</p>
          </div>
        </div>

        {/* User Context & Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          
          <ThemeToggle />

          <button
            onClick={handleExportCSV}
            title="Download CSV of all transactions"
            className="hidden md:flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#111722] text-xs font-medium text-slate-700 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#161F2E] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-[#F8FAFC] dark:hover:bg-[#E2E8F0] text-white dark:text-[#0B0F17] text-xs font-semibold transition-colors cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add transaction</span>
            <kbd className="hidden lg:inline px-1.5 py-0.5 rounded bg-slate-700 dark:bg-slate-200 text-slate-200 dark:text-slate-800 text-[10px] font-mono ml-1 font-normal">N</kbd>
          </button>

          <div className="h-4 w-px bg-slate-200 dark:bg-[#1E293B] mx-1" />

          {/* Account and Sign Out */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 dark:text-[#94A3B8] font-mono hidden md:inline max-w-[150px] truncate">
              {email}
            </span>
            <button
              onClick={logout}
              title="Sign out"
              className="p-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#111722] text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-8 pt-8 space-y-6">

        {/* Period Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-slate-400 dark:text-[#64748B]" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">{periodLabel}</h2>
            <span className="text-[11px] text-slate-400 dark:text-[#64748B] font-medium tabular-nums">
              {metrics.totalCount} {metrics.totalCount === 1 ? 'transaction' : 'transactions'}
            </span>
          </div>
          <div className="flex items-center bg-slate-100 dark:bg-[#0B0F17] p-1 rounded-xl border border-slate-200 dark:border-[#1E293B]">
            {([['month', 'This month'], ['year', 'This year'], ['all', 'All time']] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTimePeriod(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 cursor-pointer ${
                  timePeriod === key
                    ? 'bg-white dark:bg-[#161F2E] text-slate-900 dark:text-[#F8FAFC] shadow-sm'
                    : 'text-slate-500 dark:text-[#94A3B8] hover:text-slate-800 dark:hover:text-[#F8FAFC]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Pending Incomplete Drafts Queue Banner */}
        {draftItems.length > 0 && (
          <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/40 flex items-start sm:items-center justify-between gap-3 animate-in fade-in duration-200">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                  {draftItems.length} {draftItems.length === 1 ? 'draft transaction pending review' : 'draft transactions pending review'}
                </h4>
                <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80">
                  Incomplete or ambiguous items from your last batch are saved in queue. Click to review, add amounts, and save.
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 shadow-xs flex items-center gap-1.5"
            >
              <span>Review Drafts ({draftItems.length})</span>
            </button>
          </div>
        )}

        {/* Unusual Expense Alert Banner (Human Centric) */}
        {metrics.flaggedCount > 0 && (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-[#F59E0B]/10 border border-amber-200/90 dark:border-[#F59E0B]/30 flex items-start sm:items-center justify-between gap-3 animate-in fade-in duration-200">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-amber-100 dark:bg-[#F59E0B]/20 text-amber-800 dark:text-[#F59E0B]">
                <AlertCircle className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-amber-950 dark:text-[#F8FAFC]">
                  Unusual expense review ({metrics.flaggedCount} {metrics.flaggedCount === 1 ? 'item' : 'items'})
                </h4>
                <p className="text-[11px] text-amber-800/90 dark:text-[#94A3B8]">
                  These expenses are significantly higher than your usual spending. Review them in your transaction list below.
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveFilter('FLAGGED')}
              className="px-3 py-1.5 rounded-xl bg-amber-200/80 dark:bg-[#F59E0B]/20 text-amber-950 dark:text-[#F59E0B] hover:bg-amber-200 dark:hover:bg-[#F59E0B]/30 text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              View unusual
            </button>
          </div>
        )}


        {/* 2. Primary Financial Questions: "How much money do I have?" & "How am I doing?" */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          
          {/* Current Balance */}
          <div className="bg-white dark:bg-[#111722] border border-slate-200/80 dark:border-[#1E293B] rounded-2xl p-5 shadow-xs ring-1 ring-slate-900/5 dark:ring-0">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8] mb-2 font-medium">
              <span>Current balance</span>
              <Wallet className="w-4 h-4 text-slate-400 dark:text-[#64748B]" />
            </div>
            <div className="text-2xl font-bold font-mono tracking-tight tabular-nums text-slate-900 dark:text-[#F8FAFC]">
              ₹{metrics.netBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs">
              <span className={metrics.netBalance >= 0 ? 'text-emerald-700 dark:text-[#10B981] font-semibold' : 'text-rose-700 dark:text-[#F43F5E] font-semibold'}>
                {metrics.netBalance >= 0 ? 'Surplus' : 'Deficit'}
              </span>
              <span className="text-slate-400 dark:text-[#64748B]">• Money in minus money out</span>
            </div>
          </div>

          {/* Money In */}
          <div className="bg-white dark:bg-[#111722] border border-slate-200/80 dark:border-[#1E293B] rounded-2xl p-5 shadow-xs ring-1 ring-slate-900/5 dark:ring-0">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8] mb-2 font-medium">
              <span>Money in</span>
              <ArrowUpRight className="w-4 h-4 text-emerald-600 dark:text-[#10B981]" />
            </div>
            <div className="text-2xl font-bold font-mono tracking-tight tabular-nums text-emerald-600 dark:text-[#10B981]">
              +₹{metrics.totalIncome.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="mt-2 text-xs text-slate-400 dark:text-[#64748B]">
              Total earnings & income
            </div>
          </div>

          {/* Money Out */}
          <div className="bg-white dark:bg-[#111722] border border-slate-200/80 dark:border-[#1E293B] rounded-2xl p-5 shadow-xs ring-1 ring-slate-900/5 dark:ring-0">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8] mb-2 font-medium">
              <span>Money out</span>
              <ArrowDownRight className="w-4 h-4 text-rose-600 dark:text-[#F43F5E]" />
            </div>
            <div className="text-2xl font-bold font-mono tracking-tight tabular-nums text-rose-600 dark:text-[#F43F5E]">
              -₹{metrics.totalExpense.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="mt-2 text-xs text-slate-400 dark:text-[#64748B]">
              Average per expense: <span className="font-mono text-slate-700 dark:text-slate-300 font-medium">₹{metrics.userAverage.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>

          {/* Saved Percentage */}
          <div className="bg-white dark:bg-[#111722] border border-slate-200/80 dark:border-[#1E293B] rounded-2xl p-5 shadow-xs ring-1 ring-slate-900/5 dark:ring-0">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8] mb-2 font-medium">
              <span>Saved this period</span>
              <Percent className="w-4 h-4 text-slate-400 dark:text-[#64748B]" />
            </div>
            <div className="text-2xl font-bold font-mono tracking-tight tabular-nums text-slate-900 dark:text-[#F8FAFC]">
              {metrics.savingsRate.toFixed(1)}%
            </div>
            <div className="mt-2 text-xs text-slate-400 dark:text-[#64748B]">
              {metrics.savingsRate >= 20 ? 'Solid savings rate' : 'Retained from income'}
            </div>
          </div>

        </section>

        {/* 3. Empty State Onboarding for First-time Users */}
        {transactions.length === 0 && !isLoadingData && (
          <section className="bg-white dark:bg-[#111722] border border-slate-200/80 dark:border-[#1E293B] rounded-2xl p-8 text-center shadow-xs ring-1 ring-slate-900/5 dark:ring-0">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-[#161F2E] text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-4 border border-emerald-100 dark:border-transparent">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Your financial ledger is ready</h3>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-md mx-auto mt-1 mb-6 leading-relaxed">
              Adding your income and expenses builds your financial picture and unlocks automatic spending breakdown and unusual expense alerts.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setIsModalOpen(true)}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-[#F8FAFC] dark:hover:bg-[#E2E8F0] text-white dark:text-[#0B0F17] text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>+ Add your first transaction</span>
              </button>
              <button
                onClick={handleLoadSampleData}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#161F2E] text-xs font-medium text-slate-700 dark:text-[#F8FAFC] transition-colors cursor-pointer"
              >
                Try with sample data (Demo only)
              </button>
            </div>
          </section>
        )}

        {/* 4. "Where is my money going?" — Visual Charts & Insights */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Income vs Expenses Timeline (Left 7 cols) */}
          <div className="lg:col-span-7 bg-white dark:bg-[#111722] border border-slate-200/80 dark:border-[#1E293B] rounded-2xl p-5 shadow-xs ring-1 ring-slate-900/5 dark:ring-0 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">Money timeline</h3>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Comparison of earnings vs spending over time</p>
              </div>
              <div className="flex items-center gap-4 text-xs font-medium">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-slate-600 dark:text-[#94A3B8]">Money In</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  <span className="text-slate-600 dark:text-[#94A3B8]">Money Out</span>
                </div>
              </div>
            </div>

            <div className="h-64 w-full">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 14, right: 15, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10B981" stopOpacity={0.28} />
                        <stop offset="90%" stopColor="#10B981" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#F43F5E" stopOpacity={0.24} />
                        <stop offset="90%" stopColor="#F43F5E" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <XAxis 
                      dataKey="date" 
                      stroke={isDark ? "#475569" : "#94A3B8"} 
                      fontSize={11} 
                      tickLine={false} 
                      axisLine={false} 
                      dy={6}
                    />
                    <YAxis 
                      width={55}
                      stroke={isDark ? "#475569" : "#94A3B8"} 
                      fontSize={11} 
                      tickLine={false} 
                      axisLine={false} 
                      tickFormatter={(val) => {
                        if (val === 0) return '₹0';
                        if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
                        if (val >= 1000) return `₹${(val / 1000).toFixed(0)}k`;
                        return `₹${val}`;
                      }}
                    />

                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: isDark ? '#0F172A' : '#FFFFFF', 
                        borderColor: isDark ? '#1E293B' : '#E2E8F0', 
                        borderRadius: '12px', 
                        fontSize: '12px',
                        color: isDark ? '#F8FAFC' : '#0F172A',
                        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.1)'
                      }}
                      formatter={(val: any, name: any) => [
                        `₹${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                        name === 'Money In' ? 'Income' : 'Spending'
                      ]}
                      labelStyle={{ color: isDark ? '#94A3B8' : '#64748B', fontWeight: 600, marginBottom: '4px' }}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="income" 
                      name="Money In"
                      stroke="#10B981" 
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: '#10B981', strokeWidth: 2, stroke: isDark ? '#111722' : '#FFFFFF' }}
                      activeDot={{ r: 6, fill: '#10B981', stroke: isDark ? '#111722' : '#FFFFFF', strokeWidth: 2 }}
                      fillOpacity={1} 
                      fill="url(#incomeGradient)" 
                    />
                    <Area 
                      type="monotone" 
                      dataKey="expense" 
                      name="Money Out"
                      stroke="#F43F5E" 
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: '#F43F5E', strokeWidth: 2, stroke: isDark ? '#111722' : '#FFFFFF' }}
                      activeDot={{ r: 6, fill: '#F43F5E', stroke: isDark ? '#111722' : '#FFFFFF', strokeWidth: 2 }}
                      fillOpacity={1} 
                      fill="url(#expenseGradient)" 
                    />

                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-slate-400 dark:text-[#64748B]">
                  {timePeriod === 'month' ? 'No transactions this month yet' : timePeriod === 'year' ? 'No transactions this year yet' : 'No timeline data recorded yet'}
                </div>
              )}
            </div>

            {/* Human Readable Insight */}
            {metrics.totalIncome > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-[#1E293B] text-[11px] text-slate-500 dark:text-[#94A3B8] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  You retained <strong>{metrics.savingsRate.toFixed(1)}%</strong> of your total money in this period.
                </span>
              </div>
            )}
          </div>

          {/* Spending Distribution by Category (Right 5 cols) */}
          <div className="lg:col-span-5 bg-white dark:bg-[#111722] border border-slate-200/80 dark:border-[#1E293B] rounded-2xl p-5 shadow-xs ring-1 ring-slate-900/5 dark:ring-0 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">Where money went</h3>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Spending by category</p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-[#94A3B8] font-medium">
                ₹{metrics.totalExpense.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>

            <div className="space-y-3.5 overflow-y-auto max-h-[200px] pr-1">
              {Object.keys(localCategorySummary).length > 0 ? (
                Object.entries(localCategorySummary)
                  .sort(([, a], [, b]) => (Number(b) || 0) - (Number(a) || 0))
                  .map(([cat, rawAmount]) => {
                  const amount = Number(rawAmount) || 0;
                  const pct = metrics.totalExpense > 0 ? (amount / metrics.totalExpense) * 100 : 0;
                  return (
                    <div key={cat} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-800 dark:text-[#F8FAFC] font-medium">{cat}</span>
                        <span className="text-slate-500 dark:text-[#94A3B8] font-mono tabular-nums">
                          ₹{amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-slate-400 dark:text-[#64748B]">({pct.toFixed(0)}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-[#0B0F17] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-rose-500 dark:bg-[#F43F5E] rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(pct, 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="h-40 flex items-center justify-center text-xs text-slate-400 dark:text-[#64748B]">
                  {timePeriod === 'month' ? 'No expenses this month' : timePeriod === 'year' ? 'No expenses this year' : 'No categorized expenses recorded yet'}
                </div>
              )}
            </div>

            {/* Top Category Insight */}
            {topCategory.name && (
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-[#1E293B] text-[11px] text-slate-500 dark:text-[#94A3B8] flex items-center gap-1.5">
                <PieChart className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  Largest spending category is <strong>{topCategory.name}</strong> (₹{topCategory.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}).
                </span>
              </div>
            )}
          </div>

        </section>

        {/* 5. Transactions History */}
        <section className="bg-white dark:bg-[#111722] border border-slate-200/80 dark:border-[#1E293B] rounded-2xl overflow-hidden shadow-xs ring-1 ring-slate-900/5 dark:ring-0">
          
          {/* Table Toolbar */}
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            
            {/* Filter Tabs */}
            <div className="flex items-center bg-slate-100 dark:bg-[#0B0F17] p-1 rounded-xl border border-slate-200 dark:border-[#1E293B]">
              {(['ALL', 'INCOME', 'EXPENSE', 'FLAGGED'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveFilter(tab)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activeFilter === tab
                      ? 'bg-white dark:bg-[#161F2E] text-slate-900 dark:text-[#F8FAFC] shadow-xs'
                      : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {tab === 'FLAGGED' ? `Unusual (${metrics.flaggedCount})` : tab === 'ALL' ? 'All Activity' : tab === 'INCOME' ? 'Money In' : 'Money Out'}
                </button>
              ))}
            </div>

            {/* Search and Category Filter */}
            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#64748B]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search description..."
                  className="h-9 pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-slate-400 dark:focus:border-[#94A3B8] transition-colors"
                />
              </div>

              {categoriesList.length > 0 && (
                <div className="flex items-center gap-1 text-xs text-slate-600 dark:text-[#94A3B8]">
                  <Filter className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B]" />
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="h-9 px-2 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-slate-400 dark:focus:border-[#94A3B8] transition-colors cursor-pointer"
                  >
                    <option value="ALL">All Categories</option>
                    {categoriesList.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B0F17]/60 text-slate-500 dark:text-[#94A3B8] text-xs font-semibold">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-5">Description</th>
                  <th className="py-3 px-5">Category</th>
                  <th className="py-3 px-5">Type</th>
                  <th className="py-3 px-5 text-right">Amount</th>
                  <th className="py-3 px-5 text-center">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]/60 text-xs">
                {filteredTransactions.length > 0 ? (
                  filteredTransactions.map((tx, idx) => {
                    const isIncome = tx.type === 'INCOME';
                    return (
                      <tr
                        key={`${tx.id}-${idx}`}
                        className={`hover:bg-slate-50/80 dark:hover:bg-[#161F2E]/60 transition-colors ${
                          tx.isFlagged ? 'bg-amber-500/5 dark:bg-[#F59E0B]/5' : ''
                        }`}
                      >
                        <td className="py-3.5 px-5 text-slate-500 dark:text-[#94A3B8] font-mono whitespace-nowrap text-[11px]">
                          {formatDisplayDate(tx.date || tx.createdAt || '')}
                        </td>
                        <td className="py-3.5 px-5 text-slate-900 dark:text-[#F8FAFC] font-medium">{tx.description}</td>
                        <td className="py-3.5 px-5 text-slate-600 dark:text-[#94A3B8]">{tx.category}</td>

                        <td className="py-3.5 px-5">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              isIncome ? 'text-emerald-700 dark:text-[#10B981]' : 'text-rose-700 dark:text-[#F43F5E]'
                            }`}
                          >
                            {isIncome ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                            {isIncome ? 'Money In' : 'Money Out'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold text-sm">
                          <span className={isIncome ? 'text-emerald-700 dark:text-[#10B981]' : 'text-rose-700 dark:text-[#F43F5E]'}>
                            {isIncome ? '+' : '-'}₹{Number(tx.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-center">
                          {tx.isFlagged ? (
                            <span 
                              title="This expense is significantly higher than your usual average"
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 dark:bg-[#F59E0B]/15 text-amber-900 dark:text-[#F59E0B] border border-amber-300 dark:border-[#F59E0B]/30"
                            >
                              <AlertCircle className="w-3 h-3" />
                              Unusual expense
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-[#64748B] text-[11px]">Normal</span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            onClick={() => handleDelete(tx.id)}
                            title="Delete transaction"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:text-[#64748B] dark:hover:text-[#F43F5E] hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 dark:text-[#64748B]">
                      {transactions.length === 0
                        ? 'No transactions recorded yet. Click "+ Add transaction" to get started.'
                        : timeFilteredTx.length === 0
                          ? `No transactions for ${periodLabel}. Switch to "All time" or add new entries.`
                          : 'No transactions match the selected filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Table Footer */}
          <div className="h-11 px-5 border-t border-slate-200 dark:border-[#1E293B] bg-slate-50/50 dark:bg-[#0B0F17]/40 flex items-center justify-between text-xs text-slate-500 dark:text-[#64748B]">
            <span>
              Showing {filteredTransactions.length} of {timeFilteredTx.length} entries
            </span>
            <span className="font-mono tabular-nums">
              Average per expense: ₹{metrics.userAverage.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

        </section>

      </main>

      {/* Smart / Manual Transaction Modal */}
      <TransactionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onCreated={handleTransactionCreated}
        userAverage={metrics.userAverage}
        draftItems={draftItems}
        setDraftItems={setDraftItems}
      />

    </div>
  );
}


