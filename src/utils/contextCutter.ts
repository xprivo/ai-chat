
export function estimateTokens(text: string): number {
  let wide = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    if ((c >= 0x2e80 && c <= 0x9fff) || (c >= 0xac00 && c <= 0xd7af) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0x3040 && c <= 0x30ff)) wide++;
  }
  return Math.ceil((text.length - wide) / 3.2 + wide * 1.2);
}

const SENTENCE_END = /[.!?…。！？]/;

export function splitSentences(text: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    cur += ch;
    const next = text[i + 1];
    const end = ch === '\n'
      || (SENTENCE_END.test(ch) && (next === undefined || /\s/.test(next) || /[。！？]/.test(ch)));
    if (end) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const isQuestion = (s: string) => /[?？]/.test(s);

function cutWords(s: string, maxWords: number): string {
  const words = s.split(/\s+/);
  if (words.length <= maxWords) return s;
  const head = Math.ceil(maxWords * 0.65);
  const tail = Math.max(1, maxWords - head);
  return `${words.slice(0, head).join(' ')} … ${words.slice(words.length - tail).join(' ')}`;
}

const snippet = (s: string) => {
  const words = s.split(/\s+/);
  return words.length <= 6 ? s : `${words.slice(0, 6).join(' ')} …`;
};

function headTail(text: string, maxTokens: number): string {
  const maxChars = Math.max(40, Math.floor(maxTokens * 3.2));
  if (text.length <= maxChars) return text;
  const head = Math.floor(maxChars * 0.6);
  const tail = maxChars - head;
  const headPart = text.slice(0, head).replace(/\s+\S*$/, '');
  const tailPart = text.slice(text.length - tail).replace(/^\S*\s+/, '');
  return `${headPart} … ${tailPart}`;
}

export function smartShorten(text: string, maxTokens: number): string {
  const t = text.trim();
  if (estimateTokens(t) <= maxTokens) return t;

  const sents = splitSentences(t);
  const n = sents.length;
  if (n <= 3) return headTail(t, maxTokens);

  const full = sents.map((s) => cutWords(s, 60));
  const snip = sents.map(snippet);
  const state: Array<'full' | 'snip' | 'none'> = sents.map(() => 'none');
  let used = 0;
  const add = (i: number, mode: 'full' | 'snip'): boolean => {
    const cost = estimateTokens(mode === 'full' ? full[i] : snip[i]) + 1;
    if (used + cost > maxTokens) return false;
    state[i] = mode;
    used += cost;
    return true;
  };

  add(n - 1, 'full') || add(n - 1, 'snip');
  for (let i = n - 1; i >= 0; i--) {
    if (state[i] === 'none' && isQuestion(sents[i])) { add(i, 'full') || add(i, 'snip'); }
  }
  if (state[0] === 'none') { add(0, 'full') || add(0, 'snip'); }

  const rest: number[] = [];
  for (let i = 0; i < n; i++) if (state[i] === 'none') rest.push(i);
  if (rest.length > 0) {
    const avg = Math.max(1, rest.reduce((a, i) => a + estimateTokens(snip[i]) + 1, 0) / rest.length);
    const k = Math.max(0, Math.floor((maxTokens - used) / avg));
    const pick = k >= rest.length ? rest : Array.from({ length: k }, (_, j) => rest[Math.floor((j * rest.length) / k)]);
    for (const i of pick) add(i, 'snip');
  }

  let out = '';
  let gap = false;
  for (let i = 0; i < n; i++) {
    if (state[i] === 'none') { gap = true; continue; }
    const piece = state[i] === 'full' ? full[i] : snip[i];
    out += out ? (gap ? ' … ' : ' ') : (gap ? '… ' : '');
    out += piece;
    gap = false;
  }
  if (gap) out += ' …';
  out = out.replace(/…(\s*…)+/g, '…');
  return estimateTokens(out) > maxTokens ? headTail(out, maxTokens) : out;
}


export const DECISION_TEXT_BUDGET = 2000;
const LAST_USER_MAX = 1200;
const PREV_USER_CAP = 300;
const PREV_ASSISTANT_CAP = 200;
const MAX_PREVIOUS_MESSAGES = 6;
const MAX_IMAGES = 1;

interface Parsed { role: 'user' | 'assistant'; text: string; images: string[] }

function parseMessage(m: any): Parsed {
  const images: string[] = [];
  let text = '';
  if (typeof m.content === 'string') {
    text = m.content;
  } else if (Array.isArray(m.content)) {
    const parts: string[] = [];
    for (const p of m.content) {
      if (p?.type === 'text' && typeof p.text === 'string') parts.push(p.text);
      else if (p?.type === 'image_url' && p.image_url?.url) images.push(p.image_url.url);
    }
    text = parts.join('\n');
  }
  text = text
    .replace(/<thought>[\s\S]*?(<\/thought>|$)/g, '')
    .replace(/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]{100,}/gi, '[embedded data]')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { role: m.role === 'assistant' ? 'assistant' : 'user', text, images };
}

export interface DecisionInput {
  transcript: string;
  imageUrls: string[];
}

export function buildDecisionInput(messages: any[], maxImages: number = MAX_IMAGES): DecisionInput {
  const parsed = messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
    .slice(-(MAX_PREVIOUS_MESSAGES + 1))
    .map(parseMessage);
  if (parsed.length === 0) return { transcript: '', imageUrls: [] };

  const last = parsed[parsed.length - 1];
  const lastText = smartShorten(last.text, LAST_USER_MAX);
  let remaining = DECISION_TEXT_BUDGET - estimateTokens(lastText);

  const earlier: Array<{ role: string; text: string }> = [];
  for (let i = parsed.length - 2; i >= 0; i--) {
    const p = parsed[i];
    if (remaining < 40) break;
    const original = estimateTokens(p.text);
    let cap = p.role === 'user' ? PREV_USER_CAP : PREV_ASSISTANT_CAP;
    if (original > 1500) cap = Math.floor(cap * 0.6);
    cap = Math.min(cap, remaining);
    const imgNote = p.images.length ? ` ${p.images.map(() => '[image]').join(' ')}` : '';
    const text = (smartShorten(p.text, cap) + imgNote).trim();
    if (!text) continue;
    earlier.unshift({ role: p.role === 'user' ? 'User' : 'Assistant', text });
    remaining -= estimateTokens(text);
  }

  const parts = [...earlier, { role: last.role === 'user' ? 'User' : 'Assistant', text: lastText || (last.images.length ? '(images only)' : '') }];
  return {
    transcript: parts.map((p) => `[${p.role}]\n${p.text}`).join('\n\n'),
    imageUrls: last.role === 'user' ? last.images.slice(-Math.max(1, maxImages)) : [],
  };
}
