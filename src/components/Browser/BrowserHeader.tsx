import React, { useState, useRef, useEffect } from 'react';
import { X, Search, Lock, ArrowLeft, Ghost } from 'lucide-react';
import { BrowserTab, getFaviconForUrl } from '../../utils/browserTabStorage';
import { VisitedDomain, sortVisitedDomains } from '../../utils/visitedDomainsStorage';
import { useTranslation } from '../../hooks/useTranslation';

interface BrowserHeaderProps {
  currentUrl: string;
  viewMode: 'browsing' | 'tabs' | 'bookmarks' | 'ghost';
  isGhostMode: boolean;
  onToggleGhostMode: () => void;
  bookmarks: BrowserTab[];
  onClose: () => void;
  onNavigate: (url: string) => void;
  tabCount: number;
  autoFocus?: boolean;
  onShowTabs: () => void;
  onBack: () => void;
  visitedDomains: VisitedDomain[];
  suggestVisited: 'show' | 'hide';
}

export function BrowserHeader({
  currentUrl,
  viewMode,
  isGhostMode,
  onToggleGhostMode,
  bookmarks,
  onClose,
  onNavigate,
  tabCount,
  autoFocus,
  onShowTabs,
  onBack,
  visitedDomains,
  suggestVisited,
}: BrowserHeaderProps) {
  const { t } = useTranslation();
  const [isEditing, setIsEditing] = useState(autoFocus || false);
  const [editValue, setEditValue] = useState('');
  const [suggestions, setSuggestions] = useState<BrowserTab[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditing) {
      setEditValue(currentUrl === 'about:blank' ? '' : currentUrl);
    }
  }, [currentUrl, isEditing]);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    if (!isEditing || !editValue || editValue.length < 2 || editValue.length > 30) {
      setSuggestions(prev => prev.length === 0 ? prev : []);
      return;
    }

    const lowerInput = editValue.toLowerCase();

    const blockedPrefixes = ['https://www.', 'http://www.', 'www.'];
    const isJustProtocol = blockedPrefixes.some(prefix => prefix.startsWith(lowerInput));

    if (isJustProtocol) {
        setSuggestions(prev => prev.length === 0 ? prev : []);
        return;
    }

    const matches: BrowserTab[] = [];
    const seenDomains = new Set<string>();

    const normalizeDomain = (url: string): string => {
        try {
            return new URL(url).hostname.replace(/^www\./, '');
        } catch {
            return url.replace(/^https?:\/\/(www\.)?/, '').replace(/^www\./, '');
        }
    };

    const addSuggestion = (tab: BrowserTab) => {
        const domain = normalizeDomain(tab.url);
        if (!seenDomains.has(domain)) {
            seenDomains.add(domain);
            matches.push(tab);
        }
    };

    if (suggestVisited === 'show' && visitedDomains.length > 0) {
        const sorted = sortVisitedDomains(visitedDomains);
        sorted.forEach(d => {
            if (d.domain.includes(lowerInput)) {
                const url = 'https://' + d.domain;
                addSuggestion({
                    id: 'visited-' + d.domain,
                    url,
                    title: '',
                    description: 'Visited website',
                    favicon_url: getFaviconForUrl(url)
                });
            }
        });
    }

    bookmarks.forEach(b => {
        const lowerUrl = b.url.toLowerCase();
        if (lowerUrl.includes(lowerInput)) {
            addSuggestion(b);
            try {
                const urlObj = new URL(b.url);
                if (urlObj.pathname !== '/' && urlObj.pathname !== '') {
                    const baseUrl = urlObj.origin;
                    const baseDomain = normalizeDomain(baseUrl);
                    if (!seenDomains.has(baseDomain)) {
                        matches.push({
                            id: 'base-' + b.id,
                            url: baseUrl,
                            title: '', 
                            description: t('browser_baseUrl'),
                            favicon_url: getFaviconForUrl(baseUrl)
                        });
                        seenDomains.add(baseDomain);
                    }
                }
            } catch(e) {}
        }
    });

    const next = matches.slice(0, 6);
    setSuggestions(prev => prev.length === next.length && prev.every((s, i) => s.id === next[i].id) ? prev : next);
  }, [editValue, bookmarks, isEditing, visitedDomains, suggestVisited, t]);

  const handleUrlBarClick = () => {
    const initialValue = currentUrl === 'about:blank' ? '' : currentUrl;
    setEditValue(initialValue);
    setIsEditing(true);
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 50);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editValue.trim()) {
      onNavigate(editValue.trim());
      setIsEditing(false);
    }
  };

  const handleSuggestionClick = (url: string) => {
      onNavigate(url);
      setIsEditing(false);
  };

  const handleBlur = () => {
    setTimeout(() => setIsEditing(false), 200);
  };

  const handleAbortEdit = () => {
    setEditValue('');
    setIsEditing(false);
  };

  const handleClearInput = () => {
    setEditValue('');
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
  };

  const getHostname = (url: string) => {
    if (!url || url === 'about:blank') return t('browser_searchOrEnterUrl');
    try {
      return new URL(url).hostname;
    } catch {
      return url;
    }
  };

  if (viewMode === 'bookmarks') {
    return (
      <div
        className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 z-50"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="flex items-center justify-between px-3 py-2 h-[54px]">
          <button
            onClick={onBack}
            className="flex-shrink-0 w-10 h-10 min-w-[2.5rem] min-h-[2.5rem] aspect-square p-0 flex items-center justify-center rounded-full text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <ArrowLeft size={22} className="flex-shrink-0" />
          </button>
          
          <span className="font-bold text-lg text-gray-900 dark:text-white truncate">
            {t('browser_bookmarksTitle')}
          </span>
          
          {!isGhostMode ? (
            <button
                onClick={onShowTabs}
                className="flex-shrink-0 min-w-[2rem] h-8 min-h-[2rem] px-1.5 flex items-center justify-center rounded-lg border-2 border-gray-400 dark:border-gray-500 text-gray-600 dark:text-gray-300 font-bold text-xs active:bg-gray-100 dark:active:bg-gray-800"
            >
                {tabCount}
            </button>
          ) : (
            <div className="flex-shrink-0 w-8 min-w-[2rem]" aria-hidden="true" />
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 z-50 relative"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="flex items-center gap-2 px-3 py-2 relative z-20">
        
        <div className="flex items-center gap-1">
            <button
              onClick={isEditing ? handleAbortEdit : onClose}
              className="flex-shrink-0 w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square p-0 flex items-center justify-center rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              {isEditing ? <ArrowLeft size={20} className="flex-shrink-0" /> : <X size={20} className="flex-shrink-0" />}
            </button>
        </div>

        {isEditing ? (
          <form onSubmit={handleSubmit} className="flex-1 min-w-0 relative">
            <input
              ref={inputRef}
              type="text"
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onBlur={handleBlur}
              placeholder={t('browser_urlOrSearchTerm')}
              className="w-full px-3 py-2 text-sm bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white rounded-lg border-2 border-blue-500 outline-none"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </form>
        ) : (
          <button
            onClick={handleUrlBarClick}
            className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2 bg-gray-100 dark:bg-gray-800 rounded-lg border border-transparent hover:border-gray-300 dark:hover:border-gray-600 transition-colors"
          >
            {currentUrl && currentUrl !== 'about:blank' ? (
              <Lock size={12} className="text-green-600 dark:text-green-400 flex-shrink-0" />
            ) : (
              <Search size={14} className="flex-shrink-0 text-gray-400" />
            )}
            <div className="flex flex-col items-start overflow-hidden">
              <span className={`text-xs font-semibold truncate w-full text-left ${
                (!currentUrl || currentUrl === 'about:blank') 
                  ? 'text-gray-500 dark:text-gray-400' 
                  : 'text-gray-900 dark:text-white'
              }`}>
                {getHostname(currentUrl)}
              </span>
            </div>
          </button>
        )}

        {isEditing ? (
            <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleClearInput}
                className="flex-shrink-0 w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square p-0 flex items-center justify-center rounded-full bg-red-500 text-white hover:bg-red-600 transition-colors"
            >
                <X size={18} className="flex-shrink-0" strokeWidth={3} />
            </button>
        ) : (
            <>
                <button
                    onClick={onToggleGhostMode}
                    className={`flex-shrink-0 w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square p-0 flex items-center justify-center rounded-full transition-colors ${
                        isGhostMode 
                        ? 'bg-gray-900 text-white dark:bg-white dark:text-black' 
                        : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                    }`}
                >
                    <Ghost size={18} fill={isGhostMode ? "currentColor" : "none"} className="flex-shrink-0" />
                </button>

                {!isGhostMode && (
                    <button
                    onClick={onShowTabs}
                    className="flex-shrink-0 min-w-[2rem] h-8 min-h-[2rem] px-1.5 flex items-center justify-center rounded-lg border-2 border-gray-400 dark:border-gray-500 text-gray-600 dark:text-gray-300 font-bold text-xs"
                    >
                    {tabCount}
                    </button>
                )}
            </>
        )}
      </div>

      {isEditing && suggestions.length > 0 && (
          <div className="absolute top-full left-0 right-0 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 shadow-lg z-10">
              {suggestions.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => handleSuggestionClick(item.url)}
                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-800 text-left border-b border-gray-100 dark:border-gray-800 last:border-0 overflow-hidden"
                  >
                      <img 
                        src={item.favicon_url || getFaviconForUrl(item.url)} 
                        className="w-4 h-4 rounded-sm"
                        onError={(e) => (e.target as HTMLImageElement).style.display = 'none'}
                      />
                      <div className="flex-1 min-w-0 overflow-hidden">
                          {item.title && <div className="text-sm font-medium text-gray-900 dark:text-white truncate">{item.title}</div>}
                          <div className="text-xs text-blue-500 block truncate overflow-hidden text-ellipsis whitespace-nowrap">{item.url}</div>
                      </div>
                  </button>
              ))}
          </div>
      )}
    </div>
  );
}