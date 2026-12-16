import React from 'react';
import { Lock, ImageIcon } from 'lucide-react';

export interface LockedImage { imageUrl: string; url: string; title: string; hostname: string; favicon_url: string }

export function extractKnowledgeImages(ogImages: any[]): LockedImage[] {
  const out: LockedImage[] = [];
  const seen = new Set<string>();
  for (const entry of ogImages || []) {
    let imgUrl = (entry?.og as any)?.image as string | undefined;
    let srcUrl = ((entry?.og as any)?.url as string) || entry?.url;
    let title = (entry?.og as any)?.title as string | undefined;
    if (!imgUrl) {
      for (const k of Object.keys(entry || {}).filter((k) => k !== 'url' && k !== 'og')) {
        const e = entry[k] as any;
        if (e?.og?.image) { imgUrl = e.og.image; srcUrl = e.og.url || srcUrl; title = e.og.title || title; break; }
      }
    }
    if (imgUrl && !seen.has(imgUrl)) {
      seen.add(imgUrl);
      let hostname = '';
      try { hostname = new URL(srcUrl).hostname; } catch { }
      out.push({ imageUrl: imgUrl, url: srcUrl, title: title || '', hostname, favicon_url: `https://degoogled.xprivo.com/${hostname}` });
    }
  }
  return out;
}

const PALETTE: Array<[string, string, string]> = [
  ['#f59e0b', '#ef4444', '#fde68a'], ['#3b82f6', '#06b6d4', '#bfdbfe'], ['#10b981', '#84cc16', '#a7f3d0'], ['#8b5cf6', '#ec4899', '#ddd6fe'],
  ['#64748b', '#0ea5e9', '#e2e8f0'], ['#f97316', '#eab308', '#fed7aa'], ['#14b8a6', '#6366f1', '#99f6e4'], ['#ef4444', '#a855f7', '#fecaca'],
  ['#22c55e', '#0ea5e9', '#bbf7d0'], ['#d946ef', '#f59e0b', '#f5d0fe'],
];

function BlurTile({ i }: { i: number }) {
  const [a, b, c] = PALETTE[(i * 7 + 3) % PALETTE.length];
  const angle = (i * 53) % 360;
  const x1 = 20 + ((i * 37) % 60), y1 = 20 + ((i * 29) % 60);
  const x2 = 15 + ((i * 61) % 70), y2 = 15 + ((i * 17) % 70);
  return (
    <div className="space-y-2 select-none" aria-hidden="true">
      <div className="aspect-square rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 relative bg-gray-100 dark:bg-gray-800">
        <div
          className="absolute -inset-6 opacity-90"
          style={{
            background: `radial-gradient(circle at ${x1}% ${y1}%, ${c} 0 18%, transparent 42%), radial-gradient(circle at ${x2}% ${y2}%, ${b} 0 20%, transparent 48%), linear-gradient(${angle}deg, ${a}, ${b})`,
            filter: 'blur(18px)',
          }}
        />
        <div className="absolute inset-0 bg-white/10 dark:bg-black/10" />
      </div>
      <div className="flex items-center gap-1.5 px-1">
        <div className="w-3 h-3 rounded-sm bg-gray-200 dark:bg-gray-700" />
        <div className="h-2.5 rounded bg-gray-200 dark:bg-gray-700" style={{ width: `${40 + ((i * 13) % 35)}%` }} />
      </div>
      <div className="h-3 rounded bg-gray-100 dark:bg-gray-800 mx-1" style={{ width: `${60 + ((i * 11) % 35)}%` }} />
    </div>
  );
}

interface Props {
  images: LockedImage[];
  reason: 'pro_only' | 'high_demand';
  title: string;
  text: string;
  upgradeLabel: string;
  onUpgrade: () => void;
  onOpen: (img: LockedImage) => void;
}

export function ImageSearchLocked({ images, reason, title, text, upgradeLabel, onUpgrade, onOpen }: Props) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 pb-8" data-reason={reason}>
      {images.map((img, index) => (
        <div key={`${img.url}-${index}`} className="group cursor-pointer" onClick={() => onOpen(img)}>
          <div className="aspect-square rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 mb-2 border border-gray-200 dark:border-gray-700">
            <img src={img.imageUrl} alt={img.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              onError={(e) => { (e.currentTarget.parentElement?.parentElement as HTMLElement | null)?.style.setProperty('display', 'none'); }} />
          </div>
          <div className="flex items-center gap-1.5 mb-1 px-1">
            <img src={img.favicon_url} alt="" className="w-3 h-3 rounded-sm flex-shrink-0" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 truncate">{img.hostname}</span>
          </div>
          <h3 className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate px-1">{img.title}</h3>
        </div>
      ))}

      <div className="col-span-full my-2">
        <div className="relative overflow-hidden rounded-2xl border border-blue-200/70 dark:border-[#d9a420]/40 bg-gradient-to-br from-blue-50 via-white to-indigo-50 dark:from-neutral-900 dark:via-neutral-900 dark:to-[#d9a420]/10 p-6 sm:p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 w-12 h-12 rounded-2xl flex items-center justify-center bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d] shadow-lg">
            <span className="relative"><ImageIcon size={22} className="text-white" /><Lock size={11} className="absolute -right-1.5 -bottom-1.5 text-white bg-black/60 rounded-full p-[1px]" /></span>
          </div>
          <p className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white max-w-xl mx-auto leading-snug">{text}</p>
          <button
            onClick={onUpgrade}
            className="mt-5 inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d] hover:scale-[1.03] active:scale-[0.98] transition-transform shadow-md"
          >
            {upgradeLabel}
          </button>
          <span className="sr-only">{title}</span>
        </div>
      </div>

      {Array.from({ length: 20 }).map((_, i) => <BlurTile key={`blur-${i}`} i={i} />)}
    </div>
  );
}
