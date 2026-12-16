import { Preferences } from '@capacitor/preferences';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';

const isNative = Capacitor.isNativePlatform();
const FILES_DATA_FILE = 'files_data.json';

const memCache = new Map<string, string | null>();
const loadedKeys = new Set<string>();

export const capacitorStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      if (isNative) {
        if (loadedKeys.has(key)) {
          return memCache.get(key) ?? null;
        }
        const { value } = await Preferences.get({ key });
        memCache.set(key, value);
        loadedKeys.add(key);
        return value;
      } else {
        return localStorage.getItem(key);
      }
    } catch (error) {
      console.error(`Error getting ${key}:`, error);
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      if (loadedKeys.has(key) && memCache.get(key) === value) {
        return;
      }
      memCache.set(key, value);
      loadedKeys.add(key);
      if (isNative) {
        await Preferences.set({ key, value });
      } else {
        localStorage.setItem(key, value);
      }
    } catch (error) {
      console.error(`Error setting ${key}:`, error);
    }
  },

  async removeItem(key: string): Promise<void> {
    try {
      if (loadedKeys.has(key) && memCache.get(key) === null) {
        return;
      }
      memCache.set(key, null);
      loadedKeys.add(key);
      if (isNative) {
        await Preferences.remove({ key });
      } else {
        localStorage.removeItem(key);
      }
    } catch (error) {
      console.error(`Error removing ${key}:`, error);
    }
  },

  async clear(): Promise<void> {
    try {
      memCache.clear();
      loadedKeys.clear();
      if (isNative) {
        await Preferences.clear();
      } else {
        localStorage.clear();
      }
    } catch (error) {
      console.error('Error clearing storage:', error);
    }
  },

  async keys(): Promise<string[]> {
    try {
      if (isNative) {
        const { keys } = await Preferences.keys();
        return keys;
      } else {
        return Object.keys(localStorage);
      }
    } catch (error) {
      console.error('Error getting keys:', error);
      return [];
    }
  }
};

export async function migrateToCapacitorStorage(): Promise<void> {
  if (!isNative) {
    return;
  }

  try {
    const { value: migrated } = await Preferences.get({ key: '__storage_migrated_v1' });
    if (migrated === 'true') {
      return;
    }

    const keys = Object.keys(localStorage);
    for (const key of keys) {
      const value = localStorage.getItem(key);
      if (value) {
        await Preferences.set({ key, value });
      }
    }

    const { value: filesInPrefs } = await Preferences.get({ key: 'files' });
    if (filesInPrefs) {
      try {
        await Filesystem.writeFile({
          path: FILES_DATA_FILE,
          data: filesInPrefs,
          directory: Directory.Data,
          encoding: Encoding.UTF8,
          recursive: true,
        });
        await Preferences.remove({ key: 'files' });
      } catch (e) {
        console.error('Failed to migrate files to Filesystem:', e);
      }
    }

    localStorage.removeItem('pro_key');
    localStorage.removeItem('pro_subscription_type');

    await Preferences.set({ key: '__storage_migrated_v1', value: 'true' });
  } catch (error) {
    console.error('Migration failed:', error);
  }
}

export const unifiedStorage = {
  chats: {
    async get(): Promise<string | null> {
      return capacitorStorage.getItem('chats');
    },
    async set(value: string): Promise<void> {
      return capacitorStorage.setItem('chats', value);
    }
  },

  workspaces: {
    async get(): Promise<string | null> {
      return capacitorStorage.getItem('workspaces');
    },
    async set(value: string): Promise<void> {
      return capacitorStorage.setItem('workspaces', value);
    }
  },

  files: {
    async get(): Promise<string | null> {
      if (isNative) {
        if (loadedKeys.has('files')) {
          return memCache.get('files') ?? null;
        }
        try {
          const result = await Filesystem.readFile({
            path: FILES_DATA_FILE,
            directory: Directory.Data,
            encoding: Encoding.UTF8,
          });
          const value = result.data as string;
          memCache.set('files', value);
          loadedKeys.add('files');
          return value;
        } catch {
          memCache.set('files', null);
          loadedKeys.add('files');
          return null;
        }
      }
      return capacitorStorage.getItem('files');
    },
    async set(value: string): Promise<void> {
      if (isNative) {
        if (loadedKeys.has('files') && memCache.get('files') === value) {
          return;
        }
        memCache.set('files', value);
        loadedKeys.add('files');
        try {
          await Filesystem.writeFile({
            path: FILES_DATA_FILE,
            data: value,
            directory: Directory.Data,
            encoding: Encoding.UTF8,
            recursive: true,
          });
        } catch (error) {
          console.error('Error writing files to Filesystem:', error);
        }
        return;
      }
      return capacitorStorage.setItem('files', value);
    }
  },

  settings: {
    async get(key: string): Promise<string | null> {
      return capacitorStorage.getItem(key);
    },
    async set(key: string, value: string): Promise<void> {
      return capacitorStorage.setItem(key, value);
    },
    async remove(key: string): Promise<void> {
      return capacitorStorage.removeItem(key);
    }
  }
};
