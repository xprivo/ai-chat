import { useEffect, useState, useCallback } from 'react';
import { storage } from './storage';
import { getEcoStatsCloudData, applyEcoStatsCloudData, syncEcoStats } from './cloudSync';

const KEY = 'showChatTitleInTab';
const EVENT = 'chatTitleInTabChanged';
const SUFFIX = ' | xPrivo';
const MAX_TITLE_CHARS = 70;

async function readEnabled(): Promise<boolean> {
  try { return (await storage.settings.get(KEY)) !== 'false'; } catch { return true; }
}

export async function setChatTitleInTab(enabled: boolean): Promise<void> {
  try { await storage.settings.set(KEY, enabled ? 'true' : 'false'); } catch { }
  try {
    applyEcoStatsCloudData({ ...getEcoStatsCloudData(), chatTitleInTab: enabled });
    syncEcoStats();
  } catch { }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { enabled } }));
}

export function useChatTitleInTab(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabledState] = useState(true);
  useEffect(() => {
    let alive = true;
    const load = () => { readEnabled().then((v) => { if (alive) setEnabledState(v); }); };
    load();
    window.addEventListener(EVENT, load);
    return () => { alive = false; window.removeEventListener(EVENT, load); };
  }, []);
  const set = useCallback((v: boolean) => { setEnabledState(v); setChatTitleInTab(v); }, []);
  return [enabled, set];
}

export function useChatTabTitle(title: string | undefined, hide: boolean): void {
  const [enabled] = useChatTitleInTab();
  useEffect(() => {
    const clean = (title || '').replace(/\s+/g, ' ').trim();
    if (!enabled || hide || !clean) return;
    const previous = document.title;
    const shown = clean.length > MAX_TITLE_CHARS ? clean.slice(0, MAX_TITLE_CHARS - 1).trimEnd() + '…' : clean;
    document.title = shown + SUFFIX;
    return () => { document.title = previous; };
  }, [enabled, title, hide]);
}
