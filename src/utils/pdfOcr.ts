import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { capacitorStorage } from './capacitorStorage';
import { pdfItemsToText } from './pdfText';
import { ocrPrivatePage, PrivateOcrError } from './privatemodeClient';
import type { PrivateModelInfo } from './privatemodeClient';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const OCR_API = 'https://www.xprivo.com/auth/pm-ocr';

export interface OcrConfig {
  enabled: boolean;
  eligible: boolean;
  reason: string;
  audience: 'team' | 'paid';
  creditsRemaining: number;
  creditsPerPage: number;
  maxPages: number;
  renderMaxSide: number;
  jpegQuality: number;
  concurrency: number;
  pick: { minTextChars: number; images: boolean; minDrawOps: number };
}

let cfgCache: { at: number; key: string; cfg: OcrConfig | null } | null = null;
const CFG_TTL_MS = 60_000;

function num(v: unknown, d: number, lo: number, hi: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
}

async function api(body: unknown, proKey: string): Promise<{ ok: boolean; status: number; data: any }> {
  try {
    const res = await fetch(OCR_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${proKey}` },
      body: JSON.stringify(body),
    });
    let data: any = null;
    try { data = await res.json(); } catch { }
    return { ok: res.ok && data?.success === true, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

export async function getOcrConfig(force = false): Promise<OcrConfig | null> {
  const proKey = await capacitorStorage.getItem('pro_key');
  if (!proKey) return null;
  if (!force && cfgCache && cfgCache.key === proKey && Date.now() - cfgCache.at < CFG_TTL_MS) return cfgCache.cfg;
  const r = await api({ action: 'config' }, proKey);
  let cfg: OcrConfig | null = null;
  if (r.ok && r.data) {
    const d = r.data;
    cfg = {
      enabled: d.enabled === true,
      eligible: d.eligible === true,
      reason: typeof d.reason === 'string' ? d.reason : '',
      audience: d.audience === 'paid' ? 'paid' : 'team',
      creditsRemaining: num(d.credits_remaining, 0, 0, 1e9),
      creditsPerPage: num(d.credits_per_page, 1, 1, 20),
      maxPages: num(d.max_pages, 150, 1, 1000),
      renderMaxSide: num(d.render_max_side, 1600, 800, 2400),
      jpegQuality: num(d.jpeg_quality, 0.85, 0.5, 0.95),
      concurrency: Math.round(num(d.concurrency, 3, 1, 6)),
      pick: {
        minTextChars: num(d.pick?.min_text_chars, 120, 0, 5000),
        images: d.pick?.images !== false,
        minDrawOps: num(d.pick?.min_draw_ops, 80, 0, 100000),
      },
    };
  }
  cfgCache = { at: Date.now(), key: proKey, cfg };
  return cfg;
}


export type OcrReason = '' | 'scan' | 'image' | 'graphics';
export interface PdfPageInfo { page: number; chars: number; images: number; drawOps: number; reason: OcrReason }
export interface OcrAnalysis {
  total: number;
  infos: PdfPageInfo[];
  recommended: number[];
  recommendedTotal: number;
  texts: string[];
}

const MIN_IMAGE_AREA = 200 * 200;
const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

function pageTextOf(items: any[]): string {
  let text = '';
  try { text = pdfItemsToText(items as any[]); } catch { }
  if (!text) text = items.map((i: any) => i.str).join(' ');
  return text;
}

export function mergePageTexts(texts: string[], ocr: Record<number, string>): string {
  let full = '';
  for (let i = 0; i < texts.length; i++) {
    const n = i + 1;
    const o = typeof ocr[n] === 'string' ? ocr[n].trim() : '';
    const t = o || texts[i];
    if (t && t.trim()) full += `Page ${n}:\n${t}\n\n`;
  }
  return full.trim();
}


export class OcrFlowError extends Error {
  constructor(public code: string, public creditsRemaining?: number) { super(code); this.name = 'OcrFlowError'; }
}

export interface OcrRunResult {
  text: string;
  ocrPages: number[];
  failedPages: number[];
  fatal?: string;
  refundedPages: number;
  creditsCharged: number;
  creditsRemaining: number | null;
}

export interface OcrFlow {
  analyze(onProgress?: (done: number, total: number) => void): Promise<OcrAnalysis>;
  run(pages: number[], onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<OcrRunResult>;
  dispose(): void;
}

const FATAL_CODES = new Set([
  'ocr_token_invalid', 'ocr_no_pages_left', 'ocr_disabled', 'ocr_team_only', 'ocr_daily_limit',
  'show_upgrade_pro', 'show_not_pro_anymore', 'show_limit_reached_pro', 'wrong_key', 'unavailable', 'rate_limited',
]);

async function renderPageJpeg(pdf: any, pageNumber: number, maxSide: number, quality: number): Promise<string> {
  const page = await pdf.getPage(pageNumber);
  try {
    const base = page.getViewport({ scale: 1 });
    const scale = Math.max(0.5, Math.min(4, maxSide / Math.max(base.width, base.height)));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no_canvas');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport } as any).promise;
    const url = canvas.toDataURL('image/jpeg', quality);
    canvas.width = 0; canvas.height = 0;
    return url;
  } finally {
    try { page.cleanup(); } catch { }
  }
}

export function createOcrFlow(file: File, cfg: OcrConfig, model: PrivateModelInfo): OcrFlow {
  let pdf: any = null;
  let analysis: OcrAnalysis | null = null;
  let analyzing: Promise<OcrAnalysis> | null = null;

  async function load() {
    if (pdf) return pdf;
    const buf = await file.arrayBuffer();
    pdf = await (pdfjsLib as any).getDocument({ data: new Uint8Array(buf) }).promise;
    return pdf;
  }

  async function doAnalyze(onProgress?: (done: number, total: number) => void): Promise<OcrAnalysis> {
    const doc = await load();
    const total: number = doc.numPages;
    const OPS: any = (pdfjsLib as any).OPS || {};
    const imageOps = new Set<number>([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintImageXObjectRepeat, OPS.paintJpegXObject].filter((n) => typeof n === 'number'));
    const pathOp: number | undefined = OPS.constructPath;

    const texts: string[] = [];
    const raw: { chars: number; sigs: string[]; drawOps: number }[] = [];
    for (let p = 1; p <= total; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const text = pageTextOf(tc.items as any[]);
      texts.push(text);
      const chars = text.replace(/\s+/g, '').length;

      const sigs: string[] = [];
      let drawOps = 0;
      try {
        const list = await page.getOperatorList();
        for (let i = 0; i < list.fnArray.length; i++) {
          const fn = list.fnArray[i];
          if (imageOps.has(fn)) {
            const a = list.argsArray[i];
            let w: any; let h: any;
            if (a && typeof a[0] === 'object' && a[0] !== null) { w = a[0].width; h = a[0].height; } else { w = a?.[1]; h = a?.[2]; }
            sigs.push(typeof w === 'number' && typeof h === 'number' ? `${w}x${h}` : 'big');
          } else if (pathOp !== undefined && fn === pathOp) {
            const a = list.argsArray[i];
            drawOps += Array.isArray(a?.[0]) ? a[0].length : 1;
          }
        }
      } catch { }
      raw.push({ chars, sigs, drawOps });
      try { page.cleanup(); } catch { }

      onProgress?.(p, total);
      if (p % 4 === 0) await yieldToUi();
    }

    const sigPages = new Map<string, number>();
    for (const r of raw) for (const s of new Set(r.sigs)) sigPages.set(s, (sigPages.get(s) ?? 0) + 1);
    const decorative = new Set<string>();
    if (total >= 5) for (const [s, n] of sigPages) if (n / total >= 0.6) decorative.add(s);

    const infos: PdfPageInfo[] = raw.map((r, i) => {
      const content = r.sigs.filter((s) => {
        if (decorative.has(s)) return false;
        if (s === 'big') return true;
        const [w, h] = s.split('x').map(Number);
        return w * h >= MIN_IMAGE_AREA;
      });
      let reason: OcrReason = '';
      if (r.chars < cfg.pick.minTextChars) reason = 'scan';
      else if (cfg.pick.images && content.length > 0) reason = 'image';
      else if (cfg.pick.minDrawOps > 0 && r.drawOps >= cfg.pick.minDrawOps) reason = 'graphics';
      return { page: i + 1, chars: r.chars, images: content.length, drawOps: r.drawOps, reason };
    });
    const all = infos.filter((i) => i.reason !== '').map((i) => i.page);
    analysis = { total, infos, recommended: all.slice(0, cfg.maxPages), recommendedTotal: all.length, texts };
    return analysis;
  }

  return {
    analyze(onProgress) {
      if (analysis) return Promise.resolve(analysis);
      if (!analyzing) analyzing = doAnalyze(onProgress).catch((e) => { analyzing = null; throw e; });
      return analyzing;
    },

    async run(pages, onProgress, signal) {
      const an = analysis ?? (await this.analyze());
      const wanted = Array.from(new Set(pages)).filter((p) => p >= 1 && p <= an.total).sort((a, b) => a - b).slice(0, cfg.maxPages);
      if (wanted.length === 0) throw new OcrFlowError('invalid_request');
      const proKey = await capacitorStorage.getItem('pro_key');
      if (!proKey) throw new OcrFlowError('show_upgrade_pro');

      const reserve = await api({ action: 'reserve', pages: wanted.length }, proKey);
      if (!reserve.ok) {
        const code = String(reserve.data?.error?.message ?? (reserve.status === 0 ? 'failed' : 'failed'));
        throw new OcrFlowError(code, typeof reserve.data?.credits_remaining === 'number' ? reserve.data.credits_remaining : undefined);
      }
      const token: string = reserve.data.token;
      const charged: number = Number(reserve.data.credits_charged) || wanted.length * cfg.creditsPerPage;

      const results: Record<number, string> = {};
      const failed: number[] = [];
      let fatal: string | undefined;
      let done = 0;
      let aborted = false;
      const queue = wanted.slice();
      onProgress(0, wanted.length);

      const worker = async () => {
        while (queue.length > 0 && !fatal && !aborted) {
          if (signal.aborted) { aborted = true; return; }
          const p = queue.shift() as number;
          try {
            const doc = await load();
            let side = cfg.renderMaxSide; let q = cfg.jpegQuality;
            let md: string;
            try {
              md = await ocrPrivatePage({ model, imageDataUrl: await renderPageJpeg(doc, p, side, q), ocrToken: token, signal });
            } catch (e: any) {
              if (e instanceof PrivateOcrError && e.code === 'page_too_big') {
                side = Math.round(side * 0.7); q = Math.max(0.5, q - 0.15);
                md = await ocrPrivatePage({ model, imageDataUrl: await renderPageJpeg(doc, p, side, q), ocrToken: token, signal });
              } else { throw e; }
            }
            if (md.trim()) results[p] = md;
          } catch (e: any) {
            if (signal.aborted || e?.name === 'AbortError') { aborted = true; return; }
            if (e instanceof PrivateOcrError && FATAL_CODES.has(e.code)) { fatal = e.code; failed.push(p, ...queue.splice(0)); return; }
            failed.push(p);
            console.warn('[ocr] page failed', p, e?.message ?? e);
          } finally {
            done++;
            onProgress(Math.min(done, wanted.length), wanted.length);
          }
        }
      };

      try {
        await Promise.all(Array.from({ length: Math.min(cfg.concurrency, wanted.length) }, () => worker()));
      } finally {
        cfgCache = null;
      }

      let refunded = 0; let remaining: number | null = null;
      try {
        const fin = await api({ action: 'finish', token }, proKey);
        if (fin.ok) { refunded = Number(fin.data.refunded_pages) || 0; remaining = typeof fin.data.credits_remaining === 'number' ? fin.data.credits_remaining : null; }
      } catch { }

      if (aborted || signal.aborted) {
        const err: any = new Error('aborted'); err.name = 'AbortError'; throw err;
      }
      const ocrPages = Object.keys(results).map(Number).sort((a, b) => a - b);
      return {
        text: mergePageTexts(an.texts, results),
        ocrPages,
        failedPages: failed.sort((a, b) => a - b),
        fatal,
        refundedPages: refunded,
        creditsCharged: charged,
        creditsRemaining: remaining,
      };
    },

    dispose() {
      try { pdf?.destroy?.(); } catch { }
      pdf = null; analysis = null; analyzing = null;
    },
  };
}
