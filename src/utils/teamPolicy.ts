import { useEffect, useState } from 'react';
import { storage } from './storage';
import { capacitorStorage } from './capacitorStorage';

export interface TeamPolicy {
  e2eeOnly: boolean;
  euOnly: boolean;
  webSearch: boolean;
  deepSearch: boolean;
  searchEngine: boolean;
  imageSearch: boolean;
}

export const DEFAULT_TEAM_POLICY: TeamPolicy = { e2eeOnly: false, euOnly: false, webSearch: true, deepSearch: true, searchEngine: true, imageSearch: true };

const KEY = 'teamPolicy';
const TEAM_MEMBER_KEY = 'teamMember';
const TEAM_OWN_NAME_KEY = 'teamOwnName';

export async function getTeamOwnName(): Promise<string> {
  try { return (await storage.settings.get(TEAM_OWN_NAME_KEY)) || ''; } catch { return ''; }
}
export async function setTeamOwnName(name: string): Promise<void> {
  try { await storage.settings.set(TEAM_OWN_NAME_KEY, name || ''); } catch { }
}
export function ownNameFromTeamResponse(data: any, proKey: string): string {
  const strip = (k: string) => (k.startsWith('PRO-') ? k.slice(4) : k);
  if (data?.role === 'admin' && Array.isArray(data.members)) {
    const me = data.members.find((m: any) => strip(String(m.pro_key || '')) === strip(proKey));
    return String(me?.name || '');
  }
  return String(data?.name || '');
}

export async function isInTeam(): Promise<boolean> {
  try { return (await storage.settings.get(TEAM_MEMBER_KEY)) === '1'; } catch { return false; }
}
const EVENT = 'teamPolicyChanged';
const REFRESH_MS = 60_000;
const TEAM_URL = 'https://www.xprivo.com/auth/quota-team';

let lastRefresh = 0;
let inflight: Promise<TeamPolicy> | null = null;

export async function getTeamPolicy(): Promise<TeamPolicy> {
  try {
    const raw = await storage.settings.get(KEY);
    if (!raw) return DEFAULT_TEAM_POLICY;
    const p = JSON.parse(raw);
    return {
      e2eeOnly: p.e2eeOnly === true,
      euOnly: p.euOnly === true,
      webSearch: p.webSearch !== false,
      deepSearch: p.deepSearch !== false,
      searchEngine: p.searchEngine !== false,
      imageSearch: p.imageSearch !== false,
    };
  } catch { return DEFAULT_TEAM_POLICY; }
}

export async function setTeamPolicy(patch: Partial<TeamPolicy>): Promise<void> {
  const before = await getTeamPolicy();
  const next = { ...before, ...patch };
  try { await storage.settings.set(KEY, JSON.stringify(next)); } catch { }
  if (JSON.stringify(before) !== JSON.stringify(next)) window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
}

export async function getTeamE2eeOnly(): Promise<boolean> {
  return (await getTeamPolicy()).e2eeOnly;
}
export async function setTeamE2eeOnly(value: boolean): Promise<void> {
  return setTeamPolicy({ e2eeOnly: value });
}

export async function refreshTeamPolicy(force = false): Promise<TeamPolicy> {
  if (inflight) return inflight;
  if (!force && Date.now() - lastRefresh < REFRESH_MS) return getTeamPolicy();
  inflight = (async () => {
    try {
      const proKey = await capacitorStorage.getItem('pro_key');
      if (!proKey) { try { await storage.settings.set(TEAM_MEMBER_KEY, '0'); } catch { } await setTeamPolicy(DEFAULT_TEAM_POLICY); lastRefresh = Date.now(); return DEFAULT_TEAM_POLICY; }
      const res = await fetch(TEAM_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Pro-Key': proKey },
        body: JSON.stringify({ pro_key: proKey }),
      });
      if (!res.ok) return getTeamPolicy();
      const data = await res.json();
      lastRefresh = Date.now();
      const inTeam = data?.role === 'admin' || data?.role === 'member';
      try { await storage.settings.set(TEAM_MEMBER_KEY, inTeam ? '1' : '0'); } catch { }
      await setTeamOwnName(inTeam ? ownNameFromTeamResponse(data, proKey) : '');
      await setTeamPolicy(inTeam ? {
        e2eeOnly: data.e2ee_only === true,
        euOnly: data.models === 'eu_only',
        webSearch: data.web_search_enabled !== false,
        deepSearch: data.deep_search_enabled !== false,
        searchEngine: data.search_engine_enabled !== false,
        imageSearch: data.image_search_enabled !== false,
      } : DEFAULT_TEAM_POLICY);
      return getTeamPolicy();
    } catch {
      return getTeamPolicy();
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export function useTeamPolicy(): TeamPolicy {
  const [policy, setPolicy] = useState<TeamPolicy>(DEFAULT_TEAM_POLICY);
  useEffect(() => {
    let alive = true;
    const load = () => { getTeamPolicy().then((v) => { if (alive) setPolicy(v); }); };
    load();
    refreshTeamPolicy();
    const onAccount = () => { refreshTeamPolicy(true); };
    window.addEventListener(EVENT, load);
    window.addEventListener('accountStatusChanged', onAccount);
    return () => { alive = false; window.removeEventListener(EVENT, load); window.removeEventListener('accountStatusChanged', onAccount); };
  }, []);
  return policy;
}

export function useTeamE2eeOnly(): boolean {
  return useTeamPolicy().e2eeOnly;
}
