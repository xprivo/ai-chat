import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Eye } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Language } from '../../types';
import { useReadingScale } from '../../hooks/useLocalStorage';

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  display_url: string;
  hostname: string;
  favicon_url?: string;
  extra_snippets?: string[];
  sitelinks?: Array<{ title: string; url: string; snippet?: string }>;
  og_image?: string;
  filtered?: number;
  is_typesense_news?: boolean;
  date_timestamp?: number;
}

interface SearchResultCardProps {
  result: SearchResult;
  openLinksInNewTab?: boolean;
  language?: Language;
}

const NEWS_DATE_LABELS: Record<Language, {
  today: string;
  day1: string;
  daysAgo: (n: number) => string;
  week1: string;
  weeks2: string;
  older: string;
}> = {
  en: { today: 'Today', day1: '1 day ago', daysAgo: n => `${n} days ago`, week1: '1 week ago', weeks2: '2 weeks ago', older: 'More than 2 weeks ago' },
  fr: { today: "Aujourd'hui", day1: 'Il y a 1 jour', daysAgo: n => `Il y a ${n} jours`, week1: 'Il y a 1 semaine', weeks2: 'Il y a 2 semaines', older: 'Il y a plus de 2 semaines' },
  de: { today: 'Heute', day1: 'Vor 1 Tag', daysAgo: n => `Vor ${n} Tagen`, week1: 'Vor 1 Woche', weeks2: 'Vor 2 Wochen', older: 'Vor mehr als 2 Wochen' },
  es: { today: 'Hoy', day1: 'Hace 1 día', daysAgo: n => `Hace ${n} días`, week1: 'Hace 1 semana', weeks2: 'Hace 2 semanas', older: 'Hace más de 2 semanas' },
  it: { today: 'Oggi', day1: '1 giorno fa', daysAgo: n => `${n} giorni fa`, week1: '1 settimana fa', weeks2: '2 settimane fa', older: 'Più di 2 settimane fa' },
  nl: { today: 'Vandaag', day1: '1 dag geleden', daysAgo: n => `${n} dagen geleden`, week1: '1 week geleden', weeks2: '2 weken geleden', older: 'Meer dan 2 weken geleden' },
  pl: { today: 'Dzisiaj', day1: '1 dzień temu', daysAgo: n => `${n} dni temu`, week1: '1 tydzień temu', weeks2: '2 tygodnie temu', older: 'Ponad 2 tygodnie temu' },
  da: { today: 'I dag', day1: 'For 1 dag siden', daysAgo: n => `For ${n} dage siden`, week1: 'For 1 uge siden', weeks2: 'For 2 uger siden', older: 'Mere end 2 uger siden' },
  pt: { today: 'Hoje', day1: 'Há 1 dia', daysAgo: n => `Há ${n} dias`, week1: 'Há 1 semana', weeks2: 'Há 2 semanas', older: 'Há mais de 2 semanas' },
  bg: { today: 'Днес', day1: 'Преди 1 ден', daysAgo: n => `Преди ${n} дни`, week1: 'Преди 1 седмица', weeks2: 'Преди 2 седмици', older: 'Преди повече от 2 седмици' },
  hr: { today: 'Danas', day1: 'Prije 1 dan', daysAgo: n => `Prije ${n} dana`, week1: 'Prije 1 tjedan', weeks2: 'Prije 2 tjedna', older: 'Prije više od 2 tjedna' },
  cs: { today: 'Dnes', day1: 'Před 1 dnem', daysAgo: n => `Před ${n} dny`, week1: 'Před 1 týdnem', weeks2: 'Před 2 týdny', older: 'Před více než 2 týdny' },
  el: { today: 'Σήμερα', day1: 'Πριν 1 ημέρα', daysAgo: n => `Πριν ${n} ημέρες`, week1: 'Πριν 1 εβδομάδα', weeks2: 'Πριν 2 εβδομάδες', older: 'Πριν από περισσότερες από 2 εβδομάδες' },
  sl: { today: 'Danes', day1: 'Pred 1 dnevom', daysAgo: n => `Pred ${n} dnevi`, week1: 'Pred 1 tednom', weeks2: 'Pred 2 tednoma', older: 'Pred več kot 2 tednoma' },
  sv: { today: 'Idag', day1: 'För 1 dag sedan', daysAgo: n => `För ${n} dagar sedan`, week1: 'För 1 vecka sedan', weeks2: 'För 2 veckor sedan', older: 'Mer än 2 veckor sedan' },
  hi: { today: 'आज', day1: '1 दिन पहले', daysAgo: n => `${n} दिन पहले`, week1: '1 सप्ताह पहले', weeks2: '2 सप्ताह पहले', older: '2 सप्ताह से अधिक पहले' },
};

function getNewsDateLabel(timestamp: number, language: Language): string {
  const labels = NEWS_DATE_LABELS[language] ?? NEWS_DATE_LABELS.en;
  const diffSeconds = Math.floor(Date.now() / 1000) - timestamp;
  const diffDays = Math.floor(diffSeconds / 86400);

  if (diffDays < 1) return labels.today;
  if (diffDays === 1) return labels.day1;
  if (diffDays < 7) return labels.daysAgo(diffDays);
  if (diffDays < 14) return labels.week1;
  if (diffDays < 21) return labels.weeks2;
  return labels.older;
}

export function SearchResultCard({ result, openLinksInNewTab = false, language = 'en' }: SearchResultCardProps) {
  const { readingScale } = useReadingScale();
  const [sitelinksExpanded, setSitelinksExpanded] = useState(false);
  const [ogImageFailed, setOgImageFailed] = useState(false);
  const [imageRevealed, setImageRevealed] = useState(false);

  const getFaviconUrl = () => {
    if (result.favicon_url) return result.favicon_url;
    return `https://degoogled.xprivo.com/${result.hostname}`;
  };

  const handleClick = async (e: React.MouseEvent, url?: string) => {
    e.preventDefault();
    const targetUrl = url || result.url;
    if (Capacitor.isNativePlatform()) {
      window.dispatchEvent(
        new CustomEvent('openInBrowser', {
          detail: {
            url: targetUrl,
            title: result.title,
            description: result.snippet,
            favicon: getFaviconUrl(),
          },
        })
      );
    } else if (openLinksInNewTab) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = targetUrl;
    }
  };

  const getBreadcrumb = () => {
    try {
      const url = new URL(result.url);
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length === 0) return url.hostname;
      return `${url.hostname} > ${parts.slice(0, 2).join(' > ')}`;
    } catch {
      return result.hostname;
    }
  };

  const isFiltered = result.filtered === 1;
  const shouldBlur = isFiltered && !imageRevealed;
  const showOgImage = result.og_image && !ogImageFailed;

  const isTypesenseNews = result.is_typesense_news === true;
  const dateLabel = isTypesenseNews && result.date_timestamp && result.date_timestamp > 0
    ? getNewsDateLabel(result.date_timestamp, language)
    : null;

  const displayTitle = isTypesenseNews
    ? result.title.replace(/^\[newsx\]/, '')
    : result.title;

  return (
    <div className={`group${readingScale !== 1 ? ' reading-content' : ''}`} style={readingScale !== 1 ? { '--reading-scale': readingScale } as React.CSSProperties : undefined}>
      <a
        href={result.url}
        onClick={(e) => handleClick(e)}
        rel="noopener"
        className="block py-3"
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2.5 mb-1">
            <div className="flex-shrink-0 w-7 h-7 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center overflow-hidden shadow-sm">
              <img
                src={getFaviconUrl()}
                alt=""
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-gray-900 dark:text-gray-200 truncate leading-tight">
                {result.hostname}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-500 truncate leading-tight">
                {getBreadcrumb()} 
              </p>
            </div>
          </div>

          <h3 className="text-lg md:text-xl leading-snug font-normal text-blue-700 dark:text-blue-400 group-hover:underline mb-1">
            {displayTitle}
          </h3>

          <div className="flex gap-3 items-start">
            <div className="flex-1 min-w-0">
              <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed line-clamp-4">
                {result.snippet}
              </p>

              {dateLabel && (
                <span className="inline-block mt-1.5 text-[11px] font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-full">
                  {dateLabel}
                </span>
              )}
            </div>

            {showOgImage && (
              <div className="flex-shrink-0 mt-1">
                <div className="relative w-20 h-16 sm:w-24 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-700 border border-gray-100 dark:border-gray-700">
                  <img
                    src={result.og_image}
                    alt=""
                    className={`w-full h-full object-cover transition-all duration-300 ${shouldBlur ? 'blur-lg scale-110' : ''}`}
                    onError={() => setOgImageFailed(true)}
                  />
                  {shouldBlur && (
                    <button
                      onClick={e => { e.preventDefault(); e.stopPropagation(); setImageRevealed(true); }}
                      className="absolute inset-0 flex items-center justify-center bg-black/10"
                      title="Reveal image"
                    >
                      <div className="w-6 h-6 rounded-full bg-white/80 dark:bg-gray-900/80 flex items-center justify-center shadow">
                        <Eye size={12} className="text-gray-700 dark:text-gray-300" />
                      </div>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </a>

      {result.sitelinks && result.sitelinks.length > 0 && (
        <div className="ml-0 mt-1 mb-2">
          <div className="border-t border-gray-100 dark:border-gray-800 pt-2">
            {result.sitelinks.slice(0, sitelinksExpanded ? 6 : 3).map((link, i) => (
              <a
                key={i}
                href={link.url}
                onClick={(e) => handleClick(e, link.url)}
                rel="noopener"
                className="block py-1.5 text-blue-700 dark:text-blue-400 hover:underline text-sm"
              >
                {link.title}
              </a>
            ))}
          </div>
          {result.sitelinks.length > 3 && (
            <button
              onClick={(e) => { e.stopPropagation(); setSitelinksExpanded(!sitelinksExpanded); }}
              className="flex items-center justify-center w-8 h-8 mx-auto mt-1 rounded-full border border-gray-200 dark:border-gray-700 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              {sitelinksExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
