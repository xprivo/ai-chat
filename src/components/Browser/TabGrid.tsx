import React, { useState } from 'react';
import { X, Globe, Copy, Check, Bookmark, Shield } from 'lucide-react';
import { BrowserTab, getFaviconForUrl } from '../../utils/browserTabStorage';
import { Clipboard } from '@capacitor/clipboard';
import { useTranslation } from '../../hooks/useTranslation';

interface TabGridProps {
  tabs: BrowserTab[];
  activeTabId: string | null;
  bookmarkedUrls: string[]; 
  onSelectTab: (tab: BrowserTab) => void;
  onCloseTab: (tabId: string) => void;
  onToggleBookmark: (tab: BrowserTab) => void;
}

export function TabGrid({ tabs, activeTabId, bookmarkedUrls, onSelectTab, onCloseTab, onToggleBookmark }: TabGridProps) {
  const { t } = useTranslation();
  
  if (tabs.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center px-6">
        <div className="flex-1 flex flex-col items-center justify-center w-full">
            <div className="w-16 h-16 rounded-2xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center mb-4">
              <Globe size={28} className="text-gray-400 dark:text-gray-500" />
            </div>
            <p className="text-base font-medium text-gray-700 dark:text-gray-300 mb-1">
              {t('browser_noOpenTabs')}
            </p>
        </div>

        <div className="pb-1 flex flex-col items-center max-w-[280px] text-center">
           <div className="flex items-start justify-center gap-2 mb-2 text-[11px] font-medium text-gray-400 dark:text-gray-600 leading-relaxed">
              <Shield size={14} className="mt-0.5 flex-shrink-0 opacity-80" />
              <span>{t('browser_closeAllTabsAndDataDesc')}</span>
           </div>
           
           <div className="text-gray-300 dark:text-gray-700 opacity-60">
              <svg width="24" height="40" viewBox="0 0 24 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 0 L12 38 M12 38 L5 30 M12 38 L19 30" />
              </svg>
           </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-3 py-3">
      <div className="grid grid-cols-2 gap-3">
        {tabs.map((tab) => (
          <TabGridItem 
            key={tab.id} 
            tab={tab} 
            isActive={tab.id === activeTabId}
            isBookmarked={bookmarkedUrls.includes(tab.url)}
            onSelect={() => onSelectTab(tab)}
            onClose={() => onCloseTab(tab.id)}
            onToggleBookmark={() => onToggleBookmark(tab)}
          />
        ))}
      </div>
    </div>
  );
}

function TabGridItem({ 
  tab, 
  isActive, 
  isBookmarked,
  onSelect, 
  onClose,
  onToggleBookmark 
}: { 
  tab: BrowserTab, 
  isActive: boolean, 
  isBookmarked: boolean,
  onSelect: () => void, 
  onClose: () => void,
  onToggleBookmark: () => void
}) {
  const [copied, setCopied] = useState(false);
  const hasImage = !!tab.image_url;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await Clipboard.write({ string: tab.url });
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      className={`relative group rounded-xl border-2 overflow-hidden transition-colors bg-white dark:bg-gray-900 ${
        isActive
          ? 'border-blue-500 dark:border-blue-400 shadow-md'
          : 'border-gray-200 dark:border-gray-700'
      }`}
    >
      <div className="absolute top-0 left-0 right-0 z-20 flex justify-between items-start p-2 bg-gradient-to-b from-black/60 to-transparent pointer-events-none h-16">
        
        <div className="flex gap-1 pointer-events-auto">
            <button
                onClick={(e) => {
                    e.stopPropagation();
                    onToggleBookmark();
                }}
                className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 flex items-center justify-center rounded-full hover:bg-white/10 active:scale-95 transition-colors"
            >
                <Bookmark 
                    size={18} 
                    className={`text-white transition-colors ${isBookmarked ? 'fill-white' : ''}`} 
                    strokeWidth={2}
                />
            </button>

            <button
                onClick={handleCopy}
                className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 flex items-center justify-center rounded-full hover:bg-white/10 active:scale-95 transition-colors"
            >
                {copied ? (
                    <Check size={18} className="text-white" strokeWidth={2.5} />
                ) : (
                    <Copy size={18} className="text-white" />
                )}
            </button>
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 flex items-center justify-center rounded-full hover:bg-white/10 active:scale-95 transition-colors pointer-events-auto"
        >
          <X size={20} className="text-white" />
        </button>
      </div>

      <button onClick={onSelect} className="w-full text-left h-full flex flex-col">
        {hasImage ? (
            <div className="h-28 w-full bg-gray-100 dark:bg-gray-800 relative">
                <img 
                    src={tab.image_url} 
                    alt="" 
                    className="w-full h-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
                <div className="absolute inset-0 bg-black/5" /> 
            </div>
        ) : (
            <div className="h-28 w-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center relative">
                 <div className="absolute top-0 left-0 right-0 h-16 bg-gradient-to-b from-black/10 to-transparent" />
                 <Globe className="text-gray-300 dark:text-gray-600" size={28} />
            </div>
        )}

        <div className="p-3 flex-1 flex flex-col">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-4 h-4 rounded flex-shrink-0 bg-gray-100 dark:bg-gray-700 flex items-center justify-center overflow-hidden">
              <img
                src={tab.favicon_url || getFaviconForUrl(tab.url)}
                alt=""
                className="w-3 h-3 object-contain"
                onError={(e) => (e.target as HTMLImageElement).style.display = 'none'}
              />
            </div>
            <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
              {tab.title || t('browser_newTab')}
            </span>
          </div>
          
          <p className="text-[10px] text-gray-500 dark:text-gray-400 line-clamp-2 leading-tight">
             {tab.description || new URL(tab.url).hostname}
          </p>
        </div>
      </button>
    </div>
  );
}