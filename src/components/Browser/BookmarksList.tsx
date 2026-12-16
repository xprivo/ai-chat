import React, { useState, useRef, useEffect } from 'react';
import { Trash2, ExternalLink, Bookmark as BookmarkIcon, ArrowDownAZ, Pencil, GripVertical, Shield, CloudOff } from 'lucide-react';
import { BrowserTab, getFaviconForUrl } from '../../utils/browserTabStorage';
import { useTranslation } from '../../hooks/useTranslation';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { isCloudSyncActive } from '../../utils/cloudSync';

interface BookmarksListProps {
  bookmarks: BrowserTab[];
  onSelectBookmark: (bookmark: BrowserTab) => void;
  onDeleteBookmark: (url: string) => void;
  onReorderBookmarks: (newOrder: BrowserTab[]) => void;
}

export function BookmarksList({ bookmarks, onSelectBookmark, onDeleteBookmark, onReorderBookmarks }: BookmarksListProps) {
  const { t } = useTranslation();
  const [isEditing, setIsEditing] = useState(false);
  const [isAZ, setIsAZ] = useState(false);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [hasProKey, setHasProKey] = useState(false);
  const [cloudSyncActive, setCloudSyncActive] = useState(false);

  const [localBookmarks, setLocalBookmarks] = useState(bookmarks);

  const orderRef = useRef(bookmarks);

  useEffect(() => {
    const checkStatus = async () => {
      const proKey = await capacitorStorage.getItem('pro_key');
      setHasProKey(!!proKey);
      const active = await isCloudSyncActive();
      setCloudSyncActive(active);
    };
    checkStatus();
    const handleChange = () => checkStatus();
    window.addEventListener('accountStatusChanged', handleChange);
    window.addEventListener('cloudSyncStatusChanged', handleChange);
    return () => {
      window.removeEventListener('accountStatusChanged', handleChange);
      window.removeEventListener('cloudSyncStatusChanged', handleChange);
    };
  }, []);

  useEffect(() => {
      setLocalBookmarks(bookmarks);
      orderRef.current = bookmarks;
  }, [bookmarks]);

  const draggingItemRef = useRef<number | null>(null);

  const displayBookmarks = React.useMemo(() => {
      if (isAZ && !isEditing) {
          return [...localBookmarks].sort((a, b) => a.title.localeCompare(b.title));
      }
      return localBookmarks; 
  }, [localBookmarks, isAZ, isEditing]);

  const handleTouchStart = (index: number) => {
      setDraggingIndex(index);
      draggingItemRef.current = index;
  };

  const handleTouchMove = (e: React.TouchEvent, index: number) => {
      if (draggingItemRef.current === null) return;
      
      e.preventDefault(); 

      const touch = e.touches[0];
      const targetElement = document.elementFromPoint(touch.clientX, touch.clientY);
      const row = targetElement?.closest('[data-index]');
      
      if (row) {
          const targetIndex = parseInt(row.getAttribute('data-index') || '-1');
          
          if (targetIndex !== -1 && targetIndex !== draggingItemRef.current) {
              const newOrder = [...orderRef.current];
              const item = newOrder[draggingItemRef.current];
              
              newOrder.splice(draggingItemRef.current, 1);
              newOrder.splice(targetIndex, 0, item);
              
              orderRef.current = newOrder;
              setLocalBookmarks(newOrder);
              
              draggingItemRef.current = targetIndex;
              setDraggingIndex(targetIndex);
          }
      }
  };

  const handleTouchEnd = () => {
      if (draggingItemRef.current !== null) {
          onReorderBookmarks(orderRef.current);
      }
      setDraggingIndex(null);
      draggingItemRef.current = null;
  };

  const toggleAZ = () => {
      if (!isAZ) {
          setIsAZ(true);
          setIsEditing(false); 
      } else {
          setIsAZ(false);
      }
  };

  const toggleEdit = () => {
      if (!isEditing) {
          setIsEditing(true);
          setIsAZ(false); 
      } else {
          setIsEditing(false);
          onReorderBookmarks(orderRef.current);
      }
  };

  if (bookmarks.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6">
        <div className="w-16 h-16 rounded-full bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center mb-4">
          <BookmarkIcon size={28} className="text-blue-500" />
        </div>
        <p className="text-base font-medium text-gray-700 dark:text-gray-300">
          {t('browser_noBookmarks')}
        </p>
        <p className="text-sm text-gray-500 mt-1">
          {t('browser_addBookmarksPrompt')}
        </p>

        {!hasProKey && (
          <div className="mt-6 w-full max-w-xs p-4 bg-gradient-to-r from-blue-50 to-cyan-50 dark:from-blue-950/30 dark:to-cyan-950/30 rounded-xl border border-blue-200/60 dark:border-blue-800/40">
            <div className="flex items-center gap-2 mb-1.5">
              <Shield size={14} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">PRO</span>
            </div>
            <p className="text-[11px] leading-relaxed text-gray-600 dark:text-gray-400">
             {t('bookmarks_pro_upsell')}
            </p>
          </div>
        )}

        {hasProKey && !cloudSyncActive && (
          <div className="mt-6 w-full max-w-xs p-3 bg-amber-50/80 dark:bg-amber-950/20 rounded-xl border border-amber-200/60 dark:border-amber-800/40">
            <div className="flex items-center gap-2">
              <CloudOff size={14} className="text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-400">
                {t('bookmarks_sync_inactive')}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 z-10">
          <button 
            onClick={toggleAZ}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${isAZ ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'}`}
          >
              <ArrowDownAZ size={14} />
              {t('browser_sortAZ')}
          </button>
          
          <button 
            onClick={toggleEdit}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${isEditing ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'}`}
          >
              <Pencil size={12} />
              {isEditing ? t('browser_done') : t('browser_edit')}
          </button>
      </div>

      {!hasProKey && (
        <div className="mx-4 mt-3 mb-1 p-3 bg-gradient-to-r from-blue-50 to-cyan-50 dark:from-blue-950/30 dark:to-cyan-950/30 rounded-xl border border-blue-200/60 dark:border-blue-800/40">
          <div className="flex items-center gap-2 mb-1.5">
            <Shield size={14} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">PRO</span>
          </div>
          <p className="text-[11px] leading-relaxed text-gray-600 dark:text-gray-400">
             {t('bookmarks_pro_upsell')}
          </p>
        </div>
      )}

      {hasProKey && !cloudSyncActive && (
        <div className="mx-4 mt-3 mb-1 p-3 bg-amber-50/80 dark:bg-amber-950/20 rounded-xl border border-amber-200/60 dark:border-amber-800/40">
          <div className="flex items-center gap-2">
            <CloudOff size={14} className="text-amber-600 dark:text-amber-400 flex-shrink-0" />
            <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-400">
              {t('bookmarks_sync_inactive')}
            </p>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2">
        {displayBookmarks.map((b, index) => (
          <div 
            key={b.url}
            data-index={index}
            className={`flex items-center gap-3 p-3 bg-white dark:bg-gray-800 rounded-xl border transition-colors ${
                draggingIndex === index 
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 scale-[1.02] shadow-lg z-20' 
                : 'border-gray-100 dark:border-gray-700 shadow-sm'
            }`}
          >
            {isEditing && (
                <div 
                    className="text-gray-400 p-2 -ml-2 cursor-grab active:cursor-grabbing touch-none"
                    style={{ touchAction: 'none' }}
                    onTouchStart={() => handleTouchStart(index)}
                    onTouchMove={(e) => handleTouchMove(e, index)}
                    onTouchEnd={handleTouchEnd}
                >
                    <GripVertical size={20} />
                </div>
            )}

            <div className="w-10 h-10 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center flex-shrink-0">
               <img 
                  src={b.favicon_url || getFaviconForUrl(b.url)}
                  className="w-6 h-6 object-contain"
                  onError={(e) => (e.target as HTMLImageElement).style.display = 'none'}
               />
            </div>

            <button 
                onClick={() => !isEditing && onSelectBookmark(b)}
                disabled={isEditing}
                className="flex-1 text-left min-w-0"
            >
                <div className="text-xs text-blue-500 mb-0.5 truncate flex items-center gap-1">
                    <ExternalLink size={10} />
                    {new URL(b.url).hostname}
                </div>
                <div className="font-semibold text-sm text-gray-900 dark:text-white truncate">
                    {b.title || t('browser_bookmark')}
                </div>
            </button>

            <button 
                onClick={(e) => {
                    e.stopPropagation();
                    onDeleteBookmark(b.url);
                }}
                className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-red-100 hover:text-red-500 dark:hover:bg-red-900/30 transition-colors flex-shrink-0"
            >
                <Trash2 size={16} />
            </button>
          </div>
        ))}
        <div className="h-20" />
      </div>
    </div>
  );
} 