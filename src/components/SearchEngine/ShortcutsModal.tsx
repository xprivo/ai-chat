import React, { useState, useMemo, useEffect, useRef } from 'react';
import { X, Search, Sparkles, Calculator, DollarSign, Sun, Ruler } from 'lucide-react';
import { Portal } from '../UI/Portal';
import { SHORTCUTS, Shortcut } from '../../utils/shortcuts';

interface Props {
  onSelect: (shortcut: Shortcut) => void;
  onClose: () => void;
  t: (key: string) => string;
}

const ICON_MAP: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  Sparkles,
  Calculator,
  DollarSign,
  Sun,
  Ruler,
};

function ShortcutIcon({ iconName }: { iconName: string }) {
  const IconComponent = ICON_MAP[iconName];
  if (!IconComponent) {
    return (
      <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0">
        <Sparkles size={14} className="text-white" />
      </div>
    );
  }

  const getGradient = (icon: string) => {
    switch (icon) {
      case 'Sparkles': return 'from-purple-500 to-pink-600';
      case 'Calculator': return 'from-blue-500 to-cyan-600';
      case 'DollarSign': return 'from-green-500 to-emerald-600';
      case 'Sun': return 'from-orange-500 to-yellow-500';
      case 'Ruler': return 'from-indigo-500 to-blue-600';
      default: return 'from-gray-500 to-gray-600';
    }
  };

  return (
    <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${getGradient(iconName)} flex items-center justify-center flex-shrink-0`}>
      <IconComponent size={14} className="text-white" />
    </div>
  );
}

export function ShortcutsModal({ onSelect, onClose, t }: Props) {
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
    if (!q) return SHORTCUTS;
    
    return SHORTCUTS.filter(s =>
      s.shortcut.toLowerCase().includes(q) ||
      t(s.nameKey).toLowerCase().includes(q) ||
      t(s.descriptionKey).toLowerCase().includes(q) ||
      t(s.categoryKey).toLowerCase().includes(q)
    );
  }, [searchTerm, t]);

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
      <div className="max-w-[680px] max-h-full bg-white dark:bg-gray-900 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t('shortcuts_title')}</h2>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{t('shortcuts_subtitle')}</p>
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
              placeholder={t('shortcuts_search_placeholder')}
              className="w-full pl-8 pr-3 py-2 text-sm rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 border border-transparent focus:border-gray-300 dark:focus:border-gray-600 outline-none transition-colors"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-4">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-sm text-gray-400">{t('shortcuts_no_results')}</div>
          ) : (
            <div className="grid grid-cols-1 gap-0.5">
              {filtered.map(s => (
                <button
                  key={s.shortcut}
                  onMouseDown={e => { e.preventDefault(); onSelect(s); }}
                  className="flex items-start gap-3 px-3 py-3 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-left group"
                >
                  <ShortcutIcon iconName={s.icon} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-sm font-semibold text-gray-800 dark:text-gray-200 leading-tight">
                        {t(s.nameKey)}
                      </span>
                      <span className="text-xs font-bold font-mono text-gray-400 dark:text-gray-500 group-hover:text-gray-600 dark:group-hover:text-gray-300 transition-colors">
                        {s.shortcut}
                      </span>
                    </div>
                    <span className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed block">
                      {t(s.descriptionKey)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-gray-100 dark:border-gray-800 flex-shrink-0">
          <div className="text-xs text-gray-400 dark:text-gray-500">
            <span className="font-medium">{t('shortcuts_tip')}</span> {t('shortcuts_tip_text_1')} <span className="font-mono text-gray-600 dark:text-gray-400">/</span> {t('shortcuts_tip_text_2')}
          </div>
        </div>
      </div>
    </div>
    </Portal>
  );
}