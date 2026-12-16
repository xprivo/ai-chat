
export type Align = 'left' | 'center' | 'right';

export type InlineToken =
  | {
      type: 'text';
      text: string;
      bold?: boolean;
      italic?: boolean;
      strike?: boolean;
      code?: boolean;
      href?: string;
    }
  | { type: 'br' };

export type Block =
  | { type: 'heading'; level: number; inline: InlineToken[]; align?: Align }
  | { type: 'paragraph'; inline: InlineToken[]; align?: Align }
  | {
      type: 'listItem';
      listId: number;
      ordered: boolean;
      level: number;
      number: number;
      checked: boolean | null;
      inline: InlineToken[];
    }
  | { type: 'quote'; blocks: Block[] }
  | { type: 'code'; lang: string; lines: string[] }
  | { type: 'hr' }
  | { type: 'spacer' }
  | { type: 'table'; header: InlineToken[][]; align: Align[]; rows: InlineToken[][][] };

export const SPACER_LINE = '&nbsp;';

const FENCE_LINE = /^\s*(`{3,}|~{3,})/;

export function expandBlankLines(src: string): string {
  if (!src || src.indexOf('\n') === -1) return src;
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let blank = 0;
  let fence: string | null = null;
  for (const l of lines) {
    const f = FENCE_LINE.exec(l);
    if (fence) {
      out.push(l);
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && /^\s*(`{3,}|~{3,})\s*$/.test(l)) fence = null;
      continue;
    }
    if (!l.trim()) {
      blank++;
      continue;
    }
    if (blank > 0) {
      if (blank >= 2 && out.length) {
        out.push('');
        for (let i = 0; i < blank - 1; i++) out.push(SPACER_LINE, '');
      } else {
        for (let i = 0; i < blank; i++) out.push('');
      }
      blank = 0;
    }
    out.push(l);
    if (f) fence = f[1];
  }
  return out.join('\n');
}

export function collapseBlankLines(src: string): string {
  if (!src || src.indexOf('\n\n') === -1) return src;
  const lines = src.split('\n');
  const out: string[] = [];
  let fence: string | null = null;
  let prevBlank = false;
  for (const l of lines) {
    const f = FENCE_LINE.exec(l);
    if (fence) {
      out.push(l);
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && /^\s*(`{3,}|~{3,})\s*$/.test(l)) fence = null;
      prevBlank = false;
      continue;
    }
    const blank = !l.trim();
    if (blank && prevBlank) continue;
    out.push(l);
    prevBlank = blank;
    if (f) fence = f[1];
  }
  return out.join('\n');
}

export function stripThought(content: string): string {
  if (!content) return '';
  let s = content.replace(/<thought>[\s\S]*?<\/thought>/gi, '');
  s = s.replace(/<\/?thought>/gi, '');
  return s.trim();
}

export function isolateCenterTags(s: string): string {
  if (!/<\/?center>/i.test(s)) return s;
  const lines = s.split('\n');
  const out: string[] = [];
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const f = /^\s*(`{3,}|~{3,})/.exec(l);
    if (fence) {
      out.push(l);
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && /^\s*(`{3,}|~{3,})\s*$/.test(l)) fence = null;
      continue;
    }
    if (f) {
      fence = f[1];
      out.push(l);
      continue;
    }
    if (/<center>/i.test(l) && !/<\/center>/i.test(l)) {
      let j = i + 1;
      const acc = [l];
      while (j < lines.length && j - i < 40 && !/<\/center>/i.test(lines[j])) {
        acc.push(lines[j]);
        j++;
      }
      if (j < lines.length && /<\/center>/i.test(lines[j])) {
        acc.push(lines[j]);
        out.push('', acc.map((x) => x.trim()).filter(Boolean).join('<br>'), '');
        i = j;
        continue;
      }
    }
    if (/<\/?center>/i.test(l)) out.push('', l, '');
    else out.push(l);
  }
  return out.join('\n');
}

function normalize(src: string): string {
  return isolateCenterTags(stripThought(src)
    .replace(/\r\n?/g, '\n')
    .replace(/[​﻿­]/g, '')
    .replace(/ /g, ' '));
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

function decodeEntities(s: string): string {
  if (s.indexOf('&') === -1) return s;
  return s.replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (m) => ENTITIES[m] ?? m);
}

const STRIP_TAGS = new Set([
  'center', 'div', 'span', 'p', 'cite', 'b', 'i', 'u', 'em', 'strong', 'sup', 'sub',
  'font', 'section', 'small', 'mark', 'thought', 'think', 'thinking', 'br', 'article',
]);

type InlineStyle = { bold?: boolean; italic?: boolean; strike?: boolean; href?: string };

function findClosingBackticks(s: string, from: number, n: number): number {
  let i = from;
  while (i < s.length) {
    if (s[i] === '`') {
      let m = 1;
      while (s[i + m] === '`') m++;
      if (m === n) return i;
      i += m;
    } else {
      i++;
    }
  }
  return -1;
}

function findCloser(s: string, from: number, c: string, n: number): number {
  let j = from;
  while (j < s.length) {
    const ch = s[j];
    if (ch === '\\') {
      j += 2;
      continue;
    }
    if (ch === '`') {
      let m = 1;
      while (s[j + m] === '`') m++;
      const end = findClosingBackticks(s, j + m, m);
      j = end >= 0 ? end + m : j + m;
      continue;
    }
    if (ch === c) {
      let m = 1;
      while (s[j + m] === c) m++;
      const prev = s[j - 1] ?? '';
      const next = s[j + m] ?? '';
      if (m === n && prev && !/\s/.test(prev) && (c === '*' || !/[A-Za-z0-9]/.test(next))) {
        return j;
      }
      j += m;
      continue;
    }
    j++;
  }
  return -1;
}

const LINK_RE = /\[([^\]\n]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/y;
const AUTOLINK_RE = /<(https?:\/\/[^>\s]+)>/y;
const BARE_URL_RE = /https?:\/\/[^\s<>()\[\]]*[^\s<>()\[\].,;:!?'"]/y;
const TAG_RE = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/y;
const ESCAPABLE = /[\\`*_{}\[\]()#+\-.!|~<>$]/;

function walk(s: string, st: InlineStyle, out: InlineToken[]): void {
  let buf = '';
  const flush = () => {
    if (buf) {
      out.push({ type: 'text', text: decodeEntities(buf), ...st });
      buf = '';
    }
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i];

    if (c === '\\' && i + 1 < s.length) {
      if (s[i + 1] === '\n') {
        flush();
        out.push({ type: 'br' });
        i += 2;
        continue;
      }
      if (ESCAPABLE.test(s[i + 1])) {
        buf += s[i + 1];
        i += 2;
        continue;
      }
    }

    if (c === '\n') {
      flush();
      out.push({ type: 'br' });
      i++;
      while (s[i] === ' ') i++;
      continue;
    }

    if (c === '`') {
      let n = 1;
      while (s[i + n] === '`') n++;
      const end = findClosingBackticks(s, i + n, n);
      if (end >= 0) {
        flush();
        let code = s.slice(i + n, end).replace(/\n/g, ' ');
        if (code.length > 1 && code.startsWith(' ') && code.endsWith(' ') && code.trim()) {
          code = code.slice(1, -1);
        }
        out.push({ type: 'text', text: code, code: true, href: st.href });
        i = end + n;
        continue;
      }
      buf += '`'.repeat(n);
      i += n;
      continue;
    }

    if (c === '<') {
      AUTOLINK_RE.lastIndex = i;
      const al = AUTOLINK_RE.exec(s);
      if (al) {
        flush();
        out.push({ type: 'text', text: al[1], ...st, href: al[1] });
        i += al[0].length;
        continue;
      }
      TAG_RE.lastIndex = i;
      const m = TAG_RE.exec(s);
      if (m && STRIP_TAGS.has(m[2].toLowerCase())) {
        flush();
        if (m[2].toLowerCase() === 'br') out.push({ type: 'br' });
        i += m[0].length;
        continue;
      }
    }

    if (c === '[') {
      LINK_RE.lastIndex = i;
      const m = LINK_RE.exec(s);
      if (m && !/^\s*javascript:/i.test(m[2])) {
        flush();
        walk(m[1] || m[2], { ...st, href: m[2] }, out);
        i += m[0].length;
        continue;
      }
    }

    if (c === '~' && s[i + 1] === '~') {
      const end = s.indexOf('~~', i + 2);
      if (end > i + 2 && !/\s/.test(s[i + 2])) {
        flush();
        walk(s.slice(i + 2, end), { ...st, strike: true }, out);
        i = end + 2;
        continue;
      }
    }

    if (c === '*' || c === '_') {
      let n = 1;
      while (s[i + n] === c && n < 3) n++;
      const prev = s[i - 1] ?? '';
      const next = s[i + n] ?? '';
      const canOpen = !!next && !/\s/.test(next) && (c === '*' || !/[A-Za-z0-9]/.test(prev));
      if (canOpen) {
        const j = findCloser(s, i + n, c, n);
        if (j >= 0) {
          flush();
          const ns: InlineStyle = { ...st };
          if (n === 1) ns.italic = true;
          else if (n === 2) ns.bold = true;
          else {
            ns.bold = true;
            ns.italic = true;
          }
          walk(s.slice(i + n, j), ns, out);
          i = j + n;
          continue;
        }
      }
      buf += c.repeat(n);
      i += n;
      continue;
    }

    if (c === 'h' && !st.href && (s[i + 1] === 't') && /^https?:\/\//.test(s.substr(i, 8))) {
      BARE_URL_RE.lastIndex = i;
      const m = BARE_URL_RE.exec(s);
      if (m) {
        flush();
        out.push({ type: 'text', text: m[0], ...st, href: m[0] });
        i += m[0].length;
        continue;
      }
    }

    buf += c;
    i++;
  }
  flush();
}

function sameStyle(a: any, b: any): boolean {
  return (
    !!a.bold === !!b.bold &&
    !!a.italic === !!b.italic &&
    !!a.strike === !!b.strike &&
    !!a.code === !!b.code &&
    (a.href || '') === (b.href || '')
  );
}

export function parseInline(src: string): InlineToken[] {
  const raw: InlineToken[] = [];
  walk(src, {}, raw);
  const merged: InlineToken[] = [];
  for (const t of raw) {
    const last = merged[merged.length - 1];
    if (t.type === 'text' && last && last.type === 'text' && sameStyle(last, t)) {
      last.text += t.text;
    } else {
      merged.push(t.type === 'text' ? { ...t } : t);
    }
  }
  while (merged.length && merged[0].type === 'br') merged.shift();
  while (merged.length && merged[merged.length - 1].type === 'br') merged.pop();
  return merged;
}


const FENCE_RE = /^(\s*)(`{3,}|~{3,})\s*([^\s`]*).*$/;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/;
const HR_RE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE_RE = /^\s{0,3}>\s?/;
const LIST_RE = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const SEP_RE = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;

function indentWidth(s: string): number {
  let w = 0;
  for (const ch of s) {
    if (ch === ' ') w++;
    else if (ch === '\t') w += 4;
    else break;
  }
  return w;
}

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  const cells: string[] = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\' && s[i + 1] === '|') {
      cur += '|';
      i++;
      continue;
    }
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode) {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim() !== '' || cells.length === 0) cells.push(cur.trim());
  return cells;
}

function isSepRow(line: string | undefined): boolean {
  if (!line) return false;
  return line.includes('-') && line.includes('|') && SEP_RE.test(line);
}

function isTableStart(lines: string[], i: number): boolean {
  return lines[i].includes('|') && isSepRow(lines[i + 1]) && splitRow(lines[i]).length >= 1;
}

function startsBlock(lines: string[], i: number): boolean {
  const l = lines[i];
  return (
    FENCE_RE.test(l) ||
    HEADING_RE.test(l) ||
    HR_RE.test(l) ||
    QUOTE_RE.test(l) ||
    LIST_RE.test(l) ||
    isTableStart(lines, i)
  );
}

interface Ctx {
  nextListId: number;
}

function parseLines(lines: string[], ctx: Ctx): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  let lastListId = -1;
  let lastListOrdered = false;
  let listIndents: number[] = [];

  const resetList = () => {
    lastListId = -1;
    listIndents = [];
  };

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    const f = FENCE_RE.exec(line);
    if (f) {
      const fence = f[2];
      const ch = fence[0];
      const indent = f[1].length;
      const code: string[] = [];
      i++;
      while (i < lines.length) {
        const m = /^\s*(`{3,}|~{3,})\s*$/.exec(lines[i]);
        if (m && m[1][0] === ch && m[1].length >= fence.length) {
          i++;
          break;
        }
        code.push(lines[i].replace(new RegExp('^\\s{0,' + indent + '}'), ''));
        i++;
      }
      blocks.push({ type: 'code', lang: f[3] || '', lines: code });
      resetList();
      continue;
    }

    const h = HEADING_RE.exec(line);
    if (h) {
      let text = h[2];
      let align: Align | undefined;
      if (/<center>/i.test(text)) {
        align = 'center';
      }
      blocks.push({ type: 'heading', level: h[1].length, inline: parseInline(text), align });
      resetList();
      i++;
      continue;
    }

    if (HR_RE.test(line)) {
      blocks.push({ type: 'hr' });
      resetList();
      i++;
      continue;
    }

    if (isTableStart(lines, i)) {
      const header = splitRow(lines[i]);
      const seps = splitRow(lines[i + 1]);
      const n = header.length;
      const align: Align[] = [];
      for (let c = 0; c < n; c++) {
        const s = (seps[c] || '').trim();
        const l = s.startsWith(':');
        const r = s.endsWith(':');
        align.push(l && r ? 'center' : r ? 'right' : 'left');
      }
      i += 2;
      const rows: InlineToken[][][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        const cells = splitRow(lines[i]);
        const row: InlineToken[][] = [];
        for (let c = 0; c < n; c++) row.push(parseInline(cells[c] ?? ''));
        rows.push(row);
        i++;
      }
      blocks.push({ type: 'table', header: header.map(parseInline), align, rows });
      resetList();
      continue;
    }

    if (QUOTE_RE.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && QUOTE_RE.test(lines[i])) {
        inner.push(lines[i].replace(QUOTE_RE, ''));
        i++;
      }
      blocks.push({ type: 'quote', blocks: parseLines(inner, ctx) });
      resetList();
      continue;
    }

    const li = LIST_RE.exec(line);
    if (li) {
      const indent = indentWidth(li[1]);
      const ordered = /\d/.test(li[2]);
      while (listIndents.length && indent < listIndents[listIndents.length - 1]) listIndents.pop();
      if (!listIndents.length || indent > listIndents[listIndents.length - 1]) listIndents.push(indent);
      const level = listIndents.length - 1;
      if (lastListId < 0 || (level === 0 && ordered !== lastListOrdered)) {
        lastListId = ctx.nextListId++;
      }
      if (level === 0) lastListOrdered = ordered;
      let text = li[3];
      let checked: boolean | null = null;
      const cb = /^\[( |x|X)\]\s+/.exec(text);
      if (cb) {
        checked = cb[1] !== ' ';
        text = text.slice(cb[0].length);
      }
      const num = ordered ? parseInt(li[2], 10) : 0;
      i++;
      while (
        i < lines.length &&
        lines[i].trim() &&
        indentWidth(lines[i]) > indent &&
        !LIST_RE.test(lines[i]) &&
        !FENCE_RE.test(lines[i])
      ) {
        text += '\n' + lines[i].trim();
        i++;
      }
      blocks.push({
        type: 'listItem',
        listId: lastListId,
        ordered,
        level: Math.min(level, 5),
        number: num,
        checked,
        inline: parseInline(text),
      });
      continue;
    }

    if (line.trim() === SPACER_LINE || line.trim() === '\u00a0') {
      blocks.push({ type: 'spacer' });
      resetList();
      i++;
      continue;
    }

    const para: string[] = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) {
      para.push(lines[i]);
      i++;
    }
    let text = para.map((l) => l.trim()).join('\n');
    let align: Align | undefined;
    if (/<center>/i.test(text)) align = 'center';
    const inline = parseInline(text);
    if (inline.length) blocks.push({ type: 'paragraph', inline, align });
    resetList();
  }
  return blocks;
}

export function parseMarkdown(src: string): Block[] {
  const lines = normalize(src).split('\n');
  return parseLines(lines, { nextListId: 1 });
}

export function inlineTextLength(tokens: InlineToken[]): number {
  let n = 0;
  for (const t of tokens) if (t.type === 'text') n += t.text.length;
  return n;
}
