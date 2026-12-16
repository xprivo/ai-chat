import React, { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { Send, Paperclip, Loader2, X, Sparkles, Globe, Globe as GlobeOff, ChevronUp, Check, ArrowUp, Image, Zap, ArrowBigUpDash, Cpu, Sparkle, Brain, Plus, Settings2, HardDrive, Mic, ShieldCheck, Volume2, Link, Fullscreen, Quote, Leaf, Lock, Info, AlertTriangle } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { AudioReference } from '../../types';
import { useAISettings, useReadingScale } from '../../hooks/useLocalStorage';
import { ApiDashboardView } from '../API/ApiDashboardView';
import { fetchProModels, fetchInfoBoxConfig, fetchFreeLimits, NO_FREE_LIMITS, FreeLimits } from '../../utils/proModels';
import { extractContextUrls, URL_CONTEXT_MAX } from '../../utils/urlContext';
import { UrlContextOverlay } from './UrlContextOverlay';
import { resolvePrivateModel } from '../../utils/privatemodeClient';
import { StrictModeSwitchOverlay } from './StrictModeSwitchOverlay';
import { resolveChatModelInfo } from '../../utils/chatModel';

const strictModeAcked = new Set<string>();
let strictModeIgnoreAlways = false;
import { FileReference, ImageReference, AISettings } from '../../types';
import { Modal } from '../UI/Modal';
import { Portal } from '../UI/Portal';
import { ModelSelector } from './ModelSelector';
import { useTeamPolicy } from '../../utils/teamPolicy';
import { UserLockIcon } from '../UI/UserLockIcon';
import { getTranscriptionModel, transcribePrivateAudio, PrivateTranscriptionError } from '../../utils/privatemodeClient';
import { storage } from '../../utils/storage';
import { getChatDefaults, requestTypeForDefault, NEW_CHAT_DEFAULTS_ENABLED } from '../../utils/chatDefaults';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { Capacitor } from '@capacitor/core';
import { AIConsentOverlay, useAIConsent } from '../UI/AIConsentOverlay';
import { StoragePicker } from '../Storage/StoragePicker';
import { StorageFile, extractTextFromStorageFile, getFileAsDataUrl } from '../../utils/userStorage';
import { Chat } from '../../types';
import { apiUserStorage, checkApiUser } from '../../utils/apiUserStorage';
import { SETUP_CONFIG } from '../../config/setup';

import { setPendingDroppedFile } from '../../utils/pendingFileStore';
import { compressImageDataUrl, isCompressEnabled } from '../../utils/imageCompress';

const fileProcessorImport = () => import('../FileUpload/FileProcessor').then(module => ({ default: module.FileProcessor }));
const photoUploadImport = () => import('../FileUpload/PhotoUpload').then(module => ({ default: module.PhotoUpload }));
const LazyFileProcessor = lazy(fileProcessorImport);
const LazyPhotoUpload = lazy(photoUploadImport);

const preloadComponents = () => {
  fileProcessorImport();
  photoUploadImport();
};

interface ChatInputProps {
  onSendMessage: (content: string, files: FileReference[], images: ImageReference[], audio: AudioReference | null, model: string, requestType: string) => void;
  isLoading: boolean;
  availableFiles: Record<string, FileReference>;
  availableImages: Record<string, ImageReference>;
  chatId: string;
  chat?: Chat;
  onUpdateChat?: (chat: Chat) => void;
  onFileProcessed: (file: FileReference) => void;
  onImageProcessed: (image: ImageReference) => void;
  isEmpty?: boolean;

  onStopStreaming: () => void; 
  isCancellable: boolean; 
  sendDisabled?: boolean;
}
type RequestType = 'off' | 'auto' | 'normal' | 'deep';

export function ChatInput({ 
  onSendMessage, 
  isLoading, 
  availableFiles, 
  availableImages,
  chatId,
  chat,
  onUpdateChat,  
  onFileProcessed,
  onImageProcessed,
  isEmpty,
  onStopStreaming, 
  isCancellable, 
  sendDisabled = false,
}: ChatInputProps) {
  const { t } = useTranslation();
  const { aiSettings, saveAISettings } = useAISettings();
  const { readingScale } = useReadingScale();
  const [message, setMessage] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<FileReference[]>([]);
  const [selectedImages, setSelectedImages] = useState<ImageReference[]>([]);
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [showFileProcessor, setShowFileProcessor] = useState(false);
  const [showPhotoUpload, setShowPhotoUpload] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestionFilter, setSuggestionFilter] = useState('');
  const [cursorPosition, setCursorPosition] = useState(0);
 const [showModelDropup, setShowModelDropup] = useState(false);
 const teamPolicy = useTeamPolicy();
 const teamE2eeOnly = teamPolicy.e2eeOnly;
 const isEuLocked = (meta: any) => teamPolicy.euOnly && meta?.is_eu_sovereign === false;

 const visibleEndpoints = (() => {
   if (!teamE2eeOnly) return aiSettings.endpoints;
   const priv = aiSettings.endpoints
     .map(ep => ({ ...ep, models: ep.models.filter(m => (ep.modelMetadata?.[m] as any)?.is_private_mode === true && (ep.modelMetadata?.[m] as any)?.provider !== 'xp_e2ee' && !(ep.modelMetadata?.[m] as any)?.model_type) }))
     .filter(ep => ep.models.length > 0);
   return priv.length > 0 ? priv : aiSettings.endpoints;
 })();
 const isNonSovereignNormal = (ep: any, m: string) => {
   const meta = ep.modelMetadata?.[m.replace(/-pii$/, '').replace(/-stt$/, '')] ?? ep.modelMetadata?.[m];
   return meta?.is_eu_sovereign === false && meta?.is_private_mode !== true && !meta?.model_type;
 };
 const nonSovereignModels = visibleEndpoints.flatMap(ep =>
   Array.from(new Set(ep.models)).filter(m => isNonSovereignNormal(ep, m as string)).map(m => ({ endpoint: ep, model: m as string }))
 );
 const webLocked = !teamPolicy.webSearch;
 const deepLocked = webLocked || !teamPolicy.deepSearch;
  const [showRequestTypeDropup, setShowRequestTypeDropup] = useState(false);
  const [showRegularSearchModal, setShowRegularSearchModal] = useState(false);
  const [showUpgradeOverlay, setShowUpgradeOverlay] = useState(false);
  const [upgradeForPrivate, setUpgradeForPrivate] = useState(false);
  const [upgradeForAudio, setUpgradeForAudio] = useState(false);
  const [strictWarning, setStrictWarning] = useState<null | { kind: 'switch'; model: string } | { kind: 'send' }>(null);
  const [showExclusiveOverlay, setShowExclusiveOverlay] = useState(false);
  const [showNonSovereignInfo, setShowNonSovereignInfo] = useState(false);
  const [exclusiveKind, setExclusiveKind] = useState<'lax' | 'pro' | 'deep' | 'pii'>('lax');
  const [showStoragePicker, setShowStoragePicker] = useState(false);
  const [isExtractingStorageFile, setIsExtractingStorageFile] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [hasProKey, setHasProKey] = useState(false);

  const [requestType, setRequestType] = useState<RequestType>('auto');

  const {
    showConsentOverlay,
    requestConsent,
    handleAccept: handleConsentAccept,
    handleDecline: handleConsentDecline,
  } = useAIConsent();

  const [safeWebSearchActive, setSafeWebSearchActive] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showApiSearchModal, setShowApiSearchModal] = useState(false);
  const [apiSearchTier, setApiSearchTier] = useState('off');
  const [includeCitation, setIncludeCitation] = useState(false);
  const citationDefaultRef = useRef(true);
  const newChatRef = useRef(false);
  newChatRef.current = !!chat && chat.messages.length === 0;
  useEffect(() => {
    if (!NEW_CHAT_DEFAULTS_ENABLED) return;
    const load = () => { getChatDefaults().then((d) => { citationDefaultRef.current = d.citations; }); };
    load();
    window.addEventListener('chatDefaultsChanged', load);
    return () => window.removeEventListener('chatDefaultsChanged', load);
  }, []);
  const applyNewChatDefaults = async () => {
    const d = await getChatDefaults();
    citationDefaultRef.current = d.citations;
    const rt = requestTypeForDefault(d.web);
    const on = rt !== 'off';
    setRequestType(rt as RequestType);
    storage.settings.set('requestType', rt);
    setSafeWebSearchActive(on);
    storage.settings.set('safeWebSearchActive', String(on));
    setIncludeCitation(on && d.citations);
  };
  const [showReasoningModal, setShowReasoningModal] = useState(false);
  const [reasoningTier, setReasoningTier] = useState('off');
  const [isRecording, setIsRecording] = useState(false);
  const [selectedAudio, setSelectedAudio] = useState<{data: string, format: string, durationSecs: number} | null>(null);
  const [urlChips, setUrlChips] = useState<string[]>([]);
  const [dismissedUrls, setDismissedUrls] = useState<string[]>([]);
  const [freeLimits, setFreeLimits] = useState<FreeLimits>(NO_FREE_LIMITS);
  const hasProKeyRef = useRef(false);
  const freeLimitsRef = useRef<FreeLimits>(NO_FREE_LIMITS);
  const showFreeLimitOverlayRef = useRef<(kind: 'message' | 'context' | 'document') => void>(() => {});
  const [urlPrompt, setUrlPrompt] = useState<string[] | null>(null);
  const askedUrlsRef = useRef<Set<string>>(new Set());
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingSecondsRef = useRef(0);
  const [transcription, setTranscription] = useState<{ model: import('../../utils/privatemodeClient').PrivateModelInfo; maxSeconds: number } | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const maxRecordingSecsRef = useRef(90);
  const [webToggleLabel, setWebToggleLabel] = useState<'web_on' | 'web_off' | null>(null);
  const webToggleLabelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendAfterStopRef = useRef(false);

const isTierLocked = (tier: RequestType) => (tier === 'deep' ? deepLocked : tier !== 'off' && webLocked);

  useEffect(() => {
    if (!isTierLocked(requestType)) return;
    const fallback: RequestType = webLocked ? 'off' : 'normal';
    setRequestType(fallback);
    storage.settings.set('requestType', fallback);
    if (fallback === 'off') { setIncludeCitation(false); setSafeWebSearchActive(false); }
  }, [webLocked, deepLocked, requestType]);

  const reasoningLevelLabel = (tier: string) => {
    const key = `reasoning_level_${tier}`;
    const label = t(key as any);
    return label && label !== key ? label : tier;
  };

const handleRegularSearchChange = (tier: RequestType) => {
    if (isTierLocked(tier)) return;
    if (tier === 'deep' && !hasProKey) {
      setExclusiveKind('deep');
      setShowExclusiveOverlay(true);
      setShowRegularSearchModal(false);
      return;
    }
    setRequestType(tier);
    storage.settings.set('requestType', tier);
    setIncludeCitation(tier !== 'off' && citationDefaultRef.current);
    
    const isSearchActive = tier !== 'off';
    setSafeWebSearchActive(isSearchActive);
    storage.settings.set('safeWebSearchActive', isSearchActive.toString());

    setShowRegularSearchModal(false);
  };

  const [isTogglingApiMode, setIsTogglingApiMode] = useState(false);
  const [apiModeError, setApiModeError] = useState('');
  const [showApiDashboard, setShowApiDashboard] = useState(false);
  const [piiMode, setPiiMode] = useState(false);
  const [isTogglingPiiMode, setIsTogglingPiiMode] = useState(false);
  const [outputFullRedactedText, setOutputFullRedactedText] = useState(false);
  const [audioMode, setAudioMode] = useState(false);
  const [isTogglingAudioMode, setIsTogglingAudioMode] = useState(false);

  const handleTogglePiiMode = async () => {
    if (!isApiModel) {
      if (!hasProKey) {
        setExclusiveKind('pii');
        setShowExclusiveOverlay(true);
        setShowModelDropup(false);
        return;
      }
      setPiiMode(prev => !prev);
      return;
    }
    const apiEndpoint = aiSettings.endpoints.find(ep => ep.url === 'https://api.xprivo.com/v1/chat/completions');
    if (!apiEndpoint) return;

    if (!piiMode) {
      const piiModels = apiEndpoint.models.map(m => m.endsWith('-pii') ? m : `${m}-pii`);
      const currentIsApi = apiEndpoint.models.includes(aiSettings.selectedModel);
      const newSelected = currentIsApi
        ? (aiSettings.selectedModel.endsWith('-pii') ? aiSettings.selectedModel : `${aiSettings.selectedModel}-pii`)
        : aiSettings.selectedModel;
      const updatedEndpoints = aiSettings.endpoints.map(ep =>
        ep.url === 'https://api.xprivo.com/v1/chat/completions'
          ? { ...ep, models: piiModels }
          : ep
      );
      saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: newSelected });
      setPiiMode(true);
    } else {
      setIsTogglingPiiMode(true);
      try {
        const userId = await apiUserStorage.getUserId();
        if (userId) {
          const result = await checkApiUser(userId);
          if (result.success && result.exists && result.data) {
            const { models } = result.data;
            const cleanModels = models.map((m: any) => m.model_identifier);
            const metadata: Record<string, any> = {};
            models.forEach((m: any) => {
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
                },
                transcribeOnly: ['whisper-3-large', 'whisper-3-large-turbo', 'voxtral', 'voxtral-turbo', 'stt-spec-model'].includes(m.model_identifier)
              };
            });
            const updatedEndpoints = aiSettings.endpoints.map(ep =>
              ep.url === 'https://api.xprivo.com/v1/chat/completions'
                ? { ...ep, models: cleanModels, modelMetadata: { ...(ep.modelMetadata || {}), ...metadata } }
                : ep
            );
            const cleanSelected = aiSettings.selectedModel.replace(/-pii$/, '');
            const finalSelected = cleanModels.includes(cleanSelected) ? cleanSelected : (cleanModels[0] || aiSettings.selectedModel);
            saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: finalSelected });
          } else {
            const cleanModels = apiEndpoint.models.map(m => m.replace(/-pii$/, ''));
            const updatedEndpoints = aiSettings.endpoints.map(ep =>
              ep.url === 'https://api.xprivo.com/v1/chat/completions' ? { ...ep, models: cleanModels } : ep
            );
            const cleanSelected = aiSettings.selectedModel.replace(/-pii$/, '');
            saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: cleanSelected });
          }
        } else {
          const cleanModels = apiEndpoint.models.map(m => m.replace(/-pii$/, ''));
          const updatedEndpoints = aiSettings.endpoints.map(ep =>
            ep.url === 'https://api.xprivo.com/v1/chat/completions' ? { ...ep, models: cleanModels } : ep
          );
          const cleanSelected = aiSettings.selectedModel.replace(/-pii$/, '');
          saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: cleanSelected });
        }
      } catch {
        const cleanModels = apiEndpoint.models.map(m => m.replace(/-pii$/, ''));
        const updatedEndpoints = aiSettings.endpoints.map(ep =>
          ep.url === 'https://api.xprivo.com/v1/chat/completions' ? { ...ep, models: cleanModels } : ep
        );
        const cleanSelected = aiSettings.selectedModel.replace(/-pii$/, '');
        saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: cleanSelected });
      }
      setIsTogglingPiiMode(false);
      setPiiMode(false);
    }
  };

  const handleToggleAudioMode = async () => {
    const apiEndpoint = aiSettings.endpoints.find(ep => ep.url === 'https://api.xprivo.com/v1/chat/completions');
    if (!apiEndpoint) return;

    if (!audioMode) {
      if (piiMode) {
        const cleanModels = apiEndpoint.models.map(m => m.replace(/-pii$/, ''));
        const updatedEndpoints = aiSettings.endpoints.map(ep =>
          ep.url === 'https://api.xprivo.com/v1/chat/completions' ? { ...ep, models: cleanModels } : ep
        );
        const cleanSelected = aiSettings.selectedModel.replace(/-pii$/, '');
        saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: cleanSelected });
        setPiiMode(false);
        const cleanEndpoint = { ...apiEndpoint, models: cleanModels };
        const nonAudioModels = cleanModels.filter(m => {
          const meta = cleanEndpoint.modelMetadata?.[m];
          return !(meta?.capabilities?.audio === true || meta?.audio === true);
        });
        const sttModels = nonAudioModels.map(m => m.endsWith('-stt') ? m : `${m}-stt`);
        const endpointsWithStt = updatedEndpoints.map(ep =>
          ep.url === 'https://api.xprivo.com/v1/chat/completions' ? { ...ep, models: sttModels } : ep
        );
        const baseSelected = cleanSelected.replace(/-stt$/, '');
        const newSelected = nonAudioModels.includes(baseSelected)
          ? `${baseSelected}-stt`
          : (sttModels[0] || cleanSelected);
        saveAISettings({ ...aiSettings, endpoints: endpointsWithStt, selectedModel: newSelected });
      } else {
        const nonAudioModels = apiEndpoint.models.filter(m => {
          const meta = apiEndpoint.modelMetadata?.[m];
          return !(meta?.capabilities?.audio === true || meta?.audio === true);
        });
        const sttModels = nonAudioModels.map(m => m.endsWith('-stt') ? m : `${m}-stt`);
        const updatedEndpoints = aiSettings.endpoints.map(ep =>
          ep.url === 'https://api.xprivo.com/v1/chat/completions' ? { ...ep, models: sttModels } : ep
        );
        const baseSelected = aiSettings.selectedModel.replace(/-stt$/, '');
        const newSelected = nonAudioModels.includes(baseSelected)
          ? `${baseSelected}-stt`
          : (sttModels[0] || aiSettings.selectedModel);
        saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: newSelected });
      }
      setAudioMode(true);
    } else {
      setIsTogglingAudioMode(true);
      try {
        const userId = await apiUserStorage.getUserId();
        if (userId) {
          const result = await checkApiUser(userId);
          if (result.success && result.exists && result.data) {
            const { models } = result.data;
            const cleanModels = models.map((m: any) => m.model_identifier);
            const metadata: Record<string, any> = {};
            models.forEach((m: any) => {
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
                },
                transcribeOnly: ['whisper-3-large', 'whisper-3-large-turbo', 'voxtral', 'voxtral-turbo', 'stt-spec-model'].includes(m.model_identifier)
              };
            });
            const updatedEndpoints = aiSettings.endpoints.map(ep =>
              ep.url === 'https://api.xprivo.com/v1/chat/completions'
                ? { ...ep, models: cleanModels, modelMetadata: { ...(ep.modelMetadata || {}), ...metadata } }
                : ep
            );
            const cleanSelected = aiSettings.selectedModel.replace(/-stt$/, '');
            const finalSelected = cleanModels.includes(cleanSelected) ? cleanSelected : (cleanModels[0] || aiSettings.selectedModel);
            saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: finalSelected });
          } else {
            const cleanModels = apiEndpoint.models.map(m => m.replace(/-stt$/, ''));
            const updatedEndpoints = aiSettings.endpoints.map(ep =>
              ep.url === 'https://api.xprivo.com/v1/chat/completions' ? { ...ep, models: cleanModels } : ep
            );
            saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: aiSettings.selectedModel.replace(/-stt$/, '') });
          }
        } else {
          const cleanModels = apiEndpoint.models.map(m => m.replace(/-stt$/, ''));
          const updatedEndpoints = aiSettings.endpoints.map(ep =>
            ep.url === 'https://api.xprivo.com/v1/chat/completions' ? { ...ep, models: cleanModels } : ep
          );
          saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: aiSettings.selectedModel.replace(/-stt$/, '') });
        }
      } catch {
        const cleanModels = apiEndpoint.models.map(m => m.replace(/-stt$/, ''));
        const updatedEndpoints = aiSettings.endpoints.map(ep =>
          ep.url === 'https://api.xprivo.com/v1/chat/completions' ? { ...ep, models: cleanModels } : ep
        );
        saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: aiSettings.selectedModel.replace(/-stt$/, '') });
      }
      setIsTogglingAudioMode(false);
      setAudioMode(false);
    }
  };

  const dragCounter = useRef(0);

 useEffect(() => {
    if (!chat) return;
    let eb: any = {};
    try { eb = JSON.parse(chat.extraBody || '{}'); } catch(e) {}
    
    const isNewChat = chat.messages.length === 0;

    if (isNewChat && NEW_CHAT_DEFAULTS_ENABLED) {
      applyNewChatDefaults();
    } else if (isNewChat) {
      storage.settings.get('includeCitationPref').then(pref => {
        if (pref === 'false') {
          setIncludeCitation(false);
        } else {
          storage.settings.get('requestType').then(reqType => {
            const isRegularWebOn = (reqType || 'auto') !== 'off';
            const isApiWebOn = apiSearchTier !== 'off';
            setIncludeCitation(isRegularWebOn || isApiWebOn);
          });
        }
      });
    } else {
      const storedTier = eb.web_search || 'off';
      setApiSearchTier(storedTier);
      setReasoningTier(eb.reasoning_effort || 'off');
      setOutputFullRedactedText(eb.output_full_redacted_text === true);

      if ('include_citation' in eb) {
        setIncludeCitation(eb.include_citation === true);
      } else {
        setIncludeCitation(storedTier !== 'off');
      }
    }
  }, [chat?.id]);

  useEffect(() => {
    let alive = true;
    fetchFreeLimits().then(limits => { if (alive) setFreeLimits(limits); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!chat || chat.messages.length > 0) return;
    const apiEp = aiSettings.endpoints.find(ep => ep.url === 'https://api.xprivo.com/v1/chat/completions');
    if (!apiEp || !apiEp.models.includes(aiSettings.selectedModel)) return;
    const baseKey = aiSettings.selectedModel.replace(/-pii$/, '').replace(/-stt$/, '');
    const meta = apiEp.modelMetadata?.[baseKey];
    if (meta?.reasoning) {
      const levels: string[] = meta.reasoningLevels || [];
      setReasoningTier(levels.length > 0 ? (levels.includes('none') ? 'none' : levels[0]) : 'low');
    } else {
      setReasoningTier('off');
    }
  }, [chat?.id, aiSettings.selectedModel, aiSettings.endpoints]);

  useEffect(() => {
    if (!chat || !onUpdateChat) return;
    let eb: any = {};
    try { eb = JSON.parse(chat.extraBody || '{}'); } catch(e) {}
    let changed = false;

    if (urlChips.length > 0) {
      const prevStr = JSON.stringify(eb.url_context || []);
      if (prevStr !== JSON.stringify(urlChips)) { eb.url_context = urlChips; changed = true; }
    } else {
      if (eb.url_context) { delete eb.url_context; changed = true; }
    }

    const activeSearchTier = isApiModel ? apiSearchTier : requestType;
    if (activeSearchTier !== 'off') {
        if (eb.web_search !== activeSearchTier) { eb.web_search = activeSearchTier; changed = true; }
        if (includeCitation) {
            if (eb.include_citation !== true) { eb.include_citation = true; changed = true; }
        } else {
            if (eb.include_citation !== undefined) { delete eb.include_citation; changed = true; }
        }
    } else {
        if (eb.web_search !== undefined) { delete eb.web_search; changed = true; }
        if (eb.include_citation !== undefined) { delete eb.include_citation; changed = true; }
    }

    const isReasoning = aiSettings.endpoints.find(ep => ep.models.includes(aiSettings.selectedModel))?.modelMetadata?.[aiSettings.selectedModel.replace(/-pii$/, '').replace(/-stt$/, '')]?.reasoning === true;
    if (isReasoning && reasoningTier !== 'off') {
        if (eb.reasoning_effort !== reasoningTier) { eb.reasoning_effort = reasoningTier; changed = true; }
    } else if (!isReasoning || reasoningTier === 'off') {
        if (eb.reasoning_effort !== undefined) { delete eb.reasoning_effort; changed = true; }
    }

    const isPiiActive = piiMode || aiSettings.selectedModel.includes('pii') || aiSettings.selectedModel.includes('redact');

    if (isPiiActive) {
        if (!eb.pii_fields || eb.pii_fields.length === 0) { eb.pii_fields = ['remove PII information']; changed = true; }
        
        if (outputFullRedactedText) {
            if (eb.output_full_redacted_text !== true) { eb.output_full_redacted_text = true; changed = true; }
        } else {
            if (eb.output_full_redacted_text !== undefined) { delete eb.output_full_redacted_text; changed = true; }
        }
    } else {
        if (eb.pii_fields !== undefined) { delete eb.pii_fields; changed = true; }
        if (eb.output_full_redacted_text !== undefined) { delete eb.output_full_redacted_text; changed = true; }
    }

    if (changed) {
        onUpdateChat({ ...chat, extraBody: JSON.stringify(eb, null, 2), updatedAt: new Date() });
    }
  }, [urlChips, apiSearchTier, requestType, includeCitation, reasoningTier, piiMode, outputFullRedactedText, aiSettings.selectedModel, chat?.id]);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      setIsMobile(true);
      return;
    }
    const ua = navigator.userAgent;
    const isMobileUA = /android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(ua);
    if (isMobileUA) {
      setIsMobile(true);
    }
  }, []);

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
    const loadSettings = async () => {
      try {
        if (NEW_CHAT_DEFAULTS_ENABLED && newChatRef.current) { await applyNewChatDefaults(); return; }
        const storedRequestType = await storage.settings.get('requestType');
        if (storedRequestType) {
          setRequestType(storedRequestType as RequestType);
          if (storedRequestType !== 'off') {
            const pref = await storage.settings.get('includeCitationPref');
            if (pref !== 'false') {
              setIncludeCitation(true);
            }
          }
        }

        const storedSafeWebSearch = await storage.settings.get('safeWebSearchActive');
        if (storedSafeWebSearch) {
          setSafeWebSearchActive(storedSafeWebSearch === 'true');
        }
      } catch (error) {
        console.error('Error loading chat input settings:', error);
      }
    };

    loadSettings();
  }, []);

  useEffect(() => {
    const handleStorageFileToChat = async (e: CustomEvent) => {
      const { file, asImage } = e.detail as { file: StorageFile; asImage: boolean };
      setIsExtractingStorageFile(true);
      try {
        const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_]/g, '_');
        if (asImage) {
          const dataUrl = await getFileAsDataUrl(file.id, file.mimeType);
          if (dataUrl) {
            const finalDataUrl = await isCompressEnabled() ? await compressImageDataUrl(dataUrl, file.mimeType) : dataUrl;
            const img: ImageReference = {
              id: file.id,
              name: cleanName,
              type: 'image',
              content: finalDataUrl,
              mimeType: file.mimeType,
            };
            onImageProcessed(img);
            setMessage(prev => prev ? `${prev} @${cleanName}` : `@${cleanName} `);
          }
        } else {
          const text = await extractTextFromStorageFile(file.id, file.mimeType, file.name);
          const fileRef: FileReference = {
            id: file.id,
            name: cleanName,
            type: file.mimeType.includes('pdf') ? 'pdf' : file.mimeType.includes('excel') || file.mimeType.includes('spreadsheet') ? 'excel' : file.mimeType.includes('word') || file.mimeType.includes('document') ? 'doc' : 'csv',
            content: text,
          };
            if (!hasProKeyRef.current && freeLimitsRef.current.docMax > 0 && (text?.length || 0) > freeLimitsRef.current.docMax) {
              showFreeLimitOverlayRef.current('document');
            } else {
              onFileProcessed(fileRef);
              setMessage(prev => prev ? `${prev} @${cleanName}` : `@${cleanName} `);
            }
        }
      } catch (err) {
        if ((err as any)?.name !== 'OcrCancelled') console.error('Failed to process storage file for chat:', err);
      } finally {
        setIsExtractingStorageFile(false);
      }
    };

    window.addEventListener('storageFileToChat', handleStorageFileToChat as EventListener);
    return () => window.removeEventListener('storageFileToChat', handleStorageFileToChat as EventListener);
  }, [onFileProcessed, onImageProcessed]);

  useEffect(() => {
    const handleApiLogout = () => {
      const updatedEndpoints = aiSettings.endpoints.filter(
        ep => ep.id !== 'xprivo-api' && ep.url !== 'https://api.xprivo.com/v1/chat/completions'
      );
      const defaultModel = updatedEndpoints[0]?.models[0] || 'xprivo';
      saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: defaultModel });
    };
    window.addEventListener('xprivoApiLogout', handleApiLogout);
    return () => window.removeEventListener('xprivoApiLogout', handleApiLogout);
  }, [aiSettings, saveAISettings]);


  const selectedModelEndpoint = aiSettings.endpoints.find(endpoint =>
    endpoint.models.includes(aiSettings.selectedModel)
  );

  const isWebSearchEnabled = selectedModelEndpoint?.enableWebSearch || false;
  const isSafeWebSearchEnabled = selectedModelEndpoint?.enableSafeWebSearch || false;
  const isApiModel = selectedModelEndpoint?.url === 'https://api.xprivo.com/v1/chat/completions';

  useEffect(() => {
    if (piiMode && !isApiModel && !hasProKey) setPiiMode(false);
  }, [piiMode, isApiModel, hasProKey]);
  const metadataModelKey = aiSettings.selectedModel.replace(/-pii$/, '').replace(/-stt$/, '');
  const selectedMeta = selectedModelEndpoint?.modelMetadata?.[isApiModel ? metadataModelKey : aiSettings.selectedModel];
  const canUseWeb = selectedMeta?.can_use_web !== false;
  const privateModelInfo = !isApiModel ? resolvePrivateModel(selectedMeta) : null;
  const privateReasoningLevels: string[] = privateModelInfo?.reasoningLevels ?? [];
  useEffect(() => {
    if (!privateModelInfo) { setTranscription(null); return; }
    let alive = true;
    getTranscriptionModel().then((t) => { if (alive) setTranscription(t); }).catch(() => { if (alive) setTranscription(null); });
    return () => { alive = false; };
  }, [privateModelInfo?.finalModelName]);
  const privateAudioAvailable = !!privateModelInfo && !!transcription;
  const maxRecordingSecs = privateModelInfo ? (transcription?.maxSeconds ?? 300) : 90;
  maxRecordingSecsRef.current = maxRecordingSecs;
  const maxRecordingLabel = `${Math.floor(maxRecordingSecs / 60)}:${String(maxRecordingSecs % 60).padStart(2, '0')}`;
  const showPrivateReasoning = !!privateModelInfo && privateReasoningLevels.length > 0 && selectedMeta?.reasoning === true;

  useEffect(() => {
    if (!showPrivateReasoning || !privateModelInfo) return;
    if (!privateReasoningLevels.includes(reasoningTier)) {
      setReasoningTier(privateReasoningLevels.includes(privateModelInfo.defaultReason) ? privateModelInfo.defaultReason : privateReasoningLevels[0]);
    }
  }, [showPrivateReasoning, privateModelInfo?.finalModelName, reasoningTier, aiSettings.selectedModel]);


  const isVisionSupported = isApiModel ? (selectedModelEndpoint?.modelMetadata?.[metadataModelKey]?.capabilities?.vision === true) : true;
  const isAudioSupported = isApiModel
    ? (selectedModelEndpoint?.modelMetadata?.[metadataModelKey]?.capabilities?.audio === true || audioMode)
    : false;

  const regularModelMetadata = !isApiModel ? (selectedModelEndpoint?.modelMetadata?.[aiSettings.selectedModel]) : null;
  const isRegularAudioSupported = !isApiModel && (
    aiSettings.selectedModel === 'xprivo' ||
    regularModelMetadata?.audio === true
  );

  const handleToggleApiMode = async () => {
    if (isApiModel) {
      const updatedEndpoints = aiSettings.endpoints.filter(ep => ep.id !== 'xprivo-api' && ep.url !== 'https://api.xprivo.com/v1/chat/completions');
      const defaultModel = updatedEndpoints[0]?.models[0] || 'xprivo';
      saveAISettings({ ...aiSettings, endpoints: updatedEndpoints, selectedModel: defaultModel });
      return;
    }

    setIsTogglingApiMode(true);
    setApiModeError('');
    try {
      const userId = await apiUserStorage.getUserId();
      if (!userId) {
        setApiModeError(t('chatinput_api_no_account'));
        setIsTogglingApiMode(false);
        return;
      }
      const result = await checkApiUser(userId);
      if (!result.success || !result.exists || !result.data) {
        setApiModeError(t('chatinput_api_load_error'));
        setIsTogglingApiMode(false);
        return;
      }
      const { api_key, models } = result.data;
      const metadata: Record<string, any> = {};
      models.forEach((m: any) => {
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
          },
          transcribeOnly: ['whisper-3-large', 'whisper-3-large-turbo', 'voxtral', 'voxtral-turbo', 'stt-spec-model'].includes(m.model_identifier)
        };
      });
      const newEndpoint = {
        id: 'xprivo-api',
        name: 'xPrivo API',
        url: 'https://api.xprivo.com/v1/chat/completions',
        authorization: `Bearer ${api_key}`,
        models: models.map((m: any) => m.model_identifier),
        enableWebSearch: true,
        enableSafeWebSearch: false,
        modelMetadata: metadata
      };
      const otherEndpoints = aiSettings.endpoints.filter(ep => ep.id !== 'xprivo-api' && ep.url !== 'https://api.xprivo.com/v1/chat/completions');

      let finalOtherEndpoints = otherEndpoints;
      const proModelsData = await fetchProModels().catch(() => null);
      if (proModelsData?.extra_models) {
        const extraModelNames = Object.keys(proModelsData.extra_models);
        const proMetadata: Record<string, any> = {};
        extraModelNames.forEach(name => { proMetadata[name] = proModelsData.extra_models[name]; });
       finalOtherEndpoints = otherEndpoints.map(ep => {
          if (ep.id === 'default' || ep.url === 'https://www.xprivo.com/v1/chat/completions' || ep.url === 'https://www.xprivo.com/v2/chat/completions') {
            const baseModels = ep.models.filter((m: string) => m === 'xprivo');
            return { ...ep, models: Array.from(new Set([...baseModels, ...extraModelNames])), modelMetadata: { ...(ep.modelMetadata || {}), ...proMetadata } };
          }
          return ep;
        });
      }

      saveAISettings({
        ...aiSettings,
        endpoints: [newEndpoint, ...finalOtherEndpoints],
        selectedModel: models[0]?.model_identifier || aiSettings.selectedModel
      });
      const firstApiMeta = metadata[models[0]?.model_identifier || ''];
      if (firstApiMeta?.reasoning) {
        const levels: string[] = firstApiMeta.reasoningLevels || [];
        setReasoningTier(levels.length > 0 ? (levels.includes('none') ? 'none' : levels[0]) : 'low');
      } else {
        setReasoningTier('off');
      }
    } catch (e) {
      setApiModeError(t('chatinput_api_models_error'));
    }
    setIsTogglingApiMode(false);
  };

  const renderModelRow = (endpoint: any, model: string) => {
    const metaKey = (model as string).replace(/-pii$/, '').replace(/-stt$/, '');
                          const metadata = endpoint.modelMetadata?.[metaKey] || endpoint.modelMetadata?.[model];
                          const isPremium = metadata?.is_private_mode ? metadata?.uses_pro_model === true : (metadata?.ispremium || false);
                          const modelExclusivity = (metadata as any)?.exclusivity;
                          const isProModel = metadata?.is_private_mode ? metadata?.uses_pro_model === true : (modelExclusivity ? modelExclusivity === 'pro' : (metadata?.ispremium || false));
                          const isReasoning = metadata?.reasoning || false;
                          const isAudio = metadata?.capabilities?.audio === true || metadata?.audio === true || model === 'xprivo';
                          const isTranscribeOnly = metadata?.transcribeOnly === true || model === 'whisper-3-large' || metaKey === 'whisper-3-large';
                          const logoUrl = metadata?.logo_url || '';
                          const displayName = (metadata?.name || model).replace(/-pii$/, '').replace(/-stt$/, '');
                          const baseModelId = model.replace(/-pii$/, '').replace(/-stt$/, '');
                          const isSelected = aiSettings.selectedModel === model || aiSettings.selectedModel === baseModelId;
                          const isApiEndpoint = endpoint.url === 'https://api.xprivo.com/v1/chat/completions';
                          const euLocked = isEuLocked(metadata);

                          return (
                            <button
                              key={model}
                              type="button"
                              onClick={() => handleModelChange(model)}
                              disabled={euLocked}
                              title={euLocked ? t('team_eu_blocked') : undefined}
                              className={`w-full flex items-center justify-between px-3 py-2.5 text-left rounded-lg transition-colors ${euLocked ? 'opacity-60 cursor-not-allowed text-gray-900 dark:text-white' : ''} ${isSelected ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-900 dark:text-blue-100' : 'hover:bg-gray-100 dark:hover:bg-neutral-700 text-gray-900 dark:text-white'}`}
                            >
                              <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                {logoUrl && (
                                  <img
                                    src={logoUrl}
                                    alt={`${displayName} logo`}
                                    className="w-5 h-5 rounded-full object-cover flex-shrink-0"
                                  />
                                )}
                                <span className="text-sm font-medium truncate">
                                  {displayName}
                                </span>
                                {euLocked && <Lock size={13} className="text-gray-500 dark:text-gray-400 flex-shrink-0" />}
                                {piiMode && isApiEndpoint && (
                                 <ShieldCheck size={13} className="text-teal-500 flex-shrink-0" title={t('chatinput_pii_active_title')} />
                                )}
                                {isAudio && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400 flex-shrink-0">
                                    <Mic size={12} />
                                    {isTranscribeOnly && 'STT'}
                                  </span>
                                )}
                                {isReasoning && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-400 flex-shrink-0">
                                    <Brain size={12} />
                                  </span>
                                )}
                                {metadata?.is_private_mode === true && modelBadge === 'icon' && (
                                  <span
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400 flex-shrink-0"
                                    title={metadata?.provider === 'xp_e2ee' ? t('model_note_encrypted_chat') : t('model_note_e2ee')}
                                    aria-label={metadata?.provider === 'xp_e2ee' ? t('model_note_encrypted_chat') : t('model_note_e2ee')}
                                  >
                                    <ShieldCheck size={12} />
                                  </span>
                                )}
                                {metadata?.eco && ['one', 'two', 'three'].includes(metadata.eco) && (
                                  <span 
                                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400 flex-shrink-0"
                                    title={`${t('chatinput_eco_efficiency')} ${metadata.eco}`}
                                  >
                                    {Array.from({ length: metadata.eco === 'three' ? 3 : metadata.eco === 'two' ? 2 : 1 }).map((_, i) => (
                                      <Leaf key={i} size={12} fill="currentColor" strokeWidth={1} />
                                    ))}
                                  </span>
                                )}
                                {isPremium && !(hasProKey && !isProModel) && (
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${isProModel ? 'bg-blue-100 text-blue-700 dark:bg-orange-500/20 dark:text-orange-400' : 'bg-black text-white dark:bg-white dark:text-black'}`}>
                                    {isProModel ? <Zap size={12} /> : <ArrowBigUpDash size={12} />}
                                    {isProModel ? t('model_chip_pro_model') : 'PRO'}
                                  </span>
                                )}
                              </div>
                              {metadata?.is_private_mode === true && modelBadge === 'text' && (
                                <p className="mt-0.5 flex items-center gap-1 text-xs font-normal text-gray-500 dark:text-gray-400">
                                  <ShieldCheck size={12} className="flex-shrink-0 text-green-600 dark:text-green-500" />
                                  {metadata?.provider === 'xp_e2ee' ? t('model_note_encrypted_chat') : t('model_note_e2ee')}
                                </p>
                              )}
                              {isPremium && isProModel && (
                                <p className="mt-0.5 flex items-center gap-1 text-xs font-normal text-gray-500 dark:text-gray-400">
                                  <Zap size={12} className="flex-shrink-0 text-blue-600 dark:text-orange-400" />
                                  {t('model_note_pro_model')}
                                </p>
                              )}
                              </div>
                              {isSelected && (
                                <Check size={16} className="text-blue-600 dark:text-blue-400 flex-shrink-0 ml-2" />
                              )}
                            </button>
                          );
  };

  const handleModelChange = (model: string, skipStrictCheck = false) => {
    const newModelEndpoint = aiSettings.endpoints.find(ep => ep.models.includes(model));
    const metaKey = model.replace(/-pii$/, '').replace(/-stt$/, '');
    const metadata = newModelEndpoint?.modelMetadata?.[metaKey];
    if (isEuLocked(metadata)) return;

    const isPrivateModel = metadata?.is_private_mode === true;
    if (metadata?.exclusivity === 'lax' && !hasProKey && !isPrivateModel) {
      setExclusiveKind('lax');
      setShowExclusiveOverlay(true);
      setShowModelDropup(false);
      return;
    }

    if (metadata?.ispremium && !hasProKey && !isPrivateModel) {
      setExclusiveKind('pro');
      setShowExclusiveOverlay(true);
      setShowModelDropup(false);
      return;
    }

    if (isPrivateModel && chat) strictModeAcked.delete(chat.id);

    if (!skipStrictCheck && !isPrivateModel && privateModelInfo && chat && resolveChatModelInfo(chat).usedPrivateMode && !strictModeIgnoreAlways && !strictModeAcked.has(chat.id)) {
      setStrictWarning({ kind: 'switch', model });
      setShowModelDropup(false);
      return;
    }

    const isApiEndpoint = newModelEndpoint?.url === 'https://api.xprivo.com/v1/chat/completions';
    const baseModel = model;

    if (isApiEndpoint && metadata?.reasoning) {
      const levels: string[] = metadata.reasoningLevels || [];
      setReasoningTier(levels.length > 0 ? (levels.includes('none') ? 'none' : levels[0]) : 'low');
    } else {
      setReasoningTier('off');
    }

    const newWebSearchEnabled = newModelEndpoint?.enableWebSearch || false;
    const newSafeWebSearchEnabled = newModelEndpoint?.enableSafeWebSearch || false;

    if (!newWebSearchEnabled && !newSafeWebSearchEnabled) {
      setRequestType('auto');
      storage.settings.set('requestType', 'auto');
    }

    const updatedSettings = {
      ...aiSettings,
      selectedModel: baseModel
    };
    saveAISettings(updatedSettings);
    setShowModelDropup(false);
  };

  const prepareAudioForSend = async (): Promise<{ text: string; audio: { id: string; name: string; type: 'audio'; content: string; format: string } | null } | null> => {
    if (!selectedAudio) return { text: message, audio: null };
    const payload = { id: Date.now().toString(), name: 'Voice Recording', type: 'audio' as const, content: selectedAudio.data, format: selectedAudio.format as string };
    if (!privateModelInfo) return { text: message, audio: payload };
    if (!transcription) { showTranscriptionError('failed'); return null; }
    setIsTranscribing(true);
    try {
      const spoken = await transcribePrivateAudio({ model: transcription.model, base64: selectedAudio.data, format: selectedAudio.format, durationSecs: selectedAudio.durationSecs });
      return { text: [message.trim(), spoken].filter(Boolean).join('\n\n'), audio: null };
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
      showTranscriptionError(err instanceof PrivateTranscriptionError ? err.code : 'failed');
      return null;
    } finally {
      setIsTranscribing(false);
    }
  };

  const [pmBusyNotice, setPmBusyNotice] = useState(false);
  const [modelBadge, setModelBadge] = useState<'text' | 'icon'>('text');
  useEffect(() => {
    let alive = true;
    fetchInfoBoxConfig().then((c) => { if (alive) setModelBadge(c.modelBadge); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const show = () => {
      setPmBusyNotice(true);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setPmBusyNotice(false), 6000);
    };
    window.addEventListener('pmBusyNotice', show);
    return () => {
      window.removeEventListener('pmBusyNotice', show);
      if (timer) clearTimeout(timer);
    };
  }, []);

  const showTranscriptionError = (code: string) => {
    const overlay = (title: string, text: string, icon = 'warning') =>
      window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title, text, showProButton: false, icon } }));
    if (code === 'show_upgrade_pro') { setUpgradeForPrivate(true); setUpgradeForAudio(true); setShowUpgradeOverlay(true); }
    else if (code === 'show_limit_reached_pro') overlay(t('errorOverlay_proLimitReached_title'), t('errorOverlay_proLimitReached_text'));
    else if (code === 'show_not_pro_anymore') overlay(t('errorOverlay_proExpired_title'), t('errorOverlay_proExpired_text'));
    else if (code === 'audio_too_long') overlay(t('chatinput_transcription_failed_title'), t('chatinput_transcription_too_long'));
    else if (code === 'empty_transcript') overlay(t('chatinput_transcription_failed_title'), t('chatinput_transcription_empty'));
    else overlay(t('chatinput_transcription_failed_title'), t('chatinput_transcription_failed'));
  };

const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((message.trim() || selectedAudio) && !isLoading && !sendDisabled && !isTranscribing) {
      if (privateModelInfo?.needsPro && !hasProKey) { setUpgradeForPrivate(true); setUpgradeForAudio(false); setShowUpgradeOverlay(true); return; }
      if (!hasProKey && freeLimits.contextMax > 0) {
        const usedChars = (chat?.messages || []).reduce((n, m) => n + (m.content?.length || 0), 0) + message.length;
        if (usedChars > freeLimits.contextMax) { showFreeLimitOverlay('context'); return; }
      }
      if (!hasProKey && freeLimits.docMax > 0) {
        const tooLong = [...message.matchAll(/@(\w+)/g)].some(m => (availableFiles[m[1]]?.content?.length || 0) > freeLimits.docMax);
        if (tooLong) { showFreeLimitOverlay('document'); return; }
      }
      if (!privateModelInfo && chat && resolveChatModelInfo(chat).lastModelPrivate && !strictModeIgnoreAlways && !strictModeAcked.has(chat.id)) {
        setStrictWarning({ kind: 'send' });
        return;
      }
      const granted = await requestConsent();
      if (!granted) return;

      const finalRequestType = isApiModel ? apiSearchTier : (webLocked ? 'off' : (isWebSearchEnabled && !isSafeWebSearchEnabled ? requestType : 'auto'));
      const prepared = await prepareAudioForSend();
      if (!prepared) return;

      onSendMessage(prepared.text, selectedFiles, selectedImages, prepared.audio, aiSettings.selectedModel, finalRequestType);

      setMessage('');
      setSelectedFiles([]);
      setSelectedImages([]);
      setSelectedAudio(null);
      setUrlChips([]);
      setDismissedUrls([]);
      askedUrlsRef.current.clear();
    }
  };

  const proceedAfterStrictWarning = (rememberForSession: boolean) => {
    const pending = strictWarning;
    setStrictWarning(null);
    if (rememberForSession) strictModeIgnoreAlways = true;
    if (chat) strictModeAcked.add(chat.id);
    if (pending?.kind === 'switch') {
      handleModelChange(pending.model, true);
    } else if (pending?.kind === 'send') {
      handleSubmit({ preventDefault() { } } as unknown as React.FormEvent);
    }
  };

  useEffect(() => {
    if (!sendAfterStopRef.current || !selectedAudio) return;
    sendAfterStopRef.current = false;
    const doSend = async () => {
      if (sendDisabled || isTranscribing) return;
      if (privateModelInfo?.needsPro && !hasProKey) { setUpgradeForPrivate(true); setUpgradeForAudio(false); setShowUpgradeOverlay(true); return; }
      if (!privateModelInfo && chat && resolveChatModelInfo(chat).lastModelPrivate && !strictModeIgnoreAlways && !strictModeAcked.has(chat.id)) {
        setStrictWarning({ kind: 'send' });
        return;
      }
      const granted = await requestConsent();
      if (!granted) return;
      const finalRequestType = isApiModel ? apiSearchTier : (webLocked ? 'off' : (isWebSearchEnabled && !isSafeWebSearchEnabled ? requestType : 'auto'));
      const prepared = await prepareAudioForSend();
      if (!prepared) return;
      onSendMessage(prepared.text, selectedFiles, selectedImages, prepared.audio, aiSettings.selectedModel, finalRequestType);
      setMessage('');
      setSelectedFiles([]);
      setSelectedImages([]);
      setSelectedAudio(null);
      setUrlChips([]);
    };
    doSend();
  }, [selectedAudio]);

  const stopRecordingTimer = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  };

  const toggleRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      stopRecordingTimer();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      const preferredTypes = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
      const supportedType = preferredTypes.find(t => {
        try { return MediaRecorder.isTypeSupported(t); } catch { return false; }
      }) || '';

      const recorderOptions: MediaRecorderOptions = { ...(supportedType ? { mimeType: supportedType } : {}), ...(privateModelInfo ? { audioBitsPerSecond: 64000 } : {}) };
      mediaRecorderRef.current = new MediaRecorder(stream, Object.keys(recorderOptions).length ? recorderOptions : undefined);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = e => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };

     mediaRecorderRef.current.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const durationSecs = recordingSecondsRef.current;
        stopRecordingTimer();
        setRecordingSeconds(0);
        recordingSecondsRef.current = 0;

        const rawMime = mediaRecorderRef.current?.mimeType || supportedType || 'audio/webm';
        const rawBlob = new Blob(audioChunksRef.current, { type: rawMime });
        audioChunksRef.current = [];

        const finalFormat = rawMime.includes('mp4') ? 'mp4' : rawMime.includes('ogg') ? 'ogg' : 'webm';

        const reader = new FileReader();
        reader.readAsDataURL(rawBlob);
        reader.onloadend = () => {
          const b64 = reader.result as string;
          const cleanB64 = b64.split(',')[1];
          setSelectedAudio({ data: cleanB64, format: finalFormat, durationSecs });
        };
      };

      mediaRecorderRef.current.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingSecondsRef.current = 0;

      recordingTimerRef.current = setInterval(() => {
        recordingSecondsRef.current += 1;
        setRecordingSeconds(recordingSecondsRef.current);
        if (recordingSecondsRef.current >= maxRecordingSecsRef.current) {
          mediaRecorderRef.current?.stop();
          stopRecordingTimer();
          setIsRecording(false);
        }
      }, 1000);
    } catch (e) {
      console.error("Audio recording error", e);
      if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios') {
        console.error("iOS microphone error: ensure NSMicrophoneUsageDescription is set in ios/App/App/Info.plist");
      }
    }
  };
  
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {

      if (isMobile) {
        return;
      }

      if (e.shiftKey) {
        return;
      }
      
      e.preventDefault();
      if (!isLoading) {
        handleSubmit(e);
      }
    }

    if (e.key === 'Escape') {
      setShowSuggestions(false);
      setShowModelDropup(false);
      setShowRequestTypeDropup(false);
    }
  };
  
  const handleRequestTypeChange = (type: RequestType) => {
    setRequestType(type);
    storage.settings.set('requestType', type);
    setIncludeCitation(type !== 'off' && citationDefaultRef.current);
    setShowRequestTypeDropup(false);
  };

  const showFreeLimitOverlay = (kind: 'message' | 'context' | 'document') => {
    window.dispatchEvent(new CustomEvent('showErrorOverlay', {
      detail: {
        title: t(kind === 'message' ? 'free_limit_message_title' : kind === 'document' ? 'free_limit_doc_title' : 'free_limit_context_title'),
        text: t(kind === 'message' ? 'free_limit_message_text' : kind === 'document' ? 'free_limit_doc_text' : 'free_limit_context_text'),
        showProButton: true,
        icon: 'zap',
        proButtonStyle: kind === 'document' ? 'pro' : undefined
      }
    }));
  };

  hasProKeyRef.current = hasProKey;
  freeLimitsRef.current = freeLimits;
  showFreeLimitOverlayRef.current = showFreeLimitOverlay;

  const offerUrlsAsContext = (candidates: string[]) => {
    const fresh = candidates.filter(u => !askedUrlsRef.current.has(u) && !urlChips.includes(u));
    if (fresh.length === 0) return;
    if (urlChips.length >= URL_CONTEXT_MAX && hasProKey) return;
    fresh.forEach(u => askedUrlsRef.current.add(u));
    setUrlPrompt(fresh);
  };

  const urlContextProOnly = !hasProKey && !freeLimits.urlContext;

const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    let value = e.target.value;
    let position = e.target.selectionStart;
    const previousValue = message;

    if (!hasProKey && freeLimits.messageMax > 0 && value.length > freeLimits.messageMax) {
      value = value.slice(0, Math.max(0, freeLimits.messageMax - 3)) + '...';
      position = value.length;
      showFreeLimitOverlay('message');
    }

    if (!value.trim()) {
      askedUrlsRef.current.clear();
      setDismissedUrls([]);
      setUrlChips([]);
    } else {
      setDismissedUrls(prev => prev.filter(dismissed => value.includes(dismissed)));
      askedUrlsRef.current.forEach(asked => { if (!value.includes(asked)) askedUrlsRef.current.delete(asked); });

      const grew = value.length - previousValue.length;
      const typedSeparator = grew === 1 && /\s/.test(value[position - 1] ?? '');
      if (typedSeparator || grew > 1) {
        let candidates = extractContextUrls(value, 10);
        if (typedSeparator) {
          const before = value.slice(0, position - 1);
          const lastToken = before.split(/\s/).pop() || '';
          const typedUrl = lastToken.replace(/[.,!?;:)\]}>'"`]+$/, '');
          candidates = candidates.filter(u => u === typedUrl);
        } else {
          const alreadyThere = new Set(extractContextUrls(previousValue, 10));
          candidates = candidates.filter(u => !alreadyThere.has(u));
        }
        offerUrlsAsContext(candidates);
      }
    }

    setMessage(value);
    setCursorPosition(position);

    const beforeCursor = value.substring(0, position);
    const atIndex = beforeCursor.lastIndexOf('@');

    if (atIndex !== -1) {
      const afterAt = beforeCursor.substring(atIndex + 1);

      if (afterAt.includes(' ')) {
        setShowSuggestions(false);
      } else {
        setShowSuggestions(true);
        setSuggestionFilter(afterAt);
      }
    } else {
      setShowSuggestions(false);
    }
  }; 

  const insertMention = (name: string) => {
    const beforeCursor = message.substring(0, cursorPosition);
    const afterCursor = message.substring(cursorPosition);
    const atIndex = beforeCursor.lastIndexOf('@');
    
    const newMessage = beforeCursor.substring(0, atIndex) + `@${name} ` + afterCursor;
    setMessage(newMessage);
    setShowSuggestions(false);
    
    setTimeout(() => {
      if (textareaRef.current) {
        const newPosition = atIndex + name.length + 2;
        textareaRef.current.setSelectionRange(newPosition, newPosition);
        textareaRef.current.focus();
      }
    }, 0);
  };

  const addMentionToInput = (name: string) => {
    const newMessage = message + (message && !message.endsWith(' ') ? ' ' : '') + `@${name} `;
    setMessage(newMessage);
    
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newMessage.length, newMessage.length);
      }
    }, 0);
  };

  const allItems = [
    ...Object.values(availableFiles).map(file => ({ ...file, itemType: 'file' as const })),
    ...Object.values(availableImages).map(image => ({ ...image, itemType: 'image' as const }))
  ];

  const filteredItems = allItems.filter(item =>
    item.name.toLowerCase().includes(suggestionFilter.toLowerCase())
  );

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [message]);

  useEffect(() => {
    (window as any).addMentionToInput = addMentionToInput;
    return () => {
      delete (window as any).addMentionToInput;
    };
  }, [message]);

  const existingFileNames = Object.keys(availableFiles);
  const existingImageNames = Object.keys(availableImages);

  const docTooLongForFree = (content: string | undefined) => !hasProKey && freeLimits.docMax > 0 && (content?.length || 0) > freeLimits.docMax;

  const handleFileProcessed = (file: FileReference) => {
    if (docTooLongForFree(file.content)) {
      setShowFileProcessor(false);
      showFreeLimitOverlay('document');
      return;
    }
    onFileProcessed(file);
    setShowFileProcessor(false);
    
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
      }
    }, 100);
  };

  const handleImageProcessed = (image: ImageReference) => {
    onImageProcessed(image);
    setShowPhotoUpload(false);

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
      }
    }, 100);
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current += 1;

    if (!isMobile && e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
      preloadComponents();
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current -= 1;
    if (dragCounter.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const imageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif'];
  const documentTypes = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/plain',
    'text/csv',
    'application/json',
    'text/markdown'
  ];

  const processIncomingFile = (file: File) => {
    const fileType = file.type;
    setPendingDroppedFile(file);

    if (imageTypes.includes(fileType)) {
      setShowPhotoUpload(true);
      setTimeout(() => {
        const event = new CustomEvent('fileDropped', { detail: file });
        window.dispatchEvent(event);
      }, 300);
    } else if (documentTypes.includes(fileType) || fileType.startsWith('text/')) {
      setShowFileProcessor(true);
      setTimeout(() => {
        const event = new CustomEvent('fileDropped', { detail: file });
        window.dispatchEvent(event);
      }, 300);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (isMobile) return;
    const items = Array.from(e.clipboardData.items);
    const imageItem = items.find(item => item.kind === 'file' && imageTypes.includes(item.type));
    if (imageItem) {
      e.preventDefault();
      const file = imageItem.getAsFile();
      if (file) {
        processIncomingFile(file);
      }
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    setIsDragging(false);
    dragCounter.current = 0;

    if (isMobile) return;

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    processIncomingFile(files[0]);
  };

  const getRequestTypeIcon = (type: RequestType) => {
    switch (type) {
      case 'auto':
        return <Sparkles size={16} />;
      case 'web_on':
        return <Globe size={16} />;
      case 'web_off':
        return <GlobeOff size={16} />;
    }
  };

  const getRequestTypeLabel = (type: RequestType) => {
    switch (type) {
      case 'auto':
        return t('requestType_auto');
      case 'web_on':
        return t('webSearch_statusActive');
      case 'web_off':
        return t('webSearch_statusInactive');
    }
  };
  
  const allModels = Array.from(new Set(aiSettings.endpoints.flatMap(endpoint => endpoint.models)));

  return (
    <>
      <form onSubmit={handleSubmit} className="relative">
        <div className="relative">
        {pmBusyNotice && (
          <div
            role="status"
            className="absolute bottom-full mb-2 left-0 right-0 flex items-start gap-2.5 rounded-xl border border-amber-300/70 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-900/30 px-3.5 py-2.5 shadow-lg"
            style={{ zIndex: 10000 }}
          >
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="flex-1 min-w-0 text-[13px] leading-snug text-amber-900 dark:text-amber-100">{t('chatinput_pm_busy_notice')}</p>
            <button
              type="button"
              onClick={() => setPmBusyNotice(false)}
              className="flex-shrink-0 p-0.5 text-amber-700 hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-100 transition-colors"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {showSuggestions && filteredItems.length > 0 && (
          <div
            className="absolute bottom-full mb-2 left-0 right-0 bg-white dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 rounded-xl shadow-lg max-h-32 overflow-auto max-w-full"
            style={{ zIndex: 10000 }}
          >
            {filteredItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => insertMention(item.name)}
                className="w-full px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-neutral-700 text-sm flex items-center gap-2"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    item.itemType === 'file' ? 'bg-blue-500' : 'bg-green-500'
                  }`}
                ></span>
                @{item.name}
                <span className="text-xs opacity-70 ml-auto">
                  {item.itemType === 'file' ? t('file_solo') : 'IMG'}
                </span>
              </button>
            ))}
          </div>
        )}
      
        {showModelDropup && (
          <Portal>
            <div
              className="fixed inset-0 bg-black bg-opacity-50 z-[10002] flex items-center justify-center p-4"
              onClick={() => setShowModelDropup(false)}
            >
              <div
                className="bg-white dark:bg-neutral-800 rounded-xl shadow-xl w-[800px] max-w-[90vw] max-h-[70vh] flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-neutral-700 flex-shrink-0">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{t('selectAIModel')}</h3>
                  <button
                    onClick={() => setShowModelDropup(false)}
                    className="text-gray-400 hover:text-gray-500 dark:hover:text-gray-300 transition-colors p-1"
                  >
                    <X size={20} />
                  </button>
                </div>

                {!teamE2eeOnly && (
                <div className="p-3 border-b border-gray-200 dark:border-neutral-700 bg-gray-50/50 dark:bg-neutral-900/20 flex-shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleApiMode}
                    disabled={isTogglingApiMode}
                    className="relative w-full bg-white dark:bg-neutral-800 rounded-xl p-3 pr-14 border border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-700/70 text-left transition-colors focus:outline-none"
                  >
                   <div className="text-sm font-medium text-gray-900 dark:text-white flex items-center gap-1.5">
                      <Cpu size={16} className={isApiModel ? 'text-blue-500' : 'text-gray-400'} />
                      {t('chatinput_api_mode')}
                      {isTogglingApiMode && <Loader2 size={14} className="animate-spin text-blue-600 ml-1" />}
                    </div>
                    {(isApiModel || apiModeError) && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                        {t('chatinput_api_mode_desc')}
                      </p>
                    )}
                    <span
                      className={`absolute top-3 right-3 inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${
                        isApiModel ? 'bg-blue-600' : 'bg-gray-300 dark:bg-neutral-600'
                      }`}
                      role="switch"
                      aria-checked={isApiModel}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${isApiModel ? 'translate-x-5' : 'translate-x-0'}`} />
                    </span>
                  </button>
                  
                  {apiModeError && (
                    <div className="mt-2 px-3 py-2.5 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg space-y-2">
                      <p className="text-xs text-red-600 dark:text-red-400">{apiModeError}</p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => { setShowApiDashboard(true); setApiModeError(''); }}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
                        >
                          <Cpu size={12} />
                          {t('chatinput_api_dashboard_btn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setApiModeError('')}
                          className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-neutral-700 rounded-lg transition-colors"
                        >
                          {t('cancel')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                )}

                <div className="overflow-auto flex-1 p-2">       
                  {!privateModelInfo && !teamE2eeOnly && (
                  <div className="mb-4 pb-4 space-y-2 border-b border-gray-100 dark:border-neutral-700/50 px-2 pt-2">
                    <button
                      type="button"
                      onClick={handleTogglePiiMode}
                      disabled={isTogglingPiiMode || (isApiModel && audioMode)}
                      className={`relative w-full rounded-xl p-3 pr-14 border text-left transition-colors focus:outline-none ${
                        isApiModel && audioMode
                          ? 'bg-gray-100/50 dark:bg-neutral-800/30 border-gray-200/50 dark:border-neutral-700/50 opacity-60 cursor-not-allowed'
                          : 'bg-white dark:bg-neutral-800 border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-700/70'
                      }`}
                    >
                      <div className={`text-sm font-medium flex items-center gap-1.5 ${isApiModel && audioMode ? 'text-gray-400 dark:text-gray-500' : 'text-gray-900 dark:text-white'}`}>
                        <ShieldCheck size={16} className={piiMode ? 'text-teal-500' : 'text-gray-400'} />
                        {t('chatinput_pii_redaction')}
                        {!isApiModel && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 bg-black text-white dark:bg-white dark:text-black">
                            <ArrowBigUpDash size={12} />
                            PRO
                          </span>
                        )}
                        {isTogglingPiiMode && <Loader2 size={14} className="animate-spin text-teal-500 ml-1" />}
                      </div>
                      
                      {isApiModel && audioMode ? (
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                          {t('chatinput_disabled_in_audio')}
                        </p>
                      ) : piiMode ? (
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                          {t('chatinput_pii_desc')}
                        </p>
                      ) : null}

                      <span
                        className={`absolute top-3 right-3 inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${
                          piiMode ? 'bg-teal-500' : isApiModel && audioMode ? 'bg-gray-200 dark:bg-neutral-700' : 'bg-gray-300 dark:bg-neutral-600'
                        }`}
                        role="switch"
                        aria-checked={piiMode}
                      >
                        <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-200 ${piiMode ? 'translate-x-5' : 'translate-x-0'}`} />
                      </span>
                    </button>

                    {isApiModel && (
                      <button
                        type="button"
                        onClick={handleToggleAudioMode}
                        disabled={isTogglingAudioMode}
                        className="relative w-full bg-white dark:bg-neutral-800 rounded-xl p-3 pr-14 border border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-700/70 text-left transition-colors focus:outline-none"
                      >
                        <div className="text-sm font-medium text-gray-900 dark:text-white flex items-center gap-1.5">
                          <Mic size={16} className={audioMode ? 'text-blue-500' : 'text-gray-400'} />
                          {t('chatinput_audio_mode')}
                          {isTogglingAudioMode && <Loader2 size={14} className="animate-spin text-blue-500 ml-1" />}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                          {t('chatinput_audio_mode_desc')}
                        </p>
                        <span
                          className={`absolute top-3 right-3 inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${
                            audioMode ? 'bg-blue-500' : 'bg-gray-300 dark:bg-neutral-600'
                          }`}
                          role="switch"
                          aria-checked={audioMode}
                        >
                          <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-200 ${audioMode ? 'translate-x-5' : 'translate-x-0'}`} />
                        </span>
                      </button>
                    )}
                  </div>
                  )}

                  {visibleEndpoints.map((endpoint) => {
                    const regularModels = Array.from(new Set(endpoint.models)).filter((m) => !isNonSovereignNormal(endpoint, m as string));
                    if (regularModels.length === 0) return null;
                    return (
                    <div key={endpoint.id} className="mb-4 last:mb-0">
                      <div className="px-2 py-2">
                        <h4 className="text-sm font-medium text-gray-600 dark:text-gray-400">
                          {endpoint.name}
                        </h4>
                      </div>
                     <div className="space-y-1">
                        {regularModels.map((model) => renderModelRow(endpoint, model as string))}
                      </div>
                    </div>
                    );
                  })}

                  {nonSovereignModels.length > 0 && (
                    <div className="mt-2 rounded-xl border border-gray-300 dark:border-neutral-600 p-3">
                      <div className="space-y-1">
                        {nonSovereignModels.map(({ endpoint, model }) => renderModelRow(endpoint, model))}
                      </div>
                      <div className="px-1 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowNonSovereignInfo(v => !v)}
                          aria-expanded={showNonSovereignInfo}
                          className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <Info size={14} className="flex-shrink-0" />
                          {t('team_manage_learn_more')}
                        </button>
                        {showNonSovereignInfo && (
                          <p className="mt-1.5 text-xs leading-relaxed text-gray-500 dark:text-gray-400">{t('chatinput_non_sovereign_hint')}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
                
                {allModels.length === 0 && (
                  <div className="p-8 text-center">
                    <p className="text-gray-500 dark:text-gray-400">
                      {t('configureAIModelsEndpoints')}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </Portal>
        )}
      
        {showRequestTypeDropup && (
          <div className="absolute bottom-full mb-1 left-0 bg-white dark:bg-neutral-800 border border-gray-300 dark:border-neutral-700 rounded-xl shadow-lg py-2 min-w-32" style={{ zIndex: 10002 }}>
            {(['auto', 'web_off', 'web_on'] as RequestType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => handleRequestTypeChange(type)}
                className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-neutral-700 transition-colors"
              >
                <div className="flex items-center gap-2">
                  {getRequestTypeIcon(type)}
                  <span className="text-sm text-gray-900 dark:text-white">
                    {getRequestTypeLabel(type)}
                  </span>
                </div>
                {requestType === type && (
                  <Check size={14} className="text-blue-600 dark:text-blue-400" />
                )}
              </button>
            ))}
          </div>
        )}
      
        {showFileMenu && (
          <Portal>
            <div
              className="fixed inset-0 bg-black bg-opacity-50 z-[10002] flex items-center justify-center p-4"
              onClick={() => setShowFileMenu(false)}
            >
              <div
                className="bg-white dark:bg-neutral-800 rounded-xl shadow-xl w-[800px] max-w-[90vw]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-neutral-700">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{t('attachFile')}</h3>
                  <button
                    onClick={() => setShowFileMenu(false)}
                    className="text-gray-400 hover:text-gray-500 dark:hover:text-gray-300 transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>
                <div className="p-4 space-y-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileProcessor(true);
                      setShowFileMenu(false);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-100 dark:hover:bg-neutral-700 text-sm text-gray-900 dark:text-white rounded-lg border border-gray-200 dark:border-neutral-600 transition-colors"
                  >
                    <Paperclip size={20} className="text-blue-500" />
                    <div>
                      <div className="font-medium">{t('includeFile')}</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('supportedFormats')}</div>
                    </div>
                  </button>
                  {isVisionSupported && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowPhotoUpload(true);
                        setShowFileMenu(false);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-100 dark:hover:bg-neutral-700 text-sm text-gray-900 dark:text-white rounded-lg border border-gray-200 dark:border-neutral-600 transition-colors"
                    >
                    <Image size={20} className="text-green-500" />
                    <div>
                      <div className="font-medium">{t('includePhoto')}</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('supportedImageFormats')}</div>
                    </div>
                  </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowStoragePicker(true);
                      setShowFileMenu(false);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-100 dark:hover:bg-neutral-700 text-sm text-gray-900 dark:text-white rounded-lg border border-gray-200 dark:border-neutral-600 transition-colors"
                  >
                    <HardDrive size={20} className="text-teal-500" />
                    <div>
                      <div className="font-medium">{t('storage_title')}</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{t('storage_pick_file')}</div>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </Portal>
        )}
      
        <div
          className={`bg-white dark:bg-neutral-800 rounded-2xl overflow-hidden w-full max-w-full p-2 sm:p-3 space-y-2 border transition-all ${
            isDragging
              ? 'border-blue-500 dark:border-blue-400 border-2 bg-blue-50 dark:bg-blue-900/10'
              : 'border-gray-200 dark:border-neutral-700'
          }`}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          {isDragging && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10 bg-blue-50/90 dark:bg-blue-900/20 rounded-2xl">
              <div className="text-center">
                <div className="text-blue-600 dark:text-blue-400 text-lg font-semibold mb-1">
                  {t('chat_dropFileHere')}
                </div>
                <div className="text-blue-500 dark:text-blue-500 text-sm">
                  {t('chat_supportedFiles')}
                </div>
              </div>
            </div>
          )}
          {(selectedAudio || urlChips.length > 0) && (
            <div 
              className="flex flex-nowrap items-center gap-2 mb-2 overflow-x-auto touch-pan-x [&::-webkit-scrollbar]:hidden" 
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {selectedAudio && (
                <div className="flex-shrink-0 flex items-center gap-2 px-3 py-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs rounded-full w-max">
                   <Mic size={14}/>
                   <span className="font-medium">{t('chatinput_voice_recording')}</span>
                   <span className="opacity-70">{Math.floor(selectedAudio.durationSecs / 60)}:{String(selectedAudio.durationSecs % 60).padStart(2, '0')}</span>
                   <button type="button" onClick={() => setSelectedAudio(null)} className="ml-1 hover:opacity-70 transition-opacity flex-shrink-0"><X size={14}/></button>
                </div>
              )}
              {urlChips.map((url) => {
    const displayUrl = url.length > 30 ? url.slice(0, 30) + '...' : url;
    return (
      <div key={url} className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-xs rounded-full max-w-full">
        <Link size={13} className="flex-shrink-0" />
        <span className="font-medium truncate">{displayUrl}</span>
        <button 
          type="button" 
          onClick={() => {
            setUrlChips(prev => prev.filter(u => u !== url));
            setDismissedUrls(prev => [...prev, url]); 
          }} 
          className="ml-1 hover:opacity-70 transition-opacity flex-shrink-0"
        >
          <X size={13}/>
        </button>
      </div>
    );
  })}
            </div>
          )}
          <div className="flex items-end gap-2 w-full max-w-full">
            <textarea
              ref={textareaRef}
              value={message}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              onFocus={async () => {
                if (isMobile) {
                  const granted = await requestConsent();
                  if (!granted) {
                    textareaRef.current?.blur();
                  }
                }
              }}
              placeholder={t('ask_a_question')}
              className={`flex-1 relative min-w-0 max-w-full resize-none border-0 bg-transparent px-1 py-2.5 text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-0${readingScale !== 1 ? ' reading-content' : ''}`}
              style={readingScale !== 1 ? { '--reading-scale': readingScale } as React.CSSProperties : undefined}
              rows={1}
            />
        
            {isCancellable ? (
              <button
                type="button"
                onClick={onStopStreaming}
                className="flex-shrink-0 w-10 h-10 min-w-[2.5rem] min-h-[2.5rem] aspect-square flex items-center justify-center bg-red-600 text-white rounded-full hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="lucide lucide-circle-stop-icon lucide-circle-stop"
                >
                  <circle cx="12" cy="12" r="10" />
                  <rect x="9" y="9" width="6" height="6" rx="1" />
                </svg>
              </button>
            ) : (
              <button
                type={isRecording ? 'button' : 'submit'}
                onClick={isRecording ? () => {
                  sendAfterStopRef.current = true;
                  mediaRecorderRef.current?.stop();
                  stopRecordingTimer();
                  setIsRecording(false);
                } : undefined}
                disabled={(!message.trim() && !selectedAudio && !isRecording) || isLoading || isExtractingStorageFile || isTranscribing || sendDisabled}
                title={sendDisabled ? t('contextLimit_inputBlocked') : undefined}
                className="flex-shrink-0 w-10 h-10 min-w-[2.5rem] min-h-[2.5rem] aspect-square flex items-center justify-center bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {(isLoading || isExtractingStorageFile || isTranscribing) ? <Loader2 size={20} className="animate-spin" /> : <ArrowUp size={20} />}
              </button>  
            )}
          </div>
      
          <div className="flex items-center justify-between gap-1 sm:gap-2 w-full max-w-full overflow-hidden">
            <div className="flex items-center gap-1 flex-1 min-w-0 max-w-full overflow-hidden">

              <button
                type="button"
                onClick={() => {
                  setShowFileMenu(!showFileMenu);
                  setShowModelDropup(false);
                  setShowRequestTypeDropup(false);
                }}
                className="flex-shrink-0 w-9 h-9 min-w-[2.25rem] min-h-[2.25rem] aspect-square p-0 flex items-center justify-center rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-700 transition-colors"
              >
                <Plus size={18} className="flex-shrink-0" />
              </button>

              {SETUP_CONFIG.audio_input && !privateModelInfo ? (
                <button
                  type="button"
                  onClick={toggleRecording}
                  className={`flex-shrink-0 flex items-center h-9 min-h-[2.25rem] rounded-full transition-all duration-200 ${
                    isRecording
                      ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-3 gap-1.5'
                      : 'w-9 min-w-[2.25rem] aspect-square justify-center p-0 text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-700 dark:text-gray-400'
                  }`}
                >
                  <Mic size={18} className={`flex-shrink-0 ${isRecording ? 'animate-pulse' : ''}`} />
                  {isRecording && (
                    <span className="text-xs font-semibold tabular-nums whitespace-nowrap">
                      {Math.floor(recordingSeconds / 60)}:{String(recordingSeconds % 60).padStart(2, '0')}
                      <span className="text-red-400 dark:text-red-500 font-normal"> / {maxRecordingLabel}</span>
                    </span>
                  )}
                </button>
              ) : (
                <>
                  {(isRegularAudioSupported || privateAudioAvailable) && !isApiModel && (
                    hasProKey ? (
                      <button
                        type="button"
                        onClick={toggleRecording}
                        disabled={isTranscribing}
                        className={`flex-shrink-0 flex items-center h-9 min-h-[2.25rem] rounded-full transition-all duration-200 ${
                          isRecording
                            ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-3 gap-1.5'
                            : 'w-9 min-w-[2.25rem] aspect-square justify-center p-0 text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-700 dark:text-gray-400'
                        }`}
                      >
                        <Mic size={18} className={`flex-shrink-0 ${isRecording ? 'animate-pulse' : ''}`} />
                        {isRecording && (
                          <span className="text-xs font-semibold tabular-nums whitespace-nowrap">
                            {Math.floor(recordingSeconds / 60)}:{String(recordingSeconds % 60).padStart(2, '0')}
                            <span className="text-red-400 dark:text-red-500 font-normal"> / {maxRecordingLabel}</span>
                          </span>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (privateModelInfo) { setUpgradeForPrivate(true); setUpgradeForAudio(true); setShowUpgradeOverlay(true); }
                          else window.dispatchEvent(new CustomEvent('showProOverlay'));
                        }}
                        className="flex-shrink-0 relative w-9 h-9 mr-5 min-w-[2.25rem] min-h-[2.25rem] aspect-square p-0 flex items-center justify-center rounded-full text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-700 transition-colors"
                        title={t('chatinput_audio_req_pro')}
                      >
                        <Mic size={18} className="flex-shrink-0" />
                        <span className="absolute top-1/2 -translate-y-1/2 -right-4 text-[8px] font-bold bg-amber-500 text-white rounded-full px-1 py-0.5 leading-none">
                          PRO
                        </span>
                      </button>
                    )
                  )}

                  {isAudioSupported && (
                    <button
                       type="button"
                       onClick={toggleRecording}
                       className={`flex-shrink-0 flex items-center h-9 min-h-[2.25rem] rounded-full transition-all duration-200 ${
                         isRecording
                           ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-3 gap-1.5'
                           : 'w-9 min-w-[2.25rem] aspect-square justify-center p-0 text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-700 dark:text-gray-400'
                       }`}
                    >
                       <Mic size={18} className={`flex-shrink-0 ${isRecording ? 'animate-pulse' : ''}`} />
                       {isRecording && (
                         <span className="text-xs font-semibold tabular-nums whitespace-nowrap">
                           {Math.floor(recordingSeconds / 60)}:{String(recordingSeconds % 60).padStart(2, '0')}
                           <span className="text-red-400 dark:text-red-500 font-normal"> / {maxRecordingLabel}</span>
                         </span>
                       )}
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowModelDropup(!showModelDropup);
                  setShowRequestTypeDropup(false);
                  setShowFileMenu(false);
                }}
                className={`flex-shrink-0 relative flex items-center h-9 min-h-[2.25rem] rounded-full transition-colors text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-700 ${
                  SETUP_CONFIG.chatinputModelVisibleText ? 'px-3 gap-1.5' : 'w-9 justify-center'
                }`}
              >
                <Settings2 size={18} className="flex-shrink-0" />
                {SETUP_CONFIG.chatinputModelVisibleText && (
                  <span className="block text-xs font-medium leading-none truncate max-w-[65px] sm:max-w-[120px]">
                    {SETUP_CONFIG.chatinputModelVisibleText === 'model_word'
                      ? t('api_model')
                      : (() => {
                          const metaKey = aiSettings.selectedModel.replace(/-pii$/, '').replace(/-stt$/, '');
                          const meta = selectedModelEndpoint?.modelMetadata?.[metaKey] || selectedModelEndpoint?.modelMetadata?.[aiSettings.selectedModel];
                          return (meta?.name || aiSettings.selectedModel).replace(/-pii$/, '').replace(/-stt$/, '');
                        })()}
                  </span>
                )}
              </button> 

              {isApiModel ? (
                <>
                <div className="relative flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                        setShowApiSearchModal(true);
                        setShowFileMenu(false);
                        setShowModelDropup(false);
                        setShowRequestTypeDropup(false);
                    }}
                    className={`flex-shrink-0 flex items-center h-9 min-h-[2.25rem] rounded-full transition-all duration-300 px-3 gap-1.5 ${apiSearchTier !== 'off' ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-700'}`}
                  >
                    <Globe size={16} />
                  </button>
                  {apiSearchTier !== 'off' && (
                    <button
                      type="button"
                      onClick={() => setIncludeCitation(!includeCitation)}
                      className={`flex-shrink-0 w-9 h-9 min-w-[2.25rem] min-h-[2.25rem] aspect-square p-0 flex items-center justify-center rounded-full transition-colors ${includeCitation ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-700'}`}
                     title={t('chatinput_include_citations')}
                    >
                      <Quote size={16} />
                    </button>
                  )}
                  {selectedModelEndpoint?.modelMetadata?.[aiSettings.selectedModel.replace(/-pii$/, '').replace(/-stt$/, '')]?.reasoning === true && (
            <button
              type="button"
              onClick={() => {
                setShowReasoningModal(true);
                setShowFileMenu(false);
                setShowModelDropup(false);
                setShowRequestTypeDropup(false);
              }}
              className={`flex-shrink-0 flex items-center h-9 min-h-[2.25rem] rounded-full transition-all duration-300 px-3 gap-1.5 ${reasoningTier !== 'off' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-700'}`}
            >
              <Brain size={16} />
            </button>
          )}
          
          {(aiSettings.selectedModel.includes('pii') || aiSettings.selectedModel.includes('redact') || piiMode) && (
            <button
              type="button"
              onClick={() => setOutputFullRedactedText(!outputFullRedactedText)}
              className={`flex-shrink-0 flex items-center h-9 min-h-[2.25rem] rounded-full transition-all duration-300 px-3 gap-1.5 ${outputFullRedactedText ? 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-400' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-700'}`}
              title={t('chatinput_output_full_redacted')}
            >
              <Fullscreen size={16} />
            </button>
          )}
        </div>
        </>
      ) : (!isApiModel && (((isWebSearchEnabled || isSafeWebSearchEnabled) && canUseWeb) || showPrivateReasoning)) ? (
                <>
                <div className="relative flex items-center gap-1">
                  {(isWebSearchEnabled || isSafeWebSearchEnabled) && canUseWeb && (<>
                  <button
                    type="button"
                    onClick={() => {
                        setShowRegularSearchModal(true);
                        setShowFileMenu(false);
                        setShowModelDropup(false);
                        setShowRequestTypeDropup(false);
                    }}
                    className={`flex-shrink-0 flex items-center h-9 min-h-[2.25rem] rounded-full transition-all duration-300 px-3 gap-1.5 ${requestType !== 'off' ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-700'}`}
                  >
                    <Globe size={16} />
                    {webLocked && <Lock size={11} className="-ml-0.5 text-gray-400" aria-label={t('team_web_blocked')} />}
                  </button>
                  {requestType !== 'off' && (
                    <button
                      type="button"
                      onClick={() => setIncludeCitation(!includeCitation)}
                      className={`flex-shrink-0 w-9 h-9 min-w-[2.25rem] min-h-[2.25rem] aspect-square p-0 flex items-center justify-center rounded-full transition-colors ${includeCitation ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-700'}`}
                      title={t('chatinput_include_citations')}
                    >
                      <Quote size={16} />
                    </button>
                  )}
                  </>)}
                  {showPrivateReasoning && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowReasoningModal(true);
                        setShowFileMenu(false);
                        setShowModelDropup(false);
                        setShowRequestTypeDropup(false);
                      }}
                      className="flex-shrink-0 flex items-center h-9 min-h-[2.25rem] rounded-full transition-all duration-300 px-3 gap-1.5 bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400"
                      title={t('chatinput_reasoning_effort')}
                    >
                      <Brain size={16} />
                    </button>
                  )}
                </div>
                </>
              ) : null}

            </div>
          </div>
        </div>
      
        {privateModelInfo ? (
          <p className="text-center text-xs text-emerald-700/70 dark:text-emerald-400/70 px-3 sm:px-4 pt-2 flex items-center justify-center gap-1">
            <Lock size={11} className="flex-shrink-0" />
            {t('chat_e2ee_footer')}
          </p>
        ) : (
          <p className="text-center text-xs text-gray-500 dark:text-gray-400 px-3 sm:px-4 pt-2">
            {t('ai_mistakes_check_short')}
          </p>
        )}
        </div>
      </form>

      {showRequestTypeDropup && (
        <Portal>
          <div
            className="fixed inset-0 z-[10001]"
            onClick={() => {
              setShowRequestTypeDropup(false);
            }}
          />
        </Portal>
      )}

      <Modal isOpen={showApiSearchModal} onClose={() => setShowApiSearchModal(false)} title={t('web_search_strength')}>
  <div className="p-4 space-y-2 max-h-96 overflow-y-auto">
    {['off', 'low', 'medium', 'high', 'deep', 'deeper', 'deeper_max', 'auto_low', 'auto_deep'].map(tier => (
      <button
        key={tier}
        type="button"
        onClick={() => {
          const newTier = tier;
          setApiSearchTier(newTier);
          if (newTier !== 'off') {
            setIncludeCitation(true);
          }
          setShowApiSearchModal(false);
        }}
        className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border transition-colors ${apiSearchTier === tier ? 'border-green-500 bg-green-50 dark:bg-green-900/20' : 'border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-700/50'}`}
      >
        <span className="text-sm font-medium text-gray-900 dark:text-white capitalize">{tier.replace('_', ' ')}</span>
        {apiSearchTier === tier && <Check size={18} className="text-green-600 dark:text-green-400 flex-shrink-0" />}
      
      </button>
    ))}
  </div>
</Modal>

      <Modal isOpen={showRegularSearchModal} onClose={() => setShowRegularSearchModal(false)} title={t('chatinput_web_search_options')}>
       <div className="p-4 space-y-2 max-h-96 overflow-y-auto">
  {(['off', 'auto', 'normal', 'deep'] as RequestType[]).map(tier => (
    <button
      key={tier}
      type="button"
      onClick={() => handleRegularSearchChange(tier)}
      disabled={isTierLocked(tier)}
      className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border transition-colors ${isTierLocked(tier) ? 'opacity-60 cursor-not-allowed border-gray-200 dark:border-neutral-700' : requestType === tier ? 'border-green-500 bg-green-50 dark:bg-green-900/20' : 'border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-700/50'}`}
    >
      <div className="flex flex-col items-start text-left">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-900 dark:text-white capitalize">
            {tier === 'auto' ? t('chatinput_search_automatic') : 
             tier === 'deep' ? t('chatinput_search_deep') : 
             tier === 'normal' ? t('chatinput_search_on') : 
             tier === 'off' ? t('chatinput_search_off') : tier}
          </span>
          {tier === 'deep' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-orange-500/20 dark:text-orange-400">
              PRO
            </span>
          )}
          {isTierLocked(tier) && <Lock size={13} className="text-gray-500 dark:text-gray-400 flex-shrink-0" />}
        </div>
        {isTierLocked(tier) && <span className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">{tier === 'deep' && !webLocked ? t('team_deep_blocked') : t('team_web_blocked')}</span>}
        {tier === 'auto' && <span className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('chatinput_search_auto_desc')}</span>}
        {tier === 'deep' && <span className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('chatinput_search_deep_desc')}</span>}
        {tier === 'normal' && <span className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('chatinput_search_on_desc')}</span>}
        {tier === 'off' && <span className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('chatinput_search_off_desc')}</span>}
      </div>
     {requestType === tier && <Check size={18} className="text-green-600 dark:text-green-400 flex-shrink-0" />}
    </button>
  ))}
</div>
      </Modal>

     <Modal isOpen={showReasoningModal} onClose={() => setShowReasoningModal(false)} title={t('chatinput_reasoning_effort')}>
        <div className="p-4 space-y-2">
          {(showPrivateReasoning ? privateReasoningLevels : ['off', 'none', 'low', 'medium', 'high']).map(tier => (
            <button
              key={tier}
              type="button"
              onClick={() => { setReasoningTier(tier); setShowReasoningModal(false); }}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border transition-colors ${reasoningTier === tier ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/20' : 'border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-700/50'}`}
            >
              <div className="flex flex-col items-start">
                <span className="text-sm font-medium text-gray-900 dark:text-white capitalize">{showPrivateReasoning ? reasoningLevelLabel(tier) : tier}</span>
               {tier === 'off' && <span className="text-xs text-gray-500 dark:text-gray-400">{t('chatinput_reasoning_remove')}</span>}
                {tier === 'none' && <span className="text-xs text-gray-500 dark:text-gray-400">{t('chatinput_reasoning_none')}</span>}
              </div>
              {reasoningTier === tier && <Check size={18} className="text-purple-600 dark:text-purple-400 flex-shrink-0" />}
            </button>
          ))}
        </div>
      </Modal>

      <Modal
        isOpen={showFileProcessor}
        onClose={() => setShowFileProcessor(false)}
        title={t('includeFile')}
      >
        <div className="p-4 sm:p-6">
          <Suspense fallback={
            <div className="flex items-center justify-center py-8">
              <Loader2 size={24} className="animate-spin text-blue-600" />
              <span className="ml-2 text-gray-600 dark:text-gray-400">{t('loadingFileProcessor')}</span>
            </div>
          }>
            <LazyFileProcessor
              onFileProcessed={handleFileProcessed}
              onClose={() => setShowFileProcessor(false)}
              existingFileNames={existingFileNames}
              chatId={chatId}
            />
          </Suspense>
        </div>
      </Modal>

      <Modal
        isOpen={showPhotoUpload}
        onClose={() => setShowPhotoUpload(false)}
        title={t('includePhoto')}
      >
        <div className="p-4 sm:p-6">
          <Suspense fallback={
            <div className="flex items-center justify-center py-8">
              <Loader2 size={24} className="animate-spin text-blue-600" />
              <span className="ml-2 text-gray-600 dark:text-gray-400">{t('loadingPhotoUploader')}</span>
            </div>
          }>
            <LazyPhotoUpload 
              onImageProcessed={handleImageProcessed}
              onClose={() => setShowPhotoUpload(false)}
              existingImageNames={existingImageNames}
              chatId={chatId}
            />
          </Suspense>
        </div>
      </Modal>

      {showConsentOverlay && (
        <AIConsentOverlay
          onAccept={handleConsentAccept}
          onDecline={handleConsentDecline}
        />
      )}

      <ApiDashboardView
        isOpen={showApiDashboard}
        onClose={() => setShowApiDashboard(false)}
      />

      <StoragePicker
        isOpen={showStoragePicker}
        onClose={() => setShowStoragePicker(false)}
        onFileSelected={async (storageFile: StorageFile) => {
          setShowStoragePicker(false);
          setIsExtractingStorageFile(true);
          try {
            const cleanName = storageFile.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_]/g, '_');
            if (storageFile.type === 'image') {
              const dataUrl = await getFileAsDataUrl(storageFile.id, storageFile.mimeType);
              if (dataUrl) {
                const finalDataUrl = await isCompressEnabled() ? await compressImageDataUrl(dataUrl, storageFile.mimeType) : dataUrl;
                const img: ImageReference = {
                  id: storageFile.id,
                  name: cleanName,
                  type: 'image',
                  content: finalDataUrl,
                  mimeType: storageFile.mimeType,
                };
                onImageProcessed(img);
                setMessage(prev => prev ? `${prev} @${cleanName}` : `@${cleanName} `);
              }
            } else {
              const text = await extractTextFromStorageFile(storageFile.id, storageFile.mimeType, storageFile.name);
              const fileRef: FileReference = {
                id: storageFile.id,
                name: cleanName,
                type: storageFile.mimeType.includes('pdf') ? 'pdf' : storageFile.mimeType.includes('excel') || storageFile.mimeType.includes('spreadsheet') ? 'excel' : storageFile.mimeType.includes('word') || storageFile.mimeType.includes('document') ? 'doc' : 'csv',
                content: text,
              };
              onFileProcessed(fileRef);
              setMessage(prev => prev ? `${prev} @${cleanName}` : `@${cleanName} `);
            }
          } catch (err) {
            if ((err as any)?.name !== 'OcrCancelled') console.error('Failed to process storage file:', err);
          } finally {
            setIsExtractingStorageFile(false);
          }
        }}
      />

      <StrictModeSwitchOverlay
        isOpen={strictWarning !== null}
        onContinue={() => proceedAfterStrictWarning(false)}
        onCancel={() => setStrictWarning(null)}
        onContinueAlways={() => proceedAfterStrictWarning(true)}
      />

      {urlPrompt && (
        <UrlContextOverlay
          urls={urlPrompt}
          maxSelectable={Math.max(0, URL_CONTEXT_MAX - urlChips.length)}
          proOnly={urlContextProOnly}
          onConfirm={(selected) => {
            setUrlChips(prev => Array.from(new Set([...prev, ...selected])).slice(0, URL_CONTEXT_MAX));
            setUrlPrompt(null);
            setTimeout(() => textareaRef.current?.focus(), 0);
          }}
          onSkip={() => { setUrlPrompt(null); setTimeout(() => textareaRef.current?.focus(), 0); }}
          onUpgrade={() => { setUrlPrompt(null); window.dispatchEvent(new CustomEvent('showProOverlay')); }}
        />
      )}

      {showUpgradeOverlay && (
        <Portal>
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[10003] flex items-center justify-center p-4"
            onClick={() => setShowUpgradeOverlay(false)}
          >
            <div
              className="bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl max-w-[800px] p-8 border border-gray-100 dark:border-neutral-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6 shadow-lg rotate-3 transform transition-transform hover:rotate-6 bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d]">
                  {upgradeForPrivate
                    ? <UserLockIcon size={32} className="text-white" />
                    : <Zap size={32} className="text-white" fill="currentColor" />}
                </div>
      
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2 tracking-tight">
                  {t('pro_upgrade_title')}
                </h2>
      
                <p className="text-gray-600 dark:text-gray-400 mb-8 leading-relaxed">
                  {upgradeForAudio ? t('pro_upgrade_private_audio_description') : upgradeForPrivate ? t('pro_upgrade_private_description') : t('pro_upgrade_description')}
                </p>
      
                <button
                  onClick={() => {
                    setShowUpgradeOverlay(false);
                    window.dispatchEvent(new CustomEvent('showProOverlay'));
                  }}
                  className="w-full text-white font-bold py-3.5 px-6 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 mb-4 shadow-lg bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d]"
                >
                  {t('pro_upgrade_cta')}
                </button>
      
                <button
                  onClick={() => setShowUpgradeOverlay(false)}
                  className="text-sm text-gray-400 dark:text-neutral-500 hover:text-gray-900 dark:hover:text-white transition-colors font-medium"
                >
                  {t('pro_upgrade_maybe_later')}
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}
      {showExclusiveOverlay && (
        <Portal>
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[10003] flex items-center justify-center p-4"
            onClick={() => setShowExclusiveOverlay(false)}
          >
            <div
              className="bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl max-w-[800px] p-8 border border-gray-100 dark:border-neutral-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6 shadow-lg rotate-3 transform transition-transform hover:rotate-6 bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d]">
                  <Zap size={32} className="text-white" fill="currentColor" />
                </div>

                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2 tracking-tight">
                  {t('pro_upgrade_title')}
                </h2>

                <p className="text-gray-600 dark:text-gray-400 mb-8 leading-relaxed">
                  {exclusiveKind === 'deep' ? t('exclusive_pro_deep_research') : exclusiveKind === 'pii' ? t('exclusive_pro_pii') : exclusiveKind === 'pro' ? t('exclusive_pro_model_requests') : t('exclusive_pro_model_access')}
                </p>

                <button
                  onClick={() => {
                    setShowExclusiveOverlay(false);
                    window.dispatchEvent(new CustomEvent('showProOverlay'));
                  }}
                  className="w-full text-white font-bold py-3.5 px-6 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 mb-4 shadow-lg bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d]"
                >
                  {t('pro_upgrade_cta')}
                </button>

                <button
                  onClick={() => setShowExclusiveOverlay(false)}
                  className="text-sm text-gray-400 dark:text-neutral-500 hover:text-gray-900 dark:hover:text-white transition-colors font-medium"
                >
                  {t('pro_upgrade_maybe_later')}
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </>
  );
} 