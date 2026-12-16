import React, { useState } from 'react';
import { Newspaper, ChevronDown, ChevronUp, Clock } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from '../../hooks/useTranslation';

export interface NewsArticle {
  title: string;
  description: string;
  link: string;
  date: string;
  date_timestamp: number;
  location: string;
  image: string | null;
}

interface NewsResultsWidgetProps {
  articles: NewsArticle[];
  openLinksInNewTab: boolean;
  onMoreNews?: () => void;
}

function timeAgo(timestamp: number, t: any): string {
  if (!timestamp) return '';
  const diff = Math.floor(Date.now() / 1000) - timestamp;
  if (diff < 60) return t('ainewswidget_time_today');
  if (diff < 3600) return t('ainewswidget_time_today');
  if (diff < 86400) return t('ainewswidget_time_hours_ago', { hours: Math.floor(diff / 3600) });
  return t('ainewswidget_time_days_ago', { days: Math.floor(diff / 86400) });
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function getFaviconUrl(hostname: string): string {
  return `https://degoogled.xprivo.com/${hostname}`;
}

function FaviconDomain({ url }: { url: string }) {
  const hostname = getHostname(url);
  const [faviconFailed, setFaviconFailed] = useState(false);

  if (!hostname) return null;

  return (
    <span className="flex items-center gap-1">
      {!faviconFailed && (
        <img
          src={getFaviconUrl(hostname)}
          alt=""
          className="w-3 h-3 rounded-sm object-contain flex-shrink-0"
          onError={() => setFaviconFailed(true)}
        />
      )}
      <span className="text-[10px] text-gray-400 dark:text-gray-500 truncate max-w-[100px]">{hostname}</span>
    </span>
  );
}

function NewsImage({ src, alt, onFail }: { src: string | null; alt: string; onFail: () => void }) {
  if (!src) return null;

  return (
    <img
      src={src}
      alt={alt}
      className="w-20 h-20 flex-shrink-0 rounded-xl object-cover bg-gray-100 dark:bg-gray-700"
      onError={onFail}
    />
  );
}

function NewsArticleItem({ article, openLinksInNewTab, t }: { article: NewsArticle; openLinksInNewTab: boolean; t: any }) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = article.image && !imageFailed;

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (Capacitor.isNativePlatform()) {
      window.dispatchEvent(new CustomEvent('openInBrowser', {
        detail: { url: article.link, title: article.title, description: article.description },
      }));
    } else if (openLinksInNewTab) {
      window.open(article.link, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = article.link;
    }
  };

  return (
    <a
      href={article.link}
      onClick={handleClick}
      rel="noopener noreferrer"
      className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700/40 transition-colors group"
    >
      {showImage && (
        <NewsImage src={article.image} alt={article.title} onFail={() => setImageFailed(true)} />
      )}

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-1">
          <FaviconDomain url={article.link} />
          {article.date_timestamp > 0 && (
            <span className="flex items-center gap-0.5 text-[10px] text-gray-400 dark:text-gray-500 ml-auto flex-shrink-0">
              <Clock size={9} />
              {timeAgo(article.date_timestamp, t)}
            </span>
          )}
        </div>
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white leading-snug line-clamp-3 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
          {article.title}
        </h4>
        {article.description && (
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-3 leading-relaxed">
            {article.description}
          </p>
        )}
      </div>
    </a>
  );
}

export function NewsResultsWidget({ articles, openLinksInNewTab, onMoreNews }: NewsResultsWidgetProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const visibleArticles = expanded ? articles : articles.slice(0, 2);

  if (!articles.length) return null;

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm mt-4 mb-2">
      <div className="flex items-center gap-2.5 px-4 pt-3 pb-2.5 border-b border-gray-100 dark:border-gray-700/60">
        <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0">
          <Newspaper size={14} className="text-blue-600 dark:text-blue-400" />
        </div>
        <span className="text-sm font-semibold text-gray-900 dark:text-white">{t('ainewswidget_title')}</span>
        <span className="ml-auto text-xs text-gray-400 dark:text-gray-500 font-medium">{t('ainewswidget_articles_count', { count: articles.length })}</span>
      </div>

      <div className="divide-y divide-gray-50 dark:divide-gray-700/40">
        {visibleArticles.map((article, i) => (
          <NewsArticleItem key={i} article={article} openLinksInNewTab={openLinksInNewTab} t={t} />
        ))}
      </div>

      {articles.length > 2 && (
        <button
          onClick={() => setExpanded(e => !e)}
          className="w-full flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 border-t border-gray-100 dark:border-gray-700/60 transition-colors"
        >
          {expanded ? (
            <><ChevronUp size={14} />{t('ainewswidget_show_less')}</>
          ) : (
            <><ChevronDown size={14} />{t('ainewswidget_more_articles', { count: articles.length - 2 })}</>
          )}
        </button>
      )}

      {expanded && onMoreNews && (
        <button
          onClick={onMoreNews}
          className="w-full flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700/40 border-t border-gray-100 dark:border-gray-700/60 transition-colors"
        >
          <Newspaper size={13} />
          {t('ainewswidget_more_news')}
        </button>
      )}
    </div>
  );
}