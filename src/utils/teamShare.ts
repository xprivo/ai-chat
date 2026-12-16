import { useEffect, useState } from 'react';
import localforage from 'localforage';
import { Expert, TeamExpert } from '../types';
import { getExperts, saveExperts } from './expertsStorage';
import { capacitorStorage } from './capacitorStorage';
import { SETUP_CONFIG } from '../config/setup';
import { getCloudSyncEndpoint, isCloudSyncActive } from './cloudSync';
import { refreshTeamPolicy, isInTeam, getTeamOwnName } from './teamPolicy';
import {
  sharedStorageStore, getSharedByMeData, getSharedWithMeData, importSharedFolder, removeImportedFolder,
  formatShareLink, parseShareLink, setCreatorNameOnTeamFolders,
} from './sharedStorage';

export const TEAM_SHARE_ENABLED = true;
export const TEAM_SHARE_AUTO_IMPORT = true;

const STORE_KEY = 'team_share';
const EVENT = 'teamShareChanged';
const SYNC_MIN_GAP_MS = 15_000;
const POLL_MS = 5 * 60_000;
const CHECK_PLAIN = 'xprivo-team-check-v2';
export const GLOBAL_GROUP = 'global';
const TEAM_URL = 'https://www.xprivo.com/auth/quota-team';


export interface TeamGroup { id: string; name: string; canAdd?: boolean; canAddExperts?: boolean; members?: string[] }
interface AdminGroup { id: string; name: string; key: string; writers?: 'all' | string[]; ewriters?: 'all' | string[]; namesSig?: string }
export interface AdminState {
  v: 1;
  groups: AdminGroup[];
  members: Record<string, { name: string; groups: string[] }>;
  global?: { writers?: 'all' | string[]; ewriters?: 'all' | string[] };
}
export interface AdminMember {
  id: string;
  email: string;
  name: string;
  groups: string[];
  proKey: string;
  isSelf: boolean;
  inactive: boolean;
}

interface TeamShareData {
  v: 2;
  tk?: string;
  dismissed: string[];
  sentRefs?: string;
}

export type TeamPhase = 'loading' | 'needs_key' | 'not_set_up' | 'key_invalid' | 'ready' | 'error';

export interface TeamStatus {
  available: boolean;
  inTeam: boolean;
  cloudSync: boolean;
  phase: TeamPhase;
  isAdmin: boolean;
  hasKey: boolean;
  selfId: string;
  groups: TeamGroup[];
  lastSync: number;
}

interface Offer { id: string; g: string; env: string }
interface StateResp {
  self_id: string; is_admin: boolean; member_ids: string[];
  removed?: string[];
  check: string | null; grant: string | null; admin: string | null;
  self_offer_count: number;
  offers: { id: string; status: 'ok' | 'error'; entries: Offer[] }[];
}


function b64u(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64u(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
const enc = new TextEncoder();
const dec = new TextDecoder();
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const randHex = (n: number) => Array.from(rand(n)).map(b => b.toString(16).padStart(2, '0')).join('');
const stripPrefix = (k: string) => (k.startsWith('PRO-') ? k.slice(4) : k);
export function cleanName(n: string, max = 40): string { return n.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, max); }

export async function teamFolderRef(sharePath: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(sharePath))).slice(0, 32);
}

async function getProKey(): Promise<string | null> {
  const customKey = await capacitorStorage.getItem('custom_cloud_key');
  if (customKey) return customKey;
  const setupKey = SETUP_CONFIG.cloudSync?.defaultKey;
  if (setupKey) return setupKey;
  return capacitorStorage.getItem('pro_key');
}

async function memberIdOf(proKeyNoPrefix: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(proKeyNoPrefix), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode('xp-team-member-v1'))).slice(0, 32);
}


const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32enc(bytes: Uint8Array): string {
  let bits = 0, value = 0, out = '';
  for (const b of bytes) {
    value = ((value << 8) | b) & 0xffff; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function b32dec(s: string): Uint8Array | null {
  let bits = 0, value = 0; const out: number[] = [];
  for (const c of s) {
    const i = B32.indexOf(c);
    if (i < 0) return null;
    value = ((value << 5) | i) & 0xffff; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}
export async function formatTeamKey(tkB64u: string): Promise<string> {
  const raw = unb64u(tkB64u);
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', raw)).slice(0, 2);
  const all = new Uint8Array(34); all.set(raw, 0); all.set(sum, 32);
  return b32enc(all).match(/.{1,5}/g)!.join('-');
}
export async function parseTeamKey(input: string): Promise<string | null> {
  const clean = input.toUpperCase().replace(/0/g, 'O').replace(/1/g, 'I').replace(/8/g, 'B').replace(/[^A-Z2-7]/g, '');
  if (clean.length !== 55) return null;
  const bytes = b32dec(clean);
  if (!bytes || bytes.length < 34) return null;
  const raw = bytes.slice(0, 32);
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', raw)).slice(0, 2);
  if (sum[0] !== bytes[32] || sum[1] !== bytes[33]) return null;
  return b64u(raw);
}


const SALT = enc.encode('xprivo-team-v2');
async function hkdfKey(tk: string, info: string, usages: KeyUsage[]): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', unb64u(tk), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: SALT, info: enc.encode(info) }, base, { name: 'AES-GCM', length: 256 }, false, usages);
}
const metaKey = (tk: string) => hkdfKey(tk, 'meta', ['encrypt', 'decrypt']);
const globalKey = (tk: string) => hkdfKey(tk, 'group|global', ['encrypt', 'decrypt']);
const memberKey = (tk: string, proKeyNoPrefix: string) => hkdfKey(tk, `member|${proKeyNoPrefix}`, ['encrypt', 'decrypt']);
const rawKey = (k: string) => crypto.subtle.importKey('raw', unb64u(k), 'AES-GCM', false, ['encrypt', 'decrypt']);

async function seal(key: CryptoKey, aad: string, plaintext: string): Promise<string> {
  const iv = rand(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, enc.encode(plaintext));
  const out = new Uint8Array(12 + ct.byteLength);
  out.set(iv, 0); out.set(new Uint8Array(ct), 12);
  return b64u(out);
}
async function open(key: CryptoKey, aad: string, env: string): Promise<string | null> {
  try {
    const raw = unb64u(env);
    if (raw.length < 29) return null;
    return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: enc.encode(aad) }, key, raw.slice(12)));
  } catch { return null; }
}


async function load(): Promise<TeamShareData> {
  try {
    const raw = await sharedStorageStore.getItem<string>(STORE_KEY);
    if (raw) {
      const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return {
        v: 2,
        tk: typeof p.tk === 'string' && p.tk.length === 43 ? p.tk : undefined,
        dismissed: Array.isArray(p.dismissed) ? p.dismissed : [],
        sentRefs: typeof p.sentRefs === 'string' ? p.sentRefs : undefined,
      };
    }
  } catch { }
  return { v: 2, dismissed: [] };
}

async function save(d: TeamShareData): Promise<void> {
  await sharedStorageStore.setItem(STORE_KEY, JSON.stringify(d));
  import('./cloudSync').then(({ markDirty, isCloudSyncActive: active }) => {
    active().then(on => { if (on) markDirty('storage', 'shared', 'upsert'); });
  }).catch(() => {});
}


class TeamApiError extends Error { constructor(public code: string) { super(code); } }

async function api<T = any>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const proKey = await getProKey();
  if (!proKey) throw new TeamApiError('no_key');
  const endpoint = await getCloudSyncEndpoint();
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, object_key: '', pro_key: proKey, ...body }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new TeamApiError(data?.error || `http_${res.status}`);
  return data as T;
}


interface Runtime {
  inTeam: boolean;
  phase: TeamPhase;
  isAdmin: boolean;
  selfId: string;
  memberIds: string[];
  groups: TeamGroup[];
  admin: AdminState | null;
  lastSync: number;
}
const rt: Runtime = { inTeam: false, phase: 'loading', isAdmin: false, selfId: '', memberIds: [], groups: [{ id: GLOBAL_GROUP, name: '' }], admin: null, lastSync: 0 };
let running = false;
let rerun = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let curCtx: Ctx | null = null;

function emit() { window.dispatchEvent(new CustomEvent(EVENT)); }

async function isAvailable(): Promise<boolean> {
  if (!TEAM_SHARE_ENABLED) return false;
  if (!(await isCloudSyncActive())) return false;
  return isInTeam();
}


interface Ctx {
  tk: string; proKey: string; selfId: string; isAdmin: boolean;
  groupKeys: Map<string, CryptoKey>;
  writers: Map<string, Set<string> | 'all'>;
  ewriters: Map<string, Set<string> | 'all'>;
}
const writerSet = (w: unknown): Set<string> | 'all' => (Array.isArray(w) ? new Set(w.filter(x => typeof x === 'string')) : 'all');
function canAddTo(ctx: Ctx, gid: string): boolean {
  if (ctx.isAdmin) return true;
  const w = ctx.writers.get(gid);
  return w === undefined || w === 'all' || w.has(ctx.selfId);
}
function canAddExpertTo(ctx: Ctx, gid: string): boolean {
  if (ctx.isAdmin) return true;
  const w = ctx.ewriters.get(gid);
  return w === undefined || w === 'all' || w.has(ctx.selfId);
}

async function buildContext(data: TeamShareData, r: StateResp): Promise<Ctx> {
  const proKey = stripPrefix((await getProKey()) || '');
  const wm = await memberKey(data.tk!, proKey);
  const ctx: Ctx = { tk: data.tk!, proKey, selfId: r.self_id, isAdmin: r.is_admin, groupKeys: new Map([[GLOBAL_GROUP, await globalKey(data.tk!)]]), writers: new Map(), ewriters: new Map() };
  const groups: TeamGroup[] = [{ id: GLOBAL_GROUP, name: '' }];

  if (r.grant) {
    const txt = await open(wm, `grant|${r.self_id}`, r.grant);
    try {
      const g = txt ? JSON.parse(txt) : null;
      if (Array.isArray(g?.global?.writers)) ctx.writers.set(GLOBAL_GROUP, writerSet(g.global.writers));
      if (Array.isArray(g?.global?.ewriters)) ctx.ewriters.set(GLOBAL_GROUP, writerSet(g.global.ewriters));
      for (const x of (Array.isArray(g?.groups) ? g.groups : []) as any[]) {
        if (typeof x?.id === 'string' && typeof x?.key === 'string') {
          ctx.groupKeys.set(x.id, await rawKey(x.key));
          if (Array.isArray(x.writers)) ctx.writers.set(x.id, writerSet(x.writers));
          if (Array.isArray(x.ewriters)) ctx.ewriters.set(x.id, writerSet(x.ewriters));
          groups.push({ id: x.id, name: cleanName(String(x.name || '')), members: Array.isArray(x.members) ? x.members.map((n: unknown) => cleanName(String(n || ''), 80)) : undefined });
        }
      }
    } catch { }
  }

  rt.admin = null;
  if (r.is_admin) {
    let st: AdminState = { v: 1, groups: [], members: {} };
    if (r.admin) {
      const txt = await open(wm, `admin|${r.self_id}`, r.admin);
      try {
        const p = txt ? JSON.parse(txt) : null;
        if (p && Array.isArray(p.groups)) {
          st = { v: 1, groups: p.groups, members: p.members && typeof p.members === 'object' ? p.members : {} };
          if (p.global && typeof p.global === 'object') st.global = p.global;
        }
      } catch { }
    }
    rt.admin = st;
    if (st.global && Array.isArray(st.global.writers)) ctx.writers.set(GLOBAL_GROUP, writerSet(st.global.writers));
    if (st.global && Array.isArray(st.global.ewriters)) ctx.ewriters.set(GLOBAL_GROUP, writerSet(st.global.ewriters));
    for (const g of st.groups) {
      ctx.groupKeys.set(g.id, await rawKey(g.key));
      if (Array.isArray(g.writers)) ctx.writers.set(g.id, writerSet(g.writers));
      if (Array.isArray(g.ewriters)) ctx.ewriters.set(g.id, writerSet(g.ewriters));
      const known = groups.find(x => x.id === g.id);
      if (known) known.name = g.name; else groups.push({ id: g.id, name: g.name });
    }
  }
  rt.groups = groups.map(g => ({ ...g, canAdd: canAddTo(ctx, g.id), canAddExperts: canAddExpertTo(ctx, g.id) }));
  return ctx;
}

async function pushOffers(data: TeamShareData, r: StateResp, ctx: Ctx): Promise<void> {
  const byMe = await getSharedByMeData();
  const offers: Offer[] = [];
  const removed = new Set(r.removed || []);
  for (const f of byMe.folders.filter(x => x.teamOnly === 1)) {
    const gid = f.teamGroup || GLOBAL_GROUP;
    const key = ctx.groupKeys.get(gid);
    if (!key || !canAddTo(ctx, gid)) continue;
    const ref = await teamFolderRef(f.sharePath);
    if (removed.has(ref)) continue;
    offers.push({ id: ref, g: gid, env: await seal(key, `offer|${r.self_id}|${ref}|${gid}`, formatShareLink(f.sharePath, f.shareSecret)) });
  }
  const tkTag = hex(await crypto.subtle.digest('SHA-256', unb64u(ctx.tk))).slice(0, 8);
  const sig = `${tkTag}:${offers.map(o => `${o.id}.${o.g}`).sort().join(',')}`;
  if (sig === data.sentRefs && r.self_offer_count === offers.length) return;
  await api('team_offers_put', { entries: offers });
  data.sentRefs = sig;
}

async function pullOffers(data: TeamShareData, r: StateResp, ctx: Ctx): Promise<boolean> {
  let changed = false;
  const mine = new Set((await getSharedByMeData()).folders.map(f => f.sharePath));
  const imported = await getSharedWithMeData();
  const importedPaths = new Set(imported.imported.map(i => i.sharePath));

  for (const s of r.offers) {
    if (s.status !== 'ok') continue;
    const offered = new Set<string>();
    for (const e of s.entries) {
      const w = ctx.writers.get(e.g);
      if (w && w !== 'all' && !w.has(s.id)) continue;
      offered.add(e.id);
      const key = ctx.groupKeys.get(e.g);
      if (!key) continue;
      const link = await open(key, `offer|${s.id}|${e.id}|${e.g}`, e.env);
      const parsed = link ? parseShareLink(link) : null;
      if (!parsed) continue;
      if ((await teamFolderRef(parsed.sharePath)) !== e.id) continue;
      if (mine.has(parsed.sharePath) || importedPaths.has(parsed.sharePath) || data.dismissed.includes(e.id) || !TEAM_SHARE_AUTO_IMPORT) continue;
      const res = await importSharedFolder(link!, { from: s.id, ref: e.id, gid: e.g });
      if (res.success) { importedPaths.add(parsed.sharePath); changed = true; }
    }
    for (const i of imported.imported) {
      if (i.team?.from === s.id && !offered.has(i.team.ref)) { await removeImportedFolder(i.sharePath); changed = true; }
    }
  }
  for (const i of imported.imported) {
    if (i.team?.gid && !ctx.groupKeys.has(i.team.gid)) { await removeImportedFolder(i.sharePath); changed = true; }
  }
  return changed;
}

export async function syncTeamShare(force = false): Promise<void> {
  if (running) { rerun = true; return; }
  if (!force && Date.now() - rt.lastSync < SYNC_MIN_GAP_MS) { scheduleTeamShareSync(SYNC_MIN_GAP_MS); return; }
  running = true;
  try {
    await refreshTeamPolicy(false).catch(() => {});
    if (!(await isAvailable())) { rt.inTeam = false; rt.phase = 'loading'; await clearTeamExperts(); return; }
    rt.inTeam = true;
    const data = await load();
    const before = JSON.stringify(data);
    let r: StateResp;
    try {
      r = await api<StateResp>('team_state_get');
    } catch (e) {
      if (e instanceof TeamApiError && (e.code === 'not_in_team' || e.code === 'team_share_disabled' || e.code === 'invalid_action')) { rt.inTeam = false; rt.phase = 'loading'; await clearTeamExperts(); return; }
      throw e;
    }
    rt.selfId = r.self_id; rt.isAdmin = r.is_admin; rt.memberIds = r.member_ids || [];
    rt.groups = [{ id: GLOBAL_GROUP, name: '' }]; rt.admin = null;

    if (!r.check) { rt.phase = 'not_set_up'; return; }
    if (!data.tk) { rt.phase = 'needs_key'; return; }
    if ((await open(await metaKey(data.tk), 'check', r.check)) !== CHECK_PLAIN) { rt.phase = 'key_invalid'; return; }

    const ctx = await buildContext(data, r);
    curCtx = ctx;
    rt.phase = 'ready';
    let dirty = false;
    await setCreatorNameOnTeamFolders(await getTeamOwnName()).catch(() => false);
    await pushOffers(data, r, ctx);
    if (await pullOffers(data, r, ctx)) dirty = true;
    if (JSON.stringify(data) !== before) await save(data);
    if (rt.isAdmin) await adminRefreshNames().catch(() => {});
    if (dirty) window.dispatchEvent(new CustomEvent('sharedStorageChanged'));
    rt.lastSync = Date.now();
    scheduleTeamExpertsSync(1500);
  } catch {
    rt.phase = 'error';
  } finally {
    if (rt.phase !== 'ready') curCtx = null;
    running = false;
    emit();
    if (rerun) { rerun = false; scheduleTeamShareSync(2000); }
  }
}

export function scheduleTeamShareSync(delay = 1500): void {
  if (!TEAM_SHARE_ENABLED) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; syncTeamShare(); }, delay);
}

let initialised = false;
export function initTeamShare(): void {
  if (initialised || !TEAM_SHARE_ENABLED) return;
  initialised = true;
  loadExpertCache().catch(() => {});
  const kick = () => scheduleTeamShareSync(2000);
  window.addEventListener('dataRestored', kick);
  window.addEventListener('cloudSyncStatusChanged', kick);
  window.addEventListener('accountStatusChanged', kick);
  window.addEventListener('sharedStorageChanged', () => scheduleTeamShareSync(2500));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(); });
  setInterval(() => { if (document.visibilityState === 'visible') syncTeamShare(); }, POLL_MS);
  kick();
}


export async function getTeamStatus(): Promise<TeamStatus> {
  const data = await load();
  const cloudSync = await isCloudSyncActive().catch(() => false);
  const inTeam = await isInTeam().catch(() => false);
  return {
    available: TEAM_SHARE_ENABLED && cloudSync && inTeam,
    inTeam, cloudSync,
    phase: rt.phase,
    isAdmin: rt.isAdmin,
    hasKey: !!data.tk,
    selfId: rt.selfId,
    groups: rt.groups,
    lastSync: rt.lastSync,
  };
}

export function useTeamShare(): TeamStatus | null {
  const [st, setSt] = useState<TeamStatus | null>(null);
  useEffect(() => {
    let alive = true;
    const refresh = () => { getTeamStatus().then(s => { if (alive) setSt(s); }).catch(() => {}); };
    refresh();
    window.addEventListener(EVENT, refresh);
    return () => { alive = false; window.removeEventListener(EVENT, refresh); };
  }, []);
  return st;
}

export type EnterKeyResult = { ok: true } | { ok: false; error: 'format' | 'wrong_key' | 'not_set_up' | 'network' };

export async function enterTeamKey(input: string): Promise<EnterKeyResult> {
  const tk = await parseTeamKey(input);
  if (!tk) return { ok: false, error: 'format' };
  let r: StateResp;
  try { r = await api<StateResp>('team_state_get'); } catch { return { ok: false, error: 'network' }; }
  if (!r.check) return { ok: false, error: 'not_set_up' };
  if ((await open(await metaKey(tk), 'check', r.check)) !== CHECK_PLAIN) return { ok: false, error: 'wrong_key' };
  const d = await load();
  d.tk = tk; d.sentRefs = undefined;
  await save(d);
  await syncTeamShare(true);
  return { ok: true };
}

export async function getTeamKeyDisplay(): Promise<string | null> {
  const d = await load();
  return d.tk ? formatTeamKey(d.tk) : null;
}

export async function dismissTeamFolder(ref: string): Promise<void> {
  const d = await load();
  if (!d.dismissed.includes(ref)) { d.dismissed.push(ref); await save(d); }
}


async function fetchAdminMemberKeys(): Promise<{ proKey: string; email: string; name: string; inactive: boolean }[]> {
  const proKey = await capacitorStorage.getItem('pro_key');
  if (!proKey) return [];
  const res = await fetch(TEAM_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Pro-Key': proKey },
    body: JSON.stringify({ pro_key: proKey }),
  });
  if (!res.ok) return [];
  const data = await res.json();
  if (data?.role !== 'admin' || !Array.isArray(data.members)) return [];
  return data.members.map((m: any) => ({ proKey: stripPrefix(String(m.pro_key || '')), email: String(m.email || ''), name: cleanName(String(m.name || ''), 80), inactive: Number(m.is_inactivated) === 1 }));
}

export async function getAdminMembers(): Promise<AdminMember[]> {
  if (!rt.isAdmin) return [];
  const st = rt.admin || { v: 1 as const, groups: [], members: {} };
  const list = await fetchAdminMemberKeys();
  const out: AdminMember[] = [];
  for (const m of list) {
    if (!m.proKey) continue;
    const id = await memberIdOf(m.proKey);
    if (rt.memberIds.length && !rt.memberIds.includes(id)) continue;
    const e = st.members[id];
    out.push({ id, email: m.email, name: m.name, groups: (e?.groups || []).filter(g => st.groups.some(x => x.id === g)), proKey: m.proKey, isSelf: id === rt.selfId, inactive: m.inactive });
  }
  memberCache = { at: Date.now(), list: out };
  return out;
}
let memberCache: { at: number; list: AdminMember[] } | null = null;
const MEMBER_CACHE_MS = 10 * 60 * 1000;

const sigOfNames = (names: string[]) => names.join('\u0001');
const uniq = (a: string[]) => Array.from(new Set(a));

function membersOfGroup(st: AdminState, members: AdminMember[], gid: string): AdminMember[] {
  return members.filter(m => (st.members[m.id]?.groups || []).includes(gid));
}
function groupNames(st: AdminState, members: AdminMember[], gid: string): string[] {
  return membersOfGroup(st, members, gid).map(m => m.name).sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));
}

async function buildGrants(tk: string, st: AdminState, members: AdminMember[], only: string[] | 'all') {
  const grants: { member_id: string; env: string | null }[] = [];
  const adminId = rt.selfId;
  const globalWriters = st.global && Array.isArray(st.global.writers) ? uniq([adminId, ...st.global.writers]) : undefined;
  const globalExpertWriters = st.global && Array.isArray(st.global.ewriters) ? uniq([adminId, ...st.global.ewriters]) : undefined;
  for (const m of members) {
    if (only !== 'all' && !only.includes(m.id)) continue;
    const gids = (st.members[m.id]?.groups || []).filter(g => st.groups.some(x => x.id === g));
    if (!gids.length && !globalWriters && !globalExpertWriters) { grants.push({ member_id: m.id, env: null }); continue; }
    const payload = JSON.stringify({
      v: 2,
      ...(globalWriters || globalExpertWriters ? { global: { ...(globalWriters ? { writers: globalWriters } : {}), ...(globalExpertWriters ? { ewriters: globalExpertWriters } : {}) } } : {}),
      groups: st.groups.filter(g => gids.includes(g.id)).map(g => ({
        id: g.id, name: g.name, key: g.key,
        ...(Array.isArray(g.writers) ? { writers: uniq([adminId, ...g.writers]) } : {}),
        ...(Array.isArray(g.ewriters) ? { ewriters: uniq([adminId, ...g.ewriters]) } : {}),
        members: groupNames(st, members, g.id),
      })),
    });
    grants.push({ member_id: m.id, env: await seal(await memberKey(tk, m.proKey), `grant|${m.id}`, payload) });
  }
  return grants;
}

async function sealAdmin(tk: string, st: AdminState): Promise<string> {
  const proKey = stripPrefix((await getProKey()) || '');
  return seal(await memberKey(tk, proKey), `admin|${rt.selfId}`, JSON.stringify(st));
}

export async function createTeamKey(): Promise<{ ok: true; key: string } | { ok: false; error: string }> {
  if (!rt.isAdmin) return { ok: false, error: 'not_admin' };
  try {
    const tk = b64u(rand(32));
    const st: AdminState = rt.admin ? JSON.parse(JSON.stringify(rt.admin)) : { v: 1, groups: [], members: {} };
    await api('team_setup', {
      check_env: await seal(await metaKey(tk), 'check', CHECK_PLAIN),
      admin_env: await sealAdmin(tk, st),
    });
    const members = await getAdminMembers();
    const grants = (await buildGrants(tk, st, members, 'all')).filter(g => g.env);
    if (grants.length) await api('team_admin_put', { grants });
    const d = await load();
    d.tk = tk; d.sentRefs = undefined;
    await save(d);
    await syncTeamShare(true);
    return { ok: true, key: await formatTeamKey(tk) };
  } catch (e) {
    return { ok: false, error: e instanceof TeamApiError ? e.code : 'network' };
  }
}

async function adminUpdate(mutate: (st: AdminState, members: AdminMember[]) => string[] | 'all', opts?: { cachedMembers?: boolean }): Promise<boolean> {
  if (!rt.isAdmin || !rt.admin) return false;
  const d = await load();
  if (!d.tk) return false;
  const st: AdminState = JSON.parse(JSON.stringify(rt.admin));
  try {
    const members = opts?.cachedMembers && memberCache && Date.now() - memberCache.at < MEMBER_CACHE_MS ? memberCache.list : await getAdminMembers();
    const affected = mutate(st, members);
    const grants = await buildGrants(d.tk, st, members, affected);
    const covered = (ids: string[]) => affected === 'all' || ids.every(id => affected.includes(id));
    for (const g of st.groups) {
      const ms = membersOfGroup(st, members, g.id);
      if (covered(ms.map(m => m.id))) g.namesSig = sigOfNames(groupNames(st, members, g.id));
    }
    await api('team_admin_put', { admin_env: await sealAdmin(d.tk, st), grants });
    rt.admin = st;
    await applyAdminGroupsNow(st);
    emit();
    scheduleTeamShareSync(500);
    return true;
  } catch { return false; }
}

async function applyAdminGroupsNow(st: AdminState): Promise<void> {
  const old = new Map(rt.groups.map(g => [g.id, g]));
  const next: TeamGroup[] = [{ ...(old.get(GLOBAL_GROUP) || { id: GLOBAL_GROUP, name: '' }), canAdd: true, canAddExperts: true }];
  for (const g of st.groups) next.push({ ...(old.get(g.id) || {}), id: g.id, name: g.name, canAdd: true, canAddExperts: true });
  rt.groups = next;
  if (curCtx) {
    try { for (const g of st.groups) if (!curCtx.groupKeys.has(g.id)) curCtx.groupKeys.set(g.id, await rawKey(g.key)); } catch { }
  }
}

export async function adminCreateGroup(name: string): Promise<string | null> {
  const clean = cleanName(name);
  if (!clean) return null;
  const id = randHex(8);
  const ok = await adminUpdate(st => { st.groups.push({ id, name: clean, key: b64u(rand(32)) }); return []; }, { cachedMembers: true });
  return ok ? id : null;
}
export async function adminRenameGroup(id: string, name: string): Promise<boolean> {
  const clean = cleanName(name);
  if (!clean) return false;
  return adminUpdate(st => {
    const g = st.groups.find(x => x.id === id);
    if (g) g.name = clean;
    return Object.entries(st.members).filter(([, v]) => v.groups.includes(id)).map(([k]) => k);
  });
}
export async function adminDeleteGroup(id: string): Promise<boolean> {
  return adminUpdate(st => {
    const affected = Object.entries(st.members).filter(([, v]) => v.groups.includes(id)).map(([k]) => k);
    st.groups = st.groups.filter(g => g.id !== id);
    for (const v of Object.values(st.members)) v.groups = v.groups.filter(g => g !== id);
    return affected;
  });
}

export async function adminSetGroupMembers(gid: string, memberIds: string[]): Promise<boolean> {
  return adminUpdate((st, members) => {
    const want = new Set(memberIds);
    const affected = new Set<string>();
    for (const m of members) {
      const e = st.members[m.id] || { name: '', groups: [] };
      const has = e.groups.includes(gid), will = want.has(m.id);
      if (has || will) affected.add(m.id);
      if (will && !has) e.groups.push(gid);
      if (!will && has) e.groups = e.groups.filter(x => x !== gid);
      st.members[m.id] = e;
    }
    const g = st.groups.find(x => x.id === gid);
    if (g && Array.isArray(g.writers)) g.writers = g.writers.filter(id => want.has(id));
    if (g && Array.isArray(g.ewriters)) g.ewriters = g.ewriters.filter(id => want.has(id));
    return Array.from(affected);
  });
}

export async function adminSetMemberGroups(memberId: string, groups: string[]): Promise<boolean> {
  return adminUpdate((st, members) => {
    const e = st.members[memberId] || { name: '', groups: [] };
    const before = new Set(e.groups);
    e.groups = groups.filter(g => st.groups.some(x => x.id === g));
    st.members[memberId] = e;
    const affected = new Set<string>([memberId]);
    const changed = uniq([...before, ...e.groups]).filter(g => before.has(g) !== e.groups.includes(g));
    for (const gid of changed) {
      membersOfGroup(st, members, gid).forEach(m => affected.add(m.id));
      const g = st.groups.find(x => x.id === gid);
      if (g && Array.isArray(g.writers) && !e.groups.includes(gid)) g.writers = g.writers.filter(id => id !== memberId);
      if (g && Array.isArray(g.ewriters) && !e.groups.includes(gid)) g.ewriters = g.ewriters.filter(id => id !== memberId);
    }
    return Array.from(affected);
  });
}

export async function adminSetGroupWriters(gid: string, writers: 'all' | string[]): Promise<boolean> {
  return adminUpdate((st, members) => {
    if (gid === GLOBAL_GROUP) { st.global = { ...st.global, writers }; return 'all'; }
    const g = st.groups.find(x => x.id === gid);
    if (g) g.writers = writers === 'all' ? undefined : writers;
    return membersOfGroup(st, members, gid).map(m => m.id);
  });
}
export function getGroupWriters(gid: string): 'all' | string[] {
  const st = rt.admin;
  if (!st) return 'all';
  const w = gid === GLOBAL_GROUP ? st.global?.writers : st.groups.find(g => g.id === gid)?.writers;
  return Array.isArray(w) ? w : 'all';
}

export async function adminSetGroupExpertWriters(gid: string, writers: 'all' | string[]): Promise<boolean> {
  return adminUpdate((st, members) => {
    if (gid === GLOBAL_GROUP) { st.global = { ...st.global, ewriters: writers }; return 'all'; }
    const g = st.groups.find(x => x.id === gid);
    if (g) g.ewriters = writers === 'all' ? undefined : writers;
    return membersOfGroup(st, members, gid).map(m => m.id);
  });
}
export function getGroupExpertWriters(gid: string): 'all' | string[] {
  const st = rt.admin;
  if (!st) return 'all';
  const w = gid === GLOBAL_GROUP ? st.global?.ewriters : st.groups.find(g => g.id === gid)?.ewriters;
  return Array.isArray(w) ? w : 'all';
}

let namesDirty = true;
let lastNamesCheck = 0;
async function adminRefreshNames(): Promise<void> {
  if (!rt.isAdmin || !rt.admin) return;
  if (!namesDirty && Date.now() - lastNamesCheck < 10 * 60_000) return;
  namesDirty = false; lastNamesCheck = Date.now();
  const st = rt.admin;
  const members = await getAdminMembers();
  const stale = new Set<string>();
  for (const g of st.groups) {
    const sig = sigOfNames(groupNames(st, members, g.id));
    if ((g.namesSig ?? '') !== sig && membersOfGroup(st, members, g.id).length) membersOfGroup(st, members, g.id).forEach(m => stale.add(m.id));
  }
  if (stale.size) await adminUpdate(() => Array.from(stale));
}

export async function countTeamFolders(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const imported = await getSharedWithMeData();
  for (const i of imported.imported) if (i.team) { const g = i.team.gid || GLOBAL_GROUP; out[g] = (out[g] || 0) + 1; }
  const mine = await getSharedByMeData();
  for (const f of mine.folders) if (f.teamOnly === 1) { const g = f.teamGroup || GLOBAL_GROUP; out[g] = (out[g] || 0) + 1; }
  return out;
}

export function markTeamNamesChanged(): void {
  namesDirty = true;
  scheduleTeamShareSync(1500);
}



const teamExpertStore = localforage.createInstance({ name: 'xPrivo_TeamExperts', storeName: 'team_experts' });
const EXPERT_EVENT = 'teamExpertsChanged';
const EXPERT_MIN_GAP_MS = 4 * 60_000;
const EXPERT_MAX_SHARES = 120;

interface PendingRemoval { id: string; g: string }
interface ExpertsResp {
  self_id: string; is_admin: boolean; removed: string[];
  mine: { id: string; g: string }[];
  members: { id: string; status: 'ok' | 'error'; entries: { id: string; g: string; env: string; ts?: number }[] }[];
}

let teamExpertsMem: TeamExpert[] = [];
let expertsLoaded: Promise<void> | null = null;
let expRunning = false;
let expRerun = false;
let expDirty = false;
let expLast = 0;
let expTimer: ReturnType<typeof setTimeout> | null = null;

function emitExperts() { window.dispatchEvent(new CustomEvent(EXPERT_EVENT)); }

export function loadExpertCache(): Promise<void> {
  if (!expertsLoaded) {
    expertsLoaded = (async () => {
      try {
        const raw = await teamExpertStore.getItem<string>('list');
        const list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list)) teamExpertsMem = list.filter(x => x && typeof x.id === 'string' && typeof x.name === 'string');
      } catch { }
      emitExperts();
    })();
  }
  return expertsLoaded;
}

async function persistExperts(list: TeamExpert[]): Promise<void> {
  teamExpertsMem = list;
  try { await teamExpertStore.setItem('list', JSON.stringify(list)); } catch { }
  emitExperts();
}

async function clearTeamExperts(): Promise<void> {
  if (!teamExpertsMem.length) return;
  await persistExperts([]);
}

export function getTeamExperts(): TeamExpert[] { return teamExpertsMem; }
export function getTeamExpertById(id: string): TeamExpert | undefined { return teamExpertsMem.find(x => x.id === id); }

export function useTeamExperts(): TeamExpert[] {
  const [list, setList] = useState<TeamExpert[]>(teamExpertsMem);
  useEffect(() => {
    let alive = true;
    const refresh = () => { if (alive) setList([...teamExpertsMem]); };
    loadExpertCache().then(refresh);
    window.addEventListener(EXPERT_EVENT, refresh);
    return () => { alive = false; window.removeEventListener(EXPERT_EVENT, refresh); };
  }, []);
  return list;
}

export async function teamExpertRef(e: Pick<Expert, 'id' | 'teamRev'>): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(`expert|${e.id}|${e.teamRev || 0}`))).slice(0, 32);
}

const sha = async (txt: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(txt))).slice(0, 24);

async function getPending(): Promise<PendingRemoval[]> {
  try { const v = await teamExpertStore.getItem<string>('pending'); const a = v ? JSON.parse(v) : []; return Array.isArray(a) ? a : []; } catch { return []; }
}
async function setPending(a: PendingRemoval[]): Promise<void> { try { await teamExpertStore.setItem('pending', JSON.stringify(a)); } catch { } }
async function getSent(): Promise<Record<string, string>> {
  try { const v = await teamExpertStore.getItem<string>('sent'); const o = v ? JSON.parse(v) : {}; return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}

export async function onPersonalExpertsSaved(oldList: Expert[], newList: Expert[]): Promise<void> {
  const byId = new Map(newList.map(e => [e.id, e]));
  const add: PendingRemoval[] = [];
  for (const o of oldList) {
    const shares = o.teamShares || [];
    if (!shares.length) continue;
    const n = byId.get(o.id);
    const ref = await teamExpertRef(o);
    const sameRef = !n || (await teamExpertRef(n)) === ref;
    for (const g of shares) if (!n || !(n.teamShares || []).includes(g) || !sameRef) add.push({ id: ref, g });
  }
  if (add.length) {
    const cur = await getPending();
    for (const a of add) if (!cur.some(c => c.id === a.id && c.g === a.g)) cur.push(a);
    await setPending(cur);
  }
  expDirty = true;
  scheduleTeamExpertsSync(1200);
}

const cleanText = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max) : '');

async function runTeamExpertsSync(ctx: Ctx): Promise<void> {
  await loadExpertCache();
  const r = await api<ExpertsResp>('team_experts_get', { groups: Array.from(ctx.groupKeys.keys()) });
  const removedByAdmin = new Set(r.removed || []);
  const mineKeys = new Set((r.mine || []).map(x => `${x.id}|${x.g}`));

  let personal = await getExperts();
  let strip = false;
  for (const e of personal) {
    if (e.teamShares?.length && removedByAdmin.has(await teamExpertRef(e))) { e.teamShares = []; e.teamRev = (e.teamRev || 0) + 1; strip = true; }
  }
  if (strip) { await saveExperts(personal); window.dispatchEvent(new CustomEvent('expertsExternalChange')); personal = await getExperts(); }

  const by = cleanName(await getTeamOwnName(), 80);
  const sent = await getSent();
  const wantSent: Record<string, string> = {};
  const wantKeys = new Set<string>();
  const upsert: { id: string; g: string; env: string }[] = [];
  for (const e of personal) {
    for (const g of e.teamShares || []) {
      const key = ctx.groupKeys.get(g);
      if (!key || !canAddExpertTo(ctx, g)) continue;
      const ref = await teamExpertRef(e);
      const k = `${ref}|${g}`;
      wantKeys.add(k);
      const h = await sha(JSON.stringify([e.name, e.description, e.instructions, e.icon, by, g]));
      wantSent[k] = h;
      if (sent[k] !== h || !mineKeys.has(k)) {
        upsert.push({ id: ref, g, env: await seal(key, `expert|${r.self_id}|${ref}|${g}`, JSON.stringify({ v: 1, n: e.name, d: e.description, i: e.instructions, ic: e.icon, by })) });
      }
    }
  }
  const pending = await getPending();
  const remove: PendingRemoval[] = pending.filter(p => !wantKeys.has(`${p.id}|${p.g}`));
  for (const m of r.mine || []) {
    if (!ctx.groupKeys.has(m.g) || !canAddExpertTo(ctx, m.g)) { if (!remove.some(x => x.id === m.id && x.g === m.g)) remove.push({ id: m.id, g: m.g }); }
  }
  if (upsert.length || remove.length) {
    const up = upsert.slice(0, EXPERT_MAX_SHARES);
    for (const dropped of upsert.slice(EXPERT_MAX_SHARES)) delete wantSent[`${dropped.id}|${dropped.g}`];
    await api('team_experts_put', { upsert: up, remove });
    const stillPending = (await getPending()).filter(p => !pending.some(x => x.id === p.id && x.g === p.g));
    await setPending(stillPending);
    try { await teamExpertStore.setItem('sent', JSON.stringify(wantSent)); } catch { }
  }

  const prev = teamExpertsMem;
  const next = new Map<string, TeamExpert>();
  const okOwners = new Set<string>(), allOwners = new Set<string>();
  for (const m of r.members || []) {
    allOwners.add(m.id);
    if (m.status !== 'ok') continue;
    okOwners.add(m.id);
    for (const e of m.entries || []) {
      const w = ctx.ewriters.get(e.g);
      if (w && w !== 'all' && !w.has(m.id)) continue;
      const key = ctx.groupKeys.get(e.g);
      if (!key || typeof e.id !== 'string') continue;
      const txt = await open(key, `expert|${m.id}|${e.id}|${e.g}`, e.env);
      let p: any = null;
      try { p = txt ? JSON.parse(txt) : null; } catch { p = null; }
      const name = cleanName(cleanText(p?.n, 60), 60);
      if (!p || !name) continue;
      const id = `tm:${m.id}:${e.id}`;
      const have = next.get(id);
      if (have) { if (!have.groups.includes(e.g)) have.groups.push(e.g); continue; }
      next.set(id, {
        id, ownerId: m.id, ref: e.id, groups: [e.g], name,
        description: cleanName(cleanText(p.d, 120), 120),
        instructions: cleanText(p.i, 2000),
        icon: /^[A-Za-z]{2,40}$/.test(String(p.ic || '')) ? String(p.ic) : 'Brain',
        by: cleanName(cleanText(p.by, 80), 80),
        sharedAt: typeof e.ts === 'number' ? e.ts * 1000 : Date.now(),
      });
    }
  }
  for (const te of prev) if (allOwners.has(te.ownerId) && !okOwners.has(te.ownerId) && !next.has(te.id)) next.set(te.id, te);
  const list = Array.from(next.values());
  if (JSON.stringify(list) !== JSON.stringify(prev)) await persistExperts(list);
}

export async function syncTeamExperts(force = false): Promise<void> {
  if (!TEAM_SHARE_ENABLED) return;
  if (expRunning) { expRerun = true; return; }
  if (!force && !expDirty && Date.now() - expLast < EXPERT_MIN_GAP_MS) return;
  const ctx = curCtx;
  if (!ctx || rt.phase !== 'ready') return;
  expRunning = true; expDirty = false;
  try {
    await runTeamExpertsSync(ctx);
    expLast = Date.now();
  } catch { }
  finally {
    expRunning = false;
    if (expRerun) { expRerun = false; scheduleTeamExpertsSync(2000); }
  }
}

export function scheduleTeamExpertsSync(delay = 1500, force = false): void {
  if (!TEAM_SHARE_ENABLED) return;
  if (expTimer) clearTimeout(expTimer);
  expTimer = setTimeout(() => { expTimer = null; syncTeamExperts(force); }, delay);
}

export async function adminRemoveTeamExpert(te: TeamExpert): Promise<boolean> {
  if (!rt.isAdmin) return false;
  try {
    await api('team_remove_ref', { ref: te.ref });
    await persistExperts(teamExpertsMem.filter(x => !(x.ref === te.ref && x.ownerId === te.ownerId)));
    return true;
  } catch { return false; }
}

export async function adminRemoveTeamFolderOffer(sharePath: string): Promise<boolean> {
  if (!rt.isAdmin) return false;
  try {
    await api('team_remove_ref', { ref: await teamFolderRef(sharePath) });
    scheduleTeamShareSync(500);
    return true;
  } catch { return false; }
}


const TEMPLATE_AAD = 'doc-template|v1';
const templateKey = (tk: string) => hkdfKey(tk, 'doc-template', ['encrypt', 'decrypt']);

export type TeamTemplateResult =
  | { status: 'ok'; json: string; ts: number | null; isAdmin: boolean }
  | { status: 'none'; isAdmin: boolean }
  | { status: 'needs_key' | 'unreadable'; isAdmin: boolean }
  | { status: 'not_available' | 'error' };

export async function fetchTeamTemplate(): Promise<TeamTemplateResult> {
  if (!(await isAvailable())) return { status: 'not_available' };
  try {
    const r = await api<{ is_admin: boolean; env: string | null; ts: number | null }>('team_template_get');
    if (!r.env) return { status: 'none', isAdmin: !!r.is_admin };
    const d = await load();
    if (!d.tk) return { status: 'needs_key', isAdmin: !!r.is_admin };
    const json = await open(await templateKey(d.tk), TEMPLATE_AAD, r.env);
    return json ? { status: 'ok', json, ts: r.ts ?? null, isAdmin: !!r.is_admin } : { status: 'unreadable', isAdmin: !!r.is_admin };
  } catch {
    return { status: 'error' };
  }
}

export type PublishTemplateResult = { ok: true } | { ok: false; error: 'needs_key' | 'not_admin' | 'too_large' | 'network' };

export async function adminPublishTeamTemplate(json: string): Promise<PublishTemplateResult> {
  const d = await load();
  if (!d.tk) return { ok: false, error: 'needs_key' };
  try {
    const env = await seal(await templateKey(d.tk), TEMPLATE_AAD, json);
    await api('team_template_put', { env });
    return { ok: true };
  } catch (e) {
    const code = e instanceof TeamApiError ? e.code : '';
    if (code === 'not_admin') return { ok: false, error: 'not_admin' };
    if (code === 'invalid_envelope') return { ok: false, error: 'too_large' };
    return { ok: false, error: 'network' };
  }
}

export async function adminRemoveTeamTemplate(): Promise<boolean> {
  try {
    await api('team_template_put', { env: '' });
    return true;
  } catch {
    return false;
  }
}
