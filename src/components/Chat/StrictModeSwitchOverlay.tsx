import { ShieldCheck, Shield, ArrowRight } from 'lucide-react';
import { Portal } from '../UI/Portal';
import { useTranslation } from '../../hooks/useTranslation';

interface StrictModeSwitchOverlayProps {
  isOpen: boolean;
  onContinue: () => void;
  onCancel: () => void;
  onContinueAlways: () => void;
}

export function StrictModeSwitchOverlay({ isOpen, onContinue, onCancel, onContinueAlways }: StrictModeSwitchOverlayProps) {
  const { t } = useTranslation();
  if (!isOpen) return null;

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[10002] bg-black/50 flex items-center justify-center p-3 sm:p-4"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        onClick={onCancel}
        role="dialog"
        aria-modal="true"
      >
        <div
          className="max-w-md bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">{t('strictSwitch_title')}</h2>

          <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
            <div className="flex-1 flex items-center gap-2 rounded-xl border border-emerald-300/70 dark:border-emerald-400/30 bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2">
              <ShieldCheck className="w-4 h-4 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-medium text-emerald-900 dark:text-emerald-200 leading-snug">{t('strictSwitch_from')}</span>
            </div>
            <ArrowRight className="w-4 h-4 flex-shrink-0 self-center text-gray-400 rotate-90 sm:rotate-0" />
            <div className="flex-1 flex items-center gap-2 rounded-xl border border-blue-200 dark:border-blue-400/30 bg-blue-50 dark:bg-blue-900/20 px-3 py-2">
              <Shield className="w-4 h-4 flex-shrink-0 text-blue-600 dark:text-blue-400" />
              <span className="text-xs font-medium text-blue-900 dark:text-blue-200 leading-snug">{t('strictSwitch_to')}</span>
            </div>
          </div>

          <p className="mt-4 text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{t('strictSwitch_text')}</p>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onContinue}
              className="px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              {t('strictSwitch_continue')}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              {t('strictSwitch_cancel')}
            </button>
          </div>
          <div className="mt-3 text-center">
            <button
              type="button"
              onClick={onContinueAlways}
              className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 underline-offset-2 hover:underline transition-colors"
            >
              {t('strictSwitch_continueAlways')}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
