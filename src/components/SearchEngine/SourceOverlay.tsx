import React from 'react';
import { X, Check } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

export type SearchSource = '' | 'reddit' | 'x' | 'rtlux' | 'lemonde' | 'lequipe' | 'nytimes' | 'wikipedia';

export const SEARCH_SOURCES: { value: SearchSource; labelKey: string; label: string; favicon: string }[] = [
  { value: '', labelKey: 'search_source_all', label: 'All', favicon: '' },
  { value: 'reddit', labelKey: '', label: 'Reddit', favicon: '/assets/web-favicons/reddit.png' },
  { value: 'x', labelKey: '', label: 'X', favicon: '/assets/web-favicons/x.png' },
  { value: 'rtlux', labelKey: '', label: 'RTL.lu', favicon: '/assets/web-favicons/rtlux.png' },
  { value: 'lemonde', labelKey: '', label: 'Le Monde', favicon: '/assets/web-favicons/lemonde.png' },
  { value: 'lequipe', labelKey: '', label: "L'Equipe", favicon: '/assets/web-favicons/lequipe.png' },
  { value: 'nytimes', labelKey: '', label: 'NYTimes', favicon: '/assets/web-favicons/nytimes.png' },
  { value: 'wikipedia', labelKey: '', label: 'Wikipedia', favicon: '/assets/web-favicons/wikipedia.png' },
];

interface SourceOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  selectedSource: SearchSource;
  onSourceChange: (source: SearchSource) => void;
}

export function SourceOverlay({ isOpen, onClose, selectedSource, onSourceChange }: SourceOverlayProps) {
  const { t } = useTranslation();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center sm:justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-[calc(100%-10px)] max-w-[640px] mx-auto sm:max-w-sm bg-white dark:bg-gray-800 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom sm:animate-none">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">{t('search_source_title')}</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
          >
            <X size={16} />
          </button>
        </div>
        <div className="p-3 space-y-0.5">
          {SEARCH_SOURCES.map((src) => (
            <button
              key={src.value}
              onClick={() => {
                onSourceChange(src.value);
                onClose();
              }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-colors ${
                selectedSource === src.value
                  ? 'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white font-medium'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
              }`}
            >
              {src.favicon ? (
                <img src={src.favicon} alt={src.label} className="w-5 h-5 rounded object-contain" />
              ) : (
                <span className="w-5 h-5 flex items-center justify-center text-gray-400 dark:text-gray-500 text-xs font-bold">--</span>
              )}
              <span className="flex-1 text-left">{src.label}</span>
              {selectedSource === src.value && (
                <Check size={16} className="text-blue-600 dark:text-blue-400" />
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
