
export interface CondenseUnit { n: number; text: string }

export interface CondenseResult {
  pages: CondenseUnit[];
  chars: number;
  cleanedChars: number;
  ratio: number;
  referencePages: number[];
  fits: boolean;
  shortened: boolean;
}

const HEADER_COST = 12;


const PAGE_NUMBER_LINE = /^\s*(?:[-–—]\s*)?(?:page|seite|s\.|p\.|pagina|página|strona|side)?\s*\d{1,4}(?:\s*(?:\/|of|von|de|din|z)\s*\d{1,4})?\s*(?:[-–—])?\s*$/i;
const NO_CONTENT_LINE = /^[\s\-–—_=*·•.~|\\/#+]*$/;
const DOT_LEADER = /(?:\s?\.){4,}\s*|\s{0,2}…{2,}\s*|\.{4,}/g;

function normLine(l: string): string {
  return l.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
}

function repeatedLines(pages: CondenseUnit[]): Set<string> {
  if (pages.length < 6) return new Set();
  const count = new Map<string, number>();
  for (const p of pages) {
    const seen = new Set<string>();
    for (const raw of p.text.split('\n')) {
      const l = raw.trim();
      if (l.length < 3 || l.length > 120) continue;
      const k = normLine(l);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      count.set(k, (count.get(k) || 0) + 1);
    }
  }
  const need = Math.max(4, Math.ceil(pages.length * 0.25));
  const out = new Set<string>();
  for (const [k, c] of count) if (c >= need) out.add(k);
  return out;
}

export function cleanPageText(text: string, repeated: Set<string>): string {
  const lines = text.split('\n');
  const kept: string[] = [];
  for (const raw of lines) {
    let l = raw.replace(/[ \t ]+/g, ' ').trim();
    if (!l) { kept.push(''); continue; }
    if (PAGE_NUMBER_LINE.test(l)) continue;
    if (NO_CONTENT_LINE.test(l)) continue;
    if (repeated.size && l.length <= 120 && repeated.has(normLine(l))) continue;
    l = l.replace(DOT_LEADER, ' ').trim();
    if (!l) continue;
    kept.push(l);
  }
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}


const REF_HEADING = /^\s*(?:\d{1,2}(?:\.\d{1,2})*\.?\s+)?(literaturverzeichnis|literatur|quellenverzeichnis|quellen|references|reference list|bibliography|bibliographie|referenzen|works cited|sources|literature|bibliografía|bibliografia|références|bibliografie|referencje)\s*:?\s*$/i;
const REF_ENTRY = /(\(\d{4}[a-z]?\)|\b(?:19|20)\d{2}\b.*\b(?:pp?\.|vol\.|doi|isbn|retrieved|abgerufen|verfügbar|available)|doi\s*:|https?:\/\/|www\.|\bet al\.|^\s*\[\d+\]|\bS\.\s*\d+\s*[-–]\s*\d+|\bpp?\.\s*\d+|\bIn:\s)/i;
const AFTER_REF_HEADING = /^\s*(?:\d{1,2}(?:\.\d{1,2})*\.?\s+)?(anhang|anhänge|appendix|appendices|anlage|anlagen|annex|anexo|annexe|załącznik\w*|příloh\w*|bilag\w*|bijlage\w*|bilaga\w*|eidesstattliche erklärung|declaration)\b/i;

function findReferenceRange(pages: CondenseUnit[]): [number, number] | null {
  const from = Math.floor(pages.length * 0.55);
  for (let i = from; i < pages.length; i++) {
    const lines = pages[i].text.split('\n');
    const at = lines.findIndex((l) => l.length <= 60 && REF_HEADING.test(l));
    if (at < 0) continue;
    let endPage = pages.length;
    for (let j = i; j < pages.length && endPage === pages.length; j++) {
      const ls = pages[j].text.split('\n');
      for (let k = j === i ? at + 1 : 0; k < ls.length; k++) {
        if (ls[k].length <= 70 && AFTER_REF_HEADING.test(ls[k])) { endPage = j; break; }
      }
    }
    const body = pages.slice(i, Math.max(endPage, i + 1)).flatMap((p, idx) => (idx === 0 ? p.text.split('\n').slice(at + 1) : p.text.split('\n'))).filter((l) => l.trim().length > 12);
    const refLike = body.filter((l) => REF_ENTRY.test(l)).length;
    if (body.length < 3 || refLike / body.length < 0.4) continue;
    return [i, Math.max(endPage, i + 1)];
  }
  return null;
}


const SENTENCE_SPLIT = /(?<=[.!?…;])\s+(?=[A-ZÄÖÜÀ-ÖØ-Þ0-9"„“(\[–-])/;
const KEY_WORDS = /(fazit|zusammenfassend|zusammenfassung|ergebnis\w*|schlussfolger\w*|insgesamt|daher|deshalb|somit|zeigt|zeigen|hypothese\w*|forschungsfrage\w*|ziel\w*|definiert|definition|bedeutet|conclusion|in summary|overall|therefore|thus|hence|results?\b|shows?\b|we (?:show|propose|find|present)|defin\w+|hypothes\w+|objective|aim|goal|abstract|résultat\w*|conclu\w+|en résumé|donc|resultado\w*|conclusi\w+|por lo tanto|risultat\w*|quindi)/i;
const CAPTION = /^(?:abbildung|abb\.|figure|fig\.|tabelle|tab\.|table|quelle|source|source:|figura|tabla|tableau)\b/i;

interface Sentence { text: string; score: number; para: number; forced: boolean }

function looksLikeHeading(par: string): boolean {
  const t = par.trim();
  if (!t || t.length > 110 || t.includes('\n')) return false;
  if (/[.!?;,]$/.test(t)) return false;
  if (/^\d+(?:\.\d+){0,4}\.?\s+\S/.test(t)) return true;
  const words = t.split(/\s+/);
  if (words.length > 12) return false;
  const letters = t.replace(/[^A-Za-zÀ-ÿ]/g, '');
  return !!letters && (t === t.toUpperCase() || /^[A-ZÄÖÜÀ-ÖØ-Þ]/.test(t));
}

function sentencesOf(page: string): Sentence[] {
  const paras = page.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const out: Sentence[] = [];
  paras.forEach((par, pi) => {
    if (looksLikeHeading(par)) { out.push({ text: par, score: 100, para: pi, forced: true }); return; }
    const flat = par.replace(/\n/g, ' ').replace(/\s{2,}/g, ' ');
    const parts = flat.split(SENTENCE_SPLIT).map((s) => s.trim()).filter(Boolean);
    parts.forEach((s, si) => {
      let sc = 1;
      if (si === 0) sc += 2;
      if (si === parts.length - 1 && parts.length > 2) sc += 1;
      if (/\d/.test(s)) sc += 0.6;
      if (KEY_WORDS.test(s)) sc += 1.2;
      if (s.length < 30) sc -= 1;
      if (s.length > 420) sc -= 0.3;
      if (CAPTION.test(s)) sc -= 0.8;
      out.push({ text: s, score: sc, para: pi, forced: false });
    });
  });
  return out;
}

export function shortenPage(page: string, target: number): string {
  if (page.length <= target) return page;
  const sents = sentencesOf(page);
  if (!sents.length) return page.slice(0, target);
  const keep = new Set<number>();
  let used = 0;
  sents.forEach((s, i) => { if (s.forced) { keep.add(i); used += s.text.length + 1; } });
  const order = sents.map((s, i) => [s, i] as const).filter(([s]) => !s.forced).sort((a, b) => b[0].score - a[0].score || a[1] - b[1]);
  for (const [s, i] of order) {
    if (used + s.text.length + 1 > target && keep.size > 0) {
      if (used >= target * 0.9) break;
      continue;
    }
    keep.add(i);
    used += s.text.length + 1;
  }
  if (keep.size === sents.filter((s) => s.forced).length && order.length) keep.add(order[0][1]);

  let out = '';
  let prev = -1;
  let prevPara = -1;
  [...keep].sort((a, b) => a - b).forEach((i) => {
    const s = sents[i];
    const gap = i > prev + 1;
    if (!out) out = (gap && prev === -1 && i > 0 ? '[…] ' : '') + s.text;
    else if (s.para !== prevPara) out += (gap ? ' […]' : '') + '\n\n' + s.text;
    else out += (gap ? ' […] ' : ' ') + s.text;
    prev = i;
    prevPara = s.para;
  });
  if (prev < sents.length - 1) out += ' […]';
  return out;
}


function totalChars(pages: CondenseUnit[]): number {
  return pages.reduce((a, p) => a + p.text.length + HEADER_COST, 0);
}

export function condensePages(input: CondenseUnit[], maxChars: number, minRatio = 0.2): CondenseResult {
  const sorted = [...input].sort((a, b) => a.n - b.n);
  const repeated = repeatedLines(sorted);
  let pages = sorted.map((p) => ({ n: p.n, text: cleanPageText(p.text, repeated) })).filter((p) => p.text);
  const cleanedChars = totalChars(pages);
  const done = (list: CondenseUnit[], refs: number[], shortened: boolean, fits: boolean): CondenseResult => ({
    pages: list, chars: totalChars(list), cleanedChars, ratio: cleanedChars ? Math.min(1, totalChars(list) / cleanedChars) : 1,
    referencePages: refs, fits, shortened,
  });
  if (cleanedChars <= maxChars) return done(pages, [], false, true);

  let refs: number[] = [];
  const range = findReferenceRange(pages);
  if (range) {
    const [a, b] = range;
    const kept = pages.slice(0, a);
    const head = pages[a].text.split('\n');
    const at = head.findIndex((l) => l.length <= 60 && REF_HEADING.test(l));
    const before = head.slice(0, at).join('\n').trim();
    const tail = pages.slice(b);
    kept.push({ n: pages[a].n, text: `${before ? before + '\n\n' : ''}${head[at].trim()}\n[reference list omitted: pages ${pages[a].n}-${pages[Math.max(a, b - 1)].n}]` });
    refs = pages.slice(a + 1, b).map((p) => p.n);
    pages = kept.concat(tail);
    if (totalChars(pages) <= maxChars) return done(pages, refs, false, true);
  }

  const base = totalChars(pages);
  const room = maxChars - pages.length * HEADER_COST;
  const bodyChars = base - pages.length * HEADER_COST;
  let r = room / Math.max(bodyChars, 1);
  if (r < minRatio) return done(pages, refs, false, false);
  let result = pages;
  for (let attempt = 0; attempt < 4; attempt++) {
    result = pages.map((p) => ({ n: p.n, text: shortenPage(p.text, Math.max(160, Math.floor(p.text.length * r))) }));
    if (totalChars(result) <= maxChars) return done(result, refs, true, true);
    r *= Math.max(0.5, (maxChars / totalChars(result)) * 0.97);
    if (r < minRatio * 0.6) break;
  }
  return done(result, refs, true, totalChars(result) <= maxChars);
}
