import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ExternalLink, Globe, X } from 'lucide-react';
import { SearchResults, CitationSource } from '../../types';
import { Portal } from '../UI/Portal';
import { useTranslation } from '../../hooks/useTranslation';
import { FaviconImg, getDomain } from './CitationChip';

interface SearchResultsDisplayProps {
  searchResults: SearchResults;
  citationSources?: CitationSource[];
  assistantContent?: string;
}

function extractFirstBracketIndicesPerLine(text: string): number[] {
  const seen = new Set<number>();
  const result: number[] = [];
  for (const line of text.split('\n')) {
    const match = line.match(/\[(\d+)\]/);
    if (match) {
      const idx = parseInt(match[1], 10);
      if (!seen.has(idx)) {
        seen.add(idx);
        result.push(idx);
      }
    }
  }
  return result;
}

export function SearchResultsDisplay({ searchResults, citationSources, assistantContent }: SearchResultsDisplayProps) {
  const { t } = useTranslation();
  const [showAllSources, setShowAllSources] = useState(false);
  const isNative = Capacitor.isNativePlatform();

  if (!searchResults || !searchResults.serp || searchResults.serp.length === 0) {
    return null;
  }

  type DisplaySource = { title: string; link: string; snippet: string; favicon?: string };
  let displaySources: DisplaySource[] = [];
  let usedPickedSources = false;

  if (assistantContent && citationSources && citationSources.length > 0) {
    const indices = extractFirstBracketIndicesPerLine(assistantContent);
    if (indices.length > 0) {
      const seen = new Set<string>();
      for (const idx of indices) {
        const source = citationSources.find(s => s.index === idx);
        if (source && source.link && !seen.has(source.link)) {
          seen.add(source.link);
          displaySources.push(source);
        }
      }
      if (displaySources.length > 0) {
        usedPickedSources = true;
      }
    }
  }

  if (displaySources.length === 0) {
    displaySources = searchResults.serp.map(r => ({
      title: r.title,
      link: r.link,
      snippet: r.snippet,
      favicon: r.favicon
    }));
  }

  const uniqueAllSources = searchResults.serp.filter((s, i, arr) => arr.findIndex(x => x.link === s.link) === i);
  const displayFavicons = uniqueAllSources.slice(0, 2);
  const remainingCount = uniqueAllSources.length - 2;

  const handleCardClick = (link: string, title?: string) => {
    if (isNative) {
      setShowAllSources(false);
      let hostname = '';
      try { hostname = new URL(link).hostname; } catch { }
      window.dispatchEvent(new CustomEvent('openInBrowser', {
        detail: { url: link, title: title || '', description: '', favicon: hostname ? `https://degoogled.xprivo.com/${hostname}` : '' },
      }));
    } else {
      window.open(link, '_blank', 'noopener,noreferrer');
    }
  };

  const formatSnippet = (snippet: string) =>
    snippet
      .replace(/<[^>]*>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");

  const formatUrl = (url: string) => {
    try {
      const u = new URL(url);
      return u.hostname + u.pathname;
    } catch {
      return url;
    }
  };

  return (
    <>
      <div className="w-full max-w-[100vw] min-w-0 overflow-hidden mb-4" style={{ maxWidth: '100vw' }}>
        <div className="w-full max-w-full min-w-0 p-2 sm:p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800 overflow-hidden" style={{ maxWidth: '100%' }}>
          <div className="w-full max-w-full min-w-0 flex items-center gap-2 mb-2 overflow-hidden">
            <Globe size={14} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />
            <span className="text-xs sm:text-sm font-medium text-blue-800 dark:text-blue-200 truncate">
              {usedPickedSources ? "Here are the most relevant links for you" : t('hereIsWhatIFound')}
            </span>
          </div>

          <div className="w-full max-w-full min-w-0 mb-2 overflow-hidden" style={{ maxWidth: '100%' }}>
            <div className="w-full overflow-x-auto overflow-y-hidden pb-1" style={{ maxWidth: '100%' }}>
              <div className="flex gap-3" style={{ width: 'max-content' }}>
                {displaySources.slice(0, 6).map((source, index) => (
                  <a
                    key={index}
                    href={source.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (isNative) {
                        e.preventDefault();
                        handleCardClick(source.link, source.title);
                      }
                    }}
                    className="flex-shrink-0 p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-blue-300 dark:hover:border-blue-600 cursor-pointer transition-all hover:shadow-md group overflow-hidden no-underline"
                    style={{ width: '200px', minWidth: '200px', maxWidth: '200px' }}
                  >
                    <div className="w-full flex items-start gap-2 mb-3 overflow-hidden">
                      <FaviconImg src={source.favicon || ''} domain={getDomain(source.link)} size={16} />
                      <div className="flex-1 min-w-0 overflow-hidden">
                        <h3
                          className="text-sm font-medium text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-tight overflow-hidden"
                          style={{
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical' as const,
                            overflow: 'hidden',
                            wordBreak: 'break-word',
                            maxWidth: '100%',
                          }}
                        >
                          {source.title}
                        </h3>
                      </div>
                      <ExternalLink size={12} className="text-gray-400 group-hover:text-blue-500 transition-colors flex-shrink-0" />
                    </div>
                    <p
                      className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed overflow-hidden"
                      style={{
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical' as const,
                        overflow: 'hidden',
                        wordBreak: 'break-word',
                        maxWidth: '100%',
                      }}
                    >
                      {formatSnippet(source.snippet)}
                    </p>
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-center mt-1">
            <button
              type="button"
              onClick={() => setShowAllSources(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-white dark:bg-gray-800/80 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors border border-blue-200 dark:border-blue-800/50 shadow-sm select-none"
            >
              <span className="font-medium">{t('allSources')}</span>
              {displayFavicons.length > 0 && (
                <div className="flex items-center" style={{ marginLeft: 2 }}>
                  {displayFavicons.map((src, i) => (
                    <span
                      key={src.link}
                      className="rounded-full bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 overflow-hidden inline-flex items-center justify-center"
                      style={{
                        width: 18,
                        height: 18,
                        marginLeft: i === 0 ? 0 : -6,
                        zIndex: displayFavicons.length - i,
                        position: 'relative',
                      }}
                    >
                      <FaviconImg src={src.favicon || ''} domain={getDomain(src.link)} size={13} />
                    </span>
                  ))}
                  {remainingCount > 0 && (
                    <span
                      className="rounded-full bg-gray-100 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 text-[9px] font-bold inline-flex items-center justify-center"
                      style={{ width: 18, height: 18, marginLeft: -6, zIndex: 0, position: 'relative' }}
                    >
                      +{remainingCount}
                    </span>
                  )}
                </div>
              )}
            </button>
          </div>
        </div>
      </div>

      {showAllSources && (
        <Portal>
          <div
            className="fixed inset-0 bg-black bg-opacity-50 z-[10000] flex items-center justify-center p-4"
            onClick={() => setShowAllSources(false)}
          >
            <div
              className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-[1000px] max-w-full max-h-[90vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200 dark:border-gray-700">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{t('searchSources')}</h2>
                <button
                  onClick={() => setShowAllSources(false)}
                  className="text-gray-400 hover:text-gray-500 dark:hover:text-gray-300 transition-colors p-1"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="p-4 sm:p-6 overflow-auto max-h-[70vh]">
                <div className="space-y-4">
                  {searchResults.serp.map((result, index) => (
                    <a
                      key={index}
                      href={result.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (isNative) {
                          e.preventDefault();
                          handleCardClick(result.link, result.title);
                        }
                      }}
                      className="block border border-gray-200 dark:border-gray-700 rounded-lg p-4 hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer transition-colors group max-w-full overflow-hidden no-underline"
                    >
                      <div className="flex items-start gap-3 w-full max-w-full overflow-hidden">
                        <FaviconImg src={result.favicon || ''} domain={getDomain(result.link)} size={16} />
                        <div className="flex-1 min-w-0 max-w-full overflow-hidden">
                          <div className="flex items-start justify-between gap-2 w-full max-w-full overflow-hidden">
                            <h3 className="text-blue-600 dark:text-blue-400 group-hover:underline font-medium text-sm sm:text-base leading-tight break-words max-w-full overflow-hidden" style={{ wordBreak: 'break-all' }}>
                              {result.title}
                            </h3>
                            <ExternalLink size={14} className="text-gray-400 group-hover:text-blue-500 transition-colors flex-shrink-0 mt-0.5" />
                          </div>
                          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 line-clamp-3 leading-relaxed break-words max-w-full overflow-hidden" style={{ wordBreak: 'break-all' }}>
                            {formatSnippet(result.snippet)}
                          </p>
                          <p className="text-xs text-green-600 dark:text-green-400 mt-2 break-all max-w-full overflow-hidden">
                            {formatUrl(result.link)}
                          </p>
                        </div>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}