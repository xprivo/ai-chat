import { ImageReference, Message } from '../types';
import { capacitorStorage } from './capacitorStorage';
import { getMessageImages } from './messageImages';
import { collectFileCandidates } from './docContext';

export const IMAGE_RECALL_ENABLED = true;
export const IMAGE_RECALL_MAX_CANDIDATES = 8;
export const FILE_RECALL_MAX_CANDIDATES = 6;
const IMAGE_RECALL_TIMEOUT_MS = 7000;
const RECALL_API_URL = 'https://www.xprivo.com/auth/image-recall';

export interface RecallCandidate {
  id: number;
  name: string;
  from: string;
  kind: 'image' | 'file';
  image?: ImageReference;
  info?: string;
}
export interface RecallInput {
  question: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  candidates: { id: number; name: string; from: string; kind: 'image' | 'file'; info?: string }[];
}

const plain = (s: string, max: number) => s.replace(/@\w+/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const keepMentions = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);

export function collectRecallCandidates(
  messages: Message[],
  availableImages: Record<string, ImageReference>,
  opts: { includeImages?: boolean; files?: Record<string, string>; chatId?: string } = {},
): { candidates: RecallCandidate[]; input: RecallInput } | null {
  const includeImages = opts.includeImages !== false;
  let li = -1;
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i].role === 'user') { li = i; break; }
  if (li < 1) return null;
  const last = messages[li];
  const question = keepMentions(last.content || '', 700);
  if (!question) return null;

  const candidates: RecallCandidate[] = [];
  if (includeImages && getMessageImages(last, availableImages).length === 0) {
    const seen = new Set<string>();
    let count = 0;
    for (let i = li - 1; i >= 0 && count < IMAGE_RECALL_MAX_CANDIDATES; i--) {
      const m = messages[i];
      if (m.role !== 'user') continue;
      for (const img of getMessageImages(m, availableImages)) {
        if (seen.has(img.name) || !img.content) continue;
        seen.add(img.name);
        count++;
        candidates.push({ id: candidates.length + 1, kind: 'image', name: img.name.slice(0, 60), from: plain(m.content || '', 200) || '(image only)', image: img });
        if (count >= IMAGE_RECALL_MAX_CANDIDATES) break;
      }
    }
  }
  if (opts.files && opts.chatId) {
    for (const f of collectFileCandidates(messages, opts.files, opts.chatId, FILE_RECALL_MAX_CANDIDATES)) {
      candidates.push({ id: candidates.length + 1, kind: 'file', name: f.name, from: f.from, info: f.info });
    }
  }
  if (!candidates.length) return null;

  const history = messages.slice(Math.max(0, li - 4), li)
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && !m.isError)
    .map((m) => {
      const body = keepMentions((m.content || '').replace(/<thought>[\s\S]*?(<\/thought>|$)/g, ''), 260);
      const used = m.role === 'assistant' && m.docsUsed?.length ? ` [answered using the document(s): ${m.docsUsed.map((d) => d.name).join(', ')}]` : '';
      return { role: m.role as 'user' | 'assistant', text: body + used };
    })
    .filter((m) => m.text);
  return { candidates, input: { question, history, candidates: candidates.map(({ id, name, from, kind, info }) => ({ id, name, from, kind, ...(info ? { info } : {}) })) } };
}

export async function requestAttachmentRecall(input: RecallInput, authorization: string, signal?: AbortSignal): Promise<{ ok: boolean; ids: number[] }> {
  try {
    const proKey = await capacitorStorage.getItem('pro_key');
    const auth = proKey ? `Bearer ${proKey}` : (/^bearer /i.test(authorization) ? authorization : `Bearer ${authorization}`);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), IMAGE_RECALL_TIMEOUT_MS);
    signal?.addEventListener('abort', () => ctrl.abort(), { once: true });
    try {
      const res = await fetch(RECALL_API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: auth }, body: JSON.stringify(input), signal: ctrl.signal });
      if (!res.ok) return { ok: false, ids: [] };
      const data = await res.json();
      if (!data?.success || data.note === 'disabled' || data.note === 'ai_failed' || data.note === 'unparsed') return { ok: false, ids: [] };
      const raw = Array.isArray(data.ids) ? data.ids : Array.isArray(data.images) ? data.images : [];
      return { ok: true, ids: raw.filter((n: unknown) => typeof n === 'number') };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return { ok: false, ids: [] };
  }
}
