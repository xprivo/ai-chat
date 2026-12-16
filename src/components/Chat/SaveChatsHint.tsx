import { LockKeyhole, X } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

interface SaveChatsHintProps {
  onClose: () => void;
  onUpgrade: () => void;
}

export function SaveChatsHint({ onClose, onUpgrade }: SaveChatsHintProps) {
  const { t } = useTranslation();
  return (
    <div className="w-full max-w-full mt-6 mb-2">
      <div className="relative flex items-start gap-3 rounded-2xl border border-gray-200 dark:border-gray-700 px-4 py-3.5 pr-10">
        <LockKeyhole size={18} className="flex-shrink-0 mt-0.5 text-gray-500 dark:text-gray-400" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">{t('save_hint_title')}</p>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
            {t('save_hint_text')}{' '}
            <button
              type="button"
              onClick={onUpgrade}
              className="text-blue-600 dark:text-blue-400 underline underline-offset-2 hover:opacity-80"
            >
              {t('save_hint_link')}
            </button>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-2.5 right-2.5 p-1 rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
