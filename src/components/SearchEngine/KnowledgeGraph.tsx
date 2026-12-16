import React, { useState, useRef, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, ExternalLink, Eye, EyeOff } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from '../../hooks/useTranslation';
import { useReadingScale } from '../../hooks/useLocalStorage';

interface OgData {
  image?: string;
  orig_image?: string;
  title?: string;
  description?: string;
  extract?: string;
  url?: string;
  sitelinks?: string[];
}

interface WikiLangEntry {
  og: OgData;
}

interface OgImageEntry {
  url: string;
  og?: OgData;
  original?: WikiLangEntry;
  [lang: string]: WikiLangEntry | OgData | string | undefined;
}

interface KnowledgeImage {
  image: string;
  title: string;
  description: string;
  favicon: string;
  hostname: string;
  sourceUrl: string;
  filtered?: boolean;
}

interface KnowledgeGraphProps {
  ogImages: OgImageEntry[];
  userLang: string;
  searchResults: Array<{ url: string; title: string; snippet?: string; hostname: string; favicon_url?: string; filtered?: number }>;
  openLinksInNewTab?: boolean;
  fallbackKnowledge?: { title: string; description: string } | null;
}

function decodeHtml(str: string): string {
  if (!str) return str;
  return str
    .replace(/&#0*64;/g, '@')
    .replace(/&#x0*40;/gi, '@')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2022;/gi, '•')
    .replace(/&#8226;/g, '•')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

function isWikiEntry(val: unknown): val is WikiLangEntry {
  return typeof val === 'object' && val !== null && 'og' in val;
}

function getWikiKnowledge(entry: OgImageEntry, userLang: string): { title?: string; description?: string; extract?: string; image?: string; url?: string } | null {
  const langs = Object.keys(entry).filter(k => k !== 'url' && k !== 'og');
  if (!langs.length) return null;

  let preferred: WikiLangEntry | null = null;

  if (userLang && userLang !== 'en') {
    const langEntry = entry[userLang];
    if (isWikiEntry(langEntry)) preferred = langEntry;
  }

  if (!preferred) {
    const orig = entry['original'];
    if (isWikiEntry(orig)) preferred = orig;
  }

  if (!preferred) {
    for (const k of langs) {
      const e = entry[k];
      if (isWikiEntry(e)) { preferred = e; break; }
    }
  }

  if (!preferred) return null;
  const og = preferred.og as { title?: string; description?: string; extract?: string; image?: string; url?: string };
  return {
    title: og.title ? decodeHtml(og.title) : undefined,
    description: og.description ? decodeHtml(og.description) : undefined,
    extract: og.extract ? decodeHtml(og.extract) : undefined,
    image: og.image,
    url: og.url,
  };
}

function extractImagesFromOgData(ogData: OgImageEntry[]): any[] {
  const extracted: any[] = [];
  const seenUrls = new Set<string>();

  for (const entry of ogData) {
    let imgUrl = entry.og?.image;
    let title = entry.og?.title;
    let srcUrl = (entry.og?.url as string) || entry.url;
    
    if (!imgUrl) {
      const langs = Object.keys(entry).filter(k => k !== 'url' && k !== 'og');
      for (const k of langs) {
        const e = entry[k] as any;
        if (e?.og?.image) {
          imgUrl = e.og.image;
          title = e.og.title || title;
          srcUrl = e.og.url || srcUrl;
          break;
        }
      }
    }

    if (imgUrl && !seenUrls.has(imgUrl)) {
      seenUrls.add(imgUrl);
      let hostname = '';
      try { hostname = new URL(srcUrl).hostname; } catch {}
      
      extracted.push({
        title: title ? decodeHtml(title) : '',
        url: srcUrl,
        imageUrl: imgUrl,
        hostname: hostname,
        source: hostname,
        favicon_url: `https://degoogled.xprivo.com/${hostname}`,
      });
    }
  }
  return extracted;
}

function collectImages(
  ogImages: OgImageEntry[],
  searchResults: Array<{ url: string; title: string; snippet?: string; hostname: string; favicon_url?: string; filtered?: number }>
): KnowledgeImage[] {
  const images: KnowledgeImage[] = [];
  const seenImgUrls = new Set<string>();

  const faviconForHostname = (hostname: string, faviconUrl?: string) => {
    if (faviconUrl) return faviconUrl;
    return `https://degoogled.xprivo.com/${hostname}`;
  };

  for (const entry of ogImages) {
    const sr = searchResults.find(r => r.url === entry.url);
    const isFiltered = sr?.filtered === 1;
    const langs = Object.keys(entry).filter(k => k !== 'url' && k !== 'og');

    if (langs.length > 0) {
      for (const k of langs) {
        const e = entry[k];
        if (isWikiEntry(e) && e.og?.image && !seenImgUrls.has(e.og.image)) {
          seenImgUrls.add(e.og.image);
          try {
            const hostname = new URL(entry.url).hostname;
            images.push({
              image: e.og.image,
              title: e.og.title ? decodeHtml(e.og.title) : (sr?.title || ''),
              description: e.og.description ? decodeHtml(e.og.description) : '',
              favicon: faviconForHostname(hostname, sr?.favicon_url),
              hostname,
              sourceUrl: (e.og.url as string) || entry.url,
              filtered: isFiltered,
            });
          } catch { }
        }
      }
    } else if (entry.og?.image && !seenImgUrls.has(entry.og.image)) {
      seenImgUrls.add(entry.og.image);
      try {
        const hostname = new URL(entry.url).hostname;
        images.push({
          image: entry.og.image,
          title: entry.og.title ? decodeHtml(entry.og.title) : (sr?.title || ''),
          description: entry.og.description ? decodeHtml(entry.og.description) : (sr?.snippet ? decodeHtml(sr.snippet) : ''),
          favicon: faviconForHostname(hostname, sr?.favicon_url),
          hostname,
          sourceUrl: entry.url,
          filtered: isFiltered,
        });
      } catch { }
    }
  }

  return images;
}

export function KnowledgeGraph({ ogImages, userLang, searchResults, openLinksInNewTab = false, fallbackKnowledge }: KnowledgeGraphProps) {
  const { t } = useTranslation();
  const { readingScale } = useReadingScale();
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const [extractExpanded, setExtractExpanded] = useState(false);
  const [extractIsClamped, setExtractIsClamped] = useState(false);
  const [sensitiveRevealed, setSensitiveRevealed] = useState(false);
  const sliderRef = useRef<HTMLDivElement>(null);
  const extractRef = useRef<HTMLParagraphElement>(null);
  const isNative = Capacitor.isNativePlatform();

  const wikiEntry = ogImages.find(e => Object.keys(e).some(k => k !== 'url' && k !== 'og' && isWikiEntry(e[k])));
  const realWikiKnowledge = wikiEntry ? getWikiKnowledge(wikiEntry, userLang) : null;

  const allImages = collectImages(ogImages, searchResults);
  const visibleImages = allImages.filter(img => !failedImages.has(img.image));

  const wikiKnowledge = realWikiKnowledge ?? (fallbackKnowledge
    ? { title: fallbackKnowledge.title, description: fallbackKnowledge.description, extract: undefined, image: undefined, url: undefined }
    : null);

  const hasSensitive = visibleImages.some(img => img.filtered);

  useEffect(() => {
    const el = extractRef.current;
    if (!el || extractExpanded) return;
    setExtractIsClamped(el.scrollHeight > el.clientHeight + 1);
  }, [wikiKnowledge?.extract, extractExpanded]);

  const handleImageError = useCallback((imageUrl: string) => {
    setFailedImages(prev => new Set([...prev, imageUrl]));
  }, []);

  const scroll = (dir: 'left' | 'right') => {
    if (!sliderRef.current) return;
    sliderRef.current.scrollBy({ left: dir === 'left' ? -200 : 200, behavior: 'smooth' });
  };

  const openLink = (url: string, title?: string) => {
    if (isNative) {
      window.dispatchEvent(new CustomEvent('openInBrowser', {
        detail: { url, title: title || '', description: '', favicon: '' },
      }));
    } else if (openLinksInNewTab) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = url;
    }
  };

  if (!wikiKnowledge && visibleImages.length === 0) return null;

  const activeImage = activeImageIndex !== null ? visibleImages[activeImageIndex] : null;

  return (
    <>
      <div className={`mt-4 mb-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm${readingScale !== 1 ? ' reading-content' : ''}`} style={readingScale !== 1 ? { '--reading-scale': readingScale } as React.CSSProperties : undefined}>
        {wikiKnowledge && (wikiKnowledge.title || wikiKnowledge.description) && (
          <div className="px-4 pt-4 pb-3">
            {wikiKnowledge.title && (
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white leading-tight">
                {wikiKnowledge.title}
              </h2>
            )}
            {wikiKnowledge.description && (
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                {wikiKnowledge.description}
              </p>
            )}
            {wikiKnowledge.extract && (
              <div className="mt-2">
                <p
                  ref={extractRef}
                  className={`text-sm text-gray-700 dark:text-gray-300 leading-relaxed transition-all duration-200 ${
                    extractExpanded ? '' : 'line-clamp-1'
                  }`}
                >
                  {wikiKnowledge.extract}
                </p>
                {(extractIsClamped || extractExpanded) && (
                  <button
                    onClick={() => setExtractExpanded(!extractExpanded)}
                    className="flex items-center gap-1 mt-1 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 transition-colors"
                  >
                    {extractExpanded ? (
                      <><ChevronUp size={12} /><span>{t('knowledge_less')}</span></>
                    ) : (
                      <><ChevronDown size={12} /><span>{t('knowledge_more')}</span></>
                    )}
                  </button>
                )}
              </div>
            )}
            {wikiKnowledge.url && (
              <a
                href={wikiKnowledge.url}
                onClick={e => { e.preventDefault(); openLink(wikiKnowledge.url!, wikiKnowledge.title); }}
                className="inline-flex items-center gap-1.5 mt-2 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 transition-colors"
              >
                <ExternalLink size={11} className="flex-shrink-0" />
                <span>{t('knowledge_wikipedia')}</span>
              </a>
            )}
          </div>
        )}

        {visibleImages.length > 0 && (
          <div className="relative group/slider">
            <div
              ref={sliderRef}
              className="flex gap-2 overflow-x-auto scrollbar-hide px-4 pb-3"
              style={{ scrollSnapType: 'x mandatory' }}
            >
              {visibleImages.map((img, i) => {
                const shouldBlur = img.filtered && !sensitiveRevealed;
                return (
                  <button
                    key={i}
                    onClick={() => setActiveImageIndex(i)}
                    className="flex-shrink-0 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-700 hover:opacity-90 transition-opacity focus:outline-none focus:ring-2 focus:ring-blue-500 relative"
                    style={{ scrollSnapAlign: 'start', width: '120px', height: '90px' }}
                  >
                    <img
                      src={img.image}
                      alt={img.title}
                      className={`w-full h-full object-cover transition-all duration-300 ${shouldBlur ? 'blur-xl scale-110' : ''}`}
                      onError={() => handleImageError(img.image)}
                    />
                  </button>
                );
              })}
            </div>

            {visibleImages.length > 3 && (
              <>
                <button
                  onClick={() => scroll('left')}
                  className="absolute left-2 top-[45px] -translate-y-1/2 w-7 h-7 min-w-[1.75rem] min-h-[1.75rem] aspect-square flex-shrink-0 bg-white dark:bg-gray-700 shadow-md rounded-full flex items-center justify-center text-gray-600 dark:text-gray-300 opacity-0 group-hover/slider:opacity-100 transition-opacity hover:bg-gray-50 dark:hover:bg-gray-600"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  onClick={() => scroll('right')}
                  className="absolute right-2 top-[45px] -translate-y-1/2 w-7 h-7 min-w-[1.75rem] min-h-[1.75rem] aspect-square flex-shrink-0 bg-white dark:bg-gray-700 shadow-md rounded-full flex items-center justify-center text-gray-600 dark:text-gray-300 opacity-0 group-hover/slider:opacity-100 transition-opacity hover:bg-gray-50 dark:hover:bg-gray-600"
                >
                  <ChevronRight size={14} />
                </button>
              </>
            )}

            {hasSensitive && !sensitiveRevealed && (
              <div className="flex items-center gap-3 px-4 pb-3 pt-1">
                <div className="flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500 flex-1 min-w-0">
                  <EyeOff size={12} className="flex-shrink-0" />
                  <span className="truncate">{t('knowledge_sensitive_warning')}</span>
                </div>
                <button
                  onClick={() => setSensitiveRevealed(true)}
                  className="flex-shrink-0 flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg transition-colors"
                >
                  <Eye size={11} />
                  <span>{t('knowledge_reveal')}</span>
                </button>
              </div>
            )}

            {hasSensitive && sensitiveRevealed && (
              <div className="flex items-center justify-end px-4 pb-3 pt-1">
                <button
                  onClick={() => setSensitiveRevealed(false)}
                  className="flex items-center gap-1 text-xs text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400 transition-colors"
                >
                  <EyeOff size={11} />
                  <span>{t('knowledge_hide_sensitive')}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {activeImage !== null && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm"
          onClick={() => setActiveImageIndex(null)}
        >
          <div
            className="relative max-w-2xl w-[calc(100%-32px)] bg-white dark:bg-gray-900 rounded-2xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <button
              onClick={() => setActiveImageIndex(null)}
              className="absolute top-3 right-3 z-10 w-8 h-8 min-w-[2rem] min-h-[2rem] bg-black/40 hover:bg-black/60 text-white rounded-full flex items-center justify-center transition-colors"
            >
              <X size={16} />
            </button>

            {visibleImages.length > 1 && (
              <>
                <button
                  onClick={() => setActiveImageIndex(i => i !== null ? (i - 1 + visibleImages.length) % visibleImages.length : 0)}
                  className="absolute left-3 top-[calc(50%-40px)] -translate-y-1/2 z-10 w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 bg-black/40 hover:bg-black/60 text-white rounded-full flex items-center justify-center transition-colors"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  onClick={() => setActiveImageIndex(i => i !== null ? (i + 1) % visibleImages.length : 0)}
                  className="absolute right-3 top-[calc(50%-40px)] -translate-y-1/2 z-10 w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 bg-black/40 hover:bg-black/60 text-white rounded-full flex items-center justify-center transition-colors"
                >
                  <ChevronRight size={16} />
                </button>
              </>
            )}

            {(() => {
              const shouldBlur = activeImage.filtered && !sensitiveRevealed;
              return (
                <div className="relative">
                  <img
                    src={activeImage.image}
                    alt={activeImage.title}
                    className={`w-full max-h-[55vh] object-contain bg-gray-100 dark:bg-gray-800 transition-all duration-300 ${shouldBlur ? 'blur-2xl scale-105' : ''}`}
                    onError={() => handleImageError(activeImage.image)}
                  />
                  {shouldBlur && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <button
                        onClick={() => setSensitiveRevealed(true)}
                        className="flex items-center gap-2 px-4 py-2 bg-white/90 dark:bg-gray-900/90 text-gray-800 dark:text-gray-200 text-sm font-medium rounded-xl shadow-lg hover:bg-white dark:hover:bg-gray-900 transition-colors"
                      >
                        <Eye size={15} />
                        <span>{t('knowledge_reveal_image')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            <a
              href={activeImage.sourceUrl}
              onClick={e => { e.preventDefault(); openLink(activeImage.sourceUrl, activeImage.title); }}
              className="block px-4 pt-3 pb-4 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors cursor-pointer group/link"
            >
              <div className="flex items-center gap-2 mb-1.5">
                <img
                  src={activeImage.favicon}
                  alt=""
                  className="w-4 h-4 rounded-sm object-cover border border-gray-200 dark:border-gray-700 flex-shrink-0"
                  onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
                <span className="text-xs text-gray-400 dark:text-gray-500 truncate">{activeImage.hostname}</span>
              </div>

              {activeImage.title && (
                <p className="text-sm font-semibold text-gray-900 dark:text-white leading-snug group-hover/link:text-blue-700 dark:group-hover/link:text-blue-400 transition-colors">
                  {activeImage.title}
                </p>
              )}

              {activeImage.description && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed line-clamp-2">
                  {activeImage.description}
                </p>
              )}

              <div className="flex items-center gap-1.5 mt-2 text-xs font-medium text-blue-600 dark:text-blue-400">
                <ExternalLink size={12} className="flex-shrink-0" />
                <span>{t('knowledge_view_website')}</span>
              </div>
            </a>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}