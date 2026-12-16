import { useEffect, useState, useCallback } from 'react';
import { storage } from './storage';
import { syncEcoStats } from './cloudSync';
import { COUNTRY_CODES, countryName } from './countries';

export const LOCATION_ENABLED = true;
export const LOCATION_CITY_MAX_CHARS = 60;

export interface LocationData {
  country: string;
  city: string;
  chat: boolean;
  web: boolean;
  deep: boolean;
  updatedAt: number;
}

export type LocationScope = 'chat' | 'web' | 'deep';

export const isLocationOn = (d: LocationData) => d.country !== '' && (d.chat || d.web || d.deep);

const KEY = 'locationData';
const EVENT = 'locationChanged';
const EMPTY: LocationData = { country: '', city: '', chat: false, web: false, deep: false, updatedAt: 0 };

export function cleanCity(raw: string): string {
  return String(raw ?? '').replace(/[^\p{L}\p{N} .,'’()\-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, LOCATION_CITY_MAX_CHARS);
}

function normalize(raw: any): LocationData {
  if (!raw || typeof raw !== 'object') return { ...EMPTY };
  const country = typeof raw.country === 'string' && COUNTRY_CODES.includes(raw.country.toUpperCase()) ? raw.country.toUpperCase() : '';
  const legacy = raw.enabled === true;
  const on = (v: unknown) => country !== '' && (v === true || (v === undefined && legacy));
  return { country, city: country ? cleanCity(raw.city) : '', chat: on(raw.chat), web: on(raw.web), deep: on(raw.deep), updatedAt: Number(raw.updatedAt) || 0 };
}

export async function loadLocation(): Promise<LocationData> {
  try {
    const raw = await storage.settings.get(KEY);
    return raw ? normalize(JSON.parse(raw)) : { ...EMPTY };
  } catch { return { ...EMPTY }; }
}

export async function saveLocation(data: Partial<LocationData>, opts: { fromCloud?: boolean } = {}): Promise<LocationData> {
  const current = await loadLocation();
  const next = normalize({ ...current, ...data, updatedAt: opts.fromCloud ? data.updatedAt : Date.now() });
  try { await storage.settings.set(KEY, JSON.stringify(next)); } catch { }
  if (!opts.fromCloud) { try { syncEcoStats(); } catch { } }
  window.dispatchEvent(new CustomEvent(EVENT));
  return next;
}

export async function removeLocation(): Promise<void> {
  await saveLocation({ country: '', city: '', chat: false, web: false, deep: false });
}

export async function getLocationSnapshot(): Promise<LocationData | null> {
  const d = await loadLocation();
  return d.updatedAt > 0 ? d : null;
}

export async function applyLocationSnapshot(cloud: any): Promise<void> {
  if (!cloud || typeof cloud !== 'object') return;
  const incoming = normalize(cloud);
  const local = await loadLocation();
  if (incoming.updatedAt > local.updatedAt) await saveLocation(incoming, { fromCloud: true });
}

export function useLocationSetting(): [LocationData, boolean] {
  const [data, setData] = useState<LocationData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => { loadLocation().then(d => { setData(d); setLoading(false); }); }, []);
  useEffect(() => {
    load();
    window.addEventListener(EVENT, load);
    return () => window.removeEventListener(EVENT, load);
  }, [load]);
  return [data, loading];
}


export interface UserLocation { country: string; country_name: string; city: string }

export async function getActiveLocation(scope: LocationScope): Promise<UserLocation | null> {
  if (!LOCATION_ENABLED) return null;
  const d = await loadLocation();
  if (!d.country || !d[scope]) return null;
  return { country: d.country, country_name: countryName(d.country, 'en'), city: d.city };
}

export function locationLabel(l: UserLocation): string {
  return l.city ? `${l.city}, ${l.country_name}` : l.country_name;
}

export function locationSystemPart(l: UserLocation | null): string {
  if (!l) return '';
  return `The user's saved location: ${locationLabel(l)} (country code ${l.country}). ` +
    `Use it for anything that depends on the place (local recommendations, shops and services nearby, weather, local news, laws and regulations, currency, units, time zone, regional language) ` +
    `unless the user names another place or says otherwise. Do not mention the location unless it is relevant, and never invent details about it.`;
}
