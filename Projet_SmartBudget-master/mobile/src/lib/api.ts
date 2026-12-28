import { File as FsFile } from 'expo-file-system';
import { Platform } from 'react-native';

import { API_URL } from '@/lib/config';
import { tokenStorage } from '@/lib/token-storage';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
  /** Set to false for public endpoints (login, register, health). */
  auth?: boolean;
  timeoutMs?: number;
};

/** Called when an authenticated request gets a 401 (expired / invalid token). */
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

/** FastAPI returns `detail` as a string (HTTPException) or a list (422 validation). */
function errorMessage(status: number, data: unknown): string {
  const detail = (data as { detail?: unknown } | undefined)?.detail;
  if (typeof detail === 'string') return detail;
  if (status === 422) return 'Certaines informations sont invalides.';
  if (status >= 500) return 'Erreur du serveur, réessayez plus tard.';
  return `Erreur ${status}`;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, auth = true, timeoutMs = 10_000, headers, ...rest } = options;

  const finalHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...(headers as Record<string, string>),
  };
  const isForm = body instanceof FormData;
  // For FormData, fetch sets "multipart/form-data; boundary=..." itself: never set it by hand.
  if (body !== undefined && !isForm) finalHeaders['Content-Type'] = 'application/json';
  if (auth) {
    const token = await tokenStorage.get();
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: finalHeaders,
      body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const data = res.status === 204 ? undefined : await res.json().catch(() => undefined);
    if (!res.ok) {
      if (res.status === 401 && auth) onUnauthorized?.();
      throw new ApiError(res.status, errorMessage(res.status, data), data);
    }
    return data as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    // Network failure, timeout, or a client-side error (e.g. an unsupported request body)
    if (__DEV__) console.warn(`[api] ${options.method ?? 'GET'} ${path} failed:`, e);
    throw new ApiError(0, `Serveur injoignable (${API_URL}).`);
  } finally {
    clearTimeout(timer);
  }
}

export type Health = { status: string; database: 'ok' | 'unreachable' };

export type User = {
  id: number;
  email: string;
  full_name: string;
  is_admin: boolean;
  created_at: string;
};

export type AuthResponse = { access_token: string; token_type: 'bearer'; user: User };

export type RegisterInput = { email: string; full_name: string; password: string };
export type LoginInput = { email: string; password: string };

export type TransactionType = 'income' | 'expense';

export type Category = { id: number; name: string; type: TransactionType; icon: string; color: string };

export type Transaction = {
  id: number;
  type: TransactionType;
  amount: number;
  description: string;
  /** YYYY-MM-DD */
  date: string;
  category: Category;
  created_at: string;
};

export type TransactionInput = {
  type: TransactionType;
  amount: number;
  category_id: number;
  date: string;
  description: string;
};

export type MonthSummary = { month: string; income: number; expense: number; balance: number };

export type BudgetStatus = 'ok' | 'warning' | 'exceeded';

export type BudgetItem = {
  category: Category;
  amount: number;
  spent: number;
  remaining: number;
  /** spent / amount (can exceed 1) */
  ratio: number;
  status: BudgetStatus;
};

export type BudgetOverview = {
  month: string;
  total_budget: number;
  total_spent: number;
  unbudgeted_spent: number;
  items: BudgetItem[];
};

export type CategoryTotal = { category: Category; total: number; share: number };
export type CategoryBreakdown = { month: string; type: TransactionType; total: number; items: CategoryTotal[] };
export type MonthTotals = { month: string; income: number; expense: number; balance: number };
export type MonthlyTrend = { months: MonthTotals[]; average_expense: number };

/** US8. Rules in backend app/services/savings.py. */
export type GoalStatus = 'reached' | 'on_track' | 'late' | 'overdue' | 'no_deadline';
export type SavingsGoal = {
  id: number;
  name: string;
  icon: string;
  target_amount: number;
  /** YYYY-MM-DD */
  deadline: string | null;
  created_at: string;
  saved: number;
  remaining: number;
  /** saved / target (can exceed 1) */
  ratio: number;
  status: GoalStatus;
  months_left: number | null;
  /** to put aside each month to be on time */
  monthly_needed: number | null;
  /** what a regular pace would have saved by today */
  expected_saved: number | null;
};
export type Contribution = { id: number; amount: number; date: string; note: string };
export type SavingsGoalDetail = SavingsGoal & { contributions: Contribution[] };
export type SavingsOverview = {
  goals: SavingsGoal[];
  total_saved: number;
  /** average income - expense of the last 3 complete months */
  monthly_capacity: number;
};
export type GoalInput = { name: string; icon: string; target_amount: number; deadline: string | null };

/** US7: compared with the user's own habits (see backend app/services/anomalies.py). */
export type UnusualExpense = { transaction: Transaction; usual_amount: number; ratio: number };
export type CategorySpike = { category: Category; total: number; usual_total: number; ratio: number };
export type Anomalies = { month: string; unusual_expenses: UnusualExpense[]; category_spikes: CategorySpike[] };

/** Who decided each field of a scanned receipt (shown to the user). */
export type ScanSource =
  | 'ia+vérifié'
  | 'ia'
  | 'règles'
  | 'aucune'
  | 'ticket'
  | "aujourd'hui"
  | 'historique'
  | 'dictionnaire'
  | 'défaut'
  | 'correspondance';

export type ScanResult = {
  /** Same shape as TransactionInput, nothing is saved yet. amount is null if unreadable. */
  draft: Omit<TransactionInput, 'amount'> & { amount: number | null };
  category: Category;
  sources: { amount: ScanSource; date: ScanSource; category: ScanSource; description: ScanSource };
  /** 0..1 */
  confidence: number;
  /** 0..100 */
  ocr_confidence: number;
  llm_used: boolean;
  warnings: string[];
  matches: { label: string; category: string; source: string; score: number; matched_line: string }[];
  raw_text: string;
};

export type CategorySuggestion = {
  category: Category | null;
  source: 'dictionnaire' | 'historique' | null;
  score: number | null;
  matched: string | null;
};

function query(params: Record<string, string | undefined>) {
  const entries = Object.entries(params).filter((e): e is [string, string] => !!e[1]);
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
}

export const api = {
  health: () => apiFetch<Health>('/health', { auth: false, timeoutMs: 5_000 }),

  auth: {
    register: (data: RegisterInput) =>
      apiFetch<AuthResponse>('/auth/register', { method: 'POST', body: data, auth: false }),
    login: (data: LoginInput) =>
      apiFetch<AuthResponse>('/auth/login', { method: 'POST', body: data, auth: false }),
    me: () => apiFetch<User>('/auth/me'),
  },

  categories: {
    list: (type?: TransactionType) => apiFetch<Category[]>(`/categories${query({ type })}`),
  },

  transactions: {
    list: ({ limit, ...params }: { month?: string; type?: TransactionType; limit?: number } = {}) =>
      apiFetch<Transaction[]>(`/transactions${query({ ...params, limit: limit?.toString() })}`),
    summary: (month?: string) => apiFetch<MonthSummary>(`/transactions/summary${query({ month })}`),
    get: (id: number) => apiFetch<Transaction>(`/transactions/${id}`),
    create: (data: TransactionInput) => apiFetch<Transaction>('/transactions', { method: 'POST', body: data }),
    update: (id: number, data: Partial<TransactionInput>) =>
      apiFetch<Transaction>(`/transactions/${id}`, { method: 'PATCH', body: data }),
    remove: (id: number) => apiFetch<void>(`/transactions/${id}`, { method: 'DELETE' }),
    /** Receipt photo (JPEG) -> draft expense. OCR + AI take a few seconds. */
    scan: async (photo: { uri: string; name?: string }) => {
      const form = new FormData();
      const name = photo.name ?? 'ticket.jpg';
      if (Platform.OS === 'web') {
        // In a browser the uri is a blob:/data: URL: send the actual bytes
        form.append('file', await (await fetch(photo.uri)).blob(), name);
      } else {
        // SDK 58's global fetch is expo/fetch, which rejects React Native's { uri, name, type } parts
        // ("Unsupported FormDataPart implementation"): it needs a real file object exposing bytes().
        form.append('file', new FsFile(photo.uri) as unknown as Blob);
      }
      return apiFetch<ScanResult>('/transactions/scan', { method: 'POST', body: form, timeoutMs: 45_000 });
    },
    suggestCategory: (description: string) =>
      apiFetch<CategorySuggestion>('/transactions/suggest-category', {
        method: 'POST',
        body: { description },
        timeoutMs: 5_000,
      }),
  },

  budgets: {
    overview: (month?: string) => apiFetch<BudgetOverview>(`/budgets${query({ month })}`),
    set: (categoryId: number, amount: number) =>
      apiFetch<BudgetItem>(`/budgets/${categoryId}`, { method: 'PUT', body: { amount } }),
    remove: (categoryId: number) => apiFetch<void>(`/budgets/${categoryId}`, { method: 'DELETE' }),
  },

  savings: {
    overview: () => apiFetch<SavingsOverview>('/savings'),
    get: (id: number) => apiFetch<SavingsGoalDetail>(`/savings/${id}`),
    create: (data: GoalInput) => apiFetch<SavingsGoalDetail>('/savings', { method: 'POST', body: data }),
    update: (id: number, data: Partial<GoalInput>) =>
      apiFetch<SavingsGoalDetail>(`/savings/${id}`, { method: 'PATCH', body: data }),
    remove: (id: number) => apiFetch<void>(`/savings/${id}`, { method: 'DELETE' }),
    /** amount > 0: put aside, < 0: take back */
    contribute: (id: number, amount: number, note = '') =>
      apiFetch<SavingsGoalDetail>(`/savings/${id}/contributions`, { method: 'POST', body: { amount, note } }),
    removeContribution: (id: number, contributionId: number) =>
      apiFetch<SavingsGoalDetail>(`/savings/${id}/contributions/${contributionId}`, { method: 'DELETE' }),
  },

  stats: {
    byCategory: (month?: string, type: TransactionType = 'expense') =>
      apiFetch<CategoryBreakdown>(`/stats/by-category${query({ month, type })}`),
    monthly: (month?: string, months = 6) =>
      apiFetch<MonthlyTrend>(`/stats/monthly${query({ month, months: String(months) })}`),
    anomalies: (month?: string) => apiFetch<Anomalies>(`/stats/anomalies${query({ month })}`),
  },
};
