import React, { useState, useEffect } from 'react';
import { Portal } from '../UI/Portal';
import { X, Trash2, Check } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

export type BrowserButtonVisibility = 'show' | 'hide';

interface BrowserSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  showBackButton: BrowserButtonVisibility;
  setShowBackButton: (v: BrowserButtonVisibility) => void;
  showFloatingButtons: BrowserButtonVisibility;
  setShowFloatingButtons: (v: BrowserButtonVisibility) => void;
  suggestVisited: BrowserButtonVisibility;
  setSuggestVisited: (v: BrowserButtonVisibility) => void;
  onDeleteSuggestions: () => void;
  suggestionsCount: number;
}

function ToggleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: BrowserButtonVisibility;
  onChange: (v: BrowserButtonVisibility) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2 py-3">
      <span className="text-sm font-medium text-gray-900 dark:text-white">{label}</span>
      <div className="flex gap-2">
        <button
          onClick={() => onChange('show')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors ${
            value === 'show'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
          }`}
        >
          {t('browsersettings_show')}
        </button>
        <button
          onClick={() => onChange('hide')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors ${
            value === 'hide'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
          }`}
        >
          {t('browsersettings_hide')}
        </button>
      </div>
    </div>
  );
}

export function BrowserSettingsPanel({
  isOpen,
  onClose,
  showBackButton,
  setShowBackButton,
  showFloatingButtons,
  setShowFloatingButtons,
  suggestVisited,
  setSuggestVisited,
  onDeleteSuggestions,
  suggestionsCount,
}: BrowserSettingsPanelProps) {
  const { t } = useTranslation();
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);

  useEffect(() => {
    if (!deleteConfirmed) return;
    const timer = setTimeout(() => setDeleteConfirmed(false), 1000);
    return () => clearTimeout(timer);
  }, [deleteConfirmed]);

  const handleDeleteClick = () => {
    onDeleteSuggestions();
    setDeleteConfirmed(true);
  };

  if (!isOpen) return null;

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[10000] overflow-auto bg-black bg-opacity-50 flex items-center justify-center p-4"
        style={{
          paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
          paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        }}
        onClick={onClose}
      >
        <div
          className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-sm flex flex-col overflow-hidden relative"
          onClick={(e) => e.stopPropagation()}
        >
         <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t('browsersettings_title')}</h2>
            <button
              onClick={onClose}
              className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 flex items-center justify-center text-gray-400 hover:text-gray-500 dark:hover:text-gray-300 transition-colors bg-white dark:bg-gray-800 rounded-full shadow-sm"
            >
              <X size={20} />
            </button>
          </div>

          <div className="px-4 py-2 divide-y divide-gray-100 dark:divide-gray-700">
            <ToggleRow
              label={t('browsersettings_back_button')}
              value={showBackButton}
              onChange={setShowBackButton}
            />
            <ToggleRow
              label={t('browsersettings_floating_buttons')}
              value={showFloatingButtons}
              onChange={setShowFloatingButtons}
            />
            <ToggleRow
              label={t('browsersettings_suggest_visited')}
              value={suggestVisited}
              onChange={setSuggestVisited}
            />
            <div className="py-3">
              <button
                onClick={deleteConfirmed ? undefined : handleDeleteClick}
                disabled={suggestionsCount === 0 && !deleteConfirmed}
                className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  deleteConfirmed
                    ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400'
                    : suggestionsCount === 0
                      ? 'bg-gray-50 dark:bg-gray-700/50 text-gray-300 dark:text-gray-500 cursor-not-allowed'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 dark:hover:text-red-400'
                }`}
              >
                {deleteConfirmed ? <Check size={16} /> : <Trash2 size={16} />}
                {deleteConfirmed ? t('browsersettings_deleted') : t('browsersettings_delete_suggestions')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
}