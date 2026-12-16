import React, { useState, useEffect, useCallback } from 'react';
import { X, ArrowLeft, Eye, EyeOff, Copy, Check, AlertTriangle, Loader2, Zap, CreditCard, Blocks, ChevronRight, Tag, Mail, ShieldAlert, Cpu, BrainCircuit, Image as ImageIcon, Volume2, Mic, Leaf, ExternalLink, ShieldCheck, Server, Globe as Globe2, Info, MessageCircleWarning, Video, FileText, Calendar, Activity, Timer, RefreshCw, Link, MessageSquare, Code, Bitcoin } from 'lucide-react';
import { Portal } from '../UI/Portal';
import { useTranslation } from '../../hooks/useTranslation';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import localforage from 'localforage';
import { SETUP_CONFIG } from '../../config/setup';

interface ApiDashboardViewProps {
  isOpen: boolean;
  onClose: () => void;
}

type ViewState = 'loading' | 'welcome' | 'topup_first' | 'dashboard';

const TOPUP_AMOUNTS = [10, 25, 100, 250, 500];

const getTierName = (tier: number): string => {
  if (tier <= 2) return 'Basic';
  if (tier <= 4) return 'Scale';
  return 'Enterprise';
};

const PROVIDER_OPTIONS = ['openai','anthropic','google','gemma','kimi','grok','qwen','minimax','deepseek','mistral'];
const SOURCE_OPTIONS = ['open', 'closed'];
const BUDGET_LEVELS = [0, 0.1, 0.3, 0.5, 0.8, 1.2, 1.5, 2, 4, 5, 7, 10, 50];

const EU_COUNTRIES = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];

export interface AiHoster {
  id: number;
  name: string;
  website: string | null;
  country_code: string | null;
}

export interface AiModel {
  id: number;
  model_identifier: string;
  model_source: 'open' | 'closed';
  model_provider: string;
  model_name: string;
  model_type: string;
  model_type_arr: string[];
  description?: string;
  description_de?: string;
  description_fr?: string;
  description_es?: string;
  supports_json?: boolean;
  supports_tool_calling?: boolean;
  icon_name: string | null;
  license_info: string | null;
  model_url: string | null;
  popularity: number;
  max_tokens: number;
  max_tokens_input: number;
  max_tokens_output: number;
  max_tokens_extended: number;
  price_input_million: number;
  price_output_million: number;
  price_input_million_extended: number;
  price_output_million_extended: number;
  reasoning_effort_type: string;
  reasoning_effort_arr: string[];
  supported_reasoning_levels?: string;
  is_speed_model: number;
  is_eco_model: number;
  country_code: string | null;
  hosted_in: string | null;
  is_eu_sovereign: number;
  model_deprecates: number; 
  confidential_compute?: boolean;
  hosters: AiHoster[];
  spec_input?: string;        
  spec_output?: string;      
  spec_input_arr?: string[];  
  spec_output_arr?: string[];  
  released_date?: string | null;
  speed_tps?: number | null;
  ttft?: string | null;
  latency?: string | null;
  supports_embedding?: boolean;
}

export interface ApiUsageEntry {
  id: number;
  model_id_used: number;
  req_type: 'normal' | 'web' | 'deep' | 'online' | 'auto_low' | 'auto_deep';
  tokens_input: number;
  tokens_output: number;
  tokens_total: number;
  cost: number;
  http_code: number;
  inserted_utc: number;
}

export interface ApiTopupEntry {
  id: number;
  status: 'paid' | 'free';
  base_price: number;
  topup_amount: number;
  date_formatted: string;
}

export interface ApiDailyUsageEntry {
  usage_date: string;
  model_id_used: number;
  total_requests: number;
  total_tokens_input: number;
  total_tokens_output: number;
  total_cost: number;
  total_web_used: number;
  total_deep_used: number;
}

export interface ApiUserData {
  deactivated?: number;
  is_admin?: boolean;
  user_unique_id: string;
  email: string;
  restricted_providers: string[];
  restricted_sources: string[];
  restrict_max_price_input: number;
  restrict_max_price_output: number;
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
  rate_limit_audio: number;
  api_key: string;
  can_use_api: boolean;
  can_use_online: boolean;
  can_use_deep: boolean;
  can_use_vision: boolean;
  recent_usage: ApiUsageEntry[];
  recent_topups: ApiTopupEntry[];
  daily_usage: ApiDailyUsageEntry[];
  web_search_pricing: { id: string; name: string; cost_per_1000: number }[];
  url_context_cost: number;
  models: AiModel[]; 
  api_tiers: Record<number, { spend: number, rpm: number, tpm: number, vpm: number, online: number, deep: number, audio: number }>;
}

export interface ApiCheckResponse {
  success: boolean;
  exists: boolean;
  data?: ApiUserData;
  error?: string;
}

export interface ApiTopupResponse {
  success: boolean;
  redirect_url?: string;
  user_unique_id?: string;
  is_voucher?: boolean;
  error?: string;
}

function formatCost(cost: number): string {
  return `${cost.toFixed(5)}`;
}

function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}K`;
  return tokens.toString();
}

function formatTimestamp(utc: number): string {
  const date = new Date(utc * 1000);
  return date.toLocaleString(undefined, { 
    hour: '2-digit', 
    minute: '2-digit', 
    day: '2-digit', 
    month: '2-digit', 
    year: 'numeric' 
  });
}

function getCountryDisplay(code: string | null, t: any) {
  if (!code) return null;
  const upperCode = code.toUpperCase();
  const flag = upperCode.replace(/./g, char => String.fromCodePoint(char.charCodeAt(0) + 127397));
  const isEu = EU_COUNTRIES.includes(upperCode);
  const euFlag = isEu ? ' 🇪🇺' : '';
  
  let name = upperCode;
  try {
    const displayNames = new Intl.DisplayNames(['en'], { type: 'region' });
    name = displayNames.of(upperCode) || upperCode;
  } catch (e) {}

  const transKey = `apidashboard_country_${upperCode}`;
  const translatedName = t(transKey);
  if (translatedName && translatedName !== transKey) {
    name = translatedName;
  }

  return `${flag} ${name}${euFlag}`;
}

const isNative = Capacitor.isNativePlatform();
const API_USER_ID_KEY = '__xp_api_uid';
const API_SPLIT_P1 = '__xp_api_p1';
const API_SPLIT_P2 = '__xp_api_p2';
const API_PERSIST_KEY = '__xp_api_remember';
const API_BASE = 'https://www.xprivo.com/auth';

const apiKeyStore = localforage.createInstance({ name: 'xPrivo_SecureKeys', storeName: 'api_user_keys' });

function xorBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const result = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) result[i] = a[i] ^ b[i];
  return result;
}
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}
function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  return bytes;
}

export const apiUserStorage = {
  async saveUserId(userId: string, remember: boolean = true): Promise<void> {
    if (isNative) { await Preferences.set({ key: API_USER_ID_KEY, value: userId }); return; }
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
    if (isNative) { const { value } = await Preferences.get({ key: API_USER_ID_KEY }); return value || null; }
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
      return new TextDecoder().decode(padded.slice(0, len));
    } catch { return null; }
  },
  async removeUserId(): Promise<void> {
    if (isNative) { await Preferences.remove({ key: API_USER_ID_KEY }); return; }
    await apiKeyStore.removeItem(API_USER_ID_KEY);
    await apiKeyStore.removeItem(API_PERSIST_KEY);
    sessionStorage.removeItem(API_SPLIT_P1);
    try { window.name = window.name.replace(/\|__xp_api_p2=[^|]*/g, ''); } catch {}
  },
  async isRemembered(): Promise<boolean> {
    if (isNative) return true;
    const persistent = await apiKeyStore.getItem<string>(API_PERSIST_KEY);
    return persistent !== null;
  },
  async hasUserId(): Promise<boolean> {
    const id = await this.getUserId();
    return id !== null;
  }
};

export async function checkApiGetStarted(): Promise<{ success: boolean; status?: string; error?: string }> {
  try {
    const response = await fetch(`${API_BASE}/api-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ get_started: true }),
    });
    return response.ok ? await response.json() : { success: false, error: 'Request failed' };
  } catch { return { success: false, error: 'network_error' }; }
}

export async function checkApiUser(loginId: string): Promise<ApiCheckResponse> {
  try {
    const response = await fetch(`${API_BASE}/api-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login_id: loginId }),
    });
    return response.ok ? await response.json() : { success: false, exists: false, error: 'Request failed' };
  } catch { return { success: false, exists: false, error: 'network_error' }; }
}

export async function updateApiProfile(userUniqueId: string, currentApiKey: string, payload: any): Promise<ApiCheckResponse> {
  try {
    const response = await fetch(`${API_BASE}/api-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_unique_id: userUniqueId, current_api_key: currentApiKey, action: 'update_profile', ...payload }),
    });
    return response.ok ? await response.json() : { success: false, exists: false };
  } catch { return { success: false, exists: false }; }
}

export async function regenerateApiKey(userUniqueId: string, currentApiKey: string): Promise<ApiCheckResponse> {
  try {
    const response = await fetch(`${API_BASE}/api-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_unique_id: userUniqueId, login_id: userUniqueId, current_api_key: currentApiKey, action: 'regenerate_key' }),
    });
    return response.ok ? await response.json() : { success: false, exists: false };
  } catch { return { success: false, exists: false }; }
}

export async function requestApiTopup(amount: number, userUniqueId?: string, voucherCode?: string, useCrypto: boolean = false): Promise<ApiTopupResponse> {
  try {
    const body: Record<string, unknown> = { amount };
    if (userUniqueId) body.user_unique_id = userUniqueId;
    if (voucherCode) body.voucher_code = voucherCode;
    
    const endpoint = useCrypto ? `${API_BASE}/api-topup-crypto` : `${API_BASE}/api-topup`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return response.ok ? await response.json() : { success: false, error: 'Request failed' };
  } catch { return { success: false, error: 'network_error' }; }
}

export function ApiDashboardView({ isOpen, onClose }: ApiDashboardViewProps) {
  const { t } = useTranslation();
  const [viewState, setViewState] = useState<ViewState>('loading');
  const [userData, setUserData] = useState<ApiUserData | null>(null);
  
  const [showApiKey, setShowApiKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedUserId, setCopiedUserId] = useState(false);
  
  const [isTopupLoading, setIsTopupLoading] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [loginId, setLoginId] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showLoginForm, setShowLoginForm] = useState(false);
  
  const [showCouponInput, setShowCouponInput] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [showNewUserWarning, setShowNewUserWarning] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [isGettingStarted, setIsGettingStarted] = useState(false);
  const [getStartedMsg, setGetStartedMsg] = useState<{type: 'error'|'info', text: string} | null>(null);
  const [cryptoMode, setCryptoMode] = useState(false);

  const handleGetStarted = async () => {
    setIsGettingStarted(true);
    setGetStartedMsg(null);
    const res = await checkApiGetStarted();
    setIsGettingStarted(false);

    if (res.success) {
      if (res.status === 'access_restricted') {
        setGetStartedMsg({ type: 'error', text: t('apidashboard_error_api_restricted') });
      } else if (res.status === 'waitlist') {
        setGetStartedMsg({ type: 'info', text: t('apidashboard_info_waitlist') });
      } else if (res.status === 'accepted') {
        setViewState('topup_first');
      }
    } else {
     setGetStartedMsg({ type: 'error', text: res.error === 'network_error' ? t('crypto_network_error') : res.error || t('apidashboard_error_network') });
    }
  };
  
  const loadUserData = useCallback(async () => {
    setViewState('loading');
    setError('');
    const userId = await apiUserStorage.getUserId();
    if (!userId) return setViewState('welcome');
    const result = await checkApiUser(userId);
    if (result.success && result.exists && result.data) {
      setUserData(result.data);
      setViewState('dashboard');
    } else {
      await apiUserStorage.removeUserId();
      setViewState('welcome');
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadUserData();
      setShowApiKey(false); setCopiedKey(false); setCopiedUserId(false);
      setShowLoginForm(false); setLoginId(''); setError('');
      setShowCouponInput(false); setCouponCode(''); setShowNewUserWarning(false); setCryptoMode(false);
    }
  }, [isOpen, loadUserData]);

  const handleTopup = async (amount: number, isFirstTime: boolean, isVoucher: boolean = false) => {
    if (isVoucher) {
      if (!couponCode.trim()) return;
      setIsRedeeming(true);
    } else { setIsTopupLoading(amount); }
    
    setError('');
    const userId = isFirstTime ? undefined : (await apiUserStorage.getUserId()) || undefined;
    const isNewUser = !userId;
    const result = await requestApiTopup(isVoucher ? 0 : amount, userId, isVoucher ? couponCode.trim() : undefined, cryptoMode && !isVoucher);

    if (result.success) {
      if (result.user_unique_id && isNewUser) await apiUserStorage.saveUserId(result.user_unique_id, true);
      if (result.is_voucher) {
        setCouponCode(''); setShowCouponInput(false);
        if (isNewUser) setShowNewUserWarning(true);
        await loadUserData();
      } else if (result.redirect_url) {
       window.location.href = result.redirect_url;
      }
    } else { setError(result.error === 'network_error' ? t('crypto_network_error') : result.error || t('apidashboard_error_process_failed')); }
    setIsTopupLoading(null); setIsRedeeming(false);
  };

const handleLogin = async () => {
   if (!loginId.trim()) return setError(t('apidashboard_error_no_credentials'));
    setIsLoggingIn(true); setError('');
    const result = await checkApiUser(loginId.trim());
    if (result.success && result.exists && result.data) {
      await apiUserStorage.saveUserId(loginId.trim(), rememberMe);
      setUserData(result.data);
      setViewState('dashboard');
    } else { setError(t('apidashboard_error_user_not_found')); }
    setIsLoggingIn(false);
  };

  const handleCopy = async (text: string, setCopied: (v: boolean) => void) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { setError(t('apidashboard_error_copy_failed')); }
  };

  const handleLogout = async () => {
    await apiUserStorage.removeUserId();
    setUserData(null);
    setViewState('welcome');
    window.dispatchEvent(new CustomEvent('xprivoApiLogout'));
  };

const handleProfileUpdate = async (payload: Partial<ApiUserData>) => {
    if (!userData) return;
    const result = await updateApiProfile(userData.user_unique_id, userData.api_key, payload);
    if (result.success && result.data) setUserData(result.data);
  };

const handleRegenerateKey = async () => {
    if (!userData) return;
    const result = await regenerateApiKey(userData.user_unique_id, userData.api_key);
    if (result.success && result.data) {
      setUserData(result.data);
    }
  };

  if (!isOpen) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[10002] flex flex-col bg-gray-50 dark:bg-gray-950">
        <Header onClose={onClose} viewState={viewState} onBack={viewState === 'topup_first' ? () => setViewState('welcome') : undefined} />
        <div className="flex-1 overflow-y-auto">
          {viewState === 'loading' && <LoadingView />}
          {viewState === 'welcome' && (
            <WelcomeView 
              onGetStarted={handleGetStarted} 
              isGettingStarted={isGettingStarted} 
              getStartedMsg={getStartedMsg} 
              onShowLogin={() => setShowLoginForm(true)} 
              onCancelLogin={() => setShowLoginForm(false)} 
              showLoginForm={showLoginForm} 
              loginId={loginId} 
              setLoginId={setLoginId} 
              onLogin={handleLogin} 
              isLoggingIn={isLoggingIn} 
              error={error} 
              rememberMe={rememberMe} 
              setRememberMe={setRememberMe}
              showCouponInput={showCouponInput}
              setShowCouponInput={setShowCouponInput}
              couponCode={couponCode}
              setCouponCode={setCouponCode}
              isRedeeming={isRedeeming}
              onRedeem={() => handleTopup(0, true, true)}
            />
          )}
          {viewState === 'topup_first' && (
            <TopupView amounts={TOPUP_AMOUNTS} isFirstTime={true} isLoading={isTopupLoading} error={error} onTopup={(amount: number) => handleTopup(amount, true)} showCouponInput={showCouponInput} setShowCouponInput={setShowCouponInput} couponCode={couponCode} setCouponCode={setCouponCode} isRedeeming={isRedeeming} onRedeem={() => handleTopup(0, true, true)} cryptoMode={cryptoMode} onToggleCrypto={() => setCryptoMode(!cryptoMode)} showCryptoPay={SETUP_CONFIG.api_crypto_pay === true} />
          )}
          {viewState === 'dashboard' && userData && (
            <DashboardView
              userData={userData}
              showApiKey={showApiKey} onToggleApiKey={() => setShowApiKey(!showApiKey)}
              onCopyKey={() => handleCopy(userData.api_key, setCopiedKey)} copiedKey={copiedKey}
              showNewUserWarning={showNewUserWarning} setShowNewUserWarning={setShowNewUserWarning}
              onCopyUserId={() => handleCopy(userData.user_unique_id, setCopiedUserId)} copiedUserId={copiedUserId}
              isTopupLoading={isTopupLoading} error={error}
              onTopup={(amount: number) => handleTopup(amount, false)} onLogout={handleLogout} onRefresh={loadUserData}
              showCouponInput={showCouponInput} setShowCouponInput={setShowCouponInput}
              couponCode={couponCode} setCouponCode={setCouponCode} isRedeeming={isRedeeming} onRedeem={() => handleTopup(0, false, true)}
              onProfileUpdate={handleProfileUpdate}
              onRegenerateKey={handleRegenerateKey}
              cryptoMode={cryptoMode} onToggleCrypto={() => setCryptoMode(!cryptoMode)} showCryptoPay={SETUP_CONFIG.api_crypto_pay === true}
            />
          )}
        </div>
      </div>
    </Portal>
  );
}

function Header({ onClose, viewState, onBack }: any) {
  const { t } = useTranslation();
  return (
    <div className="flex-shrink-0 flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 sticky top-0 z-10" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
      {onBack ? (
        <button onClick={onBack} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"><ArrowLeft size={18} className="text-gray-600 dark:text-gray-400" /></button>
      ) : (
        <div className="w-8 h-8 bg-gray-900 dark:bg-white rounded-lg flex items-center justify-center"><Code size={16} className="text-white dark:text-black" /></div>
      )}
      <div className="flex-1">
       <h1 className="text-base font-bold text-gray-900 dark:text-white">
          {viewState === 'welcome' ? t('api_header_welcome') : viewState === 'topup_first' ? t('api_header_get_started') : t('api_header_dashboard')}
        </h1>
      </div>
      <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"><X size={18} className="text-gray-600 dark:text-gray-400" /></button>
    </div>
  );
}

function LoadingView() {
  return <div className="flex items-center justify-center py-24"><Loader2 className="w-7 h-7 animate-spin text-blue-600" /></div>;
}

function WelcomeView({ onGetStarted, isGettingStarted, getStartedMsg, onShowLogin, onCancelLogin, showLoginForm, loginId, setLoginId, onLogin, isLoggingIn, error, rememberMe, setRememberMe, showCouponInput, setShowCouponInput, couponCode, setCouponCode, isRedeeming, onRedeem }: any) {
  const { t, language } = useTranslation();
  const [loginType, setLoginType] = useState<'userid' | 'apikey'>('userid');

  const apiDocsUrl = language === 'fr' ? 'https://api.xprivo.com/fr/docs/' : language === 'de' ? 'https://api.xprivo.com/de/docs/' : language === 'es' ? 'https://api.xprivo.com/es/docs/' : 'https://api.xprivo.com/docs/';

  const apiModelsUrl = language === 'fr' ? 'https://api.xprivo.com/fr/docs/models' : language === 'de' ? 'https://api.xprivo.com/de/docs/models' : language === 'es' ? 'https://api.xprivo.com/es/docs/models' : 'https://api.xprivo.com/docs/models';

  
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 max-w-lg mx-auto text-center">
      
      {showCouponInput ? (
        <div className="w-full max-w-xs space-y-3 mt-2">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">{t('api_redeem_coupon_title')}</h2>
          <div className="w-full flex items-center gap-2">
            <input type="text" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder={t('api_voucher_code_placeholder')} className="flex-1 px-4 py-2.5 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-sm font-mono" />
            <button onClick={onRedeem} disabled={isRedeeming || !couponCode.trim()} className="bg-gray-900 dark:bg-white dark:text-gray-900 text-white font-semibold py-2.5 px-4 rounded-lg flex items-center gap-2 text-sm">{isRedeeming ? <Loader2 size={14} className="animate-spin" /> : t('api_redeem_button')}</button>
          </div>
          {error && <p className="text-xs text-red-600 bg-red-50 dark:bg-red-900/20 p-2 rounded mt-2 text-left">{error}</p>}
          <div className="pt-4 mt-2">
            <button onClick={() => setShowCouponInput(false)} className="text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition-colors w-full text-center">
              {t('cancel')}
            </button>
          </div>
        </div>
      ) : !showLoginForm ? (
        <>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">{t('api_welcome_title')}</h2>
          <p className="text-base font-medium text-gray-600 dark:text-gray-400 mb-3">{t('api_welcome_subtitle')}</p>
          <p className="text-sm text-gray-500 dark:text-gray-500 mb-8 leading-relaxed max-w-md">{t('api_welcome_desc')}</p>
          
          {isNative ? (
            <div className="w-full max-w-xs p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-200 dark:border-blue-800 text-left shadow-sm">
              <div className="flex items-start gap-3">
                <ExternalLink className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-blue-900 dark:text-blue-300 mb-1">
                     {t('api_manage_web_title')}
                  </p>
                  <p className="text-xs text-blue-800/90 dark:text-blue-400/90 leading-relaxed">
                   {t('apidashboard_native_signup_p1')}<strong>xprivo.com</strong>{t('apidashboard_native_signup_p2')}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <>
              <button onClick={onGetStarted} disabled={isGettingStarted} className="w-full max-w-xs bg-blue-600 hover:bg-blue-700 dark:bg-white dark:hover:bg-gray-200 text-white dark:text-black font-bold py-4 px-8 rounded-xl transition-all shadow-lg text-base flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed">
                {isGettingStarted ? <Loader2 size={20} className="animate-spin" /> : null}
                 {t('api_get_started_button')}
              </button>
              
              {getStartedMsg && (
                <div className={`mt-4 px-4 py-3 rounded-lg text-sm w-full max-w-xs ${getStartedMsg.type === 'error' ? 'bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400 border border-red-200 dark:border-red-900/50' : 'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50'}`}>
                  {getStartedMsg.text}
                </div>
              )}
            </>
          )}

          <div className="mt-6 w-full max-w-xs flex flex-col items-center gap-4">
            <button onClick={onShowLogin} className="text-sm text-gray-500 hover:text-blue-600 transition-colors">
              {t('api_already_user')} <span className="font-semibold underline">{t('api_login_link')}</span>
            </button>
            {!isNative && (
              <button onClick={() => setShowCouponInput(true)} className="flex items-center gap-2 text-sm text-gray-500 hover:text-blue-600 transition-colors">
                <Tag size={16} /> {t('api_have_coupon')}
              </button>
            )}
            <a 
              href={apiDocsUrl} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="flex items-center gap-2 text-base text-blue-600 dark:text-white hover:text-blue-800 dark:hover:text-gray-200 transition-colors underline"
            >
              <FileText size={16} className="flex-shrink-0" /> {t('api_docs_infos')}
            </a>
            <a 
              href={apiModelsUrl} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="flex items-center gap-2 text-base text-blue-600 dark:text-white hover:text-blue-800 dark:hover:text-gray-200 transition-colors underline"
            >
              <Cpu size={16} className="flex-shrink-0" /> {t('available_models')} <ExternalLink size={16} className="flex-shrink-0" />
            </a>
          </div>
        </>
      ) : (
        <div className="w-full max-w-xs space-y-3 mt-2">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">{t('api_login_title')}</h2>
          
          <div className="flex p-1 bg-gray-100 dark:bg-gray-800 rounded-lg">
            <button onClick={() => { setLoginType('userid'); setLoginId(''); }} className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${loginType === 'userid' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}>{t('api_login_userid_tab')}</button>
            <button onClick={() => { setLoginType('apikey'); setLoginId(''); }} className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${loginType === 'apikey' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}>{t('api_login_apikey_tab')}</button>
          </div>
          
          <input type="text" value={loginId} onChange={(e) => setLoginId(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onLogin()} placeholder={loginType === 'userid' ? "xp-..." : "sk-xp-..."} className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-sm font-mono" />
          
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <div
              onClick={() => setRememberMe(!rememberMe)}
              className={`w-5 h-5 flex-shrink-0 rounded border-2 flex items-center justify-center transition-colors ${rememberMe ? 'bg-blue-600 border-blue-600' : 'bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600'}`}
            >
              {rememberMe && <Check size={12} className="text-white" strokeWidth={3} />}
            </div>
            <span className="text-xs text-gray-600 dark:text-gray-400 text-left">{t('api_remember_me')}</span>
          </label>
          
          {error && <p className="text-xs text-red-600 bg-red-50 dark:bg-red-900/20 p-2 rounded">{error}</p>}
          
          <button onClick={onLogin} disabled={isLoggingIn} className="w-full bg-gray-900 dark:bg-white dark:text-gray-900 text-white font-semibold py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 text-sm mt-2">
            {isLoggingIn && <Loader2 size={14} className="animate-spin" />} {t('api_login_link')}
          </button>

          <div className="pt-4 mt-2">
            <button onClick={onCancelLogin} className="text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition-colors w-full text-center">
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TopupView({ amounts, isFirstTime, isLoading, error, onTopup, showCouponInput, setShowCouponInput, couponCode, setCouponCode, isRedeeming, onRedeem, cryptoMode, onToggleCrypto, showCryptoPay }: any) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center px-6 py-10 max-w-lg mx-auto">
      <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center mb-5 shadow-lg shadow-emerald-600/20"><CreditCard size={24} className="text-white" /></div>
      <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2 text-center">
        {cryptoMode ? t('crypto_api_title') : isFirstTime ? t('api_purchase_credits_title') : t('api_topup_credits_title')}
      </h2>
      <p className="text-sm text-gray-500 text-center mb-2"> {t('api_topup_desc')}</p>
      
      {!showCouponInput ? (
        <>
          <div className="w-full space-y-3 mt-8">
            {amounts.map((amount: number) => (
              <button key={amount} onClick={() => onTopup(amount)} disabled={isLoading !== null || isRedeeming} className="w-full flex items-center justify-between px-5 py-4 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/20 transition-all group disabled:opacity-60 bg-white dark:bg-gray-900">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center group-hover:bg-blue-100 dark:group-hover:bg-blue-900/30 transition-colors"><Zap size={18} className="text-gray-600 dark:text-gray-400 group-hover:text-blue-600 transition-colors" /></div>
                  <span className="text-base font-bold text-gray-900 dark:text-white">{amount}&euro; {t('api_credits_suffix')}</span>
                </div>
                {isLoading === amount ? <Loader2 size={16} className="animate-spin text-blue-600" /> : <ChevronRight size={16} className="text-gray-400 group-hover:text-blue-600 transition-colors" />}
              </button>
            ))}
          </div>
          <div className="w-full mt-6 pt-6 border-t border-gray-200 dark:border-gray-800 flex flex-col items-center gap-3">
            <button onClick={() => setShowCouponInput(true)} className="flex items-center gap-2 text-sm text-gray-500 hover:text-blue-600"><Tag size={16} /> {t('api_have_coupon')}</button>
            {showCryptoPay && (
              <>
                {cryptoMode ? (
                  <button onClick={onToggleCrypto} className="flex items-center gap-2 text-sm text-gray-500 hover:text-red-600 dark:text-gray-400 dark:hover:text-red-400 transition-colors">
                    <X size={16} /> {t('crypto_exit_payment')}
                  </button>
                ) : (
                  <button onClick={onToggleCrypto} className="flex items-center gap-2 text-sm text-gray-500 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400 transition-colors">
                    <Bitcoin size={16} /> {t('crypto_pay_button')}
                  </button>
                )}
              </>
            )}
          </div>
        </>
      ) : (
        <div className="w-full mt-8 flex flex-col items-center">
          <div className="w-full flex items-center gap-2">
            <input type="text" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder={t('api_voucher_code_placeholder')} className="flex-1 px-4 py-2.5 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-sm font-mono" />
            <button onClick={onRedeem} disabled={isRedeeming || !couponCode.trim()} className="bg-gray-900 dark:bg-white dark:text-gray-900 text-white font-semibold py-2.5 px-4 rounded-lg flex items-center gap-2 text-sm">{isRedeeming ? <Loader2 size={14} className="animate-spin" /> : t('api_redeem_button')}</button>
          </div>
          <div className="pt-4 mt-2 w-full">
            <button onClick={() => setShowCouponInput(false)} className="text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition-colors w-full text-center">
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
      {error && <div className="mt-4 w-full p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 rounded-lg"><p className="text-sm text-red-700 text-center">{error}</p></div>}
    </div>
  );
}

function DashboardView({ userData, showApiKey, onToggleApiKey, onCopyKey, copiedKey, showNewUserWarning, setShowNewUserWarning, onCopyUserId, copiedUserId, isTopupLoading, error, onTopup, onLogout, onRefresh, showCouponInput, setShowCouponInput, couponCode, setCouponCode, isRedeeming, onRedeem, onProfileUpdate, onRegenerateKey, cryptoMode, onToggleCrypto, showCryptoPay }: any) {
  const { t, language } = useTranslation();
  const apiDocsUrl = language === 'fr' ? 'https://api.xprivo.com/fr/docs/' : language === 'de' ? 'https://api.xprivo.com/de/docs/' : 'https://api.xprivo.com/docs/';
  const lowFunds = userData.current_funds < 1.5;
  const [showRegenerateConfirm, setShowRegenerateConfirm] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [regenerateSuccess, setRegenerateSuccess] = useState(false);
  const [showTiersInfo, setShowTiersInfo] = useState(false);
  
  return (
    <div className="px-4 py-6 max-w-2xl mx-auto space-y-6">
      
      {showNewUserWarning && ( 
        <div className="p-5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 shadow-lg relative overflow-hidden">
          <button onClick={() => setShowNewUserWarning(false)} className="absolute top-3 right-3 text-amber-600/50 hover:text-amber-600"><X size={18} /></button>
          <div className="flex items-start gap-3">
            <div className="mt-0.5 text-amber-600"><AlertTriangle size={24} /></div>
            <div className="flex-1">
              <h3 className="text-base font-bold text-amber-800 dark:text-amber-300 mb-1">{t('api_warning_userid_title')}</h3>
              <p className="text-sm text-amber-700 dark:text-amber-400/90 mb-4 leading-relaxed">{t('api_warning_userid_desc')}</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 px-3 py-2.5 rounded-lg bg-white/60 dark:bg-amber-900/40 border border-amber-200 dark:border-amber-700 font-mono text-sm text-amber-900 dark:text-amber-100 overflow-hidden break-all select-all">{userData.user_unique_id}</div>
                <button onClick={onCopyUserId} className={`px-4 py-2 flex items-center justify-center gap-2 rounded-lg font-semibold text-sm ${copiedUserId ? 'bg-emerald-500 text-white' : 'bg-amber-600 hover:bg-amber-700 text-white'}`}>
                  {copiedUserId ? <Check size={16} /> : <Copy size={16} />} {copiedUserId ? t('api_copied') : t('api_copy')}
                </button>
                <small>{t('api_warning_userid_note')}</small>
              </div>
            </div>
          </div>
        </div>
      )}

      {userData.is_admin && <EmailCard email={userData.email} onSave={(email) => onProfileUpdate({ email })} />}

      <div className={`p-5 rounded-xl border ${lowFunds ? 'border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20' : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900'}`}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide">{t('api_balance')}</h3>
          <button onClick={onRefresh} className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-medium">{t('api_refresh')}</button>
        </div>
        <div className="flex items-baseline gap-1">
          <span className="text-3xl font-extrabold text-gray-900 dark:text-white">{userData.current_funds.toFixed(2)}</span>
          <span className="text-lg text-gray-500">&euro;</span>
        </div>
        {lowFunds && (
          <div className="mt-3 flex items-center gap-2 text-amber-700 dark:text-amber-400">
            <AlertTriangle size={14} className="flex-shrink-0" />
            <span className="text-xs font-medium">{t('api_low_funds_warning')}</span>
          </div>
        )}
      </div>

      <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide mb-3">{t('api_topup_section')}</h3>
        {!userData.is_admin ? (
          <div className="py-4 text-center">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{t('api_admin_topup_only')}</p>
          </div>
        ) : isNative ? (
          <div className="py-4 text-center">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
            {t('api_topup_browser_only')}
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {TOPUP_AMOUNTS.map((amount: number) => (
            <button
              key={amount}
              onClick={() => onTopup(amount)}
              disabled={isTopupLoading !== null || isRedeeming}
              className="flex-1 min-w-[60px] px-3 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-blue-400 dark:hover:border-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 text-sm font-bold text-gray-900 dark:text-white transition-all disabled:opacity-50 flex items-center justify-center gap-1"
            >
              {isTopupLoading === amount ? <Loader2 size={14} className="animate-spin" /> : `${amount}\u20AC`}
            </button>
          ))}
        </div>
        
        <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
          {!showCouponInput ? (
            <>
            <button
              onClick={() => setShowCouponInput(true)}
              className="text-xs font-medium text-gray-500 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400 transition-colors flex items-center gap-1"
            >
              <Tag size={12} />
              {t('api_have_coupon')}
            </button>
            {showCryptoPay && (
              <div className="mt-2">
                {cryptoMode ? (
                  <button onClick={onToggleCrypto} className="text-xs font-medium text-gray-500 hover:text-red-600 dark:text-gray-400 dark:hover:text-red-400 transition-colors flex items-center gap-1">
                    <X size={12} /> {t('crypto_exit_payment')}
                  </button>
                ) : (
                  <button onClick={onToggleCrypto} className="text-xs font-medium text-gray-500 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400 transition-colors flex items-center gap-1">
                    <Bitcoin size={12} /> {t('crypto_pay_button')}
                  </button>
                )}
              </div>
            )}
            </>
          ) : (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder={t('api_voucher_code_placeholder')}
                className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-mono"
              />
              <button
                onClick={onRedeem}
                disabled={isRedeeming || !couponCode.trim()}
                className="bg-gray-900 dark:bg-white dark:text-gray-900 text-white font-medium py-2 px-3 rounded-lg transition-colors hover:bg-gray-800 dark:hover:bg-gray-100 disabled:opacity-50 text-xs flex items-center gap-1"
              >
                {isRedeeming ? <Loader2 size={12} className="animate-spin" /> : t('api_redeem_button')}
              </button>
            </div>
              )}
            </div>
            
            {error && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
          </>
        )}
      </div>

<div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide">{t('api_api_key_label')}</h3>
        </div>
        
        {!userData.is_admin ? (
          <div className="py-4 text-center">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
              {t('errorOverlay_adminRestricted_title')}
            </p>
          </div>
        ) : showRegenerateConfirm ? (
          <div className="flex flex-col items-center justify-center py-2 text-center">
            <AlertTriangle size={24} className="text-red-500 mb-2" />
            <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-1">{t('api_are_you_sure')}</h4>
            <p className="text-xs text-gray-600 dark:text-gray-400 mb-4 max-w-sm leading-relaxed">
              {t('api_delete_key_warning')}
            </p>
            <div className="flex gap-2 w-full max-w-xs">
              <button onClick={() => setShowRegenerateConfirm(false)} className="flex-1 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg text-sm font-medium transition-colors">
                 {t('cancel')}
              </button>
              <button 
                onClick={async () => {
                  setIsRegenerating(true);
                  await onRegenerateKey();
                  setIsRegenerating(false);
                  setShowRegenerateConfirm(false);
                  setRegenerateSuccess(true);
                  if (!showApiKey) onToggleApiKey();
                  setTimeout(() => setRegenerateSuccess(false), 5000);
                }}
                disabled={isRegenerating}
                className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors flex justify-center items-center gap-2"
              >
                {isRegenerating ? <Loader2 size={14} className="animate-spin" /> : t('api_yes_replace')}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <div className="flex-1 px-3 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 font-mono text-sm text-gray-700 dark:text-gray-300 overflow-hidden">
                {showApiKey ? userData.api_key : '\u2022'.repeat(32)}
              </div>
              <button onClick={onToggleApiKey} className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                {showApiKey ? <EyeOff size={16} className="text-gray-500" /> : <Eye size={16} className="text-gray-500" />}
              </button>
              <button onClick={onCopyKey} className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                {copiedKey ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} className="text-gray-500" />}
              </button>
            </div>
            <div className="mt-3 flex justify-end">
              <button onClick={() => setShowRegenerateConfirm(true)} className="text-xs text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 font-medium flex items-center gap-1 transition-colors">
                <RefreshCw size={12} /> {t('api_delete_gen_key')}
              </button>
            </div>
            
            {regenerateSuccess && (
              <div className="mt-3 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2 rounded-lg border border-emerald-100 dark:border-emerald-800/50">
                <Check size={14} /> {t('api_key_changed_success')}
              </div>
            )}
          </>
        )}
      </div>

      {userData.models && userData.models.length > 0 && (
        <ModelsCard models={userData.models} apiKey={userData.api_key} />
      )}

      <WebSearchCard pricing={userData.web_search_pricing} />

      <UrlContextCard cost={userData.url_context_cost} />

      <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide mb-4">{t('api_account_label')}</h3>
        <div className="grid grid-cols-2 gap-4">
          <div><p className="text-xs text-gray-500 mb-0.5">{t('api_usage_tier')}</p><p className="text-sm font-bold text-gray-900 dark:text-white">{userData.usage_tier} - {getTierName(userData.usage_tier)}</p></div>
          <div><p className="text-xs text-gray-500 mb-0.5">{t('api_total_requests')}</p><p className="text-sm font-bold text-gray-900 dark:text-white">{userData.total_requests.toLocaleString()}</p></div>
          <div><p className="text-xs text-gray-500 mb-0.5">{t('api_all_time_spend')}</p><p className="text-sm font-bold text-gray-900 dark:text-white">{userData.all_period_funds.toFixed(2)}&euro;</p></div>
          <div><p className="text-xs text-gray-500 mb-0.5">{t('api_total_tokens')}</p><p className="text-sm font-bold text-gray-900 dark:text-white">{formatTokens(userData.all_period_input_tokens + userData.all_period_output_tokens)}</p></div>
        </div>
      </div>


      <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide">{t('api_rate_limits')}</h3>
          <button 
            onClick={() => setShowTiersInfo(!showTiersInfo)}
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 transition-all"
          >
            {t('increase_rate_limits_cta')}
            <ChevronRight size={14} className={`transition-transform duration-200 ${showTiersInfo ? 'rotate-90' : ''}`} />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <RateLimitItem label={t('api_rate_limit_requests')} value={userData.rate_limit_requests} />
          <RateLimitItem label={t('api_rate_limit_tokens')} value={userData.rate_limit_tokens} />
          <RateLimitItem label={t('api_rate_limit_vision')} value={userData.rate_limit_vision} />
          <RateLimitItem label={t('api_rate_limit_online')} value={userData.rate_limit_online} />
          <RateLimitItem label={t('api_rate_limit_deep')} value={userData.rate_limit_deep} />
          <RateLimitItem label="Audio" value={userData.rate_limit_audio} />
        </div>

        {showTiersInfo && userData.api_tiers && (
          <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-800 animate-in fade-in slide-in-from-top-2">
            <p className="text-xs text-gray-600 dark:text-gray-400 mb-4 leading-relaxed">
             {t('rate_limits_based_account')}<br/>
              <strong className="text-gray-800 dark:text-gray-200">{t('increase_rate_limit_contact')}</strong>
            </p>
            
            <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
              <table className="w-full text-left text-xs text-gray-600 dark:text-gray-400">
                <thead className="bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">{t('rate_limit_tier')}</th>
                    <th className="px-3 py-2.5 font-semibold">{t('rate_limit_total_spent')}</th>
                    <th className="px-3 py-2.5 font-semibold text-right">RPM</th>
                    <th className="px-3 py-2.5 font-semibold text-right">TPM</th>
                    <th className="px-3 py-2.5 font-semibold text-right">VPM</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Online</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Deep</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Audio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {Object.entries(userData.api_tiers).map(([tier, limits]: any) => {
                    const isCurrent = Number(tier) === userData.usage_tier;
                    return (
                      <tr key={tier} className={isCurrent ? "bg-blue-50/50 dark:bg-blue-900/10" : ""}>
                        <td className="px-3 py-2 font-medium flex items-center gap-1.5">
                          {t('rate_limit_tier')} {tier} {isCurrent && <span className="text-[9px] bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300 px-1 py-0.5 rounded font-bold uppercase tracking-wide">{t('rate_limit_currently')}</span>}
                        </td>
                        <td className="px-3 py-2">{limits.spend}€</td>
                        <td className="px-3 py-2 text-right">{limits.rpm.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right">{limits.tpm.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right">{limits.vpm.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right">{limits.online.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right">{limits.deep.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right">{limits.audio.toLocaleString()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide mb-4">{t('api_7_day_usage')}</h3>
        <DailyUsageOverview dailyUsage={userData.daily_usage} models={userData.models} />
      </div>
      
      <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide mb-4">{t('api_recent_requests')}</h3>
        {userData.recent_usage.length === 0 ? (
          <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-4">{t('api_no_requests')}</p>
        ) : (
          <RecentRequestsTable usage={userData.recent_usage} models={userData.models} />
        )}
      </div>


      {userData.is_admin && (
        <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
          <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide mb-4">{t('api_recent_topups')}</h3>
          {userData.recent_topups && userData.recent_topups.length === 0 ? (
          <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-4">{t('api_no_topups')}</p>
        ) : (
          <div className="space-y-2">
            {userData.recent_topups?.map((entry: any) => (
              <TopupRow key={entry.id} entry={entry} />
            ))}
          </div>
        )}
        </div>
      )}

     {userData.is_admin && (
        <RestrictionsCard 
          providers={userData.restricted_providers}
        sources={userData.restricted_sources} 
        maxInput={userData.restrict_max_price_input}
        maxOutput={userData.restrict_max_price_output}
        onSave={(restricted_providers, restricted_sources, restrict_max_price_input, restrict_max_price_output) => 
          onProfileUpdate({ restricted_providers, restricted_sources, restrict_max_price_input, restrict_max_price_output })
        } 
        />
      )}

      <div className="flex justify-center w-full">
        <a 
          href={apiDocsUrl} 
          target="_blank" 
          rel="noopener noreferrer" 
          className="flex items-center gap-2 text-base text-blue-600 dark:text-white hover:text-blue-800 dark:hover:text-gray-200 transition-colors underline"
        >
          <FileText size={16} className="flex-shrink-0" /> {t('api_docs_infos')}
        </a>
      </div>
      
      <div className="p-5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20 text-center flex flex-col items-center">
        <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center mb-3 text-emerald-600 dark:text-emerald-400">
          <ShieldCheck size={20} />
        </div>
        <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-1">{t('api_privacy_first')}</h4>
        <p className="text-xs text-gray-600 dark:text-gray-400">{t('api_privacy_desc')}</p>
      </div>

      <div className="flex justify-center pb-6">
        <button onClick={onLogout} className="text-sm text-gray-400 hover:text-red-600 transition-colors">{t('api_sign_out')}</button>
      </div>
    </div>
  );
}

function EmailCard({ email: initialEmail, onSave }: { email: string, onSave: (val: string) => void }) {
  const { t } = useTranslation();
  const [val, setVal] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [isInvalid, setIsInvalid] = useState(false);

  const handleSave = async () => {
    if (val.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      setIsInvalid(true);
      return;
    }
    setLoading(true);
    await onSave(val);
    setLoading(false);
    setSaved(true); 
    setTimeout(() => setSaved(false), 2000);
  };
  return (
    <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col h-full justify-between">
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Mail size={16} className="text-blue-500" />
          <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200 uppercase tracking-wide">{t('api_email_notifications')}</h3>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{t('api_email_desc')}</p>
        
        {!initialEmail && (
          <div className="mb-3 flex gap-2 items-start p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 text-xs">
            <ShieldAlert size={14} className="mt-0.5 flex-shrink-0" />
            <p>{t('api_email_recommendation')}</p>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 mt-auto">
        <input 
          type="email" 
          value={val} 
          onChange={(e) => { setVal(e.target.value); setIsInvalid(false); }} 
          placeholder={t('apidashboard_email_placeholder')}
          className={`flex-1 px-3 py-2 text-sm border ${isInvalid ? 'border-red-500 outline-none ring-1 ring-red-500' : 'border-gray-300 dark:border-gray-700'} rounded-lg bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white`}
        />
        <button 
          onClick={handleSave} 
          disabled={loading || val === initialEmail} 
          className={`px-3 py-2 min-w-[2.5rem] flex items-center justify-center text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 ${
            saved ? 'bg-green-500 hover:bg-green-600' : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
        </button>
      </div>
    </div>
  );
}

function RestrictionsCard({ providers, sources, maxInput, maxOutput, onSave }: { providers: string[], sources: string[], maxInput: number, maxOutput: number, onSave: (p: string[], s: string[], mi: number, mo: number) => void }) {
  const { t } = useTranslation();
  const [selProv, setSelProv] = useState<string[]>(providers || []);
  const [selSrc, setSelSrc] = useState<string[]>(sources || []);
  const [selMaxIn, setSelMaxIn] = useState<number>(maxInput || 0);
  const [selMaxOut, setSelMaxOut] = useState<number>(maxOutput || 0);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  const toggleList = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter(i => i !== item) : [...list, item]);
  };

  const handleSave = async () => {
    setLoading(true);
    await onSave(selProv, selSrc, selMaxIn, selMaxOut);
    setLoading(false);
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  };

  const hasChanges = JSON.stringify(selProv.sort()) !== JSON.stringify(providers.sort()) || 
                     JSON.stringify(selSrc.sort()) !== JSON.stringify(sources.sort()) ||
                     selMaxIn !== maxInput || 
                     selMaxOut !== maxOutput;

  return (
    <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col h-full">
      <div className="flex items-center gap-2 mb-3">
        <Cpu size={16} className="text-rose-500" />
        <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200 uppercase tracking-wide">{t('api_restrict_models')}</h3>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">{t('api_restrict_desc')}</p>
      
      <div className="space-y-4 mb-4 flex-1">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 dark:bg-gray-800/30 p-3 rounded-lg border border-gray-100 dark:border-gray-800">
          <div>
            <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5 block">{t('api_block_input_cost')}</label>
            <select 
              value={selMaxIn} 
              onChange={e => setSelMaxIn(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white"
            >
              {BUDGET_LEVELS.map(val => (
                 <option key={`in-${val}`} value={val}>
                {val === 0 ? t('api_no_limit') : `${val}€ ${t('api_per_1m_tokens')}`}
              </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5 block">{t('api_block_output_cost')}</label>
            <select 
              value={selMaxOut} 
              onChange={e => setSelMaxOut(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white"
            >
              {BUDGET_LEVELS.map(val => (
               <option key={`out-${val}`} value={val}>
                {val === 0 ? t('api_no_limit') : `${val}€ ${t('api_per_1m_tokens')}`}
              </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5 block">{t('api_block_providers')}</span>
          <div className="flex flex-wrap gap-1.5">
            {PROVIDER_OPTIONS.map(p => (
              <button 
                key={p} 
                onClick={() => toggleList(selProv, setSelProv, p)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${selProv.includes(p) ? 'bg-rose-100 border-rose-300 text-rose-800 dark:bg-rose-900/40 dark:border-rose-700 dark:text-rose-300' : 'bg-gray-50 border-gray-200 text-gray-600 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-400 hover:border-gray-300'}`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5 block">{t('api_block_source')}</span>
          <div className="flex flex-wrap gap-1.5">
            {SOURCE_OPTIONS.map(s => (
              <button 
                key={s} 
                onClick={() => toggleList(selSrc, setSelSrc, s)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${selSrc.includes(s) ? 'bg-rose-100 border-rose-300 text-rose-800 dark:bg-rose-900/40 dark:border-rose-700 dark:text-rose-300' : 'bg-gray-50 border-gray-200 text-gray-600 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-400 hover:border-gray-300'}`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      <button 
        onClick={handleSave} 
        disabled={loading || !hasChanges} 
        className="w-full py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 flex justify-center items-center h-10 mt-auto"
      >
        {loading ? <Loader2 size={18} className="animate-spin" /> : saved ? <Check size={18} /> : t('api_save_restrictions')}
      </button>
    </div>
  );
}

function WebSearchCard({ pricing }: { pricing: { id: string; name: string; cost_per_1000: number }[] }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const getStrength = (id: string) => {
    const map: Record<string, number> = { 'low': 1, 'medium': 2, 'high': 3, 'deep': 4, 'deeper': 5, 'deeper_max': 6, 'auto_low': 4, 'auto_deep': 6 };
    return map[id] || 0;
  };

  const snippet = `extra_body={
    "web_search": "medium", 
    "web_search_lang": "en", 
    "include_citation": true
}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="p-5 rounded-xl border border-blue-200 dark:border-blue-900/40 bg-gradient-to-b from-white to-blue-50/20 dark:from-gray-900 dark:to-blue-950/10 shadow-sm">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
          <Globe2 size={20} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">{t('api_web_search_title')}</h3>
          <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">{t('api_eu_sovereign_infra')}</p>
        </div>
      </div>

      <div className="text-sm text-gray-600 dark:text-gray-400 mb-5 leading-relaxed space-y-2">
        <p>
          {t('api_web_search_desc1')}
        </p>
        <p>
           {t('api_web_search_desc2')}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        {pricing.map((tier) => {
  const level = getStrength(tier.id);

 const tierTitles: Record<string, string> = {
    low: t('api_search_low'),
    medium: t('api_search_medium'),
    high: t('api_search_high'),
    deep: t('api_search_deep'),
    deeper: t('api_search_deeper'),
    deeper_max: t('api_search_deeper_max'),
    auto_low: t('api_search_auto_low'),
    auto_deep: t('api_search_auto_deep')
  };

  const displayTitle = tierTitles[tier.id] || tier.id;

  return (
    <div 
      key={tier.id} 
      className="bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl p-4 flex flex-col justify-between hover:border-blue-400 transition-colors shadow-sm"
    >
      <div className="flex flex-col gap-1.5 mb-4">
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
          {displayTitle}
        </h4>
        <div className="flex items-center gap-1.5">
          <code className="text-[11px] font-mono bg-gray-100 dark:bg-gray-900 px-2 py-0.5 rounded text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 select-all">
            "web_search": "{tier.id}"
          </code>
        </div>
      </div>

      <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-100 dark:border-gray-700/50">
        <div className="flex gap-1">
          {[...Array(6)].map((_, i) => (
            <div 
              key={i} 
              className={`w-1.5 h-1.5 rounded-full transition-colors ${i < level ? 'bg-blue-500' : 'bg-gray-200 dark:bg-gray-600'}`} 
            />
          ))}
        </div>
        <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
          {(tier.cost_per_1000 * 1000).toFixed(2)}€ <span className="font-normal text-gray-400">/ 1k*</span>
        </span>
      </div>
    </div>
  );
})}
      </div>

      <div className="bg-[#1e1e1e] rounded-lg overflow-hidden mb-4">
        <div className="flex justify-between items-center px-3 py-2 bg-[#2d2d2d]">
          <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">{t('api_usage_snippet')}</span>
          <button onClick={handleCopy} className="text-gray-400 hover:text-white transition-colors">
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          </button>
        </div>
        <pre className="p-3 text-[11px] font-mono text-blue-300 overflow-x-auto">
          <code>{snippet}</code>
        </pre>
      </div>

      <a 
        href="https://api.xprivo.com/docs/" 
        target="_blank" 
        rel="noopener noreferrer" 
        className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-gray-900 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-all"
      >
        <FileText size={16} /> {t('api_api_documentation')}
      </a>
      <div className="text-[12px] text-gray-600 dark:text-gray-400 mb-1 mt-4 leading-relaxed space-y-2">
        {t('api_web_search_disclaimer')}
      </div>
    </div>
  );
}

function UrlContextCard({ cost }: { cost: number }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const snippet = `extra_body={
    "url_context": [
        "https://example.com/documentation",
        "https://example.com/news-article"
    ]
}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="p-5 rounded-xl border border-indigo-200 dark:border-indigo-900/40 bg-gradient-to-b from-white to-indigo-50/10 dark:from-gray-900 dark:to-indigo-950/10 shadow-sm mt-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-600/20">
          <Link size={20} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">{t('api_url_context_title')}</h3>
          <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">{t('api_url_context_subtitle')}</p>
        </div>
      </div>

      <div className="text-sm text-gray-600 dark:text-gray-400 mb-5 leading-relaxed space-y-2">
        <p>
          {t('api_url_context_desc')}
        </p>
      </div>

      <div className="bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl p-4 flex items-center justify-between hover:border-indigo-400 transition-colors shadow-sm mb-6">
        <div className="flex flex-col gap-1.5">
          <h4 className="text-sm font-semibold text-gray-900 dark:text-white">{t('api_processing_cost')}</h4>
          <code className="text-[11px] font-mono bg-gray-100 dark:bg-gray-900 px-2 py-0.5 rounded text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 select-all w-max">
            "url_context": [...]
          </code>
        </div>
        <div className="text-right">
          <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
            {(cost * 1000).toFixed(2)}€ <span className="font-normal text-gray-400 text-xs">/ 1k URLs*</span>
          </span>
        </div>
      </div>

      <div className="bg-[#1e1e1e] rounded-lg overflow-hidden mb-4">
        <div className="flex justify-between items-center px-3 py-2 bg-[#2d2d2d]">
          <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">{t('api_usage_snippet')}</span>
          <button onClick={handleCopy} className="text-gray-400 hover:text-white transition-colors">
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          </button>
        </div>
        <pre className="p-3 text-[11px] font-mono text-indigo-300 overflow-x-auto">
          <code>{snippet}</code>
        </pre>
      </div>

      <div className="text-[12px] text-gray-600 dark:text-gray-400 mb-1 mt-4 leading-relaxed space-y-2">
        {t('api_url_context_disclaimer')}
      </div>
    </div>
  );
}

function ModelsCard({ models, apiKey }: { models: AiModel[], apiKey: string }) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const visibleModels = showAll ? models : models.slice(0, 5);

  return (
    <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide">{t('api_available_models')}</h3>
        <span className="text-xs font-medium px-2 py-1 bg-blue-100 text-blue-700 rounded-md dark:bg-blue-900/30 dark:text-blue-400">{models.length} {t('api_total')}</span>
      </div>

      <div className="space-y-3">
        {visibleModels.map(m => <ModelRow key={m.id} model={m} apiKey={apiKey} allModels={models} />)}
      </div>

      {models.length > 5 && !showAll && (
        <button onClick={() => setShowAll(true)} className="w-full mt-4 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
          {t('api_load_more')} ({models.length - 5})
        </button>
      )}
    </div>
  );
}

function ModelRow({ model, apiKey, allModels }: { model: AiModel, apiKey: string, allModels: AiModel[] }) {
  const { t, language } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [showHosters, setShowHosters] = useState(false);

  const isDeprecatingSoon = model.model_deprecates > 0 && (model.model_deprecates - Date.now()) < 13140000000;
  const deprecationDate = model.model_deprecates > 0 ? new Date(model.model_deprecates).toLocaleDateString() : null;

  const getTypeInfo = (type: string) => {
  switch (type) {
    case 'reasoning': return { icon: <BrainCircuit size={14} />, label: t('api_type_reasoning') };
    case 'audio': return { icon: <Mic size={14} />, label: t('api_type_audio') };
    case 'multimodal': return { icon: <ImageIcon size={14} />, label: t('api_type_multimodal') };
    case 'vision': return { icon: <ImageIcon size={14} />, label: t('api_type_vision') };
    case 'tts': return { icon: <Mic size={14} />, label: t('api_type_tts') };
    case 'stt': return { icon: <Mic size={14} />, label: t('api_type_stt') };
    case 'embedding': return { icon: <Cpu size={14} />, label: t('api_type_embedding') };
    case 'pii': return { icon: <ShieldCheck size={14} />, label: t('api_type_pii'), customClass: 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800' };
    case 'rolling': return { icon: <RefreshCw size={14} />, label: t('api_type_rolling'), customClass: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800' };
    case 'text': return { icon: null, label: t('api_type_text') }; 
    default: return null;
  }
};

  const getLocalizedDescription = () => {
    switch (language) {
      case 'de': return model.description_de || model.description;
      case 'fr': return model.description_fr || model.description;
      case 'es': return model.description_es || model.description;
      default: return model.description;
    }
  };

const getIOIcon = (type: string) => {
  switch (type.toLowerCase()) {
    case 'text': return <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded text-[10px] font-medium"><FileText size={12}/> {t('api_type_text')}</div>;
    case 'image': case 'vision': return <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded text-[10px] font-medium"><ImageIcon size={12}/> {t('api_type_image')}</div>;
    case 'audio': return <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded text-[10px] font-medium"><Mic size={12}/> {t('api_type_audio')}</div>;
    case 'video': return <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded text-[10px] font-medium"><Video size={12}/> {t('api_type_video')}</div>;
    default: return null;
  }
};

  const handleCopyId = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(model.model_identifier);
    setCopiedId(true); setTimeout(() => setCopiedId(false), 2000);
  };

  const inputTypes = model.spec_input_arr || ['text'];
  const outputTypes = model.spec_output_arr || ['text'];

  const contextWindowDisplay = model.max_tokens_input 
    ? model.max_tokens_input.toLocaleString() 
    : (model.max_tokens ? model.max_tokens.toLocaleString() : 'n/a');

  const hasVision = inputTypes.includes('image') || inputTypes.includes('vision') || 
                    model.model_type_arr?.includes('vision') || model.model_type_arr?.includes('multimodal');

  const formattedReleaseDate = model.released_date 
    ? new Date(model.released_date).toLocaleDateString() 
    : 'n/a';

  return (
    <div className={`border ${isDeprecatingSoon ? 'border-amber-200 dark:border-amber-900/50' : 'border-gray-200 dark:border-gray-800'} rounded-lg overflow-hidden bg-gray-50 dark:bg-gray-800/30`}>
      <div className={`p-3 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800/50 transition-colors flex items-start gap-3 ${isDeprecatingSoon ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''}`} onClick={() => setExpanded(!expanded)}>
        <img 
          src={model.icon_name ? `https://api.xprivo.com/assets/models/v1/${model.icon_name}` : 'https://api.xprivo.com/assets/models/v1/default.png'} 
          alt="" 
          className="w-10 h-10 rounded-md object-cover bg-white" 
          onError={(e) => (e.currentTarget.src = 'https://api.xprivo.com/assets/models/v1/default.png')}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="font-bold text-sm text-gray-900 dark:text-white truncate">{model.model_name}</h4>
            {model.model_identifier === 'sota-os' && (
              <span className="px-1.5 py-0.5 bg-gradient-to-r from-blue-600 to-cyan-600 text-white text-[10px] font-bold rounded shadow-sm flex-shrink-0">
                {t('api_never_deprecates')}
              </span>
            )}
            {isDeprecatingSoon && <MessageCircleWarning size={14} className="text-amber-500 flex-shrink-0" title={`Deprecating on ${deprecationDate}`} />}
            {model.is_speed_model === 1 && <Zap size={14} className="text-blue-500 flex-shrink-0" title="Speed Model" />}
            {model.is_eco_model === 1 && <Leaf size={14} className="text-emerald-500 flex-shrink-0" title="Eco Model" />}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
            <span className="font-mono text-[10px] bg-gray-200 dark:bg-gray-700 px-1.5 py-0.5 rounded text-gray-700 dark:text-gray-300">
              {model.model_identifier}
            </span>
            
            <span>&middot;</span>

            {model.model_provider && (
              <>
                <span className="capitalize">{model.model_provider}</span>
                <span>&middot;</span>
              </>
            )}
            
            <span className="capitalize">{model.model_source} Source</span>
          </div>

            {(model.confidential_compute || (model.model_type_arr && model.model_type_arr.length > 0)) && (
            <div className="flex flex-wrap gap-2 mt-2">
              {model.confidential_compute && (
                <span className="flex items-center gap-1 text-xs font-medium px-1.5 py-0.5 rounded bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 border border-slate-900 dark:border-slate-100 shadow-sm">
                  <ShieldCheck size={14} />
                  {t('apidashboard_zero_access_badge')}
                </span>
              )}
              {model.model_type_arr?.map(t => {
                const info = getTypeInfo(t);
                if (!info) return null;
                if (t === 'text' && model.model_type_arr.length > 1) return null;
                const className = info.customClass || "bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300";
                
                return (
                  <span key={t} className={`flex items-center gap-1 text-xs font-medium px-1.5 py-0.5 rounded ${className}`}>
                    {info.icon}
                    {info.label}
                  </span>
                );
              })}
            </div>
          )}
          
        </div>
        <ChevronRight size={18} className={`text-gray-400 transition-transform ${expanded ? 'rotate-90' : ''}`} />
      </div>

      {expanded && (
        <div className="p-4 border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 space-y-4">

          <div className={`grid gap-3 ${[model.is_eco_model === 1, model.is_speed_model === 1, model.confidential_compute].filter(Boolean).length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
            
            {model.confidential_compute && (
              <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50 dark:bg-emerald-950/40 flex gap-3">
                <ShieldCheck size={18} className="text-emerald-600 dark:text-emerald-400 mt-0.5 flex-shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-emerald-900 dark:text-emerald-100">{t('api_zero_access_compute')}</h4>
                  <p className="text-[11px] text-emerald-800/90 dark:text-emerald-300/90 leading-relaxed">
                    {t('api_zero_access_desc')}
                  </p>
                </div>
              </div>
            )}

            {model.is_eco_model === 1 && (
              <div className="p-3 rounded-lg border border-emerald-100 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 flex gap-3">
                <Leaf size={18} className="text-emerald-600 dark:text-emerald-400 mt-0.5 flex-shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-emerald-900 dark:text-emerald-100">{t('api_eco_efficient')}</h4>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 leading-relaxed">
                    {t('api_eco_desc')}
                  </p>
                </div>
              </div>
            )}
          
            {model.is_speed_model === 1 && (
              <div className="p-3 rounded-lg border border-blue-100 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 flex gap-3">
                <Zap size={18} className="text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-blue-900 dark:text-blue-100">{t('api_high_speed_inference')}</h4>
                  <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80 leading-relaxed">
                    {t('api_high_speed_desc')}
                  </p>
                </div>
              </div>
            )}
          </div>
          
          <div className="text-sm text-gray-600 dark:text-gray-400">
            <p>{getLocalizedDescription()}</p>
          </div>
          
          <div className="flex flex-wrap gap-2">
            {model.supports_json && (
              <span className="px-2 py-1 bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 text-xs font-semibold rounded">
                {t('api_json_output')}
              </span>
            )}
            {model.supports_tool_calling && (
              <span className="px-2 py-1 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 text-xs font-semibold rounded">
                {t('api_tool_calling')}
              </span>
            )}

            <span className="px-2 py-1 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs font-semibold rounded">
              Reasoning levels: {model.model_type_arr?.includes('reasoning') && model.supported_reasoning_levels
                ? model.supported_reasoning_levels.split(',').map(l => l.trim()).join(', ') 
                : 'N/A'}
            </span>
            
          </div>
          
          {isDeprecatingSoon && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-300">
              <MessageCircleWarning size={16} className="mt-0.5 flex-shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <h5 className="text-xs font-bold mb-0.5">{t('api_model_deprecation_warning')}</h5>
                <p className="text-[11px] opacity-90 leading-tight">{t('api_deprecation_scheduled')} <strong>{deprecationDate}</strong>. {t('api_deprecation_transition')}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-gray-50 dark:bg-gray-800/30 p-3 rounded-lg border border-gray-200 dark:border-gray-800">
              <h5 className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-1.5">
                <Code size={14}/> {t('api_specifications')}
              </h5>
              <div className="space-y-2 text-xs text-gray-600 dark:text-gray-400">
                <div className="flex justify-between items-center">
                  <span>{t('api_input')}</span>
                  <div className="flex flex-wrap gap-1">{inputTypes.map((t, i) => <React.Fragment key={i}>{getIOIcon(t)}</React.Fragment>)}</div>
                </div>
                <div className="flex justify-between items-center">
                  <span>{t('api_output')}</span>
                  <div className="flex flex-wrap gap-1">{outputTypes.map((t, i) => <React.Fragment key={i}>{getIOIcon(t)}</React.Fragment>)}</div>
                </div>
                <div className="flex justify-between items-center pt-1">
                  <span className="flex items-center gap-1.5"><Cpu size={12}/> {t('api_context_window')}</span>
                  <span className="font-medium text-gray-900 dark:text-white">{contextWindowDisplay} Tokens</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="flex items-center gap-1.5"><Calendar size={12}/> {t('api_released')}</span>
                  <span className="font-medium text-gray-900 dark:text-white">{formattedReleaseDate}</span>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-gray-800/30 p-3 rounded-lg border border-gray-200 dark:border-gray-800">
              <h5 className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-1.5">
                <Activity size={14}/> {t('api_performance_card')}
              </h5>
              <div className="space-y-3 text-xs text-gray-600 dark:text-gray-400">
                <div className="flex justify-between items-center">
                  <span className="flex items-center gap-1.5"><Zap size={12}/> {t('api_speed')}</span>
                  <span className="font-medium text-gray-900 dark:text-white">{model.speed_tps ? `${model.speed_tps} t/s` : 'n/a'}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="flex items-center gap-1.5"><Timer size={12}/> TTFT</span>
                  <span className="font-medium text-gray-900 dark:text-white">{model.ttft || 'n/a'}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="flex items-center gap-1.5"><Activity size={12}/> {t('api_latency')}</span>
                  <span className="font-medium text-gray-900 dark:text-white">{model.latency || 'n/a'}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm mt-2 border-t border-gray-200 dark:border-gray-800 pt-4">
            <div>
              <p className="text-xs text-gray-500 mb-0.5">{t('api_max_input')}</p>
              <p className="font-semibold text-gray-900 dark:text-white">{model.max_tokens_input?.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-0.5">{t('api_max_output')}</p>
              <p className="font-semibold text-gray-900 dark:text-white">{model.max_tokens_output?.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-0.5">{t('api_reasoning')}</p>
              <p className="font-semibold text-gray-900 dark:text-white capitalize">{model.reasoning_effort_type?.replace(/,/g, ', ') || t('apidashboard_none')}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-0.5">{t('api_license')}</p>
              <p className="font-semibold text-gray-900 dark:text-white">{model.license_info || 'Unknown'}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-lg border border-blue-100 dark:border-blue-800/50">
              <h5 className="text-xs font-semibold text-blue-800 dark:text-blue-300 mb-2">{t('api_pricing_1m')} (€)</h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-gray-600 dark:text-gray-400"><span className="font-medium text-gray-900 dark:text-gray-200">{t('api_input')}:</span> {formatCost(model.price_input_million)}</p>
                  <p className="text-gray-600 dark:text-gray-400"><span className="font-medium text-gray-900 dark:text-gray-200">{t('api_output')}:</span> {formatCost(model.price_output_million)}</p>
                </div>
                {model.max_tokens_extended > 0 && model.max_tokens_extended > model.max_tokens_input && (
                  <div className="border-t sm:border-t-0 sm:border-l border-blue-200 dark:border-blue-800/50 pt-2 sm:pt-0 sm:pl-3">
                    <p className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold mb-1">{t('apidashboard_for_context_gt')} {model.max_tokens_extended.toLocaleString()}</p>
                    <p className="text-gray-600 dark:text-gray-400"><span className="font-medium text-gray-900 dark:text-gray-200">{t('api_input')}:</span> {formatCost(model.price_input_million_extended)}</p>
                    <p className="text-gray-600 dark:text-gray-400"><span className="font-medium text-gray-900 dark:text-gray-200">{t('api_output')}:</span> {formatCost(model.price_output_million_extended)}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-gray-800/30 p-3 rounded-lg border border-gray-200 dark:border-gray-800">
              <h5 className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2">{t('api_infra_compliance')}</h5>
              <div className="space-y-1.5 text-xs text-gray-600 dark:text-gray-400">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5"><Globe2 size={12} /> {t('api_country_origin')}</span>
                  <span className="font-medium text-gray-900 dark:text-white">{getCountryDisplay(model.country_code, t) || t('apidashboard_unknown')}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5"><Server size={12} /> {t('api_hosted_in')}</span>
                  <span className="font-medium text-gray-900 dark:text-white">{getCountryDisplay(model.hosted_in, t) || t('apidashboard_unknown')}</span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-gray-200 dark:border-gray-700 mt-1">
                  {model.is_eu_sovereign === 1 ? (
                    <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                      <ShieldCheck size={14} /> {t('api_eu_data_sovereign')}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium" title="Hosted in the EU, but provider uses non-EU hyperscaler in background.">
                      <Info size={14} /> {t('api_eu_hosted_not_sovereign')}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
          
          {model.hosters && model.hosters.length > 0 && (
            <div className="bg-white dark:bg-gray-900 p-3 rounded-lg border border-gray-200 dark:border-gray-800">
              <button onClick={() => setShowHosters(!showHosters)} className="flex items-center justify-between w-full hover:opacity-80 transition-opacity">
                <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                  <Server size={14}/> {t('api_hosting_providers')} ({model.hosters.length})
                </span>
                <ChevronRight size={14} className={`text-gray-400 transition-transform ${showHosters ? 'rotate-90' : ''}`} />
              </button>
              
              {showHosters && (
                <div className="mt-3 space-y-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                 {model.hosters.map((h) => (
                    <div key={h.id} className="flex items-center justify-between text-xs p-1.5 rounded hover:bg-gray-50 dark:hover:bg-gray-800/50">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900 dark:text-white">{h.name}</span>
                      </div>
                      <span className="text-gray-500 dark:text-gray-400">{getCountryDisplay(h.country_code, t)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button onClick={handleCopyId} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-sm font-medium rounded-lg transition-colors">
              {copiedId ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />} {copiedId ? t('api_copied') : t('api_copy_id')}
            </button>

            <a href="https://api.xprivo.com/docs/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-sm font-medium rounded-lg transition-colors">
              <FileText size={14} /> {t('api_documentation')}
            </a>

            {model.model_url && (
              <a href={model.model_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-sm font-medium rounded-lg transition-colors">
                <ExternalLink size={14} /> {t('api_project_link')}
              </a>
            )}
            <button onClick={() => window.dispatchEvent(new CustomEvent('openApiModelInChat', { detail: { model, apiKey, allModels } }))} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors ml-auto">
              <MessageSquare size={14} /> {t('api_open_model_chat')}
            </button>
          </div>

          <ModelCodeSnippet model={model} apiKey={apiKey} hasVision={hasVision} />
        </div>
      )}
    </div>
  );
}

function ModelCodeSnippet({ model, apiKey, hasVision }: { model: AiModel, apiKey: string, hasVision: boolean }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'curl' | 'py_openai' | 'py_http'>('curl');
  const [copied, setCopied] = useState(false);

  const displayKey = apiKey || '<your-api-key>';
  const supportsReasoning = model.model_type_arr?.includes('reasoning') && model.supported_reasoning_levels;
  const reasoningLevelsList = supportsReasoning ? model.supported_reasoning_levels.split(',').map(l => l.trim()) : [];
  const firstReasoningLevel = reasoningLevelsList.length > 0 ? reasoningLevelsList[0] : '';
  const reasoningLevelsStr = reasoningLevelsList.join(', ');

  const curlReasoning = supportsReasoning ? `\n    "reasoning_effort": "${firstReasoningLevel}", // ${reasoningLevelsStr}` : '';
  const pyOpenaiReasoning = supportsReasoning ? `\n    reasoning_effort="${firstReasoningLevel}", # ${reasoningLevelsStr}` : '';
  const pyHttpReasoning = supportsReasoning ? `,\n    "reasoning_effort": "${firstReasoningLevel}" # ${reasoningLevelsStr}` : '';
  const reasoning = model.reasoning_effort_arr && model.reasoning_effort_arr[0] !== 'none' ? model.reasoning_effort_arr[0] : 'none';
  
  const visionPayloadCurl = hasVision ? `,
        {
            "role": "user",
            "content": [
                { "type": "text", "text": "what do you see here" },
                { "type": "image_url", "image_url": { "url": "data:image/png;base64,iVBORw0KGgo..." } }
            ]
        }` : `,\n        { "role": "user", "content": "Hello how are you" }`;

  const pythonMessagesPayload = hasVision ? `[
        { "role": "system", "content": "You are a helpful assistant" },
        {
            "role": "user",
            "content": [
                { "type": "text", "text": "what do you see here" },
                { "type": "image_url", "image_url": { "url": "data:image/png;base64,iVBORw0KGgo..." } }
            ]
        }
    ]` : `[
        { "role": "system", "content": "You are a helpful assistant" },
        { "role": "user", "content": "Hello how are you" }
    ]`;

  const snippets = {
    curl: `curl -H "Authorization: Bearer ${displayKey}" \\
     -H "Content-Type: application/json" \\
     -d '{
    "stream": true,
    "temperature": 0.6,
    "max_tokens": ${model.max_tokens_output},${curlReasoning}
    "model": "${model.model_identifier}",
    "messages": [
        { "role": "system", "content": "You are a helpful assistant." }${visionPayloadCurl}
    ]
}' \\
     -X POST https://api.xprivo.com/v1/chat/completions`,
     
    py_openai: `from openai import OpenAI

client = OpenAI(
    base_url = "https://api.xprivo.com/v1/chat/completions",
    api_key = "${displayKey}"
)

response = client.chat.completions.create(
    model="${model.model_identifier}",
    messages=${pythonMessagesPayload},
    temperature=0.6,
    max_tokens=${model.max_tokens_output},
    stream=True,${pyOpenaiReasoning}
)

for chunk in response:
    if chunk.choices and chunk.choices[0].delta.content:
        print(chunk.choices[0].delta.content, end="", flush=True)`,
        
    py_http: `import requests
import json

URL = "https://api.xprivo.com/v1/chat/completions"
HEADERS = {
    "Authorization": "Bearer ${displayKey}",
    "Content-Type": "application/json"
}

PAYLOAD = {
    "model": "${model.model_identifier}",
    "messages": ${pythonMessagesPayload.replace('\n', '\n    ')},
    "temperature": 0.6,
    "max_tokens": ${model.max_tokens_output},
    "stream": True${pyHttpReasoning}
}

response = requests.post(URL, headers=HEADERS, data=json.dumps(PAYLOAD), stream=True)
for line in response.iter_lines():
    decoded_line = line.decode('utf-8').strip()
    if decoded_line == "data: [DONE]":
        continue
    elif decoded_line.startswith("data: "):
        data = json.loads(decoded_line[len("data: "):])
        if data.get("choices") and data["choices"][0]["delta"].get("content"):
            print(data["choices"][0]["delta"]["content"], end="")`
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(snippets[tab]);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mt-4 border border-gray-200 dark:border-gray-800 rounded-lg overflow-hidden bg-[#1e1e1e]">
      <div className="flex items-center justify-between bg-[#2d2d2d] px-3 py-2 border-b border-[#404040]">
        <div className="flex items-center gap-1">
          {(['curl', 'py_openai', 'py_http'] as const).map(t => (
            <button 
              key={t} onClick={() => setTab(t)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${tab === t ? 'bg-[#404040] text-white' : 'text-gray-400 hover:text-gray-200'}`}
            >
              {t === 'curl' ? 'cURL' : t === 'py_openai' ? 'Python (OpenAI)' : 'Python (HTTP)'}
            </button>
          ))}
        </div>
        <button onClick={handleCopy} className="p-1.5 text-gray-400 hover:text-white transition-colors" title={t('apidashboard_copy_code_title')}>
          {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
        </button>
      </div>
      <div className="p-4 overflow-x-auto">
        <pre className="text-[11px] font-mono leading-relaxed text-[#d4d4d4] m-0">
          <code>{snippets[tab]}</code>
        </pre>
      </div>
    </div>
  );
}

function RateLimitItem({ label, value }: { label: string; value: number }) {
  return (
    <div className="px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800/50">
      <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
      <p className="text-sm font-bold text-gray-900 dark:text-white">{value.toLocaleString()}</p>
    </div>
  );
}

function UsageRow({ entry }: { entry: ApiUsageEntry }) {
  const typeColors: Record<string, string> = {
    normal: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
    web: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    deep: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
    online: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  };

  return (
    <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800/30">
      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${typeColors[entry.req_type] || typeColors.normal}`}>
        {entry.req_type}
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
          <span>{formatTokens(entry.tokens_total)} tokens</span>
          <span className="text-gray-300 dark:text-gray-600">&middot;</span>
          <span>{formatCost(entry.cost)}</span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className={`text-[10px] font-mono ${entry.http_code === 200 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
          {entry.http_code}
        </span>
        <span className="text-[10px] text-gray-400 dark:text-gray-500 whitespace-nowrap">{formatTimestamp(entry.inserted_utc)}</span>
      </div>
    </div>
  );
}

function RecentRequestsTable({ usage, models }: { usage: ApiUsageEntry[], models: AiModel[] }) {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left text-gray-600 dark:text-gray-400">
        <thead className="text-gray-500 border-b border-gray-100 dark:border-gray-800">
          <tr>
            <th className="py-2 px-2 font-medium">{t('api_model')}</th>
            <th className="py-2 px-2 font-medium">{t('api_type')}</th>
            <th className="py-2 px-2 font-medium text-right">{t('api_in')}</th>
            <th className="py-2 px-2 font-medium text-right">{t('api_out')}</th>
            <th className="py-2 px-2 font-medium text-right">{t('api_total_req')}</th>
            <th className="py-2 px-2 font-medium text-right">{t('api_cost_euro')}</th>
            <th className="py-2 px-2 font-medium text-center">{t('api_status')}</th>
            <th className="py-2 px-2 font-medium text-right">{t('api_date')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50 dark:divide-gray-800/50">
          {usage.map((entry) => {
            const modelObj = models?.find(m => m.id === entry.model_id_used);
            const modelIdentifier = modelObj ? modelObj.model_identifier : `ID: ${entry.model_id_used}`;

            return (
              <tr key={entry.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                <td className="py-2.5 px-2 font-medium text-gray-900 dark:text-gray-300 whitespace-nowrap">
                  {modelIdentifier}
                </td>
                <td className="py-2.5 px-2">
                  <span className={`px-1.5 py-0.5 rounded font-semibold uppercase text-[10px] ${
                  entry.req_type === 'normal' ? 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300' :
                  entry.req_type === 'web' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' :
                  entry.req_type === 'deep' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                  entry.req_type === 'auto_low' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                  entry.req_type === 'auto_deep' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                  'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                }`}>
                  {entry.req_type}
                </span>
              </td>
              <td className="py-2.5 px-2 text-right tabular-nums">{entry.tokens_input.toLocaleString()}</td>
              <td className="py-2.5 px-2 text-right tabular-nums">{entry.tokens_output.toLocaleString()}</td>
              <td className="py-2.5 px-2 text-right tabular-nums font-semibold">{entry.tokens_total.toLocaleString()}</td>
              <td className="py-2.5 px-2 text-right tabular-nums">{formatCost(entry.cost)}</td>
              <td className="py-2.5 px-2 text-center">
                <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                  entry.http_code === 200 
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' 
                    : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                }`}>
                  {entry.http_code}
                </span> 
              </td>
              <td className="py-2.5 px-2 text-right whitespace-nowrap tabular-nums">{formatTimestamp(entry.inserted_utc)}</td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TopupRow({ entry }: { entry: ApiTopupEntry }) {
  const { t } = useTranslation();
  const isFree = entry.status === 'free' || entry.base_price === 0;

  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800/30">
      <div className="flex items-center gap-3">
        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${isFree ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'}`}>
          {isFree ? t('api_voucher') : t('api_paid')}
        </span>
        <div className="flex flex-col">
          <span className="text-xs font-bold text-gray-900 dark:text-white">
            +{entry.topup_amount}&euro; {t('apidashboard_credits')}
          </span>
          {!isFree && (
            <span className="text-[10px] text-gray-500 dark:text-gray-400">
              {t('api_paid')} {entry.base_price}&euro;
            </span>
          )}
        </div>
      </div>
      <span className="text-[10px] text-gray-400 dark:text-gray-500 whitespace-nowrap">
        {entry.date_formatted}
      </span>
    </div>
  );
}

function DailyUsageOverview({ dailyUsage, models }: { dailyUsage: ApiDailyUsageEntry[], models: AiModel[] }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState<string[]>([]);

  const grouped = dailyUsage.reduce((acc, curr) => {
    if (!acc[curr.usage_date]) {
      acc[curr.usage_date] = { date: curr.usage_date, cost: 0, reqs: 0, details: [] };
    }
    acc[curr.usage_date].cost += curr.total_cost;
    acc[curr.usage_date].reqs += curr.total_requests;
    acc[curr.usage_date].details.push(curr);
    return acc;
  }, {} as Record<string, { date: string, cost: number, reqs: number, details: ApiDailyUsageEntry[] }>);

  const sortedDates = Object.values(grouped).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const toggleDate = (date: string) => {
    setExpanded(prev => prev.includes(date) ? prev.filter(d => d !== date) : [...prev, date]);
  };

  if (sortedDates.length === 0) {
    return <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-4">{t('api_no_daily_data')}</p>;
  }

  return (
    <div className="space-y-3">
      {sortedDates.map(day => {
        const isExpanded = expanded.includes(day.date);
        
        const dateObj = new Date(day.date);
        const displayDate = dateObj.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

        return (
          <div key={day.date} className="border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden bg-gray-50 dark:bg-gray-800/30 transition-all">
            
            <div onClick={() => toggleDate(day.date)} className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800/50 transition-colors select-none">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <Calendar size={14} />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-gray-900 dark:text-white">{displayDate}</h4>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{day.reqs.toLocaleString()} {t('api_requests_suffix')}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-gray-900 dark:text-white">{formatCost(day.cost)}€</span>
                <ChevronRight size={18} className={`text-gray-400 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`} />
              </div>
            </div>

            {isExpanded && (
              <div className="border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-1">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left text-gray-600 dark:text-gray-400">
                    <thead className="text-gray-400 dark:text-gray-500 border-b border-gray-100 dark:border-gray-800/50">
                      <tr>
                        <th className="py-2 px-3 font-medium">{t('api_model')}</th>
                        <th className="py-2 px-3 font-medium text-right">{t('apidashboard_reqs')}</th>
                        <th className="py-2 px-3 font-medium text-right hidden sm:table-cell">{t('api_in')}</th>
                        <th className="py-2 px-3 font-medium text-right hidden sm:table-cell">{t('api_out')}</th>
                        <th className="py-2 px-3 font-medium text-right">{t('api_cost_euro')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50 dark:divide-gray-800/30">
                      {day.details.map((d) => {
                        const modelObj = models.find(m => m.id === d.model_id_used);
                        const modelName = modelObj ? modelObj.model_name : `Model #${d.model_id_used}`;
                        
                        return (
                          <tr key={d.model_id_used} className="hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                            <td className="py-2 px-3 font-medium text-gray-900 dark:text-gray-300 whitespace-nowrap">{modelName}</td>
                            <td className="py-2 px-3 text-right tabular-nums">{d.total_requests.toLocaleString()}</td>
                            <td className="py-2 px-3 text-right tabular-nums hidden sm:table-cell">{formatTokens(d.total_tokens_input)}</td>
                            <td className="py-2 px-3 text-right tabular-nums hidden sm:table-cell">{formatTokens(d.total_tokens_output)}</td>
                            <td className="py-2 px-3 text-right tabular-nums font-semibold text-gray-900 dark:text-gray-200">{formatCost(d.total_cost)}€</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}