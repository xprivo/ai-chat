import { SETUP_CONFIG } from '../config/setup';

export interface ExtraModelData {
  name: string;
  ispremium: boolean;
  logo_url: string;
  reasoning: boolean;
  audio?: boolean;
  eco?: 'none' | 'one' | 'two' | 'three';
  exclusivity?: 'free' | 'pro' | 'lax';
  is_eu_sovereign?: boolean;
  is_private_mode?: boolean;
  final_model_name?: string;
  provider?: 'xp_e2ee' | 'private_mode';
  xp_transport?: 'v2';
  fallback?: { provider?: string; final_model_name: string; default_reason?: string; reasoning_levels?: string[]; sys_prompt?: string };
  model_type?: '' | 'compression' | 'decision' | 'search' | 'transcription' | 'ocr';
  use_for_transcription?: boolean;
  max_audio_seconds?: number;
  default_reason?: 'none' | 'low' | 'medium' | 'high' | 'max' | string;
  reasoning_levels?: string[];
  accepts_images?: boolean;
  can_use_web?: boolean;
  search_styles?: { auto?: 'short' | 'long'; normal?: 'short' | 'long'; deep?: 'short' | 'long' };
}

export interface ImportantNotification {
  notification_version: number;
  title: string;
  subtitle?: string;
  button_text?: string;
  button_link?: string;
}

export interface ProModelsResponse {
  extra_models: Record<string, ExtraModelData>;
  service_models?: Record<string, ExtraModelData>;
  important_notification?: ImportantNotification;
  free_message_max?: number;
  free_context_max?: number;
  free_doc_max?: number;
  free_url_context?: boolean;
  infobox?: { enabled?: boolean; e2ee_hint?: string; pm_busy?: boolean; model_badge?: string };
  transport?: { encrypt_all?: boolean; failmode?: string };
}

export interface FreeLimits {
  messageMax: number;
  contextMax: number;
  docMax: number;
  urlContext: boolean;
}

export interface InfoBoxConfig {
  enabled: boolean;
  e2eeHint: 'private_mode' | 'encrypted_chat' | 'none';
  pmBusy: boolean;
  modelBadge: 'text' | 'icon';
}

export const DEFAULT_INFOBOX: InfoBoxConfig = { enabled: true, e2eeHint: 'private_mode', pmBusy: false, modelBadge: 'text' };

export async function fetchInfoBoxConfig(): Promise<InfoBoxConfig> {
  const data = await fetchProModels().catch(() => null);
  const hint = data?.infobox?.e2ee_hint;
  return {
    enabled: data?.infobox?.enabled !== false,
    e2eeHint: hint === 'encrypted_chat' || hint === 'none' ? hint : 'private_mode',
    pmBusy: data?.infobox?.pm_busy === true,
    modelBadge: data?.infobox?.model_badge === 'icon' ? 'icon' : 'text',
  };
}

export async function fetchTransportConfig(): Promise<{ encryptAll: boolean; failmode: 'plain' | 'block' }> {
  const data = await fetchProModels().catch(() => null);
  return { encryptAll: data?.transport?.encrypt_all === true, failmode: data?.transport?.failmode === 'block' ? 'block' : 'plain' };
}

export const NO_FREE_LIMITS: FreeLimits = { messageMax: 0, contextMax: 0, docMax: 0, urlContext: true };

export async function fetchFreeLimits(): Promise<FreeLimits> {
  const data = await fetchProModels().catch(() => null);
  if (!data) return NO_FREE_LIMITS;
  return {
    messageMax: Math.max(0, Number(data.free_message_max) || 0),
    contextMax: Math.max(0, Number(data.free_context_max) || 0),
    docMax: Math.max(0, Number(data.free_doc_max) || 0),
    urlContext: data.free_url_context !== false,
  };
}

let _cachedPromise: Promise<ProModelsResponse | null> | null = null;

export async function fetchProModels(lang?: string): Promise<ProModelsResponse | null> {
  if (!SETUP_CONFIG.get_pro_models) {
    return null;
  }

  if (_cachedPromise) {
    return _cachedPromise;
  }

  _cachedPromise = (async () => {
    try {
      const params = new URLSearchParams();
      params.set('appversion', SETUP_CONFIG.appVersion);
      params.set('software_version', String(SETUP_CONFIG.softwareVersion));
      if (lang) {
        params.set('lang', lang);
      }

      const response = await fetch(`https://www.xprivo.com/auth/pro-models?${params.toString()}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        console.error('Failed to fetch PRO models');
        _cachedPromise = null;
        return null;
      }

      const data = await response.json();

      if (data && data.extra_models) {
        const selectable: Record<string, ExtraModelData> = {};
        const service: Record<string, ExtraModelData> = {};
        for (const [id, model] of Object.entries(data.extra_models as Record<string, ExtraModelData>)) {
          if (model && model.model_type) service[id] = model;
          else selectable[id] = model;
        }
        data.extra_models = selectable;
        data.service_models = service;
      }
      return data;
    } catch (error) {
      console.error('Error fetching PRO models');
      _cachedPromise = null;
      return null;
    }
  })();

  return _cachedPromise;
}
