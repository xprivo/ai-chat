import localforage from 'localforage';
import { estimateTokens } from './contextCutter';
import { capacitorStorage } from './capacitorStorage';


export interface DocMapConfig {
  enabled: boolean;
  minPages: number;
  aiMap: boolean;
  aiRoute: boolean;
  aiMaxPages: number;
  batchPages: number;
  radius: number;
  promptTokenCap: number;
  maxChars: number;
  reserveTokens: number;
  mapModeTokens: number;
  gistsMaxTokens: number;
  privateTokenCap: number;
  privateMapModeTokens: number;
  privateRecallFiles: number;
  privateRecallImages: number;
  wholeCondense: boolean;
  wholeMaxChars: number;
  wholePrivateMaxChars: number;
  wholeMinRatio: number;
}

export const DEFAULT_DOC_MAP_CONFIG: DocMapConfig = {
  enabled: true, minPages: 10, aiMap: true, aiRoute: true, aiMaxPages: 400, batchPages: 8, radius: 1,
  promptTokenCap: 90_000, maxChars: 140_000, reserveTokens: 6_000, mapModeTokens: 14_000, gistsMaxTokens: 6_000,
  privateTokenCap: 28_000, privateMapModeTokens: 14_000, privateRecallFiles: 2, privateRecallImages: 3,
  wholeCondense: true, wholeMaxChars: 96_000, wholePrivateMaxChars: 60_000, wholeMinRatio: 0.2,
};

const API = 'https://www.xprivo.com/auth/doc-map';
const CONFIG_KEY = 'doc_map_config_v1';
const CONFIG_TTL_MS = 10 * 60_000;

let config: DocMapConfig = { ...DEFAULT_DOC_MAP_CONFIG };
let configAt = 0;
let configLoading: Promise<void> | null = null;
try {
  const raw = localStorage.getItem(CONFIG_KEY);
  if (raw) config = sanitizeConfig(JSON.parse(raw));
} catch { }

function sanitizeConfig(c: any): DocMapConfig {
  const d = DEFAULT_DOC_MAP_CONFIG;
  const int = (v: unknown, def: number, lo: number, hi: number) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : def);
  return {
    enabled: typeof c?.enabled === 'boolean' ? c.enabled : d.enabled,
    minPages: int(c?.min_pages ?? c?.minPages, d.minPages, 2, 1000),
    aiMap: typeof (c?.ai_map ?? c?.aiMap) === 'boolean' ? (c?.ai_map ?? c?.aiMap) : d.aiMap,
    aiRoute: typeof (c?.ai_route ?? c?.aiRoute) === 'boolean' ? (c?.ai_route ?? c?.aiRoute) : d.aiRoute,
    aiMaxPages: int(c?.ai_max_pages ?? c?.aiMaxPages, d.aiMaxPages, 10, 2000),
    batchPages: int(c?.batch_pages ?? c?.batchPages, d.batchPages, 2, 12),
    radius: int(c?.radius, d.radius, 0, 3),
    promptTokenCap: int(c?.prompt_token_cap ?? c?.promptTokenCap, d.promptTokenCap, 10_000, 98_000),
    maxChars: int(c?.max_chars ?? c?.maxChars, d.maxChars, 20_000, 148_000),
    reserveTokens: int(c?.reserve_tokens ?? c?.reserveTokens, d.reserveTokens, 1_000, 30_000),
    mapModeTokens: int(c?.map_mode_tokens ?? c?.mapModeTokens, d.mapModeTokens, 3_000, 60_000),
    gistsMaxTokens: int(c?.gists_max_tokens ?? c?.gistsMaxTokens, d.gistsMaxTokens, 1_000, 20_000),
    privateTokenCap: int(c?.private_token_cap ?? c?.privateTokenCap, d.privateTokenCap, 6_000, 31_000),
    privateMapModeTokens: int(c?.private_map_mode_tokens ?? c?.privateMapModeTokens, d.privateMapModeTokens, 3_000, 30_000),
    privateRecallFiles: int(c?.private_recall_files ?? c?.privateRecallFiles, d.privateRecallFiles, 1, 4),
    privateRecallImages: int(c?.private_recall_images ?? c?.privateRecallImages, d.privateRecallImages, 1, 6),
    wholeCondense: typeof (c?.whole_condense ?? c?.wholeCondense) === 'boolean' ? (c?.whole_condense ?? c?.wholeCondense) : d.wholeCondense,
    wholeMaxChars: int(c?.whole_max_chars ?? c?.wholeMaxChars, d.wholeMaxChars, 10_000, 148_000),
    wholePrivateMaxChars: int(c?.whole_private_max_chars ?? c?.wholePrivateMaxChars, d.wholePrivateMaxChars, 10_000, 90_000),
    wholeMinRatio: (() => { const v = c?.whole_min_ratio ?? c?.wholeMinRatio; return typeof v === 'number' && isFinite(v) ? Math.min(0.9, Math.max(0.05, v)) : d.wholeMinRatio; })(),
  };
}

export function getDocMapConfig(): DocMapConfig {
  if (Date.now() - configAt > CONFIG_TTL_MS && !configLoading) {
    configLoading = (async () => {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4000);
        try {
          const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'config' }), signal: ctrl.signal });
          if (res.ok) {
            const data = await res.json();
            if (data?.success && data.config) {
              config = sanitizeConfig(data.config);
              try { localStorage.setItem(CONFIG_KEY, JSON.stringify(data.config)); } catch { }
            }
          }
        } finally { clearTimeout(timer); }
      } catch { }
      configAt = Date.now();
      configLoading = null;
    })();
  }
  return config;
}


export const TOKEN_RE = /[\p{L}\p{N}§]+/gu;
export const stemOf = (w: string) => (w.length > 6 ? w.slice(0, 6) : w);

export const STOP = new Set((
  'the and for are was were with that this from have has what which when where how who why can could would should about into there their they them you your not but all any please tell explain give show does did ' +
  'der die das und ist sind war mit von für auf den dem des ein eine einen einer nicht auch wie was wer wann wo warum kann können bitte über aus bei nach zum zur dass wird werden habe haben hat sich mir mich dir dich ' +
  'les des une est sont avec pour dans que qui quoi comment pas par sur aux cette ces ' +
  'los las una con para por del como qué cuál ' +
  'gli una con per che come quale ' +
  'het een van voor met dat die niet ook hoe ' +
  'uma com dos das'
).split(/\s+/));


export interface MapPage { p: number; g: string; k?: string[]; h?: string; hs?: string[] }
export interface MapChapter { t: string; from: number; to: number }
export interface DocMap {
  v: 1;
  key: string;
  unit: 'page' | 'sheet' | 'part';
  total: number;
  built: 'local' | 'ai';
  summary: string;
  chapters: MapChapter[];
  pages: MapPage[];
  at: number;
}

export interface MapUnit { n: number; text: string }

export function docKey(name: string, content: string): string {
  let h = 5381;
  for (let i = 0; i < content.length; i++) h = ((h << 5) + h + content.charCodeAt(i)) | 0;
  return `${name}|${content.length}|${(h >>> 0).toString(36)}`;
}

const NUM_HEADING = /^(?:\d{1,2}(?:\.\d{1,2}){0,3}\.?|[IVX]{1,6}\.|article\s+\d+|artikel\s+\d+|art\.\s*\d+|§\s*\d+|chapter\s+\d+|kapitel\s+\d+|section\s+\d+|abschnitt\s+\d+|annex\s+\w+|anhang\s+\w+|appendix\s+\w+|schedule\s+\d+)[\s:.)-]+\p{L}.{1,90}$/iu;
const TOP_LEVEL = /^(?:\d{1,2}\.?\s|[IVX]{1,6}\.\s|article\s+\d+|artikel\s+\d+|art\.\s*\d+|§\s*\d+|chapter\s+\d+|kapitel\s+\d+|section\s+\d+|abschnitt\s+\d+|annex|anhang|appendix|schedule)/i;

const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');

function firstSentence(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  const m = /^(.{25,220}?[.!?])(\s|$)/.exec(t);
  return clip(m ? m[1] : t, 150);
}

const INLINE_HEADING = /(?:^|\s)(\d{1,2}(?:\.\d{1,2}){0,3})\s{2,4}(\p{Lu}[^\n]{2,80}?)(?=\s{2,}\S|\s*$)/gu;

export function headingsOf(text: string): string[] {
  const out: string[] = [];
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  lines.forEach((l, i) => {
    if (l.length > 100 || out.length >= 6) return;
    if (NUM_HEADING.test(l)) { out.push(clip(l, 90)); return; }
    if (i < 2 && l.length <= 80 && !/[.,;:]$/.test(l) && l.split(/\s+/).length <= 10 && /^[\p{Lu}\d§]/u.test(l)) out.push(clip(l, 90));
  });
  if (!out.length && lines.some((l) => l.length > 160)) {
    for (const m of text.matchAll(INLINE_HEADING)) {
      const title = m[2].replace(/\s+/g, ' ').trim();
      if (title.split(' ').length > 12 || /[.!?]$/.test(title)) continue;
      out.push(clip(`${m[1]} ${title}`, 90));
      if (out.length >= 6) break;
    }
  }
  return out;
}

export function buildLocalMap(key: string, unit: 'page' | 'sheet' | 'part', units: MapUnit[]): DocMap {
  const N = units.length || 1;
  const stemsPerUnit = units.map((u) => [...u.text.toLowerCase().matchAll(TOKEN_RE)].map((m) => m[0]));
  const df = new Map<string, number>();
  stemsPerUnit.forEach((ws) => new Set(ws.filter((w) => w.length >= 4 && !STOP.has(w)).map(stemOf)).forEach((s) => df.set(s, (df.get(s) || 0) + 1)));

  const pages: MapPage[] = units.map((u, i) => {
    const heads = headingsOf(u.text);
    const body = u.text.replace(/\n+/g, ' ');
    const tf = new Map<string, { n: number; word: string }>();
    stemsPerUnit[i].forEach((w) => {
      if (w.length < 4 || STOP.has(w) || /^\d+$/.test(w)) return;
      const s = stemOf(w);
      const e = tf.get(s);
      if (e) e.n++; else tf.set(s, { n: 1, word: w });
    });
    const kw = [...tf.entries()]
      .map(([s, e]) => ({ w: e.word, sc: e.n * Math.log(1 + N / (df.get(s) || 1)) }))
      .sort((a, b) => b.sc - a.sc)
      .slice(0, 5)
      .map((x) => x.w);
    return { p: u.n, g: firstSentence(body), k: kw, ...(heads[0] ? { h: heads[0], hs: heads } : {}) };
  });

  const chapters: MapChapter[] = [];
  let lastNo = 0;
  units.forEach((u, i) => {
    for (const h of (pages[i].hs ?? []).filter((x) => TOP_LEVEL.test(x))) {
      const no = /^\d{1,2}(?=\.?\s)/.exec(h);
      if (no) {
        const n = parseInt(no[0], 10);
        if (!(n === lastNo + 1 || (lastNo === 0 && n <= 2))) continue;
        lastNo = n;
      }
      if (!chapters.length || chapters[chapters.length - 1].t !== h) chapters.push({ t: h, from: u.n, to: units[N - 1].n });
    }
  });
  if (chapters.length >= 2) {
    chapters.forEach((c, i) => { c.to = i + 1 < chapters.length ? Math.max(c.from, chapters[i + 1].from - 1) : units[N - 1].n; });
    if (chapters[0].from > units[0].n) chapters.unshift({ t: pages[0]?.h || clip(pages[0]?.g || '…', 60), from: units[0].n, to: Math.max(units[0].n, chapters[0].from - 1) });
  } else {
    chapters.length = 0;
    const size = Math.max(3, Math.ceil(N / 20));
    for (let i = 0; i < N; i += size) {
      const block = pages.slice(i, i + size);
      const title = block.find((b) => b.h)?.h || block.flatMap((b) => b.k || []).slice(0, 4).join(', ') || block[0]?.g || '…';
      chapters.push({ t: clip(title, 90), from: block[0].p, to: block[block.length - 1].p });
    }
  }

  const title = pages[0]?.h || '';
  const summary = clip([title, pages[0]?.g, pages[1] && pages[1].g !== pages[0]?.g ? pages[1].g : ''].filter(Boolean).join('. '), 420);
  return { v: 1, key, unit, total: units[N - 1]?.n ?? N, built: 'local', summary, chapters: chapters.slice(0, 40), pages, at: Date.now() };
}


export const UNIT_NAME = { page: 'p.', sheet: 'sheet ', part: 'section ' } as const;

export function renderOverview(map: DocMap): string {
  const u = UNIT_NAME[map.unit];
  const lines = map.chapters.map((c) => `- ${u}${c.from}${c.to !== c.from ? `-${c.to}` : ''}: ${c.t}`);
  return `Summary: ${map.summary || '(none)'}\nOutline:\n${lines.join('\n')}`;
}

export function renderGists(map: DocMap, only?: Set<number>): string {
  const u = UNIT_NAME[map.unit];
  return map.pages
    .filter((p) => !only || only.has(p.p))
    .map((p) => `${u}${p.p}: ${p.g}${p.k?.length ? ` [${p.k.join(', ')}]` : ''}`)
    .join('\n');
}

export function mapTokens(map: DocMap): number {
  return estimateTokens(renderOverview(map));
}


const mapStore = localforage.createInstance({ name: 'xPrivo_DocMaps', storeName: 'maps' });
const memory = new Map<string, DocMap>();
const MAX_STORED = 40;

export async function loadDocMap(key: string): Promise<DocMap | null> {
  const hit = memory.get(key);
  if (hit) return hit;
  try {
    const raw = await mapStore.getItem<string>(key);
    if (!raw) return null;
    const m = JSON.parse(raw) as DocMap;
    if (m?.v !== 1 || m.key !== key) return null;
    memory.set(key, m);
    return m;
  } catch { return null; }
}

export function cachedDocMap(key: string): DocMap | null {
  return memory.get(key) ?? null;
}

async function saveDocMap(map: DocMap): Promise<void> {
  memory.set(map.key, map);
  try {
    await mapStore.setItem(map.key, JSON.stringify(map));
    const keys = await mapStore.keys();
    if (keys.length > MAX_STORED) {
      const metas = await Promise.all(keys.map(async (k) => { try { return { k, at: (JSON.parse((await mapStore.getItem<string>(k)) || '{}') as DocMap).at || 0 }; } catch { return { k, at: 0 }; } }));
      metas.sort((a, b) => a.at - b.at).slice(0, keys.length - MAX_STORED).forEach((m) => { mapStore.removeItem(m.k); memory.delete(m.k); });
    }
  } catch { }
}


export const DOC_MAP_PROGRESS_EVENT = 'docMapProgress';
const progress = new Map<string, { done: number; total: number }>();
export function docMapProgress(key: string): { done: number; total: number } | null { return progress.get(key) ?? null; }
function emitProgress(key: string, done: number, total: number | null) {
  if (total === null) progress.delete(key); else progress.set(key, { done, total });
  try { window.dispatchEvent(new CustomEvent(DOC_MAP_PROGRESS_EVENT, { detail: { key, done, total } })); } catch { }
}

async function authHeader(authorization: string): Promise<string> {
  const proKey = await capacitorStorage.getItem('pro_key');
  return proKey ? `Bearer ${proKey}` : (/^bearer /i.test(authorization) ? authorization : `Bearer ${authorization}`);
}

async function post(body: unknown, authorization: string, timeoutMs: number, signal?: AbortSignal): Promise<any | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  signal?.addEventListener('abort', () => ctrl.abort(), { once: true });
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: await authHeader(authorization) }, body: JSON.stringify(body), signal: ctrl.signal });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.success ? data : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

const inflight = new Map<string, Promise<DocMap | null>>();

export function ensureAiDocMap(key: string, unit: 'page' | 'sheet' | 'part', units: MapUnit[], authorization: string): Promise<DocMap | null> {
  const cfg = getDocMapConfig();
  if (!cfg.enabled || !cfg.aiMap || units.length > cfg.aiMaxPages || units.length < cfg.minPages) return Promise.resolve(null);
  const running = inflight.get(key);
  if (running) return running;
  const job = (async () => {
    const existing = await loadDocMap(key);
    if (existing?.built === 'ai') return existing;
    const batches: MapUnit[][] = [];
    for (let i = 0; i < units.length; i += cfg.batchPages) batches.push(units.slice(i, i + cfg.batchPages));
    const gists = new Map<number, MapPage>();
    let done = 0;
    emitProgress(key, 0, batches.length + 1);
    let failed = false;
    let next = 0;
    const worker = async () => {
      while (!failed && next < batches.length) {
        const b = batches[next++];
        const data = await post({ action: 'map', unit, pages: b.map((u) => ({ n: u.n, t: u.text.length > 1900 ? `${u.text.slice(0, 1500)}\n…\n${u.text.slice(-350)}` : u.text })) }, authorization, 40_000);
        if (!data || !Array.isArray(data.pages)) { failed = true; return; }
        for (const g of data.pages) {
          if (typeof g?.p === 'number' && typeof g?.g === 'string') gists.set(g.p, { p: g.p, g: clip(g.g, 170), ...(Array.isArray(g.k) ? { k: g.k.filter((x: unknown) => typeof x === 'string').slice(0, 6).map((x: string) => clip(x, 30)) } : {}) });
        }
        emitProgress(key, ++done, batches.length + 1);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (failed) { emitProgress(key, 0, null); return null; }
    const local = cachedDocMap(key) ?? buildLocalMap(key, unit, units);
    const pages: MapPage[] = units.map((u) => {
      const lp = local.pages.find((p) => p.p === u.n);
      const g = gists.get(u.n);
      return g ? { ...g, ...(lp?.hs ? { h: lp.h, hs: lp.hs } : {}) } : (lp ?? { p: u.n, g: '' });
    });
    const outline = await post({ action: 'outline', unit, total: units[units.length - 1].n, pages: pages.map((p) => ({ p: p.p, g: p.g })) }, authorization, 40_000);
    emitProgress(key, 0, null);
    if (!outline || typeof outline.summary !== 'string') return null;
    const chapters: MapChapter[] = (Array.isArray(outline.chapters) ? outline.chapters : [])
      .filter((c: any) => typeof c?.t === 'string' && typeof c?.from === 'number' && typeof c?.to === 'number')
      .map((c: any) => ({ t: clip(c.t, 90), from: c.from, to: c.to })).slice(0, 40);
    const map: DocMap = { v: 1, key, unit, total: units[units.length - 1].n, built: 'ai', summary: clip(outline.summary, 700), chapters: chapters.length ? chapters : local.chapters, pages, at: Date.now() };
    await saveDocMap(map);
    return map;
  })().finally(() => { inflight.delete(key); });
  inflight.set(key, job);
  return job;
}

export async function rememberLocalMap(map: DocMap): Promise<void> {
  if (!memory.has(map.key)) memory.set(map.key, map);
}


const headingNumber = (h: string): string | null => {
  const m = /^(?:§\s*)?(\d{1,3}(?:\.\d{1,3}){0,3})\.?(?:\s|$)/.exec(h) ?? /^(?:article|artikel|art\.|chapter|kapitel|section|abschnitt)\s+(\d{1,3}(?:\.\d{1,3}){0,3})/i.exec(h);
  return m ? m[1] : null;
};

export function findSectionPages(map: DocMap, num: string): { pages: number[]; heading: string } | null {
  const target = num.replace(/\.$/, '');
  let start = -1;
  let heading = '';
  for (let i = 0; i < map.pages.length && start < 0; i++) {
    for (const h of map.pages[i].hs ?? (map.pages[i].h ? [map.pages[i].h!] : [])) {
      if (headingNumber(h) === target) { start = i; heading = h; break; }
    }
  }
  if (start < 0) return null;
  let end = map.pages.length - 1;
  for (let i = start + 1; i < map.pages.length; i++) {
    const own = (map.pages[i].hs ?? []).map(headingNumber).filter((n): n is string => !!n);
    if (own.some((n) => n !== target && !n.startsWith(target + '.'))) { end = i; break; }
  }
  const pages: number[] = [];
  for (let i = start; i <= Math.min(end, start + 7); i++) pages.push(map.pages[i].p);
  return { pages, heading };
}


export interface RouteRequestDoc {
  name: string;
  unit: 'page' | 'sheet' | 'part';
  total: number;
  summary: string;
  chapters: MapChapter[];
  gists: { p: number; g: string }[];
  previousPages?: string;
}
export interface AiRoute { mode: 'pages' | 'summary' | 'full'; pages: number[] }

export function routeDocsPromptText(docs: RouteRequestDoc[]): string {
  return docs.map((d) => {
    const chapters = d.chapters.slice(0, 40).map((c) => `${c.t} (p.${c.from}${c.to > c.from ? `-${c.to}` : ''})`).join('; ');
    const per = d.gists.length ? Math.floor(9000 / d.gists.length) : 0;
    const gists = per >= 25 ? d.gists.map((g) => `${g.p}: ${g.g.slice(0, Math.min(per, 90))}`).join('\n') : '';
    return `Document "${d.name}" (${d.total} ${d.unit === 'page' ? 'pages' : d.unit === 'sheet' ? 'sheets' : 'sections'})`
      + (d.summary ? `\nSummary: ${d.summary.slice(0, 500)}` : '')
      + (chapters ? `\nOutline: ${chapters}` : '')
      + (d.previousPages ? `\nPages read for the previous answer: ${d.previousPages}` : '')
      + (gists ? `\nPage gists:\n${gists}` : '');
  }).join('\n\n');
}

export function parseDocRoutes(text: string, names: string[]): Record<string, AiRoute> {
  const clean = text.replace(/<thought>[\s\S]*?(<\/thought>|$)/g, '');
  const line = /^\s*DOCS\s*:\s*([^\n]*)/im.exec(clean)?.[1] ?? '';
  const out: Record<string, AiRoute> = {};
  if (!line) return out;
  for (const part of line.split(/[;|]/)) {
    const m = /^\s*"?@?([\w.-]+)"?\s*[=:]\s*(pages?|summary|full)\b\s*([\d,\s;-]*)/i.exec(part);
    if (!m) continue;
    const name = names.find((n) => n.toLowerCase() === m[1].toLowerCase());
    if (!name) continue;
    const mode = (m[2].toLowerCase().startsWith('page') ? 'pages' : m[2].toLowerCase()) as AiRoute['mode'];
    const pages: number[] = [];
    for (const r of m[3].matchAll(/(\d{1,4})(?:\s*-\s*(\d{1,4}))?/g)) {
      const a = parseInt(r[1], 10);
      const b = r[2] ? Math.min(parseInt(r[2], 10), a + 12) : a;
      for (let n = a; n <= b && pages.length < 12; n++) pages.push(n);
    }
    if (mode === 'pages' && !pages.length) continue;
    out[name] = { mode, pages: mode === 'pages' ? pages : [] };
  }
  return out;
}

export async function requestAiRoute(
  question: string,
  history: { role: 'user' | 'assistant'; text: string }[],
  docs: RouteRequestDoc[],
  authorization: string,
  signal?: AbortSignal,
): Promise<Record<string, AiRoute> | null> {
  const cfg = getDocMapConfig();
  if (!cfg.enabled || !cfg.aiRoute || !docs.length) return null;
  const data = await post({ action: 'route', question, history, docs }, authorization, 7000, signal);
  if (!data?.routes || typeof data.routes !== 'object') return null;
  const out: Record<string, AiRoute> = {};
  for (const d of docs) {
    const r = data.routes[d.name];
    if (!r || !['pages', 'summary', 'full'].includes(r.mode)) continue;
    out[d.name] = { mode: r.mode, pages: Array.isArray(r.pages) ? r.pages.filter((n: unknown) => typeof n === 'number').slice(0, 12) : [] };
  }
  return out;
}
