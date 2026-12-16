import React, { useState } from 'react';
import { Newspaper, ChevronDown, ChevronUp, Clock } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from '../../hooks/useTranslation';

export interface AiNewsItem {
  title: string;
  url: string;
  snippet: string;
  hostname: string;
  favicon_url?: string;
  date: string;
  date_timestamp: number;
  is_typesense_news?: boolean;
} 

interface AINewsWidgetProps {
  items: AiNewsItem[];
  openLinksInNewTab: boolean;
}

const INITIAL_VISIBLE = 3;

function timeAgo(ts: number, t: (key: string, params?: any) => string): string {
  if (!ts) return '';
  const diff = Math.floor(Date.now() / 1000) - ts;
  if (diff < 60) return t('ainewswidget_time_today');
  if (diff < 3600) return t('ainewswidget_time_today');
  if (diff < 86400) return t('ainewswidget_time_hours_ago', { hours: Math.floor(diff / 3600) });
  return t('ainewswidget_time_days_ago', { days: Math.floor(diff / 86400) });
}

function AiNewsItemRow({ item, openLinksInNewTab }: { item: AiNewsItem; openLinksInNewTab: boolean }) {
  const { t } = useTranslation();
  const [faviconFailed, setFaviconFailed] = useState(false);
  const favicon = !faviconFailed ? (item.favicon_url || `https://degoogled.xprivo.com/${item.hostname}`) : null;

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (Capacitor.isNativePlatform()) {
      window.dispatchEvent(new CustomEvent('openInBrowser', {
        detail: { url: item.url, title: item.title, description: item.snippet, favicon: favicon || '' },
      }));
    } else if (openLinksInNewTab) {
      window.open(item.url, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = item.url;
    }
  };

  return (
    <a
      href={item.url}
      onClick={handleClick}
      rel="noopener"
      className="flex items-start gap-2.5 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700/40 transition-colors group"
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-1">
          {favicon && (
            <img
              src={favicon}
              alt=""
              className="w-3 h-3 rounded-sm object-contain flex-shrink-0"
              onError={() => setFaviconFailed(true)}
            />
          )}
          <span className="text-[10px] text-gray-400 dark:text-gray-500 truncate max-w-[120px]">{item.hostname}</span>
          {item.date_timestamp > 0 && (
            <span className="flex items-center gap-0.5 text-[10px] text-gray-400 dark:text-gray-500 ml-auto flex-shrink-0">
              <Clock size={9} />
              {timeAgo(item.date_timestamp, t)}
            </span>
          )}
        </div>
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white leading-snug line-clamp-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
          {item.title}
        </h4>
        {item.snippet && (
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2 leading-relaxed">
            {item.snippet}
          </p>
        )}
      </div>
    </a>
  );
}

export function AINewsWidget({ items, openLinksInNewTab }: AINewsWidgetProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  if (!items.length) return null;

  const visible = expanded ? items : items.slice(0, INITIAL_VISIBLE);
  const hiddenCount = items.length - INITIAL_VISIBLE;

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm mt-4 mb-2">
      <div className="flex items-center gap-2.5 px-4 pt-3 pb-2.5 border-b border-gray-100 dark:border-gray-700/60">
        <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0">
          <Newspaper size={14} className="text-blue-600 dark:text-blue-400" />
        </div>
        <span className="text-sm font-semibold text-gray-900 dark:text-white">{t('ainewswidget_title')}</span>
        <span className="ml-auto text-xs text-gray-400 dark:text-gray-500 font-medium">{t('ainewswidget_articles_count', { count: items.length })}</span>
      </div>

      <div className="divide-y divide-gray-50 dark:divide-gray-700/40">
        {visible.map((item, i) => (
          <AiNewsItemRow key={i} item={item} openLinksInNewTab={openLinksInNewTab} />
        ))}
      </div>

      {items.length > INITIAL_VISIBLE && (
        <button
          onClick={() => setExpanded(e => !e)}
          className="w-full flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 border-t border-gray-100 dark:border-gray-700/60 transition-colors"
        >
          {expanded ? (
            <><ChevronUp size={14} />{t('ainewswidget_show_less')}</>
          ) : (
            <><ChevronDown size={14} />{t('ainewswidget_more_articles', { count: hiddenCount })}</>
          )}
        </button>
      )}
    </div>
  );
}