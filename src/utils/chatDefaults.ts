import { storage } from './storage';

export type DefaultWebMode = 'off' | 'auto' | 'web';
const WEB_KEY = 'defaultWebMode';
const CITE_KEY = 'defaultCitations';

export const NEW_CHAT_DEFAULTS_ENABLED = true;

export interface ChatDefaults { web: DefaultWebMode; citations: boolean }

export async function getChatDefaults(): Promise<ChatDefaults> {
  let web: DefaultWebMode = 'auto';
  let citations = true;
  try {
    const w = await storage.settings.get(WEB_KEY);
    if (w === 'off' || w === 'auto' || w === 'web') web = w;
    const c = await storage.settings.get(CITE_KEY);
    if (c === 'false') citations = false;
  } catch { }
  return { web, citations };
}

export async function setDefaultWebMode(mode: DefaultWebMode): Promise<void> {
  try { await storage.settings.set(WEB_KEY, mode); } catch { }
}

export async function setDefaultCitations(on: boolean): Promise<void> {
  try { await storage.settings.set(CITE_KEY, String(on)); } catch { }
}

export const requestTypeForDefault = (mode: DefaultWebMode): 'off' | 'auto' | 'normal' => (mode === 'web' ? 'normal' : mode);
