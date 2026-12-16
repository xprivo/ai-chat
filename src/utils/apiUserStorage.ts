import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import localforage from 'localforage';

const isNative = Capacitor.isNativePlatform();
const API_USER_ID_KEY = '__xp_api_uid';
const API_SPLIT_P1 = '__xp_api_p1';
const API_SPLIT_P2 = '__xp_api_p2';
const API_PERSIST_KEY = '__xp_api_remember';

const apiKeyStore = localforage.createInstance({
  name: 'xPrivo_SecureKeys',
  storeName: 'api_user_keys',
});

function xorBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const result = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) {
    result[i] = a[i] ^ b[i];
  }
  return result;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

export const apiUserStorage = {
  async saveUserId(userId: string, remember: boolean = true): Promise<void> {
    if (isNative) {
      await Preferences.set({ key: API_USER_ID_KEY, value: userId });
      return;
    }

    await apiKeyStore.removeItem(API_USER_ID_KEY);
    sessionStorage.removeItem(API_SPLIT_P1);
    try { window.name = window.name.replace(/\|__xp_api_p2=[^|]*/g, ''); } catch {}

    if (remember) {
      await apiKeyStore.setItem(API_PERSIST_KEY, userId);
    } else {
      await apiKeyStore.removeItem(API_PERSIST_KEY);
      const encoder = new TextEncoder();
      const idBytes = encoder.encode(userId);
      const padded = new Uint8Array(256);
      padded.set(idBytes);
      padded[255] = idBytes.length;
      const randomPart = crypto.getRandomValues(new Uint8Array(256));
      const part2 = xorBytes(padded, randomPart);
      await apiKeyStore.setItem(API_USER_ID_KEY, bytesToHex(randomPart));
      sessionStorage.setItem(API_SPLIT_P1, 'active');
      const existing = window.name.replace(/\|__xp_api_p2=[^|]*/g, '');
      window.name = existing + `|${API_SPLIT_P2}=${bytesToHex(part2)}`;
    }
  },

  async getUserId(): Promise<string | null> {
    if (isNative) {
      const { value } = await Preferences.get({ key: API_USER_ID_KEY });
      return value || null;
    }

    const persistent = await apiKeyStore.getItem<string>(API_PERSIST_KEY);
    if (persistent) return persistent;

    const part1Hex = await apiKeyStore.getItem<string>(API_USER_ID_KEY);
    if (!part1Hex) return null;
    const match = window.name.match(/\|__xp_api_p2=([a-f0-9]+)/);
    if (!match) return null;
    try {
      const part1 = hexToBytes(part1Hex);
      const part2 = hexToBytes(match[1]);
      const padded = xorBytes(part1, part2);
      const len = padded[255];
      if (len === 0 || len > 254) return null;
      const decoder = new TextDecoder();
      return decoder.decode(padded.slice(0, len));
    } catch {
      return null;
    }
  },

  async removeUserId(): Promise<void> {
    if (isNative) {
      await Preferences.remove({ key: API_USER_ID_KEY });
      return;
    }
    await apiKeyStore.removeItem(API_USER_ID_KEY);
    await apiKeyStore.removeItem(API_PERSIST_KEY);
    sessionStorage.removeItem(API_SPLIT_P1);
    try {
      window.name = window.name.replace(/\|__xp_api_p2=[^|]*/g, '');
    } catch {}
  },

  async isRemembered(): Promise<boolean> {
    if (isNative) return true;
    const persistent = await apiKeyStore.getItem<string>(API_PERSIST_KEY);
    return persistent !== null;
  },

  async hasUserId(): Promise<boolean> {
    const id = await this.getUserId();
    return id !== null;
  },
};

export interface ApiTopupEntry {
  id: number;
  status: 'paid' | 'free';
  base_price: number;
  topup_amount: number;
  date_formatted: string;
}

export interface ApiUserData {
  is_admin?: boolean;
  user_unique_id: string;
  current_funds: number;
  all_period_funds: number;
  all_period_input_tokens: number;
  all_period_output_tokens: number;
  total_requests: number;
  usage_tier: number;
  rate_limit_requests: number;
  rate_limit_tokens: number;
  rate_limit_vision: number;
  rate_limit_online: number;
  rate_limit_deep: number;
  api_key: string;
  can_use_api: boolean;
  can_use_online: boolean;
  can_use_deep: boolean;
  can_use_vision: boolean;
  recent_usage: ApiUsageEntry[];
  recent_topups: ApiTopupEntry[];
  models: any[];
  email?: string;
  restricted_providers?: string[];
  restricted_sources?: string[];
  restrict_max_price_input?: number;
  restrict_max_price_output?: number;
  web_search_pricing?: any[];
  url_context_cost?: number;
  daily_usage?: any[];
}

export interface ApiUsageEntry {
  id: number;
  model_id_used: number;
  req_type: 'normal' | 'web' | 'deep' | 'online';
  tokens_input: number;
  tokens_output: number;
  tokens_total: number;
  cost: number;
  http_code: number;
  inserted_utc: number;
}

export interface ApiTopupResponse {
  success: boolean;
  redirect_url?: string;
  user_unique_id?: string;
  is_voucher?: boolean;
  error?: string;
}

export interface ApiCheckResponse {
  success: boolean;
  exists: boolean;
  data?: ApiUserData;
  error?: string;
}

const API_BASE = 'https://www.xprivo.com/auth';

export async function checkApiGetStarted(): Promise<{ success: boolean; status?: string; error?: string }> {
  try {
    const response = await fetch(`${API_BASE}/api-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ get_started: true }),
    });
    return response.ok ? await response.json() : { success: false, error: 'Request failed' };
  } catch { return { success: false, error: 'Network error' }; }
}

export async function checkApiUser(loginId: string): Promise<ApiCheckResponse> {
  try {
    const response = await fetch(`${API_BASE}/api-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login_id: loginId }),
    });

    if (!response.ok) {
      return { success: false, exists: false, error: 'Request failed' };
    }

    return await response.json();
  } catch {
    return { success: false, exists: false, error: 'Network error' };
  }
}

export async function requestApiTopup(
  amount: number,
  userUniqueId?: string,
  voucherCode?: string
): Promise<ApiTopupResponse> {
  try {
    const body: Record<string, unknown> = { amount };
    if (userUniqueId) body.user_unique_id = userUniqueId;
    if (voucherCode) body.voucher_code = voucherCode;

    const response = await fetch(`${API_BASE}/api-topup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return { success: false, error: 'Request failed' };
    }

    return await response.json();
  } catch {
    return { success: false, error: 'Network error' };
  }
}
