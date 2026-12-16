import React, { useState, useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';

import { Browser } from '@capacitor/browser';
import { restorePurchases } from '../../utils/revenueCatDummy';
import { Plus, X, Flame, User, Settings, Globe, Download, Upload, Sparkles, Github, Heart, Gift, ChevronRight, ChevronDown, Sun, Moon, Monitor, Palette, Calendar, BrainCircuit, FileText, Mail, HelpCircle, Award, Smartphone, Star, Newspaper, Building2, Volume2, MessageCircleHeart, Search, Globe as Globe2, Languages, Check, Compass, Lightbulb, SquarePen, Info, Shield, Trash2, Cloud, CloudOff, HardDrive, Loader2, Plug, Blocks, Unplug, Users, RotateCw, ArrowUpRight, GalleryVerticalEnd, ArrowBigUpDash, Key, UserRound, UsersRound, Leaf, ShieldCheck, Type, Code, Lock, Brain } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { useTheme } from '../../hooks/useTheme';
import { useDateSetting, useFiles, useReadingScale } from '../../hooks/useLocalStorage';
import { useCo2Stats } from '../../hooks/useCo2Stats';
import { useProtectedData } from '../../hooks/useProtectedData';
import { useSmallModelInfo } from '../../hooks/useSmallModelInfo';
import { isCompressEnabled, setCompressEnabled } from '../../utils/imageCompress';
import { ImageDown } from 'lucide-react';
import { exportChatsToFile, importChatsFromFile, mergeImportedData } from '../../utils/chatBackup';
import { Chat, Workspace, Language, Expert } from '../../types';
import { AISettingsModal } from './AISettingsModal';
import { Button } from '../UI/Button';
import { Modal } from '../UI/Modal';
import { WorkspaceModal } from './WorkspaceModal';
import { WorkspaceList } from './WorkspaceList';
import { InviteFriendsOverlay } from '../UI/InviteFriendsOverlay';
import { ExpertsListView } from '../Experts/ExpertsListView';
import { ExpertEditModal } from '../Experts/ExpertEditModal';
import { TeamExpertsView } from '../Experts/TeamExpertsView';
import { useTeamShare } from '../../utils/teamShare';
import { ExpertLimitOverlay } from '../UI/ExpertLimitOverlay';
import { ToneSelectionOverlay } from '../UI/ToneSelectionOverlay';
import { SearchAllChatsOverlay } from './SearchAllChatsOverlay';
import { SETUP_CONFIG } from '../../config/setup';
import { BetaChip } from '../UI/BetaChip';
import { storage, chatStore, workspaceStore, fileStore, settingsStore } from '../../utils/storage';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { apiUserStorage } from '../../utils/apiUserStorage';
import { getTonePreference, saveTonePreference, getToneNotificationRead, setToneNotificationRead as persistToneNotificationRead } from '../../utils/toneStorage';
import { isCloudSyncActive, syncToCloud, deactivateCloudSync } from '../../utils/cloudSync';
import { useGlobalE2ee } from '../../utils/globalE2ee';
import { useChatTitleInTab } from '../../utils/chatTitleInTab';
import { MemoryOverlay } from '../Memory/MemoryOverlay';
import { LocationOverlay } from '../Location/LocationOverlay';
import { ChatDefaultsSettings } from './ChatDefaultsSettings';
import { MapPin } from 'lucide-react';
import { useLocationSetting, LOCATION_ENABLED, isLocationOn } from '../../utils/location';
import { useMemory } from '../../utils/memory';
import { CloudSyncOverlay } from '../UI/CloudSyncOverlay';
import { DeleteCloudDataOverlay } from '../UI/DeleteCloudDataOverlay';
import { StorageView } from '../Storage/StorageView';
import { StorageFile, clearAllUserStorage } from '../../utils/userStorage';
import { clearLocalDocTemplate } from '../../utils/docTemplate';
import { clearAllSharedStorage } from '../../utils/sharedStorage';
import { expertStore } from '../../utils/expertsStorage';

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  chats: Chat[];
  workspaces: Workspace[];
  onNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onCreateWorkspace: (workspace: Omit<Workspace, 'id' | 'createdAt'>) => void;
  onNewChatInWorkspace: (workspaceId: string) => void;
  onAddChatsToWorkspace: (workspaceId: string, chatIds: string[]) => void;
  onRemoveChatsFromWorkspace: (workspaceId: string, chatIds: string[]) => void;
  onUpdateWorkspace: (workspace: Workspace) => void;
  onDeleteWorkspace: (workspaceId: string) => void;
  onDeleteAllChats: () => void;
  onImportChats: (chats: Chat[], workspaces: Workspace[], files: Record<string, string>, experts?: Expert[]) => void;
  selectedChatId?: string;
  onShowProOverlay: () => void;
  onShowTeamOverlay: () => void;
  experts: Expert[];
  onUpdateExperts: (experts: Expert[]) => void;
  onDeleteExpert: (expertId: string) => void;
  onNewChatWithExpert: (expertId: string) => void;
  onOpenSearchEngine: () => void;
  onOpenBrowser: () => void;
  onOpenApiDashboard: () => void;
}

export function Sidebar({
  isOpen,
  onToggle,
  chats,
  workspaces,
  onNewChat,
  onSelectChat,
  onCreateWorkspace,
  onNewChatInWorkspace,
  onAddChatsToWorkspace,
  onRemoveChatsFromWorkspace,
  onUpdateWorkspace,
  onDeleteWorkspace,
  onDeleteAllChats,
  onImportChats,
  selectedChatId,
  experts,
  onUpdateExperts,
  onDeleteExpert,
  onNewChatWithExpert,
  onShowProOverlay,
  onShowTeamOverlay,
  onOpenSearchEngine,
  onOpenBrowser,
  onOpenApiDashboard
}: SidebarProps) {
  const { t, language, setLanguage } = useTranslation();
  const { theme, setTheme } = useTheme();
  const { useCurrentDate, saveDateSetting } = useDateSetting();
  const { readingScale, saveReadingScale } = useReadingScale();
  const { hasCo2Data, co2StatsEnabled, co2CloudSync, setCo2StatsVisible, setCo2CloudSyncEnabled } = useCo2Stats();
  const { hasSeenSmallModel, smallModelInfoEnabled, setSmallModelInfoVisible } = useSmallModelInfo();
  const { protectedDataEnabled, protectedDataCloudSync, setProtectedDataVisible, setProtectedDataCloudSyncEnabled } = useProtectedData();
  const { files } = useFiles();
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAISettings, setShowAISettings] = useState(false);
  const [showInviteFriends, setShowInviteFriends] = useState(false);
  const [showSupportOverlay, setShowSupportOverlay] = useState(false);
  const [importStatus, setImportStatus] = useState<string>('');
  const [showImportSuccess, setShowImportSuccess] = useState(false);
  const [showCreditsOverlay, setShowCreditsOverlay] = useState(false);
  const [showRateOverlay, setShowRateOverlay] = useState(false);
  const [showExpertsListView, setShowExpertsListView] = useState(false);
  const [showExpertEdit, setShowExpertEdit] = useState(false);
  const [editingExpert, setEditingExpert] = useState<Expert | null>(null);
  const [showExpertLimitOverlay, setShowExpertLimitOverlay] = useState(false);
  const [showTeamExperts, setShowTeamExperts] = useState(false);
  const [presetTeamGroup, setPresetTeamGroup] = useState<string | undefined>(undefined);
  const teamShareStatus = useTeamShare();
  const [isExpertsFromConsent, setIsExpertsFromConsent] = useState(false);
  const [showToneSelectionOverlay, setShowToneSelectionOverlay] = useState(false);
  const [selectedToneId, setSelectedToneId] = useState<string | null>(null);
  const [toneNotificationRead, setToneNotificationRead] = useState(true);
  const [isSignedUp, setIsSignedUp] = useState(() => {
    switch (SETUP_CONFIG.pro_switcher) {
      case 'off':
      case 'banner':
        return true;
      case 'on':
      default:
        return false;
    }
  }); 
  const [chatTitles, setChatTitles] = useState<Record<string, string>>({});
  const [isIOS, setIsIOS] = useState(false);
  const [isNativeApp, setIsNativeApp] = useState(false);
  const [isNativeFoss, setIsNativeFoss] = useState(false);
  const [hasProKey, setHasProKey] = useState(false);
  const [showRestoreSuccess, setShowRestoreSuccess] = useState(false);
  const [isRestoringPurchase, setIsRestoringPurchase] = useState(false);
  const [isIOSBrowser, setIsIOSBrowser] = useState(false);
  const [showAllChats, setShowAllChats] = useState(false);
  const [showSearchAllOverlay, setShowSearchAllOverlay] = useState(false);
  const [showLanguageChangeOverlay, setShowLanguageChangeOverlay] = useState(false);
  const [showDeleteAccountConfirm, setShowDeleteAccountConfirm] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [showDeleteDeviceDataConfirm, setShowDeleteDeviceDataConfirm] = useState(false);
  const [isDeletingDeviceData, setIsDeletingDeviceData] = useState(false);
  const [cloudSyncActive, setCloudSyncActive] = useState(false);
  const [isSyncingManually, setIsSyncingManually] = useState(false);
  const [showCloudSyncOverlay, setShowCloudSyncOverlay] = useState(false);
  const [showDeleteCloudOverlay, setShowDeleteCloudOverlay] = useState(false);
  const [showStorageView, setShowStorageView] = useState(false);
  const [compressBigImages, setCompressBigImages] = useState(true);
  const [globalE2ee, setGlobalE2ee, e2eeForced] = useGlobalE2ee();
  const [showE2eeInfo, setShowE2eeInfo] = useState(false);
  const [chatTitleInTab, setChatTitleInTabOn] = useChatTitleInTab();
  const [showLocation, setShowLocation] = useState(false);
  const [locationData] = useLocationSetting();
  const [showMemory, setShowMemory] = useState(false);
  const [memoryData] = useMemory();

  const [storageInitialView, setStorageInitialView] = useState<'team' | null>(null);
  useEffect(() => {
    const handler = (e: Event) => {
      setStorageInitialView((e as CustomEvent)?.detail?.view === 'team' ? 'team' : null);
      setShowStorageView(true);
    };
    window.addEventListener('openStorageView', handler);
    return () => window.removeEventListener('openStorageView', handler);
  }, []);

  useEffect(() => {
    (async () => {
      setCompressBigImages(await isCompressEnabled());
    })();
    const handler = () => { isCompressEnabled().then(setCompressBigImages); };
    window.addEventListener('compressBigImagesChanged', handler);
    return () => window.removeEventListener('compressBigImagesChanged', handler);
  }, []);

  const handleToggleCompress = async (enabled: boolean) => {
    setCompressBigImages(enabled);
    await setCompressEnabled(enabled);
  };

  const [launchScreen, setLaunchScreen] = useState<'chat' | 'search'>('chat');
  const [showLaunchScreenOverlay, setShowLaunchScreenOverlay] = useState(false);
  const [customCloudEndpoint, setCustomCloudEndpoint] = useState('');
  const [customCloudKey, setCustomCloudKey] = useState('');
  const [showCustomCloudSaveSuccess, setShowCustomCloudSaveSuccess] = useState(false);
  const [showSelfHostingSync, setShowSelfHostingSync] = useState(false);
  const [showTextSize, setShowTextSize] = useState(false);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const load = async () => {
      const val = await storage.settings.get('launchScreen');
      if (val === 'search') setLaunchScreen('search');
    };
    load();
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      setIsNativeApp(true);
      const platform = Capacitor.getPlatform();
      if (platform === 'ios') {
        setIsIOS(true);
      } else if (platform === 'android' && SETUP_CONFIG.isFoss) {
        setIsNativeFoss(true);
      }
    }
  }, []);

  useEffect(() => {
    const checkIOSBrowser = () => {
      const userAgent = window.navigator.userAgent.toLowerCase();
      const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
      const isNotNativeApp = !Capacitor.isNativePlatform();
      setIsIOSBrowser(isIOSDevice && isNotNativeApp);
    };
    checkIOSBrowser();
  }, []);

  useEffect(() => {
    const checkProKey = async () => {
      const proKey = await capacitorStorage.getItem('pro_key');
      const customKey = await capacitorStorage.getItem('custom_cloud_key');
      const setupKey = SETUP_CONFIG.cloudSync?.defaultKey;
      setHasProKey(!!(proKey || customKey || setupKey));
    };
    checkProKey();
    window.addEventListener('storage', checkProKey);
    window.addEventListener('accountStatusChanged', checkProKey);
    return () => {
      window.removeEventListener('storage', checkProKey);
      window.removeEventListener('accountStatusChanged', checkProKey);
    };
  }, []);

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
    const loadTonePreference = async () => {
      const toneId = await getTonePreference();
      setSelectedToneId(toneId);
      const read = await getToneNotificationRead();
      setToneNotificationRead(read);
    };
    loadTonePreference();

    const handleToneChange = async () => {
      const toneId = await getTonePreference();
      setSelectedToneId(toneId);
      const read = await getToneNotificationRead();
      setToneNotificationRead(read);
    };

    window.addEventListener('tonePreferenceChanged', handleToneChange);
    return () => window.removeEventListener('tonePreferenceChanged', handleToneChange);
  }, []);

  useEffect(() => {
    const handleShowExpertsFromConsent = () => {
      setIsExpertsFromConsent(true);
      setShowExpertsListView(true);
    };

    window.addEventListener('showExpertsFromConsent', handleShowExpertsFromConsent);
    return () => window.removeEventListener('showExpertsFromConsent', handleShowExpertsFromConsent);
  }, []);

  useEffect(() => {
    const titles = Object.fromEntries(
      chats.map(chat => [chat.id, chat.title])
    );
    setChatTitles(titles);
  }, [chats]);

  useEffect(() => {
    const handleChatTitleUpdate = (event: CustomEvent) => {
      const { chatId, title } = event.detail;
      setChatTitles(prev => ({ ...prev, [chatId]: title }));
    };
    window.addEventListener('chatTitleUpdated', handleChatTitleUpdate as EventListener);
  return () => {
      window.removeEventListener('chatTitleUpdated', handleChatTitleUpdate as EventListener);
    };
  }, []);

  useEffect(() => {
    const loadAccountStatus = async () => {
      if (SETUP_CONFIG.pro_switcher === 'off') {
        setIsSignedUp(true);
        return;
      }
      try {
        const stored = await storage.settings.get('accountStatus');
        if (stored) {
          setIsSignedUp(stored === 'pro');
        }
      } catch (error) {
        console.error('Error loading account status:', error);
      }
    };
    const handleAccountStatusChange = () => loadAccountStatus();
    window.addEventListener('accountStatusChanged', handleAccountStatusChange);
    window.addEventListener('storage', handleAccountStatusChange);
    loadAccountStatus();
    return () => {
      window.removeEventListener('accountStatusChanged', handleAccountStatusChange);
      window.removeEventListener('storage', handleAccountStatusChange);
    };
  }, []);

  const handleLinkClick = async (event: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    event.preventDefault();
    if (isNativeApp) {
      await Browser.open({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const regularChats = chats.filter(chat => !chat.workspaceId);

  const handleExportChats = async () => {
    try {
      await exportChatsToFile(chats, workspaces, files, experts, 'full_backup');
    } catch (error) {
      console.error('Error exporting chats:', error);
    }
  };

  const handleChatWithExpert = (expertId: string) => {
    setShowTeamExperts(false);
    setShowExpertsListView(false);
    setIsExpertsFromConsent(false);
    onNewChatWithExpert(expertId);
  };

  const handleCloseExpertsListView = () => {
    setShowExpertsListView(false);
    setIsExpertsFromConsent(false);
  };

  const handleEditExpert = (expert: Expert) => {
    setEditingExpert(expert);
    setShowExpertEdit(true);
  };

  const handleCreateExpert = () => {
    if (experts.length >= 40) {
      setShowExpertLimitOverlay(true);
      return;
    }
    setEditingExpert(null);
    setPresetTeamGroup(undefined);
    setShowExpertEdit(true);
  };

  const handleCreateTeamExpert = (groupId: string) => {
    if (experts.length >= 40) {
      setShowExpertLimitOverlay(true);
      return;
    }
    setEditingExpert(null);
    setPresetTeamGroup(groupId);
    setShowExpertEdit(true);
  };

  const handleSaveExpert = (expert: Expert) => {
    const updatedExperts = experts.map(e => e.id === expert.id ? expert : e);
    onUpdateExperts(updatedExperts);
    setShowExpertEdit(false);
  };

  const handleCreateExpertSave = (data: Omit<Expert, 'id' | 'createdAt'>) => {
    if (experts.length >= 40) {
      setShowExpertLimitOverlay(true);
      return;
    }
    const newExpert: Expert = {
      ...data,
      id: `expert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date()
    };
    const updatedExperts = [...experts, newExpert];
    onUpdateExperts(updatedExperts);
    setShowExpertEdit(false);
  };

  const handleImportChats = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportStatus(t('import_status_importing'));
    try {
      const result = await importChatsFromFile(file);
      if (!result.isValid) {
        setImportStatus(result.error || t('import_status_failed'));
        setTimeout(() => setImportStatus(''), 3000);
        return;
      }
      const merged = mergeImportedData(chats, workspaces, files, experts, result.chats, result.workspaces, result.files, result.experts);
      onImportChats(merged.mergedChats, merged.mergedWorkspaces, merged.mergedFiles, merged.mergedExperts);
      setImportStatus(t('import_success_status', {
        chats: merged.stats.chatsAdded,
        workspaces: merged.stats.workspacesAdded,
        files: merged.stats.filesAdded
      }));
      setShowImportSuccess(true);
      setTimeout(() => {
        setImportStatus('');
        setShowImportSuccess(false);
      }, 5000);
    } catch (error) {
      console.error('Import error:', error);
      setImportStatus(t('import_failed_status'));
      setTimeout(() => setImportStatus(''), 3000);
    }
    event.target.value = '';
  };
  
  const handleDeleteAllConfirm = () => {
    onDeleteAllChats();
    setShowDeleteAllConfirm(false);
  };

  const clearAllLocalData = async () => {
    await capacitorStorage.clear();
    localStorage.clear();
    await apiUserStorage.removeUserId();
    try {
      await chatStore.clear();
      await workspaceStore.clear();
      await fileStore.clear();
      await settingsStore.clear();
    } catch {}
    window.location.reload();
  };


  const handleDeleteDeviceDataConfirm = async () => {
    setIsDeletingDeviceData(true);
    try {
      await chatStore.clear();
      await workspaceStore.clear();
      await fileStore.clear();
      await expertStore.clear();
      await clearAllUserStorage();
      await clearAllSharedStorage();
      await clearLocalDocTemplate();
      await saveTonePreference('standard');
      setSelectedToneId('standard');
      localStorage.clear();
      await capacitorStorage.clear();
      await apiUserStorage.removeUserId();
    } catch {}
    setShowDeleteDeviceDataConfirm(false);
    setIsDeletingDeviceData(false);
    window.location.reload();
  };

  const handleDeleteAccountConfirm = async () => {
    setIsDeletingAccount(true);
    if (hasProKey) {
      try {
        const proKey = await capacitorStorage.getItem('pro_key');
        const response = await fetch('https://www.xprivo.com/auth/delete-account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pro_key: proKey }),
        });
        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            await clearAllLocalData();
            return;
          }
        }
      } catch {}
      setIsDeletingAccount(false);
    } else {
      await clearAllLocalData();
    }
  };


  const showToneNotification = !!(selectedToneId && selectedToneId !== 'standard' && !toneNotificationRead);

  const handleOpenSettings = async () => {
    setShowSettings(true);
    
    const savedEndpoint = await capacitorStorage.getItem('custom_cloud_endpoint') || '';
    const savedKey = await capacitorStorage.getItem('custom_cloud_key') || '';
    setCustomCloudEndpoint(savedEndpoint);
    setCustomCloudKey(savedKey);
    
    if (!toneNotificationRead) {
      setToneNotificationRead(true);
      await persistToneNotificationRead(true);
      window.dispatchEvent(new CustomEvent('toneNotificationRead'));
    }
  };

  const openSettingsRef = useRef(handleOpenSettings);
  openSettingsRef.current = handleOpenSettings;
  useEffect(() => {
    const h = () => { openSettingsRef.current(); };
    window.addEventListener('openSettingsView', h);
    return () => window.removeEventListener('openSettingsView', h);
  }, []);

const handleSaveCustomCloudSettings = async () => {
    const endpoint = customCloudEndpoint.trim();
    const key = customCloudKey.trim();

    if (endpoint) {
      await capacitorStorage.setItem('custom_cloud_endpoint', endpoint);
    } else {
      await capacitorStorage.removeItem('custom_cloud_endpoint');
    }
    
    if (key) {
      await capacitorStorage.setItem('custom_cloud_key', key);
    } else {
      await capacitorStorage.removeItem('custom_cloud_key');
    }
    
    if (!endpoint && !key) {
      await deactivateCloudSync();
      setCloudSyncActive(false);
      
      const proKey = await capacitorStorage.getItem('pro_key');
      const setupKey = SETUP_CONFIG.cloudSync?.defaultKey;
      setHasProKey(!!(proKey || setupKey));
      
      setShowCustomCloudSaveSuccess(true);
      setTimeout(() => setShowCustomCloudSaveSuccess(false), 3000);
      window.dispatchEvent(new CustomEvent('accountStatusChanged'));
      window.dispatchEvent(new CustomEvent('storage'));
    } else {
      setHasProKey(true);
      window.dispatchEvent(new CustomEvent('accountStatusChanged'));
      window.dispatchEvent(new CustomEvent('storage'));
      setShowCustomCloudSaveSuccess(true);
      
     setTimeout(() => {
        setShowCustomCloudSaveSuccess(false);
        setShowSettings(false);
        setShowCloudSyncOverlay(true);
      }, 800);
    }
  };

  const handleResetCustomCloudSettings = async () => {
    setCustomCloudEndpoint('');
    setCustomCloudKey('');
    await capacitorStorage.removeItem('custom_cloud_endpoint');
    await capacitorStorage.removeItem('custom_cloud_key');
    await deactivateCloudSync();
    setCloudSyncActive(false);
    const proKey = await capacitorStorage.getItem('pro_key');
    const setupKey = SETUP_CONFIG.cloudSync?.defaultKey;
    setHasProKey(!!(proKey || setupKey));
    setShowCustomCloudSaveSuccess(true);
    setTimeout(() => setShowCustomCloudSaveSuccess(false), 3000);
    window.dispatchEvent(new CustomEvent('accountStatusChanged'));
    window.dispatchEvent(new CustomEvent('storage'));
  };

  const customIcon = SETUP_CONFIG.menu_icon ? SETUP_CONFIG.menu_icon : null;
  
  const missionUrl = language === "en" ? "https://www.xprivo.com/mission" : `https://www.xprivo.com/mission/${language}`;
  const githubUrl = "https://github.com/xprivo/ai-chat";
  const sponsorUrl = language === "en" ? "https://www.xprivo.com/mission/#sponsor" : `https://www.xprivo.com/mission/${language}#sponsor`;
  const faqUrl = language === "en" ? "https://www.xprivo.com/mission/#faq" : `https://www.xprivo.com/mission/${language}#faq`;
  const blogUrl = language === "de" ? "https://www.xprivo.com/blog/de/" : `https://www.xprivo.com/blog/`;
  const enterpriseUrl = language === 'fr' ? 'https://www.xprivo.com/teams/fr' : language === 'de' ? 'https://www.xprivo.com/teams/de' : 'https://www.xprivo.com/teams';
  const feedbackUrl = language === 'es' ? 'https://www.xprivo.com/feedback/es' : language === 'fr' ? 'https://www.xprivo.com/feedback/fr' : language === 'de' ? 'https://www.xprivo.com/feedback/de' : 'https://www.xprivo.com/feedback';
  const brandAssetsUrl = "https://www.xprivo.com/brand-assets/";
  const apiUrl = "https://api.xprivo.com/";
  const adsUrl = "https://www.xprivo.com/advertise";
  const aboutUrl = language === 'es' ? 'https://www.xprivo.com/about/es' : language === 'fr' ? 'https://www.xprivo.com/about/fr' : language === 'de' ? 'https://www.xprivo.com/about/de' : 'https://www.xprivo.com/about';
   const privacySimpleUrl = language === 'es' ? 'https://www.xprivo.com/data/es' : language === 'fr' ? 'https://www.xprivo.com/data/fr' : language === 'de' ? 'https://www.xprivo.com/data/de' : 'https://www.xprivo.com/data';
  const privacyPolicyUrl = SETUP_CONFIG.privacyPolicyUrl;
  const termsOfServiceUrl = SETUP_CONFIG.termsOfServiceUrl;
  const impressumUrl = SETUP_CONFIG.imprintUrl;
  const xUrl = "https://www.xprivo.com/mobileapp/xlink";
  const redditUrl = "https://www.xprivo.com/mobileapp/redditlink";
  const instagramUrl = "https://instagram.com/xprivo_com";
  const facebookUrl = "https://facebook.com/xprivo";

  const languageOptions = (
    <>
      <option value="bg">🇧🇬 {t('languageBulgarian')}</option>
      <option value="hr">🇭🇷 {t('languageCroatian')}</option>
      <option value="cs">🇨🇿 {t('languageCzech')}</option>
      <option value="da">🇩🇰 {t('languageDanish')}</option>
      <option value="nl">🇳🇱 {t('languageDutch')}</option>
      <option value="en">🇺🇸 {t('languageEnglish')}</option>
      <option value="fr">🇫🇷 {t('languageFrench')}</option>
      <option value="de">🇩🇪 {t('languageGerman')}</option>
      <option value="el">🇬🇷 {t('languageGreek')}</option>
      <option value="it">🇮🇹 {t('languageItalian')}</option>
      <option value="pl">🇵🇱 {t('languagePolish')}</option>
      <option value="pt">🇵🇹 {t('languagePortuguese')}</option>
      <option value="sl">🇸🇮 {t('languageSlovenian')}</option>
      <option value="es">🇪🇸 {t('languageSpanish')}</option>
      <option value="sv">🇸🇪 {t('languageSwedish')}</option>
      <option value="hi">🇮🇳 {t('languageHindi')}</option>
    </>
  );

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

  const readingFontSizeSettings = (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="reading-font-size" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
         {t('sidebar_text_size')}
        </label>
        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{Math.round(readingScale * 100)}%</span>
      </div>
      <input
        id="reading-font-size"
        type="range"
        min="1"
        max="1.5"
        step="0.1"
        value={readingScale}
        onChange={(event) => saveReadingScale(Number(event.target.value))}
        className="w-full accent-blue-600"
        aria-label="Text size"
      />
      <p className="text-gray-600 dark:text-gray-300 leading-relaxed" style={{ fontSize: `${readingScale}rem` }}>
       {t('sidebar_example_text')}
      </p>
      <p className="text-xs text-gray-500 dark:text-gray-400">{t('sidebar_text_size_desc')}</p>
    </div>
  );

  return (
    <>
      {isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden" onClick={onToggle} />
      )}

      <div className={`fixed inset-y-0 left-0 z-50 w-72 sm:w-80 lg:w-64 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700 transform transition-transform duration-200 ease-in-out lg:translate-x-0 lg:static lg:z-auto ${ isOpen ? 'translate-x-0' : '-translate-x-full' }`}>
        <div className="flex flex-col h-full">
          <div className="flex items-center justify-between p-3 sm:p-4 border-b border-gray-200 dark:border-gray-700" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 5px)' }}>
            <h1 className="flex items-center text-lg sm:text-xl font-bold text-gray-900 dark:text-white">
              {customIcon && (
                <img src={customIcon} alt={SETUP_CONFIG.appName + ' Logo'} className="h-6 w-6 mr-2 rounded-md object-cover" />
              )}
             <span className="font-garet font-normal">{SETUP_CONFIG.appName}</span>
              {hasProKey && (
                <span className="ml-2 px-2 py-0.5 text-xs font-semibold rounded bg-black dark:bg-gray-200 text-white dark:text-black">
                  PRO
                </span>
              )}
            </h1>
            <button onClick={onToggle} className="lg:hidden p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">
              <X size={20} />
            </button>
          </div> 
      
          <div className="py-1 flex-shrink-0">
                <button
                  onClick={onNewChat}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors rounded-lg"
                >
                  <SquarePen size={16} className="flex-shrink-0" />
                  {t('newChat')}
                </button>
            
            {SETUP_CONFIG.show_search_engine && (
              <button
                onClick={onOpenSearchEngine}
                className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors rounded-lg"
              >
                <Globe2 size={16} className="flex-shrink-0" />
                
                <div className="flex flex-1 items-center justify-between gap-2 text-left">
                  <span className="truncate">{t('search_engine_button')}</span>
                </div>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-auto">
            <div className="py-1">
             {(isNativeApp && SETUP_CONFIG.show_browser) && (
                <button
                  onClick={onOpenBrowser}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors rounded-lg"
                >
                  <Compass size={16} className="flex-shrink-0" />
                  <span className="flex-1 text-left truncate">
                    {t('general_privateBrowser')}
                  </span>
                  <span className="flex-shrink-0 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-blue-700 uppercase bg-blue-100 rounded-full dark:bg-blue-500/20 dark:text-blue-400">
                    {t('general_new')}
                  </span>
                </button>
              )}

                            {SETUP_CONFIG.show_api && (
                <button
                  onClick={() => onOpenApiDashboard()}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors rounded-lg"
                >
                  <Code size={16} className="flex-shrink-0" />
                  
                  <div className="flex flex-1 items-center justify-between gap-2 text-left">
                    <span className="truncate">{t('sidebar_api_router')}</span>
                    
                    <span className="flex-shrink-0 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-blue-700 uppercase bg-blue-100 rounded-full dark:bg-blue-500/20 dark:text-blue-400">
                      {t('general_new')}
                    </span>
                  </div>
                </button>
              )}
                

                <button
                  onClick={() => setShowWorkspaceModal(true)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors rounded-lg"
                >
                  <Plus size={16} className="flex-shrink-0" />
                  {t('newWorkspace')}
                </button>

                <button
                  onClick={() => setShowExpertsListView(true)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors rounded-lg"
                >
                  <Lightbulb size={16} className="flex-shrink-0" />
                  {t('experts_label')}
                </button>

                <button
                  onClick={() => setShowDeleteAllConfirm(true)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors rounded-lg"
                >
                  <Flame size={16} className="flex-shrink-0" />
                  {t('deleteAllChats')}
                </button>

                <button
                  onClick={() => setShowStorageView(true)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors rounded-lg"
                >
                  <HardDrive size={16} className="flex-shrink-0" />   
                  <div className="flex flex-1 items-center justify-between gap-2 text-left">
                    <span className="truncate">{t('storage_title')}</span>
                    
                    <span className="flex-shrink-0 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-blue-700 uppercase bg-blue-100 rounded-full dark:bg-blue-500/20 dark:text-blue-400">
                      {t('general_new')}
                    </span>
                  </div>
                  
                </button>

                {cloudSyncActive ? (
                  <button
                    onClick={() => {
                      if (isSyncingManually) return;
                      setIsSyncingManually(true);
                      syncToCloud().catch(() => {}).finally(() => setIsSyncingManually(false));
                    }}
                    disabled={isSyncingManually}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors ${
                      isSyncingManually
                        ? 'text-blue-600 dark:text-blue-400 cursor-not-allowed'
                        : 'text-green-700 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20'
                    }`}
                  >
                    {isSyncingManually ? (
                      <Loader2 size={16} className="flex-shrink-0 animate-spin" />
                    ) : (
                      <Cloud size={16} className="flex-shrink-0" />
                    )}
                    {isSyncingManually ? t('cloud_syncing_in_progress') : t('cloud_sync_active')}
                  </button>
                ) : hasProKey ? (
                  <button
                    onClick={() => setShowCloudSyncOverlay(true)}
                    className="w-full flex items-center gap-3 px-3 py-2 text-sm text-orange-700 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors rounded-lg"
                  >
                    <CloudOff size={16} className="flex-shrink-0" />
                    <span>{t('cloud_not_synced')}</span>
                  </button>
                ) : (
                  <button
                    onClick={() => onShowProOverlay()}
                    className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors rounded-lg"
                  >
                    <Cloud size={16} className="flex-shrink-0" />
                    {t('cloud_pro_button')}
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-gradient-to-r from-amber-400 to-orange-500 text-white uppercase tracking-wider shadow-sm">
                          PRO
                        </span>
                  </button>
                )}

             {regularChats.length >= 2 && (
                    <button
                      onClick={() => setShowSearchAllOverlay(true)}
                       className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors rounded-lg"
                    >
                      <Search size={14} />
                      {t('search_all')}
                    </button>
                  )}
            </div>
            {workspaces.length > 0 && (
              <div className="mb-2">
                <h3 className="px-3 sm:px-4 py-1.5 text-xs font-medium text-gray-400 dark:text-gray-500 tracking-wide">{t('workspaces')}</h3>
                <WorkspaceList workspaces={workspaces} chats={chats} onSelectChat={onSelectChat} onNewChatInWorkspace={onNewChatInWorkspace} onAddChatsToWorkspace={onAddChatsToWorkspace} onRemoveChatsFromWorkspace={onRemoveChatsFromWorkspace} onUpdateWorkspace={onUpdateWorkspace} onDeleteWorkspace={onDeleteWorkspace} selectedChatId={selectedChatId} />
              </div>
            )}
            <div className="px-3 sm:px-4">
              <h3 className="py-1.5 text-xs font-medium text-gray-400 dark:text-gray-500 tracking-wide">{t('sidebar_your_chats')}</h3>
              {regularChats.length === 0 ? (
                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 py-2">{t('noChatsYet')}</p>
              ) : (
                <div className="space-y-1">
                  {(showAllChats ? regularChats : regularChats.slice(0, 20)).map((chat) => (
                    <button key={chat.id} onClick={() => onSelectChat(chat.id)} className={`w-full text-left px-2 py-2 sm:py-1 rounded text-sm sm:text-sm truncate transition-colors ${ selectedChatId === chat.id ? 'bg-blue-100 dark:bg-blue-900 text-blue-900 dark:text-blue-100' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800' }`}>
                      {chatTitles[chat.id] || chat.title}
                    </button>
                  ))}

                  {regularChats.length > 20 && !showAllChats && (
                    <button
                      onClick={() => setShowAllChats(true)}
                      className="w-full text-center px-2 py-2 rounded text-xs sm:text-sm text-blue-600 dark:text-blue-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors font-medium"
                    >
                      {t('show_more') || `Show ${regularChats.length - 20} more...`}
                    </button>
                  )}
                </div>
              )}
            </div>

          </div>
          <div className="p-3 sm:p-4 border-t border-gray-200 dark:border-gray-700" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1rem)' }}>
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  onClick={onShowProOverlay}
                  className="flex-1 max-w-[120px] sm:max-w-none flex items-center justify-center gap-1 sm:gap-2 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d] text-white shadow-sm hover:shadow-md hover:scale-[1.02] whitespace-nowrap"
                >
                   {hasProKey ? (<UserRound size={14} className="sm:w-4 sm:h-4 flex-shrink-0" />) :   (<ArrowBigUpDash size={18} className="sm:w-4 sm:h-4 flex-shrink-0" />)}
                  PRO
                </button>
                <button
                  onClick={onShowTeamOverlay}
                  className="flex-1 max-w-[90px] sm:max-w-[100px] flex items-center justify-center gap-1 sm:gap-2 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 bg-teal-50 text-teal-700 hover:bg-teal-100 dark:bg-teal-900/20 dark:text-teal-400 dark:border dark:border-teal-700/30 dark:hover:bg-teal-900/30 whitespace-nowrap"
                >
                  <UsersRound size={14} className="sm:w-4 sm:h-4 flex-shrink-0" />
                  Teams
                </button>
              </div>

              {!isNativeApp ? (
                <>
                  <div className="flex items-center gap-2">
                    <button onClick={handleOpenSettings} className="relative flex items-center gap-1.5 px-2 py-1.5 sm:py-1 text-xs text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 rounded hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors whitespace-nowrap" title={t('settings')}>
                      <Settings size={18} />
                      <span>{t('settings')}</span>
                      {showToneNotification && (
                        <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center w-4 h-4 text-xs font-semibold text-white bg-red-500 rounded-full">
                          1
                        </span>
                      )}
                    </button>
                    <a href={faqUrl} onClick={(e) => handleLinkClick(e, faqUrl)} className="relative flex items-center gap-1.5 px-2 py-1.5 sm:py-1 text-xs text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 rounded hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors whitespace-nowrap" title={t('settings_faq')}>
                      <HelpCircle size={18} />
                      <span>{t('settings_faq')}</span>
                    </a> 
                  </div> 
                  <div className="pt-2 pb-0 sm:pb-0 border-t border-gray-200 dark:border-gray-700">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <a href={missionUrl} onClick={(e) => handleLinkClick(e, missionUrl)} className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap"><Globe size={14} /><span>{t('footer_ourMission')}</span></a>
                      <a href={githubUrl} onClick={(e) => handleLinkClick(e, githubUrl)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap"><Github size={14} /><span>{t('footer_openSource')}</span></a>
                      <a href={sponsorUrl} onClick={(e) => handleLinkClick(e, sponsorUrl)} className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap"><Heart size={14} /><span>{t('footer_sponsor')}</span></a>
                      {SETUP_CONFIG.invitation === 'on' && (<button onClick={() => setShowInviteFriends(true)} className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap"><Gift size={14} /><span>{t('footer_invite')}</span></button>)}
                      <div className="flex items-center gap-[15px]">
                        <a 
                          href={redditUrl} 
                          onClick={(e) => handleLinkClick(e, redditUrl)} 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          aria-label="Reddit"
                        >
                          <svg 
                            width="16" 
                            height="16" 
                            viewBox="0 0 24 24" 
                            fill="currentColor" 
                            aria-label="Reddit logo"
                          >
                            <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z" />
                          </svg>
                        </a>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="pt-2 space-y-3">
                  <div className="bg-gray-100/50 dark:bg-gray-800/50 rounded-xl">
                    <button onClick={handleOpenSettings} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-200/50 dark:hover:bg-gray-700/50 rounded-xl">
                      <div className="flex items-center gap-3">
                        <Settings size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('settings')}</span>
                        {showToneNotification && (
                          <span className="flex items-center justify-center w-5 h-5 text-xs font-semibold text-white bg-red-500 rounded-full">
                            1
                          </span>
                        )}
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <WorkspaceModal isOpen={showWorkspaceModal} onClose={() => setShowWorkspaceModal(false)} onCreateWorkspace={onCreateWorkspace} experts={experts} onUpdateExperts={onUpdateExperts} onDeleteExpert={onDeleteExpert} />
      
      <Modal isOpen={showDeleteAllConfirm} onClose={() => setShowDeleteAllConfirm(false)} title={t('deleteAllChats')}>
        <div className="space-y-4 px-4 py-4">
          <p className="text-gray-700 dark:text-gray-300">{t('warningDeleteAllChats')}</p>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setShowDeleteAllConfirm(false)}>{t('no')}</Button>
            <Button onClick={handleDeleteAllConfirm} className="bg-red-600 hover:bg-red-700">{t('yes')}</Button>
          </div>
        </div>
      </Modal>

      {showDeleteAccountConfirm && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[10020] flex items-end sm:items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl w-full max-w-md border border-gray-100 dark:border-neutral-800">
            <div className="p-6">
             <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">{t('delete_account')}</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed mb-6">
                {hasProKey
                  ? t('delete_account_pro_warning')
                  : t('delete_local_data_warning')
                }
              </p>
              <div className="flex flex-col gap-3">
                <button
                  onClick={handleDeleteAccountConfirm}
                  disabled={isDeletingAccount}
                  className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold rounded-xl transition-colors"
                >
                  {isDeletingAccount ? t('deleting') : t('delete')}
                </button>
                <button
                  onClick={() => setShowDeleteAccountConfirm(false)}
                  disabled={isDeletingAccount}
                  className="w-full py-3 px-4 bg-gray-200 hover:bg-gray-300 dark:bg-neutral-700 dark:hover:bg-neutral-600 text-gray-700 dark:text-gray-300 font-semibold rounded-xl transition-colors"
                >
                  {t('cancel')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      
   {showDeleteDeviceDataConfirm && (
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[10020] flex items-end sm:items-center justify-center p-4">
         <div className="bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl max-w-md border border-gray-100 dark:border-neutral-800">
            <div className="p-6">
               <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">{t('sidebar_delete_all_data')}</h2>
               <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed mb-6">
                 {t('sidebar_delete_all_data_desc')}
               </p>
               <div className="flex flex-col gap-3">
                  <button
                     onClick={handleDeleteDeviceDataConfirm}
                     disabled={isDeletingDeviceData}
                     className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold rounded-xl transition-colors"
                  >
                     {isDeletingDeviceData ? (
                        <Loader2 size={18} className="animate-spin mx-auto" />
                     ) : (
                        t('sidebar_delete_all_data')
                     )}
                  </button>
                  <button
                     onClick={() => setShowDeleteDeviceDataConfirm(false)}
                     disabled={isDeletingDeviceData}
                     className="w-full py-3 px-4 bg-gray-200 hover:bg-gray-300 dark:bg-neutral-700 dark:hover:bg-neutral-600 text-gray-700 dark:text-gray-300 font-semibold rounded-xl transition-colors"
                  >
                     {t('cancel')}
                  </button>
               </div>
            </div>
         </div>
      </div>
   )}

{showSettings && (
        !isNativeApp ? (
          <div 
            className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4 sm:p-6" 
            style={{
              paddingTop: 'env(safe-area-inset-top)',
              paddingBottom: 'env(safe-area-inset-bottom)',
              paddingLeft: 'env(safe-area-inset-left)',
              paddingRight: 'env(safe-area-inset-right)'
            }}
            onClick={() => setShowSettings(false)}
          >
            <div 
              className="relative bg-white dark:bg-gray-800 rounded-2xl shadow-xl max-w-[800px] flex flex-col overflow-hidden border border-gray-200 dark:border-gray-800 max-h-[85dvh] sm:max-h-[90dvh]" 
              style={{ 
                maxHeight: 'calc(100dvh - 3rem)',
              }} 
              onClick={(e) => e.stopPropagation()}
            >
              
              <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700 flex-shrink-0">
                <h2 className="text-md sm:text-lg font-semibold text-gray-900 dark:text-white">{t('settings')}</h2>
                
                <button onClick={() => setShowSettings(false)} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500" aria-label="Close settings"><X size={20} /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-6">

              {isIOSBrowser && (
                  <a href="https://www.xprivo.com/mobileapp/appstore" className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors">
                    <Smartphone size={16} />
                    {t('sidebar_download_ios_app')}
                  </a>
                )} 
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('themeMode')}</label>
                  <div className="flex flex-wrap gap-2 justify-start">
                    <button onClick={() => setTheme('light')} className={`px-4 py-2 text-sm rounded-lg border transition-colors ${ theme === 'light' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600' }`}>{t('lightMode')}</button>
                    <button onClick={() => setTheme('dark')} className={`px-4 py-2 text-sm rounded-lg border transition-colors ${ theme === 'dark' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600' }`}>{t('darkMode')}</button>
                    <button onClick={() => setTheme('system')} className={`px-4 py-2 text-sm rounded-lg border transition-colors ${ theme === 'system' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600' }`}>{t('systemMode')}</button>
                  </div>
                </div>
        <div>
         <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('sidebar_settings_change_language')}</label>
         <div className="flex flex-wrap gap-2">
          <button onClick={() => setShowLanguageChangeOverlay(true)} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors"><Languages size={16} />{t('search_change_language') || 'Sprache \u00e4ndern'}</button>
         </div>
        </div>
                <div>
                  <label className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer">
                    <input type="checkbox" checked={useCurrentDate} onChange={(e) => saveDateSetting(e.target.checked)} className="rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                    <div>
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('useCurrentDate')}</span>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{new Date().toLocaleDateString('de-DE')}</div>
                    </div>
                  </label>
                </div>
                <ChatDefaultsSettings className="px-3" />
               
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('aiSettingsLabel')}</label>
                  <div className="flex flex-wrap gap-2">
                  <button onClick={() => { setShowSettings(false); setShowAISettings(true); }} className="inline-flex items-center px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">{t('configureAIModelsEndpointsButton')}</button>
                    <button onClick={() => { setShowSettings(false); setShowToneSelectionOverlay(true); }} className="relative inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <MessageCircleHeart size={16} />
                      {t('response_style')}
                      {selectedToneId && selectedToneId !== 'standard' && (
                        <span className="absolute -top-1 -right-1 flex items-center justify-center w-5 h-5 text-xs font-semibold text-white bg-red-500 rounded-full">
                          1
                        </span>
                      )}
                    </button>
                    <button onClick={() => { setShowSettings(false); window.dispatchEvent(new CustomEvent('openDocTemplateSettings', { detail: { mode: 'own' } })); }} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <FileText size={16} />
                      {t('doctpl_settings_title')}
                    </button>
                  </div>
                </div>

                <div>
                  <button onClick={() => { setShowMemory(true); }} className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 text-left">
                    <Brain size={18} className="text-gray-500 dark:text-gray-400 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <span className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t('memory_title')}
                        {!hasProKey && <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-black text-white dark:bg-white dark:text-black"><ArrowBigUpDash size={10} />PRO</span>}
                        {hasProKey && memoryData.enabled && <span className="text-[10px] font-semibold text-green-600 dark:text-green-400">{t('memory_on')}</span>}
                      </span>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('memory_menu_desc')}</div>
                    </div>
                    <ChevronRight size={16} className="text-gray-400 flex-shrink-0" />
                  </button>
                </div>

                <div>
                  {LOCATION_ENABLED && (
                  <button onClick={() => { setShowLocation(true); }} className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 text-left">
                    <MapPin size={18} className="text-gray-500 dark:text-gray-400 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <span className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                        {t('location_title')}
                        {isLocationOn(locationData) && <span className="text-[10px] font-semibold text-green-600 dark:text-green-400">{t('memory_on')}</span>}
                      </span>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('location_menu_desc')}</div>
                    </div>
                    <ChevronRight size={16} className="text-gray-400 flex-shrink-0" />
                  </button>
                  )}
                </div>

                {!isNativeApp && (
                <div>
                  <label className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer">
                    <input type="checkbox" checked={chatTitleInTab} onChange={(e) => setChatTitleInTabOn(e.target.checked)} className="rounded border-gray-300 text-green-600 focus:ring-green-500" />
                    <div>
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('settings_chat_title_tab')}</span>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('settings_chat_title_tab_desc')}</div>
                    </div>
                  </label>
                </div>
                )}

                {hasCo2Data && <div>
                  <label className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer">
                    <input type="checkbox" checked={co2StatsEnabled} onChange={(e) => setCo2StatsVisible(e.target.checked)} className="rounded border-gray-300 text-green-600 focus:ring-green-500" />
                    <div>
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('co2_statistics')}</span>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('co2_statistics_description')}</div>
                    </div>
                  </label>
                </div>}
                <div>
                  <label className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer">
                    <input type="checkbox" checked={protectedDataEnabled} onChange={(e) => setProtectedDataVisible(e.target.checked)} className="rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                    <div>
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('sidebar_protected_data_stats')}</span>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('sidebar_protected_data_desc')}</div>
                    </div>
                  </label>
                </div>
                {hasCo2Data && <div>
                  <label className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer">
                    <input type="checkbox" checked={co2CloudSync} onChange={(e) => setCo2CloudSyncEnabled(e.target.checked)} className="rounded border-gray-300 text-green-600 focus:ring-green-500" />
                    <div>
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('sidebar_sync_co2')}</span>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('sidebar_accumulate_co2')}</div>
                    </div>
                  </label>
                </div>}
{hasSeenSmallModel && <div>
                  <label className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer">
                    <input type="checkbox" checked={smallModelInfoEnabled} onChange={(e) => setSmallModelInfoVisible(e.target.checked)} className="rounded border-gray-300 text-green-600 focus:ring-green-500" />
                    <div>
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('settings_ai_efficiency_info')}</span>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('settings_ai_efficiency_desc')}</div>
                    </div>
                  </label>
                </div>}
                <div>
                  <label className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer">
                    <input type="checkbox" checked={protectedDataCloudSync} onChange={(e) => setProtectedDataCloudSyncEnabled(e.target.checked)} className="rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                    <div>
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('sidebar_sync_protected_data')}</span>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('sidebar_accumulate_protected_data')}</div>
                    </div>
                  </label>
                </div>
                <div>
                  <label className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer">
                    <input type="checkbox" checked={compressBigImages} onChange={(e) => handleToggleCompress(e.target.checked)} className="rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                    <div>
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('compress_image_title')}</span>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('compress_image_text')}</div>
                    </div>
                  </label>
                </div>
                <div>
                  <label className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer">
                    <input type="checkbox" checked={globalE2ee} disabled={e2eeForced} onChange={(e) => setGlobalE2ee(e.target.checked)} className="rounded border-gray-300 text-green-600 focus:ring-green-500 disabled:opacity-60" />
                    <div>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-gray-700 dark:text-gray-300">{t('settings_global_e2ee')}<BetaChip /></span>
                      <button type="button" onClick={(ev) => { ev.preventDefault(); ev.stopPropagation(); setShowE2eeInfo(v => !v); }} className="block text-xs text-blue-600 dark:text-blue-400 hover:underline">{t('team_manage_learn_more')}</button>
                      {showE2eeInfo && <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{e2eeForced ? t('settings_global_e2ee_forced') : t('settings_global_e2ee_desc')}</div>}
                    </div>
                  </label>
                </div>
                <div className="space-y-1">
                  <button
                    onClick={() => setShowTextSize(!showTextSize)}
                    className="flex items-center justify-between w-full px-3 py-1.5 text-xs text-gray-500 dark:text-gray-400 uppercase hover:bg-gray-100 dark:hover:bg-gray-700/50 rounded-lg transition-colors focus:outline-none"
                  >
                    <span className="font-semibold tracking-wider flex items-center gap-2"><Type size={14} /> {t('sidebar_text_size')}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{Math.round(readingScale * 100)}%</span>
                      <ChevronDown size={14} className={`transform transition-transform duration-200 ${showTextSize ? 'rotate-180' : ''}`} />
                    </span>
                  </button>
                  <div className={`grid transition-[grid-template-rows] duration-200 ease-in-out ${showTextSize ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <div className="overflow-hidden">
                      <div className="bg-white dark:bg-gray-800 rounded-xl p-3 space-y-3 mt-1">
                        {readingFontSizeSettings}
                      </div>
                    </div>
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('importExportChats')}</label>
                  <div className="space-y-2">
                    <div className='flex flex-wrap gap-2'>
                      <button onClick={handleExportChats} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors"><Download size={16} />{t('downloadAllChats')}</button>
                      <div className="relative">
                        <input type="file" accept=".txt" onChange={handleImportChats} className="hidden" id="import-chats" />
                        <label htmlFor="import-chats" className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors cursor-pointer"><Upload size={16} />{t('uploadChats')}</label>
                      </div>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{t('importExportDescription')}</p>
                    {importStatus && (<div className={`text-xs p-2 rounded ${ showImportSuccess ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200' : 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200' }`}>{importStatus}</div>)}
                  </div>
                </div>
                
                <div className="space-y-1">
                  <button
                    onClick={() => setShowSelfHostingSync(!showSelfHostingSync)}
                    className="flex items-center justify-between w-full px-3 py-1.5 text-xs text-gray-500 dark:text-gray-400 uppercase hover:bg-gray-100 dark:hover:bg-gray-700/50 rounded-lg transition-colors focus:outline-none"
                  >
                    <span className="font-semibold tracking-wider flex items-center gap-2">
                      {t('sidebar_self_hosting_sync')}
                      {(customCloudEndpoint || customCloudKey) && (
                        <span className="flex items-center justify-center w-2 h-2 rounded-full bg-red-500" title={t('sidebar_selfhost_active')} />
                      )}
                    </span>
                    <ChevronDown size={14} className={`transform transition-transform duration-200 ${showSelfHostingSync ? 'rotate-180' : ''}`} />
                  </button>
                  <div className={`grid transition-[grid-template-rows] duration-200 ease-in-out ${showSelfHostingSync ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <div className="overflow-hidden">
                      <div className="bg-white dark:bg-gray-800 rounded-xl p-3 space-y-3 mt-1">
                        <div>
                          <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">{t('sidebar_custom_endpoint_url')}</label>
                          <input type="text" value={customCloudEndpoint} onChange={e => setCustomCloudEndpoint(e.target.value)} placeholder={SETUP_CONFIG.cloudSync?.defaultEndpoint || "https://..."} className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white outline-none focus:border-blue-500" />
                        </div>
                        <div>
                          <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">{t('sidebar_custom_secret_key')}</label>
                          <input type="password" value={customCloudKey} onChange={e => setCustomCloudKey(e.target.value)} placeholder={t('sidebar_min_8_chars')} className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white outline-none focus:border-blue-500" />
                        </div>
                       <div className="flex items-center justify-between pt-1">
                          <div className="flex items-center gap-2">
                            <Button onClick={handleSaveCustomCloudSettings} className="py-1.5 px-4 text-xs font-semibold">{t('sidebar_save_button')}</Button>
                            {(customCloudEndpoint || customCloudKey) && (
                              <Button variant="outline" onClick={handleResetCustomCloudSettings} className="py-1.5 px-4 text-xs font-semibold">{t('sidebar_selfhost_reset')}</Button>
                            )}
                          </div>
                          {showCustomCloudSaveSuccess && <span className="text-xs font-medium text-green-600 dark:text-green-400">{t('sidebar_saved_successfully')}</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {hasProKey && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('cloud_settings_title')}</label>
                  <div className="flex flex-wrap gap-2">
                    {cloudSyncActive && (
                      <button onClick={() => { deactivateCloudSync(); }} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-800 hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors">
                        <CloudOff size={16} />
                        {t('cloud_stop_syncing')}
                      </button>
                    )}
                    <button onClick={() => { setShowSettings(false); setShowDeleteCloudOverlay(true); }} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors">
                      <Trash2 size={16} />
                      {t('cloud_delete_button')}
                    </button>
                </div>
                </div>
                )}
<div>

<div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('settings_account_title')}</label>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={hasProKey ? () => { setShowSettings(false); onShowProOverlay(); } : () => { setShowSettings(false); window.dispatchEvent(new CustomEvent('showProOverlay', { detail: { login: true } })); }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-900 dark:text-white border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors"
                >
                  <UserRound size={16} />
                  {hasProKey ? t('settings_account_manage') : t('settings_account_login')}
                </button>
              </div>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('sidebar_device_data')}</label>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => { if (!hasProKey && !cloudSyncActive) setShowDeleteDeviceDataConfirm(true); }}
                  disabled={hasProKey || cloudSyncActive}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border transition-colors ${hasProKey || cloudSyncActive ? 'bg-white dark:bg-gray-700 text-gray-400 dark:text-gray-500 border-gray-200 dark:border-gray-600 cursor-not-allowed opacity-60' : 'bg-white dark:bg-gray-700 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-900/20'}`}
                >
                  <Trash2 size={16} />
                  {t('sidebar_delete_all_data')}
                </button>
              </div>
              {(hasProKey || cloudSyncActive) && (
                <p className="mt-1.5 text-xs text-gray-400 dark:text-gray-500">{t('sidebar_must_be_logged_out')}</p>
              )}
            </div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t('settings_support')}</label>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => { setShowSettings(false); setShowSupportOverlay(true); }} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <Mail size={16} />
                      {t('settings_contact')}
                    </button>
                     <a href={faqUrl} onClick={(e) => handleLinkClick(e, faqUrl)} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <HelpCircle size={16} />
                      {t('settings_faq')}
                    </a>
                    <a href={blogUrl} onClick={(e) => handleLinkClick(e, blogUrl)} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <Newspaper size={16} />
                     {t('sidebar_blog')}
                    </a>
                    { SETUP_CONFIG.enterprise_button && (
                    <a href={enterpriseUrl} onClick={(e) => handleLinkClick(e, enterpriseUrl)} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <UsersRound size={16} />
                      {t('for_enterprise')} <small>Teams</small>
                    </a>
                    )}

                    <a href={apiUrl} onClick={(e) => handleLinkClick(e, apiUrl)} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <Unplug size={16} />
                      API
                    </a>

                    <a href={aboutUrl} onClick={(e) => handleLinkClick(e, aboutUrl)} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <ArrowUpRight size={16} />
                      {t('general_about')}
                    </a>
                    
                    <a 
                          href={redditUrl} 
                          onClick={(e) => handleLinkClick(e, redditUrl)} 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          aria-label="Reddit"
                         className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                          <svg 
                            width="16" 
                            height="16" 
                            viewBox="0 0 24 24" 
                            fill="currentColor" 
                            aria-label="Reddit logo"
                          >
                            <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z" />
                          </svg> {t('follow_x')} 
                        </a>
                     <a href={adsUrl}  onClick={(e) => handleLinkClick(e, adsUrl)} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <Info size={16} />
                      {t('search_footer_advertise')}
                    </a>
                     <a href={privacySimpleUrl}  onClick={(e) => handleLinkClick(e, privacySimpleUrl)} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <Shield size={16} />
                      {t('general_privacy')}
                    </a>

                    <a href={brandAssetsUrl} onClick={(e) => handleLinkClick(e, brandAssetsUrl)} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <GalleryVerticalEnd size={16} />
                      {t('sidebar_brand_assets')}
                    </a>

                     <a href={githubUrl} onClick={(e) => handleLinkClick(e, githubUrl)} className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg border bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                      <Github size={16} />
                      {t('footer_openSource')}
                    </a>
                    
                  </div>
                </div>
           
                <div className="w-full text-center mt-2">
                  <span className="text-xs text-gray-400">AGPL-3.0 - {SETUP_CONFIG.appVersion}</span><br/>
                  <span onClick={() => { setShowSettings(false); setShowCreditsOverlay(true); }} className="text-xs text-gray-400 cursor-pointer">{t('sidebar_sources')}</span>
                </div>
              </div>
              <div className="flex-shrink-0 p-3 border-t border-gray-200 dark:border-gray-700">
                <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-1">
                  <a href={privacyPolicyUrl} onClick={(e) => handleLinkClick(e, privacyPolicyUrl)} target="_blank" rel="noopener noreferrer" className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 transition-colors">{t('common_privacyPolicy')}</a>
                  <a href={termsOfServiceUrl} onClick={(e) => handleLinkClick(e, termsOfServiceUrl)} target="_blank" rel="noopener noreferrer" className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 transition-colors">{t('common_termsOfService')}</a>
                  {language === 'de' && (<a href={impressumUrl} onClick={(e) => handleLinkClick(e, impressumUrl)} target="_blank" rel="noopener noreferrer" className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 transition-colors">{t('footer_imprint')}</a>)}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="fixed inset-0 z-50 bg-gray-100 dark:bg-gray-900 animate-slide-in-up">
            <div className="flex flex-col h-full">
              <div className="flex-shrink-0 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-700" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
                <div className="flex items-center justify-between h-14 px-4">
                  <div className="w-14" />
                  <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t('settings')}</h2>
                  <div className="w-14 flex justify-end">
                    <button onClick={() => setShowSettings(false)} className="text-blue-500 hover:text-blue-600 text-sm font-semibold">{t('modal_done')}</button>
                  </div>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-6" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1rem)' }}>
               <div className="space-y-1">
                  <p className="px-3 text-xs text-gray-500 dark:text-gray-400 uppercase">{t('appearance')}</p>
                  <div className="bg-white dark:bg-gray-800 rounded-xl"> 
                    <div className="flex items-center justify-between p-3"> 
                      <div className="flex items-center gap-3 text-sm">
                        <Palette size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('themeMode')}</span>
                      </div>
                      <div className="p-1 bg-gray-200 dark:bg-gray-700 rounded-lg flex">
                        <button onClick={() => setTheme('light')} className={`flex justify-center items-center px-2 py-1 text-xs rounded-md transition-colors ${theme === 'light' ? 'bg-white dark:bg-gray-600 shadow-sm' : 'text-gray-600 dark:text-gray-300'}`}><Sun size={14} /></button>
                        <button onClick={() => setTheme('dark')} className={`flex justify-center items-center px-2 py-1 text-xs rounded-md transition-colors ${theme === 'dark' ? 'bg-white dark:bg-gray-600 shadow-sm' : 'text-gray-600 dark:text-gray-300'}`}><Moon size={14} /></button>
                        <button onClick={() => setTheme('system')} className={`flex justify-center items-center px-2 py-1 text-xs rounded-md transition-colors ${theme === 'system' ? 'bg-white dark:bg-gray-600 shadow-sm' : 'text-gray-600 dark:text-gray-300'}`}><Monitor size={14} /></button>
                      </div>
                    </div>
                    {SETUP_CONFIG.show_search_engine && (
                      <>
                        <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                        <button 
                          onClick={() => setShowLaunchScreenOverlay(true)} 
                          className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <Smartphone size={20} className="text-gray-500 dark:text-gray-400" />
                            <span>{t('sidebar_app_launch_screen')}</span>
                          </div>
                          <ChevronRight size={16} className="text-gray-400" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

        <div className="space-y-1">
         <p className="px-3 text-xs text-gray-500 dark:text-gray-400 uppercase">{t('sidebar_settings_change_language')}</p>
         <div className="bg-white dark:bg-gray-800 rounded-xl">
          <button onClick={() => setShowLanguageChangeOverlay(true)} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-xl">
           <div className="flex items-center gap-3">
            <Languages size={20} className="text-gray-500 dark:text-gray-400" />
            <span>{t('search_change_language')}</span>
           </div>
           <div className="flex items-center gap-2">
            <span className="text-gray-500 dark:text-gray-400 text-xs">{language.toUpperCase()}</span>
            <ChevronRight size={16} className="text-gray-400" />
           </div>
          </button>
         </div>
        </div>

                <div className="space-y-1">
                  <p className="px-3 text-xs text-gray-500 dark:text-gray-400 uppercase">{t('settings_chat_settings')}</p>
                  <div className="bg-white dark:bg-gray-800 rounded-xl">
                    <div className="flex items-center justify-between p-3">
                      <div className="flex items-center gap-3 text-sm flex-1 min-w-0">
                        <Calendar size={20} className="text-gray-500 dark:text-gray-400 flex-shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="line-clamp-2">{t('useCurrentDate')}</span>
                          <span className="text-xs text-gray-500">{new Date().toLocaleDateString()}</span>
                        </div>
                      </div>
                      <div className="flex items-center flex-shrink-0">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={useCurrentDate} onChange={(e) => saveDateSetting(e.target.checked)} className="sr-only peer" />
                          <div className="w-11 h-6 bg-gray-200 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-green-500" />
                        </label>
                      </div>
                    </div>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <ChatDefaultsSettings className="p-3" />
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    {hasCo2Data && <div className="flex items-center justify-between p-3 gap-3">
                      <div className="flex items-center gap-3 text-sm flex-1 min-w-0">
                        <Leaf size={20} className="text-green-500 flex-shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="line-clamp-2">{t('co2_statistics')}</span>
                          <span className="text-xs text-gray-500">{t('co2_statistics_description')}</span>
                        </div>
                      </div>
                      <div className="flex items-center flex-shrink-0">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={co2StatsEnabled} onChange={(e) => setCo2StatsVisible(e.target.checked)} className="sr-only peer" />
                          <div className="w-11 h-6 bg-gray-200 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-green-500" />
                        </label>
                      </div>
                    </div>}
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    {hasSeenSmallModel && <>
                    <div className="flex items-center justify-between p-3 gap-3">
                      <div className="flex items-center gap-3 text-sm flex-1 min-w-0">
                        <Leaf size={20} className="text-green-500 flex-shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="line-clamp-2">KI-Effizienz Info</span>
                          <span className="text-xs text-gray-500">Zeigt info zu kleinem Modell im Chat</span>
                        </div>
                      </div>
                      <div className="flex items-center flex-shrink-0">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={smallModelInfoEnabled} onChange={(e) => setSmallModelInfoVisible(e.target.checked)} className="sr-only peer" />
                          <div className="w-11 h-6 bg-gray-200 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-green-500" />
                        </label>
                      </div>
                    </div>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    </>}
                    <div className="flex items-center justify-between p-3 gap-3">
                      <div className="flex items-center gap-3 text-sm flex-1 min-w-0">
                        <ShieldCheck size={20} className="text-blue-500 flex-shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="line-clamp-2">{t('sidebar_protected_data_stats')}</span>
                          <span className="text-xs text-gray-500">{t('sidebar_protected_data_desc')}</span>
                        </div>
                      </div>
                      <div className="flex items-center flex-shrink-0">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={protectedDataEnabled} onChange={(e) => setProtectedDataVisible(e.target.checked)} className="sr-only peer" />
                          <div className="w-11 h-6 bg-gray-200 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-blue-500" />
                        </label>
                      </div>
                    </div>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    {hasCo2Data && <div className="flex items-center justify-between p-3 gap-3">
                      <div className="flex items-center gap-3 text-sm flex-1 min-w-0">
                        <Cloud size={20} className="text-green-500 flex-shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="line-clamp-2">{t('sidebar_sync_co2')}</span>
                          <span className="text-xs text-gray-500">{t('sidebar_off_by_default')}</span>
                        </div>
                      </div>
                      <div className="flex items-center flex-shrink-0">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={co2CloudSync} onChange={(e) => setCo2CloudSyncEnabled(e.target.checked)} className="sr-only peer" />
                          <div className="w-11 h-6 bg-gray-200 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-green-500" />
                        </label>
                      </div>
                    </div>}
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <div className="flex items-center justify-between p-3 gap-3">
                      <div className="flex items-center gap-3 text-sm flex-1 min-w-0">
                        <Cloud size={20} className="text-blue-500 flex-shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="line-clamp-2">{t('sidebar_sync_protected_data')}</span>
                          <span className="text-xs text-gray-500">{t('sidebar_off_by_default')}</span>
                        </div>
                      </div>
                      <div className="flex items-center flex-shrink-0">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={protectedDataCloudSync} onChange={(e) => setProtectedDataCloudSyncEnabled(e.target.checked)} className="sr-only peer" />
                          <div className="w-11 h-6 bg-gray-200 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-blue-500" />
                        </label>
                      </div>
                    </div>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <div className="flex items-center justify-between p-3 gap-3">
                      <div className="flex items-center gap-3 text-sm flex-1 min-w-0">
                        <ImageDown size={20} className="text-blue-500 flex-shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="line-clamp-2">{t('compress_image_title')}</span>
                          <span className="text-xs text-gray-500">{t('compress_image_text')}</span>
                        </div>
                      </div>
                      <div className="flex items-center flex-shrink-0">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={compressBigImages} onChange={(e) => handleToggleCompress(e.target.checked)} className="sr-only peer" />
                          <div className="w-11 h-6 bg-gray-200 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-blue-500" />
                        </label>
                      </div>
                    </div>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <div className="flex items-center justify-between p-3 gap-3">
                      <div className="flex items-center gap-3 text-sm flex-1 min-w-0">
                        <Lock size={20} className="text-green-500 flex-shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">{t('settings_global_e2ee')}<BetaChip /></span>
                          <button type="button" onClick={() => setShowE2eeInfo(v => !v)} className="self-start text-xs text-blue-600 dark:text-blue-400 hover:underline">{t('team_manage_learn_more')}</button>
                          {showE2eeInfo && <span className="text-xs text-gray-500 mt-0.5">{e2eeForced ? t('settings_global_e2ee_forced') : t('settings_global_e2ee_desc')}</span>}
                        </div>
                      </div>
                      <div className="flex items-center flex-shrink-0">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={globalE2ee} disabled={e2eeForced} onChange={(e) => setGlobalE2ee(e.target.checked)} className="sr-only peer" />
                          <div className="w-11 h-6 bg-gray-200 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-green-500" />
                        </label>
                      </div>
                    </div>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <button onClick={() => { setShowSettings(false); setShowAISettings(true); }} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl">
                      <div className="flex items-center gap-3">
                        <BrainCircuit size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('aiSettingsLabel')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </button>
                     <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <button onClick={() => { setShowSettings(false); setShowToneSelectionOverlay(true); }} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl">
                      <div className="flex items-center gap-3">
                        <MessageCircleHeart size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('response_style')}</span> {selectedToneId && selectedToneId !== 'standard' && (
                        <span className="flex items-center justify-center w-5 h-5 text-xs font-semibold text-white bg-red-500 rounded-full">
                          1
                        </span>
                      )}
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </button>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <button onClick={() => { setShowSettings(false); window.dispatchEvent(new CustomEvent('openDocTemplateSettings', { detail: { mode: 'own' } })); }} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50">
                      <div className="flex items-center gap-3">
                        <FileText size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('doctpl_settings_title')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </button>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <button onClick={() => { setShowMemory(true); }} className="w-full flex items-center justify-between p-3 gap-3 text-left hover:bg-gray-100/50 dark:hover:bg-gray-700/50">
                      <div className="flex items-center gap-3 text-sm flex-1 min-w-0">
                        <Brain size={20} className="text-green-500 flex-shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {t('memory_title')}
                            {!hasProKey && <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-black text-white dark:bg-white dark:text-black"><ArrowBigUpDash size={10} />PRO</span>}
                          </span>
                          <span className="text-xs text-gray-500">{t('memory_menu_desc')}</span>
                        </div>
                      </div>
                      <ChevronRight size={16} className="text-gray-400 flex-shrink-0" />
                    </button>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    {LOCATION_ENABLED && (
                    <button onClick={() => { setShowLocation(true); }} className="w-full flex items-center justify-between p-3 gap-3 text-left hover:bg-gray-100/50 dark:hover:bg-gray-700/50">
                      <div className="flex items-center gap-3 text-sm flex-1 min-w-0">
                        <MapPin size={20} className="text-green-500 flex-shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {t('location_title')}
                            </span>
                          <span className="text-xs text-gray-500">{t('location_menu_desc')}</span>
                        </div>
                      </div>
                      <ChevronRight size={16} className="text-gray-400 flex-shrink-0" />
                    </button>
                    )}
                    {!isNativeApp && (<>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <div className="flex items-center justify-between p-3 gap-3">
                      <div className="flex items-center gap-3 text-sm flex-1 min-w-0">
                        <Type size={20} className="text-green-500 flex-shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="line-clamp-2">{t('settings_chat_title_tab')}</span>
                          <span className="text-xs text-gray-500">{t('settings_chat_title_tab_desc')}</span>
                        </div>
                      </div>
                      <div className="flex items-center flex-shrink-0">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" checked={chatTitleInTab} onChange={(e) => setChatTitleInTabOn(e.target.checked)} className="sr-only peer" />
                          <div className="w-11 h-6 bg-gray-200 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-green-500" />
                        </label>
                      </div>
                    </div>
                    </>)}
                  </div>
                </div>
                
                <div className="space-y-1">
                  <button
                    onClick={() => setShowTextSize(!showTextSize)}
                    className="flex items-center justify-between w-full px-3 py-1.5 text-xs text-gray-500 dark:text-gray-400 uppercase hover:bg-gray-100 dark:hover:bg-gray-700/50 rounded-lg transition-colors focus:outline-none"
                  >
                    <span className="font-semibold tracking-wider flex items-center gap-2"><Type size={14} /> {t('sidebar_text_size')}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{Math.round(readingScale * 100)}%</span>
                      <ChevronDown size={14} className={`transform transition-transform duration-200 ${showTextSize ? 'rotate-180' : ''}`} />
                    </span>
                  </button>
                  <div className={`grid transition-[grid-template-rows] duration-200 ease-in-out ${showTextSize ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <div className="overflow-hidden">
                      <div className="bg-white dark:bg-gray-800 rounded-xl p-3 space-y-3 mt-1">
                        {readingFontSizeSettings}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="px-3 text-xs text-gray-500 dark:text-gray-400 uppercase">{t('settings_dataManagement')}</p>
                  <div className="bg-white dark:bg-gray-800 rounded-xl">
                    <button onClick={handleExportChats} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-t-xl">
                      <div className="flex items-center gap-3">
                        <Download size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('downloadAllChats')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </button>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <label htmlFor="import-chats-ios" className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl cursor-pointer">
                      <div className="flex items-center gap-3">
                        <Upload size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('uploadChats')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </label>
                    <input type="file" accept=".txt" onChange={handleImportChats} className="hidden" id="import-chats-ios" />
                  </div>
                   {importStatus && (<p className={`mt-2 text-xs text-center p-2 rounded ${ showImportSuccess ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200' : 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200' }`}>{importStatus}</p>)}
                </div>
                

               <div className="space-y-1">
                  <button
                    onClick={() => setShowSelfHostingSync(!showSelfHostingSync)}
                    className="flex items-center justify-between w-full px-3 py-1.5 text-xs text-gray-500 dark:text-gray-400 uppercase hover:bg-gray-100 dark:hover:bg-gray-700/50 rounded-lg transition-colors focus:outline-none"
                  >
                    <span className="font-semibold tracking-wider flex items-center gap-2">
                      {t('sidebar_self_hosting_sync')}
                      {(customCloudEndpoint || customCloudKey) && (
                        <span className="flex items-center justify-center w-2 h-2 rounded-full bg-red-500" title={t('sidebar_selfhost_active')} />
                      )}
                    </span>
                    <ChevronDown size={14} className={`transform transition-transform duration-200 ${showSelfHostingSync ? 'rotate-180' : ''}`} />
                  </button>
                  <div className={`grid transition-[grid-template-rows] duration-200 ease-in-out ${showSelfHostingSync ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <div className="overflow-hidden">
                      <div className="bg-white dark:bg-gray-800 rounded-xl p-3 space-y-3 mt-1">
                        <div>
                          <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">{t('sidebar_custom_endpoint_url')}</label>
                          <input type="text" value={customCloudEndpoint} onChange={e => setCustomCloudEndpoint(e.target.value)} placeholder={SETUP_CONFIG.cloudSync?.defaultEndpoint || "https://..."} className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white outline-none focus:border-blue-500" />
                        </div>
                        <div>
                          <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">{t('sidebar_custom_secret_key')}</label>
                          <input type="password" value={customCloudKey} onChange={e => setCustomCloudKey(e.target.value)} placeholder={t('sidebar_min_8_chars')} className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white outline-none focus:border-blue-500" />
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-center gap-2">
                            <Button onClick={handleSaveCustomCloudSettings} className="py-1.5 px-4 text-xs font-semibold">{t('sidebar_save_button')}</Button>
                            {(customCloudEndpoint || customCloudKey) && (
                              <Button variant="outline" onClick={handleResetCustomCloudSettings} className="py-1.5 px-4 text-xs font-semibold">{t('sidebar_selfhost_reset')}</Button>
                            )}
                          </div>
                          {showCustomCloudSaveSuccess && <span className="text-xs font-medium text-green-600 dark:text-green-400">{t('sidebar_saved_successfully')}</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

            {hasProKey && (
            <div className="space-y-1">
             <p className="px-3 text-xs text-gray-500 dark:text-gray-400 uppercase">{t('cloud_settings_title')}</p>
             <div className="bg-white dark:bg-gray-800 rounded-xl">
              {cloudSyncActive ? (
               <button
                onClick={() => { deactivateCloudSync(); setCloudSyncActive(false); }}
                className="flex items-center justify-between w-full p-3 text-sm text-orange-600 dark:text-orange-400 hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-t-xl"
               >
                <div className="flex items-center gap-3">
                 <CloudOff size={20} className="text-orange-500 dark:text-orange-400" />
                 <span>{t('cloud_stop_syncing')}</span>
                </div>
                <ChevronRight size={16} className="text-orange-400" />
               </button>
              ) : (
               <button
                onClick={() => { setShowSettings(false); setShowCloudSyncOverlay(true); }}
                className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-t-xl"
               >
                <div className="flex items-center gap-3">
                 <Cloud size={20} className="text-gray-500 dark:text-gray-400" />
                 <span>{t('cloud_not_synced')}</span>
                </div>
                <ChevronRight size={16} className="text-gray-400" />
               </button>
              )}
              <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
              <button
               onClick={() => { setShowSettings(false); setShowDeleteCloudOverlay(true); }}
               className="flex items-center justify-between w-full p-3 text-sm text-red-600 dark:text-red-400 hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl"
              >
               <div className="flex items-center gap-3">
                <Trash2 size={20} className="text-red-500 dark:text-red-400" />
                <span>{t('cloud_delete_button')}</span>
               </div>
               <ChevronRight size={16} className="text-red-400" />
              </button>
             </div>
            </div>
            )}

            <div className="space-y-1">
             <p className="px-3 text-xs text-gray-500 dark:text-gray-400 uppercase">{t('settings_account_title')}</p>
             <div className="bg-white dark:bg-gray-800 rounded-xl">
              <button
               onClick={hasProKey ? () => { setShowSettings(false); onShowProOverlay(); } : () => { setShowSettings(false); window.dispatchEvent(new CustomEvent('showProOverlay', { detail: { login: true } })); }}
               className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-xl"
              >
               <div className="flex items-center gap-3">
                <UserRound size={20} className="text-gray-500 dark:text-gray-400" />
                <span>{hasProKey ? t('settings_account_manage') : t('settings_account_login')}</span>
               </div>
               <ChevronRight size={16} className="text-gray-400" />
              </button>
             </div>
            </div>

            <div className="space-y-1">
             <p className="px-3 text-xs text-gray-500 dark:text-gray-400 uppercase">{t('sidebar_device_data')}</p>
             <div className="bg-white dark:bg-gray-800 rounded-xl">
              <button
               onClick={() => { if (!hasProKey && !cloudSyncActive) setShowDeleteDeviceDataConfirm(true); }}
               disabled={hasProKey || cloudSyncActive}
               className={`flex items-center justify-between w-full p-3 text-sm hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-xl ${
                hasProKey || cloudSyncActive
                 ? 'text-gray-400 dark:text-gray-500 opacity-60 cursor-not-allowed'
                 : 'text-red-600 dark:text-red-400'
               }`}
              >
               <div className="flex items-center gap-3">
                <Trash2 size={20} className={hasProKey || cloudSyncActive ? 'text-gray-400 dark:text-gray-500' : 'text-red-500 dark:text-red-400'} />
                <div className="flex flex-col items-start">
                 <span>{t('sidebar_delete_all_data')}</span>
                 {(hasProKey || cloudSyncActive) && (
                  <span className="text-xs text-gray-400 dark:text-gray-500 font-normal">{t('sidebar_must_be_logged_out')}</span>  
                 )}
                </div>
               </div>
               {!(hasProKey || cloudSyncActive) && <ChevronRight size={16} className="text-red-400" />}
              </button>
             </div>
            </div>

                <div className="space-y-1">
                  <p className="px-3 text-xs text-gray-500 dark:text-gray-400 uppercase">{t('settings_support')}</p>
                  <div className="bg-white dark:bg-gray-800 rounded-xl">
                    {isNativeApp && (
                    <>
                      <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                      <button onClick={() => setShowDeleteAccountConfirm(true)} className="flex items-center justify-between w-full p-3 text-sm text-red-600 dark:text-red-400 hover:bg-gray-100/50 dark:hover:bg-gray-700/50">
                        <div className="flex items-center gap-3">
                          <Trash2 size={20} className="text-red-500 dark:text-red-400" />
                          <span>{t('delete_account')}</span>
                        </div>
                        <ChevronRight size={16} className="text-red-400" />
                      </button>
                    </>
                    )}
                    {!isNativeFoss && (<>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12 first:hidden" />
                    <button
                      onClick={async () => {
                        try {
                          setIsRestoringPurchase(true);
                          const result = await restorePurchases();
                           alert(t('purchase_restore_success'));
                          if (result.success && result.customerInfo) {
                            const appUserID = result.customerInfo.originalAppUserId;

                            if (appUserID) {
                              setShowRestoreSuccess(true);

                              await new Promise(resolve => setTimeout(resolve, 2000));

                              const checkSubscriberResponse = await fetch('https://www.xprivo.com/auth/checknewsubscriber', {
                                method: 'POST',
                                headers: {
                                  'Content-Type': 'application/json'
                                },
                                body: JSON.stringify({ subscriber_id: appUserID })
                              });

                              if (checkSubscriberResponse.ok) {
                                const checkSubscriberData = await checkSubscriberResponse.json();
                                const proKey = checkSubscriberData.pro_key;

                                if (proKey) {
                                  await capacitorStorage.setItem('pro_key', proKey);
                                  localStorage.setItem('pro_key', proKey);
                                  window.dispatchEvent(new Event('storage'));
                                }
                              }

                              setTimeout(() => {
                                setShowRestoreSuccess(false);
                                setIsRestoringPurchase(false);
                              }, 2000);
                            }
                          } else {
                            setIsRestoringPurchase(false);
                          }
                        } catch (error) {
                          console.error('Restore purchases error:', error);
                          setIsRestoringPurchase(false);
                        }
                      }}
                      className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50"
                    >
                      <div className="flex items-center gap-3">
                        <RotateCw size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('settings_restore')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </button>
                    </>)}
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                    <button onClick={() => setShowSupportOverlay(true)} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50">
                      <div className="flex items-center gap-3">
                        <Mail size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('settings_contact')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </button>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                    <a href={faqUrl} onClick={(e) => handleLinkClick(e, faqUrl)} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl">
                      <div className="flex items-center gap-3">
                        <HelpCircle size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('settings_faq')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </a>

                    { SETUP_CONFIG.enterprise_button && (
                      <>
                              <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                              <a href={enterpriseUrl} onClick={(e) => handleLinkClick(e, enterpriseUrl)} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl">
                                <div className="flex items-center gap-3">
                                  <UsersRound size={20} className="text-gray-500 dark:text-gray-400" />
                                  <span>{t('for_enterprise')} <small>Teams</small></span>
                                </div>
                                <ChevronRight size={16} className="text-gray-400" />
                              </a>
                      </>
                    )}

                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                      <a href={apiUrl} onClick={(e) => handleLinkClick(e, apiUrl)} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl">
                        <div className="flex items-center gap-3">
                          <Unplug size={20} className="text-gray-500 dark:text-gray-400" />
                          <span>API</span>
                        </div>
                        <ChevronRight size={16} className="text-gray-400" />
                      </a>

                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                      <a href={aboutUrl} onClick={(e) => handleLinkClick(e, aboutUrl)} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl">
                        <div className="flex items-center gap-3">
                          <ArrowUpRight size={20} className="text-gray-500 dark:text-gray-400" />
                          <span>{t('general_about')}</span>
                        </div>
                        <ChevronRight size={16} className="text-gray-400" />
                      </a>

                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                    <a href={blogUrl} onClick={(e) => handleLinkClick(e, blogUrl)} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl">
                      <div className="flex items-center gap-3">
                        <Newspaper size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('sidebar_blog')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </a>

                    {isIOS && (
                    <>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                    <button onClick={() => setShowRateOverlay(true)} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50">
                      <div className="flex items-center gap-3">
                        <Star size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('sidebar_review_prompt')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </button>
                    </>
                   )}
                  </div>
                </div>
                
                <div className="space-y-1">
                  <p className="px-3 text-xs text-gray-500 dark:text-gray-400 uppercase">{t('settings_about')}</p>
                  <div className="bg-white dark:bg-gray-800 rounded-xl">
                    <a href={missionUrl} onClick={(e) => handleLinkClick(e, missionUrl)} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-t-xl">
                      <div className="flex items-center gap-3">
                        <Globe size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('footer_ourMission')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </a>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                    <a href={githubUrl} onClick={(e) => handleLinkClick(e, githubUrl)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50">
                      <div className="flex items-center gap-3">
                        <Github size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('footer_openSource')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </a>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                    <a href={sponsorUrl} onClick={(e) => handleLinkClick(e, sponsorUrl)} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50">
                      <div className="flex items-center gap-3">
                        <Heart size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('footer_sponsor')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </a>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                    <a href={privacyPolicyUrl} onClick={(e) => handleLinkClick(e, privacyPolicyUrl)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50">
                      <div className="flex items-center gap-3">
                        <FileText size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('common_privacyPolicy')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </a>
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                    <a href={termsOfServiceUrl} onClick={(e) => handleLinkClick(e, termsOfServiceUrl)} target="_blank" rel="noopener noreferrer" className={`flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 ${language !== 'de' && 'rounded-b-xl'}`}>
                      <div className="flex items-center gap-3">
                        <FileText size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('common_termsOfService')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </a>
                    {language === 'de' && (
                      <>
                        <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                        <a href={impressumUrl} onClick={(e) => handleLinkClick(e, impressumUrl)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl">
                          <div className="flex items-center gap-3">
                            <FileText size={20} className="text-gray-500 dark:text-gray-400" />
                            <span>{t('footer_imprint')}</span>
                          </div>
                          <ChevronRight size={16} className="text-gray-400" />
                        </a>
                      </>
                    )}
                    <div className="h-px bg-gray-200 dark:bg-gray-700/50 ml-12" />
                    <button onClick={() => setShowCreditsOverlay(true)} className="flex items-center justify-between w-full p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-100/50 dark:hover:bg-gray-700/50 rounded-b-xl">
                      <div className="flex items-center gap-3">
                        <FileText size={20} className="text-gray-500 dark:text-gray-400" />
                        <span>{t('sidebar_sources')}</span>
                      </div>
                      <ChevronRight size={16} className="text-gray-400" />
                    </button>
                  </div>
                  <div className="text-center mt-4 px-3">
                    <span className="text-xs text-gray-400">AGPL-3.0 - {SETUP_CONFIG.appVersion}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )
      )}

      {showSupportOverlay && (
        <div className="fixed inset-0 bg-black bg-opacity-60 z-[60] flex items-center justify-center p-4" onClick={() => setShowSupportOverlay(false)}>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl max-w-[800px] p-6 text-center space-y-4 animate-slide-in-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-center">
              <div className="h-12 w-12 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center">
                <Mail className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{t('settings_contact')}</h3>
            <p className="text-sm text-gray-600 dark:text-gray-300">
             {t('settings_contact_text')} {t('sidebar_contact_anonymously')} <a href={`mailto:${SETUP_CONFIG.contactEmail || 'froen@xprivo.com'}`} className="block text-sm font-medium text-blue-500 hover:underline">
              {SETUP_CONFIG.contactEmail || 'froen@xprivo.com'}
            </a>
            </p>

            <a href={feedbackUrl} onClick={(e) => handleLinkClick(e, feedbackUrl)} className="block text-sm font-medium text-blue-500 hover:underline">
            https://www.xprivo.com/feedback/
                    </a>
            
            <Button onClick={() => setShowSupportOverlay(false)} className="mt-4 w-full">
              {t('modal_done')}
            </Button>
          </div>
        </div>
      )}

      <AISettingsModal isOpen={showAISettings} onClose={() => setShowAISettings(false)} />
      <InviteFriendsOverlay isOpen={showInviteFriends} onClose={() => setShowInviteFriends(false)} />

      {showCreditsOverlay && (
        <div className="fixed inset-0 bg-black bg-opacity-60 z-[60] flex items-center justify-center p-4 sm:p-6" 
          style={{
            paddingTop: 'env(safe-area-inset-top)',
            paddingBottom: 'env(safe-area-inset-bottom)',
            paddingLeft: 'env(safe-area-inset-left)',
            paddingRight: 'env(safe-area-inset-right)'
          }}
          onClick={() => setShowCreditsOverlay(false)}
        >
          <div 
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl max-w-[800px] flex flex-col overflow-hidden animate-slide-in-up max-h-[85dvh] sm:max-h-[90dvh]" 
            style={{ 
              maxHeight: 'calc(100dvh - 3rem)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-shrink-0 p-6 pb-4">
              <div className="flex justify-center">
                <div className="h-12 w-12 rounded-full bg-purple-100 dark:bg-purple-900/50 flex items-center justify-center">
                  <Award className="h-6 w-6 text-purple-600 dark:text-purple-400" />
                </div>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white text-center mt-4">{t('sidebar_os_credits')}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-300 text-center mt-2">
                {t('sidebar_os_credits_desc')}
              </p>
            </div>
            
            <div className="flex-1 overflow-y-auto px-6">
              <div className="space-y-3 text-left">
                <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">React & React-DOM (v18.3.1) - MIT License</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">Copyright © Meta Platforms, Inc.</p>
                </div>
                <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">PDF.js (v5.4) - Apache-2.0</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">Copyright © Mozilla Foundation</p>
                </div>
                <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">Exceljs (v4.4.0) - MIT License</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">Spreadsheet data toolkit - Guyon Roche</p>
                </div>
                <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">Mammoth (v1.6.0) - BSD-2-Clause</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">Convert .docx to HTML</p>
                </div>
                <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">Lucide React (v0.344.0) - ISC License</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">Beautiful icon toolkit</p>
                </div>
                <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">localForage (v1.10.0) - Apache-2.0</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">Copyright © Mozilla Contributors</p>
                </div>
                <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">heic2any (v0.0.4) - MIT License</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">HEIC/HEIF image conversion</p>
                </div>
                <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">react-markdown (v10.1.0) - MIT License</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">Markdown rendering for React</p>
                </div>
                <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">remark-gfm (v4.0.1) - MIT License</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">GitHub Flavored Markdown support</p>
                </div>
                <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">Capacitor (v7.x) - MIT License</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">Copyright © Ionic - Cross-platform runtime</p>
                </div>
              </div>
            </div>
            
            <div className="flex-shrink-0 p-6 pt-4 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
              <Button onClick={() => setShowCreditsOverlay(false)} className="w-full">
                {t('modal_done')}
              </Button>
            </div>
          </div>
        </div>
      )}
      
      {showRateOverlay && (
       <div className="fixed inset-0 bg-black bg-opacity-60 z-[60] flex items-center justify-center p-4" onClick={() => setShowRateOverlay(false)}>
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl max-w-[800px] p-6 text-center space-y-4 animate-slide-in-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-center">
              <div className="h-12 w-12 rounded-full bg-yellow-100 dark:bg-yellow-900/50 flex items-center justify-center">
                <Star className="h-6 w-6 text-yellow-600 dark:text-yellow-400" />
              </div>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{t('sidebar_difference')}</h3>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {t('sidebar_difference_text')}
            </p>
            <p className="text-sm text-gray-600 dark:text-gray-300 items-center pb-2">{t('sidebar_review')}:</p>
            <a
              href="itms-apps://itunes.apple.com/app/id6753941516?action=write-review" 
              target="_blank"
              rel="noopener noreferrer"
              className="items-center gap-2 px-6 py-3 text-blue font-medium break-words hyphens-auto"
            >
              https://apps.apple.com/us/app/xprivo-private-ai-chat/id6753941516
            </a>
            <Button onClick={() => setShowRateOverlay(false)} variant="outline" className="mt-4 w-full">
              {t('modal_done')}
            </Button>
          </div>
        </div>
      )}
      <ExpertsListView
        isOpen={showExpertsListView}
        onClose={handleCloseExpertsListView}
        experts={experts}
        onChatWithExpert={handleChatWithExpert}
        onEditExpert={handleEditExpert}
        onCreateExpert={handleCreateExpert}
        onDeleteExperts={(ids) => {
          const remaining = experts.filter(e => !ids.includes(e.id));
          onUpdateExperts(remaining);
        }}
        showContinueWithoutExpert={isExpertsFromConsent}
        onOpenTeamExperts={teamShareStatus?.available ? () => setShowTeamExperts(true) : undefined}
      />

      <TeamExpertsView
        isOpen={showTeamExperts}
        onClose={() => setShowTeamExperts(false)}
        experts={experts}
        onUpdateExperts={onUpdateExperts}
        onChatWithExpert={handleChatWithExpert}
        onEditExpert={(e) => { setPresetTeamGroup(undefined); handleEditExpert(e); }}
        onCreateInGroup={handleCreateTeamExpert}
        onLimitReached={() => setShowExpertLimitOverlay(true)}
      />

      <ExpertEditModal
        isOpen={showExpertEdit}
        onClose={() => setShowExpertEdit(false)}
        expert={editingExpert}
        onSave={handleSaveExpert}
        onCreate={handleCreateExpertSave}
        onDelete={onDeleteExpert}
        isCreating={!editingExpert}
        presetTeamGroup={presetTeamGroup}
      />

      <ExpertLimitOverlay
        isOpen={showExpertLimitOverlay}
        onClose={() => setShowExpertLimitOverlay(false)}
      />

      <ToneSelectionOverlay
        isOpen={showToneSelectionOverlay}
        onClose={() => setShowToneSelectionOverlay(false)}
        selectedToneId={selectedToneId || undefined}
        onSelectTone={async (toneId) => {
          await saveTonePreference(toneId);
          setSelectedToneId(toneId);
          window.dispatchEvent(new Event('tonePreferenceChanged'));
        }}
        showContinueButton={true}
        isFirstTimeSetup={false}
      />

      <SearchAllChatsOverlay
        isOpen={showSearchAllOverlay}
        onClose={() => setShowSearchAllOverlay(false)}
        chats={chats}
        onSelectChat={onSelectChat}
      />
 
      {showCloudSyncOverlay && (
        <CloudSyncOverlay
          onClose={() => setShowCloudSyncOverlay(false)}
          onActivated={() => setCloudSyncActive(true)}
        />
      )}

      {showDeleteCloudOverlay && (
        <DeleteCloudDataOverlay
          onClose={() => setShowDeleteCloudOverlay(false)}
          onDeleted={() => setCloudSyncActive(false)}
        />
      )}

      <StorageView
        isOpen={showStorageView}
        initialView={storageInitialView}
        onClose={() => { setShowStorageView(false); setStorageInitialView(null); }}
        onChatWithFile={(file) => {
          setShowStorageView(false);
          onNewChat();
          setTimeout(() => {
            if (file.type === 'image') {
              window.dispatchEvent(new CustomEvent('storageFileToChat', { detail: { file, asImage: true } }));
            } else {
              window.dispatchEvent(new CustomEvent('storageFileToChat', { detail: { file, asImage: false } }));
            }
          }, 300);
        }}
      />

      {showLaunchScreenOverlay && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowLaunchScreenOverlay(false)} />
          <div className="relative w-[calc(100%-20px)] max-w-[500px] bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-h-[70vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-center gap-2">
                <Smartphone size={16} className="text-gray-500 dark:text-gray-400 flex-shrink-0" />
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{t('sidebar_app_launch_screen_desc')}</h3>
              </div>
              <button
                onClick={() => setShowLaunchScreenOverlay(false)}
                className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors flex-shrink-0"
              >
                <X size={16} className="flex-shrink-0" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-0.5">
              <button
                onClick={async () => {
                  setLaunchScreen('chat');
                  await storage.settings.set('launchScreen', 'chat');
                  setShowLaunchScreenOverlay(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-colors ${
                  launchScreen === 'chat'
                    ? 'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white font-medium'
                    : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                }`}
              >
                <span className="flex-1 text-left">{t('sidebar_chat')}</span>
                {launchScreen === 'chat' && <Check size={16} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />}
              </button>
              <button
                onClick={async () => {
                  setLaunchScreen('search');
                  await storage.settings.set('launchScreen', 'search');
                  setShowLaunchScreenOverlay(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-colors ${
                  launchScreen === 'search'
                    ? 'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white font-medium'
                    : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                }`}
              >
                <span className="flex-1 text-left">{t('sidebar_search_engine')}</span>
                {launchScreen === 'search' && <Check size={16} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />}
              </button>
            </div>
          </div>
        </div>
      )}
      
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
      {showLocation && <LocationOverlay onClose={() => setShowLocation(false)} />}
      {showMemory && <MemoryOverlay hasPro={hasProKey} onClose={() => setShowMemory(false)} onUpgrade={() => { setShowSettings(false); onShowProOverlay(); }} />}
        </>
  );
}