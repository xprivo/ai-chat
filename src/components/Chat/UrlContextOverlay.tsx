import React, { useEffect, useState } from 'react';
import { Link, Check } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { Portal } from '../UI/Portal';

interface UrlContextOverlayProps {
  urls: string[];
  maxSelectable: number;
  proOnly: boolean;
  onConfirm: (selected: string[]) => void;
  onSkip: () => void;
  onUpgrade: () => void;
}

export const UrlContextOverlay: React.FC<UrlContextOverlayProps> = ({ urls, maxSelectable, proOnly, onConfirm, onSkip, onUpgrade }) => {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string[]>([]);
  const single = urls.length === 1;

  useEffect(() => {
    setSelected(proOnly ? [] : urls.slice(0, Math.max(0, maxSelectable)));
  }, [urls, maxSelectable, proOnly]);

  const toggle = (url: string) => {
    if (proOnly) return;
    setSelected(prev => {
      if (prev.includes(url)) return prev.filter(u => u !== url);
      if (prev.length >= maxSelectable) return prev;
      return [...prev, url];
    });
  };

  const shortUrl = (url: string) => (url.length > 70 ? url.slice(0, 67) + '...' : url);

  return (
    <Portal>
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[10003] flex items-center justify-center p-4"
        onClick={onSkip}
      >
        <div
          className="bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl max-w-[520px] p-8 border border-gray-100 dark:border-neutral-800"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-col items-center text-center">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6 shadow-lg rotate-3 bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d]">
              <Link size={30} className="text-white" />
            </div>

            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2 tracking-tight">
              {single ? t('url_ctx_title_one') : t('url_ctx_title_many')}
              {proOnly && <>{' '}<span className="text-blue-600 dark:text-[#d9a420]">{t('url_ctx_pro_suffix')}</span></>}
            </h2>

            <p className="text-gray-600 dark:text-gray-400 mb-5 leading-relaxed text-sm">
              {proOnly
                ? t('url_ctx_free_text')
                : single
                  ? t('url_ctx_text_one')
                  : t('url_ctx_text_many').replace('{n}', String(Math.max(1, maxSelectable)))}
            </p>

            <div className="w-full flex flex-col gap-2 mb-6 max-h-56 overflow-y-auto">
              {urls.map(url => {
                const isOn = selected.includes(url);
                const canPick = !proOnly && !single;
                return (
                  <button
                    key={url}
                    type="button"
                    onClick={() => canPick && toggle(url)}
                    disabled={!canPick}
                    title={url}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left text-sm transition-colors ${
                      isOn && !proOnly
                        ? 'border-blue-500 dark:border-[#d9a420] bg-blue-50 dark:bg-[#d9a420]/10 text-gray-900 dark:text-white'
                        : 'border-gray-200 dark:border-neutral-700 text-gray-700 dark:text-gray-300'
                    } ${canPick ? 'hover:border-blue-400 dark:hover:border-[#d9a420]/70 cursor-pointer' : 'cursor-default'} ${proOnly ? 'opacity-60' : ''}`}
                  >
                    {!single && (
                      <span className={`flex-shrink-0 w-5 h-5 rounded-md border flex items-center justify-center ${
                        isOn && !proOnly ? 'bg-blue-600 dark:bg-[#d9a420] border-transparent' : 'border-gray-300 dark:border-neutral-600'
                      }`}>
                        {isOn && !proOnly && <Check size={14} className="text-white" />}
                      </span>
                    )}
                    <span className="truncate break-all">{shortUrl(url)}</span>
                  </button>
                );
              })}
            </div>

            {proOnly ? (
              <button
                onClick={onUpgrade}
                className="w-full text-white font-bold py-3.5 px-6 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 mb-3 shadow-lg bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d]"
              >
                {t('pro_upgrade_cta')}
              </button>
            ) : (
              <button
                onClick={() => onConfirm(selected)}
                disabled={selected.length === 0}
                className="w-full text-white font-bold py-3.5 px-6 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 mb-3 shadow-lg bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d] disabled:opacity-50 disabled:hover:scale-100"
              >
                {single ? t('url_ctx_add') : t('url_ctx_add_selected')}
              </button>
            )}

            <button
              onClick={onSkip}
              className="text-sm text-gray-400 dark:text-neutral-500 hover:text-gray-900 dark:hover:text-white transition-colors font-medium"
            >
              {t('url_ctx_skip')}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
