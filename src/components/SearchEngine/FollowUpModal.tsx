import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { 
  ArrowLeft, 
  ArrowUp, 
  Globe, 
  ExternalLink, 
  Sparkles, 
  ChevronRight, 
  X, 
  Brain, 
  Copy, 
  Check, 
  Pencil as Edit2, 
  Loader2, 
  Zap,
  ChevronLeft,
  Info,
  Lock
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { useReadingScale } from '../../hooks/useLocalStorage';
import ReactMarkdown from 'react-markdown'; 
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Keyboard } from '@capacitor/keyboard';
import { SETUP_CONFIG } from '../../config/setup';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { generatePrivateSearchKeyword, streamPrivateSearchAnswer } from '../../utils/privatemodeClient';

export function getHostname(url: string): string {
  try { return new URL(url).hostname; } catch { return ''; }
}

export function getDomain(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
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

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  display_url: string;
  hostname: string;
  favicon_url?: string;
  extra_snippets?: string[];
}

interface SponsoredAd {
  id: string;
  sponsored_title: string;
  sponsored_desc_1: string;
  sponsored_desc_2: string;
  sponsored_notice: string;
  save_text: string;
  url: string;
  visible_url: string;
  image: string;
  svg: string;
  advertiser_name: string;
}

interface ConversationMessage {
  role: string;
  content: string;
  links?: SearchResult[];
  ads?: SponsoredAd[];
}

interface FollowUpModalProps {
  onClose: () => void;
  initialQuery: string;
  initialResponse: string;
  searchContext: SearchResult[];
  conversationHistory: Array<{role: string, content: string}>;
  onUpdateHistory: (history: Array<{role: string, content: string}>) => void;
  searchLanguage: string;
  market: string;
  source: string;
  initialAds?: SponsoredAd[];
  e2ee?: boolean;
}

type CitationPopupState = {
  open: boolean;
  refs: number[];
  page: number;
  anchorEl: HTMLElement | null;
  sources: SearchResult[];
};

function truncateContent(content: string, maxLen = 300): string {
  if (content.length <= maxLen) return content;
  return content.slice(0, maxLen) + '...';
}

function trimHistory(history: Array<{role: string, content: string}>): Array<{role: string, content: string}> {
  return history.map((m, i) => {
    if (m.role === 'user') return { role: m.role, content: m.content };
    const distFromEnd = history.length - 1 - i;
    if (distFromEnd <= 2) return { role: m.role, content: truncateContent(m.content, 500) };
    if (distFromEnd <= 4) return { role: m.role, content: truncateContent(m.content, 200) };
    return { role: m.role, content: truncateContent(m.content, 100) };
  });
}

const AssistantMessageContent = React.memo(({ 
  content, 
  links, 
  onOpenPopup,
  handleNativeLink
}: { 
  content: string; 
  links?: SearchResult[]; 
  onOpenPopup: (el: HTMLElement, refs: number[], sources: SearchResult[]) => void;
  handleNativeLink: (e: React.MouseEvent, url: string, title?: string, favicon?: string) => void;
}) => {

  const components = useMemo(() => ({
    table: ({ children }: any) => (
      <div className="overflow-x-auto my-4 rounded-lg border border-gray-200 dark:border-gray-700 -mx-4 px-0">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 bg-white dark:bg-gray-800">{children}</table>
      </div>
    ),
    thead: ({ children }: any) => (<thead className="bg-gray-50 dark:bg-gray-700">{children}</thead>),
    th: ({ children }: any) => (<th className="px-4 py-3 min-w-[150px] text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap">{children}</th>),
    td: ({ children }: any) => (<td className="px-4 py-3 min-w-[150px] text-sm text-gray-900 dark:text-gray-100 break-words">{children}</td>),
    tr: ({ children }: any) => (<tr className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">{children}</tr>),
    pre: ({ children }: any) => (
      <div className="overflow-x-auto my-4 rounded-lg bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
        <pre className="p-4 text-sm text-gray-900 dark:text-gray-100 whitespace-pre">{children}</pre>
      </div>
    ),
    code: ({ inline, children }: any) => {
      if (inline) {
        return (<code className="px-1.5 py-0.5 rounded text-sm font-mono bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-100">{children}</code>);
      }
      return <code className="font-mono">{children}</code>;
    },
    p: ({ children }: any) => (<p className="mb-2 leading-relaxed whitespace-pre-wrap">{children}</p>),
    hr: () => <hr className="my-6 border-t-2 border-gray-100 dark:border-gray-700" />,
    a: ({ href, children }: any) => (
      <a
        href={href}
        rel="noopener noreferrer"
        className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
        onClick={(e) => { if (href) handleNativeLink(e, href); }}
      >
        {children}
        <ExternalLink size={12} />
      </a>
    ),
    cite: ({ node, children, ...props }: any) => {
      const rawRefs = props['data-cite-refs'];
      if (!rawRefs || !links) return <cite>{children}</cite>;
      const refs = String(rawRefs).split(',').map(Number).filter(n => n > 0 && n <= links.length);
      if (!refs.length) return <cite>{children}</cite>;

      const first = links[refs[0] - 1];
      const domain = getDomain(first.url);
      const extraCount = refs.length - 1;

      return (
        <span
          data-cite-refs={rawRefs}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onOpenPopup(e.currentTarget, refs, links);
          }}
          className="citation-chip inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs font-medium bg-blue-100/60 dark:bg-gray-700/80 text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-gray-600 transition-colors select-none align-baseline mx-0.5 border border-blue-200/50 dark:border-gray-600 cursor-pointer relative z-10"
          style={{ verticalAlign: 'middle', lineHeight: '1.4' }}
        >
          <FaviconImg src={first.favicon_url || `https://degoogled.xprivo.com/${domain}`} domain={domain} size={12} />
          <span className="max-w-[120px] truncate">{truncateDomain(domain)}</span>
          {extraCount > 0 && <span className="text-blue-600/70 dark:text-gray-400 font-bold">+{extraCount}</span>}
        </span>
      );
    }
  }), [links, onOpenPopup, handleNativeLink]);

  const processedContent = useMemo(() => {
    let text = content ? content.replace(/\n---\n/g, '\n\n---\n\n') : '';
    const maxSources = links?.length || 0;
    if (!maxSources) return text;
    
    return text.replace(
      /(?:\[\s*\d+(?:\s*,\s*\d+)*\s*\])(?:\s*(?:\[\s*\d+(?:\s*,\s*\d+)*\s*\]))*/g,
      (match) => {
        const nums: number[] = [];
        let m: RegExpExecArray | null;
        const re = /\d+/g;
        while ((m = re.exec(match)) !== null) nums.push(parseInt(m[0], 10));
        const valid = nums.filter(n => n >= 1 && n <= maxSources);
        if (!valid.length) return match;
        return `<cite data-cite-refs="${valid.join(',')}">${match}</cite>`;
      }
    );
  }, [content, links]);

  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]} components={components}>
      {processedContent}
    </ReactMarkdown>
  );
});

export function FollowUpModal({
  onClose,
  initialQuery,
  initialResponse,
  searchContext,
  conversationHistory,
  onUpdateHistory,
  searchLanguage,
  market,
  source,
  initialAds,
  e2ee = false
}: FollowUpModalProps) {
  const { t } = useTranslation();
  const { readingScale } = useReadingScale();
  const [messages, setMessages] = useState<ConversationMessage[]>([
    { role: 'user', content: initialQuery },
    { role: 'assistant', content: initialResponse, links: searchContext, ads: initialAds && initialAds.length > 0 ? initialAds : undefined }
  ]);

  const handleNativeLink = useCallback((e: React.MouseEvent, url: string, title?: string, favicon?: string) => {
    e.preventDefault();
    if (Capacitor.isNativePlatform()) {
      window.dispatchEvent(
        new CustomEvent('openInBrowser', {
          detail: { url, title: title || '', description: '', favicon: favicon || '' },
        })
      );
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }, []);

  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSearchingWeb, setIsSearchingWeb] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [expandedSources, setExpandedSources] = useState<Set<number>>(new Set());
  const [pendingLinks, setPendingLinks] = useState<SearchResult[]>([]);
  const [pendingAds, setPendingAds] = useState<SponsoredAd[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  
  const [isLimitReached, setIsLimitReached] = useState(false);
  const [isProLimitReached, setIsProLimitReached] = useState(false);
  const [isAiLimitReached, setIsAiLimitReached] = useState(false);
   
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const inputContainerRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const popupRef = useRef<HTMLDivElement>(null);
  const [popupStyle, setPopupStyle] = useState<React.CSSProperties>({});
  const [citationPopup, setCitationPopup] = useState<CitationPopupState>({
    open: false,
    refs: [],
    page: 0,
    anchorEl: null,
    sources: []
  });

  const popupSources = useMemo(() => {
    return citationPopup.refs.map(i => citationPopup.sources[i - 1]).filter(Boolean);
  }, [citationPopup.refs, citationPopup.sources]);

  const currentPopupSource = popupSources[citationPopup.page] ?? popupSources[0];

  const handleOpenCitationPopup = useCallback((anchorEl: HTMLElement, refs: number[], sources: SearchResult[]) => {
    setCitationPopup({
      open: true,
      refs,
      page: 0,
      anchorEl,
      sources
    });
  }, []);

  const closeCitationPopup = useCallback(() => {
    setCitationPopup(prev => ({ ...prev, open: false }));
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
    window.history.pushState({ followUp: true }, '');
    const prevTitle = document.title;
    document.title = `${initialQuery} | xPrivo Search`;

    const handlePopState = () => {
      onClose();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      document.title = prevTitle;
    };
  }, []);

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    let listener: { remove: () => void } | null = null;
    App.addListener('backButton', () => {
      window.history.back();
    }).then(l => { listener = l; });
    return () => { listener?.remove(); };
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() !== 'android') {
      const showListener = Keyboard.addListener('keyboardWillShow', (info) => {
        if (inputContainerRef.current) {
          inputContainerRef.current.style.transform = `translateY(-${info.keyboardHeight}px)`;
          inputContainerRef.current.style.transition = 'transform 0.1s cubic-bezier(0.2, 0.8, 0.2, 1)';
        }
        setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 150);
      });

      const hideListener = Keyboard.addListener('keyboardWillHide', () => {
        if (inputContainerRef.current) {
          inputContainerRef.current.style.transform = 'translateY(0)';
          inputContainerRef.current.style.transition = 'transform 0.1s cubic-bezier(0.2, 0.8, 0.2, 1)';
        }
      });

      return () => {
        showListener.remove();
        hideListener.remove();
      };
    }
  }, []);

  useEffect(() => {
    setTimeout(() => {
        inputRef.current?.focus();
    }, 300);
  }, []);

  useEffect(() => {
    if (inputRef.current) {
        inputRef.current.style.height = 'auto';
        inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`;
    }
  }, [inputValue]);

  const toggleSourceExpanded = (index: number) => {
    setExpandedSources(prev => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
  };

  const getSourcesSummary = (links: SearchResult[]) => {
    if (links.length === 0) return '';
    const hostnames = links.slice(0, 3).map(r => r.hostname || new URL(r.url).hostname.replace('www.', ''));
    if (hostnames.length === 1) return hostnames[0];
    if (hostnames.length === 2) return `${hostnames[0]} ${t('search_and')} ${hostnames[1]}`;
    return `${hostnames[0]}, ${hostnames[1]} ${t('search_and')} ${hostnames[2]}`;
  };

  const getFavicons = (links: SearchResult[]) => {
    return links.slice(0, 3).map((r) => {
      const hostname = r.hostname || new URL(r.url).hostname;
      return {
        url: r.favicon_url ? r.favicon_url : `https://degoogled.xprivo.com/${hostname}`,
        hostname: hostname
      };
    });
  };

  const stripMarkdown = (text: string): string => {
    return text
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/__(.+?)__/g, '$1')
      .replace(/_(.+?)_/g, '$1')
      .replace(/~~(.+?)~~/g, '$1')
      .replace(/`{3}[\s\S]*?`{3}/g, (match) => match.replace(/`{3}\w*\n?/g, '').trim())
      .replace(/`(.+?)`/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '- ')
      .replace(/^\s*\d+\.\s+/gm, (match) => match)
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/^>\s+/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  };

  const handleCopy = async (content: string, index: number) => {
    try {
      await navigator.clipboard.writeText(stripMarkdown(content));
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const handleStartEdit = (index: number, content: string) => {
    setEditingIndex(index);
    setEditContent(content);
  };

  const handleCancelEdit = () => {
    setEditingIndex(null);
    setEditContent('');
  };

  const handleConfirmEdit = () => {
    if (editingIndex === null || !editContent.trim()) return;
    const trimmedMessages = messages.slice(0, editingIndex);
    setMessages(trimmedMessages);
    setEditingIndex(null);

    const newHistory = conversationHistory.slice(0, editingIndex);
    onUpdateHistory(newHistory);

    sendMessage(editContent.trim(), trimmedMessages, newHistory);
  };

  const handleDiscoverPro = () => {
    onClose();
    window.dispatchEvent(new CustomEvent('resetAndShowPro'));
  };

  const sendMessage = async (userMessage: string, currentMessages: ConversationMessage[], currentHistory: Array<{role: string, content: string}>) => {
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsLoading(true);
    setIsSearchingWeb(true);
    setIsThinking(false);
    
    setIsLimitReached(false);
    setIsProLimitReached(false);
    setIsAiLimitReached(false);

    setStreamingContent('');
    setPendingLinks([]);
    setPendingAds([]);

    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    try {
      const proKey = await capacitorStorage.getItem('pro_key');
      const authToken = proKey || 'API_KEY_XPRIVO';

      const trimmed = trimHistory([
        ...currentHistory,
        { role: 'user', content: userMessage }
      ]);

      const searchContextBlocks = currentMessages
        .map((msg, i) => ({ msg, i }))
        .filter(({ msg }) => msg.role === 'assistant' && msg.links && msg.links.length > 0)
        .map(({ msg, i }) => {
          const prevMsg = i > 0 ? currentMessages[i - 1] : null;
          return {
            query: prevMsg?.role === 'user' ? prevMsg.content : '',
            results: msg.links!.slice(0, 10).map(r => ({
              title: r.title,
              url: r.url,
              snippet: r.snippet,
            }))
          };
        });

      const userLang = searchLanguage || market.split('-')[0] || 'en';

        const allHistoricalLinks: SearchResult[] = [...searchContext];
        currentMessages.forEach(msg => {
          if (msg.role === 'assistant' && msg.links) {
            allHistoricalLinks.push(...msg.links);
          }
        });

        const uniqueLinksMap = new Map();
        const combinedContext: SearchResult[] = [];
        allHistoricalLinks.forEach(link => {
          if (!uniqueLinksMap.has(link.url)) {
            uniqueLinksMap.set(link.url, true);
            combinedContext.push(link);
          }
        });

        const signal = abortControllerRef.current.signal;
        const searchContextBody = combinedContext.slice(-12).map(r => ({
          title: r.title,
          url: r.url,
          snippet: r.snippet,
          extra_snippets: r.extra_snippets?.slice(0, 3)
        }));

        let pmKeyword = '';
        let pmChain: string | null = null;
        if (e2ee) {
          if (!proKey) throw new Error('show_upgrade_pro');
          const kw = await generatePrivateSearchKeyword(trimmed, userLang, signal);
          pmKeyword = kw.keyword;
          pmChain = kw.chain;
        }

        const response = await fetch(`${SETUP_CONFIG.defaultProvider.url.replace('/chat/completions', '/searchengine/completions')}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`,
            'X-Lang-Chat': searchLanguage
          },
          body: JSON.stringify(e2ee ? {
            private_mode: true,
            query: pmKeyword,
            mode: 'ai',
            stream: true,
            follow_up: true,
            market,
            source,
            user_lang: userLang,
            pm_chain: pmChain || undefined,
            search_context: searchContextBody
          } : {
            messages: trimmed,
            mode: 'ai',
            stream: true,
            follow_up: true,
            market,
            source,
            user_lang: userLang,
            search_contexts: searchContextBlocks,
            search_context: searchContextBody
          }),
          signal
        });

      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const clone = response.clone();
        try {
            const data = await clone.json();
            
            if (data.message === 'show_daily_free_limit_reached') {
                setIsLimitReached(true);
                setIsLoading(false);
                setIsSearchingWeb(false);
                setIsThinking(false);
                return;
            }
            
            if (data.message === 'show_high_demand' || data.message === 'rate_limited') {
                setIsLoading(false);
                setIsSearchingWeb(false);
                setIsThinking(false);
                const highDemand = data.message === 'show_high_demand';
                window.dispatchEvent(new CustomEvent('showErrorOverlay', {
                  detail: {
                    title: t(highDemand ? 'errorOverlay_highDemand_title' : 'errorOverlay_proRateLimit_title'),
                    text: t(highDemand ? 'errorOverlay_highDemand_text' : 'errorOverlay_proRateLimit_text'),
                    showProButton: highDemand,
                    icon: highDemand ? 'zap' : 'warning'
                  }
                }));
                return;
            }

            if (data.message === 'show_limit_reached_pro') {
                setIsProLimitReached(true);
                setIsLoading(false);
                setIsSearchingWeb(false);
                setIsThinking(false);
                return;
            }

            if (data.message === 'show_daily_free_limit_ai_reached') {
                setIsAiLimitReached(true);
                setIsLoading(false);
                setIsSearchingWeb(false);
                setIsThinking(false);
                return;
            }

            if (data.message === 'show_not_pro_anymore') {
                setIsLoading(false);
                setIsSearchingWeb(false);
                setIsThinking(false);
                window.dispatchEvent(new CustomEvent('showErrorOverlay', {
                  detail: {
                    title: t('errorOverlay_proExpired_title'),
                    text: t('errorOverlay_proExpired_text'),
                    showProButton: false,
                    icon: 'warning'
                  }
                }));
                return;
            }
        } catch (e) {
        }
      }

      if (!response.ok) {
        throw new Error('Search failed');
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      let buffer = '';
      let fullContent = '';
      let newLinks: SearchResult[] = [];
      let newAds: SponsoredAd[] = [];
      let webSearchDone = false;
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
            if (!e2ee) setIsLoading(false);
            continue;
          }

          if (trimmedLine.startsWith('data: ')) {
            try {
              const jsonStr = trimmedLine.slice(6);
              const parsed = JSON.parse(jsonStr);

              if (parsed.searching_web !== undefined) {
                setIsSearchingWeb(parsed.searching_web);
                if (!parsed.searching_web && !webSearchDone) {
                  setIsThinking(true);
                }
              }

              if (parsed.new_results) {
                newLinks = parsed.new_results;
                setPendingLinks(parsed.new_results);
                webSearchDone = true;
                setIsThinking(true);
              }

              if (e2ee && parsed.pm_answer && typeof parsed.pm_answer.system_prompt === 'string') {
                pmAnswer = parsed.pm_answer;
              }

              if (parsed.sponsored_ads && Array.isArray(parsed.sponsored_ads)) {
                newAds = parsed.sponsored_ads;
                setPendingAds(parsed.sponsored_ads);
              }

              if (parsed.error && parsed.error.message === 'show_not_pro_anymore') {
                setIsLoading(false);
                setIsSearchingWeb(false);
                setIsThinking(false);
                window.dispatchEvent(new CustomEvent('showErrorOverlay', {
                  detail: {
                    title: t('errorOverlay_proExpired_title'),
                    text: t('errorOverlay_proExpired_text'),
                    showProButton: false,
                    icon: 'warning'
                  }
                }));
                return;
              }

              if (!e2ee && parsed.choices?.[0]?.delta?.content) {
                if (!webSearchDone) {
                  setIsSearchingWeb(false);
                  webSearchDone = true;
                }
                setIsThinking(false);
                const chunk = parsed.choices[0].delta.content;
                fullContent += chunk;
                setStreamingContent(fullContent);
              }
            } catch (e) {
              console.warn('Failed to parse SSE line:', e);
            }
          }
        }
      }

      if (e2ee && !pmAnswer) {
        throw new Error('no_private_answer_prompt');
      }
      if (e2ee && pmAnswer) {
        let failed = false;
        await streamPrivateSearchAnswer(
          { system: pmAnswer.system_prompt, messages: trimmed, chain: pmAnswer.chain },
          {
            onMessage: (chunk) => {
              if (!webSearchDone) { setIsSearchingWeb(false); webSearchDone = true; }
              setIsThinking(false);
              fullContent += chunk;
              setStreamingContent(fullContent);
            },
            onError: () => { failed = true; },
            onKnownError: (code) => {
              if (code === 'show_limit_reached_pro') setIsProLimitReached(true);
              else if (code === 'show_not_pro_anymore') {
                window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t('errorOverlay_proExpired_title'), text: t('errorOverlay_proExpired_text'), showProButton: false, icon: 'warning' } }));
              } else return false;
              failed = true;
              return true;
            },
          },
          signal,
        );
        if (failed && !fullContent) {
          setIsLoading(false); setIsSearchingWeb(false); setIsThinking(false); setPendingLinks([]); setPendingAds([]);
          return;
        }
      }

      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: fullContent, links: newLinks.length > 0 ? newLinks : undefined, ads: newAds.length > 0 ? newAds : undefined }
      ]);
      setStreamingContent('');
      setIsLoading(false);
      setIsSearchingWeb(false);
      setIsThinking(false);
      setPendingLinks([]);
      setPendingAds([]);

      onUpdateHistory([...currentHistory, { role: 'user', content: userMessage }, { role: 'assistant', content: fullContent }]);

    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      console.error('Follow-up error:', error);
      setIsLoading(false);
      setIsSearchingWeb(false);
      setIsThinking(false);
      setPendingLinks([]);
      setPendingAds([]);
      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: t('search_error_occurred') }
      ]);
    }
  };

  const handleSend = async () => {
    if (!inputValue.trim() || isLoading) return;
    const userMessage = inputValue.trim();
    setInputValue('');
    if (inputRef.current) {
        inputRef.current.style.height = 'auto';
    }
    sendMessage(userMessage, messages, conversationHistory);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-gray-50 dark:bg-gray-900 flex flex-col">
      <div
        className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 flex-shrink-0"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}
      >
        <button
          onClick={() => { window.history.back(); }}
          className="flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft size={20} />
          <span className="text-sm font-medium">{t('search_engine_back')}</span>
        </button>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-900 dark:text-white">{t('search_follow_up_title')}</span>
          {e2ee && (
            <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400"><Lock size={12} className="flex-shrink-0" />{t('chatinput_conversation_encrypted')}</span>
          )}
        </div>
        <div className="w-20" />
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 scroll-smooth pb-[180px]">
        <div className="max-w-3xl mx-auto space-y-6">
          {messages.map((msg, index) => (
            <React.Fragment key={index}>
              
              {index === 1 && (
                <div className="flex justify-center my-4">
                  <div className="flex items-start sm:items-center gap-2.5 px-4 py-3 bg-blue-50/60 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800/40 rounded-2xl max-w-xl shadow-sm text-left">
                    <Info size={18} className="text-blue-500 dark:text-blue-400 flex-shrink-0 mt-0.5 sm:mt-0" />
                    <p className="text-[13px] text-gray-600 dark:text-gray-300 leading-relaxed">
                      {t('followup_ai_disclaimer')}
                    </p>
                  </div>
                </div>
              )}
              {index === 1 && e2ee && (
                <div className="flex justify-center -mt-2 mb-4">
                  <div className="flex items-start gap-3 px-4 py-3 bg-green-50 dark:bg-green-900/20 border border-green-300 dark:border-green-700/60 rounded-2xl max-w-xl shadow-sm text-left">
                    <Lock size={18} className="text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-green-800 dark:text-green-300">{t('followup_e2ee_title')}</p>
                      <p className="text-[13px] text-green-800/90 dark:text-green-200/90 leading-relaxed mt-0.5">{t('followup_e2ee_text')}</p>
                    </div>
                  </div>
                </div>
              )}

              <div className={`${msg.role === 'user' && editingIndex !== index ? 'flex justify-end' : ''}`}>
                {msg.role === 'user' ? (
                  editingIndex === index ? (
                    <div className="w-full">
                      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-3 sm:p-4 space-y-3">
                        <textarea
                          value={editContent}
                          onChange={(e) => {
                            setEditContent(e.target.value);
                            e.target.style.height = 'auto';
                            e.target.style.height = e.target.scrollHeight + 'px';
                          }}
                          className="w-full p-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white resize-none text-sm outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors min-h-[100px] max-h-[50vh]"
                          rows={4}
                          autoFocus
                          ref={(el) => {
                            if (el) {
                              el.style.height = 'auto';
                              el.style.height = el.scrollHeight + 'px';
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleConfirmEdit();
                            }
                          }}
                        />
                        <div className="flex gap-2 justify-end">
                          <button
                            onClick={handleCancelEdit}
                            className="px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors min-h-[36px]"
                          >
                            {t('cancel')}
                          </button>
                          <button
                            onClick={handleConfirmEdit}
                            disabled={!editContent.trim()}
                            className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 dark:disabled:bg-gray-600 rounded-lg transition-colors flex items-center gap-1.5 min-h-[36px]"
                          >
                            <ArrowUp size={14} />
                            {t('send')}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="max-w-[80%] ml-auto">
                      <div className="bg-blue-600 text-white px-4 py-2 rounded-2xl rounded-br-md">
                        <p className="text-sm">{msg.content}</p>
                      </div>
                      {!isLoading && (
                        <div className="flex justify-end mt-1.5">
                          <button
                            onClick={() => handleStartEdit(index, msg.content)}
                            className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                          >
                            <Edit2 size={13} />
                            <span>{t('edit')}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )
                ) : (
                  <div className="space-y-3">
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
                      <div className={`prose prose-sm dark:prose-invert max-w-none overflow-visible${readingScale !== 1 ? ' reading-content' : ''}`} style={readingScale !== 1 ? { '--reading-scale': readingScale } as React.CSSProperties : undefined}>
                        <AssistantMessageContent
                          content={msg.content}
                          links={msg.links}
                          onOpenPopup={handleOpenCitationPopup}
                          handleNativeLink={handleNativeLink}
                        />
                      </div>

                      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
                        <button
                          onClick={() => handleCopy(msg.content, index)}
                          className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                        >
                          {copiedIndex === index ? <Check size={14} /> : <Copy size={14} />}
                          <span>{copiedIndex === index ? (t('copied') || 'Copied!') : (t('copy') || 'Copy')}</span>
                        </button>
                      </div>

                      {msg.links && msg.links.length > 0 && (
                        <div className="mt-3 border-t border-gray-100 dark:border-gray-700 pt-4">
                          {!expandedSources.has(index) ? (
                            <button
                              onClick={() => toggleSourceExpanded(index)}
                              className="w-full p-3 bg-gray-50 dark:bg-gray-700/50 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                                <div className="flex items-center justify-between w-full sm:w-auto">
                                  <div className="flex items-center gap-3">
                                    <div className="flex -space-x-2">
                                      {getFavicons(msg.links).map((fav, i) => (
                                        <img
                                          key={i}
                                          src={fav.url}
                                          alt={fav.hostname}
                                          className="w-6 h-6 rounded-full border-2 border-white dark:border-gray-800 bg-white"
                                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                        />
                                      ))}
                                    </div>
                                    
                                    <span className="sm:hidden text-sm font-bold text-gray-900 dark:text-white">
                                      {t('search_sources')}
                                    </span>
                                  </div>

                                  <div className="sm:hidden flex items-center gap-1 text-xs font-medium text-gray-500 dark:text-gray-400">
                                    <span>{t('search_see_more')}</span>
                                    <ChevronRight size={14} />
                                  </div>
                                </div>

                                <div className="flex-1 text-left">
                                  <p className="hidden sm:block text-sm font-medium text-gray-900 dark:text-white">
                                    {t('search_sources')}
                                  </p>
                                  
                                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 sm:mt-0 leading-relaxed">
                                    {t('search_dive_deeper')} {t('search_visit')} {getSourcesSummary(msg.links)}
                                  </p>
                                </div>

                                <div className="hidden sm:flex items-center gap-1 text-sm font-medium text-gray-600 dark:text-gray-400">
                                  <span>{t('search_see_more')}</span>
                                  <ChevronRight size={16} />
                                </div>
                              </div>
                            </button>
                          ) : (
                            <div className="bg-gray-50 dark:bg-gray-700/50 rounded-xl p-3">
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-sm font-medium text-gray-900 dark:text-white">{t('search_sources')}</p>
                                <button
                                  onClick={() => toggleSourceExpanded(index)}
                                  className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                                >
                                  <X size={16} />
                                </button>
                              </div>
                              <div className="space-y-2">
                                {msg.links.slice(0, 10).map((link, linkIndex) => (
                                  <a
                                    key={linkIndex}
                                    href={link.url}
                                    rel="noopener"
                                    className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-600/50 transition-colors"
                                    onClick={(e) => handleNativeLink(e, link.url, link.title, link.favicon_url || `https://degoogled.xprivo.com/${link.hostname || new URL(link.url).hostname}`)}
                                  >
                                    <div className="flex-shrink-0 w-6 h-6 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center overflow-hidden shadow-sm">
                                      <img
                                        src={link.favicon_url || `https://degoogled.xprivo.com/${link.hostname || new URL(link.url).hostname}`}
                                        alt=""
                                        className="w-full h-full object-cover"
                                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                      />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{link.title}</p>
                                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{link.hostname || new URL(link.url).hostname}</p>
                                    </div>
                                    <ExternalLink size={14} className="text-gray-400 flex-shrink-0" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {msg.ads && msg.ads.length > 0 && (
                      <div className="space-y-2 mt-3">
                        {msg.ads.map((ad, adIndex) => (
                          <a
                            key={adIndex}
                            href={ad.url}
                            rel="noopener"
                            onClick={(e) => handleNativeLink(e, ad.url, ad.sponsored_title, ad.image)}
                            className="block bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-3.5 hover:border-gray-300 dark:hover:border-gray-600 transition-colors"
                          >
                            <div className="flex items-start gap-3">
                              {ad.image ? (
                                 <div className="flex-shrink-0 w-6 h-6 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center overflow-hidden shadow-sm mt-0.5">
                                    <img src={ad.image} alt="" className="w-full h-full object-cover" />
                                 </div>
                              ) : (
                                <div className="w-6 h-6 rounded-full border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 flex items-center justify-center mt-0.5 flex-shrink-0">
                                  <span className="text-[9px] text-gray-400">{t('browser_adShort')}</span>
                                </div>
                              )}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{ad.sponsored_title}</p>
                                  <span className="text-gray-300 dark:text-gray-600 flex-shrink-0">·</span>
                                  <span className="text-[11px] text-gray-400 dark:text-gray-500 flex-shrink-0">{t('search_ad_label')}</span>
                                </div>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 leading-relaxed">
                                  {ad.sponsored_desc_1}{ad.sponsored_desc_2 ? ` | ${ad.sponsored_desc_2}` : ''}
                                </p>
                              </div>
                            </div>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </React.Fragment>
          ))}

          {isLimitReached && (
            <div className="mt-4 p-5 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl text-white shadow-lg animate-in slide-in-from-bottom-2 fade-in duration-300">
                <div className="flex items-start gap-4">
                    <div className="p-2 bg-white/20 rounded-lg backdrop-blur-sm">
                        <Sparkles size={24} className="text-yellow-300" />
                    </div>
                    <div className="flex-1">
                        <h3 className="font-bold text-lg mb-1">{t('browser_limitReachedTitle')}</h3>
                        <p className="text-sm text-blue-100 leading-relaxed mb-4">
                          {t('browser_limitReachedDesc')}
                        </p>
                        <button
                        onClick={handleDiscoverPro}
                        className="w-full py-2.5 bg-white text-blue-700 font-bold rounded-xl hover:bg-blue-50 transition-colors flex items-center justify-center gap-2 text-sm"
                        >
                        <span>{t('browser_discoverPro')}</span>
                        <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            </div>
          )}

          {isAiLimitReached && (
            <div className="mt-4 p-5 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl text-white shadow-lg animate-in slide-in-from-bottom-2 fade-in duration-300">
                <div className="flex items-start gap-4">
                    <div className="p-2 bg-white/20 rounded-lg backdrop-blur-sm">
                        <Sparkles size={24} className="text-yellow-300" />
                    </div>
                    <div className="flex-1">
                        <h3 className="font-bold text-lg mb-1">{t('browser_aiLimitReachedTitle')}</h3>
                        <p className="text-sm text-blue-100 leading-relaxed mb-4">
                          {t('browser_aiLimitReachedDesc')}
                        </p>
                        <button
                        onClick={handleDiscoverPro}
                        className="w-full py-2.5 bg-white text-blue-700 font-bold rounded-xl hover:bg-blue-50 transition-colors flex items-center justify-center gap-2 text-sm"
                        >
                        <span>{t('browser_discoverPro')}</span>
                        <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            </div>
          )}

          {isProLimitReached && (
            <div className="mt-4 p-5 bg-gradient-to-br from-purple-600 to-indigo-800 rounded-2xl text-white shadow-lg animate-in slide-in-from-bottom-2 fade-in duration-300">
                <div className="flex items-start gap-4">
                    <div className="p-2 bg-white/20 rounded-lg backdrop-blur-sm">
                        <Zap size={24} className="text-yellow-300" />
                    </div>
                    <div className="flex-1">
                        <h3 className="font-bold text-lg mb-1">{t('browser_proLimitReachedTitle')}</h3>
                        <p className="text-sm text-purple-100 leading-relaxed mb-4">
                          {t('browser_proLimitReachedDesc')}
                        </p>
                        <button
                        onClick={handleDiscoverPro}
                        className="w-full py-2.5 bg-white text-purple-700 font-bold rounded-xl hover:bg-purple-50 transition-colors flex items-center justify-center gap-2 text-sm"
                        >
                        <span>{t('browser_manageSubscription')}</span>
                        <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            </div>
          )}

          {(isLoading || streamingContent) && !isLimitReached && !isProLimitReached && !isAiLimitReached && (
            <div className="space-y-3">
              {isSearchingWeb && (
                <div className="flex items-center gap-3 px-4 py-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-800">
                  <div className="relative">
                    <Globe size={18} className="text-blue-600 dark:text-blue-400" />
                    <div className="absolute inset-0 animate-ping">
                      <Globe size={18} className="text-blue-600 dark:text-blue-400 opacity-50" />
                    </div>
                  </div>
                  <span className="text-sm text-blue-700 dark:text-blue-300 font-medium">
                    {t('search_searching_web')}
                    <span className="inline-flex ml-1">
                      <span className="animate-bounce" style={{ animationDelay: '0ms' }}>.</span>
                      <span className="animate-bounce" style={{ animationDelay: '150ms' }}>.</span>
                      <span className="animate-bounce" style={{ animationDelay: '300ms' }}>.</span>
                    </span>
                  </span>
                </div>
              )}

              {pendingLinks.length > 0 && !streamingContent && (
                <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
                  <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-xl">
                    <div className="flex -space-x-2">
                      {getFavicons(pendingLinks).map((fav, i) => (
                        <img
                          key={i}
                          src={fav.url}
                          alt={fav.hostname}
                          className="w-6 h-6 rounded-full border-2 border-white dark:border-gray-800 bg-white"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        />
                      ))}
                    </div>
                    <div className="flex-1 text-left">
                      <p className="text-sm font-medium text-gray-900 dark:text-white">{t('search_sources')}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {pendingLinks.length} {t('search_results_found') || 'results found'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {isThinking && !streamingContent && (
                <div className="flex items-center gap-3 px-4 py-3 bg-amber-50 dark:bg-amber-900/20 rounded-xl border border-amber-100 dark:border-amber-800">
                  <div className="relative">
                    <Brain size={18} className="text-amber-600 dark:text-amber-400" />
                  </div>
                  <span className="text-sm text-amber-700 dark:text-amber-300 font-medium">
                    {t('search_thinking')}
                    <span className="inline-flex ml-1">
                      <span className="animate-bounce" style={{ animationDelay: '0ms' }}>.</span>
                      <span className="animate-bounce" style={{ animationDelay: '150ms' }}>.</span>
                      <span className="animate-bounce" style={{ animationDelay: '300ms' }}>.</span>
                    </span>
                  </span>
                </div>
              )}

              {streamingContent && (
                <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
                  <div className={`prose prose-sm dark:prose-invert max-w-none overflow-visible${readingScale !== 1 ? ' reading-content' : ''}`} style={readingScale !== 1 ? { '--reading-scale': readingScale } as React.CSSProperties : undefined}>
                    <AssistantMessageContent
                      content={streamingContent}
                      links={pendingLinks}
                      onOpenPopup={handleOpenCitationPopup}
                      handleNativeLink={handleNativeLink}
                    />
                  </div>

                  {pendingLinks.length > 0 && (
                    <div className="mt-4 border-t border-gray-100 dark:border-gray-700 pt-4">
                      <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-xl">
                        <div className="flex -space-x-2">
                          {getFavicons(pendingLinks).map((fav, i) => (
                            <img
                              key={i}
                              src={fav.url}
                              alt={fav.hostname}
                              className="w-6 h-6 rounded-full border-2 border-white dark:border-gray-800 bg-white"
                              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                            />
                          ))}
                        </div>
                        <div className="flex-1 text-left">
                          <p className="text-sm font-medium text-gray-900 dark:text-white">{t('search_sources')}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {pendingLinks.length} {t('search_results_found')}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {pendingAds.length > 0 && (
                <div className="space-y-2">
                  {pendingAds.map((ad, adIndex) => (
                    <a
                      key={adIndex}
                      href={ad.url}
                      rel="noopener"
                      onClick={(e) => handleNativeLink(e, ad.url, ad.sponsored_title, ad.image)}
                      className="block bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-3.5 hover:border-gray-300 dark:hover:border-gray-600 transition-colors"
                    >
                      <div className="flex items-start gap-3">
                        {ad.image ? (
                           <div className="flex-shrink-0 w-6 h-6 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center overflow-hidden shadow-sm mt-0.5">
                              <img src={ad.image} alt="" className="w-full h-full object-cover" />
                           </div>
                        ) : (
                          <div className="w-6 h-6 rounded-full border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 flex items-center justify-center mt-0.5 flex-shrink-0">
                            <span className="text-[9px] text-gray-400">{t('browser_adShort')}</span>
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{ad.sponsored_title}</p>
                            <span className="text-gray-300 dark:text-gray-600 flex-shrink-0">·</span>
                            <span className="text-[11px] text-gray-400 dark:text-gray-500 flex-shrink-0">{t('search_ad_label')}</span>
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 leading-relaxed">
                            {ad.sponsored_desc_1}{ad.sponsored_desc_2 ? ` | ${ad.sponsored_desc_2}` : ''}
                          </p>
                        </div>
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      <div
        ref={inputContainerRef}
        className="fixed bottom-0 left-0 right-0 z-[61] w-full bg-transparent"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
      >
        <div className="max-w-3xl mx-auto px-4">
          <div className={`relative bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 shadow-sm rounded-[26px] flex items-end gap-2 px-3 py-2 transition-shadow focus-within:shadow-md ${isLimitReached || isProLimitReached || isAiLimitReached ? 'opacity-50 pointer-events-none' : ''}`}>
            <textarea
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={1500}
              placeholder={t('search_ask_followup')}
              className="flex-1 bg-transparent border-0 focus:ring-0 text-gray-900 dark:text-white placeholder-gray-400 outline-none resize-none text-base py-2.5 max-h-[120px] overflow-y-auto"
              rows={1}
              disabled={isLoading || isLimitReached || isProLimitReached || isAiLimitReached}
            />
            <button
              onClick={handleSend}
              disabled={!inputValue.trim() || isLoading || isLimitReached || isProLimitReached || isAiLimitReached}
              className="flex-shrink-0 mb-1 w-9 h-9 min-w-[2.25rem] min-h-[2.25rem] aspect-square rounded-full bg-blue-600 hover:bg-blue-700 text-white disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 transition-all flex items-center justify-center"
            >
              {isLoading ? <Loader2 size={18} className="animate-spin" /> : <ArrowUp size={20} />}
            </button>
          </div>
            
          <div className="flex justify-center mt-2">
             <span className="text-[10px] text-gray-400 dark:text-gray-500 bg-gray-100/50 dark:bg-gray-800/50 px-2 py-0.5 rounded-md">
                {t('browser_aiGeneratedDisclaimer')}
             </span>
          </div>
        </div>
      </div>

      {citationPopup.open && currentPopupSource && createPortal(
        <div
          ref={popupRef}
          style={popupStyle}
          className="z-[9999] rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden"
        >
          <div className="flex items-center gap-1.5 px-3 py-2.5 border-b border-gray-100 dark:border-gray-700/60">
            <button
              type="button"
              onClick={() => setCitationPopup((prev) => ({ ...prev, page: Math.max(0, prev.page - 1) }))}
              disabled={citationPopup.page === 0}
              className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-25 disabled:cursor-default transition-colors"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() => setCitationPopup((prev) => ({ ...prev, page: Math.min(popupSources.length - 1, prev.page + 1) }))}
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
              href={currentPopupSource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-left w-full group block no-underline"
              onClick={(e) => handleNativeLink(e, currentPopupSource.url, currentPopupSource.title, currentPopupSource.favicon_url || `https://degoogled.xprivo.com/${getDomain(currentPopupSource.url)}`)}
            >
              <p className="text-sm font-semibold text-gray-900 dark:text-white leading-snug mb-1.5 group-hover:underline line-clamp-2">
                {currentPopupSource.title || getDomain(currentPopupSource.url)}
              </p>
              {currentPopupSource.snippet && (
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed line-clamp-3 mb-2.5">
                  {currentPopupSource.snippet}
                </p>
              )}
            </a>
            <div className="flex items-center gap-1.5">
              <FaviconImg src={currentPopupSource.favicon_url || `https://degoogled.xprivo.com/${getDomain(currentPopupSource.url)}`} domain={getDomain(currentPopupSource.url)} size={14} />
              <a
                href={currentPopupSource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 truncate transition-colors flex items-center gap-1 no-underline"
                onClick={(e) => handleNativeLink(e, currentPopupSource.url, currentPopupSource.title, currentPopupSource.favicon_url || `https://degoogled.xprivo.com/${getDomain(currentPopupSource.url)}`)}
              >
                {getDomain(currentPopupSource.url)}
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