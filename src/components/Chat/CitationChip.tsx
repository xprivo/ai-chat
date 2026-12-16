import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { CitationSource } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';

interface CitationChipProps {
  indices: number[];
  sources: CitationSource[];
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

export function FaviconImg({ src, domain, size = 14 }: { src: string; domain: string; size?: number }) {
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
    window.dispatchEvent(new CustomEvent('openInBrowser', {
      detail: { url, title: '', description: '', favicon: '' },
    }));
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function CitationChip({ indices, sources }: CitationChipProps) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const popupRef = useRef<HTMLDivElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  const [popupStyle, setPopupStyle] = useState<React.CSSProperties>({});

  const validSources = indices
    .map(i => sources.find(s => s.index === i))
    .filter((s): s is CitationSource => !!s);

  const current = validSources[page] ?? validSources[0];
  const firstSource = validSources[0];

  const calculatePopupPosition = useCallback(() => {
    if (!chipRef.current) return;
    const rect = chipRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popupWidth = Math.min(340, vw - 24);
    const popupHeight = 190;

    let left = rect.left + window.scrollX;
    let top = rect.bottom + window.scrollY + 8;

    if (left + popupWidth > vw - 12) {
      left = Math.max(12, vw - popupWidth - 12);
    }
    if (top + popupHeight > vh + window.scrollY - 12) {
      top = rect.top + window.scrollY - popupHeight - 8;
    }

    setPopupStyle({ position: 'absolute', top, left, width: popupWidth });
  }, []);

  useEffect(() => {
    if (!open) return;
    calculatePopupPosition();

    const close = (e: MouseEvent) => {
      if (
        popupRef.current && !popupRef.current.contains(e.target as Node) &&
        chipRef.current && !chipRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const reposition = () => calculatePopupPosition();
    document.addEventListener('mousedown', close);
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [open, calculatePopupPosition]);

  if (!firstSource) return null;

  const domain = getDomain(firstSource.link);
  const extraCount = validSources.length - 1;

  return (
    <><span
  ref={chipRef}
  role="button"
  tabIndex={0}
  onClick={(e) => {
    e.stopPropagation();
    setPage(0);
    setOpen((prev) => !prev);
  }}
  onKeyDown={(e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      setPage(0);
      setOpen((prev) => !prev);
    }
  }}
  className="inline-flex items-center gap-1 px-1.5 m-0 py-1.2 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700/80 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors cursor-pointer select-none align-middle mx-0.5 border border-gray-200 dark:border-gray-600 outline-none"
>
  <FaviconImg src={firstSource.favicon} domain={domain} size={12} />
  <span className="max-w-[120px] truncate">{truncateDomain(domain)}</span>
  {extraCount > 0 && (
    <span className="text-gray-400 dark:text-gray-500 font-normal">
      +{extraCount}
    </span>
  )}
</span>

      {open && current && createPortal(
        <div
          ref={popupRef}
          style={popupStyle}
          className="z-[9999] rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1e1e1e] overflow-hidden"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 px-3 py-2.5 border-b border-gray-100 dark:border-gray-700/60">
            <button
              type="button"
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0}
              className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-25 disabled:cursor-default transition-colors"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() => setPage(p => Math.min(validSources.length - 1, p + 1))}
              disabled={page === validSources.length - 1}
              className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-25 disabled:cursor-default transition-colors"
            >
              <ChevronRight size={15} />
            </button>
            <span className="text-xs text-gray-400 dark:text-gray-500 tabular-nums ml-0.5">
              {page + 1} / {validSources.length}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="ml-auto p-1.5 rounded-lg text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <X size={13} />
            </button>
          </div>

          <div className="p-3.5">
            <a
              href={current.link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-left w-full group block"
              onClick={(e) => {
                if (Capacitor.isNativePlatform()) {
                  e.preventDefault();
                  openUrl(current.link);
                }
              }}
            >
              <p className="text-sm font-semibold text-gray-900 dark:text-white leading-snug mb-1.5 group-hover:underline line-clamp-2">
                {current.title || getDomain(current.link)}
              </p>
              {current.snippet && (
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed line-clamp-3 mb-2.5">
                  {current.snippet}
                </p>
              )}
            </a>
            <div className="flex items-center gap-1.5">
              <FaviconImg src={current.favicon} domain={getDomain(current.link)} size={14} />
              <a
                href={current.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 truncate transition-colors flex items-center gap-1"
                onClick={(e) => {
                  if (Capacitor.isNativePlatform()) {
                    e.preventDefault();
                    openUrl(current.link);
                  }
                }}
              >
                {getDomain(current.link)}
                <ExternalLink size={10} className="flex-shrink-0 opacity-70" />
              </a>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

interface SourcesBarProps {
  sources: CitationSource[];
}

export function SourcesBar({ sources }: SourcesBarProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [popupStyle, setPopupStyle] = useState<React.CSSProperties>({});

  const uniqueSources = sources.filter((s, i, arr) => arr.findIndex(x => x.link === s.link) === i);
  const displayFavicons = uniqueSources.slice(0, 5);
  const current = uniqueSources[page] ?? uniqueSources[0];

  const calculatePopupPosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popupWidth = Math.min(340, vw - 24);
    const popupHeight = 190;

    let left = rect.left + window.scrollX;
    let top = rect.bottom + window.scrollY + 8;

    if (left + popupWidth > vw - 12) {
      left = Math.max(12, vw - popupWidth - 12);
    }
    if (top + popupHeight > vh + window.scrollY - 12) {
      top = rect.top + window.scrollY - popupHeight - 8;
    }

    setPopupStyle({ position: 'absolute', top, left, width: popupWidth });
  }, []);

  useEffect(() => {
    if (!open) return;
    calculatePopupPosition();

    const close = (e: MouseEvent) => {
      if (
        popupRef.current && !popupRef.current.contains(e.target as Node) &&
        triggerRef.current && !triggerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const reposition = () => calculatePopupPosition();
    document.addEventListener('mousedown', close);
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [open, calculatePopupPosition]);

  if (uniqueSources.length === 0) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setPage(0);
          setOpen(prev => !prev);
        }}
        className="inline-flex items-center gap-2 mt-3 px-2.5 py-1.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors border border-gray-200 dark:border-gray-700 select-none"
      >
        <span className="text-gray-500 dark:text-gray-400 font-medium">{t('citationchip_sources')}</span>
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
              <FaviconImg src={src.favicon} domain={getDomain(src.link)} size={13} />
            </span>
          ))}
          {uniqueSources.length > 5 && (
            <span
              className="rounded-full bg-gray-200 dark:bg-gray-600 text-gray-600 dark:text-gray-300 text-[9px] font-bold inline-flex items-center justify-center"
              style={{ width: 18, height: 18, marginLeft: -6, zIndex: 0, position: 'relative' }}
            >
              +{uniqueSources.length - 5}
            </span>
          )}
        </div>
      </button>

      {open && current && createPortal(
        <div
          ref={popupRef}
          style={popupStyle}
          className="z-[9999] rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1e1e1e] overflow-hidden"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 px-3 py-2.5 border-b border-gray-100 dark:border-gray-700/60">
            <button
              type="button"
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0}
              className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-25 disabled:cursor-default transition-colors"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() => setPage(p => Math.min(uniqueSources.length - 1, p + 1))}
              disabled={page === uniqueSources.length - 1}
              className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-25 disabled:cursor-default transition-colors"
            >
              <ChevronRight size={15} />
            </button>
            <span className="text-xs text-gray-400 dark:text-gray-500 tabular-nums ml-0.5">
              {page + 1} / {uniqueSources.length}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="ml-auto p-1.5 rounded-lg text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <X size={13} />
            </button>
          </div>

          <div className="p-3.5">
            <a
              href={current.link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-left w-full group block"
              onClick={(e) => {
                if (Capacitor.isNativePlatform()) {
                  e.preventDefault();
                  openUrl(current.link);
                }
              }}
            >
              <p className="text-sm font-semibold text-gray-900 dark:text-white leading-snug mb-1.5 group-hover:underline line-clamp-2">
                {current.title || getDomain(current.link)}
              </p>
              {current.snippet && (
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed line-clamp-3 mb-2.5">
                  {current.snippet}
                </p>
              )}
            </a>
            <div className="flex items-center gap-1.5">
              <FaviconImg src={current.favicon} domain={getDomain(current.link)} size={14} />
              <a
                href={current.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 truncate transition-colors flex items-center gap-1"
                onClick={(e) => {
                  if (Capacitor.isNativePlatform()) {
                    e.preventDefault();
                    openUrl(current.link);
                  }
                }}
              >
                {getDomain(current.link)}
                <ExternalLink size={10} className="flex-shrink-0 opacity-70" />
              </a>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
