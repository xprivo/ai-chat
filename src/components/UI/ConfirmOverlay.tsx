import React from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { Portal } from './Portal';

interface ConfirmOverlayProps {
  title: string;
  message?: string;
  confirmLabel: string;
  tone?: 'danger' | 'default';
  icon?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmOverlay({ title, message, confirmLabel, tone = 'default', icon, onConfirm, onCancel }: ConfirmOverlayProps) {
  const { t } = useTranslation();
  const danger = tone === 'danger';
  return (
    <Portal>
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[10010] flex items-center justify-center p-4" onClick={onCancel}>
        <div
          className="bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl w-[28rem] max-w-[calc(100vw-2rem)] overflow-hidden border border-gray-100 dark:border-neutral-800"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-6">
            <div className="flex items-center justify-center mb-4">
              <div className={`w-14 h-14 rounded-full flex items-center justify-center ${danger ? 'bg-red-100 dark:bg-red-900/30' : 'bg-blue-100 dark:bg-[#d9a420]/15'}`}>
                {danger
                  ? <AlertTriangle size={28} className="text-red-600 dark:text-red-400" />
                  : (icon ?? <HelpCircle size={28} className="text-blue-600 dark:text-[#d9a420]" />)}
              </div>
            </div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white text-center mb-3">{title}</h2>
            {message && <p className="text-sm text-gray-600 dark:text-gray-400 text-center leading-relaxed mb-6 whitespace-pre-line">{message}</p>}
            <div className={`flex gap-3 ${message ? '' : 'mt-6'}`}>
              <button
                onClick={onCancel}
                className="flex-1 py-3 px-4 border border-gray-200 dark:border-neutral-700 text-gray-700 dark:text-gray-300 font-medium rounded-xl hover:bg-gray-50 dark:hover:bg-neutral-800 transition-colors"
              >
                {t('cancel')}
              </button>
              <button
                onClick={onConfirm}
                className={`flex-1 py-3 px-4 text-white font-semibold rounded-xl transition-colors ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700 dark:bg-[#d9a420] dark:hover:bg-[#bc890d]'}`}
              >
                {confirmLabel}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
}
