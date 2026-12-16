
export interface PdfTextItem {
  str: string;
  transform?: number[];
  width?: number;
  height?: number;
  hasEOL?: boolean;
}

interface Line { y: number; xEnd: number; size: number; text: string; closed: boolean }

export function pdfItemsToText(items: PdfTextItem[]): string {
  const lines: Line[] = [];
  let cur: Line | null = null;

  for (const it of items) {
    const t = it.transform;
    if (!t || t.length < 6) return fallback(items);
    const str = it.str ?? '';
    if (!str && !it.hasEOL) continue;
    const x = t[4];
    const y = t[5];
    const size = Math.abs(t[3]) || it.height || 10;
    const w = it.width ?? 0;
    if (cur && !cur.closed && Math.abs(y - cur.y) <= Math.max(1.5, cur.size * 0.35)) {
      const gap = x - cur.xEnd;
      const needSpace = gap > size * 0.15 && !cur.text.endsWith(' ') && !str.startsWith(' ');
      cur.text += (needSpace ? ' ' : '') + str;
      cur.xEnd = x + w;
      cur.size = Math.max(cur.size, size);
    } else {
      if (cur) lines.push(cur);
      cur = { y, xEnd: x + w, size, text: str, closed: false };
    }
    if (it.hasEOL && cur) cur.closed = true;
  }
  if (cur) lines.push(cur);

  const clean = lines.map((l) => ({ ...l, text: l.text.replace(/[ \t ]+/g, ' ').trim() })).filter((l) => l.text);
  if (!clean.length) return '';

  const bySize = new Map<number, number>();
  for (const l of clean) {
    const k = Math.round(l.size * 2) / 2;
    bySize.set(k, (bySize.get(k) || 0) + l.text.length);
  }
  const body = [...bySize.entries()].sort((a, b) => b[1] - a[1])[0][0];

  const dys: number[] = [];
  for (let i = 1; i < clean.length; i++) {
    const dy = clean[i - 1].y - clean[i].y;
    if (dy > 0 && dy < body * 3) dys.push(dy);
  }
  dys.sort((a, b) => a - b);
  const typical = dys.length ? dys[Math.floor(dys.length * 0.25)] : body * 1.25;

  const isHeading = (l: Line) => l.size >= body * 1.15 && l.text.length <= 140;
  let out = '';
  for (let i = 0; i < clean.length; i++) {
    const l = clean[i];
    if (i === 0) { out = l.text; continue; }
    const prev = clean[i - 1];
    const dy = prev.y - l.y;
    const newPara = isHeading(l) || isHeading(prev) || dy > typical * 1.45 || dy < 0;
    if (newPara) {
      out += '\n\n' + l.text;
    } else if (/[A-Za-zÀ-ÿ]-$/.test(out) && /^[a-zà-ÿ]/.test(l.text)) {
      out = out.slice(0, -1) + l.text;
    } else {
      out += '\n' + l.text;
    }
  }
  return out.trim();
}

function fallback(items: PdfTextItem[]): string {
  return items.map((i) => i.str).join(' ').replace(/[ \t]{2,}/g, ' ').trim();
}
