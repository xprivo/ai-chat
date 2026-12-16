import { jsPDF } from 'jspdf';
import type { Align, Block, InlineToken } from './markdownBlocks';
import { parseMarkdown } from './markdownBlocks';

const PT = 25.4 / 72;

type RGB = [number, number, number];
type FontStyle = 'normal' | 'bold' | 'italic' | 'bolditalic';
export type PdfFamily = 'helvetica' | 'times' | 'courier';

const TEXT: RGB = [24, 24, 27];
const HEADING: RGB = [17, 24, 39];
const LINK: RGB = [29, 78, 216];
const CODE_FG: RGB = [31, 41, 55];
const CODE_BG: RGB = [238, 240, 243];
const QUOTE_FG: RGB = [75, 85, 99];
const GRID: RGB = [200, 204, 210];

interface Glyph {
  dataUrl: string;
  alias: string;
  w: number;
  h: number;
  base: number;
  pad: number;
}

interface Atom {
  text: string;
  family: PdfFamily;
  style: FontStyle;
  size: number;
  color: RGB;
  width: number;
  code?: boolean;
  strike?: boolean;
  link?: string;
  glyph?: Glyph;
}

interface Word {
  atoms: Atom[];
  width: number;
  space?: boolean;
  br?: boolean;
}

interface Line {
  words: Word[];
  width: number;
  size: number;
}


const CP1252_EXTRA = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039,
  0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122,
  0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

function isSafeCp(cp: number): boolean {
  return (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa1 && cp <= 0xff) || CP1252_EXTRA.has(cp);
}

const SAFE_FAST = /^[\x20-\x7E¡-ÿ]*$/;
const segmenter: any =
  typeof Intl !== 'undefined' && typeof (Intl as any).Segmenter === 'function'
    ? new (Intl as any).Segmenter(undefined, { granularity: 'grapheme' })
    : null;

function graphemes(s: string): string[] {
  if (segmenter) return Array.from(segmenter.segment(s), (x: any) => x.segment as string);
  return Array.from(s);
}

function splitRuns(text: string): { text: string; safe: boolean }[] {
  if (SAFE_FAST.test(text)) return [{ text, safe: true }];
  const runs: { text: string; safe: boolean }[] = [];
  for (const g of graphemes(text)) {
    const safe = Array.from(g).every((ch) => isSafeCp(ch.codePointAt(0) as number));
    const last = runs[runs.length - 1];
    if (last && last.safe === safe) last.text += g;
    else runs.push({ text: g, safe });
  }
  return runs;
}

function sanitize(text: string): string {
  return text.replace(/[​﻿­]/g, '').replace(/ /g, ' ').replace(/\t/g, '    ');
}


const GLYPH_SCALE = 4;
const EMOJI_FONTS =
  '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Segoe UI Symbol","Noto Sans","Arial Unicode MS"';
const CSS_FAMILY: Record<PdfFamily, string> = {
  helvetica: `Helvetica, Arial, "Helvetica Neue", ${EMOJI_FONTS}, sans-serif`,
  times: `"Times New Roman", Times, ${EMOJI_FONTS}, serif`,
  courier: `"Courier New", Courier, ${EMOJI_FONTS}, monospace`,
};

const glyphCache = new Map<string, Glyph | null>();
let glyphCanvas: HTMLCanvasElement | null = null;

function renderGlyph(
  text: string,
  family: PdfFamily,
  style: FontStyle,
  sizePt: number,
  color: RGB
): Glyph | null {
  const key = `${family}|${style}|${sizePt}|${color.join(',')}|${text}`;
  if (glyphCache.has(key)) return glyphCache.get(key) as Glyph | null;
  let result: Glyph | null = null;
  try {
    if (typeof document !== 'undefined') {
      if (!glyphCanvas) glyphCanvas = document.createElement('canvas');
      const canvas = glyphCanvas;
      const px = sizePt * GLYPH_SCALE;
      const font = `${style.includes('italic') ? 'italic ' : ''}${style.includes('bold') ? 'bold ' : ''}${px}px ${CSS_FAMILY[family]}`;
      let ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.font = font;
        const w = ctx.measureText(text).width;
        const pad = 2;
        const cw = Math.max(1, Math.ceil(w) + pad * 2);
        const ch = Math.ceil(px * 1.5);
        const baseline = Math.round(px * 1.15);
        canvas.width = cw;
        canvas.height = ch;
        ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
        ctx.clearRect(0, 0, cw, ch);
        ctx.font = font;
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = `rgb(${color[0]},${color[1]},${color[2]})`;
        ctx.fillText(text, pad, baseline);
        const mm = PT / GLYPH_SCALE;
        result = {
          dataUrl: canvas.toDataURL('image/png'),
          alias: 'g' + key,
          w: cw * mm,
          h: ch * mm,
          base: baseline * mm,
          pad: pad * mm,
        };
        (result as any).advance = w * mm;
      }
    }
  } catch (e) {
    result = null;
  }
  glyphCache.set(key, result);
  return result;
}


const widthCache = new Map<string, number>();

export interface FlowOptions {
  family?: PdfFamily;
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
  startY?: number;
  fontSize?: number;
}

export class PdfFlow {
  doc: jsPDF;
  family: PdfFamily;
  left: number;
  right: number;
  top: number;
  bottom: number;
  y: number;
  pageW: number;
  pageH: number;
  indent = 0;
  barXs: number[] = [];
  scale = 1;

  constructor(doc: jsPDF, opts: FlowOptions = {}) {
    this.doc = doc;
    this.family = opts.family || 'helvetica';
    this.left = opts.left ?? 20;
    this.right = opts.right ?? 20;
    this.top = opts.top ?? 20;
    this.bottom = opts.bottom ?? 20;
    this.pageW = doc.internal.pageSize.getWidth();
    this.pageH = doc.internal.pageSize.getHeight();
    this.y = opts.startY ?? this.top;
    this.scale = Math.min(Math.max(opts.fontSize ?? 11, 6), 40) / 11;
  }

  get width(): number {
    return this.pageW - this.left - this.right - this.indent;
  }


  private tw(family: PdfFamily, style: FontStyle, size: number, text: string): number {
    const key = `${family}|${style}|${size}|${text}`;
    let w = widthCache.get(key);
    if (w === undefined) {
      this.doc.setFont(family, style);
      this.doc.setFontSize(size);
      w =
        (this.doc.getStringUnitWidth(text, { doKerning: false } as any) * size) /
        this.doc.internal.scaleFactor;
      if (widthCache.size > 20000) widthCache.clear();
      widthCache.set(key, w);
    }
    return w;
  }

  private atom(
    text: string,
    family: PdfFamily,
    style: FontStyle,
    size: number,
    color: RGB,
    extra: { code?: boolean; strike?: boolean; link?: string }
  ): Atom {
    return { text, family, style, size, color, width: this.tw(family, style, size, text), ...extra };
  }

  private glyphAtom(
    text: string,
    family: PdfFamily,
    style: FontStyle,
    size: number,
    color: RGB,
    extra: { code?: boolean; strike?: boolean; link?: string }
  ): Atom {
    const g = renderGlyph(text, family, style, size, color);
    if (!g) {
      return { text: '', family, style, size, color, width: 0, ...extra };
    }
    return { text, family, style, size, color, width: (g as any).advance, glyph: g, ...extra };
  }

  newPage() {
    this.doc.addPage();
    this.y = this.top;
  }

  ensure(h: number) {
    if (this.y + h > this.pageH - this.bottom + 0.01) this.newPage();
  }

  words(
    tokens: InlineToken[],
    base: { size: number; bold?: boolean; italic?: boolean; color?: RGB }
  ): Word[] {
    const out: Word[] = [];
    let cur: Word | null = null;
    const flush = () => {
      if (cur) {
        out.push(cur);
        cur = null;
      }
    };
    for (const t of tokens) {
      if (t.type === 'br') {
        flush();
        out.push({ atoms: [], width: 0, br: true });
        continue;
      }
      const code = !!t.code;
      const bold = !!(base.bold || t.bold);
      const italic = !!(base.italic || t.italic);
      const style: FontStyle = bold && italic ? 'bolditalic' : bold ? 'bold' : italic ? 'italic' : 'normal';
      const family: PdfFamily = code ? 'courier' : this.family;
      const size = code ? base.size * 0.9 : base.size;
      const color: RGB = t.href ? LINK : code ? CODE_FG : base.color || TEXT;
      const extra = { code, strike: !!t.strike, link: t.href };
      for (const piece of sanitize(t.text).split(/(\s+)/)) {
        if (!piece) continue;
        if (/^\s+$/.test(piece)) {
          flush();
          const a = this.atom(' ', family, style, size, color, extra);
          out.push({ atoms: [a], width: a.width, space: true });
          continue;
        }
        for (const run of splitRuns(piece)) {
          const a = run.safe
            ? this.atom(run.text, family, style, size, color, extra)
            : this.glyphAtom(run.text, family, style, size, color, extra);
          if (!cur) cur = { atoms: [], width: 0 };
          cur.atoms.push(a);
          cur.width += a.width;
        }
      }
    }
    flush();
    return out;
  }

  private splitWord(word: Word, maxW: number): Word[] {
    const parts: Word[] = [];
    let cur: Word = { atoms: [], width: 0 };
    for (const a of word.atoms) {
      if (a.glyph || a.text.length <= 1) {
        if (cur.width + a.width > maxW && cur.atoms.length) {
          parts.push(cur);
          cur = { atoms: [], width: 0 };
        }
        cur.atoms.push(a);
        cur.width += a.width;
        continue;
      }
      let rest = a.text;
      while (rest.length) {
        let n = 0;
        let w = 0;
        while (n < rest.length) {
          const cw = this.tw(a.family, a.style, a.size, rest[n]);
          if (cur.width + w + cw > maxW && (n > 0 || cur.atoms.length)) break;
          w += cw;
          n++;
        }
        if (n === 0) {
          parts.push(cur);
          cur = { atoms: [], width: 0 };
          continue;
        }
        const piece = rest.slice(0, n);
        cur.atoms.push({ ...a, text: piece, width: w });
        cur.width += w;
        rest = rest.slice(n);
        if (rest.length) {
          parts.push(cur);
          cur = { atoms: [], width: 0 };
        }
      }
    }
    if (cur.atoms.length) parts.push(cur);
    return parts;
  }

  layout(words: Word[], maxW: number): Line[] {
    const lines: Line[] = [];
    let cur: Word[] = [];
    let w = 0;
    let size = 0;
    const push = () => {
      while (cur.length && cur[cur.length - 1].space) w -= (cur.pop() as Word).width;
      lines.push({ words: cur, width: w, size });
      cur = [];
      w = 0;
      size = 0;
    };
    for (const word of words) {
      if (word.br) {
        push();
        continue;
      }
      if (word.space) {
        if (!cur.length) continue;
        cur.push(word);
        w += word.width;
        continue;
      }
      const parts = word.width > maxW ? this.splitWord(word, maxW) : [word];
      for (const p of parts) {
        if (cur.length && w + p.width > maxW + 0.01) push();
        cur.push(p);
        w += p.width;
        for (const a of p.atoms) size = Math.max(size, a.size);
      }
    }
    if (cur.some((x) => !x.space)) push();
    return lines;
  }


  private drawAtom(a: Atom, x: number, base: number, lineSize: number) {
    const doc = this.doc;
    const sizeMm = lineSize * PT;
    if (a.code) {
      doc.setFillColor(CODE_BG[0], CODE_BG[1], CODE_BG[2]);
      doc.rect(x, base - sizeMm * 0.88, a.width, sizeMm * 1.2, 'F');
    }
    if (a.glyph) {
      doc.addImage(a.glyph.dataUrl, 'PNG', x - a.glyph.pad, base - a.glyph.base, a.glyph.w, a.glyph.h, a.glyph.alias, 'FAST');
    } else if (a.text && a.text !== ' ') {
      doc.setFont(a.family, a.style);
      doc.setFontSize(a.size);
      doc.setTextColor(a.color[0], a.color[1], a.color[2]);
      doc.text(a.text, x, base);
    }
    if (a.strike) {
      doc.setDrawColor(a.color[0], a.color[1], a.color[2]);
      doc.setLineWidth(0.2);
      doc.line(x, base - sizeMm * 0.3, x + a.width, base - sizeMm * 0.3);
    }
    if (a.link) {
      doc.setDrawColor(LINK[0], LINK[1], LINK[2]);
      doc.setLineWidth(0.15);
      doc.line(x, base + 0.5, x + a.width, base + 0.5);
      doc.link(x, base - sizeMm * 0.85, a.width, sizeMm * 1.1, { url: a.link });
    }
  }

  private drawWord(word: Word, x: number, base: number, lineSize: number): number {
    for (const a of word.atoms) {
      this.drawAtom(a, x, base, lineSize);
      x += a.width;
    }
    return x;
  }

  private drawBars(lh: number) {
    if (!this.barXs.length) return;
    this.doc.setFillColor(156, 163, 175);
    for (const bx of this.barXs) this.doc.rect(bx, this.y, 0.8, lh, 'F');
  }

  private drawLines(
    lines: Line[],
    o: { align: Align; lead: number; size: number; marker?: { words: Word[]; x: number } }
  ) {
    const x0 = this.left + this.indent;
    const maxW = this.width;
    lines.forEach((ln, i) => {
      const size = ln.size || o.size;
      const lh = size * PT * o.lead;
      this.ensure(lh);
      this.drawBars(lh);
      const base = this.y + (lh - size * PT) / 2 + size * PT * 0.8;
      let x = x0;
      if (o.align === 'center') x += (maxW - ln.width) / 2;
      else if (o.align === 'right') x += maxW - ln.width;
      for (const w of ln.words) x = this.drawWord(w, x, base, size);
      if (i === 0 && o.marker) {
        let mx = o.marker.x;
        for (const w of o.marker.words) mx = this.drawWord(w, mx, base, size);
      }
      this.y += lh;
    });
  }

  plainBlock(
    text: string,
    o: { x?: number; rightEdge?: number; maxW: number; size: number; color?: RGB; draw?: boolean }
  ): { width: number; height: number } {
    const toks: InlineToken[] = [];
    text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .forEach((ln, i) => {
        if (i) toks.push({ type: 'br' });
        if (ln.trim()) toks.push({ type: 'text', text: ln });
      });
    const lines = this.layout(this.words(toks, { size: o.size, color: o.color || TEXT }), o.maxW);
    const lead = 1.45;
    const width = lines.reduce((a, l) => Math.max(a, l.width), 0);
    const height = lines.reduce((a, l) => a + (l.size || o.size) * PT * lead, 0);
    if (o.draw === false || !lines.length) return { width, height };
    const x = o.rightEdge !== undefined ? o.rightEdge - width : o.x ?? this.left;
    const saved = { left: this.left, right: this.right, indent: this.indent, y: this.y, bars: this.barXs };
    this.left = x;
    this.right = this.pageW - x - o.maxW;
    this.indent = 0;
    this.barXs = [];
    this.drawLines(lines, { align: 'left', lead, size: o.size });
    this.left = saved.left;
    this.right = saved.right;
    this.indent = saved.indent;
    this.y = saved.y;
    this.barXs = saved.bars;
    return { width, height };
  }


  renderMarkdown(md: string) {
    this.renderBlocks(parseMarkdown(md));
  }

  renderBlocks(blocks: Block[]) {
    blocks.forEach((b, idx) => {
      const next = blocks[idx + 1];
      switch (b.type) {
        case 'heading':
          this.renderHeading(b);
          break;
        case 'spacer':
          this.ensure(11 * this.scale * PT * 1.45);
          this.y += 11 * this.scale * PT * 1.45;
          break;
        case 'paragraph':
          this.renderParagraph(b.inline, b.align || 'left', 11 * this.scale, 2.6);
          break;
        case 'listItem':
          this.renderListItem(b);
          if (!next || next.type !== 'listItem' || next.listId !== b.listId) this.y += 1.8;
          break;
        case 'quote': {
          const barX = this.left + this.indent;
          this.barXs.push(barX);
          this.indent += 5;
          this.renderBlocks(b.blocks);
          this.indent -= 5;
          this.barXs.pop();
          this.y += 1;
          break;
        }
        case 'code':
          this.renderCode(b.lines);
          break;
        case 'hr':
          this.ensure(6);
          this.doc.setDrawColor(GRID[0], GRID[1], GRID[2]);
          this.doc.setLineWidth(0.3);
          this.doc.line(this.left + this.indent, this.y + 2.5, this.left + this.indent + this.width, this.y + 2.5);
          this.y += 6;
          break;
        case 'table':
          this.renderTable(b);
          break;
      }
    });
  }

  private renderParagraph(inline: InlineToken[], align: Align, size: number, after: number, color?: RGB) {
    const inQuote = this.barXs.length > 0;
    const words = this.words(inline, { size, color: color || (inQuote ? QUOTE_FG : TEXT) });
    const lines = this.layout(words, this.width);
    if (!lines.length) return;
    this.drawLines(lines, { align, lead: 1.45, size });
    this.y += after;
  }

  private renderHeading(b: Extract<Block, { type: 'heading' }>) {
    const sizes = [0, 20, 16, 13.5, 12, 11, 11];
    const size = sizes[Math.min(b.level, 6)] * this.scale;
    if (this.y > this.top + 0.5) this.y += b.level <= 2 ? 4.5 : 3.2;
    const words = this.words(b.inline, { size, bold: true, color: HEADING });
    const lines = this.layout(words, this.width);
    if (!lines.length) return;
    this.ensure(size * PT * 1.3 * 2 + 4);
    this.drawLines(lines, { align: b.align || 'left', lead: 1.3, size });
    this.y += 1.6;
  }

  private renderListItem(b: Extract<Block, { type: 'listItem' }>) {
    const size = 11 * this.scale;
    const baseX = this.left + this.indent + b.level * 6;
    const markerText = b.checked !== null ? (b.checked ? '☑' : '☐') : b.ordered ? `${b.number}.` : b.level % 2 === 1 ? '–' : '•';
    const markerW = (b.ordered ? (String(b.number).length > 2 ? 9 : 7) : 5.5) * Math.max(1, this.scale);
    const marker = this.words([{ type: 'text', text: markerText }], { size, color: TEXT });
    const saved = this.indent;
    this.indent += b.level * 6 + markerW;
    const inQuote = this.barXs.length > 0;
    const words = this.words(b.inline, { size, color: inQuote ? QUOTE_FG : TEXT });
    const lines = this.layout(words, this.width);
    if (!lines.length) lines.push({ words: [], width: 0, size });
    this.drawLines(lines, { align: 'left', lead: 1.45, size, marker: { words: marker, x: baseX } });
    this.indent = saved;
    this.y += 0.9;
  }

  private renderCode(codeLines: string[]) {
    const size = 9 * this.scale;
    const pad = 3;
    const lh = size * PT * 1.4;
    const x0 = this.left + this.indent;
    const W = this.width;
    const innerW = W - pad * 2;
    const all: Line[] = [];
    const src = codeLines.length ? codeLines : [''];
    for (const raw of src) {
      const text = sanitize(raw).replace(/\s+$/, '');
      const atoms: Atom[] = [];
      for (const run of splitRuns(text)) {
        if (!run.text) continue;
        atoms.push(
          run.safe
            ? this.atom(run.text, 'courier', 'normal', size, CODE_FG, {})
            : this.glyphAtom(run.text, 'courier', 'normal', size, CODE_FG, {})
        );
      }
      let cur: Atom[] = [];
      let w = 0;
      const pushLine = () => {
        all.push({ words: [{ atoms: cur, width: w }], width: w, size });
        cur = [];
        w = 0;
      };
      for (const a of atoms) {
        if (a.glyph || a.text.length <= 1) {
          if (w + a.width > innerW && cur.length) pushLine();
          cur.push(a);
          w += a.width;
          continue;
        }
        let rest = a.text;
        while (rest.length) {
          let n = 0;
          let cw = 0;
          while (n < rest.length) {
            const c = this.tw('courier', 'normal', size, rest[n]);
            if (w + cw + c > innerW && (n > 0 || cur.length)) break;
            cw += c;
            n++;
          }
          if (n === 0) {
            pushLine();
            continue;
          }
          cur.push({ ...a, text: rest.slice(0, n), width: cw });
          w += cw;
          rest = rest.slice(n);
          if (rest.length) pushLine();
        }
      }
      pushLine();
    }

    this.y += 0.8;
    let idx = 0;
    while (idx < all.length) {
      let avail = this.pageH - this.bottom - this.y - pad * 2;
      let n = Math.floor(avail / lh);
      if (n < Math.min(2, all.length - idx)) {
        this.newPage();
        avail = this.pageH - this.bottom - this.y - pad * 2;
        n = Math.floor(avail / lh);
      }
      n = Math.max(1, Math.min(n, all.length - idx));
      const chunk = all.slice(idx, idx + n);
      const h = chunk.length * lh + pad * 2;
      this.doc.setFillColor(245, 246, 248);
      this.doc.setDrawColor(222, 225, 230);
      this.doc.setLineWidth(0.2);
      this.doc.roundedRect(x0, this.y, W, h, 1.5, 1.5, 'FD');
      let yy = this.y + pad;
      for (const ln of chunk) {
        const base = yy + (lh - size * PT) / 2 + size * PT * 0.8;
        let x = x0 + pad;
        for (const w of ln.words) x = this.drawWord(w, x, base, size);
        yy += lh;
      }
      this.y += h;
      idx += n;
      if (idx < all.length) this.newPage();
    }
    this.y += 2.6;
  }

  private renderTable(b: Extract<Block, { type: 'table' }>) {
    const n = b.header.length;
    if (!n) return;
    const padX = 2;
    const padY = 1.5;
    const size = 10 * this.scale;
    const W = this.width;
    const x0 = this.left + this.indent;

    const headW = b.header.map((c) => this.words(c, { size, bold: true, color: HEADING }));
    const bodyW = b.rows.map((r) => r.map((c) => this.words(c, { size })));

    const minC: number[] = new Array(n).fill(0);
    const prefC: number[] = new Array(n).fill(0);
    [headW, ...bodyW].forEach((row) =>
      row.forEach((ws, c) => {
        let line = 0;
        for (const w of ws) {
          if (w.br) {
            prefC[c] = Math.max(prefC[c], line);
            line = 0;
            continue;
          }
          line += w.width;
          if (!w.space) minC[c] = Math.max(minC[c], w.width);
        }
        prefC[c] = Math.max(prefC[c], line);
      })
    );
    const minW = minC.map((m) => Math.min(m, W * 0.45) + 2 * padX);
    const prefW = prefC.map((p, c) => Math.max(p + 2 * padX, minW[c]));
    const sumMin = minW.reduce((a, b2) => a + b2, 0);
    const sumPref = prefW.reduce((a, b2) => a + b2, 0);
    let colW: number[];
    if (sumPref <= W) colW = prefW.map((p) => (p * W) / sumPref);
    else if (sumMin >= W) colW = minW.map((m) => (m * W) / sumMin);
    else colW = minW.map((m, c) => m + ((prefW[c] - m) * (W - sumMin)) / (sumPref - sumMin));

    const drawRow = (cells: Word[][], header: boolean, retry = true) => {
      const laid = cells.map((ws, c) => this.layout(ws, colW[c] - 2 * padX));
      const lhOf = (ln: Line) => (ln.size || size) * PT * 1.35;
      const heights = laid.map((ls) => ls.reduce((a, l) => a + lhOf(l), 0));
      const rowH = Math.max(...heights, size * PT * 1.35) + 2 * padY;
      if (this.y + rowH > this.pageH - this.bottom + 0.01 && this.y > this.top + 0.5) {
        this.newPage();
        if (!header && retry) drawRow(headW, true, false);
      }
      let x = x0;
      this.doc.setLineWidth(0.2);
      this.doc.setDrawColor(GRID[0], GRID[1], GRID[2]);
      cells.forEach((_, c) => {
        if (header) {
          this.doc.setFillColor(236, 238, 242);
          this.doc.rect(x, this.y, colW[c], rowH, 'FD');
        } else {
          this.doc.rect(x, this.y, colW[c], rowH, 'S');
        }
        let yy = this.y + padY;
        for (const ln of laid[c]) {
          const lh = lhOf(ln);
          const s = ln.size || size;
          const base = yy + (lh - s * PT) / 2 + s * PT * 0.8;
          let tx = x + padX;
          const inner = colW[c] - 2 * padX;
          if (b.align[c] === 'center') tx += (inner - ln.width) / 2;
          else if (b.align[c] === 'right') tx += inner - ln.width;
          for (const w of ln.words) tx = this.drawWord(w, tx, base, s);
          yy += lh;
        }
        x += colW[c];
      });
      this.y += rowH;
    };

    this.y += 0.8;
    drawRow(headW, true);
    bodyW.forEach((row) => drawRow(row, false));
    this.y += 3.5;
  }
}

export function addPageNumbers(doc: jsPDF, family: PdfFamily = 'helvetica') {
  const total = doc.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont(family, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text(`${i} / ${total}`, w / 2, h - 10, { align: 'center' });
  }
  doc.setTextColor(0, 0, 0);
}

export function createAnswerPdf(markdown: string, family: PdfFamily = 'helvetica'): jsPDF {
  const doc = new jsPDF();
  const flow = new PdfFlow(doc, { family, left: 20, right: 20, top: 20, bottom: 20 });
  flow.renderMarkdown(markdown);
  addPageNumbers(doc, family);
  return doc;
}
