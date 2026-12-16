import { expandBlankLines, parseMarkdown } from './docExport/markdownBlocks';
import type { Align, Block, InlineToken } from './docExport/markdownBlocks';


const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function hrefAllowed(h: string): boolean {
  return !/^\s*(javascript|data|vbscript|file):/i.test(h);
}

export function normalizeHref(input: string): string | null {
  const t = input.trim();
  if (!t) return null;
  if (/^(https?:\/\/|mailto:)/i.test(t)) return t;
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return null;
  if (/^[#/]/.test(t)) return t;
  return 'https://' + t;
}

function inlineHtml(tokens: InlineToken[]): string {
  let out = '';
  for (const t of tokens) {
    if (t.type === 'br') {
      out += '<br>';
      continue;
    }
    let h = esc(t.text);
    if (t.code) h = `<code>${h}</code>`;
    if (t.strike) h = `<s>${h}</s>`;
    if (t.italic) h = `<em>${h}</em>`;
    if (t.bold) h = `<strong>${h}</strong>`;
    if (t.href && hrefAllowed(t.href)) h = `<a href="${esc(t.href)}">${h}</a>`;
    out += h;
  }
  return out;
}

const alignStyle = (a?: Align) => (a === 'center' || a === 'right' ? ` style="text-align:${a}"` : '');

type ListItem = Extract<Block, { type: 'listItem' }>;

function listHtml(items: ListItem[]): string {
  let i = 0;
  const build = (level: number): string => {
    const tag = items[i].ordered ? 'ol' : 'ul';
    let out = `<${tag}>`;
    while (i < items.length && items[i].level >= level) {
      if (items[i].level > level) {
        out += `<li>${build(items[i].level)}</li>`;
        continue;
      }
      const it = items[i++];
      const box = it.checked === null ? '' : it.checked ? '[x] ' : '[ ] ';
      let li = `<li>${box}${inlineHtml(it.inline)}`;
      while (i < items.length && items[i].level > level) li += build(items[i].level);
      out += li + '</li>';
    }
    return out + `</${tag}>`;
  };
  let html = '';
  while (i < items.length) html += build(items[i].level);
  return html;
}

export function blocksToHtml(blocks: Block[]): string {
  let html = '';
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    switch (b.type) {
      case 'heading': {
        const n = Math.min(Math.max(b.level, 1), 6);
        html += `<h${n}${alignStyle(b.align)}>${inlineHtml(b.inline)}</h${n}>`;
        break;
      }
      case 'paragraph':
        html += `<p${alignStyle(b.align)}>${inlineHtml(b.inline)}</p>`;
        break;
      case 'listItem': {
        const group: ListItem[] = [b];
        while (i + 1 < blocks.length) {
          const nx = blocks[i + 1];
          if (nx.type === 'listItem' && nx.listId === b.listId) {
            group.push(nx);
            i++;
          } else break;
        }
        html += listHtml(group);
        break;
      }
      case 'quote':
        html += `<blockquote>${blocksToHtml(b.blocks)}</blockquote>`;
        break;
      case 'code':
        html += `<pre data-lang="${esc(b.lang)}"><code>${esc(b.lines.join('\n'))}</code></pre>`;
        break;
      case 'hr':
        html += '<hr>';
        break;
      case 'spacer':
        html += '<p><br></p>';
        break;
      case 'table': {
        html += '<table><thead><tr>';
        b.header.forEach((c, k) => (html += `<th${alignStyle(b.align[k])}>${inlineHtml(c)}</th>`));
        html += '</tr></thead><tbody>';
        for (const r of b.rows) {
          html += '<tr>';
          r.forEach((c, k) => (html += `<td${alignStyle(b.align[k])}>${inlineHtml(c)}</td>`));
          html += '</tr>';
        }
        html += '</tbody></table>';
        break;
      }
    }
  }
  return html;
}

export function markdownToEditorHtml(markdown: string, thoughts: string[], chipLabel: string): string {
  const re = /<thought>[\s\S]*?<\/thought>/gi;
  let html = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markdown))) {
    html += blocksToHtml(parseMarkdown(expandBlankLines(markdown.slice(last, m.index))));
    html += `<div class="xp-thought" contenteditable="false" data-xp-thought="${thoughts.length}">${esc(chipLabel)}</div>`;
    thoughts.push(m[0]);
    last = re.lastIndex;
  }
  html += blocksToHtml(parseMarkdown(expandBlankLines(markdown.slice(last))));
  return html || '<p><br></p>';
}


const BLOCK_TAGS = new Set([
  'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'HR',
  'TABLE', 'CENTER', 'SECTION', 'ARTICLE',
]);

function escText(s: string): string {
  let t = s.replace(/ /g, ' ').replace(/\\/g, '\\\\');
  t = t.replace(/([*`\[])/g, '\\$1');
  t = t.replace(/<(?=[A-Za-z/!])/g, '\\<');
  t = t.replace(/~~/g, '\\~\\~');
  t = t.replace(/_/g, (_m, off: number) => {
    const prev = t[off - 1] ?? '';
    const next = t[off + 1] ?? '';
    return /[A-Za-z0-9]/.test(prev) && /[A-Za-z0-9]/.test(next) ? '_' : '\\_';
  });
  return t;
}

function guardStart(text: string): string {
  return text
    .replace(/^(#{1,6})(\s|$)/, '\\$1$2')
    .replace(/^([>+-])(\s|$)/, '\\$1$2')
    .replace(/^(\d{1,9})([.)])(\s|$)/, '$1\\$2$3');
}

function isCentered(el: HTMLElement): boolean {
  if (el.tagName === 'CENTER') return true;
  if ((el.getAttribute('align') || '').toLowerCase() === 'center') return true;
  return el.style?.textAlign === 'center';
}

function cellAlign(el: HTMLElement | undefined): Align {
  if (!el) return 'left';
  const a = (el.style?.textAlign || el.getAttribute('align') || '').toLowerCase();
  return a === 'center' ? 'center' : a === 'right' ? 'right' : 'left';
}

function wrapMarker(marker: string, inner: string): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner)!;
  if (!m[2]) return inner;
  return m[1] + marker + m[2] + marker + m[3];
}

function inlineKey(el: HTMLElement): string | null {
  if (el.getAttribute('style') && !/^\s*$/.test(el.getAttribute('style') || '')) return null;
  switch (el.tagName) {
    case 'B':
    case 'STRONG':
      return 'b';
    case 'I':
    case 'EM':
      return 'i';
    case 'S':
    case 'STRIKE':
    case 'DEL':
      return 's';
    case 'CODE':
      return 'c';
    case 'U':
      return 'u';
    case 'A':
      return 'a:' + (el.getAttribute('href') || '');
    default:
      return null;
  }
}

function mergeAdjacent(parent: Node) {
  let child = parent.firstChild;
  while (child) {
    if (child.nodeType === 1) {
      const el = child as HTMLElement;
      const key = inlineKey(el);
      let next = el.nextSibling;
      while (key && next && next.nodeType === 1 && inlineKey(next as HTMLElement) === key) {
        while (next.firstChild) el.appendChild(next.firstChild);
        const after: ChildNode | null = next.nextSibling;
        next.parentNode!.removeChild(next);
        next = after;
      }
      mergeAdjacent(el);
    }
    child = child.nextSibling;
  }
  parent.normalize();
}

function inlineChildren(parent: Node): string {
  let out = '';
  parent.childNodes.forEach((c) => (out += inlineNode(c)));
  return out;
}

function inlineNode(n: Node): string {
  if (n.nodeType === 3) return escText(n.nodeValue || '');
  if (n.nodeType !== 1) return '';
  const el = n as HTMLElement;
  const tag = el.tagName;
  if (tag === 'BR') return '\n';
  if (el.hasAttribute('data-xp-thought')) return '';
  if (tag === 'IMG') {
    const src = el.getAttribute('src') || '';
    return /^https?:/i.test(src) ? `![${escText(el.getAttribute('alt') || '')}](${src})` : '';
  }
  if (tag === 'CODE') {
    const text = (el.textContent || '').replace(/ /g, ' ').replace(/\n/g, ' ');
    if (!text) return '';
    const runs = text.match(/`+/g) || [];
    const n2 = runs.reduce((a, r) => Math.max(a, r.length), 0) + 1;
    const fence = '`'.repeat(n2);
    return fence + (n2 > 1 || text.startsWith('`') || text.endsWith('`') ? ` ${text} ` : text) + fence;
  }

  let r = inlineChildren(el);
  const st = el.style;
  const bold = tag === 'B' || tag === 'STRONG' || st?.fontWeight === 'bold' || parseInt(st?.fontWeight || '0', 10) >= 600;
  const italic = tag === 'I' || tag === 'EM' || st?.fontStyle === 'italic';
  const strike = tag === 'S' || tag === 'STRIKE' || tag === 'DEL' || /line-through/.test(st?.textDecoration || '') ||
    /line-through/.test((st as any)?.textDecorationLine || '');
  if (strike) r = wrapMarker('~~', r);
  if (italic) r = wrapMarker('*', r);
  if (bold) r = wrapMarker('**', r);
  if (tag === 'A') {
    const href = el.getAttribute('href') || '';
    if (href && hrefAllowed(href)) {
      const dest = /[\s()]/.test(href) ? `<${href}>` : href;
      return r.trim() ? `[${r}](${dest})` : href;
    }
  }
  if (tag === 'DIV' || tag === 'P') return r + '\n';
  return r;
}

function preText(el: HTMLElement): string {
  let out = '';
  const walk = (n: Node) => {
    if (n.nodeType === 3) {
      out += n.nodeValue || '';
      return;
    }
    if (n.nodeType !== 1) return;
    const e = n as HTMLElement;
    if (e.tagName === 'BR') {
      out += '\n';
      return;
    }
    const blk = e.tagName === 'DIV' || e.tagName === 'P';
    if (blk && out && !out.endsWith('\n')) out += '\n';
    e.childNodes.forEach(walk);
  };
  el.childNodes.forEach(walk);
  return out.replace(/ /g, ' ').replace(/\n+$/, '');
}

function hasBlockChild(el: HTMLElement): boolean {
  return Array.from(el.children).some((c) => BLOCK_TAGS.has(c.tagName) || c.hasAttribute('data-xp-thought'));
}

function listMd(list: HTMLElement, depth: number): string {
  const ordered = list.tagName === 'OL';
  let n = parseInt(list.getAttribute('start') || '1', 10) || 1;
  const indent = '    '.repeat(depth);
  const lines: string[] = [];
  const items: HTMLElement[] = Array.from(list.children).filter((c) => c.tagName === 'LI') as HTMLElement[];
  for (const li of items) {
    let text = '';
    const nested: string[] = [];
    li.childNodes.forEach((c) => {
      if (c.nodeType === 1) {
        const e = c as HTMLElement;
        if (e.tagName === 'UL' || e.tagName === 'OL') {
          nested.push(listMd(e, depth + 1));
          return;
        }
        if (e.tagName === 'P' || e.tagName === 'DIV') {
          const inner = inlineChildren(e).replace(/\n+$/, '');
          if (inner.trim()) text += (text && !text.endsWith('\n') ? '\n' : '') + inner;
          return;
        }
      }
      text += inlineNode(c);
    });
    text = text.replace(/^\s+|\s+$/g, '').replace(/^\\\[( |x|X)\] /, '[$1] ');
    const marker = ordered ? `${n++}. ` : '- ';
    const body = text.replace(/\n+/g, '\n' + indent + '  ');
    lines.push(indent + marker + guardStart(body));
    for (const nl of nested) if (nl) lines.push(nl);
  }
  return lines.join('\n');
}

function tableMd(table: HTMLElement): string {
  const rows = Array.from(table.querySelectorAll('tr'));
  if (!rows.length) return '';
  const cellsOf = (tr: Element) => Array.from(tr.children).filter((c) => c.tagName === 'TD' || c.tagName === 'TH') as HTMLElement[];
  const head = cellsOf(rows[0]);
  const n = Math.max(head.length, ...rows.map((r) => cellsOf(r).length), 1);
  const txt = (c?: HTMLElement) =>
    c ? inlineChildren(c).replace(/\s*\n+\s*/g, ' ').replace(/\|/g, '\\|').trim() : '';
  const line = (cells: string[]) => '| ' + cells.join(' | ') + ' |';
  const out: string[] = [];
  const pad = (a: string[]) => Array.from({ length: n }, (_, i) => a[i] ?? '');
  out.push(line(pad(head.map(txt))));
  out.push(
    line(
      Array.from({ length: n }, (_, i) => {
        const a = cellAlign(head[i]);
        return a === 'center' ? ':---:' : a === 'right' ? '---:' : '---';
      })
    )
  );
  for (const tr of rows.slice(1)) out.push(line(pad(cellsOf(tr).map(txt))));
  return out.join('\n');
}

function blockMd(el: HTMLElement, thoughts: string[]): string {
  const tag = el.tagName;
  if (/^H[1-6]$/.test(tag)) {
    const t = inlineChildren(el).replace(/\n+/g, ' ').trim();
    if (!t) return '';
    return '#'.repeat(Number(tag[1])) + ' ' + (isCentered(el) ? `<center>${t}</center>` : t);
  }
  if (tag === 'UL' || tag === 'OL') return listMd(el, 0);
  if (tag === 'LI') {
    const ul = document.createElement('ul');
    ul.appendChild(el.cloneNode(true));
    return listMd(ul, 0);
  }
  if (tag === 'BLOCKQUOTE') {
    const inner = joinBlocks(blocksOf(el, thoughts));
    if (!inner.trim()) return '';
    return inner.split('\n').map((l) => (l ? '> ' + l : '>')).join('\n');
  }
  if (tag === 'PRE') {
    const code = preText(el);
    const lang = (el.getAttribute('data-lang') || '').replace(/[^\w+#.-]/g, '');
    const runs = code.match(/`{3,}/g) || [];
    const fence = '`'.repeat(Math.max(3, runs.reduce((a, r) => Math.max(a, r.length + 1), 0)));
    return `${fence}${lang}\n${code}\n${fence}`;
  }
  if (tag === 'HR') return '---';
  if (tag === 'TABLE') return tableMd(el);
  if (hasBlockChild(el)) return joinBlocks(blocksOf(el, thoughts));
  const t = inlineChildren(el).replace(/[ \t]+\n/g, '\n').replace(/^\n+|\n+$/g, '').trim();
  if (!t) return '';
  return isCentered(el) ? `<center>${t}</center>` : guardStart(t);
}

const SP = '\u0001';

function joinBlocks(parts: string[]): string {
  let out = '';
  let started = false;
  let extra = 0;
  for (const p of parts) {
    if (p === SP) {
      if (started) extra++;
      continue;
    }
    if (!started) {
      out = p;
      started = true;
      continue;
    }
    out += '\n\n' + '\n'.repeat(extra) + p;
    extra = 0;
  }
  return out;
}

const isEmptyParagraph = (el: HTMLElement): boolean =>
  (el.tagName === 'P' || el.tagName === 'DIV') &&
  !el.hasAttribute('data-xp-thought') &&
  !(el.textContent || '').replace(/[\u00a0\s]/g, '') &&
  !el.querySelector('img,hr,table,pre,ul,ol,blockquote');

function blocksOf(parent: Node, thoughts: string[]): string[] {
  const out: string[] = [];
  let run = '';
  const flush = () => {
    const t = run.replace(/[ \t]+\n/g, '\n').replace(/^\n+|\n+$/g, '').trim();
    if (t) out.push(guardStart(t));
    run = '';
  };
  parent.childNodes.forEach((n) => {
    if (n.nodeType === 1) {
      const el = n as HTMLElement;
      if (el.hasAttribute('data-xp-thought')) {
        flush();
        const raw = thoughts[Number(el.getAttribute('data-xp-thought'))];
        if (raw) out.push(raw);
        return;
      }
      if (isEmptyParagraph(el)) {
        flush();
        out.push(SP);
        return;
      }
      if (BLOCK_TAGS.has(el.tagName)) {
        flush();
        const s = blockMd(el, thoughts);
        if (s.trim()) out.push(s);
        return;
      }
    }
    run += inlineNode(n);
  });
  flush();
  return out;
}

export function editorHtmlToMarkdown(root: HTMLElement, thoughts: string[]): string {
  const clone = root.cloneNode(true) as HTMLElement;
  mergeAdjacent(clone);
  return joinBlocks(blocksOf(clone, thoughts)).trim();
}

export function prepareForPreview(markdown: string): string {
  const s = expandBlankLines(markdown.replace(/<thought>[\s\S]*?<\/thought>/gi, '').replace(/<\/?thought>/gi, ''));
  if (!/<\/?center>/i.test(s)) return s;
  const lines = s.split('\n');
  const out: string[] = [];
  let fence: string | null = null;
  for (const l of lines) {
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
    if (/<\/?center>/i.test(l)) {
      const open = l.replace(/<center>/gi, '\n\n<center>\n\n').replace(/<\/center>/gi, '\n\n</center>\n\n');
      out.push(open);
    } else out.push(l);
  }
  return out.join('\n');
}
