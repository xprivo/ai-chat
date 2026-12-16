import React, { useEffect, useMemo, useState } from 'react';
import { FileText, FileSpreadsheet, FileType2, CheckCircle2, CircleDashed } from 'lucide-react';
import type { DocUse, FileReference } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';
import { IMAGE_SCAN_SECONDS } from '../../translations/searchStatusPhrases';
import { DOC_MAP_PROGRESS_EVENT, docKey, docMapProgress } from '../../utils/docMap';

type Kind = 'pdf' | 'sheet' | 'doc';

const KIND_STYLE: Record<Kind, { bg: string; fg: string }> = {
  pdf: { bg: 'bg-red-100 dark:bg-red-900/30', fg: 'text-red-600 dark:text-red-400' },
  sheet: { bg: 'bg-emerald-100 dark:bg-emerald-900/30', fg: 'text-emerald-600 dark:text-emerald-400' },
  doc: { bg: 'bg-blue-100 dark:bg-blue-900/30', fg: 'text-blue-600 dark:text-blue-400' },
};

function describe(content: string | undefined): { kind: Kind; pages: number | null; sheets: number | null; words: number } {
  const text = content || '';
  const pages = [...text.matchAll(/^Page (\d+):/gm)].map((m) => parseInt(m[1], 10));
  if (pages.length) return { kind: 'pdf', pages: Math.max(...pages), sheets: null, words: 0 };
  const sheets = [...text.matchAll(/^Sheet (\d+) \(/gm)];
  if (sheets.length) return { kind: 'sheet', pages: null, sheets: sheets.length, words: 0 };
  return { kind: 'doc', pages: null, sheets: null, words: text.split(/\s+/).filter(Boolean).length };
}

const KindIcon = ({ kind, size = 18 }: { kind: Kind; size?: number }) =>
  kind === 'sheet' ? <FileSpreadsheet size={size} /> : kind === 'pdf' ? <FileType2 size={size} /> : <FileText size={size} />;

function useMeta(content: string | undefined) {
  const { t } = useTranslation();
  const d = useMemo(() => describe(content), [content]);
  const meta =
    d.pages ? t('doc_chip_pages', { n: d.pages })
    : d.sheets ? t('doc_chip_sheets', { n: d.sheets })
    : d.words ? t('doc_chip_words', { n: d.words.toLocaleString() })
    : '';
  return { kind: d.kind, meta };
}

function useIndexing(name: string, content: string | undefined) {
  const key = useMemo(() => (content ? docKey(name, content) : ''), [name, content]);
  const [state, setState] = useState<{ done: number; total: number } | null>(() => (key ? docMapProgress(key) : null));
  useEffect(() => {
    if (!key) return;
    setState(docMapProgress(key));
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d?.key === key) setState(d.total === null ? null : { done: d.done, total: d.total });
    };
    window.addEventListener(DOC_MAP_PROGRESS_EVENT, on);
    return () => window.removeEventListener(DOC_MAP_PROGRESS_EVENT, on);
  }, [key]);
  return state;
}

const mention = (name: string) => (window as any).addMentionToInput?.(name);

function FileChip({ name, content, scan, hadScan }: { name: string; content?: string; scan?: boolean; hadScan?: boolean }) {
  const { t } = useTranslation();
  const { kind, meta } = useMeta(content);
  const indexing = useIndexing(name, content);
  const st = KIND_STYLE[kind];
  return (
    <button
      type="button"
      onClick={() => mention(name)}
      title={`${t('doc_chip_mention')}: @${name}`}
      className="relative overflow-hidden flex items-center gap-2.5 max-w-[240px] pl-2 pr-3.5 py-2 rounded-2xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-[#212121] shadow-sm hover:shadow-md hover:scale-[1.02] active:scale-100 transition text-left"
    >
      <span className={`flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center ${st.bg} ${st.fg}`}>
        <KindIcon kind={kind} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-gray-900 dark:text-white truncate">@{name}</span>
        {indexing
          ? <span className="block text-[11px] leading-tight text-blue-600 dark:text-blue-400 truncate animate-pulse">{t('doc_map_indexing', { a: indexing.done, b: indexing.total })}</span>
          : meta && <span className="block text-[11px] leading-tight text-gray-500 dark:text-gray-400 truncate">{meta}</span>}
      </span>
      {hadScan && <div className={`img-scan-layer ${scan ? '' : 'img-scan-off'}`} />}
    </button>
  );
}

export function MessageFileChips({ names, files }: { names: string[]; files: Record<string, FileReference> }) {
  if (!names.length) return null;
  return (
    <div className="flex flex-wrap gap-2 justify-start mb-2">
      {names.map((n) => <FileChip key={n} name={n} content={files[n]?.content} />)}
    </div>
  );
}

export function ScanFileChips({ names, files, scan = true, className = 'mb-2' }: { names: string[]; files: Record<string, FileReference>; scan?: boolean; className?: string }) {
  const [scanning, setScanning] = useState(scan);
  const hadScan = React.useRef(scan);
  if (scan) hadScan.current = true;
  useEffect(() => {
    if (!scan) { setScanning(false); return; }
    setScanning(true);
    const id = setTimeout(() => setScanning(false), IMAGE_SCAN_SECONDS * 1000);
    return () => clearTimeout(id);
  }, [scan]);
  if (!names.length) return null;
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {names.slice(0, 3).map((n) => <FileChip key={n} name={n} content={files[n]?.content} scan={scanning} hadScan={hadScan.current} />)}
    </div>
  );
}

export function DocsUsedChips({ uses }: { uses: DocUse[] }) {
  const { t } = useTranslation();
  if (!uses.length) return null;
  const status = (u: DocUse) => {
    if (u.mode === 'map') return u.included ? t('doc_status_map_pages', { p: u.pages || String(u.included), n: u.total ?? '?' }) : t('doc_status_map_only');
    if (u.mode === 'condensed') return t('doc_status_condensed', { n: u.total ?? '?' });
    const paged = u.unit === 'page' && u.total && u.included !== null;
    if (u.status === 'full') return paged ? t('doc_status_full_pages', { n: u.total! }) : t('doc_status_full_other');
    return paged ? t('doc_status_part_pages', { a: u.included!, n: u.total! }) : t('doc_status_part_other', { a: u.included ?? 0, n: u.total ?? 0 });
  };
  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {uses.map((u) => (
        <button
          key={u.name}
          type="button"
          onClick={() => mention(u.name)}
          title={u.mode === 'map' ? t('doc_map_hint') : u.mode === 'condensed' ? t('doc_condensed_hint') : u.status === 'partial' ? t('doc_partial_hint') : `${t('doc_chip_mention')}: @${u.name}`}
          className={`inline-flex items-center gap-1.5 max-w-full px-2.5 py-1 rounded-full border text-xs transition-colors ${
            u.mode === 'map' || u.mode === 'condensed'
              ? 'border-indigo-200 dark:border-indigo-800/60 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/30'
              : u.status === 'full'
              ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/30'
              : 'border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/30'
          }`}
        >
          {u.status === 'full' && u.mode !== 'map' && u.mode !== 'condensed' ? <CheckCircle2 size={13} className="flex-shrink-0" /> : <CircleDashed size={13} className="flex-shrink-0" />}
          <span className="truncate font-medium">@{u.name}</span>
          <span className="opacity-80 whitespace-nowrap">· {status(u)}{u.recalled ? ` · ${t('doc_status_recalled')}` : ''}</span>
        </button>
      ))}
    </div>
  );
}
