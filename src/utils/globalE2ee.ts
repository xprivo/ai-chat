import { useEffect, useState, useCallback } from 'react';
import { storage } from './storage';
import { capacitorStorage } from './capacitorStorage';
import { getEcoStatsCloudData, applyEcoStatsCloudData, syncEcoStats } from './cloudSync';
import { getTeamE2eeOnly, useTeamE2eeOnly } from './teamPolicy';

const KEY = 'globalE2EE';
const EVENT = 'globalE2EEChanged';

async function getOwnGlobalE2ee(): Promise<boolean> {
  try { return (await storage.settings.get(KEY)) === 'true'; } catch { return false; }
}

export async function getGlobalE2ee(): Promise<boolean> {
  return (await getOwnGlobalE2ee()) || (await getTeamE2eeOnly());
}

export async function getE2eeModelOptions(): Promise<{ globalE2ee: boolean; hasPro: boolean }> {
  const [globalE2ee, proKey] = await Promise.all([getGlobalE2ee(), capacitorStorage.getItem('pro_key').catch(() => null)]);
  return { globalE2ee, hasPro: !!proKey };
}

export async function setGlobalE2ee(enabled: boolean): Promise<void> {
  try { await storage.settings.set(KEY, enabled ? 'true' : 'false'); } catch { }
  try {
    applyEcoStatsCloudData({ ...getEcoStatsCloudData(), e2eeGlobal: enabled });
    syncEcoStats();
  } catch { }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { enabled } }));
}

export function useGlobalE2ee(): [boolean, (enabled: boolean) => void, boolean] {
  const forced = useTeamE2eeOnly();
  const [own, setOwn] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () => { getOwnGlobalE2ee().then((v) => { if (alive) setOwn(v); }); };
    load();
    window.addEventListener(EVENT, load);
    return () => { alive = false; window.removeEventListener(EVENT, load); };
  }, []);
  const set = useCallback((v: boolean) => { if (forced) return; setOwn(v); setGlobalE2ee(v); }, [forced]);
  return [own || forced, set, forced];
}
