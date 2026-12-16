
export const XP_MODEL_PREFIX = 'xpe2ee-';
export const XP_VERSION_HEADER = 'xp-e2ee-1';
export const isXpModel = (name?: string): boolean => typeof name === 'string' && name.startsWith(XP_MODEL_PREFIX);

export const XP_E2EE_PINNED_KEY_IDS: string[] = [];

const PROTO = 'xp-e2ee-v1';
const KEY_CACHE_MS = 5 * 60 * 1000;

export class XpApiError extends Error {
  status?: number;
  error: { message: string };
  constructor(code: string, status?: number) {
    super(code);
    this.name = 'XpApiError';
    this.status = status;
    this.error = { message: code };
  }
}

interface ServerKey { kid: string; pub: Uint8Array }

const enc = new TextEncoder();
let keyCache: { origin: string; at: number; keys: ServerKey[] } | null = null;

function b64e(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function b64d(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const bs = (u: Uint8Array) => u as unknown as BufferSource;

async function fetchServerKeys(origin: string, force: boolean): Promise<ServerKey[]> {
  if (!force && keyCache && keyCache.origin === origin && Date.now() - keyCache.at < KEY_CACHE_MS) return keyCache.keys;
  let res: Response;
  try {
    res = await fetch(`${origin}/v2/e2ee/key`, { method: 'GET', cache: 'no-store' });
  } catch {
    throw new XpApiError('Failed to fetch');
  }
  if (!res.ok) throw new XpApiError('e2ee_unavailable', res.status);
  const data = await res.json().catch(() => null);
  const keys: ServerKey[] = [];
  for (const k of Array.isArray(data?.keys) ? data.keys : []) {
    if (typeof k?.kid !== 'string' || typeof k?.pub !== 'string') continue;
    const pub = b64d(k.pub);
    if (pub.length !== 65 || pub[0] !== 4) continue;
    if (XP_E2EE_PINNED_KEY_IDS.length > 0 && !XP_E2EE_PINNED_KEY_IDS.includes(k.kid)) continue;
    keys.push({ kid: k.kid, pub });
  }
  if (keys.length === 0) throw new XpApiError('e2ee_no_trusted_key');
  keyCache = { origin, at: Date.now(), keys };
  return keys;
}

interface Session { kid: string; epk: Uint8Array; reqKey: CryptoKey; resKey: CryptoKey }

async function openSession(server: ServerKey): Promise<Session> {
  const subtle = crypto.subtle;
  const pair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const epk = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
  const serverPub = await subtle.importKey('raw', bs(server.pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = await subtle.deriveBits({ name: 'ECDH', public: serverPub }, pair.privateKey, 256);
  const hkdfKey = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  const salt = new Uint8Array(await subtle.digest('SHA-256', bs(concat(epk, server.pub))));
  const derive = (info: string, usage: KeyUsage) =>
    subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: bs(salt), info: bs(enc.encode(info)) }, hkdfKey, { name: 'AES-GCM', length: 256 }, false, [usage]);
  return { kid: server.kid, epk, reqKey: await derive(`${PROTO} req`, 'encrypt'), resKey: await derive(`${PROTO} res`, 'decrypt') };
}

async function sealRequest(session: Session, payload: object): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = concat(enc.encode(`${PROTO}|req|${session.kid}|`), session.epk);
  const ct = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: bs(iv), additionalData: bs(aad), tagLength: 128 },
    session.reqKey,
    bs(enc.encode(JSON.stringify(payload))),
  ));
  return JSON.stringify({ v: 1, kid: session.kid, epk: b64e(session.epk), iv: b64e(iv), ct: b64e(ct) });
}

async function openFrame(resKey: CryptoKey, counter: number, b64: string): Promise<{ type: number; payload: Uint8Array }> {
  const nonce = new Uint8Array(12);
  new DataView(nonce.buffer).setUint32(8, counter >>> 0, false);
  let plain: Uint8Array;
  try {
    plain = new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bs(nonce), additionalData: bs(enc.encode(`${PROTO}|res`)), tagLength: 128 },
      resKey,
      bs(b64d(b64)),
    ));
  } catch {
    throw new XpApiError('e2ee_decrypt_failed');
  }
  if (plain.length < 1) throw new XpApiError('e2ee_bad_frame');
  return { type: plain[0], payload: plain.subarray(1) };
}

function randomId(): string {
  return b64e(crypto.getRandomValues(new Uint8Array(18))).replace(/[+/=]/g, 'x');
}

export function isXpChannelSupported(): boolean {
  return typeof crypto !== 'undefined' && !!crypto.subtle && typeof ReadableStream !== 'undefined';
}

async function decryptResponse(source: ReadableStream<Uint8Array>, resKey: CryptoKey, extraHeaders: Record<string, string>, signal?: AbortSignal): Promise<Response> {
  const reader = source.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let counter = 0;
  let ended = false;
  const pending: Array<{ type: number; payload: Uint8Array }> = [];

  const fill = async (): Promise<boolean> => {
    while (pending.length === 0) {
      const { done, value } = await reader.read();
      if (done) return false;
      buffer += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        for (const line of block.split('\n')) {
          if (line.startsWith('data: ')) pending.push(await openFrame(resKey, counter++, line.slice(6).trim()));
        }
      }
    }
    return true;
  };

  if (!(await fill())) throw new XpApiError('e2ee_truncated');
  const first = pending.shift()!;
  if (first.type !== 1) throw new XpApiError('e2ee_bad_frame');
  let meta: { s?: number; h?: Record<string, string> };
  try { meta = JSON.parse(new TextDecoder().decode(first.payload)); } catch { throw new XpApiError('e2ee_bad_frame'); }
  const status = typeof meta.s === 'number' && meta.s >= 200 && meta.s <= 599 ? meta.s : 502;

  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        while (true) {
          if (pending.length === 0 && !ended) {
            if (!(await fill())) {
              controller.error(new XpApiError('e2ee_truncated'));
              return;
            }
          }
          const f = pending.shift();
          if (!f) return;
          if (f.type === 2) { controller.enqueue(f.payload); return; }
          if (f.type === 3) { ended = true; controller.close(); reader.cancel().catch(() => {}); return; }
        }
      } catch (e) {
        controller.error(e);
      }
    },
    cancel() { return reader.cancel().catch(() => {}); },
  });
  signal?.addEventListener('abort', () => { reader.cancel().catch(() => {}); }, { once: true });

  const nullBody = status === 204 || status === 205 || status === 304;
  return new Response(nullBody ? null : body, { status, headers: { ...(meta.h ?? {}), ...extraHeaders } });
}

const XP_INNER_HEADERS = ['x-use-web', 'x-lang-chat', 'x-api-version', 'x-ads-token'];

export async function xpFetch(url: string, init: { headers?: Record<string, string>; body?: string; signal?: AbortSignal }): Promise<Response> {
  if (!isXpChannelSupported()) throw new XpApiError('e2ee_unsupported');
  const origin = new URL(url).origin;
  const inner: Record<string, string> = {};
  const outer: Record<string, string> = {};
  for (const [k, v] of Object.entries(init.headers ?? {})) {
    if (XP_INNER_HEADERS.includes(k.toLowerCase())) inner[k] = String(v); else outer[k] = String(v);
  }
  outer['X-Xprivo-E2EE'] = 'xp-e2ee-1';
  outer['Content-Type'] = 'application/json';

  for (let attempt = 0; attempt < 2; attempt++) {
    const keys = await fetchServerKeys(origin, attempt > 0);
    const session = await openSession(keys[0]);
    const sealed = await sealRequest(session, { ts: Math.floor(Date.now() / 1000), rid: randomId(), body: String(init.body ?? ''), h: inner });
    const res = await fetch(url, { method: 'POST', headers: outer, body: sealed, signal: init.signal });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream') || !res.body) {
      if (attempt === 0 && !res.ok) {
        const err = await res.clone().json().catch(() => null);
        if ((err?.message ?? err?.error?.message) === 'e2ee_unknown_key') continue;
      }
      return res;
    }
    return decryptResponse(res.body, session.resKey, {}, init.signal);
  }
  throw new XpApiError('e2ee_unknown_key', 400);
}

export async function xpFetchSoft(url: string, init: { headers?: Record<string, string>; body?: string; signal?: AbortSignal }): Promise<Response> {
  const plain = () => fetch(url, { method: 'POST', ...init });
  try {
    const res = await xpFetch(url, init);
    if (!res.ok) {
      const err = await res.clone().json().catch(() => null);
      if (typeof err?.message === 'string' && err.message.startsWith('e2ee_')) return plain();
    }
    return res;
  } catch (e: any) {
    if (init.signal?.aborted || e?.name === 'AbortError') throw e;
    return plain();
  }
}

interface RequestOptions { signal?: AbortSignal; headers?: Record<string, string> }

export interface XpClientConfig {
  baseURL: string;
  getToken: () => Promise<string>;
}

export class XpE2eeClient {
  constructor(private cfg: XpClientConfig) {}

  private async send(path: string, model: string, innerBody: string, opts: RequestOptions): Promise<{ response: Response }> {
    if (!isXpChannelSupported()) throw new XpApiError('e2ee_unsupported');
    const token = await this.cfg.getToken();
    if (!token) throw new XpApiError('show_upgrade_pro', 403);
    const origin = this.cfg.baseURL;

    for (let attempt = 0; attempt < 2; attempt++) {
      const keys = await fetchServerKeys(origin, attempt > 0);
      const session = await openSession(keys[0]);
      const sealed = await sealRequest(session, { ts: Math.floor(Date.now() / 1000), rid: randomId(), body: innerBody });

      let res: Response;
      try {
        res = await fetch(`${origin}${path}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'Privatemode-Version': XP_VERSION_HEADER,
            'Privatemode-Target-Model': model,
            'Privatemode-Content-Length-Tokens': String(Math.ceil(innerBody.length / 3)),
            ...(opts.headers ?? {}),
          },
          body: sealed,
          signal: opts.signal,
        });
      } catch (e: any) {
        if (e?.name === 'AbortError') throw e;
        throw new XpApiError('Failed to fetch');
      }

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        const err = await res.json().catch(() => null);
        const code: string = err?.error?.message || `http_${res.status}`;
        if (attempt === 0 && code === 'e2ee_unknown_key') continue;
        throw new XpApiError(code, res.status);
      }

      const extra: Record<string, string> = {};
      const chain = res.headers.get('x-xprivo-chain');
      if (chain) extra['x-xprivo-chain'] = chain;
      const response = await decryptResponse(res.body, session.resKey, extra, opts.signal);
      if (response.status >= 400) {
        const err = await response.json().catch(() => null);
        throw new XpApiError(err?.error?.message || `http_${response.status}`, response.status);
      }
      return { response };
    }
    throw new XpApiError('e2ee_unknown_key', 400);
  }

  private async *iterate(response: Response, signal?: AbortSignal): AsyncGenerator<any> {
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        if (signal?.aborted) return;
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, nl).replace(/\r$/, '');
          buffer = buffer.slice(nl + 1);
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (!data) continue;
          if (data === '[DONE]') return;
          let parsed: any;
          try { parsed = JSON.parse(data); } catch { continue; }
          yield parsed;
        }
      }
    } finally {
      reader.cancel().catch(() => {});
    }
  }

  chat = {
    completions: {
      create: (params: any, opts: RequestOptions = {}): any => {
        const model = String(params?.model ?? '');
        const run = (async () => {
          const { response } = await this.send('/v1/chat/completions', model, JSON.stringify(params), opts);
          if (params?.stream) return { data: this.iterate(response, opts.signal), response };
          return { data: await response.json(), response };
        })();
        const promise: any = run.then((r) => r.data);
        promise.catch(() => {});
        promise.withResponse = () => run;
        return promise;
      },
    },
  };

  audio = {
    transcriptions: {
      create: async (params: { file: File; model: string; response_format?: string }, opts: RequestOptions = {}): Promise<{ text: string }> => {
        const file = params.file;
        const bytes = new Uint8Array(await file.arrayBuffer());
        const inner = JSON.stringify({ file_b64: b64e(bytes), filename: file.name, mime: file.type, response_format: 'json' });
        const { response } = await this.send('/v1/audio/transcriptions', params.model, inner, opts);
        return response.json();
      },
    },
  };
}
