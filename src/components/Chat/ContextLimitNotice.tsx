import { AlertTriangle, Loader2, Minimize2 } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

interface ContextLimitNoticeProps {
  isActive: boolean;
  canCompress: boolean;
  isCompressing: boolean;
  compressFailed: boolean;
  onCompress: () => void;
}

export function ContextLimitNotice({ isActive, canCompress, isCompressing, compressFailed, onCompress }: ContextLimitNoticeProps) {
  const { t } = useTranslation();

  return (
    <div className="w-full max-w-full mt-8">
      <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-3 sm:p-4" role="alert">
        <div className="flex items-start gap-3">
          <AlertTriangle size={18} className="text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">{t('contextLimit_title')}</p>
            <p className="mt-1 text-sm text-amber-800 dark:text-amber-300 leading-relaxed">
              {canCompress ? t('contextLimit_text') : t('contextLimit_textShortOnly')}
            </p>

            {isActive && canCompress && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onCompress}
                  disabled={isCompressing}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-80 disabled:cursor-not-allowed transition-colors"
                >
                  {isCompressing ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>{t('contextLimit_compressing')}</span>
                    </>
                  ) : (
                    <>
                      <Minimize2 size={16} />
                      <span>{t('contextLimit_compress')}</span>
                    </>
                  )}
                </button>
                {compressFailed && !isCompressing && (
                  <span className="text-xs text-red-600 dark:text-red-400">{t('contextLimit_error')}</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
