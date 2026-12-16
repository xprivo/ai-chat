import React from 'react';
import { Flame, Bookmark, Trash2, Settings } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

interface BrowserFooterProps {
  viewMode: 'browsing' | 'tabs' | 'bookmarks';
  onBurn: () => void;
  onOpenBookmarks: () => void;
  onDeleteAllBookmarks: () => void;
  onOpenSettings: () => void;
}

export function BrowserFooter({ viewMode, onBurn, onOpenBookmarks, onDeleteAllBookmarks, onOpenSettings }: BrowserFooterProps) {
  const { t } = useTranslation();
  
  return (
    <div 
      className="bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 px-6 py-3 pb-8"
      style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
    >
      <div className="relative flex items-center justify-center h-12">

        {viewMode !== 'bookmarks' && (
            <div className="absolute left-0">
                <button
                    onClick={onOpenBookmarks}
                    className="w-12 h-12 flex flex-col items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                >
                    <Bookmark size={24} />
                    <span className="text-[9px] mt-0.5 font-medium whitespace-nowrap">{t('browser_saved')}</span>
                </button>
            </div>
        )}

        {viewMode === 'bookmarks' ? (
            <button
              onClick={onDeleteAllBookmarks}
              className="group relative flex items-center justify-center w-14 h-14 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 shadow-sm transition-colors active:scale-95"
            >
              <Trash2 size={24} />
            </button>
        ) : (
            <button
              onClick={onBurn}
              className="group relative flex items-center justify-center w-14 h-14 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 shadow-sm transition-colors active:scale-95"
            >
              <div className="absolute inset-0 rounded-full bg-red-500/10 group-hover:bg-red-500/20" />
              <Flame size={28} fill="currentColor" className="relative z-10" />
            </button>
        )}

        <div className="absolute right-0">
            <button
                onClick={onOpenSettings}
                className="w-12 h-12 flex flex-col items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
                <Settings size={24} />
                <span className="text-[9px] mt-0.5 font-medium whitespace-nowrap">{t('settings')}</span>
            </button>
        </div>

      </div>
    </div>
  );
}
