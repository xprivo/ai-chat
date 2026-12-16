import React, { useState, useEffect, useRef } from 'react';
import { initTeamShare, useTeamExperts } from './utils/teamShare';
import { Capacitor } from '@capacitor/core';
import { Sidebar } from './components/Sidebar/Sidebar';
import Chat from './components/Chat/Chat';
import { SearchEngine } from './components/SearchEngine/SearchEngine';
import { ApiDashboardView } from './components/API/ApiDashboardView';
import { BrowserView } from './components/Browser/BrowserView';
import { EditWorkspaceModal } from './components/Sidebar/EditWorkspaceModal';
import { AddChatsModal } from './components/Sidebar/AddChatsModal';
import { RemoveChatsModal } from './components/Sidebar/RemoveChatsModal';
import { ConsentBanner } from './components/ConsentBanner/ConsentBanner';
import { ProOverlay } from './components/UI/ProOverlay';
import { OcrChoiceHost } from './components/UI/OcrChoiceOverlay';
import { XpFallbackHost } from './components/UI/XpFallbackHost';
import { TeamBenefitsOverlay } from './components/UI/TeamBenefitsOverlay';
import { TeamPricingOverlay } from './components/UI/TeamPricingOverlay';
import { TeamManageOverlay } from './components/UI/TeamManageOverlay';
import { DocTemplateSettingsOverlay, DocTemplateMode } from './components/UI/DocTemplateSettingsOverlay';
import { TeamNativeOverlay } from './components/UI/TeamNativeOverlay';
import { KeyInputOverlay } from './components/UI/KeyInputOverlay';
import { useChats, useWorkspaces, useAISettings } from './hooks/useLocalStorage';
import { useTheme } from './hooks/useTheme';
import { useTranslation } from './hooks/useTranslation';
import { CSRFManager } from './utils/csrf';
import { Chat as ChatType, Workspace, Message, Expert } from './types';
import { initializeExperts, saveExperts, getExperts, createExpert } from './utils/expertsStorage';
import { storage } from './utils/storage';
import { capacitorStorage } from './utils/capacitorStorage';
import { getTonePreference } from './utils/toneStorage';
import { tones } from './components/UI/ToneSelectionOverlay';
import { fetchProModels } from './utils/proModels';
 
function App() {
  const { chats, saveChats, isLoaded } = useChats();
  const { aiSettings, saveAISettings } = useAISettings();
  const { workspaces, saveWorkspaces } = useWorkspaces();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [chatTitles, setChatTitles] = useState<Record<string, string>>({});
  const [tempChat, setTempChat] = useState<ChatType | null>(null);
  const [experts, setExperts] = useState<Expert[]>([]);
  const [selectedToneId, setSelectedToneId] = useState<string | null>(null);
  const [showEditWorkspaceModal, setShowEditWorkspaceModal] = useState(false);
  const [showAddChatsModal, setShowAddChatsModal] = useState(false);
  const [showRemoveChatsModal, setShowRemoveChatsModal] = useState(false);
  const [selectedWorkspace, setSelectedWorkspace] = useState<Workspace | null>(null);
  const [modalChats, setModalChats] = useState<ChatType[]>([]);
  const [showProOverlay, setShowProOverlay] = useState(false);
  const [proOverlayLogin, setProOverlayLogin] = useState(false);
  const [showTeamBenefits, setShowTeamBenefits] = useState(() => {
    const path = window.location.pathname;
    return /(?:\/(?:en|fr|de|es|it|nl|pl|da|pt|bg|hr|cs|el|sl|sv|hi))?\/team-go\/?$/.test(path);
  });
  const [showTeamPricing, setShowTeamPricing] = useState(false);
  const [showTeamManage, setShowTeamManage] = useState(false);
  const [docTemplateMode, setDocTemplateMode] = useState<DocTemplateMode | null>(null);
  useEffect(() => {
    const open = (e: Event) => {
      const mode = (e as CustomEvent).detail?.mode;
      setDocTemplateMode(mode === 'team' ? 'team' : 'own');
    };
    window.addEventListener('openDocTemplateSettings', open);
    return () => window.removeEventListener('openDocTemplateSettings', open);
  }, []);
  const [showTeamNative, setShowTeamNative] = useState(false);
  const [showTeamLogin, setShowTeamLogin] = useState(false);
  const [showSearchEngine, setShowSearchEngine] = useState(false);
  const [searchEngineQuery, setSearchEngineQuery] = useState('');
  const [searchEngineOpenBrowser, setSearchEngineOpenBrowser] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isStandaloneSearch] = useState(() => {
    const path = window.location.pathname;
    return /(?:\/(?:en|fr|de|es|it|nl|pl|da|pt|bg|hr|cs|el|sl|sv|hi))?\/search\/?$/.test(path);
  });
  const [isStandaloneApi] = useState(() => {
    const path = window.location.pathname;
    return /(?:\/(?:en|fr|de|es|it|nl|pl|da|pt|bg|hr|cs|el|sl|sv|hi))?\/api\/?$/.test(path);
  });
  const [showApiDashboard, setShowApiDashboard] = useState(() => {
    const path = window.location.pathname;
    return /(?:\/(?:en|fr|de|es|it|nl|pl|da|pt|bg|hr|cs|el|sl|sv|hi))?\/api\/?$/.test(path);
  });
  const [standaloneSearchQuery] = useState(() => {
    const path = window.location.pathname;
    if (/(?:\/(?:en|fr|de|es|it|nl|pl|da|pt|bg|hr|cs|el|sl|sv|hi))?\/search\/?$/.test(path)) {
      const params = new URLSearchParams(window.location.search);
      return params.get('q') || '';
    }
    return '';
  });

  const isNative = Capacitor.isNativePlatform();
  const [showAppBrowser, setShowAppBrowser] = useState(false);
  const [appBrowserUrl, setAppBrowserUrl] = useState('');
  const [appBrowserTitle, setAppBrowserTitle] = useState('');
  const [appBrowserDescription, setAppBrowserDescription] = useState('');
  const [appBrowserFavicon, setAppBrowserFavicon] = useState('');
  const showSearchEngineRef = useRef(showSearchEngine);
  showSearchEngineRef.current = showSearchEngine;

  const browserActive = (showSearchEngine && searchEngineOpenBrowser) || (showAppBrowser && isNative);
  const showApiDashboardRef = useRef(showApiDashboard);
  showApiDashboardRef.current = showApiDashboard;
  const showTeamBenefitsRef = useRef(showTeamBenefits);
  showTeamBenefitsRef.current = showTeamBenefits;
  const chatsRef = useRef(chats);
  chatsRef.current = chats;
  const tempChatRef = useRef(tempChat);
  tempChatRef.current = tempChat;

  const setCustomAssistantIcon = async (imageUrl: string) => {
    await capacitorStorage.setItem('assistantIcon', imageUrl);
    window.dispatchEvent(new CustomEvent('assistantIconUpdated'));
  };

useEffect(() => { initTeamShare(); }, []);
  const teamExperts = useTeamExperts();

useEffect(() => {
    const loadExperts = async () => {
      const loadedExperts = await initializeExperts();
      setExperts(loadedExperts);
    };
    loadExperts();

    const handleDataRestored = () => { loadExperts(); };
    window.addEventListener('dataRestored', handleDataRestored);
    window.addEventListener('expertsExternalChange', handleDataRestored);

    try {
      const s = JSON.parse(localStorage.getItem('aiSettings') || 'null');
      if (s?.endpoints) {
        let changed = false;
        for (const ep of s.endpoints) {
          if (ep.url === 'https://www.xprivo.com/v1/chat/completions') { ep.url = 'https://www.xprivo.com/v2/chat/completions'; changed = true; }
        }
        if (changed) localStorage.setItem('aiSettings', JSON.stringify(s));
      }
    } catch {}

    const handleOpenModel = async (e: CustomEvent) => {
      const { model, apiKey, allModels } = e.detail;
      const metadata: Record<string, any> = {};
      allModels.forEach((m: any) => {
        metadata[m.model_identifier] = {
          name: m.model_name,
          ispremium: false,
          logo_url: m.icon_name ? `https://api.xprivo.com/assets/models/v1/${m.icon_name}` : '',
          reasoning: m.reasoning_effort_type !== 'none' || (m.model_type_arr?.includes('reasoning') ?? false),
          reasoningLevels: m.supported_reasoning_levels
            ? m.supported_reasoning_levels.split(',').map((l: string) => l.trim()).filter(Boolean)
            : (Array.isArray(m.reasoning_effort_arr) ? m.reasoning_effort_arr : []),
          capabilities: {
            vision: m.model_type_arr?.includes('vision') || m.model_type_arr?.includes('multimodal') || m.spec_input_arr?.includes('image'),
            audio: m.model_type_arr?.includes('audio') || m.spec_input_arr?.includes('audio')
          }
        };
      });

      const newEndpoint = {
        id: 'xprivo-api',
        name: 'xPrivo API',
        url: 'https://api.xprivo.com/v1/chat/completions',
        authorization: `Bearer ${apiKey}`,
        models: allModels.map((m: any) => m.model_identifier),
        enableWebSearch: true,
        enableSafeWebSearch: false,
        modelMetadata: metadata
      };

      const currentSettings = JSON.parse(localStorage.getItem('aiSettings') || '{}');
      let otherEndpoints = (currentSettings.endpoints || []).filter((ep: any) => ep.id !== 'xprivo-api' && ep.url !== 'https://api.xprivo.com/v1/chat/completions');
      let defaultEndpoint = otherEndpoints.find((ep: any) => ep.id === 'default' || ep.url === 'https://www.xprivo.com/v2/chat/completions');
      if (!defaultEndpoint) {
        defaultEndpoint = {
          id: 'default',
          name: 'xPrivo',
          url: 'https://www.xprivo.com/v2/chat/completions',
          authorization: 'Bearer API_KEY_XPRIVO',
          models: ['xprivo'],
          enableWebSearch: false,
          enableSafeWebSearch: true
        };
        otherEndpoints.push(defaultEndpoint);
      }

      const proModelsData = await fetchProModels().catch(() => null);
      if (proModelsData?.extra_models) {
        const extraModelNames = Object.keys(proModelsData.extra_models);
        const baseModels = (defaultEndpoint.models as string[]).filter((m: string) => m === 'xprivo');
        const mergedModels = Array.from(new Set([...baseModels, ...extraModelNames]));
        const proMetadata: Record<string, any> = {};
        extraModelNames.forEach(name => { proMetadata[name] = proModelsData.extra_models[name]; });
        defaultEndpoint = {
          ...defaultEndpoint,
          models: mergedModels,
          modelMetadata: proMetadata
        };
        otherEndpoints = otherEndpoints.map((ep: any) =>
          ep.id === defaultEndpoint.id ? defaultEndpoint : ep
        );
      }

      saveAISettings({
        ...currentSettings,
        endpoints: [newEndpoint, ...otherEndpoints],
        selectedModel: model.model_identifier
      });

      setSelectedChatId(null);
      handleNewChat();
      setIsSidebarOpen(false);
      setShowApiDashboard(false);
      if (window.location.pathname === '/api') window.history.replaceState({}, '', '/');
    };
    window.addEventListener('openApiModelInChat', handleOpenModel as EventListener);

    return () => {
      window.removeEventListener('dataRestored', handleDataRestored);
      window.removeEventListener('expertsExternalChange', handleDataRestored);
      window.removeEventListener('openApiModelInChat', handleOpenModel as EventListener);
    };
  }, [saveAISettings]);

  useEffect(() => {
    const loadTonePreference = async () => {
      const toneId = await getTonePreference();
      setSelectedToneId(toneId);
    };
    loadTonePreference();

    const handleToneChange = () => {
      loadTonePreference();
    };

    window.addEventListener('tonePreferenceChanged', handleToneChange);
    return () => window.removeEventListener('tonePreferenceChanged', handleToneChange);
  }, []);

  useEffect(() => {
  }, [chats, isLoaded]);

  useEffect(() => {
    if (isStandaloneSearch) return;
    if (!isLoaded) return;

    const initLaunchScreen = async () => {
      if (isNative) {
        const launchScreen = await storage.settings.get('launchScreen');
        if (launchScreen === 'search') {
          setShowSearchEngine(true);
          setIsInitialized(true);
          return;
        }
      }
      if (selectedChatId === null && !tempChat) {
        handleNewChat();
      }
      setIsInitialized(true);
    };

    initLaunchScreen();
  }, [isLoaded, isStandaloneSearch]);

  const [pendingOpen, setPendingOpen] = useState<'storage' | 'team' | 'settings' | null>(null);
  useEffect(() => {
    if (isStandaloneSearch) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('openStorage') === '1') {
      window.history.replaceState({}, '', window.location.pathname);
      setPendingOpen('storage');
    }
    if (params.get('openSettings') === '1') {
      window.history.replaceState({}, '', window.location.pathname);
      setPendingOpen('settings');
    }
    if (params.get('openTeamOverlay') === '1') {
      window.history.replaceState({}, '', window.location.pathname);
      setPendingOpen('team');
    }
  }, [isStandaloneSearch]);

  useEffect(() => {
    if (!pendingOpen || !isLoaded || !isInitialized) return;
    if (pendingOpen === 'storage') window.dispatchEvent(new CustomEvent('openStorageView'));
    else if (pendingOpen === 'settings') window.dispatchEvent(new CustomEvent('openSettingsView'));
    else handleShowTeamOverlay();
    setPendingOpen(null);
  }, [pendingOpen, isLoaded, isInitialized]);

  useEffect(() => {
    const titles = Object.fromEntries(
      chats.map(chat => [chat.id, chat.title])
    );
    setChatTitles(titles);
  }, [chats]);

  useEffect(() => {
    const handleChatTitleUpdate = (event: CustomEvent) => {
      const { chatId, title } = event.detail;

      setChatTitles(prev => ({
        ...prev,
        [chatId]: title
      }));
      
      const currentChats = chatsRef.current;
      const updatedChats = currentChats.map(chat => 
        chat.id === chatId ? { ...chat, title, updatedAt: new Date() } : chat
      );
      
      const hasChanges = currentChats.some(chat => chat.id === chatId && chat.title !== title);
      if (hasChanges) {
        saveChats(updatedChats);
      }
      
      if (tempChatRef.current && tempChatRef.current.id === chatId) {
        setTempChat(prev => prev ? { ...prev, title, updatedAt: new Date() } : null);
      }
    };

    const handleChatTemperatureUpdate = (event: CustomEvent) => {
      const { chatId, temperature } = event.detail;

      const currentChats = chatsRef.current;
      const updatedChats = currentChats.map(chat => 
        chat.id === chatId ? { ...chat, temperature, updatedAt: new Date() } : chat
      );

      const hasChanges = currentChats.some(chat => chat.id === chatId && chat.temperature !== temperature);
      if (hasChanges) {
        saveChats(updatedChats);
      }
      
      if (tempChatRef.current && tempChatRef.current.id === chatId) {
        setTempChat(prev => prev ? { ...prev, temperature, updatedAt: new Date() } : null);
      }
    };

    const handleChatSystemPromptUpdate = (event: CustomEvent) => {
      const { chatId, systemPrompt } = event.detail;
      const currentChats = chatsRef.current;
      const updatedChats = currentChats.map(chat =>
        chat.id === chatId ? { ...chat, systemPrompt, updatedAt: new Date() } : chat
      );
      saveChats(updatedChats);
      if (tempChatRef.current && tempChatRef.current.id === chatId) {
        setTempChat(prev => (prev ? { ...prev, systemPrompt, updatedAt: new Date() } : null));
      }
    };

    const handleAddNewChat = (event: CustomEvent) => {
      const { chat } = event.detail;
      const updatedChats = [chat, ...chatsRef.current];
      saveChats(updatedChats);
      setSelectedChatId(chat.id);
      setTempChat(null);
    };

    window.addEventListener('chatTitleUpdated', handleChatTitleUpdate as EventListener);
    window.addEventListener('chatTemperatureUpdated', handleChatTemperatureUpdate as EventListener);
    window.addEventListener('chatSystemPromptUpdated', handleChatSystemPromptUpdate as EventListener);
    window.addEventListener('addNewChat', handleAddNewChat as EventListener);

    return () => {
      window.removeEventListener('chatTitleUpdated', handleChatTitleUpdate as EventListener);
      window.removeEventListener('chatTemperatureUpdated', handleChatTemperatureUpdate as EventListener);
      window.removeEventListener('chatSystemPromptUpdated', handleChatSystemPromptUpdate as EventListener);
      window.removeEventListener('addNewChat', handleAddNewChat as EventListener);
    };
  }, [saveChats]);

  useEffect(() => {
    const handleShowEditWorkspaceModal = (event: CustomEvent) => {
      setSelectedWorkspace(event.detail.workspace);
      setShowEditWorkspaceModal(true);
    };

    const handleShowAddChatsModal = (event: CustomEvent) => {
      setSelectedWorkspace(event.detail.workspace);
      setModalChats(event.detail.allChats);
      setShowAddChatsModal(true);
    };

    const handleShowRemoveChatsModal = (event: CustomEvent) => {
      setSelectedWorkspace(event.detail.workspace);
      setModalChats(event.detail.chats);
      setShowRemoveChatsModal(true);
    };

    const handleShowProOverlay = (e?: Event) => {
      setProOverlayLogin(!!(e as CustomEvent | undefined)?.detail?.login);
      setShowProOverlay(true);
    };

    window.addEventListener('showEditWorkspaceModal', handleShowEditWorkspaceModal as EventListener);
    window.addEventListener('showAddChatsModal', handleShowAddChatsModal as EventListener);
    window.addEventListener('showRemoveChatsModal', handleShowRemoveChatsModal as EventListener);
    window.addEventListener('showProOverlay', handleShowProOverlay);

    return () => {
      window.removeEventListener('showEditWorkspaceModal', handleShowEditWorkspaceModal as EventListener);
      window.removeEventListener('showAddChatsModal', handleShowAddChatsModal as EventListener);
      window.removeEventListener('showRemoveChatsModal', handleShowRemoveChatsModal as EventListener);
      window.removeEventListener('showProOverlay', handleShowProOverlay);
    };
  }, []);

  const handleShowTeamOverlay = async () => {
    if (isNative) {
      try {
        const nativeKey = await capacitorStorage.getItem('pro_key');
        if (nativeKey) {
          const res = await fetch('https://www.xprivo.com/auth/quota-team', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Pro-Key': nativeKey },
            body: JSON.stringify({ pro_key: nativeKey })
          });
          if (res.ok) {
            const info = await res.json();
            if (info?.role === 'admin') {
              setShowTeamManage(true);
              return;
            }
          }
        }
      } catch {}
      setShowTeamNative(true);
      return;
    }
    const proKey = await capacitorStorage.getItem('pro_key');
    if (proKey) {
      setShowTeamManage(true);
    } else {
      setShowTeamBenefits(true);
      if (!isNative) window.history.pushState({ teamBenefits: true }, '', '/team-go');
    }
  };

  const handleTeamLoginSuccess = (key: string) => {
    document.cookie = `pro_key=${key}; path=/; max-age=${365 * 24 * 60 * 60}`;
    localStorage.setItem('accountStatus', 'pro');
    window.dispatchEvent(new CustomEvent('accountStatusChanged', { detail: { isSignedUp: true } }));
    window.dispatchEvent(new Event('storage'));
    setShowTeamLogin(false);
    setShowTeamManage(true);
  };

  useEffect(() => {
    const initializeCSRF = async () => {
      const csrfManager = CSRFManager.getInstance();
      await csrfManager.getValidToken();
    };

    initializeCSRF();

    setCustomAssistantIcon('/assets/logo/chatassistant.png');
    
    const applyTheme = () => {
      const root = document.documentElement;
      const isDark = theme === 'dark' || 
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      
      root.classList.remove('dark', 'light');
      
      if (isDark) {
        root.classList.add('dark');
      } else {
        root.classList.add('light');
      }
    };

    applyTheme();

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = () => {
        applyTheme();
      };
      
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, [theme]);


  useEffect(() => {
    if (!isNative) return;
    const handleOpenInBrowser = (e: CustomEvent) => {
      if (showSearchEngineRef.current) return;
      const { url, title, description, favicon } = e.detail;
      setAppBrowserUrl(url);
      setAppBrowserTitle(title || '');
      setAppBrowserDescription(description || '');
      setAppBrowserFavicon(favicon || '');
      setShowAppBrowser(true);
    };
    window.addEventListener('openInBrowser', handleOpenInBrowser as EventListener);
    return () => window.removeEventListener('openInBrowser', handleOpenInBrowser as EventListener);
  }, [isNative]);

  useEffect(() => {
    if (isNative) return;
    const handlePopState = () => {
      if (showSearchEngineRef.current && window.location.pathname !== '/search') {
        setShowSearchEngine(false);
        setSearchEngineQuery('');
        setSearchEngineOpenBrowser(false);
      }
      if (showApiDashboardRef.current && window.location.pathname !== '/api') {
        setShowApiDashboard(false);
      }
      if (showTeamBenefitsRef.current && window.location.pathname !== '/team-go') {
        setShowTeamBenefits(false);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isNative]);

  const selectedChat = chats.find(chat => chat.id === selectedChatId) ||
                      (tempChat && tempChat.id === selectedChatId ? tempChat : null);

  const handleNewChat = (workspaceId?: string, expertId?: string) => {
    const refreshCSRF = async () => {
      const csrfManager = CSRFManager.getInstance();
      await csrfManager.refreshToken();
    };
    
    refreshCSRF();
    
    const newTempChat: ChatType = {
      id: Date.now().toString(),
      title: t('newChat'),
      messages: [],
      workspaceId,
      expertId,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    setTempChat(newTempChat);
    setSelectedChatId(newTempChat.id);
    setIsSidebarOpen(false);
    
    setChatTitles(prev => ({
      ...prev,
      [newTempChat.id]: newTempChat.title
    }));
  };

  const handleSelectChat = (chatId: string) => {
    setSelectedChatId(chatId);
    setIsSidebarOpen(false);
  };

  const handleUpdateChat = (updatedChat: ChatType) => {
    if (tempChat && tempChat.id === updatedChat.id) {
      setTempChat(updatedChat);
      if (updatedChat.messages.length > 0) {
        const updatedChats = [updatedChat, ...chats];
        setTempChat(null);
        saveChats(updatedChats);
      }
    } else {
      const updatedChats = chats.map(chat =>
        chat.id === updatedChat.id ? updatedChat : chat
      );
      saveChats(updatedChats);
    }

    setChatTitles(prev => ({
      ...prev,
      [updatedChat.id]: updatedChat.title
    }));

  };

  const handleDeleteChat = () => {
    if (!selectedChatId) return;
    
    if (tempChat && tempChat.id === selectedChatId) {
      setTempChat(null);
    } else {
      const updatedChats = chats.filter(chat => chat.id !== selectedChatId);
      saveChats(updatedChats);
    }
    
    setSelectedChatId(null);
    
    setChatTitles(prev => {
      const newTitles = { ...prev };
      delete newTitles[selectedChatId];
      return newTitles;
    });
  };

  const handleDeleteAllChats = () => {
    saveChats([]);
    saveWorkspaces([]);
    setTempChat(null);
    setSelectedChatId(null);
    setChatTitles({});
    localStorage.removeItem('files');
    handleNewChat();
  };

  const handleImportChats = (importedChats: ChatType[], importedWorkspaces: Workspace[], importedFiles: Record<string, string>, importedExperts: Expert[] = []) => {
    const saveImportedData = async () => {
      try {
        await storage.files.set(JSON.stringify(importedFiles));
      } catch (error) {
        console.error('Error saving imported files:', error);
      }
    };
    
    saveChats(importedChats);
    saveWorkspaces(importedWorkspaces);

    if (importedExperts.length > 0) {
      const existingExpertIds = new Set(experts.map(e => e.id));
      const newExperts = importedExperts.filter(e => !existingExpertIds.has(e.id));
      const mergedExperts = [...experts, ...newExperts].slice(0, 20);
      setExperts(mergedExperts);
      saveExperts(mergedExperts);
    }

    saveImportedData();
    
    const newTitles = Object.fromEntries(
      importedChats.map(chat => [chat.id, chat.title])
    );
    setChatTitles(prev => ({ ...newTitles, ...prev }));
    
    setTimeout(() => {
      window.dispatchEvent(new Event('storage'));
    }, 10);
  };
  const handleCreateWorkspace = (workspaceData: Omit<Workspace, 'id' | 'createdAt'>) => {
    const newWorkspace: Workspace = {
      ...workspaceData,
      id: Date.now().toString(),
      createdAt: new Date()
    };

    const updatedWorkspaces = [...workspaces, newWorkspace];
    saveWorkspaces(updatedWorkspaces);
  };

  const handleUpdateWorkspace = (updatedWorkspace: Workspace) => {
    const updatedWorkspaces = workspaces.map(workspace =>
      workspace.id === updatedWorkspace.id ? updatedWorkspace : workspace
    );
    saveWorkspaces(updatedWorkspaces);
  };

  const handleDeleteWorkspace = (workspaceId: string) => {
    const updatedWorkspaces = workspaces.filter(workspace => workspace.id !== workspaceId);
    
    const updatedChats = chats.map(chat => 
      chat.workspaceId === workspaceId 
        ? { ...chat, workspaceId: undefined, updatedAt: new Date() }
        : chat
    );
    
    saveWorkspaces(updatedWorkspaces);
    saveChats(updatedChats);
    
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('workspaceDeleted', { 
        detail: { workspaceId }
      }));
      window.dispatchEvent(new Event('storage'));
    }, 10);
  };

  const handleNewChatInWorkspace = (workspaceId: string) => {
    handleNewChat(workspaceId);
  };

  const handleAddChatsToWorkspace = (workspaceId: string, chatIds: string[]) => {
    const updatedChats = chats.map(chat => 
      chatIds.includes(chat.id) ? { ...chat, workspaceId } : chat
    );
    saveChats(updatedChats);
  };

  const handleRemoveChatsFromWorkspace = (workspaceId: string, chatIds: string[]) => {
    const updatedChats = chats.map(chat => 
      chatIds.includes(chat.id) && chat.workspaceId === workspaceId 
        ? { ...chat, workspaceId: undefined } 
        : chat
    );
    saveChats(updatedChats);
  };

  const getWorkspaceInstructions = (workspaceId?: string): string | undefined => {
    if (!workspaceId) return undefined;
    return workspaces.find(w => w.id === workspaceId)?.instructions;
  };

  const getExpertInstructions = (expertId?: string): string | undefined => {
    if (!expertId) return undefined;
    return experts.find(e => e.id === expertId)?.instructions ?? teamExperts.find(e => e.id === expertId)?.instructions;
  };

  const getToneInstructions = (): string | undefined => {
    if (!selectedToneId) return undefined;
    const tone = tones.find(t => t.id === selectedToneId);
    return tone?.instruction || undefined;
  };

  const handleUpdateExperts = (updatedExperts: Expert[]) => {
    setExperts(updatedExperts);
    saveExperts(updatedExperts);
  };

  const handleDeleteExpert = (expertId: string) => {
    const updatedExperts = experts.filter(e => e.id !== expertId);
    setExperts(updatedExperts);
    saveExperts(updatedExperts);

    const updatedChats = chats.map(chat =>
      chat.expertId === expertId
        ? { ...chat, expertId: undefined, updatedAt: new Date() }
        : chat
    );
    saveChats(updatedChats);

    const updatedWorkspaces = workspaces.map(workspace =>
      workspace.expertId === expertId
        ? { ...workspace, expertId: undefined }
        : workspace
    );
    saveWorkspaces(updatedWorkspaces);

    if (tempChat && tempChat.expertId === expertId) {
      setTempChat(prev => prev ? { ...prev, expertId: undefined, updatedAt: new Date() } : null);
    }

    setTimeout(() => {
      window.dispatchEvent(new Event('storage'));
    }, 10);
  };

  const handleNewChatWithExpert = (expertId: string) => {
    handleNewChat(undefined, expertId);
  };

  const allChatsForSidebar = [...chats];
  
  if (tempChat && tempChat.messages.length > 0) {
    allChatsForSidebar.unshift(tempChat);
  }
  
  const chatsWithUpdatedTitles = allChatsForSidebar.map(chat => ({
    ...chat,
    title: chatTitles[chat.id] || chat.title
  }));

  if (isStandaloneSearch) {
    return (
      <div className="fixed inset-0 bg-white dark:bg-gray-900">
        <SearchEngine
          onClose={() => { window.location.href = '/'; }}
          initialQuery={standaloneSearchQuery || undefined}
          isStandalone={true}
          onOpenStorage={() => { window.location.href = '/?openStorage=1'; }}
          onOpenSettings={() => { window.location.href = '/?openSettings=1'; }}
          onOpenApiDashboard={() => { window.location.href = '/api'; }}
          onShowTeamOverlay={() => { window.location.href = '/?openTeamOverlay=1'; }}
        />
        <ProOverlay
          isOpen={showProOverlay}
          openLogin={proOverlayLogin}
          onClose={() => { setShowProOverlay(false); setProOverlayLogin(false); }}
          onSwitchToTeams={() => { setShowProOverlay(false); setProOverlayLogin(false); window.location.href = '/?openTeamOverlay=1'; }}
        />
      </div>
    );
  }

  if (!isLoaded || !isInitialized) {
    return (
      <div className="fixed inset-0 bg-gray-50 dark:bg-gray-900 flex items-center justify-center overflow-hidden">
        <img
          src="/assets/logo/xprivo-app.png"
          alt=""
          className="w-16 h-16 opacity-40 animate-pulse"
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-gray-50 dark:bg-gray-900 flex overflow-hidden">
      <Sidebar
        isOpen={isSidebarOpen}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
        chats={chatsWithUpdatedTitles}
        workspaces={workspaces}
        onNewChat={() => handleNewChat()}
        onSelectChat={handleSelectChat}
        onCreateWorkspace={handleCreateWorkspace}
        onNewChatInWorkspace={handleNewChatInWorkspace}
        onAddChatsToWorkspace={handleAddChatsToWorkspace}
        onRemoveChatsFromWorkspace={handleRemoveChatsFromWorkspace}
        onUpdateWorkspace={handleUpdateWorkspace}
        onDeleteWorkspace={handleDeleteWorkspace}
        onDeleteAllChats={handleDeleteAllChats}
        onImportChats={handleImportChats}
        selectedChatId={selectedChatId}
        onShowProOverlay={() => setShowProOverlay(true)}
        onShowTeamOverlay={handleShowTeamOverlay}
        experts={experts}
        onUpdateExperts={handleUpdateExperts}
        onDeleteExpert={handleDeleteExpert}
        onNewChatWithExpert={handleNewChatWithExpert}
        onOpenSearchEngine={() => { setShowSearchEngine(true); setIsSidebarOpen(false); if (!isNative) window.history.pushState({ searchEngine: true }, '', '/search'); }}
        onOpenBrowser={() => { setSearchEngineOpenBrowser(true); setShowSearchEngine(true); setIsSidebarOpen(false); if (!isNative) window.history.pushState({ searchEngine: true }, '', '/search'); }}
        onOpenApiDashboard={() => { setShowApiDashboard(true); setIsSidebarOpen(false); if (!isNative) window.history.pushState({ apiDashboard: true }, '', '/api'); }}
      />

      <div className="flex-1 flex flex-col lg:ml-0 overflow-hidden">
        {browserActive ? (
          <div className="w-full h-full" />
        ) : (selectedChat || tempChat) ? (
          <div className="w-full h-full max-w-full overflow-hidden flex flex-col">
            <Chat
              key={selectedChatId ?? tempChat?.id}
              chat={selectedChat || tempChat!}
              onUpdateChat={handleUpdateChat}
              onDeleteChat={handleDeleteChat}
              workspaceInstructions={getWorkspaceInstructions((selectedChat || tempChat)?.workspaceId)}
              expertInstructions={getExpertInstructions((selectedChat || tempChat)?.expertId)}
              toneInstructions={!getExpertInstructions((selectedChat || tempChat)?.expertId) ? getToneInstructions() : undefined}
              workspaces={workspaces}
              experts={experts}
              onUpdateExperts={handleUpdateExperts}
              onDeleteExpert={handleDeleteExpert}
              onShowProOverlay={() => setShowProOverlay(true)}
              savedChatCount={chats.filter(c => c.id !== (selectedChat || tempChat)?.id && c.messages.length > 0).length}
              onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
              isSidebarOpen={isSidebarOpen}
            />
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-4">
            <div className="text-center">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white mb-4">
                {t('welcomeMessage')}
              </h2>
              <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 mb-6 sm:mb-8 px-4">
                {t('welcomeSubtitle')}
              </p>
              <button
                onClick={() => handleNewChat()}
                className="px-4 sm:px-6 py-2 sm:py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm sm:text-base"
              >
                {t('startNewChat')}
              </button>
            </div>
          </div>
        )}
      </div>

      <EditWorkspaceModal
        isOpen={showEditWorkspaceModal}
        workspace={selectedWorkspace}
        onClose={() => {
          setShowEditWorkspaceModal(false);
          setSelectedWorkspace(null);
        }}
        onUpdateWorkspace={handleUpdateWorkspace}
      />

      <AddChatsModal
        isOpen={showAddChatsModal}
        workspace={selectedWorkspace}
        allChats={modalChats}
        onClose={() => {
          setShowAddChatsModal(false);
          setSelectedWorkspace(null);
          setModalChats([]);
        }}
        onAddChatsToWorkspace={handleAddChatsToWorkspace}
      />

      <RemoveChatsModal
        isOpen={showRemoveChatsModal}
        workspace={selectedWorkspace}
        chats={modalChats}
        onClose={() => {
          setShowRemoveChatsModal(false);
          setSelectedWorkspace(null);
          setModalChats([]);
        }}
        onRemoveChatsFromWorkspace={handleRemoveChatsFromWorkspace}
      />

      <ConsentBanner />

      {showSearchEngine && (
        <SearchEngine
          onClose={() => {
            setShowSearchEngine(false);
            setSearchEngineQuery('');
            setSearchEngineOpenBrowser(false);
            if (!isNative && window.location.pathname === '/search') window.history.replaceState({}, '', '/');
            if (selectedChatId === null && !tempChat) handleNewChat();
          }}
          initialQuery={searchEngineQuery || undefined}
          initialOpenBrowser={searchEngineOpenBrowser || undefined}
          onOpenStorage={() => {
            setShowSearchEngine(false);
            setSearchEngineQuery('');
            setSearchEngineOpenBrowser(false);
            if (!isNative && window.location.pathname === '/search') window.history.replaceState({}, '', '/');
            if (selectedChatId === null && !tempChat) handleNewChat();
            setTimeout(() => window.dispatchEvent(new CustomEvent('openStorageView')), 100);
          }}
          onOpenSettings={() => {
            setShowSearchEngine(false);
            setSearchEngineQuery('');
            setSearchEngineOpenBrowser(false);
            if (!isNative && window.location.pathname === '/search') window.history.replaceState({}, '', '/');
            if (selectedChatId === null && !tempChat) handleNewChat();
            setTimeout(() => window.dispatchEvent(new CustomEvent('openSettingsView')), 100);
          }}
          onOpenApiDashboard={() => {
            setShowSearchEngine(false);
            setSearchEngineQuery('');
            setSearchEngineOpenBrowser(false);
            if (!isNative && window.location.pathname === '/search') window.history.replaceState({}, '', '/');
            setShowApiDashboard(true);
            if (!isNative) window.history.pushState({ apiDashboard: true }, '', '/api');
          }}
          onShowTeamOverlay={() => {
            setShowSearchEngine(false);
            setSearchEngineQuery('');
            setSearchEngineOpenBrowser(false);
            if (!isNative && window.location.pathname === '/search') window.history.replaceState({}, '', '/');
            if (selectedChatId === null && !tempChat) handleNewChat();
            handleShowTeamOverlay();
          }}
        />
      )}

      {showApiDashboard && (
        <ApiDashboardView
          isOpen={showApiDashboard}
          onClose={() => {
            setShowApiDashboard(false);
            if (!isNative && window.location.pathname === '/api') window.history.replaceState({}, '', '/');
            if (selectedChatId === null && !tempChat) handleNewChat();
          }}
        />
      )}

      <ProOverlay
        isOpen={showProOverlay}
        openLogin={proOverlayLogin}
        onClose={() => { setShowProOverlay(false); setProOverlayLogin(false); }}
        onSwitchToTeams={() => { setShowProOverlay(false); setProOverlayLogin(false); handleShowTeamOverlay(); }}
      />

      <OcrChoiceHost />
      <XpFallbackHost />

      <TeamBenefitsOverlay
        isOpen={showTeamBenefits}
        onClose={() => {
          setShowTeamBenefits(false);
          if (!isNative && window.location.pathname === '/team-go') window.history.replaceState({}, '', '/');
        }}
        onGetStarted={() => { setShowTeamBenefits(false); setShowTeamPricing(true); }}
        onLogin={() => { setShowTeamBenefits(false); setShowTeamLogin(true); }}
      />

      <TeamPricingOverlay
        isOpen={showTeamPricing}
        onClose={() => setShowTeamPricing(false)}
        onBack={() => { setShowTeamPricing(false); setShowTeamBenefits(true); }}
      />

      <TeamManageOverlay
        isOpen={showTeamManage}
        onClose={() => setShowTeamManage(false)}
      />

      <DocTemplateSettingsOverlay
        isOpen={docTemplateMode !== null}
        mode={docTemplateMode || 'own'}
        onClose={() => setDocTemplateMode(null)}
      />

      <TeamNativeOverlay
        isOpen={showTeamNative}
        onClose={() => setShowTeamNative(false)}
      />

      <KeyInputOverlay
        isOpen={showTeamLogin}
        onClose={() => setShowTeamLogin(false)}
        onSuccess={handleTeamLoginSuccess}
      />

      {showAppBrowser && isNative && (
        <BrowserView
          onClose={() => setShowAppBrowser(false)}
          onSearchQuery={(q) => {
            setShowAppBrowser(false);
            setSearchEngineQuery(q);
            setShowSearchEngine(true);
          }}
          initialUrl={appBrowserUrl || undefined}
          initialTitle={appBrowserTitle || undefined}
          initialDescription={appBrowserDescription || undefined}
          initialFavicon={appBrowserFavicon || undefined}
        />
      )}
    </div>
  );
}

export default App;