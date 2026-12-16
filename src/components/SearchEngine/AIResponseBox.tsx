import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronUp,
  Sparkles,
  ExternalLink,
  MessageSquarePlus,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from '../../hooks/useTranslation';
import { useReadingScale } from '../../hooks/useLocalStorage';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';

const CITATION_DEBUG = false;

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  hostname: string;
  favicon_url?: string;
}

export interface LocalCitationSource {
  index: number;
  title: string;
  link: string;
  snippet: string;
  favicon: string;
}

export function getHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

export function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function truncateDomain(domain: string, max = 30): string {
  if (domain.length <= max) return domain;
  return domain.slice(0, max - 1) + '…';
}

export function FaviconImg({
  src,
  domain,
  size = 14,
}: {
  src: string;
  domain: string;
  size?: number;
}) {
  const hostname = domain || (src && src.startsWith('http') ? getHostname(src) : '');
  const primaryUrl = hostname ? `https://degoogled.xprivo.com/${hostname}` : '';
  const fallbackUrl = src && src.startsWith('http') ? src : '';
  const [useFallback, setUseFallback] = useState(false);
  const [failed, setFailed] = useState(false);

  const imgSrc = !useFallback ? primaryUrl : fallbackUrl;

  if (failed || !imgSrc) {
    return (
      <span
        className="rounded-full bg-gray-300 dark:bg-gray-600 flex-shrink-0 inline-block"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <img
      src={imgSrc}
      alt=""
      className="rounded-sm object-cover flex-shrink-0"
      style={{ width: size, height: size }}
      onError={() => {
        if (!useFallback && fallbackUrl) {
          setUseFallback(true);
        } else {
          setFailed(true);
        }
      }}
    />
  );
}

export function openUrl(url: string) {
  if (Capacitor.isNativePlatform()) {
    window.dispatchEvent(
      new CustomEvent('openInBrowser', {
        detail: { url, title: '', description: '', favicon: '' },
      })
    );
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

function CitationInlineChip({
  refs,
  sources,
}: {
  refs: number[];
  sources: LocalCitationSource[];
}) {
  const validSources = refs
    .map((i) => sources.find((s) => s.index === i))
    .filter((s): s is LocalCitationSource => !!s);

  const firstSource = validSources[0];
  if (!firstSource) return null;

  const domain = getDomain(firstSource.link);
  const extraCount = validSources.length - 1;

  return (
    <span
      data-cite-refs={refs.join(',')}
      role="button"
      tabIndex={0}
      className="citation-chip inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs font-medium bg-blue-100/60 dark:bg-gray-700/80 text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-gray-600 transition-colors select-none align-baseline mx-0.5 border border-blue-200/50 dark:border-gray-600 relative"
      style={{
        verticalAlign: 'middle',
        lineHeight: '1.4',
        pointerEvents: 'auto',
        touchAction: 'manipulation',
        WebkitTapHighlightColor: 'transparent',
        cursor: 'pointer',
        zIndex: 50,
      }}
    >
      <FaviconImg src={firstSource.favicon} domain={domain} size={12} />
      <span className="max-w-[120px] truncate">{truncateDomain(domain)}</span>
      {extraCount > 0 && (
        <span className="text-blue-600/70 dark:text-gray-400 font-bold">+{extraCount}</span>
      )}
    </span>
  );
}

interface AIResponseBoxProps {
  response: string;
  isStreaming: boolean;
  onFollowUp: () => void;
  query: string;
  searchResults?: SearchResult[];
}

type CitationPopupState = {
  open: boolean;
  refs: number[];
  page: number;
  anchorEl: HTMLElement | null;
};

function SkeletonLoader() {
  return (
    <div className="space-y-3 animate-pulse">
      <div className="h-3.5 bg-blue-100/80 dark:bg-gray-700 rounded-full w-[92%]" />
      <div className="h-3.5 bg-blue-100/80 dark:bg-gray-700 rounded-full w-full" />
      <div className="h-3.5 bg-blue-100/80 dark:bg-gray-700 rounded-full w-[85%]" />
      <div className="h-3.5 bg-blue-100/60 dark:bg-gray-700/70 rounded-full w-[78%]" />
      <div className="h-3.5 bg-blue-100/40 dark:bg-gray-700/50 rounded-full w-[60%]" />
    </div>
  );
}

export function AIResponseBox({
  response,
  isStreaming,
  onFollowUp,
  query,
  searchResults,
}: AIResponseBoxProps) {
  const { t } = useTranslation();
  const { readingScale } = useReadingScale();
  const [isExpanded, setIsExpanded] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [shouldShowMore, setShouldShowMore] = useState(false);
  const [popupStyle, setPopupStyle] = useState<React.CSSProperties>({});
  const [citationPopup, setCitationPopup] = useState<CitationPopupState>({
    open: false,
    refs: [],
    page: 0,
    anchorEl: null,
  });

  const sources: LocalCitationSource[] = useMemo(
    () =>
      (searchResults || []).map((r, i) => ({
        index: i + 1,
        title: r.title,
        link: r.url,
        snippet: r.snippet,
        favicon: r.favicon_url || `https://degoogled.xprivo.com/${r.hostname}`,
      })),
    [searchResults]
  );

  function injectCitationTags(text: string, maxSources: number): string {
    if (!maxSources) return text;

    return text.replace(
      /(?:\[\s*\d+(?:\s*,\s*\d+)*\s*\])(?:\s*(?:\[\s*\d+(?:\s*,\s*\d+)*\s*\]))*/g,
      (match) => {
        const nums: number[] = [];
        let m: RegExpExecArray | null;
        const re = /\d+/g;

        while ((m = re.exec(match)) !== null) nums.push(parseInt(m[0], 10));

        const valid = nums.filter((n) => n >= 1 && n <= maxSources);
        if (!valid.length) return match;

        return `<cite data-cite-refs="${valid.join(',')}">${match}</cite>`;
      }
    );
  }

  const formatContent = (text: string) => {
    if (!text) return '';

    return text
      .replace(/\n{2,}\*\*/g, '\n\n---\n\n**')
      .replace(/\n---\n/g, '\n\n---\n\n')
      .replace(/∑\{([^}]+)\}\^([∞\w]+)/g, '∑<sub>$1</sub><sup>$2</sup>')
      .replace(/∑\{([^}]+)\}/g, '∑<sub>$1</sub>')
      .replace(/_\{([^}]+)\}/g, '<sub>$1</sub>')
      .replace(/\^\{([^}]+)\}/g, '<sup>$1</sup>')
      .replace(/([a-zA-Z])_([a-zA-Z0-9])(?![a-zA-Z0-9])/g, '$1<sub>$2</sub>')
      .replace(/([a-zA-Z])\^([a-zA-Z0-9])(?![a-zA-Z0-9])/g, '$1<sup>$2</sup>')
      .replace(/\)\^([a-zA-Z0-9])/g, ')<sup>$1</sup>');
  };

  const processedResponse = useMemo(() => {
    return injectCitationTags(formatContent(response), sources.length);
  }, [response, sources.length]);

  const popupSources = useMemo(
    () =>
      citationPopup.refs
        .map((i) => sources.find((s) => s.index === i))
        .filter((s): s is LocalCitationSource => !!s),
    [citationPopup.refs, sources]
  );

  const currentPopupSource = popupSources[citationPopup.page] ?? popupSources[0] ?? null;

  const closeCitationPopup = useCallback(() => {
    setCitationPopup((prev) => ({ ...prev, open: false }));
  }, []);

  const calculatePopupPosition = useCallback(() => {
    if (!citationPopup.anchorEl || !citationPopup.anchorEl.isConnected) {
      if (citationPopup.open) closeCitationPopup();
      return;
    }

    const rect = citationPopup.anchorEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popupWidth = Math.min(340, vw - 24);
    const popupHeight = 190;

    let left = rect.left;
    let top = rect.bottom + 8;

    if (left + popupWidth > vw - 12) {
      left = Math.max(12, vw - popupWidth - 12);
    }
    
    if (top + popupHeight > vh - 12) {
      top = rect.top - popupHeight - 8;
    }

    setPopupStyle({
      position: 'fixed',
      top,
      left,
      width: popupWidth,
      zIndex: 999999,
    });
  }, [citationPopup.anchorEl, citationPopup.open, closeCitationPopup]);

  const openCitationPopup = useCallback((anchorEl: HTMLElement, refs: number[]) => {
    setCitationPopup({
      open: true,
      refs,
      page: 0,
      anchorEl,
    });
  }, []);

  useEffect(() => {
    if (!contentRef.current || !response) return;

    const lineHeight = 24;
    const maxLines = 5;
    const maxHeight = lineHeight * maxLines;
    setShouldShowMore(contentRef.current.scrollHeight > maxHeight);
  }, [response, processedResponse]);

  useEffect(() => {
    if (!citationPopup.open) return;
    calculatePopupPosition();

    const reposition = () => calculatePopupPosition();

    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (popupRef.current?.contains(target)) return;
      if (citationPopup.anchorEl?.contains(target)) return;
      closeCitationPopup();
    };

    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    document.addEventListener('pointerdown', handleOutside, true);

    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
      document.removeEventListener('pointerdown', handleOutside, true);
    };
  }, [citationPopup.open, citationPopup.anchorEl, calculatePopupPosition, closeCitationPopup]);

  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;

    const parseRefs = (el: HTMLElement | null): number[] => {
      const raw = el?.getAttribute('data-cite-refs') || '';
      return raw
        .split(',')
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
    };

    const findCitationEl = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      const chip = target.closest('[data-cite-refs]') as HTMLElement | null;
      if (!chip || !root.contains(chip)) return null;
      return chip;
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (CITATION_DEBUG) {
        // const under = document.elementFromPoint(e.clientX, e.clientY); | V5
        // console.log('[citation-debug] pointerup target chain:', e.target, 'elementFromPoint:', under); | V5
      }

      const chip = findCitationEl(e.target);
      if (!chip) return;

      const refs = parseRefs(chip);
      if (!refs.length) return;

      e.preventDefault();
      e.stopPropagation();
      openCitationPopup(chip, refs);
    };

    const handleClickFallback = (e: MouseEvent) => {
      const chip = findCitationEl(e.target);
      if (!chip) return;

      const refs = parseRefs(chip);
      if (!refs.length) return;

      e.preventDefault();
      e.stopPropagation();
      openCitationPopup(chip, refs);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const chip = findCitationEl(e.target);
      if (!chip) return;

      const refs = parseRefs(chip);
      if (!refs.length) return;

      e.preventDefault();
      e.stopPropagation();
      openCitationPopup(chip, refs);
    };

    root.addEventListener('pointerup', handlePointerUp, { capture: true });
    root.addEventListener('click', handleClickFallback, { capture: true });
    root.addEventListener('keydown', handleKeyDown, true);

    return () => {
      root.removeEventListener('pointerup', handlePointerUp, { capture: true } as any);
      root.removeEventListener('click', handleClickFallback, { capture: true } as any);
      root.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [openCitationPopup, processedResponse]);

  const markdownComponents = useMemo(() => ({
    table: ({ children }: any) => (
      <div className="overflow-x-auto my-4 rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 bg-white dark:bg-gray-800">
          {children}
        </table>
      </div>
    ),
    thead: ({ children }: any) => (
      <thead className="bg-gray-50 dark:bg-gray-700">{children}</thead>
    ),
    th: ({ children }: any) => (
      <th className="px-4 py-3 min-w-[150px] text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap">
        {children}
      </th>
    ),
    td: ({ children }: any) => (
      <td className="px-4 py-3 min-w-[150px] text-sm text-gray-900 dark:text-gray-100 break-words">
        {children}
      </td>
    ),
    tr: ({ children }: any) => (
      <tr className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
        {children}
      </tr>
    ),
    pre: ({ children }: any) => (
      <div className="overflow-x-auto my-4 rounded-lg bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
        <pre className="p-4 text-sm text-gray-900 dark:text-gray-100 whitespace-pre">
          {children}
        </pre>
      </div>
    ),
    code: ({ inline, children }: any) => {
      if (inline) {
        return (
          <code className="px-1.5 py-0.5 rounded text-sm font-mono bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-100">
            {children}
          </code>
        );
      }
      return <code className="font-mono">{children}</code>;
    },
    p: ({ children }: any) => (
      <p className="mb-4 leading-relaxed whitespace-pre-wrap">{children}</p>
    ),
    hr: () => <hr className="my-6 border-t-2 border-gray-100 dark:border-gray-700" />,
    cite: ({ node, children }: any) => {
      const raw =
        node?.properties?.dataCiteRefs ??
        node?.properties?.['data-cite-refs'] ??
        '';

      const refs = String(raw)
        .split(',')
        .map((n: string) => Number(n.trim()))
        .filter((n: number) => Number.isFinite(n) && n > 0);

      if (!refs.length || !sources.length) {
        return <cite>{children}</cite>;
      }

      return <CitationInlineChip refs={refs} sources={sources} />;
    },
    a: ({ href, children }: any) => (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
        onClick={(e) => {
          if (href && Capacitor.isNativePlatform()) {
            e.preventDefault();
            window.dispatchEvent(
              new CustomEvent('openInBrowser', {
                detail: { url: href, title: '', description: '', favicon: '' },
              })
            );
          }
        }}
      >
        {children}
        <ExternalLink size={12} />
      </a>
    ),
  }), [sources]);

  const isEmpty = !response && !isStreaming;
  const showSkeleton = isStreaming && !response;
  const collapsed = !isExpanded && shouldShowMore && !showSkeleton;

  return (
    <div className="bg-gradient-to-br from-blue-50 to-white dark:from-gray-800 dark:to-gray-800 rounded-2xl border border-blue-100 dark:border-gray-700 overflow-hidden mb-4">
      <div className="flex items-center gap-2 px-4 py-3 bg-blue-50/50 dark:bg-gray-800/50 border-b border-blue-100 dark:border-gray-700">
        <Sparkles size={16} className="text-blue-600 dark:text-blue-400" />
        <span className="text-sm font-medium text-blue-700 dark:text-blue-300">
         {t('search_ai_overview')}
        </span>

        {isStreaming && (
          <div className="flex items-center gap-1 ml-1">
            <span
              className="w-1.5 h-1.5 bg-blue-500 dark:bg-blue-400 rounded-full animate-[bounce_1s_ease-in-out_infinite]"
              style={{ animationDelay: '0ms' }}
            />
            <span
              className="w-1.5 h-1.5 bg-blue-500 dark:bg-blue-400 rounded-full animate-[bounce_1s_ease-in-out_infinite]"
              style={{ animationDelay: '200ms' }}
            />
            <span
              className="w-1.5 h-1.5 bg-blue-500 dark:bg-blue-400 rounded-full animate-[bounce_1s_ease-in-out_infinite]"
              style={{ animationDelay: '400ms' }}
            />
          </div>
        )}
      </div>

      <div className="p-4">
        {isEmpty ? (
          <div className="text-gray-500 dark:text-gray-400 italic text-sm">
            {t('ai_generation_failed')}
          </div>
        ) : showSkeleton ? (
          <SkeletonLoader />
        ) : (
          <div className="relative">
            <div
              ref={contentRef}
              className={`prose prose-sm dark:prose-invert max-w-none transition-all duration-300 ${
                collapsed ? 'max-h-[120px] overflow-hidden' : 'max-h-none overflow-visible'
              }${readingScale !== 1 ? ' reading-content' : ''}`}
              style={readingScale !== 1 ? { '--reading-scale': readingScale, pointerEvents: 'auto', touchAction: 'manipulation' } as React.CSSProperties : { pointerEvents: 'auto', touchAction: 'manipulation' } as React.CSSProperties}
            >
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeRaw]}
                components={markdownComponents}
              >
                {processedResponse || ''}
              </ReactMarkdown>
            </div>

            {collapsed && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-b from-transparent to-white dark:to-gray-800" />
            )}
          </div>
        )}

        {!showSkeleton && !isEmpty && (
          <div className="flex flex-col items-center gap-3 mt-4 pt-2">
            <div className="flex flex-wrap justify-center items-center gap-2.5">
              {(shouldShowMore || isStreaming) && (
                <button
                  onClick={() => setIsExpanded(!isExpanded)}
                  className="px-4 py-2 flex items-center justify-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 bg-transparent border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-full transition-colors"
                >
                  <span>{isExpanded ? t('search_show_less') : t('search_show_more')}</span>
                  {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
              )}

              {!isStreaming && response && (
                <button
                  onClick={onFollowUp}
                  className="px-4 py-2 flex items-center justify-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded-full transition-colors shadow-sm"
                >
                  <MessageSquarePlus size={16} className="text-blue-600 dark:text-blue-400" />
                  <span>{t('search_follow_up_title')}</span>
                </button>
              )}
            </div>
            
            {!isStreaming && response && (
              <div className="text-center px-4">
                <span className="text-[13px] text-gray-600 dark:text-gray-500 leading-tight">
                 {t('airesponse_disclaimer')}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {citationPopup.open &&
        currentPopupSource &&
        createPortal(
          <div
            ref={popupRef}
            style={popupStyle}
            className="z-[9999] rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden"
          >
            <div className="flex items-center gap-1.5 px-3 py-2.5 border-b border-gray-100 dark:border-gray-700/60">
              <button
                type="button"
                onClick={() =>
                  setCitationPopup((prev) => ({ ...prev, page: Math.max(0, prev.page - 1) }))
                }
                disabled={citationPopup.page === 0}
                className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-25 disabled:cursor-default transition-colors"
              >
                <ChevronLeft size={15} />
              </button>

              <button
                type="button"
                onClick={() =>
                  setCitationPopup((prev) => ({
                    ...prev,
                    page: Math.min(popupSources.length - 1, prev.page + 1),
                  }))
                }
                disabled={citationPopup.page === popupSources.length - 1}
                className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-25 disabled:cursor-default transition-colors"
              >
                <ChevronRight size={15} />
              </button>

              <span className="text-xs text-gray-400 dark:text-gray-500 tabular-nums ml-0.5">
                {citationPopup.page + 1} / {popupSources.length}
              </span>

              <button
                type="button"
                onClick={closeCitationPopup}
                className="ml-auto p-1.5 rounded-lg text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <X size={13} />
              </button>
            </div>

            <div className="p-3.5">
              <a
                href={currentPopupSource.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-left w-full group block no-underline"
                onClick={(e) => {
                  if (Capacitor.isNativePlatform()) {
                    e.preventDefault();
                    openUrl(currentPopupSource.link);
                  }
                }}
              >
                <p className="text-sm font-semibold text-gray-900 dark:text-white leading-snug mb-1.5 group-hover:underline line-clamp-2">
                  {currentPopupSource.title || getDomain(currentPopupSource.link)}
                </p>

                {currentPopupSource.snippet && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed line-clamp-3 mb-2.5">
                    {currentPopupSource.snippet}
                  </p>
                )}
              </a>

              <div className="flex items-center gap-1.5">
                <FaviconImg
                  src={currentPopupSource.favicon}
                  domain={getDomain(currentPopupSource.link)}
                  size={14}
                />
                <a
                  href={currentPopupSource.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 truncate transition-colors flex items-center gap-1 no-underline"
                  onClick={(e) => {
                    if (Capacitor.isNativePlatform()) {
                      e.preventDefault();
                      openUrl(currentPopupSource.link);
                    }
                  }}
                >
                  {getDomain(currentPopupSource.link)}
                  <ExternalLink size={10} className="flex-shrink-0 opacity-70" />
                </a>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}