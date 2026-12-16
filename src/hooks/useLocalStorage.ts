import { useState, useEffect, useRef, useCallback } from 'react';
import { Chat, Workspace, AISettings } from '../types';
import { storage, migrateFromLocalStorage } from '../utils/storage';
import { 
  scheduleSyncToCloud,
  syncChatUpsert,
  syncChatDelete,
  syncWorkspaceUpsert,
  syncWorkspaceDelete,
} from '../utils/cloudSync';
 
export function useChats() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const prevChatIdsRef = useRef<Set<string>>(new Set());

  const loadChats = async () => {
    await migrateFromLocalStorage();
    try {
      const stored = await storage.chats.get();
      if (stored) {
        const parsed = JSON.parse(stored);
        const loadedChats = parsed.map((chat: any) => ({
          ...chat,
          createdAt: new Date(chat.createdAt),
          updatedAt: new Date(chat.updatedAt),
          messages: chat.messages.map((msg: any) => ({
            ...msg,
            timestamp: new Date(msg.timestamp)
          }))
        }));
        loadedChats.sort((a: Chat, b: Chat) => b.updatedAt.getTime() - a.updatedAt.getTime());
        setChats(loadedChats);
        prevChatIdsRef.current = new Set(loadedChats.map((c: Chat) => c.id));
      } else {
        setChats([]);
        prevChatIdsRef.current = new Set();
      }
    } catch (error) {
      console.error('Error loading chats:', error);
      setChats([]);
    } finally {
      setIsLoaded(true);
    }
  };

  useEffect(() => {
    loadChats();
  }, []);

  useEffect(() => {
    const handleDataRestored = () => { loadChats(); };
    window.addEventListener('dataRestored', handleDataRestored);
    return () => window.removeEventListener('dataRestored', handleDataRestored);
  }, []);

  const saveChats = useCallback(async (newChats: Chat[]) => {
    const prevIds = prevChatIdsRef.current;
    const newIds = new Set(newChats.map(c => c.id));

    setChats(newChats);
    try {
      const serialized = JSON.stringify(newChats);
      await storage.chats.set(serialized);

      const deletedIds = [...prevIds].filter(id => !newIds.has(id));

      if (deletedIds.length > 0 && newChats.length === 0) {
        scheduleSyncToCloud();
      } else {
        if (deletedIds.length > 0) {
          for (const id of deletedIds) {
            syncChatDelete(id);
          }
        }

        if (newChats.length > 0 && newChats.length <= 5) {
          for (const chat of newChats) {
            syncChatUpsert(chat.id, JSON.stringify(chat));
          }
        } else if (newChats.length > 5) {
          const changedChats = newChats.filter(c => !prevIds.has(c.id));
          const existingChats = newChats.filter(c => prevIds.has(c.id));
          for (const chat of changedChats) {
            syncChatUpsert(chat.id, JSON.stringify(chat));
          }
          if (existingChats.length > 0 && deletedIds.length === 0) {
            const mostRecent = existingChats.reduce((a, b) =>
              b.updatedAt.getTime() > a.updatedAt.getTime() ? b : a
            );
            syncChatUpsert(mostRecent.id, JSON.stringify(mostRecent));
          }
        }
      }

      prevChatIdsRef.current = newIds;
    } catch (error) {
      console.error('Error saving chats:', error);
    }
  }, []);

  return { chats, saveChats, isLoaded };
}

export function useWorkspaces() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const prevWsIdsRef = useRef<Set<string>>(new Set());

  const loadWorkspaces = async () => {
    try {
      const stored = await storage.workspaces.get();
      if (stored) {
        const parsed = JSON.parse(stored);
        const loaded = parsed.map((workspace: any) => ({
          ...workspace,
          createdAt: new Date(workspace.createdAt)
        }));
        setWorkspaces(loaded);
        prevWsIdsRef.current = new Set(loaded.map((w: Workspace) => w.id));
      }
    } catch (error) {
      console.error('Error loading workspaces:', error);
    }
  };

  useEffect(() => {
    loadWorkspaces();
  }, []);

  useEffect(() => {
    const handleDataRestored = () => { loadWorkspaces(); };
    window.addEventListener('dataRestored', handleDataRestored);
    return () => window.removeEventListener('dataRestored', handleDataRestored);
  }, []);

  const saveWorkspaces = useCallback(async (newWorkspaces: Workspace[]) => {
    const prevIds = prevWsIdsRef.current;
    const newIds = new Set(newWorkspaces.map(w => w.id));

    setWorkspaces(newWorkspaces);
    try {
      await storage.workspaces.set(JSON.stringify(newWorkspaces));

      const deletedIds = [...prevIds].filter(id => !newIds.has(id));

      if (deletedIds.length > 0 && newWorkspaces.length === 0) {
        scheduleSyncToCloud();
      } else {
        if (deletedIds.length > 0) {
          for (const id of deletedIds) {
            syncWorkspaceDelete(id);
          }
        }
        for (const ws of newWorkspaces) {
          syncWorkspaceUpsert(ws.id, JSON.stringify(ws));
        }
      }

      prevWsIdsRef.current = newIds;
    } catch (error) {
      console.error('Error saving workspaces:', error);
    }
  }, []);

  return { workspaces, saveWorkspaces };
}

export function useFiles() {
  const [files, setFiles] = useState<Record<string, string>>({});

  useEffect(() => {
    const loadFiles = async () => {
      try {
        const stored = await storage.files.get();
        if (stored) {
          const parsed = JSON.parse(stored);
          setFiles(parsed);
        }
      } catch (error) {
        console.error('Error loading files:', error);
      }
    };

    const handleFilesUpdate = (event: CustomEvent) => {
      if (event.detail.files) {
        setFiles(event.detail.files);
      }
    };

    window.addEventListener('filesUpdated', handleFilesUpdate as EventListener);
    loadFiles();

    return () => {
      window.removeEventListener('filesUpdated', handleFilesUpdate as EventListener);
    };
  }, []);

  const saveFile = async (id: string, content: string) => {
    const newFiles = { ...files, [id]: content };
    setFiles(newFiles);
    
    try {
      await storage.files.set(JSON.stringify(newFiles));
    } catch (error) {
      console.error('Error saving file:', error);
    }
  };

  const getFile = (id: string) => {
    return files[id];
  };

  const deleteFile = async (id: string) => {
    const newFiles = { ...files };
    delete newFiles[id];
    setFiles(newFiles);
    
    try {
      await storage.files.set(JSON.stringify(newFiles));
    } catch (error) {
      console.error('Error deleting file:', error);
    }
  };

  return { files, saveFile, getFile, deleteFile };
}

export function useAISettings() {
  const [aiSettings, setAISettings] = useState<AISettings>(() => {
    return {
      endpoints: [
        {
          id: 'default',
          name: 'xPrivo',
          url: 'https://www.xprivo.com/v2/chat/completions',
          authorization: 'Bearer API_KEY_XPRIVO',
          models: ['xprivo'],
          enableWebSearch: false, 
          enableSafeWebSearch: true
        }
      ],
      selectedModel: 'xprivo'
    };
  });

  const changedRef = useRef(false);

  useEffect(() => {
    const loadAISettings = async () => {
      try {
        const stored = await storage.settings.get('aiSettings');
        if (stored && !changedRef.current) {
          const parsed = JSON.parse(stored);
          let migrated = false;
          for (const ep of parsed?.endpoints || []) {
            if (ep.url === 'https://www.xprivo.com/v1/chat/completions') { ep.url = 'https://www.xprivo.com/v2/chat/completions'; migrated = true; }
          }
          setAISettings(parsed);
          if (migrated) await storage.settings.set('aiSettings', JSON.stringify(parsed));
        }
      } catch (error) {
        console.error('Error loading AI settings:', error);
      }
    };

    const handleAISettingsUpdate = (event: CustomEvent) => {
      changedRef.current = true;
      setAISettings(event.detail.settings);
    };

    window.addEventListener('aiSettingsUpdated', handleAISettingsUpdate as EventListener);
    loadAISettings();

    return () => {
      window.removeEventListener('aiSettingsUpdated', handleAISettingsUpdate as EventListener);
    };
  }, []);

  const saveAISettings = useCallback(async (newSettings: AISettings) => {
    changedRef.current = true;
    setAISettings(newSettings);
    
    try {
      await storage.settings.set('aiSettings', JSON.stringify(newSettings));

      window.dispatchEvent(new CustomEvent('aiSettingsUpdated', { 
        detail: { settings: newSettings }
      }));
    } catch (error) {
      console.error('Error saving AI settings:', error);
    }
  }, []);

  return { aiSettings, saveAISettings };
}

export function useReadingScale() {
  const [readingScale, setReadingScale] = useState(1);

  useEffect(() => {
    const loadReadingScale = async () => {
      const stored = await storage.settings.get('readingScale');
      const parsed = stored ? Number(stored) : 1;
      if (Number.isFinite(parsed)) {
        setReadingScale(Math.min(1.5, Math.max(1, parsed)));
      }
    };

    const handleReadingScaleUpdate = (event: CustomEvent) => {
      if (typeof event.detail.scale === 'number') {
        setReadingScale(event.detail.scale);
      }
    };

    window.addEventListener('readingScaleChanged', handleReadingScaleUpdate as EventListener);
    loadReadingScale();
    return () => window.removeEventListener('readingScaleChanged', handleReadingScaleUpdate as EventListener);
  }, []);

  const saveReadingScale = async (scale: number) => {
    const nextScale = Math.min(1.5, Math.max(1, scale));
    setReadingScale(nextScale);
    await storage.settings.set('readingScale', nextScale.toString());
    window.dispatchEvent(new CustomEvent('readingScaleChanged', { detail: { scale: nextScale } }));
  };

  return { readingScale, saveReadingScale };
}

export function useDateSetting() {
  const [useCurrentDate, setUseCurrentDate] = useState(true);

  useEffect(() => {
    const loadDateSetting = async () => {
      try {
        const stored = await storage.settings.get('useCurrentDate');
        if (stored !== null) {
          setUseCurrentDate(stored !== 'false');
        }
      } catch (error) {
        console.error('Error loading date setting:', error);
      }
    };

    const handleDateSettingUpdate = (event: CustomEvent) => {
      if (typeof event.detail.enabled === 'boolean') {
        setUseCurrentDate(event.detail.enabled);
      }
    };

    window.addEventListener('dateSettingChanged', handleDateSettingUpdate as EventListener);
    loadDateSetting();

    return () => {
      window.removeEventListener('dateSettingChanged', handleDateSettingUpdate as EventListener);
    };
  }, []);

  const saveDateSetting = async (enabled: boolean) => {
    setUseCurrentDate(enabled);
    try {
      await storage.settings.set('useCurrentDate', enabled.toString());
      window.dispatchEvent(new CustomEvent('dateSettingChanged', { 
        detail: { enabled }
      }));
    } catch (error) {
      console.error('Error saving date setting:', error);
    }
  };

  return { useCurrentDate, saveDateSetting };
}