import { SETUP_CONFIG } from '../../config/setup';
import { collapseBlankLines } from '../../utils/docExport/markdownBlocks';
import { DOC_CONTEXT_ENABLED, EMPTY_DOC_PLAN, injectDocBlock, planDocuments, prepareLongDocs } from '../../utils/docContext';
import type { AiRoute } from '../../utils/docMap';
import React, { useState, useRef, useEffect } from 'react';
import { Chat as ChatType, Message, FileReference, ImageReference, APIMessage, SearchResults, Workspace, Expert, CitationSource, DocUse } from '../../types';
import { MessageList } from './MessageList';
import { ChatInput } from './ChatInput';
import { ChatHeader } from './ChatHeader';
import { InfoBoxes } from './InfoBoxes';
import { InAppBrowser } from '@capgo/inappbrowser';
import { sendChatMessage } from '../../utils/api';
import { getTeamExpertById } from '../../utils/teamShare';
import { pickRestoredModel } from '../../utils/chatModel';
import { getE2eeModelOptions } from '../../utils/globalE2ee';
import { useChatTabTitle } from '../../utils/chatTitleInTab';
import { useTeamE2eeOnly, useTeamPolicy, getTeamPolicy } from '../../utils/teamPolicy';
import { compressPrivateContext, getServiceModel, resolvePrivateModel, effectiveReasoning, PrivateRecall } from '../../utils/privatemodeClient';
import { IMAGE_RECALL_ENABLED, collectRecallCandidates, requestAttachmentRecall } from '../../utils/imageRecall';
import { buildMemorySystemPart, memoryUpdateDue, updateMemoryFromChat } from '../../utils/memory';
import { getActiveLocation, locationSystemPart, locationLabel } from '../../utils/location';
import { buildCompressionInput, sanitizeSummary, contextSystemPart, dropStaleContext, hasValidCompressedContext, messagesForModel } from '../../utils/contextCompression';
import { useFiles, useDateSetting, useAISettings } from '../../hooks/useLocalStorage';
import { useTranslation } from '../../hooks/useTranslation';
import { SponsoredContent } from './SponsoredContent';
import { SponsoredSection, SponsoredSectionAd } from '../SearchEngine/SponsoredSection';
import { Co2StatsCard } from './Co2StatsCard';
import { ProtectedDataCard } from './ProtectedDataCard';
import { PremiumOverlay } from '../UI/PremiumOverlay';
import { ErrorOverlay } from '../UI/ErrorOverlay';
import { SplitChatOverlay } from '../UI/SplitChatOverlay';
import { CSRFManager } from '../../utils/csrf';
import { storage } from '../../utils/storage';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { setupKeyboardHandler, cleanupKeyboardHandler } from '../../utils/keyboardHandler';
import { fetchProModels, ImportantNotification } from '../../utils/proModels';
import { Briefcase, Sparkles, X } from 'lucide-react';
import { useCo2Stats } from '../../hooks/useCo2Stats';
import { useProtectedData } from '../../hooks/useProtectedData';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { AudioReference } from '../../types';
import { getPricingV2 } from '../../utils/pricingV2';

interface ChatProps {
  chat: ChatType;
  onUpdateChat: (chat: ChatType) => void;
  onDeleteChat: () => void;
  workspaceInstructions?: string;
  expertInstructions?: string;
  toneInstructions?: string;
  workspaces: Workspace[];
  experts: Expert[];
  onUpdateExperts: (experts: Expert[]) => void;
  onDeleteExpert: (expertId: string) => void;
  onShowProOverlay: () => void;
  savedChatCount?: number;
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
}


const SAVE_HINT_MIN_CHATS = 2;
const SAVE_HINT_DISMISSED_KEY = 'save_chats_hint_dismissed';
const compressingChats = new Set<string>();
const failedCompressions = new Set<string>();

export default function Chat({ chat, onUpdateChat, onDeleteChat, workspaceInstructions, expertInstructions, toneInstructions, workspaces, experts, onUpdateExperts, onDeleteExpert, onShowProOverlay, savedChatCount, onToggleSidebar, isSidebarOpen }: ChatProps) {
  const { t, i18n } = useTranslation();
  const { aiSettings, saveAISettings } = useAISettings();
  const [isLoading, setIsLoading] = useState(false);
  const modelRestoreDone = useRef<string | null>(null);
  const [proModelsSettled, setProModelsSettled] = useState(false);
  const [, forceCompressRender] = useState(0);
  const chatRef = useRef(chat);
  chatRef.current = chat;
  const isMountedRef = useRef(true);
  useEffect(() => { isMountedRef.current = true; return () => { isMountedRef.current = false; }; }, []);
  const [streamingMessage, setStreamingMessage] = useState('');
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const streamingMessageRef = useRef('');
  const streamingThoughtSignatureRef = useRef<string>('');
  const [searchKeywords, setSearchKeywords] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isRecallingImages, setIsRecallingImages] = useState(false);
  const [searchDeciding, setSearchDeciding] = useState(false);
  const [recallImages, setRecallImages] = useState<ImageReference[]>([]);
  const [recalledDocs, setRecalledDocs] = useState<string[]>([]);
  const [recallDocCandidates, setRecallDocCandidates] = useState<string[]>([]);
  const [isAssemblingResults, setIsAssemblingResults] = useState(false);
  const [chatFiles, setChatFiles] = useState<Record<string, string>>({});
  const [chatImages, setChatImages] = useState<Record<string, string>>({});
  const [currentChatTitle, setCurrentChatTitle] = useState(chat.title);
  useChatTabTitle(currentChatTitle, !currentChatTitle || ['New Chat', 'Nouveau Chat', 'Neuer Chat', t('chat_new_chat'), t('newChat')].includes(currentChatTitle));
  const [sponsoredContent, setSponsoredContent] = useState<any[]>([]);
  const [isLoadingSponsoredContent, setIsLoadingSponsoredContent] = useState(false);
  const [isInfoBoxVisible, setInfoboxVisible] = useState(true);
  const [adsToken, setAdsToken] = useState('');

  const [languageToUse, setLanguageToUse] = useState(
    () => navigator.language.split('-')[0]
  );
  
  const customIcon = SETUP_CONFIG.menu_icon ? SETUP_CONFIG.menu_icon : null;

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const prevChatMessagesLength = useRef(chat.messages.length);
  const prevStreamingMessageId = useRef<string | null>(null); 

  const abortControllerRef = useRef<AbortController | null>(null);
  const streamingSearchResultsRef = useRef<{ results: any; lastUserMsgIndex: number } | null>(null);
  const streamingCitationSourcesRef = useRef<CitationSource[]>([]);
  const [streamingSearchSteps, setStreamingSearchSteps] = useState<Array<{ step: number; query: string; results: any[] }>>([]);
  const streamingSearchStepsRef = useRef<Array<{ step: number; query: string; results: any[] }>>([]);
  
  const { files, saveFile } = useFiles();
  const { useCurrentDate } = useDateSetting();
  const { totalCo2Saved, co2StatsEnabled, addCo2Saved, setCo2StatsVisible } = useCo2Stats();
  const { totalProtectedData, protectedDataEnabled, addProtectedData, setProtectedDataVisible } = useProtectedData();
  const streamingCo2Ref = useRef<number>(0);
  const streamingProtectedDataRef = useRef<number>(0);
  const streamingSmallModelRef = useRef<boolean>(false);
  const [showSourcesModal, setShowSourcesModal] = useState(false);
  const [sourcesData, setSourcesData] = useState<any>(null);
  const [streamingSponsoredContent, setStreamingSponsoredContent] = useState<any[]>([]);
  const [streamingSponsoredContentTitle, setStreamingSponsoredContentTitle] = useState('');

  const [showPremiumOverlay, setShowPremiumOverlay] = useState(false);
  const [premiumOverlayType, setPremiumOverlayType] = useState<'premium_suggestion' | 'limit_reached'>('premium_suggestion');
  const [showSuggestedPremium, setShowSuggestedPremium] = useState(false);

  const [showErrorOverlay, setShowErrorOverlay] = useState(false);
  const [errorOverlayTitle, setErrorOverlayTitle] = useState('');
  const [errorOverlayText, setErrorOverlayText] = useState('');
  const [errorOverlayShowPro, setErrorOverlayShowPro] = useState(false);
  const [errorOverlayIcon, setErrorOverlayIcon] = useState('warning');
  const [errorOverlayProStyle, setErrorOverlayProStyle] = useState<'default' | 'pro'>('default');

  const [hasProKey, setHasProKey] = useState(false);
  const [webUnavailable, setWebUnavailable] = useState(false);
  useEffect(() => {
    const onUnavailable = () => setWebUnavailable(true);
    window.addEventListener('webSearchUnavailable', onUnavailable);
    return () => window.removeEventListener('webSearchUnavailable', onUnavailable);
  }, []);
  useEffect(() => { setWebUnavailable(false); }, [chat.id]);
  const [saveHintDismissed, setSaveHintDismissed] = useState(true);
  useEffect(() => {
    storage.settings.get(SAVE_HINT_DISMISSED_KEY)
      .then(v => setSaveHintDismissed(v === '1'))
      .catch(() => setSaveHintDismissed(false));
  }, []);
  const dismissSaveHint = () => {
    setSaveHintDismissed(true);
    storage.settings.set(SAVE_HINT_DISMISSED_KEY, '1').catch(() => {});
  };
  const [sectionSponsoredAds, setSectionSponsoredAds] = useState<SponsoredSectionAd[]>([]);

  const [showSplitOverlay, setShowSplitOverlay] = useState(false);
  const [splitMessageId, setSplitMessageId] = useState<string | null>(null);

  const [importantNotification, setImportantNotification] = useState<ImportantNotification | null>(null);
  const [showImportantNotification, setShowImportantNotification] = useState(false);

  useEffect(() => {
    if (hasProKey || !SETUP_CONFIG.get_sponsored_content) {
      setSectionSponsoredAds([]);
      return;
    }

    let cancelled = false;
    getPricingV2('chat').then((data) => {
      const ads = data?.sponsored_section_ads;
      if (!cancelled && Array.isArray(ads)) {
        setSectionSponsoredAds(ads as SponsoredSectionAd[]);
      }
    });
    return () => { cancelled = true; };
  }, [hasProKey]);

  const defaultSponsoredContent = [];

  useEffect(() => {
    setupKeyboardHandler();
    return () => {
      cleanupKeyboardHandler();
    };
  }, []);

  useEffect(() => {
    const loadVisibility = async () => {
      try {
        const stored = await storage.settings.get('hideInfoBoxes');
        setInfoboxVisible(stored !== 'true');
      } catch (error) {
      }
    };

    loadVisibility();
  }, []);

  useEffect(() => {
    const loadLanguage = async () => {
      let lang;
      try {
        const savedLanguage = await storage.settings.get('language');
        lang = savedLanguage || navigator.language.split('-')[0];
      } catch (error) {
        lang = navigator.language.split('-')[0];
      }
      setLanguageToUse(lang);
    };
    loadLanguage();
  }, []);

  useEffect(() => {
    const loadSponsoredContent = async () => {
      let languageToUse;
      try {
        const savedLanguage = await storage.settings.get('language');
        languageToUse = savedLanguage || navigator.language.split('-')[0];
      } catch (error) {
        languageToUse = navigator.language.split('-')[0];
      }
      
      const proKey = await capacitorStorage.getItem('pro_key');

      if (proKey) {
        setSponsoredContent([]);
        return;
      }

      if (!SETUP_CONFIG.get_sponsored_content) {
        setSponsoredContent(defaultSponsoredContent);
        return;
      }
       
      setIsLoadingSponsoredContent(true);
      try {
        const queryParams = [];
        if (languageToUse) {
          queryParams.push(`lang=${languageToUse}`);
        }
        const sponsoredToken = localStorage.getItem('sp_token');
        if (sponsoredToken) {
          queryParams.push(`sponsor_token=${sponsoredToken}`);
        }
        const queryString = queryParams.join('&');
            
        const fetch_url = `https://www.xprivo.com/auth/sponsored${queryString ? `?${queryString}` : ''}`;
        
        const response = await fetch(fetch_url, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        });
  
        if (response.ok) {
          const data = await response.json();
          if (data && typeof data === 'object' && data.sponsored_content && Array.isArray(data.sponsored_content)) {
            if (data.sponsored_content.length > 0) {
              setSponsoredContent(data.sponsored_content);
            } else {
              setSponsoredContent(defaultSponsoredContent);
            }
            
            if (data.sponsored_token) {
              localStorage.setItem('sp_token', data.sponsored_token);
            }
          } else {
            setSponsoredContent(defaultSponsoredContent);
          }
        } else {
          setSponsoredContent(defaultSponsoredContent);
        }
      } catch (error) {
        setSponsoredContent(defaultSponsoredContent);
      } finally {
        setIsLoadingSponsoredContent(false);
      }
    };
    
    loadSponsoredContent();
  }, []);

  const handleFreeClick = () => {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', {
        detail: {
          title: t('pro_upgrade_title'),
          text: t('free_label_title'),
          showProButton: true,
          icon: 'upgrade'
        }
      }));
  };

  const handleProtectedClick = () => {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', {
        detail: {
          title: t('protected_label_title'),
          text: t('protected_label_text'),
          showProButton: false,
          icon: 'protected'
        }
      }));
  };
  
  useEffect(() => {
    const handleStorageChange = async () => {
      const proKey = await capacitorStorage.getItem('pro_key');
      if (proKey) {
        setSponsoredContent([]);
      } else if (sponsoredContent.length === 0) {
        const loadSponsoredContent = async () => {
          if (!SETUP_CONFIG.get_sponsored_content) {
            setSponsoredContent(defaultSponsoredContent);
            return;
          }

          let languageToUse;
          try {
            const savedLanguage = await storage.settings.get('language');
            languageToUse = savedLanguage || navigator.language.split('-')[0];
          } catch (error) {
            console.error('Error getting language from storage, using browser default:', error);
            languageToUse = navigator.language.split('-')[0];
          }
          
          try { 
            const queryParams = [];
            if (languageToUse) {
              queryParams.push(`lang=${languageToUse}`);
            }
            const sponsoredToken = localStorage.getItem('sp_token');
            if (sponsoredToken) {
              queryParams.push(`sponsor_token=${sponsoredToken}`);
            }
            const queryString = queryParams.join('&');
            
            const fetch_url = `https://www.xprivo.com/auth/sponsored${queryString ? `?${queryString}` : ''}`;
            const response = await fetch(fetch_url);
            if (response.ok) {
              const data = await response.json();
              if (data && typeof data === 'object' && data.sponsored_content && Array.isArray(data.sponsored_content)) {
                if (data.sponsored_content.length > 0) {
                  setSponsoredContent(data.sponsored_content);
                } else {
                  setSponsoredContent(defaultSponsoredContent);
                }
                
                if (data.sponsored_token) {
                  localStorage.setItem('sp_token', data.sponsored_token);
                }
              } else {
                setSponsoredContent(defaultSponsoredContent);
              }
            } else {
              setSponsoredContent(defaultSponsoredContent);
            }
          } catch (error) {
            setSponsoredContent(defaultSponsoredContent);
          }
        };
        loadSponsoredContent();
      }
    };
    
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('accountStatusChanged', handleStorageChange);
    
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('accountStatusChanged', handleStorageChange);
    };
  }, [sponsoredContent.length]);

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
    const loadProModels = async () => {
      let lang: string | undefined;
      try {
        const savedLanguage = await storage.settings.get('language');
        lang = savedLanguage || navigator.language.split('-')[0];
      } catch {
        lang = navigator.language.split('-')[0];
      }

      const proModelsData = await fetchProModels(lang);

      if (proModelsData && proModelsData.extra_models) {
        const extraModels = proModelsData.extra_models;
        const extraModelNames = Object.keys(extraModels);

        let currentSettings = aiSettings;
        try {
          const storedRaw = await storage.settings.get('aiSettings');
          if (storedRaw) currentSettings = JSON.parse(storedRaw);
        } catch { }

        const xprivoEndpoint = currentSettings.endpoints.find(ep => ep.id === 'default' || ep.name === 'xPrivo');

        if (xprivoEndpoint) {
          const currentXprivoModels = xprivoEndpoint.models.filter(m => m === 'xprivo');
          const updatedModels = [...currentXprivoModels, ...extraModelNames];

          const modelMetadata: Record<string, any> = {};
          extraModelNames.forEach(modelName => {
            const em = extraModels[modelName];
            modelMetadata[modelName] = {
              ...em,
              audio: em.audio === true,
            };
          });

          const updatedEndpoint = {
            ...xprivoEndpoint,
            models: updatedModels,
            modelMetadata
          };

          const otherEndpoints = currentSettings.endpoints.filter(ep => ep.id !== xprivoEndpoint.id);
          const updatedEndpoints = [updatedEndpoint, ...otherEndpoints];

          let selectedModel = currentSettings.selectedModel;
          const selectedEndpoint = currentSettings.endpoints.find(ep => ep.models.includes(selectedModel));
          const isOnDefaultEndpoint = !selectedEndpoint || selectedEndpoint.id === 'default' || selectedEndpoint.name === 'xPrivo';
          if (isOnDefaultEndpoint && selectedModel !== 'xprivo' && !extraModelNames.includes(selectedModel)) {
            selectedModel = 'xprivo';
          }

          const restored = pickRestoredModel(chatRef.current, updatedEndpoints.flatMap(ep => ep.models.map(id => ({ id, meta: ep.modelMetadata?.[id] }))), selectedModel, await getE2eeModelOptions());
          if (restored) selectedModel = restored;
          modelRestoreDone.current = chatRef.current.id;

          const updatedSettings = {
            ...currentSettings,
            endpoints: updatedEndpoints,
            selectedModel,
            extraModels
          };

          saveAISettings(updatedSettings);
        }
      }

      if (proModelsData && proModelsData.important_notification) {
        const notif = proModelsData.important_notification;
        if (notif.title) {
          try {
            const storedVersionRaw = await storage.settings.get('important_notification');
            const storedVersion = storedVersionRaw ? parseInt(storedVersionRaw, 10) : null;
            if (storedVersion === null || notif.notification_version > storedVersion) {
              setImportantNotification(notif);
              setShowImportantNotification(true);
              await storage.settings.set('important_notification', String(notif.notification_version));
            }
          } catch {
            setImportantNotification(notif);
            setShowImportantNotification(true);
          }
        }
      }
    };

    loadProModels().catch(() => { }).finally(() => setProModelsSettled(true));
  }, []);
  
  useEffect(() => {
    const handleShowSources = (event: CustomEvent) => {
      setSourcesData(event.detail.results);
      setShowSourcesModal(true);
    };

    const handleShowPremiumOverlay = (event: CustomEvent) => {
      setPremiumOverlayType(event.detail.type);
      setShowPremiumOverlay(true);
    };

    const handleShowSuggestedPremium = (event: CustomEvent) => {
      setShowSuggestedPremium(true);
    };

    window.addEventListener('showSearchSources', handleShowSources as EventListener);
    window.addEventListener('showPremiumOverlay', handleShowPremiumOverlay as EventListener);
    window.addEventListener('showSuggestedPremium', handleShowSuggestedPremium as EventListener);

    const handleShowErrorOverlay = (event: CustomEvent) => {
      const { title, text, showProButton, icon, proButtonStyle } = event.detail;
      setErrorOverlayProStyle(proButtonStyle === 'pro' ? 'pro' : 'default');
      setErrorOverlayTitle(title);
      setErrorOverlayText(text);
      setErrorOverlayShowPro(showProButton || false);
      setShowErrorOverlay(true);
      setErrorOverlayIcon(icon);
    };

    window.addEventListener('showErrorOverlay', handleShowErrorOverlay as EventListener);

    return () => {
      window.removeEventListener('showSearchSources', handleShowSources as EventListener);
      window.removeEventListener('showPremiumOverlay', handleShowPremiumOverlay as EventListener);
      window.removeEventListener('showSuggestedPremium', handleShowSuggestedPremium as EventListener);
      window.removeEventListener('showErrorOverlay', handleShowErrorOverlay as EventListener);
    };
  }, []);

  useEffect(() => {
    setCurrentChatTitle(chat.title);
  }, [chat.title]);

  useEffect(() => {
    const handleChatTitleUpdate = (event: CustomEvent) => {
      const { chatId, title } = event.detail;
      if (chatId === chat.id) {
        setCurrentChatTitle(title);
      }
    };

    const handleChatTemperatureUpdate = (event: CustomEvent) => {
      const { chatId, temperature } = event.detail;
      if (chatId === chat.id) {
        const updatedChat = { ...chat, temperature, updatedAt: new Date() };
        onUpdateChat(updatedChat);
      }
    };

    const handleChatSystemPromptUpdate = (event: CustomEvent) => {
        const { chatId, systemPrompt } = event.detail;
        if (chatId === chat.id) {
            const updatedChat = { ...chat, systemPrompt, updatedAt: new Date() };
            onUpdateChat(updatedChat);
        }
    };

    window.addEventListener('chatTitleUpdated', handleChatTitleUpdate as EventListener);
    window.addEventListener('chatTemperatureUpdated', handleChatTemperatureUpdate as EventListener);
    window.addEventListener('chatSystemPromptUpdated', handleChatSystemPromptUpdate as EventListener);
    return () => {
      window.removeEventListener('chatTitleUpdated', handleChatTitleUpdate as EventListener);
      window.removeEventListener('chatTemperatureUpdated', handleChatTemperatureUpdate as EventListener);
      window.removeEventListener('chatSystemPromptUpdated', handleChatSystemPromptUpdate as EventListener);
    };
  }, [chat.id, chat, onUpdateChat]);

  useEffect(() => {
    const currentChatFiles = Object.fromEntries(
      Object.entries(files).filter(([key]) => key.startsWith(`${chat.id}_file_`))
    );
    const currentChatImages = Object.fromEntries(
      Object.entries(files).filter(([key]) => key.startsWith(`${chat.id}_image_`))
    );
    setChatFiles(currentChatFiles);
    setChatImages(currentChatImages);
  }, [files, chat.id]);

  const availableFiles = Object.fromEntries(
    Object.entries(chatFiles).map(([key, content]) => {
      const fileName = key.replace(`${chat.id}_file_`, '');
      return [fileName, { id: key, name: fileName, content, type: 'doc' as const }];
    })
  );

  const availableImages = Object.fromEntries(
    Object.entries(chatImages).map(([key, content]) => {
      const imageName = key.replace(`${chat.id}_image_`, '');
      return [imageName, { id: key, name: imageName, content, type: 'image' as const, mimeType: 'image/jpeg' }];
    })
  );

  useEffect(() => {
    if (chat.messages.length > 0) {
      const scrollToBottom = () => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
        }
      };
      setTimeout(scrollToBottom, 50);
      setTimeout(scrollToBottom, 300);
      setTimeout(scrollToBottom, 800);
    }
  }, [chat.id]);

  useEffect(() => {
    const currentMessagesLength = chat.messages.length;

    const scrollToBottom = () => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
      }
    };

    if (currentMessagesLength > prevChatMessagesLength.current && chat.messages[currentMessagesLength - 1]?.role === 'user') {
      scrollToBottom();
    }

    else if (streamingMessageId && streamingMessageId !== prevStreamingMessageId.current) {
      scrollToBottom();
    }

    prevChatMessagesLength.current = currentMessagesLength;
    prevStreamingMessageId.current = streamingMessageId;

  }, [chat.messages, streamingMessageId]);
  

  useEffect(() => {
    if (!proModelsSettled || modelRestoreDone.current === chat.id) return;
    modelRestoreDone.current = chat.id;
    (async () => {
      try {
        const raw = await storage.settings.get('aiSettings');
        const current = raw ? JSON.parse(raw) : aiSettings;
        const target = pickRestoredModel(chatRef.current, current.endpoints.flatMap((ep: any) => ep.models.map((id: string) => ({ id, meta: ep.modelMetadata?.[id] }))), current.selectedModel, await getE2eeModelOptions());
        if (target && current.selectedModel !== target) saveAISettings({ ...current, selectedModel: target });
      } catch { }
    })();
  }, [proModelsSettled, chat.id]);

  useEffect(() => {
    const onChange = async () => {
      if (chatRef.current.messages.length > 0) return;
      try {
        const opts = await getE2eeModelOptions();
        if (!opts.globalE2ee) return;
        const raw = await storage.settings.get('aiSettings');
        if (!raw) return;
        const current = JSON.parse(raw);
        const target = pickRestoredModel(chatRef.current, current.endpoints.flatMap((ep: any) => ep.models.map((id: string) => ({ id, meta: ep.modelMetadata?.[id] }))), current.selectedModel, opts);
        if (target && current.selectedModel !== target) saveAISettings({ ...current, selectedModel: target });
      } catch { }
    };
    window.addEventListener('globalE2EEChanged', onChange);
    window.addEventListener('teamPolicyChanged', onChange);
    return () => { window.removeEventListener('globalE2EEChanged', onChange); window.removeEventListener('teamPolicyChanged', onChange); };
  }, []);

  const teamEuOnly = useTeamPolicy().euOnly;
  useEffect(() => {
    if (!teamEuOnly) return;
    const models = aiSettings.endpoints.flatMap(ep => ep.models.map(id => ({ id, meta: ep.modelMetadata?.[id] as any })));
    const current = models.find(m => m.id === aiSettings.selectedModel);
    if (!current || current.meta?.is_eu_sovereign !== false) return;
    const ok = models.find(m => m.id === 'xprivo' && m.meta?.is_eu_sovereign !== false) ?? models.find(m => !m.meta?.model_type && m.meta?.is_eu_sovereign !== false);
    if (ok) saveAISettings({ ...aiSettings, selectedModel: ok.id });
  }, [teamEuOnly, aiSettings.selectedModel, aiSettings.endpoints]);

  const teamE2eeOnly = useTeamE2eeOnly();
  useEffect(() => {
    if (!teamE2eeOnly) return;
    const models = aiSettings.endpoints.flatMap(ep => ep.models.map(id => ({ id, meta: ep.modelMetadata?.[id] as any })));
    const isPriv = (m: { meta?: any }) => m.meta?.is_private_mode === true && m.meta?.provider !== 'xp_e2ee' && !m.meta?.model_type;
    const current = models.find(m => m.id === aiSettings.selectedModel);
    if (current && isPriv(current)) return;
    const first = models.find(isPriv);
    if (first) saveAISettings({ ...aiSettings, selectedModel: first.id });
  }, [teamE2eeOnly, aiSettings.selectedModel, aiSettings.endpoints]);

  const handleSendMessage = async (content: string, messageFiles: FileReference[] = [], messageImages: ImageReference[] = [], messageAudio: AudioReference | null = null, selectedModel: string, requestType: string = 'auto') => {
    setWebUnavailable(false);
    setStreamingSponsoredContent([]);
    setShowSuggestedPremium(false);

    const csrfManager = CSRFManager.getInstance();
    await csrfManager.refreshToken();

    if (!content.trim() && !messageAudio) return;
    if (isContextBlocked) return;

    const stored = localStorage.getItem('aiSettings');
    let currentAISettings = aiSettings;

    if (stored) {
      try {
        currentAISettings = JSON.parse(stored);
      } catch (error) {
        console.error('Error parsing stored AI settings:', error);
      }
    }

    const modelEndpoint = currentAISettings.endpoints.find(endpoint => {
      return endpoint.models.includes(selectedModel);
    });

    if (!modelEndpoint) {
      console.error('No endpoint found for model:', selectedModel);
      return;
    }

    const privateGate = resolvePrivateModel(modelEndpoint.modelMetadata?.[selectedModel]);
    if (privateGate?.needsPro && !hasProKey) {
      window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t('errorOverlay_proModel_title'), text: t('errorOverlay_proModel_text'), showProButton: false, icon: 'zap' } }));
      return;
    }

    const isSafeWebSearchEnabled = modelEndpoint.enableSafeWebSearch || false;

    let safeWebSearchActive = false;
    try {
      const storedSafeWebSearch = await storage.settings.get('safeWebSearchActive');
      safeWebSearchActive = storedSafeWebSearch === 'true';
    } catch (error) {
      console.error('Error loading safeWebSearchActive:', error);
    }

    messageFiles.forEach(file => {
      const fileKey = `${chat.id}_file_${file.name}`;
      saveFile(fileKey, file.content);
    });

    messageImages.forEach(image => {
      const imageKey = `${chat.id}_image_${image.name}`;
      saveFile(imageKey, image.content);
    });

    const userMessage: Message = {
      id: Date.now().toString(),
      content,
      role: 'user',
      timestamp: new Date(),
      files: messageFiles,
      images: messageImages,
      audio: messageAudio || undefined,
      isAudioMessage: !!(messageAudio && !content.trim())
    };

    let updatedMessages = [...chat.messages, userMessage];

    let updatedChat = {
      ...chat,
      messages: updatedMessages,
      lastModel: selectedModel,
      lastModelPrivate: !!privateGate && privateGate.provider !== 'xp_e2ee',
      ...(privateGate && privateGate.provider !== 'xp_e2ee' && { usedPrivateMode: true }),
      updatedAt: new Date()
    };

   if (updatedMessages.length === 1 && userMessage.role === 'user') {
      const isDefaultTitle = ['New Chat', 'Nouveau Chat', 'Neuer Chat', t('chat_new_chat')].includes(chat.title);
      if (isDefaultTitle) {
        const titleBase = content.trim() || (messageAudio ? t('chat_voice_message') : t('chat_new_chat'));
        const newTitle = titleBase.slice(0, 50) + (titleBase.length > 50 ? '...' : '');
        updatedChat.title = newTitle;
        setCurrentChatTitle(newTitle);
      }
    }

    onUpdateChat(updatedChat);

    let hasMentionedAttachments = false;
    const mentions = content.match(/@(\w+)/g);

    if (mentions) {
      for (const mention of mentions) {
        const itemName = mention.substring(1);
        if (availableFiles[itemName]) {
          hasMentionedAttachments = true;
          break;
        }
      }
    }

    const useWeb = isSafeWebSearchEnabled && safeWebSearchActive && (!hasMentionedAttachments || !!resolvePrivateModel(modelEndpoint.modelMetadata?.[selectedModel]));
    await handleRegularMessage(updatedMessages, selectedModel, modelEndpoint, requestType, updatedChat, useWeb);
  };
  

  const handleRegularMessage = async (
    inputMessages: Message[],
    selectedModel: string,
    modelEndpoint: any,
    requestType: string,
    updatedChat: ChatType,
    useWeb: boolean = false
  ) => {
    let updatedMessages = inputMessages;

    const selectedModelMeta = modelEndpoint.modelMetadata?.[selectedModel];
    if (selectedModelMeta?.can_use_web === false) useWeb = false;
    const privateInfo = resolvePrivateModel(selectedModelMeta);
    const xpV2 = privateInfo?.provider === 'xp_e2ee' && privateInfo.transport === 'v2';
    updatedChat = {
      ...updatedChat,
      lastModel: selectedModel,
      lastModelPrivate: !!privateInfo && privateInfo.provider !== 'xp_e2ee',
      ...(privateInfo && privateInfo.provider !== 'xp_e2ee' && { usedPrivateMode: true }),
    };
    const teamPol = await getTeamPolicy();
    if (!teamPol.webSearch) { useWeb = false; requestType = 'off'; }
    else if (!teamPol.deepSearch && requestType === 'deep') requestType = 'normal';
    let privateWeb: { decision: any; lang: string; mode: 'auto' | 'normal' | 'deep'; location?: string } | undefined;
    if (privateInfo && !xpV2 && useWeb) {
      const decision = await getServiceModel('decision');
      if (decision) {
        let webMode: 'auto' | 'normal' | 'deep' = 'auto';
        try {
          const stored = await storage.settings.get('requestType');
          const picked = stored || requestType;
          if (picked === 'auto' || picked === 'normal' || picked === 'deep') webMode = (picked === 'deep' && !teamPol.deepSearch) ? 'normal' : picked;
        } catch { }
        const locNow = await getActiveLocation(webMode === 'deep' ? 'deep' : 'web');
        privateWeb = { decision, lang: languageToUse, mode: webMode, ...(locNow && { location: locationLabel(locNow) }) };
      } else {
        useWeb = false;
      }
    }

    const shouldIncludeRequestType = modelEndpoint.enableWebSearch || false;
    const finalRequestType = shouldIncludeRequestType ? requestType : undefined;

    setIsLoading(true);
    setIsAssemblingResults(false);
    setStreamingSearchSteps([]);
    streamingSearchStepsRef.current = [];
    streamingSearchResultsRef.current = null;
    streamingCitationSourcesRef.current = [];
    let recalledRefs: ImageReference[] = [];
    let privateRecall: PrivateRecall | undefined;
    let decidedFiles: string[] | undefined;
    setRecallImages([]);
    setRecallDocCandidates([]);
    setRecalledDocs([]);
    setIsRecallingImages(false);
    const recallPack = (IMAGE_RECALL_ENABLED || DOC_CONTEXT_ENABLED)
      ? collectRecallCandidates(updatedMessages, availableImages, {
          includeImages: IMAGE_RECALL_ENABLED && modelAcceptsImages(selectedModel),
          files: DOC_CONTEXT_ENABLED ? files : undefined,
          chatId: chat.id,
        })
      : null;
    if (recallPack) {
      const imgCands = recallPack.candidates.filter(c => c.kind === 'image');
      const fileCands = recallPack.candidates.filter(c => c.kind === 'file');
      const chosen = (ids: number[]) => ({
        images: imgCands.filter(c => ids.includes(c.id)).map(c => c.image!),
        files: fileCands.filter(c => ids.includes(c.id)).map(c => c.name),
      });
      if (!privateInfo) {
        if (/^https:\/\/www\.xprivo\.com\//.test(modelEndpoint.url)) {
          setRecallImages(imgCands.map(c => c.image!));
          setRecallDocCandidates(fileCands.map(c => c.name));
          setIsRecallingImages(true);
          const r = await requestAttachmentRecall(recallPack.input, modelEndpoint.authorization);
          if (r.ok) {
            const ch = chosen(r.ids);
            recalledRefs = ch.images;
            decidedFiles = ch.files;
            setRecalledDocs(ch.files);
          }
          setRecallImages(recalledRefs);
          setRecallDocCandidates([]);
          setIsRecallingImages(false);
        }
      } else {
        const recallDecision = privateWeb?.decision ?? await getServiceModel('decision');
        if (recallDecision) {
          setRecallImages(imgCands.map(c => c.image!));
          setRecallDocCandidates(fileCands.map(c => c.name));
          setIsRecallingImages(true);
          privateRecall = {
            decision: recallDecision,
            input: recallPack.input,
            images: Object.fromEntries(imgCands.map(c => [c.id, c.image!.content])),
            files: Object.fromEntries(fileCands.map(c => [c.id, c.name])),
            onResult: (ids) => {
              const ch = chosen(ids);
              setRecallImages(ch.images);
              setRecalledDocs(ch.files);
              setRecallDocCandidates([]);
              setIsRecallingImages(false);
            },
          };
        }
      }
    }
    if (useWeb && !privateInfo && DOC_CONTEXT_ENABLED) {
      const docsHere = planDocuments({ messages: messagesForModel(updatedChat, updatedMessages), files, chatId: chat.id, isPrivate: false, decided: decidedFiles });
      if (docsHere.uses.length > 0) useWeb = false;
    }
    const recallLastUserId = [...updatedMessages].reverse().find(m => m.role === 'user')?.id;

    if (useWeb) {
      let modeNow: string = privateWeb?.mode ?? requestType;
      try { const stored = await storage.settings.get('requestType'); if (stored) modeNow = privateWeb?.mode ?? stored; } catch { }
      setSearchDeciding(modeNow === 'auto');
      setIsSearching(true);
      setSearchKeywords('');
      setSearchResults(null);
    }
    const apiMessages: APIMessage[] = [];
    let imagesDropped = false;

    const systemParts = [];

    if (useCurrentDate) {
     const today = new Date();
     const day = String(today.getDate()).padStart(2, '0');
     const month = String(today.getMonth() + 1).padStart(2, '0');
     const year = today.getFullYear();
    
     const currentDate = `${day}.${month}.${year}`; 
     systemParts.push(`Today is ${currentDate}`);
    }

    if (workspaceInstructions) {
      systemParts.push(workspaceInstructions);
    }

    if (expertInstructions) {
      systemParts.push(expertInstructions);
    }

    if (toneInstructions && !expertInstructions) {
      systemParts.push(toneInstructions);
    }

    if (chat.systemPrompt) {
      systemParts.push(chat.systemPrompt);
    }

    const useCompressedContext = hasValidCompressedContext({ ...updatedChat, messages: updatedMessages });
    if (useCompressedContext) {
      systemParts.push(contextSystemPart(updatedChat.compressedContext!.trim()));
    }

    const lastUserText = [...updatedMessages].reverse().find(m => m.role === 'user')?.content || '';
    const memoryPart = await buildMemorySystemPart({ isPrivate: !!privateInfo, hasPro: hasProKey, query: lastUserText });
    if (memoryPart) systemParts.push(memoryPart);
    const activeLocation = await getActiveLocation('chat');
    const locationPart = locationSystemPart(activeLocation);
    if (locationPart) systemParts.push(locationPart);

    const systemPrompt = systemParts.join('\n\n');
    if (systemPrompt) {
      apiMessages.push({ role: 'system', content: systemPrompt });
    }

    const modelMessages = messagesForModel(updatedChat, updatedMessages);
    const docBase = { messages: modelMessages, files, chatId: chat.id, isPrivate: !!privateInfo, systemChars: systemPrompt.length };
    const prepared = DOC_CONTEXT_ENABLED
      ? await prepareLongDocs({ ...docBase, decided: decidedFiles }, { allowAi: !privateInfo && /^https:\/\/www\.xprivo\.com\//.test(modelEndpoint.url), authorization: modelEndpoint.authorization })
      : { maps: {}, routes: {} };
    const planFor = (decided?: string[], routes?: Record<string, AiRoute>) => planDocuments({ ...docBase, decided, maps: prepared.maps, routes: routes ?? prepared.routes });
    let docUses: DocUse[] = [];
    if (privateInfo && !xpV2 && prepared.route?.docs.length) {
      const routeDecision = privateRecall?.decision ?? privateWeb?.decision ?? await getServiceModel('decision');
      if (routeDecision) {
        if (!privateRecall) {
          const lastUserText = (modelMessages[modelMessages.length - 1]?.content || '').toString();
          privateRecall = {
            decision: routeDecision,
            input: recallPack?.input ?? { question: lastUserText.replace(/\s+/g, ' ').trim().slice(0, 700), history: [], candidates: [] },
            images: {},
            files: {},
            onResult: () => {},
          };
        }
        privateRecall.route = { docs: prepared.route.docs };
      }
    }
    if (privateRecall) {
      privateRecall.fallbackFiles = planFor(undefined).recalled;
      privateRecall.buildDocBlock = (names, routes) => { const p = planFor(names, routes); docUses = p.uses; return p.block; };
    }
    const docPlan = privateRecall ? EMPTY_DOC_PLAN : planFor(decidedFiles);
    docUses = docPlan.uses;
    if (!privateRecall) setRecalledDocs(docPlan.recalled);

    modelMessages.forEach(msg => {
      if (msg.role === 'user') {
        let processedContent = msg.content;
        const mentions = msg.content.match(/@(\w+)/g);
        if (mentions && !DOC_CONTEXT_ENABLED) {
          let appendContent = '';
          mentions.forEach(mention => {
            const itemName = mention.slice(1);
            const fileKey = `${chat.id}_file_${itemName}`;
            const fileContent = files[fileKey];
            if (fileContent) {
              appendContent += `\n\n${itemName} (file):\n${fileContent}`;
            }
          });
          if (appendContent) processedContent += appendContent;
        }

        const imagesAllowed = modelAcceptsImages(selectedModel);
        const hasAttachedImages = imagesAllowed && msg.images && msg.images.length > 0;
        const mentionedImageNames = imagesAllowed ? (mentions?.map(m => m.slice(1)).filter(name => availableImages[name]) || []) : [];
        const recalledHere = (!privateInfo && msg.id === recallLastUserId) ? recalledRefs : [];
        const hasImages = hasAttachedImages || mentionedImageNames.length > 0 || recalledHere.length > 0;
        if (!imagesAllowed && ((msg.images && msg.images.length > 0) || mentions?.some(m => availableImages[m.slice(1)]))) imagesDropped = true;

        if (hasImages) {
          const contentArray: Array<{ type: 'text' | 'image_url' | 'input_audio'; text?: string; image_url?: { url: string }; input_audio?: { data: string; format: string }; }> = [{ type: 'text', text: processedContent }];
          if (msg.images) msg.images.forEach(image => contentArray.push({ type: 'image_url', image_url: { url: image.content } }));
          recalledHere.forEach(image => contentArray.push({ type: 'image_url', image_url: { url: image.content } }));
          mentionedImageNames.forEach(imageName => {
            const imageRef = availableImages[imageName];
            if (imageRef) contentArray.push({ type: 'image_url', image_url: { url: imageRef.content } });
          });
          if (msg.audio) contentArray.push({ type: 'input_audio', input_audio: { data: msg.audio.content, format: msg.audio.format } });
          apiMessages.push({ role: msg.role, content: contentArray });
        } else if (msg.audio) {
          const contentArray: Array<any> = [{ type: 'text', text: processedContent }];
          contentArray.push({ type: 'input_audio', input_audio: { data: msg.audio.content, format: msg.audio.format } });
          apiMessages.push({ role: msg.role, content: contentArray });
        } else {
          apiMessages.push({ role: msg.role, content: processedContent });
        }
      } else {
        const msgToSend: any = { role: msg.role, content: msg.role === 'assistant' && msg.userEdited ? collapseBlankLines(msg.content) : msg.content };
        if (msg.role === 'assistant' && msg.thoughtSignature) {
          msgToSend.thought_signature = msg.thoughtSignature;
        }
        apiMessages.push(msgToSend);
      }
    });
    injectDocBlock(apiMessages, docPlan.block);

    if (imagesDropped) showNoImagesNotice();

    let extraBodyObj: any = {};
    if (updatedChat.extraBody) {
      try { extraBodyObj = JSON.parse(updatedChat.extraBody); } catch(e) {}
    }
    const reasoningEffort = extraBodyObj.reasoning_effort;
    const { reasoning_effort: _re, ...extraBodyWithoutReasoning } = extraBodyObj;
    const isApiModel = modelEndpoint.url === 'https://api.xprivo.com/v1/chat/completions';
    if (/^https:\/\/(www|api)\.xprivo\.com\/v1\/chat\/completions/.test(modelEndpoint.url) && !('url_context' in extraBodyWithoutReasoning)) {
      extraBodyWithoutReasoning.url_context = [];
    }

    let searchLocation: Awaited<ReturnType<typeof getActiveLocation>> = null;
    if (useWeb && (!privateInfo || xpV2)) {
      let locMode: string = requestType;
      try { const stored = await storage.settings.get('requestType'); if (stored) locMode = stored; } catch { }
      searchLocation = await getActiveLocation(locMode === 'deep' ? 'deep' : 'web');
    }

    if (!useWeb && (!privateInfo || xpV2) && !isApiModel && 'web_search' in extraBodyWithoutReasoning) extraBodyWithoutReasoning.web_search = 'off';

    const apiRequest: any = {
      messages: apiMessages,
      model: xpV2 ? privateInfo!.finalModelName : selectedModel,
      endpoint: modelEndpoint.url,
      authorization: modelEndpoint.authorization,
      ...(xpV2 && { xp: true }),
      ...(xpV2 ? { reasoning_effort: effectiveReasoning(privateInfo!, reasoningEffort) } : (reasoningEffort && reasoningEffort !== 'off' && { reasoning_effort: reasoningEffort })),
      extra_body: Object.keys(extraBodyWithoutReasoning).length > 0 ? extraBodyWithoutReasoning : undefined,
      ...(finalRequestType && !isApiModel && (useWeb || !!privateInfo) && { request_type: finalRequestType }),
      ...(SETUP_CONFIG.add_ads_token && { ads_token: adsToken }),
      ...(SETUP_CONFIG.add_chat_language && { chat_language: languageToUse }),
      use_web: useWeb ? 'on' : 'off',
      ...(searchLocation && { user_location: searchLocation }),
      ...(privateInfo && !xpV2 && {
        private: {
          finalModelName: privateInfo.finalModelName,
          reasoning: effectiveReasoning(privateInfo, reasoningEffort),
          sysPrompt: privateInfo.sysPrompt,
          web: privateWeb,
          urlContext: Array.isArray(extraBodyObj.url_context) ? extraBodyObj.url_context.filter((u: unknown) => typeof u === 'string') : undefined,
          recall: privateRecall,
          attachedDocs: [...new Set([...[...((modelMessages[modelMessages.length - 1]?.content || '').matchAll(/@(\w+)/g))].map(x => x[1]), ...(decidedFiles ?? [])])].filter(n => !!files[`${chat.id}_file_${n}`]),
        },
      }),
    };

    const chatTemperature = updatedChat.temperature ?? 0.2;
    if (chatTemperature >= 0 && chatTemperature <= 2) {
      apiRequest.temperature = chatTemperature;
    }
    if (updatedChat.maxTokens !== undefined && updatedChat.maxTokens > 0) {
      apiRequest.max_tokens = updatedChat.maxTokens;
    }
    apiRequest.stream = updatedChat.stream ?? true;
    if (updatedChat.jsonOutput) {
      apiRequest.stream = false;
      apiRequest.response_format = { type: "json_object" };
      if (updatedChat.jsonSchema && updatedChat.jsonSchema.trim()) {
        try {
          apiRequest.response_format = { type: "json_schema", json_schema: { name: "custom_schema", strict: true, schema: JSON.parse(updatedChat.jsonSchema) } };
        } catch (e) {}
      }
    }

    const streamingId = (Date.now() + 1).toString();
    setStreamingMessageId(streamingId);
    setStreamingMessage('');
    streamingMessageRef.current = '';
    streamingThoughtSignatureRef.current = '';
    streamingCo2Ref.current = 0;
    streamingProtectedDataRef.current = 0;

    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    await sendChatMessage(
      apiRequest,
      (chunk) => {
        setIsSearching(false);
        setIsAssemblingResults(false);
        streamingMessageRef.current += chunk;
        setStreamingMessage(prev => prev + chunk);
      },
      (adstoken) => setAdsToken(adstoken),
      (adstitle) => setStreamingSponsoredContentTitle(adstitle),
      (ads) => setStreamingSponsoredContent(ads),
      (error, detail) => {
        setIsLoading(false); setIsRecallingImages(false);
        setIsSearching(false);
        setIsAssemblingResults(false);
        setStreamingMessage('');
        setStreamingMessageId(null);
        streamingMessageRef.current = '';
        setStreamingSponsoredContent([]);
        abortControllerRef.current = null;

        // console.error("An error occurred:", error); | V5

        if (error === 'context_too_big') {
          const warning: Message = {
            id: streamingId,
            content: t('contextLimit_title'),
            role: 'assistant',
            timestamp: new Date(),
            contextLimit: true,
            contextLimitModel: selectedModel,
          };
          failedCompressions.delete(chat.id);
          onUpdateChat({ ...updatedChat, messages: [...updatedMessages, warning], updatedAt: new Date() });
          return;
        }

        const baseText = t('errorTryAgain');
        const errorContent = isApiModel && detail ? `**Error:** ${detail}` : baseText;
        const errorMessage: Message = { id: streamingId, content: errorContent, role: 'assistant', timestamp: new Date(), isError: true };
        onUpdateChat({ ...updatedChat, messages: [...updatedMessages, errorMessage], updatedAt: new Date() });
      },
      () => {
        setIsLoading(false); setIsRecallingImages(false);
        setIsSearching(false);
        setIsAssemblingResults(false);
        const finalContent = streamingMessageRef.current;
        if (finalContent && finalContent.trim()) {
          const sig = streamingThoughtSignatureRef.current || undefined;
          const citations = streamingCitationSourcesRef.current.length > 0 ? streamingCitationSourcesRef.current : undefined;
          const stepsSnapshot = streamingSearchStepsRef.current;
          const deepSteps = stepsSnapshot.length > 0 ? stepsSnapshot : undefined;
          const co2Saved = streamingCo2Ref.current || undefined;
          if (co2Saved && co2Saved > 0) addCo2Saved(co2Saved);
          const protectedData = streamingProtectedDataRef.current || undefined;
          if (protectedData && protectedData > 0) addProtectedData(protectedData);
          const smallModel = streamingSmallModelRef.current || undefined;
          if (smallModel) { window.dispatchEvent(new CustomEvent('smallModelDetected')); }
          const assistantMessage: Message = { id: streamingId, content: finalContent, role: 'assistant', timestamp: new Date(), model: selectedModel, ...(privateInfo && privateInfo.provider !== 'xp_e2ee' && { privateMode: true }), ...(docUses.length > 0 && { docsUsed: docUses }), ...(sig && { thoughtSignature: sig }), ...(citations && { citationSources: citations }), ...(deepSteps && { deepSearchSteps: deepSteps }), ...(co2Saved && { co2Saved }), ...(smallModel && { smallModel }) };
          let baseMessages = updatedMessages;
          const searchRef = streamingSearchResultsRef.current;
          if (searchRef && searchRef.lastUserMsgIndex !== -1) {
            const userMsg = updatedMessages[searchRef.lastUserMsgIndex];
            baseMessages = [
              ...updatedMessages.slice(0, searchRef.lastUserMsgIndex),
              { ...userMsg, searchResults: searchRef.results },
              ...updatedMessages.slice(searchRef.lastUserMsgIndex + 1)
            ];
          }
          const finalUpdatedChat = { ...updatedChat, messages: [...baseMessages, assistantMessage], updatedAt: new Date() };
          setStreamingMessage('');
          streamingMessageRef.current = '';
          streamingThoughtSignatureRef.current = '';
          setStreamingMessageId(null);
          setStreamingSearchSteps([]);
          streamingSearchStepsRef.current = [];
          streamingSearchResultsRef.current = null;
          streamingCitationSourcesRef.current = [];
          onUpdateChat(finalUpdatedChat);
          if (hasProKey && memoryUpdateDue(finalUpdatedChat)) {
            updateMemoryFromChat({ chat: finalUpdatedChat, isPrivate: !!privateInfo, hasPro: hasProKey, endpoint: modelEndpoint }).then(res => {
              if (res && 'memoryUserCount' in res && res.memoryUserCount !== undefined && chatRef.current.id === finalUpdatedChat.id) {
                onUpdateChat({ ...chatRef.current, memoryUserCount: res.memoryUserCount });
              }
            }).catch(() => {});
          }
        } else {
          setStreamingMessage('');
          streamingMessageRef.current = '';
          streamingThoughtSignatureRef.current = '';
          setStreamingMessageId(null);
          setStreamingSearchSteps([]);
          streamingSearchStepsRef.current = [];
          streamingSearchResultsRef.current = null;
          streamingCitationSourcesRef.current = [];
        }
        abortControllerRef.current = null;
      },
      signal,
      t,
      () => {
        setIsSearching(false);
        setIsAssemblingResults(true);
      },
      (results) => {
        setIsSearching(false);
        setIsAssemblingResults(false);
        const serpData: SearchResults = {
          success: true,
          content: '',
          serp: results.map(r => ({
            position: 0,
            title: r.title,
            link: r.link,
            redirect_link: r.link,
            favicon: r.favicon || '',
            snippet: r.snippet,
            snippet_highlighted_words: [],
            source: ''
          }))
        };
        setSearchResults(serpData);
        streamingCitationSourcesRef.current = results.map((r: any, i: number) => ({
          index: i + 1,
          title: r.title || '',
          link: r.link || '',
          snippet: r.snippet || '',
          favicon: r.favicon || '',
        }));
        const lastUserMsgIndex = updatedMessages.map(m => m.role).lastIndexOf('user');
        streamingSearchResultsRef.current = { results: serpData, lastUserMsgIndex };
        if (lastUserMsgIndex !== -1) {
          const userMsg = updatedMessages[lastUserMsgIndex];
          const updatedMessagesWithSearch = [
            ...updatedMessages.slice(0, lastUserMsgIndex),
            { ...userMsg, searchResults: serpData },
            ...updatedMessages.slice(lastUserMsgIndex + 1)
          ];
          const chatWithSearch = { ...updatedChat, messages: updatedMessagesWithSearch, updatedAt: new Date() };
          onUpdateChat(chatWithSearch);
        }
      },
      (sig) => { streamingThoughtSignatureRef.current = sig; },
      (transcript) => {
        const lastUserMsgIndex = updatedMessages.map(m => m.role).lastIndexOf('user');
        if (lastUserMsgIndex !== -1) {
          const userMsg = updatedMessages[lastUserMsgIndex];
          const updatedMsg = { ...userMsg, content: transcript, isAudioMessage: false };
          const newMessages = [
            ...updatedMessages.slice(0, lastUserMsgIndex),
            updatedMsg,
            ...updatedMessages.slice(lastUserMsgIndex + 1)
          ];
          updatedMessages = newMessages;
          onUpdateChat({ ...updatedChat, messages: newMessages, updatedAt: new Date() });
        }
      },
      (stepData) => {
        setStreamingSearchSteps(prev => {
          const existing = prev.findIndex(s => s.step === stepData.step);
          let next: Array<{ step: number; query: string; results: any[] }>;
          if (existing !== -1) {
            next = [...prev];
            next[existing] = stepData;
          } else {
            next = [...prev, stepData];
          }
          streamingSearchStepsRef.current = next;
          return next;
        });
      },
      (co2Saved) => { streamingCo2Ref.current = co2Saved; },
      (protectedDataKb) => { streamingProtectedDataRef.current = protectedDataKb; },
      (smallModel) => { streamingSmallModelRef.current = smallModel; }
    );
  };

  const handleSendMessageIsolated = async (
    newMessagesArray: Message[], 
    userContent: string, 
    userFiles: FileReference[], 
    userImages: ImageReference[],
    selectedModel?: string,
    requestType: string = 'auto'
  ) => {
    setStreamingSponsoredContent([]);
    const stored = localStorage.getItem('aiSettings');
    let currentAISettings = aiSettings;
    if (stored) {
      try { currentAISettings = JSON.parse(stored); }
      catch (error) { console.error('Error parsing stored AI settings:', error); }
    }
    const modelToUse = selectedModel || currentAISettings.selectedModel;
    const modelEndpoint = currentAISettings.endpoints.find(endpoint => endpoint.models.includes(modelToUse));

    if (!modelEndpoint) { console.error('No endpoint found for model:', modelToUse); return; }
    
    const shouldIncludeRequestType = modelEndpoint.enableWebSearch || false;
    const finalRequestType = shouldIncludeRequestType ? requestType : undefined;
    setIsLoading(true);
    
    const apiMessages: APIMessage[] = [];
    let imagesDropped = false;

    const systemParts = [];

    if (useCurrentDate) {
      const today = new Date();
      const day = String(today.getDate()).padStart(2, '0');
      const month = String(today.getMonth() + 1).padStart(2, '0');
      const year = today.getFullYear();
      
      const currentDate = `${day}.${month}.${year}`;
      systemParts.push(`Today is ${currentDate}`);
    }

    if (workspaceInstructions) {
      systemParts.push(workspaceInstructions);
    }

    if (expertInstructions) {
      systemParts.push(expertInstructions);
    }

    if (toneInstructions && !expertInstructions) {
      systemParts.push(toneInstructions);
    }

    if (chat.systemPrompt) {
      systemParts.push(chat.systemPrompt);
    }

    const systemPrompt = systemParts.join('\n\n');
    if (systemPrompt) apiMessages.push({ role: 'system', content: systemPrompt });

    const isoDocPlan = planDocuments({ messages: newMessagesArray, files, chatId: chat.id, isPrivate: false, systemChars: systemPrompt.length });
    setRecalledDocs(isoDocPlan.recalled);

    newMessagesArray.forEach(msg => {
      if (msg.role === 'user') {
        let processedContent = msg.content;
        const mentions = msg.content.match(/@(\w+)/g);
        if (mentions && !DOC_CONTEXT_ENABLED) {
          let appendContent = '';
          mentions.forEach(mention => {
            const itemName = mention.slice(1);
            const fileKey = `${chat.id}_file_${itemName}`;
            const fileContent = files[fileKey];
            if (fileContent) appendContent += `\n\n${itemName} (file):\n${fileContent}`;
          });
          if (appendContent) processedContent += appendContent;
        }

        const imagesAllowed = modelAcceptsImages(modelToUse);
        const hasAttachedImages = imagesAllowed && msg.images && msg.images.length > 0;
        const mentionedImageNames = imagesAllowed ? (mentions?.map(m => m.slice(1)).filter(name => availableImages[name]) || []) : [];
        const hasImages = hasAttachedImages || mentionedImageNames.length > 0;
        if (!imagesAllowed && ((msg.images && msg.images.length > 0) || mentions?.some(m => availableImages[m.slice(1)]))) imagesDropped = true;

        if (hasImages) {
          const contentArray: Array<{ type: 'text' | 'image_url' | 'input_audio'; text?: string; image_url?: { url: string }; input_audio?: { data: string, format: string } }> = [{ type: 'text', text: processedContent }];
          if (msg.images) msg.images.forEach(image => contentArray.push({ type: 'image_url', image_url: { url: image.content } }));
          mentionedImageNames.forEach(imageName => {
            const imageRef = availableImages[imageName];
            if (imageRef) contentArray.push({ type: 'image_url', image_url: { url: imageRef.content } });
          });
          if (msg.audio) contentArray.push({ type: 'input_audio', input_audio: { data: msg.audio.content, format: msg.audio.format } });
          apiMessages.push({ role: msg.role, content: contentArray });
        } else if (msg.audio) {
          const contentArray: Array<any> = [{ type: 'text', text: processedContent }];
          contentArray.push({ type: 'input_audio', input_audio: { data: msg.audio.content, format: msg.audio.format } });
          apiMessages.push({ role: msg.role, content: contentArray });
        } else {
          apiMessages.push({ role: msg.role, content: processedContent });
        }
      } else {
        const msgToSend: any = { role: msg.role, content: msg.role === 'assistant' && msg.userEdited ? collapseBlankLines(msg.content) : msg.content };
        if (msg.role === 'assistant' && msg.thoughtSignature) {
          msgToSend.thought_signature = msg.thoughtSignature;
        }
        apiMessages.push(msgToSend);
      }
    });
    injectDocBlock(apiMessages, isoDocPlan.block);

    if (imagesDropped) showNoImagesNotice();

    let extraBodyObj: any = {};
    if (chat.extraBody) {
      try { extraBodyObj = JSON.parse(chat.extraBody); } catch(e) {}
    }
    const reasoningEffort = extraBodyObj.reasoning_effort;
    const { reasoning_effort: _re2, ...extraBodyWithoutReasoning } = extraBodyObj;

    const apiRequest: any = {
      messages: apiMessages,
      model: modelToUse,
      temperature: chat.temperature ?? 0.2,
      endpoint: modelEndpoint.url,
      authorization: modelEndpoint.authorization,
      ...(reasoningEffort && reasoningEffort !== 'off' && { reasoning_effort: reasoningEffort }),
      extra_body: Object.keys(extraBodyWithoutReasoning).length > 0 ? extraBodyWithoutReasoning : undefined,
      ...(finalRequestType && { request_type: finalRequestType }),
      ...(SETUP_CONFIG.add_ads_token && { ads_token: adsToken }),
      ...(SETUP_CONFIG.add_chat_language && { chat_language: languageToUse }),
      use_web: 'off',
    };
    if (chat.maxTokens !== undefined && chat.maxTokens > 0) {
      apiRequest.max_tokens = chat.maxTokens;
    }
    apiRequest.stream = chat.stream ?? true;
    if (chat.jsonOutput) {
      apiRequest.stream = false;
      apiRequest.response_format = { type: "json_object" };
      if (chat.jsonSchema && chat.jsonSchema.trim()) {
        try {
          apiRequest.response_format = { type: "json_schema", json_schema: { name: "custom_schema", strict: true, schema: JSON.parse(chat.jsonSchema) } };
        } catch (e) {}
      }
    }

    const streamingId = (Date.now() + 1).toString();
    setStreamingMessageId(streamingId);
    setStreamingMessage('');
    streamingMessageRef.current = '';
    streamingThoughtSignatureRef.current = '';
    streamingCo2Ref.current = 0;
    streamingProtectedDataRef.current = 0;
    streamingSmallModelRef.current = false;

    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    await sendChatMessage(
      apiRequest,
      (chunk) => {
        streamingMessageRef.current += chunk;
        setStreamingMessage(prev => prev + chunk);
      },
      (adstoken) => { setAdsToken(adstoken); },
      (sponsoredAdsTitle) => { setStreamingSponsoredContentTitle(sponsoredAdsTitle); },
      (sponsoredAds) => { setStreamingSponsoredContent(sponsoredAds); },
      (_error, detail) => {
        setIsLoading(false); setIsRecallingImages(false);
        setStreamingMessage('');
        streamingMessageRef.current = '';
        setStreamingMessageId(null);
        setStreamingSponsoredContentTitle('');
        setStreamingSponsoredContent([]);

        // console.error("An error occurred:", error); | V5

        const isIsolatedApiModel = modelEndpoint.url === 'https://api.xprivo.com/v1/chat/completions';
        const baseText = t('errorTryAgain');
        const errorContent = isIsolatedApiModel && detail ? `**Error:** ${detail}` : baseText;
        const errorMessage: Message = { id: streamingId, content: errorContent, role: 'assistant', timestamp: new Date(), isError: true };
        onUpdateChat({ ...chat, messages: [...newMessagesArray, errorMessage], updatedAt: new Date() });
      },
      () => {
        const finalContent = streamingMessageRef.current;
        if (finalContent && finalContent.trim()) {
          const sig = streamingThoughtSignatureRef.current || undefined;
          const co2Saved = streamingCo2Ref.current || undefined;
          if (co2Saved && co2Saved > 0) addCo2Saved(co2Saved);
          const protectedData = streamingProtectedDataRef.current || undefined;
          if (protectedData && protectedData > 0) addProtectedData(protectedData);
          const smallModel = streamingSmallModelRef.current || undefined;
          if (smallModel) { window.dispatchEvent(new CustomEvent('smallModelDetected')); }
          const assistantMessage: Message = { id: streamingId, content: finalContent, role: 'assistant', timestamp: new Date(), ...(isoDocPlan.uses.length > 0 && { docsUsed: isoDocPlan.uses }), ...(sig && { thoughtSignature: sig }), ...(co2Saved && { co2Saved }), ...(smallModel && { smallModel }) };
          const finalUpdatedChat: ChatType = { ...chat, messages: [...newMessagesArray, assistantMessage], updatedAt: new Date() };
          setStreamingMessage('');
          streamingMessageRef.current = '';
          streamingThoughtSignatureRef.current = '';
          setStreamingMessageId(null);
          setIsLoading(false); setIsRecallingImages(false);
          onUpdateChat(finalUpdatedChat);
        } else {
          setStreamingMessage('');
          streamingMessageRef.current = '';
          streamingThoughtSignatureRef.current = '';
          setStreamingMessageId(null);
          setIsLoading(false); setIsRecallingImages(false);
        }
        abortControllerRef.current = null;
      },
      signal,
      t,
      undefined,
      undefined,
      (sig) => { streamingThoughtSignatureRef.current = sig; },
      undefined,
      undefined,
      (co2Saved) => { streamingCo2Ref.current = co2Saved; },
      (protectedDataKb) => { streamingProtectedDataRef.current = protectedDataKb; },
      (smallModel) => { streamingSmallModelRef.current = smallModel; }
    );
  };

  const handleStopStreaming = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsLoading(false); setIsRecallingImages(false);
      setIsSearching(false);
      setIsAssemblingResults(false);
      setStreamingSponsoredContentTitle('');
      setStreamingSponsoredContent([]);
    }
  };

  const handleEditMessage = (messageId: string, newContent: string, audio?: import('../../types').AudioReference | null) => {
    setStreamingSponsoredContent([]);
    setShowSuggestedPremium(false);
    const messageIndex = chat.messages.findIndex(m => m.id === messageId);
    if (messageIndex === -1) return;

    const originalMessage = chat.messages[messageIndex];
    const editedMessage: Message = {
      ...originalMessage,
      content: newContent.trim(),
      ...(originalMessage.role === 'assistant' ? { userEdited: originalMessage.userEdited || newContent.trim() !== originalMessage.content.trim() } : {}),
      timestamp: new Date(),
      searchResults: null,
      audio: audio || undefined,
      isAudioMessage: !!(audio && !newContent.trim()),
    };

    if (originalMessage.role === 'assistant') {
      const updatedMessages = [...chat.messages];
      updatedMessages[messageIndex] = editedMessage;
      const updatedChat: ChatType = { ...chat, messages: updatedMessages, updatedAt: new Date() };
      onUpdateChat(updatedChat);
      return;
    }

    const newMessagesArray: Message[] = chat.messages.slice(0, messageIndex);
    newMessagesArray.push(editedMessage);

    const updatedChat: ChatType = dropStaleContext({ ...chat, messages: newMessagesArray, updatedAt: new Date() });
    onUpdateChat(updatedChat);

    if (originalMessage.role === 'user') {
      const stored = localStorage.getItem('aiSettings');
      let currentAISettings = aiSettings;
      if (stored) { try { currentAISettings = JSON.parse(stored); } catch (error) { console.error('Error parsing stored AI settings:', error); } }
      const modelEndpoint = currentAISettings.endpoints.find(endpoint => endpoint.models.includes(aiSettings.selectedModel));
      const isSafeWebSearchEnabled = modelEndpoint?.enableSafeWebSearch || false;

      setTimeout(async () => {
        let safeWebSearchActive = false;
        try {
          const storedSafeWebSearch = await storage.settings.get('safeWebSearchActive');
          safeWebSearchActive = storedSafeWebSearch === 'true';
        } catch (error) {
          console.error('Error loading safeWebSearchActive:', error);
        }

        let hasMentionedAttachments = false;
        const mentions = newContent.match(/@(\w+)/g);
        if (mentions) {
          for (const mention of mentions) {
            const itemName = mention.substring(1);
            if (availableFiles[itemName]) {
              hasMentionedAttachments = true;
              break;
            }
          }
        }

    const useWeb = isSafeWebSearchEnabled && safeWebSearchActive && (!hasMentionedAttachments || !!resolvePrivateModel(modelEndpoint.modelMetadata?.[aiSettings.selectedModel]));
        handleRegularMessage(newMessagesArray, aiSettings.selectedModel, modelEndpoint, 'auto', updatedChat, useWeb);
      }, 50);
    }
  };

  const handleRetryMessage = (messageId: string) => {
    setStreamingSponsoredContent([]);
    setShowSuggestedPremium(false);
    const messageIndex = chat.messages.findIndex(m => m.id === messageId);
    if (messageIndex === -1) return;

    let userMessageIndex = -1;
    for (let i = messageIndex - 1; i >= 0; i--) {
      if (chat.messages[i].role === 'user') {
        userMessageIndex = i;
        break;
      }
    }
    if (userMessageIndex === -1) return;
    
    const userMessage = chat.messages[userMessageIndex];
    const newMessagesArray: Message[] = chat.messages.slice(0, userMessageIndex + 1);
    const updatedChat: ChatType = dropStaleContext({ ...chat, messages: newMessagesArray, updatedAt: new Date() });
    onUpdateChat(updatedChat);

    setTimeout(async () => {
      const stored = localStorage.getItem('aiSettings');
      let currentAISettings = aiSettings;
      if (stored) {
        try { currentAISettings = JSON.parse(stored); } catch (error) { console.error('Error parsing stored AI settings:', error); }
      }
      const modelEndpoint = currentAISettings.endpoints.find(endpoint => endpoint.models.includes(aiSettings.selectedModel));
      const isSafeWebSearchEnabled = modelEndpoint?.enableSafeWebSearch || false;

      let safeWebSearchActive = false;
      if (isSafeWebSearchEnabled) {
        try {
          const storedSafeWebSearch = await storage.settings.get('safeWebSearchActive');
          safeWebSearchActive = storedSafeWebSearch === 'true';
        } catch (error) {
          console.error('Error loading safeWebSearchActive:', error);
        }
      }

      let hasMentionedAttachments = false;
      const mentions = userMessage.content.match(/@(\w+)/g);
      if (mentions) {
        for (const mention of mentions) {
          const itemName = mention.substring(1);
          if (availableFiles[itemName]) {
            hasMentionedAttachments = true;
            break;
          }
        }
      }

    const useWeb = isSafeWebSearchEnabled && safeWebSearchActive && (!hasMentionedAttachments || !!resolvePrivateModel(modelEndpoint.modelMetadata?.[aiSettings.selectedModel]));
      handleRegularMessage(newMessagesArray, aiSettings.selectedModel, modelEndpoint, 'auto', updatedChat, useWeb);
    }, 50);
  };

  const handleUpdateChatTitle = (title: string) => {
    const updatedChat = { ...chat, title: title.trim(), updatedAt: new Date() };
    setCurrentChatTitle(title.trim());
    onUpdateChat(updatedChat);
    
    window.dispatchEvent(new CustomEvent('chatTitleUpdated', {
      detail: { chatId: chat.id, title: title.trim() }
    }));
  };

  const handleUpdateTemperature = (temperature: number) => {
    const updatedChat = { ...chat, temperature, updatedAt: new Date() };
    onUpdateChat(updatedChat);
    window.dispatchEvent(new CustomEvent('chatTemperatureUpdated', {
      detail: { chatId: chat.id, temperature }
    }));
  };

  const handleUpdateSystemPrompt = (systemPrompt: string) => {
    const updatedChat = { ...chat, systemPrompt, updatedAt: new Date() };
    onUpdateChat(updatedChat);
    window.dispatchEvent(new CustomEvent('chatSystemPromptUpdated', {
      detail: { chatId: chat.id, systemPrompt }
    }));
  };

  const handleMentionFile = (fileName: string) => {
    if ((window as any).addMentionToInput) {
      (window as any).addMentionToInput(fileName);
    }
  };

  const handleFileProcessed = (file: FileReference) => {
    const fileKey = `${chat.id}_file_${file.name}`;
    saveFile(fileKey, file.content);
  };

  const modelAcceptsImages = (modelId?: string): boolean => {
    const id = modelId ?? aiSettings.selectedModel;
    const meta = aiSettings.endpoints.find(ep => ep.models.includes(id))?.modelMetadata?.[id] as any;
    return meta?.accepts_images !== false;
  };

  const showNoImagesNotice = () => {
    setErrorOverlayTitle(t('chat_images_not_supported_title'));
    setErrorOverlayText(t('chat_images_not_supported_text'));
    setErrorOverlayShowPro(false);
    setErrorOverlayIcon('warning');
    setShowErrorOverlay(true);
  };

  const handleImageProcessed = (image: ImageReference) => {
    if (!modelAcceptsImages()) { showNoImagesNotice(); return; }
    const imageKey = `${chat.id}_image_${image.name}`;
    saveFile(imageKey, image.content);
  };

  const handleSplitMessage = (messageId: string) => {
    setSplitMessageId(messageId);
    setShowSplitOverlay(true);
  };

  const handleConfirmSplit = async (newTitle: string) => {
    if (!splitMessageId) return;

    const messageIndex = chat.messages.findIndex(m => m.id === splitMessageId);
    if (messageIndex === -1) return;

    const messagesUpToSplit = chat.messages.slice(0, messageIndex + 1).filter(m => !m.contextLimit);

    const newChatId = `chat_${Date.now()}`;

    const currentStoredFiles = await storage.files.get();
    const allFiles = currentStoredFiles ? JSON.parse(currentStoredFiles) : {};

    const filesToCopy: Record<string, string> = {};

    const copiedMessages = messagesUpToSplit.map((message) => {
      const copiedMessage = { ...message };

      if (message.files && message.files.length > 0) {
        copiedMessage.files = message.files.map((file) => {
          const oldFileKey = `${chat.id}_file_${file.name}`;
          const newFileKey = `${newChatId}_file_${file.name}`;
          const fileContent = allFiles[oldFileKey] || file.content;

          if (fileContent) {
            filesToCopy[newFileKey] = fileContent;
          }

          return {
            ...file,
            id: newFileKey
          };
        });
      }

      if (message.images && message.images.length > 0) {
        copiedMessage.images = message.images.map((image) => {
          const oldImageKey = `${chat.id}_image_${image.name}`;
          const newImageKey = `${newChatId}_image_${image.name}`;
          const imageContent = allFiles[oldImageKey] || image.content;

          if (imageContent) {
            filesToCopy[newImageKey] = imageContent;
          }

          return {
            ...image,
            id: newImageKey
          };
        });
      }

      const mentions = message.content.match(/@(\w+)/g);
      if (mentions) {
        mentions.forEach(mention => {
          const itemName = mention.slice(1);

          const oldFileKey = `${chat.id}_file_${itemName}`;
          if (allFiles[oldFileKey] && !filesToCopy[`${newChatId}_file_${itemName}`]) {
            filesToCopy[`${newChatId}_file_${itemName}`] = allFiles[oldFileKey];
          }

          const oldImageKey = `${chat.id}_image_${itemName}`;
          if (allFiles[oldImageKey] && !filesToCopy[`${newChatId}_image_${itemName}`]) {
            filesToCopy[`${newChatId}_image_${itemName}`] = allFiles[oldImageKey];
          }
        });
      }

      return copiedMessage;
    });

    const allOldFileKeys = Object.keys(allFiles).filter(key => key.startsWith(`${chat.id}_`));
    allOldFileKeys.forEach(oldKey => {
      const suffix = oldKey.substring(chat.id.length + 1);
      const newKey = `${newChatId}_${suffix}`;
      if (!filesToCopy[newKey] && allFiles[oldKey]) {
        filesToCopy[newKey] = allFiles[oldKey];
      }
    });

    if (Object.keys(filesToCopy).length > 0) {
      const updatedFiles = { ...allFiles, ...filesToCopy };
      try {
        await storage.files.set(JSON.stringify(updatedFiles));

        window.dispatchEvent(new CustomEvent('filesUpdated', {
          detail: { files: updatedFiles }
        }));
      } catch (error) {
        console.error('Error copying files:', error);
      }
    }

    const newChat: ChatType = {
      id: newChatId,
      title: newTitle,
      messages: copiedMessages,
      systemPrompt: chat.systemPrompt,
      temperature: chat.temperature,
      workspaceId: chat.workspaceId,
      expertId: chat.expertId,
      ...(chat.compressedContext && chat.compressedContextUpToId && messagesUpToSplit.some(m => m.id === chat.compressedContextUpToId)
        ? { compressedContext: chat.compressedContext, compressedContextUpToId: chat.compressedContextUpToId }
        : {}),
      createdAt: new Date(),
      updatedAt: new Date()
    };

    window.dispatchEvent(new CustomEvent('addNewChat', {
      detail: { chat: newChat }
    }));

    setSplitMessageId(null);
  };

  const lastChatMessage = chat.messages[chat.messages.length - 1];
  const isContextBlocked = !!lastChatMessage?.contextLimit;
  const isCompressingContext = compressingChats.has(chat.id);
  const compressContextFailed = failedCompressions.has(chat.id);

  const getCompressibleBlock = (c: ChatType): { block: Message[]; failedUser: Message | null; warningId: string | null } => {
    const warnIdx = [...c.messages].map(m => !!m.contextLimit).lastIndexOf(true);
    if (warnIdx === -1) return { block: [], failedUser: null, warningId: null };
    let userIdx = -1;
    for (let i = warnIdx - 1; i >= 0; i--) {
      if (c.messages[i].role === 'user' && !c.messages[i].contextLimit) { userIdx = i; break; }
    }
    if (userIdx === -1) return { block: [], failedUser: null, warningId: c.messages[warnIdx].id };
    const before = c.messages.slice(0, userIdx);
    const block = messagesForModel(c, before).filter(m => !m.isError);
    return { block, failedUser: c.messages[userIdx], warningId: c.messages[warnIdx].id };
  };
  const realMessageCount = chat.messages.filter(m => !m.contextLimit && !m.isError).length;
  const canCompressContext = isContextBlocked && realMessageCount > 2 && getCompressibleBlock(chat).block.length > 0;

  const handleCompressContext = async () => {
    const target = chat;
    if (compressingChats.has(target.id)) return;
    const { block, failedUser, warningId } = getCompressibleBlock(target);
    if (!failedUser || !warningId || block.length === 0) return;
    const warning = target.messages.find(m => m.id === warningId);
    const privateModel = warning?.contextLimitModel;
    if (!privateModel) return;

    compressingChats.add(target.id);
    failedCompressions.delete(target.id);
    forceCompressRender(n => n + 1);

    try {
      const previous = hasValidCompressedContext(target) ? target.compressedContext : undefined;
      const input = buildCompressionInput(block, previous);
      const compressor = await getServiceModel('compression');
      if (!compressor) throw new Error('no_compression_model');
      const raw = await compressPrivateContext({
        model: compressor.finalModelName,
        reasoning: compressor.defaultReason,
        system: input.system,
        user: input.user,
      });
      const summary = sanitizeSummary(raw);

      const latest = chatRef.current.id === target.id ? chatRef.current : target;
      if (!latest.messages.some(m => m.id === warningId)) return;

      const boundaryId = block[block.length - 1].id;
      const compressedChat: ChatType = {
        ...latest,
        compressedContext: summary,
        compressedContextUpToId: boundaryId,
        messages: latest.messages.filter(m => m.id !== warningId),
        updatedAt: new Date(),
      };
      failedCompressions.delete(target.id);
      onUpdateChat(compressedChat);

      if (isMountedRef.current && chatRef.current.id === target.id) {
        const stored = localStorage.getItem('aiSettings');
        let currentAISettings = aiSettings;
        if (stored) { try { currentAISettings = JSON.parse(stored); } catch { } }
        const modelEndpoint = currentAISettings.endpoints.find(endpoint => endpoint.models.includes(privateModel));
        if (modelEndpoint) {
          setTimeout(() => {
            handleRegularMessage(compressedChat.messages, privateModel, modelEndpoint, 'auto', compressedChat, false);
          }, 50);
        }
      }
    } catch (error) {
      console.error('Context compression failed:', error instanceof Error ? error.message : 'unknown');
      failedCompressions.add(target.id);
    } finally {
      compressingChats.delete(target.id);
      if (isMountedRef.current) forceCompressRender(n => n + 1);
    }
  };

  const displayMessages = [...chat.messages];
  if (streamingMessage && streamingMessageId && !chat.messages.find(m => m.id === streamingMessageId)) {
    const streamingCitations = streamingCitationSourcesRef.current;
    displayMessages.push({
      id: streamingMessageId,
      content: streamingMessage,
      role: 'assistant',
      timestamp: new Date(),
      ...(streamingCitations.length > 0 && { citationSources: streamingCitations }),
      ...(streamingSearchSteps.length > 0 && { deepSearchSteps: streamingSearchSteps }),
    });
  }

  const totalItemCount = Object.keys(availableFiles).length + Object.keys(availableImages).length;

  const displayChat = {
    ...chat,
    title: currentChatTitle
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden">
      <ChatHeader
        chat={displayChat}
        fileCount={totalItemCount}
        files={chatFiles}
        images={chatImages}
        onUpdateChatTitle={handleUpdateChatTitle}
        onUpdateTemperature={handleUpdateTemperature}
        onUpdateSystemPrompt={handleUpdateSystemPrompt}
        onDeleteChat={onDeleteChat}
        onMentionFile={handleMentionFile}
        onToggleSidebar={onToggleSidebar}
        isSidebarOpen={isSidebarOpen}
        workspaces={workspaces}
        experts={experts}
        onUpdateExperts={onUpdateExperts}
        onDeleteExpert={onDeleteExpert}
        onUpdateChat={onUpdateChat}
      />

      {showImportantNotification && importantNotification && (
        <div className="relative z-20 pt-2 flex justify-center">
          <div
            className="relative overflow-hidden rounded-2xl border border-white/20 dark:border-white/10 w-[calc(100%-20px)] max-w-[500px]"
            style={{
              background: 'rgba(255,255,255,0.55)',
              backdropFilter: 'blur(24px) saturate(180%)',
              WebkitBackdropFilter: 'blur(24px) saturate(180%)',
              boxShadow: '0 4px 24px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.6)',
            }}
          >
            <div
              className="absolute inset-0 rounded-2xl pointer-events-none"
              style={{
                background: 'linear-gradient(135deg, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0.05) 100%)',
              }}
            />
            <div className="dark:hidden absolute inset-0 rounded-2xl pointer-events-none"
              style={{
                background: 'rgba(255,255,255,0.55)',
                backdropFilter: 'blur(24px) saturate(180%)',
              }}
            />
            <div
              className="hidden dark:block absolute inset-0 rounded-2xl pointer-events-none"
              style={{
                background: 'rgba(30,30,35,0.55)',
                backdropFilter: 'blur(24px) saturate(180%)',
                WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                boxShadow: '0 4px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)',
              }}
            />
            
            <div className="relative flex items-start min-[500px]:items-center justify-between gap-3 px-4 py-3">
              
              <div className="flex-1 min-w-0 flex flex-col min-[500px]:flex-row min-[500px]:items-center gap-2 min-[500px]:gap-3">

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white leading-snug">
                    {importantNotification.title}
                  </p>
                  {importantNotification.subtitle && (
                    <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5 leading-snug">
                      {importantNotification.subtitle}
                    </p>
                  )}
                </div>

                {importantNotification.button_text && importantNotification.button_link && (
                  <div className="flex-shrink-0 mt-1 min-[500px]:mt-0">
                    <button
                      onClick={async () => {
                        const url = importantNotification.button_link!;
                        setShowImportantNotification(false);
                        if (Capacitor.isNativePlatform()) {
                          await Browser.open({ url });
                        } else {
                          window.open(url, '_blank', 'noopener,noreferrer');
                        }
                      }}
                      className="inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-semibold text-white transition-opacity hover:opacity-80 active:opacity-70"
                      style={{
                        background: 'linear-gradient(135deg, #1a1a1a 0%, #333 100%)',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
                      }}
                    >
                      {importantNotification.button_text}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 flex-shrink-0 mt-0.5 min-[500px]:mt-0">
                {importantNotification.button_text && importantNotification.button_link && (
                  <div className="hidden min-[500px]:block w-px h-5 bg-gray-300 dark:bg-gray-600" />
                )}
                <button
                  onClick={() => setShowImportantNotification(false)}
                  className="flex items-center justify-center w-7 h-7 min-w-[1.75rem] min-h-[1.75rem] aspect-square flex-shrink-0 rounded-full transition-colors hover:bg-black/10 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400"
                  aria-label="Close notification"
                >
                  <X size={14} className="flex-shrink-0" />
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-hidden relative min-h-0">
        <div ref={scrollContainerRef} className="h-full overflow-y-auto" style={{
          WebkitOverflowScrolling: 'touch',
          paddingBottom: 'calc(220px + env(safe-area-inset-bottom))'
        }}>
          <div className="mx-auto max-w-[1200px]">
            {chat.messages.length === 0 && (
              <div className="p-4 text-center max-w-4xl mx-auto mb-8">
                {chat.workspaceId && (() => {
                  const workspace = workspaces.find(w => w.id === chat.workspaceId);
                  if (workspace) {
                    return (
                      <div className="flex items-center justify-center gap-2 mb-4 mx-auto" style={{ maxWidth: '500px' }}>
                        <Briefcase size={18} className="text-gray-600 dark:text-gray-400 flex-shrink-0" />
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-300 truncate">
                          {workspace.name}
                        </span>
                      </div>
                    );
                  }
                  return null;
                })()}

                {chat.expertId && (() => {
                  const expert = experts.find(e => e.id === chat.expertId) || getTeamExpertById(chat.expertId!);
                  if (expert) {
                    return (
                      <div className="flex items-center justify-center gap-2 mb-4 mx-auto" style={{ maxWidth: '500px' }}>
                        <Sparkles size={18} className="text-gray-600 dark:text-gray-400 flex-shrink-0" />
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-300 truncate">
                          {t('chat_expert_prefix')} {expert.name}
                        </span>
                      </div>
                    );
                  }
                  return null;
                })()}

                {customIcon && (
                  <img
                    src={customIcon}
                    alt={SETUP_CONFIG.appName + ' Logo'}
                    className="h-10 w-10 rounded-md object-cover mx-auto"
                  />
                )}


                <div className="flex flex-col items-center mb-8">
                  <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                   <span className="font-garet  font-normal">{SETUP_CONFIG.appName}</span>
                  </h1>

                  <div className="flex items-center gap-3 mt-2">
                    {hasProKey ? (
                          <span className="
                            inline-block
                            px-3 py-0.5
                            rounded-full
                            text-xs font-semibold text-white dark:text-black
                            bg-black dark:bg-white
                          ">
                            PRO
                          </span>
                      ):
                      (
                         <span onClick={(e) => handleFreeClick()} className="
                          inline-block
                          px-2.5 py-0.5
                          rounded-full 
                          text-xs font-medium
                          bg-gray-200 text-gray-700
                          dark:bg-gray-800 dark:text-gray-300 cursor-pointer
                        ">
                           {t('free_label')}
                        </span>
                      )}                
                  </div>

                </div>
                
                {co2StatsEnabled && totalCo2Saved > 0 && (
                  <div className="max-w-4xl mx-auto mb-8">
                    <Co2StatsCard totalGrams={totalCo2Saved} onClose={() => setCo2StatsVisible(false)} t={t} />
                  </div>
                )}
                {protectedDataEnabled && totalProtectedData > 0 && (
                  <div className="max-w-4xl mx-auto mb-8">
                    <ProtectedDataCard totalKb={totalProtectedData} onClose={() => setProtectedDataVisible(false)} />
                  </div>
                )}
                {!isLoadingSponsoredContent && sponsoredContent.length > 0 && streamingSponsoredContent.length === 0 && (
                  <div className="max-w-4xl mx-auto mb-8">
                    <SponsoredContent ads={sponsoredContent} t={t} />
                  </div>
                )}

                {sponsoredContent.length === 0 && (
                  <div className="max-w-4xl mx-auto">
                    <InfoBoxes />
                  </div>
                )}
                {!hasProKey && <SponsoredSection ads={sectionSponsoredAds} source="chat" />}
              </div>
            )}
              
              <MessageList
                messages={displayMessages}
                availableImages={availableImages}
                availableFiles={availableFiles}
                recalledDocs={recalledDocs}
                recallDocCandidates={recallDocCandidates}
                isRecallingImages={isRecallingImages}
                searchDeciding={searchDeciding}
                recallImages={recallImages}
                streamingSponsoredContentTitle={streamingSponsoredContentTitle}
                streamingSponsoredContent={streamingSponsoredContent}
                showSuggestedPremium={showSuggestedPremium}
                onDismissSuggestedPremium={() => setShowSuggestedPremium(false)}
                onShowPremiumOverlay={() => {
                  setPremiumOverlayType('premium_suggestion');
                  setShowPremiumOverlay(true);
                }}
                onEditMessage={handleEditMessage}
                isEditAudioSupported={(() => {
                  const ep = aiSettings.endpoints.find(e => e.models.includes(aiSettings.selectedModel));
                  const isApi = ep?.url === 'https://api.xprivo.com/v1/chat/completions';
                  const key = aiSettings.selectedModel.replace(/-pii$/, '').replace(/-stt$/, '');
                  const apiAudio = isApi && (ep?.modelMetadata?.[key]?.capabilities?.audio === true);
                  const meta = !isApi ? ep?.modelMetadata?.[aiSettings.selectedModel] : null;
                  const regularAudio = !isApi && (aiSettings.selectedModel === 'xprivo' || meta?.audio === true);
                  return apiAudio || regularAudio;
                })()}
                hasProKey={hasProKey}
                showSaveHint={!hasProKey && !saveHintDismissed && (savedChatCount ?? 0) >= SAVE_HINT_MIN_CHATS}
                onDismissSaveHint={dismissSaveHint}
                onUpgradeFromSaveHint={() => onShowProOverlay()}
                onRetryMessage={handleRetryMessage}
                canCompressContext={canCompressContext}
                isCompressingContext={isCompressingContext}
                compressContextFailed={compressContextFailed}
                onCompressContext={handleCompressContext}
                onSplitMessage={handleSplitMessage}
                isLoading={isLoading}
                streamingMessage={streamingMessage}
                streamingMessageId={streamingMessageId}
                searchKeywords={searchKeywords}
                searchResults={searchResults}
                isSearching={isSearching}
                isAssemblingResults={isAssemblingResults}
                streamingSearchSteps={streamingSearchSteps}
                messagesEndRef={messagesEndRef}
              />
              </div>
        </div>


            <div className="chat-input-wrapper fixed left-0 right-0 z-30 lg:left-64 max-w-[1000px] mx-auto"
              style={{
                bottom: '0',
                paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))',
              }}
            >
               {(chat.messages.length === 0 && !isInfoBoxVisible) || (chat.messages.length === 0 && sponsoredContent.length > 0) && SETUP_CONFIG.show_protection_badge && (
                <div className="text-center pb-2 cursor-pointer" onClick={(e) => handleProtectedClick()}>
                    <span className="inline-flex items-center gap-x-1.5 px-2.5 py-1 rounded-full  text-sm font-medium bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-300
                      ">
                        <svg 
                          className="w-5 h-5" 
                          viewBox="0 0 24 24" 
                          fill="none" 
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <g>
                            <path d="M11.5283 1.5999C11.7686 1.29437 12.2314 1.29437 12.4717 1.5999L14.2805 3.90051C14.4309 4.09173 14.6818 4.17325 14.9158 4.10693L17.7314 3.3089C18.1054 3.20292 18.4799 3.475 18.4946 3.86338L18.6057 6.78783C18.615 7.03089 18.77 7.24433 18.9984 7.32823L21.7453 8.33761C22.1101 8.47166 22.2532 8.91189 22.0368 9.23478L20.4078 11.666C20.2724 11.8681 20.2724 12.1319 20.4078 12.334L22.0368 14.7652C22.2532 15.0881 22.1101 15.5283 21.7453 15.6624L18.9984 16.6718C18.77 16.7557 18.615 16.9691 18.6057 17.2122L18.4946 20.1366C18.4799 20.525 18.1054 20.7971 17.7314 20.6911L14.9158 19.8931C14.6818 19.8267 14.4309 19.9083 14.2805 20.0995L12.4717 22.4001C12.2314 22.7056 11.7686 22.7056 11.5283 22.4001L9.71949 20.0995C9.56915 19.9083 9.31823 19.8267 9.08421 19.8931L6.26856 20.6911C5.89463 20.7971 5.52014 20.525 5.50539 20.1366L5.39427 17.2122C5.38503 16.9691 5.22996 16.7557 5.00164 16.6718L2.25467 15.6624C1.88986 15.5283 1.74682 15.0881 1.96317 14.7652L3.59221 12.334C3.72761 12.1319 3.72761 11.8681 3.59221 11.666L1.96317 9.23478C1.74682 8.91189 1.88986 8.47166 2.25467 8.33761L5.00165 7.32823C5.22996 7.24433 5.38503 7.03089 5.39427 6.78783L5.50539 3.86338C5.52014 3.475 5.89463 3.20292 6.26857 3.3089L9.08421 4.10693C9.31823 4.17325 9.56915 4.09173 9.71949 3.90051L11.5283 1.5999Z" stroke="#458eed" strokeWidth="2.088"></path>
                            <path d="M9 12L11 14L15 10" stroke="#458eed" strokeWidth="2.088" strokeLinecap="round" strokeLinejoin="round"></path>
                          </g>
                        </svg>
                        {t('always_protected')}
                      </span>
                  </div>
                )}
      
              {webUnavailable && !hasProKey && (
                <div className="w-full max-w-2xl mx-auto px-3 pb-2">
                  <div className="flex items-start gap-3 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-900/20 p-3 text-sm text-amber-900 dark:text-amber-100">
                    <span className="flex-1 leading-snug">{t('web_unavailable_notice')}</span>
                    <button
                      onClick={() => onShowProOverlay()}
                      className="shrink-0 px-3 py-1.5 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 dark:from-[#d9a420] dark:to-[#bc890d] dark:hover:from-[#c4931b] dark:hover:to-[#a87a0b] text-white font-semibold rounded-lg text-xs transition-all"
                    >
                      {t('discover_pro')}
                    </button>
                    <button onClick={() => setWebUnavailable(false)} className="shrink-0 p-1 text-amber-700 dark:text-amber-300 hover:opacity-70" aria-label={t('modal_close')}>
                      <X size={16} />
                    </button>
                  </div>
                </div>
              )}

            <div className="chat-input-container bg-gray-50 dark:bg-gray-900 rounded-xl">
              <div className="w-full max-w-2xl mx-auto">
                <ChatInput
                  onSendMessage={handleSendMessage}
                  isLoading={isLoading}
                  availableFiles={availableFiles}
                  availableImages={availableImages}
                  chatId={chat.id}
                  chat={displayChat}
                  onUpdateChat={onUpdateChat}
                  onFileProcessed={handleFileProcessed}
                  onImageProcessed={handleImageProcessed}
                  isEmpty={chat.messages.length === 0}
                  onStopStreaming={handleStopStreaming}
                  isCancellable={!!abortControllerRef.current}
                  sendDisabled={isContextBlocked}
                />
              </div>
            </div>
          </div>
      </div>

      <PremiumOverlay
        isOpen={showPremiumOverlay}
        type={premiumOverlayType}
        onClose={() => setShowPremiumOverlay(false)}
      />

      <ErrorOverlay
        isOpen={showErrorOverlay}
        title={errorOverlayTitle}
        text={errorOverlayText}
        showProButton={errorOverlayShowPro}
        onClose={() => setShowErrorOverlay(false)}
        onShowPro={onShowProOverlay}
        icon={errorOverlayIcon}
        proButtonStyle={errorOverlayProStyle}
      />

      <SplitChatOverlay
        isOpen={showSplitOverlay}
        currentTitle={currentChatTitle}
        onClose={() => {
          setShowSplitOverlay(false);
          setSplitMessageId(null);
        }}
        onConfirm={handleConfirmSplit}
      />
    </div>
  );
}
