import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, Settings, Sparkles, SlidersHorizontal, Menu, ArrowUp, MessageSquarePlus, Globe, Loader2, Languages, Newspaper, Sun, Moon, Monitor, Clock, MapPin, Check, Compass, ChevronLeft, ChevronRight, Info, ExternalLink, Keyboard, ZoomIn, SearchSlash, Heart, ArrowBigUpDash, Cloud, CloudOff, HardDrive, Code, UsersRound, UserRound, Lock } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { useTranslation } from '../../hooks/useTranslation';
import { useTheme } from '../../hooks/useTheme';
import { SearchResultCard } from './SearchResultCard';
import { SearchSponsoredCard } from './SearchSponsoredCard';
import { AIResponseBox } from './AIResponseBox';
import { KnowledgeGraph } from './KnowledgeGraph';
import { FollowUpModal } from './FollowUpModal';
import { SearchFilters, TimeFilter } from './SearchFilters';
import { SearchLanding } from './SearchLanding';
import { SearchSkeleton } from './SearchSkeleton';
import { ImageSearchLocked, extractKnowledgeImages } from './ImageSearchLocked';
import { LanguageOverlay, SearchLanguage } from './LanguageOverlay';
import { SourceOverlay, SEARCH_SOURCES, SearchSource } from './SourceOverlay';
import { SearchSuggestions, SuggestionItem } from './SearchSuggestions';
import { FinancialWidget } from './FinancialWidget';
import { CalculatorWidget } from './CalculatorWidget';
import { CurrencyConverterWidget } from './CurrencyConverterWidget';
import { UnitConverterWidget } from './UnitConverterWidget';
import { StopwatchTimerWidget } from './StopwatchTimerWidget';
import { NewsResultsWidget, NewsArticle } from './NewsResultsWidget';
import { AINewsWidget, AiNewsItem } from './AINewsWidget';
import { SportsResultsWidget, SportsResult } from './SportsResultsWidget';
import { FootballGamesWidget } from './FootballGamesWidget';
import { WeatherWidget, WeatherData } from './WeatherWidget';
import { PlaceWidget, PlaceData } from './PlaceWidget';
import { isCalculatorQuery, extractExpressionFromQuery } from '../../utils/calculatorDetector';
import { isCurrencyConverterQuery, parseCurrencyConversionQuery, parseCurrencyPairQuery } from '../../utils/currencyDetector';
import { isUnitConverterQuery, parseUnitConversionQuery, ParsedUnitConversion } from '../../utils/unitConverterDetector';
import { isStopwatchOrTimerQuery, parseTimerDuration, StopwatchMode, ParsedTimerDuration } from '../../utils/stopwatchDetector';
import { getBangSuggestions, parseBangQuery, QuickSearchBang } from '../../utils/quickSearch';
import { getShortcutSuggestions, parseShortcutQuery, Shortcut } from '../../utils/shortcuts';
import { isQuickSearchItem, isShortcutItem } from './SearchSuggestions';
import { QuickSearchModal } from './QuickSearchModal';
import { ShortcutsModal } from './ShortcutsModal';
import { REGIONS, getDefaultMarket } from './regions';
import { SETUP_CONFIG } from '../../config/setup';
import { streamPrivateSearchAnswer, getServiceModel } from '../../utils/privatemodeClient';
import { useGlobalE2ee } from '../../utils/globalE2ee';
import { useTeamPolicy } from '../../utils/teamPolicy';
import { Language } from '../../types';
import { BrowserView } from '../Browser/BrowserView';
import { SearchResultsFooter } from './SearchResultsFooter';
import { SponsoredSection, SponsoredSectionAd } from './SponsoredSection';
import { AIConsentOverlay, useAIConsent } from '../UI/AIConsentOverlay';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { getPricingV2 } from '../../utils/pricingV2';
import { isCloudSyncActive, syncSearchSettings, syncToCloud } from '../../utils/cloudSync';
import { CloudSyncOverlay } from '../UI/CloudSyncOverlay';
import { BetaChip } from '../UI/BetaChip';

interface OgImageEntry {
  url: string;
  og?: Record<string, unknown>;
  [lang: string]: unknown;
}

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  display_url: string;
  hostname: string;
  favicon_url?: string;
  extra_snippets?: string[];
  og_image?: string;
}

interface SponsoredAd {
  id: string;
  sponsored_title: string;
  sponsored_desc_1: string;
  sponsored_desc_2: string;
  sponsored_notice: string;
  save_text: string;
  url: string;
  image: string;
  svg: string;
  advertiser_name: string;
}

interface SearchEngineProps {
  onClose: () => void;
  initialQuery?: string;
  isStandalone?: boolean;
  initialOpenBrowser?: boolean;
  onOpenStorage?: () => void;
  onOpenSettings?: () => void;
  onOpenApiDashboard?: () => void;
  onShowTeamOverlay?: () => void;
}

type SearchMode = 'classic' | 'ai';
type SearchType = 'all' | 'images' | 'videos' | 'news' | 'shopping';

interface TypeCache {
  results: SearchResult[];
  ads: SponsoredAd[];
  offset: number;
  canLoadMore: boolean;
}

interface QueryCache {
  queryId: string;
  types: Partial<Record<SearchType, TypeCache>>;
  aiResponse?: string;
  aiSkipped?: boolean;
  showImagesChip?: boolean;
}

export function SearchEngine({ onClose, initialQuery, isStandalone, initialOpenBrowser, onOpenStorage, onOpenSettings, onOpenApiDashboard, onShowTeamOverlay }: SearchEngineProps) {
  const { t, language, setLanguage } = useTranslation();
  const { theme, setTheme } = useTheme();
  const [query, setQuery] = useState(initialQuery || '');
  const [hasSearched, setHasSearched] = useState(!!initialQuery);
  const [searchMode, setSearchMode] = useState<SearchMode>('classic');
  const [searchType, setSearchType] = useState<SearchType>('all');
  const [searchLanguage, setSearchLanguage] = useState<SearchLanguage>(() => (localStorage.getItem('search_language') as SearchLanguage) || 'auto');
  const [isSearching, setIsSearching] = useState(!!initialQuery);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [sponsoredAds, setSponsoredAds] = useState<SponsoredAd[]>([]);
  const [sectionSponsoredAds, setSectionSponsoredAds] = useState<SponsoredSectionAd[]>([]);
  const [aiResponse, setAiResponse] = useState('');
  const [isAiStreaming, setIsAiStreaming] = useState(false);
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [conversationHistory, setConversationHistory] = useState<Array<{role: string, content: string}>>([]);
  const [currentSearchContext, setCurrentSearchContext] = useState<SearchResult[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('');
  const [selectedRegion, setSelectedRegion] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showBurgerMenu, setShowBurgerMenu] = useState(false);
  const [currentOffset, setCurrentOffset] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [canLoadMore, setCanLoadMore] = useState(false);
  const [showLanguageOverlay, setShowLanguageOverlay] = useState(false);
  const [searchSource, setSearchSource] = useState<SearchSource>('');
  const [showSourceOverlay, setShowSourceOverlay] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [showAutoSuggestions, setShowAutoSuggestions] = useState(() => {
    const stored = localStorage.getItem('search_show_autosuggestions');
    if (stored !== null) return stored !== 'false';
    return SETUP_CONFIG.search_auto_suggest !== false;
  });
  const [financialData, setFinancialData] = useState<SuggestionItem | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [relatedSearches, setRelatedSearches] = useState<string[]>([]);
  const [isLoadingRelated, setIsLoadingRelated] = useState(false);
  const [aiSkippedForCurrentSearch, setAiSkippedForCurrentSearch] = useState(false);
  const [showLanguageChangeOverlay, setShowLanguageChangeOverlay] = useState(false);
  const [hasProKey, setHasProKey] = useState(false);
  const teamPolicy = useTeamPolicy();
  const [teamSearchServerBlocked, setTeamSearchServerBlocked] = useState(false);
  useEffect(() => { if (teamPolicy.searchEngine) setTeamSearchServerBlocked(false); }, [teamPolicy.searchEngine]);
  const searchBlocked = !teamPolicy.searchEngine || teamSearchServerBlocked;
  useEffect(() => { if (!teamPolicy.imageSearch && searchType === 'images') setSearchType('all'); }, [teamPolicy.imageSearch, searchType]);
  const [e2eeSearch, setE2eeSearch] = useState(() => { try { return localStorage.getItem('search_e2ee_ai') === 'true'; } catch { return false; } });
  const [globalE2ee, , e2eeForced] = useGlobalE2ee();
  useEffect(() => {
    if (!globalE2ee) return;
    setE2eeSearch(true);
    try { localStorage.setItem('search_e2ee_ai', 'true'); } catch { }
  }, [globalE2ee]);
  const e2eeActive = (e2eeSearch || e2eeForced) && hasProKey;
  const [searchIsXp, setSearchIsXp] = useState(false);
  useEffect(() => {
    let alive = true;
    getServiceModel('search').then((m) => { if (alive) setSearchIsXp(m?.provider === 'xp_e2ee' && !globalE2ee); }).catch(() => {});
    return () => { alive = false; };
  }, [globalE2ee]);
  const e2eeKey = searchIsXp ? 'search_xp' : 'search_e2ee';
  const [aiPrivate, setAiPrivate] = useState(false);
  const e2eeActiveRef = useRef(false);
  e2eeActiveRef.current = e2eeSearch || e2eeForced;
  const toggleE2ee = () => {
    if (e2eeForced) return;
    if (!hasProKey) { window.dispatchEvent(new CustomEvent('resetAndShowPro')); return; }
    setE2eeSearch(prev => {
      const next = !prev;
      try { localStorage.setItem('search_e2ee_ai', String(next)); } catch { }
      return next;
    });
  };
  const [cloudSyncActive, setCloudSyncActive] = useState(false);
  const [isSyncingManually, setIsSyncingManually] = useState(false);
  const [showCloudSyncOverlay, setShowCloudSyncOverlay] = useState(false);
  const [openLinksInNewTab, setOpenLinksInNewTab] = useState(() => localStorage.getItem('search_open_links_new_tab') === 'true');
  const [showResultImages, setShowResultImages] = useState(() => localStorage.getItem('search_show_result_images') !== 'false');
  
  const [isTopInputFocused, setIsTopInputFocused] = useState(false);
  const [ogImages, setOgImages] = useState<OgImageEntry[]>([]);
  const [suggestionKnowledge, setSuggestionKnowledge] = useState<{ title: string; description: string } | null>(null);
  const [suggestionHighlight, setSuggestionHighlight] = useState(-1);
  const [showQuickSearchModal, setShowQuickSearchModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  const [showCalculator, setShowCalculator] = useState(false);
  const [calculatorExpression, setCalculatorExpression] = useState('');
  const [showCurrencyConverter, setShowCurrencyConverter] = useState(false);
  const [converterFromAmount, setConverterFromAmount] = useState<number | null>(null);
  const [converterFromCurrency, setConverterFromCurrency] = useState<string | null>(null);

  const [showUnitConverter, setShowUnitConverter] = useState(false);
  const [unitConversion, setUnitConversion] = useState<ParsedUnitConversion | null>(null);

  const [showStopwatch, setShowStopwatch] = useState(false);
  const [stopwatchMode, setStopwatchMode] = useState<StopwatchMode>('stopwatch');
  const [timerDuration, setTimerDuration] = useState<ParsedTimerDuration | null>(null);

  const [newsResults, setNewsResults] = useState<NewsArticle[]>([]);
  const [aiNewsResults, setAiNewsResults] = useState<AiNewsItem[]>([]);
  const [sportsResults, setSportsResults] = useState<SportsResult[]>([]);
  const [footballGames, setFootballGames] = useState<any[]>([]);
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [placeData, setPlaceData] = useState<PlaceData | null>(null);
  const [includeNews, setIncludeNews] = useState(() => localStorage.getItem('search_include_news') !== 'false');
  const [includeSports, setIncludeSports] = useState(() => localStorage.getItem('search_include_sports') !== 'false');
  const [showPlaces, setShowPlaces] = useState(() => localStorage.getItem('search_show_places') !== 'false');
  const [showQueryInUrl, setShowQueryInUrl] = useState(() => localStorage.getItem('search_show_query_in_url') !== 'false');

  const [showBrowser, setShowBrowser] = useState(initialOpenBrowser ?? false);
  const [browserInitialUrl, setBrowserInitialUrl] = useState('');
  const [browserInitialTitle, setBrowserInitialTitle] = useState('');
  const [browserInitialDescription, setBrowserInitialDescription] = useState('');
  const [browserInitialFavicon, setBrowserInitialFavicon] = useState('');
  const [browserGhostMode, setBrowserGhostMode] = useState(false);

  const isNative = Capacitor.isNativePlatform();
  const [defaultSearchAdded, setDefaultSearchAdded] = useState(false);

  const [showImagesChip, setShowImagesChip] = useState(false);
  const [maxImageLoads, setMaxImageLoads] = useState(3);
  const [imageLocked, setImageLocked] = useState<null | 'pro_only' | 'high_demand'>(null);
  const [freeImageSearchAllowed, setFreeImageSearchAllowed] = useState(true);
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);
  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(new Set());
  const [imageAds, setImageAds] = useState<any[]>([]);

  const {
    showConsentOverlay: showAIConsentOverlay,
    requestConsent: requestAIConsent,
    handleAccept: handleAIConsentAccept,
    handleDecline: handleAIConsentDecline,
  } = useAIConsent();

  const inputRef = useRef<HTMLInputElement>(null);
  const topInputRef = useRef<HTMLInputElement>(null);
  const topSearchBarRef = useRef<HTMLDivElement>(null);
  const resultsScrollRef = useRef<HTMLDivElement>(null);
  const savedScrollTopRef = useRef<number>(0);

  const abortControllerRef = useRef<AbortController | null>(null);
  const loadMoreAbortControllerRef = useRef<AbortController | null>(null);
  
  const infoSectionRef = useRef<HTMLDivElement>(null);
  const burgerMenuRef = useRef<HTMLDivElement>(null);
  const cacheRef = useRef<QueryCache | null>(null);
  const forwardSnapRef = useRef<{ query: string; searchType: SearchType; searchMode: SearchMode; cache: QueryCache | null } | null>(null);
  const restoringFromHistoryRef = useRef(false);
  const [pendingRestoreQuery, setPendingRestoreQuery] = useState<string | null>(null);
  const liveSearchStateRef = useRef<any>(null);
  const handleSearchRef = useRef<(q?: string) => Promise<void>>(async () => {});
  const suggestTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const suggestionCacheRef = useRef<{ query: string; items: SuggestionItem[] } | null>(null);
  const suggestionBaseQueryRef = useRef<string>('');
  const searchSubmittedRef = useRef<boolean>(false);
  const keyboardVisibleRef = useRef<boolean>(false);
  const blurFromKeyboardDismissRef = useRef<boolean>(false);

  const touchStartXRef = useRef<number | null>(null);
  const currentPlacesIdRef = useRef<string>('');

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!hasSearched) return;
    if (e.touches[0].clientX < 40) {
      touchStartXRef.current = e.touches[0].clientX;
    } else {
      touchStartXRef.current = null;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || !hasSearched) return;

    const touchEndX = e.changedTouches[0].clientX;
    const distance = touchEndX - touchStartXRef.current;

    if (distance > 80) {
      handleNewSearch();
    }

    touchStartXRef.current = null;
  };

  const filtersRef = useRef({
    searchSource, timeFilter, selectedRegion, searchLanguage, searchType, searchMode, language, showResultImages, includeNews, includeSports, showPlaces
  });
  filtersRef.current = {
    searchSource, timeFilter, selectedRegion, searchLanguage, searchType, searchMode, language, showResultImages, includeNews, includeSports, showPlaces
  };

  const getEffectiveLang = useCallback((): string => {
    return searchLanguage === 'auto' ? language : searchLanguage;
  }, [searchLanguage, language]);

  const abortSearch = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (loadMoreAbortControllerRef.current) {
      loadMoreAbortControllerRef.current.abort();
      loadMoreAbortControllerRef.current = null;
    }
    if (suggestAbortRef.current) {
      suggestAbortRef.current.abort();
      suggestAbortRef.current = null;
    }
    setIsSearching(false);
    setIsAiStreaming(false);
    setIsLoadingMore(false);
    setIsLoadingRelated(false);
  }, []);

  const fuzzyMatchesSuggestion = useCallback((query: string, item: SuggestionItem): boolean => {
    const normalize = (s: string) => s.toLowerCase().replace(/[.\-_]/g, ' ').replace(/\s+/g, ' ').trim();
    const q = normalize(query);
    const term = normalize(item.term);
    const displayName = normalize(item.display_name);

    if (term.startsWith(q) || displayName.startsWith(q)) return true;
    if (term.includes(q) || displayName.includes(q)) return true;

    const levenshtein = (a: string, b: string): number => {
      if (Math.abs(a.length - b.length) > 2) return 99;
      const dp: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
        Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
      );
      for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
          dp[i][j] = a[i - 1] === b[j - 1]
            ? dp[i - 1][j - 1]
            : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
        }
      }
      return dp[a.length][b.length];
    };

    const prefixLen = Math.min(q.length, term.length, displayName.length);
    const termPrefix = term.slice(0, prefixLen);
    const namePrefix = displayName.slice(0, prefixLen);
    return levenshtein(q, termPrefix) <= 1 || levenshtein(q, namePrefix) <= 1;
  }, []);

  const fetchCitySuggestions = useCallback(async (cityQuery: string) => {
    if (cityQuery.length < 1) { setSuggestions([]); setShowSuggestions(false); return; }

    const abortController = new AbortController();
    if (suggestAbortRef.current) suggestAbortRef.current.abort();
    suggestAbortRef.current = abortController;

    try {
      const lang    = getEffectiveLang();
      const baseUrl = SETUP_CONFIG.defaultProvider.url.replace('/chat/completions', '/searchengine/suggestions');
      const params  = new URLSearchParams({ q: cityQuery, lang, stype: 'meteo' });
      const response = await fetch(`${baseUrl}?${params.toString()}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        signal: abortController.signal,
      });

      if (abortController.signal.aborted) return;
      if (!response.ok) { setSuggestions([]); setShowSuggestions(false); return; }

      const data: SuggestionItem[] = await response.json();
      if (abortController.signal.aborted) return;

      if (Array.isArray(data) && data.length > 0) {
        setSuggestions(data);
        if (!searchSubmittedRef.current) setShowSuggestions(true);
        setSuggestionHighlight(-1);
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
    } catch {
    }
  }, [getEffectiveLang]);

  const fetchSuggestions = useCallback(async (q: string, allowEmpty = false) => {
    if (!showAutoSuggestions) return;
    if (!allowEmpty && q.length < 1) { setSuggestions([]); return; }

    const abortController = new AbortController();
    const currentAbortController = abortController;

    if (suggestAbortRef.current) {
      suggestAbortRef.current.abort();
    }
    suggestAbortRef.current = abortController;

    try {
      const lang    = getEffectiveLang();
      const baseUrl = SETUP_CONFIG.defaultProvider.url.replace('/chat/completions', '/searchengine/suggestions');
      const params  = new URLSearchParams({ q, lang, 'Accept-Encoding': 'gzip, deflate, br' });
      const response = await fetch(`${baseUrl}?${params.toString()}`, {
        method: 'GET',
        headers: { 'Accept-Encoding': 'gzip, deflate, br, zstd', 'Accept': 'application/json' },
        signal: currentAbortController.signal,
      });

      if (currentAbortController.signal.aborted) return;

      if (!response.ok) { setSuggestions([]); return; }
      const data: SuggestionItem[] = await response.json();

      if (currentAbortController.signal.aborted) return;

      if (Array.isArray(data) && data.length > 0) {
        if (data.length < 5) {
          const firstBestString = data[0].term || data[0].display_name || '';
          const firstWord = firstBestString.trim().split(/\s+/)[0];
          
          if (firstWord && !data.some(item => item.term === firstWord || item.display_name === firstWord)) {
            data.unshift({
              term: firstWord,
              display_name: firstWord,
              domain: null,
              category: 'Search Suggestion',
              description: null,
              content_lang: data[0].content_lang || null,
              is_financial: false,
              entry_type: 'suggestion',
              places_id: null
            } as unknown as SuggestionItem);
          }
        }
        
        suggestionCacheRef.current = { query: q, items: data };
        setSuggestions(data);
        if (!searchSubmittedRef.current) setShowSuggestions(true);
        setSuggestionHighlight(-1);
      } else {
        const cached = suggestionCacheRef.current;
        const fallback = cached
          ? cached.items.filter(item => fuzzyMatchesSuggestion(q, item))
          : [];

        if (fallback.length > 0) {
          setSuggestions(fallback);
          if (!searchSubmittedRef.current) setShowSuggestions(true);
          setSuggestionHighlight(-1);
        } else {
          setSuggestions([]);
          setShowSuggestions(false);
          setSuggestionHighlight(-1);
        }
      }
    } catch (err) {
      if (currentAbortController.signal.aborted) return;
    }
  }, [getEffectiveLang, showAutoSuggestions, fuzzyMatchesSuggestion]);

  const handleQueryChange = useCallback((newValue: string) => {
    searchSubmittedRef.current = false;
    setQuery(newValue);
    suggestionBaseQueryRef.current = newValue;
    setSuggestionHighlight(-1);

    if (suggestTimeoutRef.current) clearTimeout(suggestTimeoutRef.current);
    const trimmed = newValue.trim();

    if (trimmed.startsWith('!') && !trimmed.includes(' ')) {
      if (suggestAbortRef.current) suggestAbortRef.current.abort();
      const bangMatches = getBangSuggestions(trimmed);
      if (bangMatches.length > 0) {
        const items = bangMatches.map(b => ({
          term: b.bang,
          display_name: b.name,
          domain: b.favicon,
          category: 'QuickSearch',
          description: b.bang,
          content_lang: null,
          is_financial: false,
          entry_type: 'quicksearch',
          places_id: null,
        }));
        setSuggestions(items);
        setShowSuggestions(true);
        setSuggestionHighlight(-1);
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
      return;
    }

    if (trimmed.startsWith('/') && !trimmed.includes(' ')) {
      if (suggestAbortRef.current) suggestAbortRef.current.abort();
      
      const shortcutMatches = getShortcutSuggestions(trimmed, t); 
      
      if (shortcutMatches.length > 0) {
        const items = shortcutMatches.map(s => ({
          term: s.shortcut,
          display_name: t(s.nameKey),
          domain: null,
          category: t(s.categoryKey),
          description: t(s.descriptionKey),
          content_lang: null,
          is_financial: false,
          entry_type: 'shortcut',
          places_id: null,
          icon: s.icon,
        }));
        setSuggestions(items);
        setShowSuggestions(true);
        setSuggestionHighlight(-1);
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
      return;
    }

    if (trimmed.startsWith('!ai ')) {
      const aiQuery = trimmed.slice(4).trim();
      if (aiQuery.length >= 1) {
        suggestTimeoutRef.current = setTimeout(() => {
          fetchSuggestions(aiQuery);
        }, 150);
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
      return;
    }

    if (trimmed.startsWith('!') && trimmed.includes(' ')) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    if (trimmed.startsWith('/ai ')) {
      const aiQuery = trimmed.slice(4).trim();
      if (aiQuery.length >= 1) {
        suggestTimeoutRef.current = setTimeout(() => {
          fetchSuggestions(aiQuery);
        }, 150);
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
      return;
    }

    if (trimmed.startsWith('/m ')) {
      const cityQuery = trimmed.slice(3).trim();
      if (cityQuery.length >= 1) {
        suggestTimeoutRef.current = setTimeout(() => {
          fetchCitySuggestions(cityQuery);
        }, 150);
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
      return;
    }

    if (trimmed.startsWith('/') && trimmed.includes(' ')) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    if (trimmed.length >= 1) {
      suggestTimeoutRef.current = setTimeout(() => {
        fetchSuggestions(trimmed);
      }, 150);
    } else {
      suggestionCacheRef.current = null;
      setSuggestions([]);
      setShowSuggestions(false);
    }
  }, [fetchSuggestions, fetchCitySuggestions]);

  const handleNewSearch = useCallback(() => {
    abortSearch();
    setQuery('');
    setHasSearched(false);
    document.title = 'xPrivo Search';
    setSearchResults([]);
    setSponsoredAds([]);
    setImageAds([]);
    setRelatedSearches([]);
    setIsLoadingRelated(false);
    setAiResponse('');
    setConversationHistory([]);
    setSearchType('all');
    setSearchSource('');
    setCurrentOffset(0);
    setCanLoadMore(false);
    setOgImages([]);
    setSuggestions([]);
    setShowSuggestions(false);
    setFinancialData(null);
    setSuggestionKnowledge(null);
    setShowCalculator(false);
    setCalculatorExpression('');
    setShowCurrencyConverter(false);
    setConverterFromAmount(null);
    setConverterFromCurrency(null);
    setShowImagesChip(false);
    setNewsResults([]);
    setAiNewsResults([]);
    setSportsResults([]);
    setWeatherData(null);
    setPlaceData(null);
    currentPlacesIdRef.current = '';
    cacheRef.current = null;
    setBrowserGhostMode(false);
    if (isStandalone) {
      const url = new URL(window.location.href);
      url.searchParams.delete('q');
      window.history.replaceState({}, '', url.toString());
    }
    setTimeout(() => inputRef.current?.focus(), 100);
  }, [abortSearch, isStandalone]);

  const handleBackInteraction = useCallback(() => {
    if (isTopInputFocused) {
      setIsTopInputFocused(false);
      topInputRef.current?.blur();
      inputRef.current?.blur();
    } else {
      handleNewSearch();
    }
  }, [isTopInputFocused, handleNewSearch]);

  const handleSuggestionSelect = useCallback((suggestion: string) => {
    abortSearch();
    setQuery(suggestion);
    setSuggestions([]);
    setShowSuggestions(false);
  }, [abortSearch]); 

  useEffect(() => {
    const handleResetAndShowPro = () => {
        handleNewSearch();
        setTimeout(() => {
            window.dispatchEvent(new CustomEvent('showProOverlay'));
        }, 100);
    };

    window.addEventListener('resetAndShowPro', handleResetAndShowPro);
    return () => window.removeEventListener('resetAndShowPro', handleResetAndShowPro);
  }, [handleNewSearch]);

  useEffect(() => {
    if (inputRef.current && !hasSearched && !showBrowser) {
      inputRef.current.focus();
    }
  }, [hasSearched, showBrowser]);

  const getMarketCode = useCallback((): string => {
    if (selectedRegion) {
      const region = REGIONS.find(r => r.code === selectedRegion);
      if (region) return region.market;
    }
    return getDefaultMarket(language);
  }, [selectedRegion, language]);

  const getRegionParam = useCallback((): string => {
    if (!selectedRegion) return '';
    const region = REGIONS.find(r => r.code === selectedRegion);
    return region ? region.code : '';
  }, [selectedRegion]);

  const buildQueryId = (q: string): string => {
    const f = filtersRef.current;
    return `${q}|${f.timeFilter}|${f.selectedRegion}|${f.searchSource}`;
  };

  const saveToCacheForType = useCallback((type: SearchType, results: SearchResult[], ads: SponsoredAd[], offset: number, loadMore: boolean, aiData?: { response: string, skipped: boolean }, returnedShowImagesChip?: boolean) => {
    if (!cacheRef.current) return;
    cacheRef.current.types[type] = {
      results,
      ads,
      offset,
      canLoadMore: loadMore,
    };
    if (type === 'all' && aiData) {
        cacheRef.current.aiResponse = aiData.response;
        cacheRef.current.aiSkipped = aiData.skipped;
    }
    if (returnedShowImagesChip !== undefined) {
        cacheRef.current.showImagesChip = returnedShowImagesChip;
    }
  }, []);

  const fetchRelated = async (q: string, signal: AbortSignal): Promise<void> => {
    setIsLoadingRelated(true);
    try {
      const proKey = await capacitorStorage.getItem('pro_key');
      const authToken = proKey || 'API_KEY_XPRIVO';
      const f = filtersRef.current;
      const effectiveLang = f.searchLanguage === 'auto' ? f.language : f.searchLanguage;

      const response = await fetch(`${SETUP_CONFIG.defaultProvider.url.replace('/chat/completions', '/searchengine/related')}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`,
          'X-Lang-Chat': effectiveLang
        },
        body: JSON.stringify({
          query: q,
          user_lang: f.language,
          search_type: f.searchType,
          time_filter: f.timeFilter,
          region: f.selectedRegion ? (REGIONS.find(r => r.code === f.selectedRegion)?.code || '') : '',
          source: f.searchSource,
        }),
        signal
      });

      if (!response.ok) {
        setIsLoadingRelated(false);
        return;
      }

      const data = await response.json();
      if (data.related && Array.isArray(data.related) && data.related.length > 0) {
        setRelatedSearches(data.related);
      }
    } catch {
    }
    setIsLoadingRelated(false);
  };

  const SEARCH_RETRY_DELAYS_S = [2];

  const fetchResults = async (q: string, type: SearchType, mode: SearchMode, offset: number, signal: AbortSignal, shortcut?: string | null): Promise<{ results: SearchResult[]; ads: SponsoredAd[], showImagesChip: boolean, maxImageLoads: number } | null> => {
    const attemptFetch = async (): Promise<{ results: SearchResult[]; ads: SponsoredAd[], showImagesChip: boolean, maxImageLoads: number } | null> => {
    const proKey = await capacitorStorage.getItem('pro_key');
    if (type === 'images' && offset === 0) {
      setImageLocked(null);
      if (!proKey && !freeImageSearchAllowed) { setImageLocked('pro_only'); return null; }
    }
    const authToken = proKey || 'API_KEY_XPRIVO';
    const f = filtersRef.current;
    const effectiveLang = f.searchLanguage === 'auto' ? f.language : f.searchLanguage;
    const regionCode = f.selectedRegion ? (REGIONS.find(r => r.code === f.selectedRegion)?.code || '') : '';
    const marketCode = f.selectedRegion
      ? (REGIONS.find(r => r.code === f.selectedRegion)?.market || getDefaultMarket(f.language))
      : getDefaultMarket(f.language);

    const privateAi = mode === 'ai' && type === 'all' && offset === 0 && !!proKey && e2eeActiveRef.current;
    const response = await fetch(`${SETUP_CONFIG.defaultProvider.url.replace('/chat/completions', '/searchengine/completions')}`, { 
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
        'X-Lang-Chat': effectiveLang
      },
      body: JSON.stringify({
        query: q,
        mode,
        market: marketCode,
        stream: true,
        search_type: type,
        time_filter: f.timeFilter,
        region: regionCode,
        user_lang: f.language,
        forced_language: f.searchLanguage === 'auto' ? '' : f.searchLanguage,
        offset,
        source: f.searchSource,
        show_images: f.showResultImages,
        include_news: f.includeNews,
        include_sports: f.includeSports,
        show_places: f.showPlaces,
        places_id: currentPlacesIdRef.current,
        shortcut: shortcut || undefined,
        private_mode: privateAi || undefined,
      }),
      signal
    });

    if (!response.ok) {
      if (response.status >= 500) {
        throw Object.assign(new Error('server_error'), { status: response.status, retriable: true });
      }
      const errorData = await response.json().catch(() => ({}));
      handleSearchError(errorData);
      return null;
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('No response body');

    const decoder = new TextDecoder();
    let buffer = '';
    let resultsReceived = false;
    let fetchedResults: SearchResult[] = [];
    let fetchedAds: SponsoredAd[] = [];
    let fetchedShowImagesChip = showImagesChip;
    let fetchedMaxImageLoads = maxImageLoads;

    if (mode === 'ai') {
      setIsAiStreaming(true);
      setAiPrivate(privateAi);
    }
    let pmAnswer: { system_prompt: string; chain?: string } | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine || trimmedLine.startsWith(':')) continue;

        if (trimmedLine === 'data: [DONE]') {
          if (!privateAi) setIsAiStreaming(false);
          continue;
        }

        if (trimmedLine.startsWith('data: ')) {
          try {
            const parsed = JSON.parse(trimmedLine.slice(6));

            if (parsed.config && typeof parsed.config.free_image_search === 'boolean') setFreeImageSearchAllowed(parsed.config.free_image_search);
            if (parsed.image_locked && (parsed.image_locked.reason === 'pro_only' || parsed.image_locked.reason === 'high_demand')) {
              setImageLocked(parsed.image_locked.reason);
              setIsSearching(false);
            }

            if (parsed.config && parsed.config.show_images_chip !== undefined) {
              fetchedShowImagesChip = parsed.config.show_images_chip;
              setShowImagesChip(fetchedShowImagesChip);
              if (typeof parsed.config.max_image_loads === 'number') {
                fetchedMaxImageLoads = parsed.config.max_image_loads;
                setMaxImageLoads(fetchedMaxImageLoads);
              }
            }

            if (parsed.results && !resultsReceived) {
              fetchedResults = parsed.results;
              resultsReceived = true;
              if (offset > 0) {
                setSearchResults(prev => [...prev, ...parsed.results]);
              } else {
                setSearchResults(parsed.results);
              }

              if (parsed.results.length > 0) {
                const canMore = type !== 'images' || (fetchedMaxImageLoads > 1 && offset < (fetchedMaxImageLoads - 1) * 10);
                setCanLoadMore(canMore);
              }

              setIsSearching(false);
            }

            if (parsed.sponsored_ads && Array.isArray(parsed.sponsored_ads)) {
              fetchedAds = parsed.sponsored_ads;
              if (offset > 0) {
                setSponsoredAds(prev => prev.length > 0 ? prev : parsed.sponsored_ads);
              } else {
                setSponsoredAds(parsed.sponsored_ads);
              }
            }

            if (parsed.image_ads && Array.isArray(parsed.image_ads) && offset === 0) {
              setImageAds(parsed.image_ads);
            }

            if (parsed.og_images && Array.isArray(parsed.og_images) && offset === 0) {
              const ogData: OgImageEntry[] = parsed.og_images;
              setOgImages(ogData);

              const ogMap = new Map<string, string>();
              for (const entry of ogData) {
                const ogEntry = entry as OgImageEntry;
                const ogObj = ogEntry.og as Record<string, unknown> | undefined;
                if (ogObj?.image && typeof ogObj.image === 'string') {
                  ogMap.set(ogEntry.url, ogObj.image);
                }
              }

              if (ogMap.size > 0) {
                setSearchResults(prev => prev.map(r => {
                  const img = ogMap.get(r.url);
                  return img ? { ...r, og_image: img } : r;
                }));
                fetchedResults = fetchedResults.map(r => {
                  const img = ogMap.get(r.url);
                  return img ? { ...r, og_image: img } : r;
                });
              }
            }

            if (parsed.ai_news_results && Array.isArray(parsed.ai_news_results) && offset === 0) {
              setAiNewsResults(parsed.ai_news_results);
            }

            if (parsed.news_results && Array.isArray(parsed.news_results) && offset === 0) {
              setNewsResults(parsed.news_results);
            }

            if (parsed.sports_results && Array.isArray(parsed.sports_results) && offset === 0) {
              if (searchMode === 'ai') {
                setSportsResults(parsed.sports_results);
              } else {
                const qWords = q.toLowerCase().split(/\s+/).filter(w => w.length > 2);
                const relevantSports = parsed.sports_results.filter((sr: SportsResult) => {
                  const haystack = [sr.event_name, sr.sport, sr.segment_label,
                    ...(sr.classifications?.flatMap(c => c.standings.map(s => s.participant || s.team || '')) ?? [])
                  ].join(' ').toLowerCase();
                  return qWords.some(w => haystack.includes(w));
                });
                setSportsResults(relevantSports);
              }
            }

            if (parsed.football_games && Array.isArray(parsed.football_games) && offset === 0) {
              if (searchMode === 'ai') {
                setFootballGames(parsed.football_games);
              } else {
                const qWords = q.toLowerCase().split(/\s+/).filter(w => w.length > 1);
                const relevantGames = parsed.football_games.filter((g: any) => {
                  const haystack = [g.team_1_name, g.team_2_name, g.league_name, g.league_location]
                    .filter(Boolean).join(' ').toLowerCase();
                  return qWords.some(w => haystack.includes(w));
                });
                setFootballGames(relevantGames);
              }
            }

            if (parsed.weather_data && offset === 0) {
              setWeatherData(parsed.weather_data as WeatherData);
            }

            if (parsed.place_data && offset === 0) {
              setPlaceData(parsed.place_data as PlaceData);
            }

            if (parsed.financial_data && offset === 0) {
              setFinancialData(parsed.financial_data);
              if (parsed.show_currency_converter) {
                setShowCurrencyConverter(true);
                if (parsed.converter_from_amount !== undefined) {
                  setConverterFromAmount(parsed.converter_from_amount);
                }
                if (parsed.converter_from_currency) {
                  setConverterFromCurrency(parsed.converter_from_currency);
                }
              }
            }

            if (!privateAi && parsed.choices?.[0]?.delta?.content) {
              setAiResponse(prev => prev + parsed.choices[0].delta.content);
            }

            if (privateAi && parsed.pm_answer && typeof parsed.pm_answer.system_prompt === 'string') {
              pmAnswer = parsed.pm_answer;
            }

            if (parsed.error) {
              handleSearchError(parsed);
            }
          } catch (e) {}
        }
      }
    }

    if (privateAi && !pmAnswer && !signal.aborted && resultsReceived) {
      setAiResponse(t('search_error_occurred'));
    }
    if (privateAi && pmAnswer && !signal.aborted) {
      let failed: string | null = null;
      await streamPrivateSearchAnswer(
        { system: pmAnswer.system_prompt, messages: [{ role: 'user', content: q }], chain: pmAnswer.chain },
        {
          onMessage: (chunk) => setAiResponse(prev => prev + chunk),
          onError: (code, detail) => { failed = detail ? `${code}: ${detail}` : code; },
          onKnownError: (code) => { handleSearchError({ message: code }); return true; },
        },
        signal,
      );
      if (failed) setAiResponse(prev => prev || `${t('search_error_occurred')} (${String(failed).slice(0, 120)})`);
    }

    setIsAiStreaming(false);
    return { results: fetchedResults, ads: fetchedAds, showImagesChip: fetchedShowImagesChip, maxImageLoads: fetchedMaxImageLoads };
    };

    for (let attempt = 0; ; attempt++) {
      try {
        return await attemptFetch();
      } catch (err: any) {
        if (signal.aborted) return null;
        if (err?.retriable && attempt < SEARCH_RETRY_DELAYS_S.length) {
          const delaySec = SEARCH_RETRY_DELAYS_S[attempt];
          await new Promise<void>(resolve => {
            const t = setTimeout(resolve, delaySec * 1000);
            signal.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
          });
          if (signal.aborted) return null;
          continue;
        }
        throw err;
      }
    }
  };

  const detectSuggestionKnowledge = useCallback((q: string, suggList: SuggestionItem[], lang: string) => {
    const trimmed = q.trim().toLowerCase();
    const match = suggList.find(s =>
      !s.is_financial &&
      !s.places_id &&
      s.category !== 'Search Suggestion' &&
      s.display_name &&
      s.description &&
      s.content_lang === lang &&
      s.display_name.trim().toLowerCase() === trimmed
    );
    setSuggestionKnowledge(match ? { title: match.display_name, description: match.description! } : null);
  }, []);

  const handleQuickSearchModalSelect = useCallback((bang: QuickSearchBang) => {
    setShowQuickSearchModal(false);
    const bangWithSpace = `${bang.bang} `;
    setQuery(bangWithSpace);
    setSuggestions([]);
    setShowSuggestions(false);
    setTimeout(() => {
      const inputEl = inputRef.current || topInputRef.current;
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(bangWithSpace.length, bangWithSpace.length);
      }
    }, 50);
  }, []);

  const handleShortcutModalSelect = useCallback((shortcut: Shortcut) => {
    setShowShortcutsModal(false);
    const shortcutWithSpace = `${shortcut.shortcut} `;
    setQuery(shortcutWithSpace);
    setSuggestions([]);
    setShowSuggestions(false);
    setTimeout(() => {
      const inputEl = inputRef.current || topInputRef.current;
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(shortcutWithSpace.length, shortcutWithSpace.length);
      }
    }, 50);
  }, []);

  const openExternalUrl = useCallback((url: string, title?: string) => {
    if (isNative) {
      if (resultsScrollRef.current) savedScrollTopRef.current = resultsScrollRef.current.scrollTop;
      setBrowserInitialUrl(url);
      setBrowserInitialTitle(title || '');
      setBrowserInitialDescription('');
      setBrowserInitialFavicon('');
      setShowBrowser(true);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }, [isNative]);

  const handleSearch = async (searchQuery?: string, modeOverride?: SearchMode) => {
    if (searchBlocked) return;
    searchSubmittedRef.current = true;
    inputRef.current?.blur();
    topInputRef.current?.blur();
    setSuggestions([]);
    setShowSuggestions(false);
    setSuggestionHighlight(-1);
    
    setShowImagesChip(false);
    setActiveImageIndex(null);
    setFailedImageUrls(new Set());

    if (resultsScrollRef.current) {
      resultsScrollRef.current.scrollTop = 0;
    }
    
    let q = (searchQuery || query).trim();
    if (!q) return;

    let effectiveModeOverride = modeOverride;
    let activeShortcut: string | null = null;

    const bangParsed = parseBangQuery(q);
    if (bangParsed) {
      if (bangParsed.bang.isAiMode) {
        q = bangParsed.searchQuery;
        effectiveModeOverride = 'ai';
        activeShortcut = 'ai';
        setSearchMode('ai');
      } else {
        const effectiveLang = searchLanguage === 'auto' ? language : searchLanguage;
        const url = bangParsed.bang.buildUrl(bangParsed.searchQuery, effectiveLang);
        openExternalUrl(url, `${bangParsed.bang.name}: ${bangParsed.searchQuery}`);
        setSuggestions([]);
        setShowSuggestions(false);
        return;
      }
    }

    const shortcutParsed = !bangParsed ? parseShortcutQuery(q) : null;
    if (shortcutParsed) {
      const action = shortcutParsed.shortcut.handler(shortcutParsed.searchQuery);
      const cleanQuery = shortcutParsed.searchQuery;

      setSuggestions([]);
      setShowSuggestions(false);

      if (action.type === 'widget') {
        if (action.widget === 'calculator') {
          setQuery(cleanQuery);
          setCalculatorExpression(cleanQuery);
          setShowCalculator(true);
          setSearchResults([]);
          setSponsoredAds([]);
          setImageAds([]);
          setAiResponse('');
          setNewsResults([]);
    setAiNewsResults([]);
          setSportsResults([]);
          setFootballGames([]);
          setWeatherData(null);
          setPlaceData(null);
          setShowCurrencyConverter(false);
          setShowUnitConverter(false);
          setHasSearched(true);
          return;
        } else if (action.widget === 'currency') {
          q = cleanQuery;
          activeShortcut = 'fx';
        } else if (action.widget === 'unit-converter') {
          const parsed = parseUnitConversionQuery(cleanQuery);
          if (parsed) {
            setQuery(cleanQuery);
            setUnitConversion(parsed);
            setShowUnitConverter(true);
            setSearchResults([]);
            setSponsoredAds([]);
            setImageAds([]);
            setAiResponse('');
            setNewsResults([]);
    setAiNewsResults([]);
            setSportsResults([]);
            setFootballGames([]);
            setWeatherData(null);
            setPlaceData(null);
            setShowCalculator(false);
            setShowCurrencyConverter(false);
            setHasSearched(true);
            return;
          }
        }
      } else if (action.type === 'ai') {
        q = cleanQuery;
        effectiveModeOverride = 'ai';
        activeShortcut = 'ai';
        setSearchMode('ai');
      } else if (action.type === 'search') {
        q = cleanQuery;
        activeShortcut = 'm';
      }
    }

    const effectiveModeForConsent = effectiveModeOverride || searchMode;
    if (effectiveModeForConsent === 'ai' && isNative) {
      const granted = await requestAIConsent();
      if (!granted) return;
    }

    abortSearch();

    const effectiveMode = effectiveModeOverride || searchMode;

    if (!effectiveModeOverride) {
      setAiSkippedForCurrentSearch(false);
    }

    setSuggestions([]);
    setShowSuggestions(false);
    setIsTopInputFocused(false);

    const queryId = buildQueryId(q);

    if (!effectiveModeOverride && cacheRef.current && cacheRef.current.queryId === queryId) {
      const cached = cacheRef.current.types[searchType];
      if (cached) {
        setQuery(q);
        setSearchResults(cached.results);
        setSponsoredAds(cached.ads);
        setCurrentOffset(cached.offset);
        setCanLoadMore(cached.canLoadMore);
        setCurrentSearchContext(cached.results);
        
        if (cacheRef.current.showImagesChip !== undefined) {
            setShowImagesChip(cacheRef.current.showImagesChip);
        }
        
        if (searchType === 'all' && cacheRef.current.aiResponse !== undefined) {
             setAiResponse(cacheRef.current.aiResponse);
             setAiSkippedForCurrentSearch(cacheRef.current.aiSkipped || false);
        }

        if (!hasSearched) {
          setHasSearched(true);
          if (!restoringFromHistoryRef.current) window.history.pushState({ search: true }, '');
        }
        return;
      }
    }

    setQuery(q);
    setHasSearched(true);
    setIsSearching(true);
    document.title = `${q} | xPrivo Search`;
    setSearchResults([]);
    setSponsoredAds([]);
    setImageAds([]);
    setRelatedSearches([]);
    setIsLoadingRelated(false);
    setAiResponse('');
    setConversationHistory([]);
    setCurrentOffset(0);
    setCanLoadMore(false);
    setOgImages([]);
    setNewsResults([]);
    setAiNewsResults([]);
    setSportsResults([]);
    setFootballGames([]);
    setWeatherData(null);
    setPlaceData(null);

    const qLower = q.trim().toLowerCase();

    const skipWidgets = activeShortcut === 'ai';

    const finMatch = !skipWidgets ? suggestions.find(s => {
      if (!s.is_financial) return false;
      const namePart = s.display_name.replace(/\s*\([^)]+\)\s*$/, '').trim().toLowerCase();
      return s.term.toLowerCase() === qLower || namePart === qLower;
    }) : null;
    setFinancialData(finMatch || null);

    const placeMatch = !skipWidgets ? suggestions.find(s => {
      if (s.entry_type !== 'place' || !s.places_id) return false;
      const normalize = (str: string) => str.toLowerCase().replace(/[.\-_]/g, ' ').replace(/\s+/g, ' ').trim();
      const qNorm = normalize(q);
      const termNorm = normalize(s.term);
      const nameNorm = normalize(s.display_name);
      return termNorm.includes(qNorm) || nameNorm.includes(qNorm) ||
             qNorm.includes(termNorm.split(' ')[0]) || qNorm.includes(nameNorm.split(' ')[0]);
    }) : null;
    currentPlacesIdRef.current = placeMatch?.places_id || '';
    if (!skipWidgets) {
      detectSuggestionKnowledge(q, suggestions, getEffectiveLang());
    }

    const calcDetected = !skipWidgets && isCalculatorQuery(q);
    setShowCalculator(calcDetected);
    setCalculatorExpression(calcDetected ? extractExpressionFromQuery(q) : '');

    const swMode = !skipWidgets && !calcDetected ? isStopwatchOrTimerQuery(q) : null;
    setShowStopwatch(!!swMode);
    if (swMode) {
      setStopwatchMode(swMode);
      setTimerDuration(swMode === 'timer' ? (parseTimerDuration(q) ?? null) : null);
    } else {
      setTimerDuration(null);
    }

    const unitParsed = !skipWidgets && !calcDetected && !swMode ? parseUnitConversionQuery(q) : null;
    const unitDetected = !skipWidgets && !calcDetected && !swMode && (!!unitParsed || isUnitConverterQuery(q));
    setShowUnitConverter(unitDetected);
    setUnitConversion(unitParsed ?? null);

    const parsedConversion = !skipWidgets && !calcDetected && !swMode && !unitDetected ? (parseCurrencyConversionQuery(q) || parseCurrencyPairQuery(q)) : null;

    const converterDetected = !skipWidgets && !calcDetected && (
      finMatch ? isCurrencyConverterQuery(q, finMatch.category, finMatch.asset_type) : !!parsedConversion
    );
    setShowCurrencyConverter(converterDetected);

    if (!skipWidgets) {
      if (parsedConversion && !finMatch && converterDetected) {
        setConverterFromAmount(parsedConversion.amount);
        setConverterFromCurrency(parsedConversion.fromCurrency);
        const lang = getEffectiveLang();
        const baseUrl = SETUP_CONFIG.defaultProvider.url.replace('/chat/completions', '/searchengine/suggestions');

        const tryFetch = (ticker: string) =>
          fetch(`${baseUrl}?${new URLSearchParams({ q: ticker, lang }).toString()}`, {
            method: 'GET',
            headers: { 'Accept-Encoding': 'gzip, deflate, br, zstd', 'Accept': 'application/json' },
          }).then(r => r.ok ? r.json() : []);

        tryFetch(parsedConversion.pairTicker).then((data: SuggestionItem[]) => {
          if (Array.isArray(data)) {
            const match = data.find(s => s.is_financial && (s.asset_type === 'currency' || s.asset_type === 'crypto'));
            if (match) { setFinancialData(match); return; }
          }
          if (parsedConversion.pairTickerAlt) {
            return tryFetch(parsedConversion.pairTickerAlt).then((data2: SuggestionItem[]) => {
              if (Array.isArray(data2)) {
                const match2 = data2.find(s => s.is_financial && (s.asset_type === 'currency' || s.asset_type === 'crypto'));
                if (match2) setFinancialData(match2);
              }
            });
          }
        }).catch(() => {});
      } else if (parsedConversion && finMatch && converterDetected) {
        setConverterFromAmount(parsedConversion.amount);
        setConverterFromCurrency(parsedConversion.fromCurrency);
      } else {
        setConverterFromAmount(null);
        setConverterFromCurrency(null);
      }
    } else {
      setConverterFromAmount(null);
      setConverterFromCurrency(null);
    }

    if (!cacheRef.current || cacheRef.current.queryId !== queryId) {
      cacheRef.current = { queryId, types: {} };
    }

    if (!restoringFromHistoryRef.current) {
      window.history.pushState({ search: true }, '');
      forwardSnapRef.current = null;
    }

    if (isStandalone) {
      const url = new URL(window.location.href);
      if (showQueryInUrl) {
        url.searchParams.set('q', q);
      } else {
        url.searchParams.delete('q');
      }
      window.history.replaceState({ search: true }, '', url.toString());
    }

    abortControllerRef.current = new AbortController();

    try {
      const signal = abortControllerRef.current.signal;
      const resultsPromise = fetchResults(q, searchType, effectiveMode, 0, signal, activeShortcut);
      const skipRelated = effectiveMode === 'ai' && searchType === 'all' && e2eeActiveRef.current && hasProKey;
      if (skipRelated) { setRelatedSearches([]); setIsLoadingRelated(false); }
      const relatedPromise = skipRelated ? Promise.resolve() : fetchRelated(q, signal);

      const [result] = await Promise.all([resultsPromise, relatedPromise]);

      if (result) {
        setCurrentSearchContext(result.results);
        const effectiveMaxLoads = result.maxImageLoads;
        const loadMore = result.results.length > 0 && (searchType !== 'images' || effectiveMaxLoads > 1);
        setCanLoadMore(loadMore);

        if (cacheRef.current) {
            cacheRef.current.showImagesChip = result.showImagesChip;
        }
        setShowImagesChip(result.showImagesChip);
        setMaxImageLoads(effectiveMaxLoads);

        saveToCacheForType(searchType, result.results, result.ads, 0, loadMore, undefined, result.showImagesChip);
      }

      if (!signal.aborted) setIsSearching(false);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (signal.aborted) return;
      setIsSearching(false);
      setIsAiStreaming(false);
      setIsLoadingRelated(false);
    }
  };

  const onSelectSuggestion = useCallback((term: string, item?: SuggestionItem) => {
    const matchedSuggestion = item || suggestions.find(s => s.term === term || s.display_name === term);

    if (matchedSuggestion && isQuickSearchItem(matchedSuggestion)) {
      const bangWithSpace = `${term} `;
      setQuery(bangWithSpace);
      setSuggestions([]);
      setShowSuggestions(false);
      setTimeout(() => {
        const inputEl = inputRef.current || topInputRef.current;
        if (inputEl) {
          inputEl.focus();
          inputEl.setSelectionRange(bangWithSpace.length, bangWithSpace.length);
        }
      }, 0);
      return;
    }

    if (matchedSuggestion && isShortcutItem(matchedSuggestion)) {
      const shortcutWithSpace = `${term} `;
      setQuery(shortcutWithSpace);
      setSuggestions([]);
      setShowSuggestions(false);
      setTimeout(() => {
        const inputEl = inputRef.current || topInputRef.current;
        if (inputEl) {
          inputEl.focus();
          inputEl.setSelectionRange(shortcutWithSpace.length, shortcutWithSpace.length);
        }
      }, 0);
      return;
    }

    if (matchedSuggestion && matchedSuggestion.entry_type === 'city') {
      if (suggestAbortRef.current) suggestAbortRef.current.abort();
      const meteoQuery = `meteo ${term}`;
      handleSuggestionSelect(meteoQuery);
      handleSearch(meteoQuery);
      return;
    }

    const cleanTerm = term.includes('||') ? term.split('||')[0].trim() : term;
    if (matchedSuggestion?.is_financial) {
      setFinancialData(matchedSuggestion);
      const isConverter = isCurrencyConverterQuery(cleanTerm, matchedSuggestion.category, matchedSuggestion.asset_type);
      setShowCurrencyConverter(isConverter);
      setShowCalculator(false);
      setCalculatorExpression('');
      if (isConverter) {
        const parsed = parseCurrencyConversionQuery(cleanTerm) || parseCurrencyPairQuery(cleanTerm);
        setConverterFromAmount(parsed?.amount ?? null);
        setConverterFromCurrency(parsed?.fromCurrency ?? null);
      }
    }
    if (
      matchedSuggestion &&
      !matchedSuggestion.is_financial &&
      !matchedSuggestion.places_id &&
      matchedSuggestion.category !== 'Search Suggestion' &&
      matchedSuggestion.display_name &&
      matchedSuggestion.description &&
      matchedSuggestion.content_lang === getEffectiveLang()
    ) {
      setSuggestionKnowledge({ title: matchedSuggestion.display_name, description: matchedSuggestion.description });
    }
    const isFinancialAsset = matchedSuggestion?.is_financial &&
      (matchedSuggestion.asset_type === 'stock' || matchedSuggestion.asset_type === 'crypto' || matchedSuggestion.asset_type === 'currency');
    const searchTerm = isFinancialAsset
      ? matchedSuggestion!.display_name.replace(/\s*\([^)]+\)\s*$/, '').trim()
      : cleanTerm;
    handleSuggestionSelect(searchTerm);
    if (matchedSuggestion?.places_id) {
      currentPlacesIdRef.current = matchedSuggestion.places_id;
    }
    handleSearch(searchTerm);
  }, [handleSuggestionSelect, suggestions, getEffectiveLang, handleSearch]);
  
  useEffect(() => {
    if (initialQuery) {
      handleSearch(initialQuery);
    }
  }, [initialQuery]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (burgerMenuRef.current && !burgerMenuRef.current.contains(e.target as Node)) {
        setShowBurgerMenu(false);
      }
    };
    if (showBurgerMenu) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showBurgerMenu]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let baseHeight = vv.height;
    const KEYBOARD_THRESHOLD = 150;

    const onResize = () => {
      const currentHeight = vv.height;
      if (currentHeight < baseHeight - KEYBOARD_THRESHOLD) {
        keyboardVisibleRef.current = true;
      } else if (currentHeight > baseHeight - KEYBOARD_THRESHOLD && keyboardVisibleRef.current) {
        keyboardVisibleRef.current = false;
        blurFromKeyboardDismissRef.current = true;
        setTimeout(() => { blurFromKeyboardDismissRef.current = false; }, 300);
      }
      baseHeight = Math.max(baseHeight, currentHeight);
    };

    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!showSuggestions) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (topSearchBarRef.current && !topSearchBarRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
        setSuggestionHighlight(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [showSuggestions]);

  liveSearchStateRef.current = {
    hasSearched, query, searchType, searchMode,
    hasWidgets: !!(financialData || weatherData || placeData || suggestionKnowledge || newsResults.length || aiNewsResults.length ||
      sportsResults.length || footballGames.length || showCalculator || showCurrencyConverter || showUnitConverter || showStopwatch),
  };
  handleSearchRef.current = (q?: string) => handleSearch(q);

  useEffect(() => {
    if (pendingRestoreQuery === null) return;
    const q = pendingRestoreQuery;
    setPendingRestoreQuery(null);
    Promise.resolve(handleSearchRef.current(q)).finally(() => { restoringFromHistoryRef.current = false; });
  }, [pendingRestoreQuery]);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (showFollowUpModal) return;
      const live = liveSearchStateRef.current;

      if (e.state?.search === true && live && !live.hasSearched && forwardSnapRef.current) {
        const snap = forwardSnapRef.current;
        forwardSnapRef.current = null;
        restoringFromHistoryRef.current = true;
        cacheRef.current = snap.cache;
        setSearchMode(snap.searchMode);
        setSearchType(snap.searchType);
        setPendingRestoreQuery(snap.query);
        return;
      }

      if (live?.hasSearched && live.query) {
        forwardSnapRef.current = {
          query: live.query,
          searchType: live.searchType,
          searchMode: live.searchMode,
          cache: live.hasWidgets ? null : cacheRef.current,
        };
      }
      abortSearch();
      setHasSearched(false);
      document.title = 'xPrivo Search';
      setQuery('');
      setSearchResults([]);
      setSponsoredAds([]);
      setImageAds([]);
      setAiResponse('');
      setConversationHistory([]);
      setSearchType('all');
      setCurrentOffset(0);
      setCanLoadMore(false);
      setOgImages([]);
      setFinancialData(null);
      setSuggestionKnowledge(null);
      setShowCalculator(false);
      setCalculatorExpression('');
      setShowCurrencyConverter(false);
      setConverterFromAmount(null);
      setConverterFromCurrency(null);
      setShowUnitConverter(false);
      setUnitConversion(null);
      setShowStopwatch(false);
      setTimerDuration(null);
      setNewsResults([]);
    setAiNewsResults([]);
      setSportsResults([]);
      setPlaceData(null);
      cacheRef.current = null;
      setBrowserGhostMode(false);
      setIsTopInputFocused(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [abortSearch, showFollowUpModal]);

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    let listener: { remove: () => void } | null = null;
    App.addListener('backButton', () => {
      if (showFollowUpModal) return;
      if (hasSearched) {
        handleBackInteraction();
      } else {
        onClose();
      }
    }).then(l => { listener = l; });
    return () => { listener?.remove(); };
  }, [hasSearched, showFollowUpModal, handleBackInteraction, onClose]);

  useEffect(() => {
    const checkProKey = async () => {
      const proKey = await capacitorStorage.getItem('pro_key');
      setHasProKey(!!proKey);
    };
    checkProKey();
    const handleStorageEvent = () => { checkProKey(); };
    window.addEventListener('storage', handleStorageEvent);
    window.addEventListener('accountStatusChanged', handleStorageEvent);
    return () => {
      window.removeEventListener('storage', handleStorageEvent);
      window.removeEventListener('accountStatusChanged', handleStorageEvent);
    };
  }, []);

  useEffect(() => {
    if (hasProKey || !SETUP_CONFIG.get_sponsored_content) {
      setSectionSponsoredAds([]);
      return;
    }

    let cancelled = false;
    getPricingV2('se').then((data) => {
      const ads = data?.sponsored_section_ads;
      if (!cancelled && Array.isArray(ads)) {
        setSectionSponsoredAds(ads as SponsoredSectionAd[]);
      }
    });
    return () => { cancelled = true; };
  }, [hasProKey]);

  useEffect(() => {
    const checkCloudSync = async () => {
      const active = await isCloudSyncActive();
      setCloudSyncActive(active);
    };
    checkCloudSync();
    const handleCloudChange = () => checkCloudSync();
    window.addEventListener('cloudSyncStatusChanged', handleCloudChange);
    return () => window.removeEventListener('cloudSyncStatusChanged', handleCloudChange);
  }, []);

  useEffect(() => {
    const handleSettingsRestored = () => {
      setShowResultImages(localStorage.getItem('search_show_result_images') !== 'false');
      setShowAutoSuggestions(() => {
        const stored = localStorage.getItem('search_show_autosuggestions');
        if (stored !== null) return stored !== 'false';
        return SETUP_CONFIG.search_auto_suggest !== false;
      });
      setShowPlaces(localStorage.getItem('search_show_places') !== 'false');
      setIncludeNews(localStorage.getItem('search_include_news') !== 'false');
      setIncludeSports(localStorage.getItem('search_include_sports') !== 'false');
      setOpenLinksInNewTab(localStorage.getItem('search_open_links_new_tab') === 'true');
      setShowQueryInUrl(localStorage.getItem('search_show_query_in_url') !== 'false');
      const lang = localStorage.getItem('search_language') as SearchLanguage;
      if (lang) setSearchLanguage(lang);
    };
    window.addEventListener('searchSettingsRestored', handleSettingsRestored);
    return () => window.removeEventListener('searchSettingsRestored', handleSettingsRestored);
  }, []);

  const handleOpenLinksInNewTabChange = (value: boolean) => {
    setOpenLinksInNewTab(value);
    localStorage.setItem('search_open_links_new_tab', value.toString());
    syncSearchSettings();
  };

  useEffect(() => {
    if (!isNative) return;
    const handleOpenInBrowser = (e: CustomEvent) => {
      const { url, title, description, favicon } = e.detail;
      if (resultsScrollRef.current) savedScrollTopRef.current = resultsScrollRef.current.scrollTop;
      setBrowserInitialUrl(url);
      setBrowserInitialTitle(title || '');
      setBrowserInitialDescription(description || '');
      setBrowserInitialFavicon(favicon || '');
      setShowBrowser(true);
    };
    window.addEventListener('openInBrowser', handleOpenInBrowser as EventListener);
    return () => window.removeEventListener('openInBrowser', handleOpenInBrowser as EventListener);
  }, [isNative]);

  const openImageLink = useCallback((url: string, title?: string) => {
    if (isNative) {
      window.dispatchEvent(new CustomEvent('openInBrowser', {
        detail: { url, title: title || '', description: '', favicon: '' },
      }));
    } else if (openLinksInNewTab) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = url;
    }
  }, [isNative, openLinksInNewTab]);

  const handleImageError = useCallback((imageUrl: string) => {
    setFailedImageUrls(prev => new Set([...prev, imageUrl]));
  }, []);

  const handleLoadMore = async () => {
    if (isLoadingMore) return;

    const nextOffset = currentOffset + 10;

    if (searchType !== 'images' && nextOffset > 30) return;
    if (searchType === 'images' && nextOffset >= maxImageLoads * 10) return;

    setIsLoadingMore(true);

    if (loadMoreAbortControllerRef.current) {
      loadMoreAbortControllerRef.current.abort();
    }
    loadMoreAbortControllerRef.current = new AbortController();

    try {
      const result = await fetchResults(query.trim(), searchType, 'classic', nextOffset, loadMoreAbortControllerRef.current.signal);

      if (result) {
        const combined = [...searchResults, ...result.results];
        const combinedAds = result.ads.length > 0 ? [...sponsoredAds, ...result.ads] : sponsoredAds;
        setSearchResults(combined);
        setSponsoredAds(combinedAds);
        setCurrentSearchContext(combined);
        setCurrentOffset(nextOffset);
        
        const loadMore = result.results.length > 0 && (searchType === 'images'
          ? (nextOffset + 10) < maxImageLoads * 10
          : nextOffset < 30);
        setCanLoadMore(loadMore);
        
        saveToCacheForType(searchType, combined, combinedAds, nextOffset, loadMore, { response: aiResponse, skipped: aiSkippedForCurrentSearch }, result.showImagesChip);
      }

      setIsLoadingMore(false);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setIsLoadingMore(false);
    }
  };

  const handleSearchTypeChange = async (type: SearchType) => {
    if (type === searchType) return;
    if (type === 'images' && !teamPolicy.imageSearch) return;
    abortSearch();

    if (resultsScrollRef.current) {
      resultsScrollRef.current.scrollTop = 0;
    }
    
    if (cacheRef.current && hasSearched && query.trim() && searchResults.length > 0) {
      saveToCacheForType(searchType, searchResults, sponsoredAds, currentOffset, canLoadMore, { response: aiResponse, skipped: aiSkippedForCurrentSearch }, showImagesChip);
    }

    setImageLocked(null);
    setSearchType(type);
    setSearchResults([]);
    setSponsoredAds([]);
    setImageAds([]);
    setCanLoadMore(false);
    setCurrentOffset(0);
    setAiResponse('');
    setAiSkippedForCurrentSearch(type !== 'all');

    if (!hasSearched || !query.trim()) return;

    if (cacheRef.current) {
      const cached = cacheRef.current.types[type];

      if (cached && !(type === 'images' && cached.results.length === 0)) {
        setSearchResults(cached.results);
        setSponsoredAds(cached.ads);
        setCurrentOffset(cached.offset);
        setCanLoadMore(cached.canLoadMore);
        setCurrentSearchContext(cached.results);
        
        if (cacheRef.current.showImagesChip !== undefined) {
             setShowImagesChip(cacheRef.current.showImagesChip);
        }

        if (type === 'all' && cacheRef.current.aiResponse !== undefined) {
             setAiResponse(cacheRef.current.aiResponse);
             setAiSkippedForCurrentSearch(cacheRef.current.aiSkipped || false);
        } else if (type === 'all' && !cacheRef.current.aiResponse) {
             setAiResponse('');
        }

        setIsSearching(false);
        return;
      }
    }

    setIsSearching(true);

    if (type === 'all') {
        setIsAiStreaming(false);
        setAiSkippedForCurrentSearch(false);
    }

    abortControllerRef.current = new AbortController();

    try {
      const modeToUse = (searchMode === 'ai' && type === 'all') ? 'ai' : 'classic';
      
      const result = await fetchResults(query.trim(), type, modeToUse, 0, abortControllerRef.current.signal);

      if (result) {
        setSearchResults(result.results);
        setSponsoredAds(result.ads);
        setCurrentSearchContext(result.results);
        const loadMore = result.results.length > 0 && (type !== 'images' || result.maxImageLoads > 1);
        setCanLoadMore(loadMore);
        saveToCacheForType(type, result.results, result.ads, 0, loadMore, undefined, result.showImagesChip);
      }

      if (!abortControllerRef.current?.signal.aborted) setIsSearching(false);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (abortControllerRef.current?.signal.aborted) return;
      setIsSearching(false);
    }
  };

  const handleFilterChange = (newTimeFilter: TimeFilter, newRegion: string) => {
    abortSearch();
    setTimeFilter(newTimeFilter);
    setSelectedRegion(newRegion);
    cacheRef.current = null;
    if (hasSearched && query.trim()) {
      if (searchMode === 'ai') {
        setAiSkippedForCurrentSearch(true);
        setAiResponse('');
        setTimeout(() => handleSearch(undefined, 'classic'), 50);
      } else {
        setTimeout(() => handleSearch(), 50);
      }
    }
  };

  const handleSearchError = (errorData: any) => {
    if (errorData.message === 'show_daily_free_limit_reached') {
      window.dispatchEvent(new CustomEvent('showErrorOverlay', {
        detail: {
          title: t('errorOverlay_freeLimitReached_title'),
          text: t('errorOverlay_freeLimitReached_text'),
          showProButton: true,
          icon: 'warning'
        }
      }));
    } else if (errorData.message === 'show_daily_free_limit_ai_reached') {
      window.dispatchEvent(new CustomEvent('showErrorOverlay', {
        detail: {
          title: t('search_error_ai_limit_title'), 
          text: t('errorOverlay_freeLimitReached_text'),
          showProButton: true,
          icon: 'warning'
        }
      }));
    } else if (errorData.message === 'show_high_demand') {
      window.dispatchEvent(new CustomEvent('showErrorOverlay', {
        detail: {
          title: t('errorOverlay_highDemand_title'),
          text: t('errorOverlay_highDemand_text'),
          showProButton: true,
          icon: 'zap'
        }
      }));
    } else if (errorData.message === 'rate_limited') {
      window.dispatchEvent(new CustomEvent('showErrorOverlay', {
        detail: {
          title: t('errorOverlay_proRateLimit_title'),
          text: t('errorOverlay_proRateLimit_text'),
          showProButton: false,
          icon: 'warning'
        }
      }));
    } else if (errorData.message === 'not_eu_sovereign_model') {
      window.dispatchEvent(new CustomEvent('showErrorOverlay', {
        detail: { title: t('errorOverlay_adminRestricted_title'), text: t('errorOverlay_adminRestricted_text'), showProButton: false, icon: 'protected' }
      }));
    } else if (errorData.message === 'team_search_disabled') {
      setTeamSearchServerBlocked(true);
    } else if (errorData.message === 'team_e2ee_required') {
      window.dispatchEvent(new CustomEvent('showErrorOverlay', {
        detail: {
          title: t('errorOverlay_adminRestricted_title'),
          text: t('errorOverlay_adminRestricted_text'),
          showProButton: false,
          icon: 'protected'
        }
      }));
    } else if (errorData.message === 'show_limit_reached_pro') {
      window.dispatchEvent(new CustomEvent('showErrorOverlay', {
        detail: {
          title: t('errorOverlay_proLimitReached_title'),
          text: t('errorOverlay_proLimitReached_text'),
          showProButton: false,
          icon: 'warning'
        }
      }));
    } else if (errorData.message === 'show_not_pro_anymore') {
      window.dispatchEvent(new CustomEvent('showErrorOverlay', {
        detail: {
          title: t('errorOverlay_proExpired_title'),
          text: t('errorOverlay_proExpired_text'),
          showProButton: false,
          icon: 'warning'
        }
      }));
    }
    setIsSearching(false);
    setIsAiStreaming(false);
    setIsLoadingRelated(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showSuggestions && suggestions.length > 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const input = e.currentTarget;
      setSuggestionHighlight(prev => {
        let next: number;
        if (e.key === 'ArrowDown') next = prev < suggestions.length - 1 ? prev + 1 : 0;
        else next = prev > 0 ? prev - 1 : suggestions.length - 1;

        if (next === -1 || (e.key === 'ArrowUp' && prev === 0)) {
          setQuery(suggestionBaseQueryRef.current);
          setTimeout(() => {
            const len = suggestionBaseQueryRef.current.length;
            input.setSelectionRange(len, len);
          }, 0);
          return -1;
        }

        const item = suggestions[next];
        if (item) {
          const term = item.entry_type === 'place' && item.display_name ? item.display_name : item.term;
          setQuery(term);
          setTimeout(() => {
            const len = term.length;
            input.setSelectionRange(len, len);
          }, 0);
        }
        return next;
      });
      return;
    }
    if (e.key === 'Escape') {
      setShowSuggestions(false);
      setSuggestionHighlight(-1);
      setQuery(suggestionBaseQueryRef.current);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (showSuggestions && suggestionHighlight >= 0 && suggestions[suggestionHighlight]) {
        const item = suggestions[suggestionHighlight];
        setShowSuggestions(false);
        setSuggestionHighlight(-1);
        const selectTerm = item.entry_type === 'place' && item.display_name ? item.display_name : item.term;
        onSelectSuggestion(selectTerm, item);
        return;
      }
      abortSearch();
      setSuggestions([]);
      setShowSuggestions(false);
      setSuggestionHighlight(-1);
      handleSearch();
    }
  };

  const handleOpenFollowUp = () => {
    const history = [
      { role: 'user', content: query },
      { role: 'assistant', content: aiResponse }
    ];
    setConversationHistory(history);
    setShowFollowUpModal(true);
  };

  const handleAskAi = () => {
    setAiSkippedForCurrentSearch(false);
    cacheRef.current = null;
    handleSearch(undefined, 'ai');
  };

  const scrollToInfo = () => {
    infoSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const categoryChips: { type: SearchType; labelKey: string }[] = [
    { type: 'all', labelKey: 'search_cat_all' },
    { type: 'images', labelKey: 'search_cat_images' },
    { type: 'videos', labelKey: 'search_cat_videos' },
    { type: 'news', labelKey: 'search_cat_news' },
    { type: 'shopping', labelKey: 'search_cat_shopping' },
  ].filter(chip => chip.type !== 'images' || teamPolicy.imageSearch) as { type: SearchType; labelKey: string }[];

  const hasActiveFilters = timeFilter !== '' || selectedRegion !== '';
  const hasNonDefaultSettings = searchLanguage !== 'auto' || searchSource !== '' || timeFilter !== '' || selectedRegion !== '';
  const paddingTop = isStandalone ? '0' : 'env(safe-area-inset-top)';

  const timeOptions: { value: TimeFilter; labelKey: string }[] = [
    { value: '', labelKey: 'filter_anytime' },
    { value: 'day', labelKey: 'filter_24h' },
    { value: 'week', labelKey: 'filter_week' },
    { value: 'month', labelKey: 'filter_month' },
    { value: 'year', labelKey: 'filter_year' },
  ];

  const appLanguageOptions: { value: Language; label: string }[] = [
    { value: 'bg', label: '\u{1F1E7}\u{1F1EC} ' + t('languageBulgarian') },
    { value: 'hr', label: '\u{1F1ED}\u{1F1F7} ' + t('languageCroatian') },
    { value: 'cs', label: '\u{1F1E8}\u{1F1FF} ' + t('languageCzech') },
    { value: 'da', label: '\u{1F1E9}\u{1F1F0} ' + t('languageDanish') },
    { value: 'nl', label: '\u{1F1F3}\u{1F1F1} ' + t('languageDutch') },
    { value: 'en', label: '\u{1F1FA}\u{1F1F8} ' + t('languageEnglish') },
    { value: 'fr', label: '\u{1F1EB}\u{1F1F7} ' + t('languageFrench') },
    { value: 'de', label: '\u{1F1E9}\u{1F1EA} ' + t('languageGerman') },
    { value: 'el', label: '\u{1F1EC}\u{1F1F7} ' + t('languageGreek') },
    { value: 'it', label: '\u{1F1EE}\u{1F1F9} ' + t('languageItalian') },
    { value: 'pl', label: '\u{1F1F5}\u{1F1F1} ' + t('languagePolish') },
    { value: 'pt', label: '\u{1F1F5}\u{1F1F9} ' + t('languagePortuguese') },
    { value: 'sl', label: '\u{1F1F8}\u{1F1EE} ' + t('languageSlovenian') },
    { value: 'es', label: '\u{1F1EA}\u{1F1F8} ' + t('languageSpanish') },
    { value: 'sv', label: '\u{1F1F8}\u{1F1EA} ' + t('languageSwedish') },
    { value: 'hi', label: '\u{1F1EE}\u{1F1F3} ' + t('languageHindi') },
  ];

  const aboutUrl = language === 'es' ? 'https://www.xprivo.com/about/es' 
                 : language === 'fr' ? 'https://www.xprivo.com/about/fr' 
                 : language === 'de' ? 'https://www.xprivo.com/about/de' 
                 : 'https://www.xprivo.com/about';
  
  if (showBrowser && isNative) {
    return (
      <>
        <BrowserView
          onClose={() => {
             setShowBrowser(false);
             setBrowserGhostMode(false);
             requestAnimationFrame(() => {
               if (resultsScrollRef.current) resultsScrollRef.current.scrollTop = savedScrollTopRef.current;
             });
          }}
          onSearchQuery={(q, ghostMode) => {
            setShowBrowser(false);
            setShowFollowUpModal(false);
            setQuery(q);
            setBrowserGhostMode(ghostMode);
            handleSearch(q);
          }}
          initialUrl={browserInitialUrl || undefined}
          initialTitle={browserInitialTitle || undefined}
          initialDescription={browserInitialDescription || undefined}
          initialFavicon={browserInitialFavicon || undefined}
          initialGhostMode={browserGhostMode}
        />
      </>
    );
  }

  return (
    <div 
        className="fixed inset-0 z-50 bg-white dark:bg-gray-900 flex flex-col overflow-hidden"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
    >
      {!hasSearched ? (
        <div className="flex-1 overflow-y-auto relative">
          <div className="fixed top-0 left-0 z-30" ref={burgerMenuRef} style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8px)' }}>
            <button
              onClick={() => setShowBurgerMenu(!showBurgerMenu)}
              className="ml-3 mt-1 p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 backdrop-blur-sm rounded-lg transition-colors"
            >
              <Menu size={20} />
            </button>
            {showBurgerMenu && (
              <div className="absolute top-full left-3 mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg z-20 py-1 min-w-[220px]">
                <button
                  onClick={() => { setShowBurgerMenu(false); onClose(); }}
                  className="w-full flex items-center justify-start text-left gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  <MessageSquarePlus size={16} />
                  {t('search_new_chat')} 
                </button>

                {onOpenSettings && (
                  <button
                    onClick={() => { setShowBurgerMenu(false); onOpenSettings(); }}
                    className="w-full flex items-center justify-start text-left gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                  >
                    <Settings size={16} className="flex-shrink-0" />
                    {t('settings')}
                  </button>
                )}

                <button
                  onClick={() => { setShowBurgerMenu(false); onOpenStorage?.(); }}
                  className="w-full flex items-center justify-start text-left gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  <Cloud size={16} className="flex-shrink-0" />
                  <div className="flex flex-1 items-center justify-between gap-2">
                    <span>{t('cloud_pro_button')}</span>
                    <span className="flex-shrink-0 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-blue-700 uppercase bg-blue-100 rounded-full dark:bg-blue-500/20 dark:text-blue-400">{t('general_new')}</span>
                  </div>
                </button>
                
                <button
                  onClick={() => { setShowBurgerMenu(false); scrollToInfo(); }}
                  className="w-full flex items-center justify-start text-left gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  <Globe size={16} />
                  {t('search_european_search')}
                </button>

               {SETUP_CONFIG.show_api && onOpenApiDashboard && (
                  <button
                    onClick={() => { setShowBurgerMenu(false); onOpenApiDashboard(); }}
                    className="w-full flex items-center justify-start text-left gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                  >
                    <Code size={16} className="flex-shrink-0" />
                    <div className="flex flex-1 items-center justify-between gap-2">
                      <span>{t('sidebar_api_router')}</span>
                      <span className="flex-shrink-0 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-blue-700 uppercase bg-blue-100 rounded-full dark:bg-blue-500/20 dark:text-blue-400">{t('general_new')}</span>
                    </div>
                  </button>
                )}

                {onShowTeamOverlay && (
                  <button
                    onClick={() => { setShowBurgerMenu(false); onShowTeamOverlay(); }}
                    className="w-full flex items-center justify-start text-left gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                  >
                    <UsersRound size={16} className="flex-shrink-0" />
                    <span>Teams</span>
                  </button>
                )}
                
                <button
                  onClick={() => { setShowBurgerMenu(false); setShowLanguageChangeOverlay(true); }}
                  className="w-full flex items-center justify-start text-left gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  <Languages size={16} />
                  {t('search_change_language')}
                </button>

                {isNative ? (
                  <button
                    onClick={() => {
                      setShowBurgerMenu(false);
                      setBrowserInitialUrl(aboutUrl);
                      setBrowserInitialTitle(t('general_about'));
                      setBrowserInitialDescription('');
                      setBrowserInitialFavicon('');
                      setShowBrowser(true);
                    }}
                    className="w-full flex items-center justify-start text-left gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                  >
                    <Info size={16} />
                    {t('general_about')}
                  </button>
                ) : (
                  <a
                    href={aboutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowBurgerMenu(false)}
                    className="w-full flex items-center justify-start text-left gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 no-underline"
                  >
                    <Info size={16} />
                    {t('general_about')}
                  </a>
                )}
                
                <button
                  onClick={() => { setShowBurgerMenu(false); window.dispatchEvent(new CustomEvent('showProOverlay')); }}
                  className="w-full flex items-center justify-start text-left gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  <UserRound size={16} className="sm:w-4 sm:h-4 flex-shrink-0" /> 
                  {hasProKey ? (
                    <>
                      {t('search_manage_pro')}
                    </>
                  ) : (
                    <>
                      {t('search_become_pro')}
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {!hasProKey && (
              <div className="absolute top-0 right-0 z-30" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8px)' }}> 
                <button
                  onClick={() => window.dispatchEvent(new CustomEvent('showProOverlay'))}
                  className="mr-3 mt-1 flex-1 max-w-[120px] sm:max-w-none flex items-center justify-center gap-1 sm:gap-2 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 bg-gradient-to-r from-gray-900 to-gray-800 dark:from-gray-100 dark:to-gray-200 text-white dark:text-gray-900 hover:opacity-90 transition-opacity whitespace-nowrap"
                > 
                  <ArrowBigUpDash size={20} className="sm:hidden flex-shrink-0" />
                  <Heart size={14} className="hidden sm:block sm:w-4 sm:h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">{t('se_support')}</span>
                </button>
              </div>
          )}

          <div className="min-h-screen flex flex-col items-center pt-[20vh] sm:pt-[35vh] px-4">
            <div className="flex flex-col items-center mb-6">
             <div className="flex items-center gap-2.5">
  <img src="/assets/logo/xprivo-search-black-icon.png" alt="xPrivo Search" className="w-10 h-10 rounded-lg block dark:hidden" /> 
  <img src="/assets/logo/xprivo-search-white-icon.png" alt="xPrivo Search" className="w-10 h-10 rounded-lg hidden dark:block" /> 

  <span className="text-2xl font-garet font-normal text-gray-900 dark:text-white tracking-tight">
    xPrivo <span className="font-extralight text-xl">Search{hasProKey && <sup>PRO</sup>}</span>
  </span>
</div>
              <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 font-medium tracking-wide text-center">
                {t('search_slogan')}
              </p>
            </div>

           <div className="w-[calc(100%-10px)] max-w-[640px] mx-auto">
              <div className="relative group z-20">
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-full shadow-md hover:shadow-lg focus-within:shadow-lg transition-all duration-200">
                  <div className="flex items-center pl-4 min-[500px]:pl-5 pr-2 py-1 min-[500px]:py-2">
                    <input
                      ref={inputRef}
                      type="text"
                      value={query}
                      onChange={(e) => handleQueryChange(e.target.value)}
                      onKeyDown={handleKeyDown}
                      onBlur={() => {
                        if (blurFromKeyboardDismissRef.current) return;
                        setTimeout(() => {
                          if (!blurFromKeyboardDismissRef.current) setShowSuggestions(false);
                        }, 150);
                      }}
                      onFocus={() => {
                          if (query.trim()) {
                            if (suggestions.length > 0) {
                              setShowSuggestions(true);
                            } else if (showAutoSuggestions) {
                              fetchSuggestions(query.trim(), true);
                            }
                          }
                      }}
                      placeholder={searchBlocked ? t('team_search_blocked') : t('search_engine_placeholder')}
                      disabled={searchBlocked}
                      autoCapitalize="none"
                      enterKeyHint="search"
                      className="flex-1 min-w-0 bg-transparent text-gray-900 dark:text-white placeholder-gray-400 outline-none text-sm min-[500px]:text-base h-8 min-[500px]:h-10 disabled:cursor-not-allowed"
                    />

                    <div className="flex items-center gap-1.5 min-[500px]:gap-2 flex-shrink-0 pl-1.5 min-[500px]:pl-2">
                        {query && (
                        <button
                            onClick={() => {
                                abortSearch();
                                setQuery('');
                                setSuggestions([]);
                                setShowSuggestions(false);
                                inputRef.current?.focus();
                            }}
                            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                        >
                            <X size={18} className="flex-shrink-0 min-[500px]:hidden" />
                            <X size={20} className="flex-shrink-0 hidden min-[500px]:block" />
                        </button>
                        )}

                        <div className="w-px h-5 min-[500px]:h-6 bg-gray-200 dark:bg-gray-700 mx-0.5 min-[500px]:mx-1"></div>

                        <button
                        onClick={() => handleSearch()}
                        disabled={!query.trim() || searchBlocked}
                        className="w-8 h-8 min-[500px]:w-10 min-[500px]:h-10 min-w-[2rem] min-h-[2rem] min-[500px]:min-w-[2.5rem] min-[500px]:min-h-[2.5rem] flex-shrink-0 aspect-square rounded-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-200 dark:disabled:bg-gray-700 text-white disabled:text-gray-400 flex items-center justify-center transition-colors"
                        >
                        <Search size={17} className="flex-shrink-0 min-[500px]:hidden" />
                        <Search size={20} className="flex-shrink-0 hidden min-[500px]:block" />
                        </button>
                    </div>
                  </div>
                </div>
                <SearchSuggestions
                  suggestions={suggestions}
                  isVisible={showSuggestions && !hasSearched}
                  onSelect={onSelectSuggestion}
                  highlightedIndex={suggestionHighlight}
                  onHighlightChange={setSuggestionHighlight}
                  onShowAllBangs={() => { setShowSuggestions(false); setShowQuickSearchModal(true); }}
                  onShowAllShortcuts={() => { setShowSuggestions(false); setShowShortcutsModal(true); }}
                  t={t}
                />
              </div>

              <div className="flex justify-center mt-6">
                  <div className="bg-gray-100 dark:bg-gray-800/80 p-0.5 min-[500px]:p-1 rounded-full flex items-center border border-gray-200 dark:border-gray-700">
                      <button
                          onClick={() => setSearchMode('classic')}
                          className={`flex items-center gap-1.5 min-[500px]:gap-2 px-3 py-1 min-[500px]:px-4 min-[500px]:py-1.5 rounded-full text-xs min-[500px]:text-sm font-medium transition-all ${
                              searchMode === 'classic' 
                              ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-sm' 
                              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                          }`}
                      >
                          <Search className="w-3.5 h-3.5 min-[500px]:w-4 min-[500px]:h-4 flex-shrink-0" />
                          <span>{t('search_mode_classic')}</span>
                      </button>
                      <button
                          onClick={() => setSearchMode('ai')}
                          className={`flex items-center gap-1.5 min-[500px]:gap-2 px-3 py-1 min-[500px]:px-4 min-[500px]:py-1.5 rounded-full text-xs min-[500px]:text-sm font-medium transition-all ${
                              searchMode === 'ai' 
                              ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-sm' 
                              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                          }`}
                      >
                          <Sparkles className="w-3.5 h-3.5 min-[500px]:w-4 min-[500px]:h-4 flex-shrink-0" />
                          <span>{t('search_mode_ai')}</span>
                      </button>
                  </div>
              </div>

              {searchBlocked && (
                <p className="mt-4 flex items-center justify-center gap-2 text-sm font-medium text-amber-600 dark:text-amber-400">
                  <Lock size={15} className="flex-shrink-0" />{t('team_search_blocked')}
                </p>
              )}

              {searchMode === 'ai' && (
                <div className="flex flex-col items-center mt-3">
                  <button
                    onClick={toggleE2ee}
                    disabled={e2eeForced}
                    aria-pressed={e2eeActive}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs min-[500px]:text-sm font-medium border transition-colors ${
                      e2eeActive
                        ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-300 dark:border-green-800'
                        : 'text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800'
                    }`}
                  >
                    {e2eeActive ? <Check className="w-3.5 h-3.5 flex-shrink-0" /> : <Lock className="w-3.5 h-3.5 flex-shrink-0" />}
                    <span>{e2eeActive ? t(`${e2eeKey}_enabled`) : t(`${e2eeKey}_enable`)}</span>
                    <BetaChip />
                    {!hasProKey && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-600 text-white">PRO</span>}
                  </button>
                  {e2eeActive && (
                    <p className="mt-2 max-w-xs text-center text-xs text-gray-500 dark:text-gray-400">{t(`${e2eeKey}_hint`)}</p>
                  )}
                </div>
              )}

              {isNative && (
                <div className="flex justify-center mt-4">
                  <button
                    onClick={() => {
                      setBrowserInitialUrl('');
                      setBrowserInitialTitle('');
                      setBrowserInitialDescription('');
                      setBrowserInitialFavicon('');
                      setShowBrowser(true);
                    }}
                    className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-full transition-colors"
                  >
                    <Compass size={16} className="flex-shrink-0" />
                    {t('search_open_browser')}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-1 mt-4">
               <button
                  onClick={() => setShowSettings(!showSettings)}
                  className={`relative flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg transition-colors ${
                    showSettings
                      ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                      : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                  }`}
                >
                  <Settings size={14} className="flex-shrink-0" />
                  {t('search_settings')}
                  {hasNonDefaultSettings && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-blue-500" />
                  )}
                </button>
                <button
                  onClick={() => setShowShortcutsModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                >
                  <SearchSlash size={14} className="flex-shrink-0" />
                    {t('shortcuts_title')}
                </button>
                <button
                  onClick={() => setShowQuickSearchModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                >
                  <ZoomIn size={14} className="flex-shrink-0" />
                  Quicksearch
                </button>
              </div>

              {!hasProKey && <SponsoredSection ads={sectionSponsoredAds} source="searchengine" />}

              {showSettings && (
                <div className="mt-3 space-y-3">
                  {!hasProKey && (
                  <button
                    onClick={() => window.dispatchEvent(new CustomEvent('showProOverlay'))}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-gradient-to-r from-gray-900 to-gray-800 dark:from-gray-100 dark:to-gray-200 text-white dark:text-gray-900 hover:opacity-90 transition-opacity group"
                  >
                    <div className="flex items-center gap-2.5">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
  <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
  <path d="m9 12 2 2 4-4" />
</svg>
                      <span className="text-sm font-semibold">{t('search_remove_ads')}</span>
                    </div>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/20 dark:bg-black/10 tracking-wide">PRO</span>
                  </button>
                  )}

                  {hasProKey && (
                  <button
                    onClick={() => window.dispatchEvent(new CustomEvent('showProOverlay'))}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-gradient-to-r from-gray-900 to-gray-800 dark:from-gray-100 dark:to-gray-200 text-white dark:text-gray-900 hover:opacity-90 transition-opacity group"
                  >
                    <div className="flex items-center gap-2.5">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
  <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
  <path d="m9 12 2 2 4-4" />
</svg>
                      <span className="text-sm font-semibold">{t('search_manage_pro')}</span>
                    </div>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/20 dark:bg-black/10 tracking-wide">PRO</span>
                  </button>
                  )}

                 {!isNative && (
                    <div className="flex flex-col w-full gap-2">
                      <button
                        onClick={() => {
                          setDefaultSearchAdded(true);
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors ${
                          defaultSearchAdded
                            ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-700 text-green-700 dark:text-green-400'
                            : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                        }`}
                      >
                        <Globe size={15} className="flex-shrink-0" />
                        <span className="text-sm font-medium">{t('search_set_default')}</span>
                      </button>
                      
                      {defaultSearchAdded && (
                        <div className="text-center px-2 animate-in fade-in duration-300">
                          <a 
                            href="https://www.xprivo.com/add-xprivo-search-engine" 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="text-[14px] font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline transition-colors"
                          >
                           {t('se_how_to_set_default')}
                          </a>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      {t('search_result_language')}
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {(['auto', 'en', 'fr', 'de'] as SearchLanguage[]).map(lang => (
                        <button
                          key={lang}
                          onClick={() => { setSearchLanguage(lang); localStorage.setItem('search_language', lang); syncSearchSettings(); }}
                          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                            searchLanguage === lang
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-200 dark:border-gray-600'
                          }`}
                        >
                          {lang === 'auto' ? t('search_lang_auto') : lang === 'en' ? t('search_lang_english') : lang === 'fr' ? t('search_lang_french') : t('search_lang_german')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      {t('search_source_title')}
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {SEARCH_SOURCES.map(src => (
                        <button
                          key={src.value}
                          onClick={() => setSearchSource(src.value)}
                          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                            searchSource === src.value
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-200 dark:border-gray-600'
                          }`}
                        >
                          {src.favicon && (
                            <img
                              src={src.favicon}
                              alt={src.label}
                              className="w-4 h-4 rounded-sm object-contain flex-shrink-0"
                            />
                          )}
                          {src.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
                    <div className="flex items-center gap-2 mb-2">
                      <Clock size={14} className="text-gray-500 dark:text-gray-400 flex-shrink-0" />
                      <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t('filter_time_label')}
                      </label>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {timeOptions.map(opt => (
                        <button
                          key={opt.value}
                          onClick={() => setTimeFilter(opt.value)}
                          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                            timeFilter === opt.value
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-200 dark:border-gray-600'
                          }`}
                        >
                          {t(opt.labelKey)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
                    <div className="flex items-center gap-2 mb-2">
                      <MapPin size={14} className="text-gray-500 dark:text-gray-400 flex-shrink-0" />
                      <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t('filter_region_label')}
                      </label>
                    </div>
                    {selectedRegion && (
                      <div className="flex items-center gap-2 mb-2 px-3 py-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-100 dark:border-blue-800/30">
                        <span className="text-base">{REGIONS.find(r => r.code === selectedRegion)?.flag}</span>
                        <span className="text-sm font-medium text-blue-700 dark:text-blue-300 flex-1">
                          {t(REGIONS.find(r => r.code === selectedRegion)?.labelKey || '')}
                        </span>
                        <button onClick={() => setSelectedRegion('')} className="p-0.5 text-blue-600 dark:text-blue-400 hover:text-blue-800 rounded-full">
                          <X size={14} className="flex-shrink-0" />
                        </button>
                      </div>
                    )}
                    <div className="max-h-40 overflow-y-auto space-y-0.5">
                      <button
                        onClick={() => setSelectedRegion('')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                          selectedRegion === ''
                            ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white font-medium shadow-sm'
                            : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50'
                        }`}
                      >
                        <span className="text-base">{'\u{1F310}'}</span>
                        <span className="flex-1 text-left">{t('filter_region_default')}</span>
                        {selectedRegion === '' && <Check size={14} className="text-blue-600 flex-shrink-0" />}
                      </button>
                      {REGIONS.map(region => (
                       <button
                          key={region.code}
                          onClick={() => setSelectedRegion(region.code)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                            selectedRegion === region.code
                              ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white font-medium shadow-sm'
                              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50'
                          }`}
                        >
                         <span className="text-base">{region.flag}</span>
                          <span className="flex-1 text-left">{t(region.labelKey)}</span>
                          {selectedRegion === region.code && <Check size={14} className="text-blue-600 flex-shrink-0" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    {t('themeMode')}
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setTheme('light')}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                        theme === 'light'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-200 dark:border-gray-600'
                      }`}
                    >
                      <Sun size={14} className="flex-shrink-0" />
                      {t('lightMode')}
                    </button>
                    <button
                      onClick={() => setTheme('dark')}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                        theme === 'dark'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-200 dark:border-gray-600'
                      }`}
                    >
                      <Moon size={14} className="flex-shrink-0" />
                      {t('darkMode')}
                    </button>
                    <button
                      onClick={() => setTheme('system')}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                        theme === 'system'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-200 dark:border-gray-600'
                      }`}
                    >
                      <Monitor size={14} className="flex-shrink-0" />
                      {t('systemMode')}
                    </button>
                  </div>
                </div>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !showResultImages;
                      setShowResultImages(next);
                      localStorage.setItem('search_show_result_images', next.toString());
                      syncSearchSettings();
                    }}
                    className="relative w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-4 pr-16 border border-gray-200 dark:border-gray-700 text-left"
                  >
                    <div className="text-sm font-medium text-gray-700 dark:text-gray-300 leading-snug">
                     {t('se_show_images')}
                    </div>
                    <span className="inline-block mt-1.5 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700/50 rounded-md leading-none">
                      {t('se_experimental')}
                    </span>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
                      {t('se_show_images_desc')}
                    </p>
                    <span
                      className={`absolute top-4 right-4 inline-flex h-6 w-11 rounded-full border-2 border-transparent transition-colors duration-200 ${
                        showResultImages ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                      }`}
                      role="switch"
                      aria-checked={showResultImages}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-200 ${showResultImages ? 'translate-x-5' : 'translate-x-0'}`} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !showAutoSuggestions;
                      setShowAutoSuggestions(next);
                      localStorage.setItem('search_show_autosuggestions', next.toString());
                      if (!next) { setSuggestions([]); setShowSuggestions(false); }
                      syncSearchSettings();
                    }}
                    className="relative w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-4 pr-16 border border-gray-200 dark:border-gray-700 text-left"
                  >
                    <div className="text-sm font-medium text-gray-700 dark:text-gray-300 leading-snug">
                      {t('se_search_suggestions')}
                    </div>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
                      {t('se_search_suggestions_desc')}
                    </p>
                    <span
                      className={`absolute top-4 right-4 inline-flex h-6 w-11 rounded-full border-2 border-transparent transition-colors duration-200 ${
                        showAutoSuggestions ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                      }`}
                      role="switch"
                      aria-checked={showAutoSuggestions}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-200 ${showAutoSuggestions ? 'translate-x-5' : 'translate-x-0'}`} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !showPlaces;
                      setShowPlaces(next);
                      localStorage.setItem('search_show_places', next.toString());
                      syncSearchSettings();
                    }}
                    className="relative w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-4 pr-16 border border-gray-200 dark:border-gray-700 text-left"
                  >
                    <div className="text-sm font-medium text-gray-700 dark:text-gray-300 leading-snug">
                      {t('se_show_places')}
                    </div>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
                      {t('se_show_places_desc')}
                    </p>
                    <span
                      className={`absolute top-4 right-4 inline-flex h-6 w-11 rounded-full border-2 border-transparent transition-colors duration-200 ${
                        showPlaces ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                      }`}
                      role="switch"
                      aria-checked={showPlaces}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-200 ${showPlaces ? 'translate-x-5' : 'translate-x-0'}`} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !includeNews;
                      setIncludeNews(next);
                      localStorage.setItem('search_include_news', next.toString());
                      syncSearchSettings();
                    }}
                    className="relative w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-4 pr-16 border border-gray-200 dark:border-gray-700 text-left"
                  >
                    <div className="text-sm font-medium text-gray-700 dark:text-gray-300 leading-snug">
                      {t('se_include_news')}
                    </div>
                    <span className="inline-block mt-1.5 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700/50 rounded-md leading-none">
                      {t('se_experimental')}
                    </span>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-2"> {t('se_include_news_desc')}</p>
                    <span
                      className={`absolute top-4 right-4 inline-flex h-6 w-11 rounded-full border-2 border-transparent transition-colors duration-200 ${
                        includeNews ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                      }`}
                      role="switch"
                      aria-checked={includeNews}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-200 ${includeNews ? 'translate-x-5' : 'translate-x-0'}`} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !includeSports;
                      setIncludeSports(next);
                      localStorage.setItem('search_include_sports', next.toString());
                      syncSearchSettings();
                    }}
                    className="relative w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-4 pr-16 border border-gray-200 dark:border-gray-700 text-left"
                  >
                    <div className="text-sm font-medium text-gray-700 dark:text-gray-300 leading-snug">
                       {t('se_include_sports')}
                    </div>
                    <span className="inline-block mt-1.5 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700/50 rounded-md leading-none">
                      {t('se_experimental')}
                    </span>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">{t('se_include_sports_desc')}</p>
                    <span
                      className={`absolute top-4 right-4 inline-flex h-6 w-11 rounded-full border-2 border-transparent transition-colors duration-200 ${
                        includeSports ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                      }`}
                      role="switch"
                      aria-checked={includeSports}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-200 ${includeSports ? 'translate-x-5' : 'translate-x-0'}`} />
                    </span>
                  </button>

                  {!isNative && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !showQueryInUrl;
                      setShowQueryInUrl(next);
                      localStorage.setItem('search_show_query_in_url', next.toString());
                      syncSearchSettings();
                      if (isStandalone && hasSearched) {
                        const url = new URL(window.location.href);
                        if (next && query) {
                          url.searchParams.set('q', query);
                        } else {
                          url.searchParams.delete('q');
                        }
                        window.history.replaceState({ search: true }, '', url.toString());
                      }
                    }}
                    className="relative w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-4 pr-16 border border-gray-200 dark:border-gray-700 text-left"
                  >
                    <div className="text-sm font-medium text-gray-700 dark:text-gray-300 leading-snug">
                      {t('se_show_query_in_url')}
                    </div>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
                      {t('se_show_query_in_url_desc')}
                    </p>
                    <span
                      className={`absolute top-4 right-4 inline-flex h-6 w-11 rounded-full border-2 border-transparent transition-colors duration-200 ${
                        showQueryInUrl ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                      }`}
                      role="switch"
                      aria-checked={showQueryInUrl}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-200 ${showQueryInUrl ? 'translate-x-5' : 'translate-x-0'}`} />
                    </span>
                  </button>
                  )}

                {!isNative && (
                  <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
                    <div className="flex items-center gap-2 mb-2">
                      <ExternalLink size={14} className="text-gray-500 dark:text-gray-400 flex-shrink-0" />
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t('search_link_target_label')}
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleOpenLinksInNewTabChange(false)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                          !openLinksInNewTab
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-200 dark:border-gray-600'
                        }`}
                      >
                        {t('search_link_target_same')}
                      </button>
                      <button
                        onClick={() => handleOpenLinksInNewTabChange(true)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                          openLinksInNewTab
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-200 dark:border-gray-600'
                        }`}
                      >
                        {t('search_link_target_new')}
                      </button>
                    </div>
                  </div>
                )}

                  <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        {cloudSyncActive ? (
                          <Cloud size={15} className="text-green-500 flex-shrink-0" />
                        ) : (
                          <CloudOff size={15} className="text-gray-400 dark:text-gray-500 flex-shrink-0" />
                        )}
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                          {t('searchengine_settings_backup')}
                        </span>
                      </div>
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700/50 rounded-md leading-none uppercase">
                        PRO
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mb-3 leading-relaxed">
                      {t('searchengine_sync_desc')}
                    </p>
                    {cloudSyncActive ? (
                      <button
                        onClick={() => {
                          setIsSyncingManually(true);
                          syncToCloud().catch(() => {}).finally(() => setIsSyncingManually(false));
                        }}
                        disabled={isSyncingManually}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-700/50 transition-colors hover:bg-green-100 dark:hover:bg-green-900/30"
                      >
                        {isSyncingManually ? (
                          <Loader2 size={14} className="animate-spin flex-shrink-0" />
                        ) : (
                          <Cloud size={14} className="flex-shrink-0" />
                        )}
                       {isSyncingManually ? t('cloud_syncing_in_progress') : t('searchengine_sync_active')}
                      </button>
                    ) : hasProKey ? (
                      <button
                        onClick={() => setShowCloudSyncOverlay(true)}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-700/50 transition-colors hover:bg-orange-100 dark:hover:bg-orange-900/30"
                      >
                        <CloudOff size={14} className="flex-shrink-0" />
                       {t('searchengine_sync_inactive')}
                      </button>
                    ) : (
                      <button
                        onClick={() => window.dispatchEvent(new CustomEvent('showProOverlay'))}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-600 transition-colors hover:bg-gray-100 dark:hover:bg-gray-600"
                      >
                        <Cloud size={14} className="flex-shrink-0" />
                        {t('searchengine_sync_inactive')}
                      </button>
                    )}
                  </div>

                  <div className="flex justify-center pt-2">
                    <button
                      onClick={() => setShowSettings(false)}
                      className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
                    >
                      <X size={16} className="flex-shrink-0" />
                      {t('modal_close')}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <SearchLanding infoRef={infoSectionRef} onScrollToInfo={scrollToInfo} />
          </div>
        </div>
      ) : (
        <>
          <div
            className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700"
            style={{ paddingTop }}
          >
            <div className="max-w-3xl mx-auto px-4"> 
              <div className="flex items-center py-3">
                <div 
                    className={`flex items-center gap-0.5 flex-shrink-0 mr-3`}
                >
                    <button 
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={handleBackInteraction}
                        className="min-[450px]:hidden p-1 -ml-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
                    >
                        <ChevronLeft size={26} className="flex-shrink-0" />
                    </button>
                    <button 
                        onClick={handleNewSearch} 
                        className={`flex-shrink-0 transition-all duration-300 ease-in-out ${isTopInputFocused ? 'max-w-0 opacity-0 ml-0 overflow-hidden' : 'max-w-[40px] opacity-100'}`}
                    >
                        <img src="/assets/logo/xprivo-search-app.png" alt="xPrivo" className="w-8 h-8 rounded-lg" />
                    </button>
                </div>
                <div ref={topSearchBarRef} className="flex-1 relative min-w-0 transition-all duration-300">
                  <div className="flex items-center bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-full px-4 py-2">
                    <input
                      ref={topInputRef}
                      type="text"
                      value={query}
                      onChange={(e) => handleQueryChange(e.target.value)}
                      onKeyDown={handleKeyDown}
                      onBlur={() => {
                          setIsTopInputFocused(false);
                          if (blurFromKeyboardDismissRef.current) return;
                          setTimeout(() => {
                            if (!blurFromKeyboardDismissRef.current) setShowSuggestions(false);
                          }, 150);
                      }}
                      onFocus={() => {
                          setIsTopInputFocused(true);
                          if (query.trim()) {
                            if (suggestions.length > 0) {
                              setShowSuggestions(true);
                            } else if (showAutoSuggestions) {
                              fetchSuggestions(query.trim(), true);
                            }
                          }
                      }}
                      autoCapitalize="none"
                      enterKeyHint="search"
                      disabled={searchBlocked}
                      className="flex-1 min-w-0 bg-transparent text-gray-900 dark:text-white outline-none text-sm disabled:cursor-not-allowed"
                    />
                    {query && (
                      <button 
                        onClick={() => { 
                            abortSearch(); 
                            setQuery(''); 
                            setSuggestions([]); 
                            setShowSuggestions(false);
                            topInputRef.current?.focus();
                        }} 
                        className="flex-shrink-0 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                      >
                        <X size={16} className="flex-shrink-0" />
                      </button>
                    )}
                    <div className="flex-shrink-0 w-px h-5 bg-gray-200 dark:bg-gray-600 mx-2" />
                    <button
                      onClick={() => handleSearch()}
                      disabled={!query.trim() || searchBlocked}
                      className="flex-shrink-0 text-blue-600 dark:text-blue-400 hover:text-blue-700 disabled:text-gray-300 dark:disabled:text-gray-600"
                    >
                      <Search size={18} className="flex-shrink-0" />
                    </button>
                  </div>
                  <SearchSuggestions
                    suggestions={suggestions}
                    isVisible={showSuggestions && hasSearched}
                    onSelect={onSelectSuggestion}
                    highlightedIndex={suggestionHighlight}
                    onHighlightChange={setSuggestionHighlight}
                    onShowAllBangs={() => { setShowSuggestions(false); setShowQuickSearchModal(true); }}
                    onShowAllShortcuts={() => { setShowSuggestions(false); setShowShortcutsModal(true); }}
                    t={t}
                  />
                </div>
              </div>
              <div className="flex items-center gap-1 pb-2 overflow-x-auto scrollbar-hide">
                {categoryChips.map(chip => (
                  <button
                    key={chip.type}
                    onClick={() => handleSearchTypeChange(chip.type)}
                    className={`flex-shrink-0 px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                      searchType === chip.type
                        ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-700'
                        : 'text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
                    }`}
                  >
                    {t(chip.labelKey, chip.labelKey === 'search_cat_images' ? 'Images' : undefined)}
                  </button>
                ))}
                <div className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1 flex-shrink-0" />
                <div className="relative flex-shrink-0">
                  <button
                    onClick={() => setShowFilters(true)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm transition-colors ${
                      hasActiveFilters
                        ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-700'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                    }`}
                  >
                    <SlidersHorizontal size={14} className="flex-shrink-0" />
                   <span>{t('search_filter_button')}</span>
                    {hasActiveFilters && (
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                    )}
                  </button>
                </div>
                <div className="relative flex-shrink-0">
                  <button
                    onClick={() => setShowLanguageOverlay(true)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm transition-colors ${
                      searchLanguage !== 'auto'
                        ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-700'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                    }`}
                  >
                    <Languages size={14} className="flex-shrink-0" />
                    <span>{t('search_language')}</span>
                    {searchLanguage !== 'auto' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                    )}
                  </button>
                </div>
                <div className="relative flex-shrink-0">
                  <button
                    onClick={() => setShowSourceOverlay(true)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm transition-colors ${
                      searchSource !== ''
                        ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-700'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                    }`}
                  >
                    {searchSource ? (
                      <img src={SEARCH_SOURCES.find(s => s.value === searchSource)?.favicon} alt="" className="w-3.5 h-3.5 rounded-sm object-contain flex-shrink-0" />
                    ) : (
                      <Newspaper size={14} className="flex-shrink-0" />
                    )}
                    <span>{searchSource ? SEARCH_SOURCES.find(s => s.value === searchSource)?.label : t('search_source_label')}</span>
                    {searchSource !== '' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <SearchFilters
            timeFilter={timeFilter}
            onTimeFilterChange={(f) => handleFilterChange(f, selectedRegion)}
            selectedRegion={selectedRegion}
            onRegionChange={(r) => handleFilterChange(timeFilter, r)}
            isOpen={showFilters}
            onClose={() => setShowFilters(false)}
          />

          <div ref={resultsScrollRef} className="flex-1 overflow-y-auto">
            <div className={`mx-auto px-4 pb-8 ${searchType === 'images' || (financialData && !showCurrencyConverter) || (newsResults.length > 0 && searchType !== 'news') || sportsResults.length > 0 || footballGames.length > 0 || (placeData && !weatherData) || aiNewsResults.length > 0 ? 'max-w-7xl' : 'max-w-3xl'}`}>
              {searchMode === 'ai' && searchType === 'all' && (aiResponse || isAiStreaming || isSearching) && !aiSkippedForCurrentSearch && (
                <div className="mt-4">
                  <AIResponseBox
                    response={aiResponse}
                    isStreaming={isAiStreaming || isSearching}
                    onFollowUp={handleOpenFollowUp}
                    query={query}
                    searchResults={currentSearchContext}
                  />
                  {aiPrivate && aiResponse && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-green-600 dark:text-green-400">
                      <Lock size={12} className="flex-shrink-0" />{t('chatinput_conversation_encrypted')}
                    </p>
                  )}
                </div>
              )}

              {searchMode === 'ai' && searchType === 'all' && aiSkippedForCurrentSearch && !aiResponse && !isAiStreaming && searchResults.length > 0 && (
                <div className="mt-4 mb-2">
                  <button
                    onClick={handleAskAi}
                    className="w-full py-3 flex items-center justify-center gap-2.5 text-sm font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-2xl transition-colors"
                  >
                    <Sparkles size={16} className="flex-shrink-0" />
                    <span>{t('search_ask_ai')}</span>
                  </button>
                </div>
              )}

              {isLoadingRelated && searchResults.length > 0 && relatedSearches.length === 0 && (
                <div className="mt-3 mb-1 animate-pulse">
                  <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-16 mb-1.5" />
                  <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
                    {[72, 92, 64, 100, 80].map((w, i) => (
                      <div key={i} className="flex-shrink-0 h-7 bg-gray-100 dark:bg-gray-800 rounded-lg" style={{ width: `${w}px` }} />
                    ))}
                  </div>
                </div>
              )}

              {relatedSearches.length > 0 && searchResults.length > 0 && (
                <div className="mt-3 mb-1">
                  <p className="text-[11px] text-gray-400 dark:text-gray-500 mb-1.5">{t('search_related')}</p>
                  <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
                    {relatedSearches.map((rs, i) => (
                      <button
                        key={i}
                        onClick={() => onSelectSuggestion(rs)}
                        className="flex-shrink-0 px-2.5 py-1 text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/60 border border-gray-200/70 dark:border-gray-700/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700/60 hover:text-gray-700 dark:hover:text-gray-300 transition-colors whitespace-nowrap"
                      >
                        {rs}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className={`${searchType !== 'images' && ((financialData && !showCurrencyConverter) || (newsResults.length > 0 && searchType !== 'news') || sportsResults.length > 0 || footballGames.length > 0 || (placeData && !weatherData) || aiNewsResults.length > 0) ? 'lg:flex lg:gap-6 lg:items-start' : ''}`}>
                <div className={searchType === 'images' ? 'w-full' : 'flex-1 min-w-0 max-w-3xl'}>

              {showCalculator && (
                <CalculatorWidget initialExpression={calculatorExpression} />
              )}

              {showStopwatch && (
                <StopwatchTimerWidget
                  initialMode={stopwatchMode}
                  initialDuration={timerDuration}
                  t={t}
                />
              )}

              {showUnitConverter && (
                <UnitConverterWidget initialConversion={unitConversion} t={t} />
              )}

              {showCurrencyConverter && financialData && (
                <CurrencyConverterWidget
                  item={financialData}
                  initialAmount={converterFromAmount}
                  initialFromCurrency={converterFromCurrency}
                />
              )}

              {!showCurrencyConverter && financialData && searchType !== 'images' && (
                <div className="lg:hidden mt-4">
                  <FinancialWidget item={financialData} />
                </div>
              )}

              {newsResults.length > 0 && searchType !== 'news' && searchType !== 'images' && (
                <div className="lg:hidden">
                  <NewsResultsWidget articles={newsResults} openLinksInNewTab={openLinksInNewTab} onMoreNews={() => handleSearchTypeChange('news')} />
                </div>
              )}

              {aiNewsResults.length > 0 && searchMode === 'ai' && searchType === 'all' && newsResults.length === 0 && (
                <div className="lg:hidden">
                  <AINewsWidget items={aiNewsResults} openLinksInNewTab={openLinksInNewTab} />
                </div>
              )}

              {sportsResults.length > 0 && searchType !== 'images' && (
                <div className="lg:hidden">
                  <SportsResultsWidget results={sportsResults} openLinksInNewTab={openLinksInNewTab} onParticipantSearch={(q) => { setQuery(q); handleSearch(q); }} t={t} />
                </div>
              )}

              {footballGames.length > 0 && searchType === 'all' && (
                <div className="lg:hidden">
                  <FootballGamesWidget games={footballGames} userLang={getEffectiveLang()} openLinksInNewTab={openLinksInNewTab} />
                </div>
              )}

              {weatherData && searchType === 'all' && (
                <WeatherWidget data={weatherData}
                t={t} />
              )}

              {placeData && searchType === 'all' && !weatherData && (
                <div className="lg:hidden">
                  <PlaceWidget
                    data={placeData}
                    onVenueSearch={(q) => { setQuery(q); handleSearch(q); }}
                  />
                </div>
              )}

              {!weatherData && !showCalculator && !showStopwatch && !showUnitConverter && !showCurrencyConverter && searchType === 'all' && financialData?.asset_type !== 'currency' && (suggestionKnowledge || ogImages.length > 0) && (isSearching || searchResults.length > 0) && (
                <KnowledgeGraph
                  ogImages={ogImages}
                  userLang={getEffectiveLang()}
                  searchResults={searchResults}
                  openLinksInNewTab={openLinksInNewTab}
                  fallbackKnowledge={suggestionKnowledge}
                />
              )}

              {isSearching && !searchResults.length && (
                <SearchSkeleton type={searchType === 'images' ? 'images' : 'web'} />
              )}

              {sponsoredAds.length > 0 && searchResults.length > 0 && (
                <div className="mt-4 mb-2">
                  {sponsoredAds.map(ad => (
                    <SearchSponsoredCard key={ad.id} ad={ad} />
                  ))}
                </div>
              )}

              {searchType === 'images' && imageLocked && !isSearching && (
                <ImageSearchLocked
                  images={extractKnowledgeImages(ogImages as any[])}
                  reason={imageLocked}
                  title={t('searchengine_images_pro_only')}
                  text={imageLocked === 'high_demand' ? t('searchengine_images_high_demand') : t('searchengine_images_pro_only')}
                  upgradeLabel={t('memory_get_pro')}
                  onUpgrade={() => window.dispatchEvent(new CustomEvent('showProOverlay'))}
                  onOpen={(img) => openImageLink(img.url, img.title)}
                />
              )}

              {searchType === 'images' && searchResults.length > 0 && (() => {
                const kgImages: Array<{ imageUrl: string; url: string; title: string; hostname: string; favicon_url: string }> = [];
                if (ogImages.length > 0) {
                  const seenKg = new Set<string>();
                  for (const entry of ogImages) {
                    let imgUrl = (entry.og as any)?.image as string | undefined;
                    let srcUrl = ((entry.og as any)?.url as string) || entry.url;
                    let title = (entry.og as any)?.title as string | undefined;
                    if (!imgUrl) {
                      for (const k of Object.keys(entry).filter(k => k !== 'url' && k !== 'og')) {
                        const e = entry[k] as any;
                        if (e?.og?.image) { imgUrl = e.og.image; srcUrl = e.og.url || srcUrl; title = e.og.title || title; break; }
                      }
                    }
                    if (imgUrl && !seenKg.has(imgUrl)) {
                      seenKg.add(imgUrl);
                      let hostname = '';
                      try { hostname = new URL(srcUrl).hostname; } catch {}
                      kgImages.push({ imageUrl: imgUrl, url: srcUrl, title: title || '', hostname, favicon_url: `https://degoogled.xprivo.com/${hostname}` });
                    }
                  }
                }

                const apiImages: any[] = searchResults.filter((img: any) => {
                  const src = img.imageUrl || img.og_image || '';
                  return !!src && !failedImageUrls.has(src);
                });
                const first3 = apiImages.slice(0, 3);
                const rest = apiImages.slice(3);
                const kgFiltered = kgImages.filter(kg => !!kg.imageUrl && !failedImageUrls.has(kg.imageUrl));
                const adItems: any[] = imageAds.filter(ad => !!ad.image_url && !failedImageUrls.has(ad.image_url)).map(ad => ({
                  id: ad.id,
                  imageUrl: ad.image_url,
                  url: ad.target_url,
                  title: ad.sponsored_title || '',
                  hostname: ad.visible_url || '',
                  favicon_url: ad.favicon || '',
                  spons: true,
                }));
                const raw: any[] = [...adItems, ...first3, ...kgFiltered, ...rest];

                const seenUrls = new Set<string>();
                const combined = raw.filter(img => {
                  const src = img.imageUrl || img.og_image || '';
                  if (!src) return false;
                  const u = img.url || '';
                  if (!u || seenUrls.has(u)) return false;
                  seenUrls.add(u);
                  return true;
                });

                return (
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 pb-8">
                    {combined.map((img: any, index) => {
                      const imgSrc = img.imageUrl || img.og_image || '';
                      const isSpons = img.spons === true;
                      return (
                        <div key={`${img.url}-${index}`} className="group cursor-pointer" onClick={() => isSpons ? openImageLink(img.url, img.title) : setActiveImageIndex(index)}>
                          <div className="aspect-square rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 mb-2 border border-gray-200 dark:border-gray-700">
                            <img
                              src={imgSrc}
                              alt={img.title}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              onError={() => { if (imgSrc) handleImageError(imgSrc); }}
                            />
                          </div>
                          <div className="flex items-center gap-1.5 mb-1 px-1">
                            <img
                              src={img.favicon_url}
                              alt=""
                              className="w-3 h-3 rounded-sm flex-shrink-0"
                              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                            />
                            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 truncate">{img.hostname}</span>
                          </div>
                          <h3 className="text-sm font-medium text-gray-900 dark:text-gray-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate px-1">{img.title}</h3>
                          {isSpons && <p className="text-[12px] text-gray-400 dark:text-gray-500 px-1 mt-0.5">{t('searchengine_sponsored')}</p>}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {searchType === 'images' && activeImageIndex !== null && createPortal((() => {
                const kgImages: Array<{ imageUrl: string; url: string; title: string; hostname: string; favicon_url: string }> = [];
                if (ogImages.length > 0) {
                  const seenKg = new Set<string>();
                  for (const entry of ogImages) {
                    let imgUrl = (entry.og as any)?.image as string | undefined;
                    let srcUrl = ((entry.og as any)?.url as string) || entry.url;
                    let title = (entry.og as any)?.title as string | undefined;
                    if (!imgUrl) {
                      for (const k of Object.keys(entry).filter(k => k !== 'url' && k !== 'og')) {
                        const e = entry[k] as any;
                        if (e?.og?.image) { imgUrl = e.og.image; srcUrl = e.og.url || srcUrl; title = e.og.title || title; break; }
                      }
                    }
                    if (imgUrl && !seenKg.has(imgUrl)) {
                      seenKg.add(imgUrl);
                      let hostname = '';
                      try { hostname = new URL(srcUrl).hostname; } catch {}
                      kgImages.push({ imageUrl: imgUrl, url: srcUrl, title: title || '', hostname, favicon_url: `https://degoogled.xprivo.com/${hostname}` });
                    }
                  }
                }
                const apiImages: any[] = searchResults.filter((img: any) => {
                  const src = img.imageUrl || img.og_image || '';
                  return !!src && !failedImageUrls.has(src);
                });
                const adItems: any[] = imageAds.filter(ad => !!ad.image_url && !failedImageUrls.has(ad.image_url)).map(ad => ({
                  id: ad.id,
                  imageUrl: ad.image_url,
                  url: ad.target_url,
                  title: ad.sponsored_title || '',
                  hostname: ad.visible_url || '',
                  favicon_url: ad.favicon || '',
                  spons: true,
                }));
                const raw: any[] = [...adItems, ...apiImages.slice(0, 3), ...kgImages.filter(kg => !!kg.imageUrl && !failedImageUrls.has(kg.imageUrl)), ...apiImages.slice(3)];
                const seenUrls = new Set<string>();
                const combined: any[] = raw.filter(img => {
                  const src = img.imageUrl || img.og_image || '';
                  if (!src) return false;
                  const u = img.url || '';
                  if (!u || seenUrls.has(u)) return false;
                  seenUrls.add(u);
                  return true;
                });
                const activeImg = combined[activeImageIndex];
                if (!activeImg) return null;
                const imgSrc = activeImg.imageUrl || activeImg.og_image || '';
                const isSpons = activeImg.spons === true;
                return (
                  <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm" onClick={() => setActiveImageIndex(null)}>
                    <div className="relative max-w-2xl w-[calc(100%-32px)] bg-white dark:bg-gray-900 rounded-2xl overflow-hidden shadow-2xl" onClick={e => e.stopPropagation()}>
                      <button onClick={() => setActiveImageIndex(null)} className="absolute top-3 right-4 z-10 w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 bg-black/40 hover:bg-black/60 text-white rounded-full flex items-center justify-center transition-colors">
                        <X size={16} />
                      </button>
                      {combined.length > 1 && (
                        <>
                          <button onClick={() => setActiveImageIndex(i => i !== null ? (i - 1 + combined.length) % combined.length : 0)} className="absolute left-3 top-[calc(50%-40px)] -translate-y-1/2 z-10 w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 bg-black/40 hover:bg-black/60 text-white rounded-full flex items-center justify-center transition-colors">
                            <ChevronLeft size={16} />
                          </button>
                          <button onClick={() => setActiveImageIndex(i => i !== null ? (i + 1) % combined.length : 0)} className="absolute right-3 top-[calc(50%-40px)] -translate-y-1/2 z-10 w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 bg-black/40 hover:bg-black/60 text-white rounded-full flex items-center justify-center transition-colors">
                            <ChevronRight size={16} />
                          </button>
                        </>
                      )}
                     <img 
  src={imgSrc} 
  alt={activeImg.title} 
  className="w-full max-h-[55vh] object-contain bg-gray-100 dark:bg-gray-800 select-auto" 
  style={{ 
    WebkitTouchCallout: 'default',
    userSelect: 'auto', 
    pointerEvents: 'auto'      
  }}
  onError={() => { if (imgSrc) handleImageError(imgSrc); setActiveImageIndex(null); }} 
  onContextMenu={(e) => e.stopPropagation()}
/>
                      {isNative ? (
                        <button className="block w-full px-4 pt-3 pb-4 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors text-left group/link" onClick={() => openImageLink(activeImg.url, activeImg.title)}>
                          <div className="flex items-center gap-2 mb-1.5">
                            <img src={activeImg.favicon_url} alt="" className="w-4 h-4 rounded-sm object-cover border border-gray-200 dark:border-gray-700 flex-shrink-0" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                            <span className="text-xs text-gray-400 dark:text-gray-500 truncate">{activeImg.hostname}</span>
                          </div>
                          {activeImg.title && <p className="text-sm font-semibold text-gray-900 dark:text-white leading-snug group-hover/link:text-blue-700 dark:group-hover/link:text-blue-400 transition-colors">{activeImg.title}</p>}
                          {isSpons && <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5">{t('searchengine_ad')}</p>}
                          <div className="flex items-center gap-1.5 mt-2 text-xs font-medium text-blue-600 dark:text-blue-400">
                            <ExternalLink size={12} className="flex-shrink-0" />
                            <span>{t('knowledge_view_website')}</span>
                          </div>
                        </button>
                      ) : (
                        <a href={activeImg.url} target={openLinksInNewTab ? '_blank' : '_self'} rel="noopener noreferrer" className="block w-full px-4 pt-3 pb-4 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors text-left group/link no-underline">
                          <div className="flex items-center gap-2 mb-1.5">
                            <img src={activeImg.favicon_url} alt="" className="w-4 h-4 rounded-sm object-cover border border-gray-200 dark:border-gray-700 flex-shrink-0" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                            <span className="text-xs text-gray-400 dark:text-gray-500 truncate">{activeImg.hostname}</span>
                          </div>
                          {activeImg.title && <p className="text-sm font-semibold text-gray-900 dark:text-white leading-snug group-hover/link:text-blue-700 dark:group-hover/link:text-blue-400 transition-colors">{activeImg.title}</p>}
                          {isSpons && <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5">{t('searchengine_ad')}</p>}
                          <div className="flex items-center gap-1.5 mt-2 text-xs font-medium text-blue-600 dark:text-blue-400">
                            <ExternalLink size={12} className="flex-shrink-0" />
                            <span>{t('knowledge_view_website')}</span>
                          </div>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })(), document.body)}

           
              {searchType !== 'images' && searchResults.length > 0 && (
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {searchResults.map((result, index) => (
                    <SearchResultCard key={`${result.url}-${index}`} result={result} openLinksInNewTab={openLinksInNewTab} language={language} />
                  ))}
                </div>
              )}
                  

              {canLoadMore && !isSearching && (
                <button
                  onClick={handleLoadMore}
                  disabled={isLoadingMore}
                  className="w-full py-3 mt-4 text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-xl border border-gray-200 dark:border-gray-700 transition-colors flex items-center justify-center gap-2"
                >
                  {isLoadingMore ? (
                    <Loader2 size={16} className="animate-spin flex-shrink-0" />
                  ) : (
                    t('search_load_more')
                  )}
                </button>
              )}

              {relatedSearches.length > 0 && searchResults.length > 0 && (
                <div className="mt-8 pt-4 border-t border-gray-100 dark:border-gray-800">
                  <div className="flex items-center gap-2 mb-3">
                     <Search size={16} className="text-gray-400" />
                     <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        {t('search_related')}
                     </h3>
                  </div>
                  
                  <div className="flex flex-wrap gap-2.5">
                    {relatedSearches.map((rs, i) => (
                      <button
                        key={i}
                        onClick={() => onSelectSuggestion(rs)}
                        className="px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-gray-800/80 hover:bg-blue-50 dark:hover:bg-blue-900/30 hover:text-blue-600 dark:hover:text-blue-400 rounded-full transition-all duration-200 text-left"
                      >
                        {rs}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchBlocked && hasSearched && (
                <div className="mt-6 flex items-center justify-center gap-2 py-10 text-amber-600 dark:text-amber-400">
                  <Lock size={18} className="flex-shrink-0" />
                  <p className="text-sm font-medium">{t('team_search_blocked')}</p>
                </div>
              )}

              {hasSearched && !isSearching && searchResults.length === 0 && !aiResponse && !searchBlocked && !(searchType === 'images' && imageLocked) && (
                <div className="text-center py-12">
                  <p className="text-gray-500 dark:text-gray-400">{t('search_no_results')}</p>
                </div>
              )}

              {hasSearched && !isSearching && (
                <SearchResultsFooter language={language} t={t} onOpenChat={onClose} />
              )}

                </div>

                {searchType !== 'images' && ((financialData && !showCurrencyConverter) || (newsResults.length > 0 && searchType !== 'news') || sportsResults.length > 0 || footballGames.length > 0 || (placeData && !weatherData) || (aiNewsResults.length > 0 && searchMode === 'ai')) ? (
                  <div className="hidden lg:block lg:w-[360px] xl:w-[400px] lg:flex-shrink-0 lg:mt-4">
                    <div className="lg:sticky lg:top-4 space-y-0">
                      {placeData && !weatherData && (
                        <PlaceWidget
                          data={placeData}
                          onVenueSearch={(q) => { setQuery(q); handleSearch(q); }}
                        />
                      )}
                      {financialData && !showCurrencyConverter && (
                        <FinancialWidget item={financialData} />
                      )}
                      {footballGames.length > 0 && (
                        <FootballGamesWidget games={footballGames} userLang={getEffectiveLang()} openLinksInNewTab={openLinksInNewTab} />
                      )}
                      {newsResults.length > 0 && searchType !== 'news' && (
                        <NewsResultsWidget articles={newsResults} openLinksInNewTab={openLinksInNewTab} onMoreNews={() => handleSearchTypeChange('news')} />
                      )}
                      {aiNewsResults.length > 0 && searchMode === 'ai' && searchType === 'all' && newsResults.length === 0 && (
                        <AINewsWidget items={aiNewsResults} openLinksInNewTab={openLinksInNewTab} />
                      )}
                      {sportsResults.length > 0 && (
                        <SportsResultsWidget results={sportsResults} openLinksInNewTab={openLinksInNewTab} onParticipantSearch={(q) => { setQuery(q); handleSearch(q); }} t={t} />
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </>
      )}

      {showFollowUpModal && (
        <FollowUpModal
          onClose={() => setShowFollowUpModal(false)}
          initialQuery={query}
          initialResponse={aiResponse}
          searchContext={currentSearchContext}
          conversationHistory={conversationHistory}
          onUpdateHistory={setConversationHistory}
          searchLanguage={getEffectiveLang()}
          market={getMarketCode()}
          source={searchSource}
          initialAds={sponsoredAds}
          e2ee={e2eeActive}
        />
      )}

      <LanguageOverlay
        isOpen={showLanguageOverlay}
        onClose={() => setShowLanguageOverlay(false)}
        selectedLanguage={searchLanguage}
        onLanguageChange={(lang) => {
          setSearchLanguage(lang);
          cacheRef.current = null;
          if (hasSearched && query.trim()) {
            if (searchMode === 'ai') {
              setAiSkippedForCurrentSearch(true);
              setAiResponse('');
              setTimeout(() => handleSearch(undefined, 'classic'), 50);
            } else {
              setTimeout(() => handleSearch(), 50);
            }
          }
        }}
      />

      <SourceOverlay
        isOpen={showSourceOverlay}
        onClose={() => setShowSourceOverlay(false)}
        selectedSource={searchSource}
        onSourceChange={(source) => {
          setSearchSource(source);
          cacheRef.current = null;
          if (hasSearched && query.trim()) {
            setTimeout(() => handleSearch(), 50);
          }
        }}
      />

     {showLanguageChangeOverlay && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowLanguageChangeOverlay(false)} />
          <div className="relative w-[calc(100%-20px)] max-w-[500px] bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-h-[70vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-center gap-2">
                <Languages size={16} className="text-gray-500 dark:text-gray-400 flex-shrink-0" />
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">{t('search_change_language')}</h3>
              </div>
              <button
                onClick={() => setShowLanguageChangeOverlay(false)}
                className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors flex-shrink-0"
              >
                <X size={16} className="flex-shrink-0" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-0.5">
              {appLanguageOptions.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => {
                    setLanguage(opt.value);
                    setShowLanguageChangeOverlay(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-colors ${
                    language === opt.value
                      ? 'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white font-medium'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                  }`}
                >
                  <span className="flex-1 text-left">{opt.label}</span>
                  {language === opt.value && <Check size={16} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showAIConsentOverlay && (
        <AIConsentOverlay
          onAccept={handleAIConsentAccept}
          onDecline={handleAIConsentDecline}
        />
      )}

      {showQuickSearchModal && (
        <QuickSearchModal
          onSelect={handleQuickSearchModalSelect}
          onClose={() => setShowQuickSearchModal(false)}
        />
      )}

      {showShortcutsModal && (
        <ShortcutsModal
          onSelect={handleShortcutModalSelect}
          onClose={() => setShowShortcutsModal(false)}
          t={t}
        />
      )}

      {showCloudSyncOverlay && (
        <CloudSyncOverlay
          onClose={() => setShowCloudSyncOverlay(false)}
          onActivated={() => setCloudSyncActive(true)}
        />
      )}
    </div>
  );
}