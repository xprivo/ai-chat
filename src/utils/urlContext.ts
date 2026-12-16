
export const URL_CONTEXT_MAX = 2;

export const URL_CONTEXT_TEXT_MAX_CHARS = 100000;

export const URL_CONTEXT_BEGINNING_CHARS = 300;

const STATIC_FILE = /\.(png|jpe?g|gif|webp|svg|ico|css|js|mjs|map|woff2?|ttf|eot|mp4|webm|mp3|wav|zip|gz|tar|exe|dmg)$/i;
const CODE_LINE = /(^|[|;&]\s*)(\$\s*)?(sudo\s+)?(curl|wget|git\s+clone|npm|pip3?|docker|ssh)\s+(-|["'`]|https?:)|\b(fetch|axios\.\w+|requests\.(get|post)|httpx\.\w+)\s*\(|\bimport\s.+\sfrom\b|\brequire\s*\(|<(script|img|link|a|iframe|source)\b|\bhref\s*=|\bsrc\s*=|\burl\s*[:=]\s*['"`]|^\s*(\$|#!|\/\/|#include)/i;

export function extractContextUrls(text: string, max: number = URL_CONTEXT_MAX): string[] {
  if (!text || max < 1) return [];
  const isLong = text.length > URL_CONTEXT_TEXT_MAX_CHARS;

  const codeRanges: Array<[number, number]> = [];
  const codeRe = /```[\s\S]*?(```|$)|`[^`\n]+`/g;
  let cm: RegExpExecArray | null;
  while ((cm = codeRe.exec(text)) !== null) {
    codeRanges.push([cm.index, cm.index + cm[0].length]);
    if (cm[0].length === 0) codeRe.lastIndex++;
  }

  const found: string[] = [];
  const urlRe = /https?:\/\/[^\s<>]+/gi;
  let m: RegExpExecArray | null;
  while ((m = urlRe.exec(text)) !== null) {
    const offset = m.index;
    const url = m[0].replace(/[.,!?;:)\]}>'"`]+$/, '');
    if (!url) continue;

    if (codeRanges.some(([from, to]) => offset >= from && offset < to)) continue;

    const prev = offset > 0 ? text[offset - 1] : '';
    if (prev === '"' || prev === "'" || prev === '`') continue;

    const lineStart = text.lastIndexOf('\n', offset - 1) + 1;
    const lineEndIdx = text.indexOf('\n', offset);
    const line = text.slice(lineStart, lineEndIdx === -1 ? text.length : lineEndIdx);
    if (CODE_LINE.test(line)) continue;

    let parsed: URL;
    try { parsed = new URL(url); } catch { continue; }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(parsed.hostname)) continue;
    if (STATIC_FILE.test(parsed.pathname)) continue;

    if (isLong && offset > URL_CONTEXT_BEGINNING_CHARS) continue;

    if (!found.includes(url)) found.push(url);
    if (found.length >= max) break;
  }
  return found;
}
