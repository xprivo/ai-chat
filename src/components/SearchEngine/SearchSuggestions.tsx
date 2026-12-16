import React, { useState, useEffect, useRef } from 'react';
import { Search, TrendingUp, MapPin, Globe, Sparkles, Calculator, DollarSign, Sun, Ruler, Utensils, Wine, ShoppingCart, Store, Map } from 'lucide-react';

export interface SuggestionItem {
  term: string;
  display_name: string;
  domain: string | null;
  category: string | null;
  description: string | null;
  content_lang: string | null;
  is_financial: boolean;
  is_trendy?: boolean;
  small_img?: string;
  asset_type?: string;
  price?: string;
  change_24h?: string;
  change_7d?: string;
  mcap?: string;
  change_24h_pts?: string | null;
  change_24h_pct?: string | null;
  change_7d_pts?: string | null;
  change_7d_pct?: string | null;
  entry_type?: string;
  places_id?: string;
  icon?: string;
}

export function isQuickSearchItem(item: SuggestionItem): boolean {
  return item.entry_type === 'quicksearch';
}

export function isShortcutItem(item: SuggestionItem): boolean {
  return item.entry_type === 'shortcut';
}

interface SearchSuggestionsProps {
  suggestions: SuggestionItem[];
  isVisible: boolean;
  onSelect: (term: string, item: SuggestionItem) => void;
  highlightedIndex: number;
  onHighlightChange: (index: number) => void;
  onShowAllBangs?: () => void;
  onShowAllShortcuts?: () => void;
  t: (key: string) => string; 
}

function alreadyHasSign(val?: string): boolean {
  if (!val) return false;
  const trimmed = val.trimStart();
  return trimmed.startsWith('+') || trimmed.startsWith('-');
}

function isPositiveChange(val?: string): boolean | null {
  if (!val) return null;
  const n = parseFloat(val.replace(/[^0-9.\-]/g, ''));
  if (isNaN(n)) return null;
  return n >= 0;
}

function ChangeChip({ label, pct, pts }: { label: string; pct?: string | null; pts?: string | null }) {
  const val = pct || pts;
  if (!val) return null;
  const pos = isPositiveChange(val);
  if (pos === null) return null;
  const colorClass = pos
    ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400'
    : 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400';

  const pctDisplay = pct ? (!alreadyHasSign(pct) && pos ? '+' : '') + pct : null;
  const ptsDisplay = pts ? (!alreadyHasSign(pts) && pos ? '+' : '') + pts : null;

  return (
    <span className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-md leading-none ${colorClass}`}>
      {label}{pctDisplay && <span>{pctDisplay}</span>}{pctDisplay && ptsDisplay && <span className="opacity-60 mx-0.5">/</span>}{ptsDisplay && <span className="opacity-70">{ptsDisplay}</span>}
    </span>
  );
}

function FinancialChips({ item, t }: { item: SuggestionItem; t: (key: string) => string }) {
  return (
    <div className="flex items-center flex-wrap gap-1 mt-1">
      {item.price && (
        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 leading-none">
          {item.price}
        </span>
      )}
      <ChangeChip label={`${t('se_suggestion_24h')} `} pct={item.change_24h_pct ?? item.change_24h} pts={item.change_24h_pts} />
      {item.asset_type !== 'currency' && <ChangeChip label={`${t('se_suggestion_7d')} `} pct={item.change_7d_pct ?? item.change_7d} pts={item.change_7d_pts} />}
      {item.mcap && item.mcap !== 'N/A' && (
        <span className="px-1.5 py-0.5 text-[10px] font-medium rounded-md bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 leading-none">
          {t('se_suggestion_mc')} {item.mcap}
        </span>
      )}
    </div>
  );
}

function WebsiteFavicon({ domain }: { domain: string }) {
  const [failed, setFailed] = useState(false);
  const isLocalAsset = domain.startsWith('/');
  const faviconUrl = isLocalAsset ? domain : `https://degoogled.xprivo.com/${domain.replace(/^https?:\/\//, '').replace(/\/.*$/, '')}`;

  if (failed) {
    return (
      <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center flex-shrink-0">
        <Globe size={14} className="text-gray-400 dark:text-gray-500" />
      </div>
    );
  }

  return (
    <img
      src={faviconUrl}
      alt=""
      className="w-8 h-8 rounded-lg object-contain flex-shrink-0 bg-white dark:bg-gray-700 p-1"
      onError={() => setFailed(true)}
    />
  );
}

function WebsiteSuggestionContent({ item }: { item: SuggestionItem }) {
  const cleanDomain = item.domain?.replace(/^https?:\/\//, '').replace(/\/$/, '') || '';
  return (
    <div className="flex-1 min-w-0">
      <span className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate block leading-tight">
        {item.display_name}
      </span>
      {cleanDomain && (
        <span className="text-[11px] text-blue-500 dark:text-blue-400 truncate block leading-tight font-mono">
          {cleanDomain}
        </span>
      )}
      {item.description && (
        <span className="text-xs text-gray-400 dark:text-gray-500 truncate block leading-tight mt-0.5">
          {item.description}
        </span>
      )}
    </div>
  );
}

function ShortcutIcon({ iconName }: { iconName: string }) {
  const iconMap: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
    Sparkles, Calculator, DollarSign, Sun, Ruler,
  };

  const IconComponent = iconMap[iconName] || Sparkles;

  const getGradient = (icon: string) => {
    switch (icon) {
      case 'Sparkles': return 'from-purple-500 to-pink-600';
      case 'Calculator': return 'from-blue-500 to-cyan-600';
      case 'DollarSign': return 'from-green-500 to-emerald-600';
      case 'Sun': return 'from-orange-500 to-yellow-500';
      case 'Ruler': return 'from-indigo-500 to-blue-600';
      default: return 'from-gray-500 to-gray-600';
    }
  };

  return (
    <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${getGradient(iconName)} flex items-center justify-center flex-shrink-0`}>
      <IconComponent size={14} className="text-white" />
    </div>
  );
}

function SuggestionIcon({ item }: { item: SuggestionItem }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (item.entry_type === 'shortcut' && item.icon) {
    return <ShortcutIcon iconName={item.icon} />;
  }

  if (item.entry_type === 'quicksearch' && item.domain) {
    return <WebsiteFavicon domain={item.domain} />;
  }

  if (item.entry_type === 'website' && item.domain) {
    return <WebsiteFavicon domain={item.domain} />;
  }

  if (item.small_img && !imgFailed) {
    return (
      <img
        src={item.small_img}
        alt=""
        className="w-8 h-8 rounded-lg object-cover flex-shrink-0"
        onError={() => setImgFailed(true)}
      />
    );
  }

  if (item.is_financial && (item.asset_type === 'stock' || item.asset_type === 'crypto') && !imgFailed) {
    return (
      <TickerImage
        term={item.term}
        assetType={item.asset_type}
      />
    );
  }

  if (item.entry_type === 'city') {
    return (
      <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-900/20 flex items-center justify-center flex-shrink-0">
        <MapPin size={14} className="text-sky-600 dark:text-sky-400" />
      </div>
    );
  }

  if (item.entry_type === 'place') {
    if (item.places_id) {
      const category = item.category || '';
      if (category.includes('restaurant')) {
        return (
          <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-900/20 flex items-center justify-center flex-shrink-0">
            <Utensils size={14} className="text-orange-600 dark:text-orange-400" />
          </div>
        );
      }
      if (category === 'bar' || category === 'pub' || category === 'night_club') {
        return (
          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center flex-shrink-0">
            <Map size={14} className="text-blue-600 dark:text-blue-400" />
          </div>
        );
      }
      if (category.includes('supermarket')) {
        return (
          <div className="w-8 h-8 rounded-lg bg-green-50 dark:bg-green-900/20 flex items-center justify-center flex-shrink-0">
            <ShoppingCart size={14} className="text-green-600 dark:text-green-400" />
          </div>
        );
      }
      if (category.includes('store')) {
        return (
          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center flex-shrink-0">
            <Store size={14} className="text-blue-600 dark:text-blue-400" />
          </div>
        );
      }
      return (
        <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center flex-shrink-0">
          <Map size={14} className="text-blue-600 dark:text-blue-400" />
        </div>
      );
    }
    if (item.category === 'Locations') {
      return (
        <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center flex-shrink-0">
          <MapPin size={14} className="text-emerald-600 dark:text-emerald-400" />
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center flex-shrink-0">
        <Map size={14} className="text-blue-600 dark:text-blue-400" />
      </div>
    );
  }

  if (item.category === 'Locations') {
    return (
      <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center flex-shrink-0">
        <MapPin size={14} className="text-emerald-600 dark:text-emerald-400" />
      </div>
    );
  }

  if (item.is_trendy) {
    return (
      <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center flex-shrink-0">
        <TrendingUp size={14} className="text-blue-500 dark:text-blue-400" />
      </div>
    );
  }

  return (
    <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0">
      <Search size={14} className="text-gray-400 dark:text-gray-500" />
    </div>
  );
}

function TickerImage({ term, assetType }: { term: string; assetType?: string }) {
  const [failed, setFailed] = useState(false);
  const imgUrl = assetType === 'crypto'
    ? `https://quickassets.xprivo.com/cryptos/50/${encodeURIComponent(term)}.png`
    : `https://quickassets.xprivo.com/stocks/50/${encodeURIComponent(term)}.png`;

  if (failed) {
    return (
      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0">
        <Search size={14} className="text-gray-400 dark:text-gray-500" />
      </div>
    );
  }

  return (
    <img
      src={imgUrl}
      alt={term}
      className="w-8 h-8 rounded-lg object-cover flex-shrink-0 bg-white dark:bg-gray-700"
      onError={() => setFailed(true)}
    />
  );
}

export function SearchSuggestions({ suggestions, isVisible, onSelect, highlightedIndex, onHighlightChange, onShowAllBangs, onShowAllShortcuts, t}: SearchSuggestionsProps) {
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  
  useEffect(() => {
    if (highlightedIndex >= 0 && itemRefs.current[highlightedIndex]) {
      itemRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex]);

  if (!isVisible || suggestions.length === 0) return null;

  const isQuickSearchList = suggestions.length > 0 && suggestions[0].entry_type === 'quicksearch';
  const isShortcutList = suggestions.length > 0 && suggestions[0].entry_type === 'shortcut';

  return (
    <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-xl z-50 overflow-hidden py-1">
      {suggestions.map((item, index) => (
        <button
          key={index}
          ref={el => { itemRefs.current[index] = el; }}
          onMouseDown={(e) => {
            e.preventDefault();
            const selectTerm = item.entry_type === 'place' && item.display_name ? item.display_name : item.term;
            onSelect(selectTerm, item);
          }}
          onMouseEnter={() => onHighlightChange(index)}
          className={`w-full flex items-center gap-3 px-3 py-2 transition-colors text-left ${
            index === highlightedIndex
              ? 'bg-gray-100 dark:bg-gray-700'
              : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'
          }`}
        >
          <SuggestionIcon item={item} />

          {item.entry_type === 'shortcut' ? (
            <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-800 dark:text-gray-200 leading-tight">
                    {item.display_name}
                  </span>
                  <span className="text-xs font-bold text-gray-500 dark:text-gray-400 font-mono shrink-0">
                    {item.term}
                  </span>
                </div>
                {item.description && (
                  <span className="text-xs text-gray-500 dark:text-gray-400 leading-tight block mt-0.5">
                    {item.description}
                  </span>
                )}
              </div>
            </div>
          ) : item.entry_type === 'quicksearch' ? (
            <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate leading-tight">
                {item.display_name}
              </span>
              <span className="text-sm font-bold text-gray-500 dark:text-gray-400 font-mono shrink-0">
                {item.term}
              </span>
            </div>
          ) : item.entry_type === 'website' ? (
            <WebsiteSuggestionContent item={item} />
          ) : (
            <div className="flex-1 min-w-0">
              <span className="text-sm text-gray-800 dark:text-gray-200 truncate block leading-tight">
                {item.display_name}
              </span>
              {item.is_financial ? (
                <FinancialChips item={item} t={t} />
              ) : item.description && item.category !== 'Search Suggestion' ? (
                <span className="text-xs text-gray-400 dark:text-gray-500 truncate block leading-tight mt-0.5">
                  {item.description}
                </span>
              ) : null}
            </div>
          )}
        </button>
      ))}
      {isShortcutList && (
        <div className="px-3 py-2 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between gap-2">
          <span className="text-xs text-gray-400 dark:text-gray-500">{t('se_suggestion_shortcuts_desc')}</span>
          {onShowAllShortcuts && (
            <button
              onMouseDown={(e) => { e.preventDefault(); onShowAllShortcuts(); }}
              className="text-xs font-semibold text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-300 transition-colors shrink-0"
            >
              {t('se_suggestion_see_all')}
            </button>
          )}
        </div>
      )}
      {isQuickSearchList && (
        <div className="px-3 py-2 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between gap-2">
          <span className="text-xs text-gray-400 dark:text-gray-500">{t('se_suggestion_quicksearch_desc')}</span>
          {onShowAllBangs && (
            <button
              onMouseDown={(e) => { e.preventDefault(); onShowAllBangs(); }}
              className="text-xs font-semibold text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-300 transition-colors shrink-0"
            >
              {t('se_suggestion_see_all')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}