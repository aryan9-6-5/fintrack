// API Client for Spring Boot Backend

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

export interface AuthResponse {
  token: string;
  email?: string;
  id?: number;
}

export interface RegisterResponse {
  message: string;
  email: string;
  requires2FA: boolean;
  demoCode?: string;
}

export interface Verify2faResponse {
  verified: boolean;
  message: string;
}

export interface Transaction {
  id: number;
  amount: number;
  type: 'INCOME' | 'EXPENSE';
  category: string;
  description: string;
  date: string;
  isFlagged: boolean;
  createdAt?: string;
}

export interface CategorySummaryItem {
  category: string;
  totalAmount: number;
}

export type CategorySummary = Record<string, number>;

export interface CreateTransactionRequest {
  amount: number;
  type: 'INCOME' | 'EXPENSE';
  category: string;
  description: string;
  date: string;
}

// Helper to get auth header
function getAuthHeader(): HeadersInit {
  if (typeof window === 'undefined') return {};
  const token = localStorage.getItem('fintrack_jwt');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export const api = {
  async register(email: string, password: string): Promise<RegisterResponse> {
    const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Registration failed' }));
      throw new Error(err.message || 'Registration failed');
    }
    return res.json();
  },

  async verify2fa(email: string, code: string): Promise<Verify2faResponse> {
    const res = await fetch(`${API_BASE_URL}/api/auth/verify-2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Invalid 2FA code' }));
      throw new Error(err.message || 'Verification failed');
    }
    return res.json();
  },

  async login(email: string, password: string): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'User not registered. Please register first.' }));
      throw new Error(err.message || 'User not registered. Please register first.');
    }
    return res.json();
  },

  async getTransactions(page: number = 0, size: number = 50): Promise<{ content: Transaction[]; totalPages?: number; totalElements?: number } | Transaction[]> {
    const res = await fetch(`${API_BASE_URL}/api/transactions?page=${page}&size=${size}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
    });
    if (!res.ok) {
      if (res.status === 401 && typeof window !== 'undefined') {
        localStorage.removeItem('fintrack_jwt');
        window.location.href = '/login';
      }
      throw new Error('Failed to fetch transactions');
    }
    const raw = await res.json();
    if (Array.isArray(raw)) {
      return raw.map((t: any) => ({ ...t, isFlagged: Boolean(t.isFlagged ?? t.flagged) }));
    }
    if (raw && Array.isArray(raw.content)) {
      return {
        ...raw,
        content: raw.content.map((t: any) => ({ ...t, isFlagged: Boolean(t.isFlagged ?? t.flagged) }))
      };
    }
    return raw;
  },

  async createTransaction(payload: CreateTransactionRequest): Promise<Transaction> {
    const res = await fetch(`${API_BASE_URL}/api/transactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Failed to record transaction' }));
      throw new Error(err.message || 'Failed to record transaction');
    }
    const raw = await res.json();
    return { ...raw, isFlagged: Boolean(raw.isFlagged ?? raw.flagged) };
  },

  async getCategorySummary(month?: number, year?: number): Promise<CategorySummaryItem[]> {
    const query = new URLSearchParams();
    if (month) query.append('month', month.toString());
    if (year) query.append('year', year.toString());

    const res = await fetch(`${API_BASE_URL}/api/transactions/summary?${query.toString()}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
    });
    if (!res.ok) {
      throw new Error('Failed to fetch summary');
    }
    return res.json();
  },

  async deleteTransaction(id: number): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/transactions/${id}`, {
      method: 'DELETE',
      headers: {
        ...getAuthHeader(),
      },
    });
    if (!res.ok) {
      throw new Error('Failed to delete transaction');
    }
  },

  async checkHealth(): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/actuator/health`, { method: 'GET' });
      return res.ok;
    } catch {
      return false;
    }
  }
};
