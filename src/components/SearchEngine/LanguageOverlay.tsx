import React from 'react';
import { X, Check, Globe } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

export type SearchLanguage = 'auto' | 'en' | 'fr' | 'de';

interface LanguageOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  selectedLanguage: SearchLanguage;
  onLanguageChange: (lang: SearchLanguage) => void;
}

export function LanguageOverlay({ isOpen, onClose, selectedLanguage, onLanguageChange }: LanguageOverlayProps) {
  const { t } = useTranslation();

  if (!isOpen) return null;

  const options: { value: string; label: string; disabled?: boolean }[] = [
    { value: 'auto', label: t('search_lang_auto') },
    { value: 'en', label: t('search_lang_english') },
    { value: 'fr', label: t('search_lang_french') },
    { value: 'de', label: t('search_lang_german') },
  ];

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center sm:justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-[calc(100%-10px)] max-w-[640px] sm:max-w-sm bg-white dark:bg-gray-800 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom sm:animate-none">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <Globe size={16} className="text-gray-500 dark:text-gray-400" />
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">{t('search_language')}</h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
          >
            <X size={16} />
          </button>
        </div>
        <div className="p-3 space-y-0.5">
          {options.map((opt) => (
            <button
              key={opt.value}
              onClick={() => {
                if (!opt.disabled) {
                  onLanguageChange(opt.value as SearchLanguage);
                  onClose();
                }
              }}
              disabled={opt.disabled}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-colors ${
                opt.disabled
                  ? 'text-gray-400 dark:text-gray-500 cursor-not-allowed opacity-50'
                  : selectedLanguage === opt.value
                    ? 'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white font-medium'
                    : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
              }`}
            >
              <span className="flex-1 text-left">{opt.label}</span>
              {selectedLanguage === opt.value && !opt.disabled && (
                <Check size={16} className="text-blue-600 dark:text-blue-400" />
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
} 