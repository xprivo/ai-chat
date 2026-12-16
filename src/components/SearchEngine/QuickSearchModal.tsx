import React, { useState, useMemo, useEffect, useRef } from 'react';
import { X, Search, Globe } from 'lucide-react';
import { Portal } from '../UI/Portal';
import { QUICK_SEARCH_BANGS, QuickSearchBang } from '../../utils/quickSearch';
import { useTranslation } from '../../hooks/useTranslation';

interface Props {
  onSelect: (bang: QuickSearchBang) => void;
  onClose: () => void;
}

function BangFavicon({ domain }: { domain: string }) {
  const [failed, setFailed] = useState(false);
  const url = `https://degoogled.xprivo.com/${domain}`;
  if (failed) {
    return (
      <div className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center flex-shrink-0">
        <Globe size={13} className="text-gray-400" />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt=""
      className="w-7 h-7 rounded-lg object-contain flex-shrink-0 bg-white dark:bg-gray-700 p-0.5"
      onError={() => setFailed(true)}
    />
  );
}

export function QuickSearchModal({ onSelect, onClose }: Props) {
  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTimeout(() => searchRef.current?.focus(), 80);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filtered = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    const seen = new Set<string>();
    return QUICK_SEARCH_BANGS.filter(b => {
      if (seen.has(b.bang)) return false;
      seen.add(b.bang);
      if (!q) return true;
      return (
        b.bang.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        b.favicon.toLowerCase().includes(q)
      );
    });
  }, [searchTerm]);

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === overlayRef.current) onClose();
  };

  return (
    <Portal>
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-sm px-4"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)', paddingBottom: '16px' }}
      onClick={handleBackdropClick}
    > 
      <div className="max-w-[900px] max-h-full bg-white dark:bg-gray-900 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">QuickSearch</h2>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{t('quickmodal_subtitle')}</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        <div className="px-4 pt-3 pb-3 flex-shrink-0">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              ref={searchRef}
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder={t('quickmodal_search_placeholder')}
              className="w-full pl-8 pr-3 py-2 text-sm rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 border border-transparent focus:border-gray-300 dark:focus:border-gray-600 outline-none transition-colors"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-4">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-sm text-gray-400">{t('quickmodal_no_results')}</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-0.5">
              {filtered.map(b => (
                <button
                  key={b.bang}
                  onMouseDown={e => { e.preventDefault(); onSelect(b); }}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-left group"
                >
                  <BangFavicon domain={b.favicon} />
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate block leading-tight">
                      {b.name}
                    </span>
                    <span className="text-[11px] text-gray-400 dark:text-gray-500 truncate block leading-tight">
                      {b.favicon}
                    </span>
                  </div>
                  <span className="text-xs font-bold font-mono text-gray-400 dark:text-gray-500 group-hover:text-gray-600 dark:group-hover:text-gray-300 shrink-0 transition-colors">
                    {b.bang}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
    </Portal>
  );
}