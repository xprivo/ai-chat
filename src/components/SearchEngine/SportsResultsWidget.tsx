import React, { useState } from 'react';
import { Trophy, ChevronDown, ChevronUp, ExternalLink, Clock } from 'lucide-react';
import { Capacitor } from '@capacitor/core';

interface Standing {
  pos: number | string;
  participant: string;
  team?: string;
  metric?: string;
  [key: string]: unknown;
}

interface Classification {
  classification_key: string;
  classification_label: string;
  standings: Standing[];
}

export interface SportsResult {
  sport: string;
  event_name: string;
  segment_label: string;
  segment_type: string;
  date_timestamp: number;
  link_to_result: string;
  classifications: Classification[] | null;
}

interface SportsResultsWidgetProps {
  results: SportsResult[];
  openLinksInNewTab: boolean;
  onParticipantSearch?: (query: string) => void;
  t: (key: string) => string;
}

function timeAgo(timestamp: number, t: (key: string) => string): string {
  if (!timestamp) return '';
  const diff = Math.floor(Date.now() / 1000) - timestamp;
  if (diff < 60) return t('sportresult_widget_just_now');
  if (diff < 3600) return t('sportresult_widget_mins_ago').replace('{count}', String(Math.floor(diff / 60)));
  if (diff < 86400) return t('sportresult_widget_hours_ago').replace('{count}', String(Math.floor(diff / 3600)));
  const days = Math.floor(diff / 86400);
  return days === 1 ? t('sportresult_widget_yesterday') : t('sportresult_widget_days_ago').replace('{count}', String(days));
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function positionBg(pos: number | string): string {
  const p = Number(pos);
  if (p === 1) return 'bg-amber-400 text-white';
  if (p === 2) return 'bg-gray-300 dark:bg-gray-500 text-gray-800 dark:text-white';
  if (p === 3) return 'bg-orange-400 text-white';
  return 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400';
}

function formatSegmentLabel(segmentType: string, segmentLabel: string, t: (key: string) => string): string {
  if (!segmentLabel) return '';
  
  if (segmentType === 'stage') {
    const match = segmentLabel.match(/\d+/);
    const num = match ? match[0] : '';
    const translatedStage = t('sportresult_stage');
    
    if (translatedStage && translatedStage !== 'sportresult_stage') {
      return num ? `${translatedStage} ${num}` : translatedStage;
    }
  } else if (segmentType === 'one_day') {
    const translatedOneDay = t('sportresult_one_day');
    if (translatedOneDay && translatedOneDay !== 'sportresult_one_day') {
      return translatedOneDay;
    }
  }

  return segmentLabel;
}

function formatClassificationLabel(classificationKey: string, classificationLabel: string, t: (key: string) => string): string {
  let translationKey = '';
  if (classificationKey === 'gc_result') {
    translationKey = 'sportresult_gc_result';
  } else if (classificationKey === 'stage_result') {
    translationKey = 'sportresult_stage_result';
  }

  if (translationKey) {
    const translated = t(translationKey);
    if (translated && translated !== translationKey) {
      return translated;
    }
  }

  return classificationLabel;
}

function FaviconLink({ url, openLinksInNewTab }: { url: string; openLinksInNewTab: boolean }) {
  const hostname = getHostname(url);
  const [faviconFailed, setFaviconFailed] = useState(false);

  if (!hostname || !url) return null;

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (Capacitor.isNativePlatform()) {
      window.dispatchEvent(new CustomEvent('openInBrowser', {
        detail: { url, title: hostname },
      }));
    } else if (openLinksInNewTab) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = url;
    }
  };

  return (
    <a
      href={url}
      rel="noopener noreferrer"
      className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors group/fav"
      onClick={handleClick}
    >
      {!faviconFailed && (
        <img
          src={`https://degoogled.xprivo.com/${hostname}`}
          alt=""
          className="w-3.5 h-3.5 rounded-sm object-contain flex-shrink-0"
          onError={() => setFaviconFailed(true)}
        />
      )}
      <span className="group-hover/fav:underline">{hostname}</span>
      <ExternalLink size={10} className="opacity-50 group-hover/fav:opacity-100 transition-opacity" />
    </a>
  );
}

interface ParticipantCellProps {
  row: Standing;
  onSearch?: (q: string) => void;
}

function ParticipantCell({ row, onSearch }: ParticipantCellProps) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onSearch?.(row.participant);
      }}
      className="text-left font-medium text-blue-600 dark:text-blue-400 hover:underline text-xs leading-tight cursor-pointer transition-colors"
    >
      {row.participant}
    </button>
  );
}

interface StandingsTableProps {
  standings: Standing[];
  onParticipantSearch?: (q: string) => void;
  t: (key: string) => string;
}

function StandingsTable({ standings, onParticipantSearch, t }: StandingsTableProps) {
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? standings : standings.slice(0, 5);
  const hasMetric = standings.some(s => s.metric);

  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-700/50">
        <table className="w-full text-xs min-w-[200px]">
          <thead>
            <tr className="bg-gray-50 dark:bg-gray-700/50">
              <th className="px-2.5 py-2 text-left text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide w-8">#</th>
              <th className="px-2.5 py-2 text-left text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide">{t('sportresult_widget_name')}</th>
              {hasMetric && (
                <th className="px-2.5 py-2 text-right text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide whitespace-nowrap">{t('sportresult_widget_time_pts')}</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 dark:divide-gray-700/30">
            {rows.map((row, i) => (
              <tr key={i} className="hover:bg-gray-50 dark:hover:bg-gray-700/20 transition-colors">
                <td className="px-2.5 py-2">
                  <span className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold ${positionBg(row.pos)}`}>
                    {row.pos}
                  </span>
                </td>
                <td className="px-2.5 py-2 relative">
                  <ParticipantCell row={row} onSearch={onParticipantSearch} />
                  {row.team && (
                    <div className="text-[10px] text-gray-400 dark:text-gray-500 leading-tight mt-0.5 truncate max-w-[130px]">
                      {row.team}
                    </div>
                  )}
                </td>
                {hasMetric && (
                  <td className="px-2.5 py-2 text-right font-mono text-gray-600 dark:text-gray-300 whitespace-nowrap align-top pt-2.5">
                    {row.metric || '—'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {standings.length > 5 && (
        <button
          onClick={() => setShowAll(s => !s)}
          className="mt-1.5 w-full flex items-center justify-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline py-1"
        >
          {showAll
            ? <><ChevronUp size={12} /> {t('sportresult_widget_show_less')}</>
            : <><ChevronDown size={12} /> {t('sportresult_widget_show_more').replace('{count}', String(standings.length - 5))}</>
          }
        </button>
      )}
    </div>
  );
}

function SportBadge({ sport, t }: { sport: string; t: (key: string) => string }) {
  const s = sport.toLowerCase();
  let cls = 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-gray-600';
  let translationKey = `sport_${s}`;

  if (s === 'f1' || s.includes('formula')) {
    cls = 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 border-red-100 dark:border-red-800/40';
    translationKey = 'sport_f1';
  } else if (s === 'cycling') {
    cls = 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-800/40';
    translationKey = 'sport_cycling';
  } else if (s === 'football' || s === 'soccer') {
    cls = 'bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 border-green-100 dark:border-green-800/40';
    translationKey = 'sport_football';
  } else if (s === 'tennis') {
    cls = 'bg-yellow-50 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400 border-yellow-100 dark:border-yellow-800/40';
    translationKey = 'sport_tennis';
  } else if (s === 'basketball') {
    cls = 'bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 border-orange-100 dark:border-orange-800/40';
    translationKey = 'sport_basketball';
  }

  const translatedText = t(translationKey);
  const displayText = (translatedText && translatedText !== translationKey) ? translatedText : sport;

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${cls} uppercase tracking-wide`}>
      {displayText}
    </span>
  );
}

interface SportsCardProps {
  result: SportsResult;
  openLinksInNewTab: boolean;
  onParticipantSearch?: (q: string) => void;
  t: (key: string) => string;
}

function SportsCard({ result, openLinksInNewTab, onParticipantSearch, t }: SportsCardProps) {
  const classifications = Array.isArray(result.classifications)
    ? result.classifications.filter(c => Array.isArray(c.standings) && c.standings.length > 0 && c.standings.some(s => {
        const p = (s.participant ?? '').toLowerCase().trim();
        return p && p !== 'tbd' && p !== 'n/a';
      }))
    : [];
  const [activeTab, setActiveTab] = useState(0);

  const activeClassification = classifications[activeTab] ?? null;

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm mt-4 mb-2">
      <div className="flex items-start gap-2.5 px-4 pt-3 pb-2.5 border-b border-gray-100 dark:border-gray-700/60">
        <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center flex-shrink-0 mt-0.5">
          <Trophy size={14} className="text-amber-600 dark:text-amber-400" />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-sm font-semibold text-gray-900 dark:text-white leading-tight block">
            {result.event_name}
          </span>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            {result.sport && <SportBadge sport={result.sport} t={t} />}
            {result.segment_label && (
              <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium">
                {formatSegmentLabel(result.segment_type, result.segment_label, t)}
              </span>
            )}
            {result.date_timestamp > 0 && (
              <span className="flex items-center gap-1 text-[10px] text-gray-400 dark:text-gray-500">
                <Clock size={9} />
                {timeAgo(result.date_timestamp, t)}
              </span>
            )}
          </div>
        </div>
      </div>

      {classifications.length > 1 && (
        <div className="flex border-b border-gray-100 dark:border-gray-700/60 overflow-x-auto">
          {classifications.map((cls, i) => (
            <button
              key={cls.classification_key}
              onClick={() => setActiveTab(i)}
              className={`flex-shrink-0 px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === i
                  ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-900/10'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/30'
              }`}
            >
              {formatClassificationLabel(cls.classification_key, cls.classification_label, t)}
            </button>
          ))}
        </div>
      )}

      {activeClassification && (
        <div className="px-3 pb-2 pt-2">
          {classifications.length === 1 && (
            <p className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide mb-1.5">
              {formatClassificationLabel(activeClassification.classification_key, activeClassification.classification_label, t)}
            </p>
          )}
          <StandingsTable standings={activeClassification.standings} onParticipantSearch={onParticipantSearch} t={t} />
        </div>
      )}

      {result.link_to_result && (
        <div className="px-3 pb-3 pt-1 border-t border-gray-50 dark:border-gray-700/40">
          <FaviconLink url={result.link_to_result} openLinksInNewTab={openLinksInNewTab} />
        </div>
      )}
    </div>
  );
}

export function SportsResultsWidget({ results, openLinksInNewTab, onParticipantSearch, t }: SportsResultsWidgetProps) {
  if (!results.length) return null;

  return (
    <>
      {results.map((result, i) => (
        <SportsCard
          key={i}
          result={result}
          openLinksInNewTab={openLinksInNewTab}
          onParticipantSearch={onParticipantSearch}
          t={t}
        />
      ))}
    </>
  );
}