import {
  encryptBinary, decryptBinary, initialDecrypt,
  extractSaltFromEnvelope, deriveKeyForDecryption,
  getCachedKey, getCachedSalt, setCachedKey, clearCachedKey,
} from './encryption';
import { capacitorStorage } from './capacitorStorage';
import { secureStorage } from './secureStorage';
import { storage } from './storage';
import { SETUP_CONFIG } from '../config/setup';

const SYNC_DEBOUNCE_MS = 1500;

export async function getCloudSyncEndpoint(): Promise<string> {
  const customUrl = await capacitorStorage.getItem('custom_cloud_endpoint');
  return customUrl || SETUP_CONFIG.cloudSync?.defaultEndpoint || 'https://www.xprivo.com/auth/cloudsync';
}
const MAX_CONCURRENT_UPLOADS = 4;

function generateBlobId(): string {
  const arr = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

interface ManifestEntry {
  version: number;
  updatedAt: string;
  size: number;
  blobId: string;
}
 
interface SyncManifest {
  schemaVersion: number;
  entries: Record<string, ManifestEntry>;
}

interface PresignedUrlResponse {
  success: boolean;
  upload_url?: string;
  download_url?: string;
  delete_url?: string;
  error?: string;
}

type SyncCategory = 'chats' | 'workspaces' | 'experts' | 'storage' | 'settings' | 'bookmarks';

interface DirtyItem {
  category: SyncCategory;
  id: string;
  action: 'upsert' | 'delete';
  data?: string;
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;
let autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
let isSyncing = false;
let pendingSync = false;

function debouncedSync(): void {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    executeSyncIfIdle();
  }, SYNC_DEBOUNCE_MS);
}

async function executeSyncIfIdle(): Promise<void> {
  if (isSyncing) {
    pendingSync = true;
    return;
  }
  isSyncing = true;
  try {
    await syncDirtyItems();
  } finally {
    isSyncing = false;
    if (pendingSync) {
      pendingSync = false;
      debouncedSync();
    }
  }
}

async function getProKey(): Promise<string | null> {
  const customKey = await capacitorStorage.getItem('custom_cloud_key');
  if (customKey) return customKey;
  
  const setupKey = SETUP_CONFIG.cloudSync?.defaultKey;
  if (setupKey) return setupKey;
  
  return capacitorStorage.getItem('pro_key');
}

async function getMasterPassword(): Promise<string | null> {
  return secureStorage.getMasterPassword();
}

export async function isCloudSyncActive(): Promise<boolean> {
  const password = await getMasterPassword();
  const proKey = await getProKey();
  return !!(password && proKey);
}

export async function activateCloudSync(masterPassword: string, keepSignedIn: boolean = true): Promise<void> {
  await secureStorage.saveMasterPassword(masterPassword, keepSignedIn);
  window.dispatchEvent(new CustomEvent('cloudSyncStatusChanged'));
}

export async function deactivateCloudSync(): Promise<void> {
  await secureStorage.removeMasterPassword();
  await capacitorStorage.removeItem('cloud_last_sync');
  clearCachedKey();
  clearDirtyQueue();
  if (autoSyncTimer) { clearTimeout(autoSyncTimer); autoSyncTimer = null; }
  window.dispatchEvent(new CustomEvent('cloudSyncStatusChanged'));
}

const SEARCH_SETTINGS_KEYS = [
  'search_show_result_images',
  'search_show_autosuggestions',
  'search_show_places',
  'search_include_news',
  'search_include_sports',
  'search_open_links_new_tab',
  'search_language',
  'search_show_query_in_url',
] as const;

export function getSearchEngineSettings(): Record<string, string | null> {
  const settings: Record<string, string | null> = {};
  for (const key of SEARCH_SETTINGS_KEYS) {
    settings[key] = localStorage.getItem(key);
  }
  return settings;
}

export function applySearchEngineSettings(settings: Record<string, string | null>): void {
  for (const key of SEARCH_SETTINGS_KEYS) {
    if (key in settings) {
      const val = settings[key];
      if (val === null) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, val);
      }
    }
  }
  window.dispatchEvent(new CustomEvent('searchSettingsRestored'));
}

export function syncSearchSettings(): void {
  isCloudSyncActive().then(active => {
    if (active) markDirty('settings', 'search', 'upsert');
  });
}

export interface EcoStatsCloudData {
  co2StatsEnabled?: boolean;
  protectedDataEnabled?: boolean;
  co2CloudSync?: boolean;
  protectedDataCloudSync?: boolean;
  totalCo2Saved?: number;
  totalProtectedData?: number;
  e2eeGlobal?: boolean;
  chatTitleInTab?: boolean;
}

async function getEcoStatsBlobJson(): Promise<string> {
  let memory: unknown;
  try { memory = await (await import('./memory')).getMemorySnapshot(); } catch { }
  let location: unknown;
  try { location = await (await import('./location')).getLocationSnapshot(); } catch { }
  return JSON.stringify({ ...getEcoStatsCloudData(), ...(memory ? { memory } : {}), ...(location ? { location } : {}) });
}

export function getEcoStatsCloudData(): EcoStatsCloudData {
  const raw = localStorage.getItem('eco_stats_cloud');
  return raw ? JSON.parse(raw) : {};
}

export function applyEcoStatsCloudData(data: EcoStatsCloudData): void {
  localStorage.setItem('eco_stats_cloud', JSON.stringify(data));
  window.dispatchEvent(new CustomEvent('ecoStatsCloudChanged'));
}

export function syncEcoStats(): void {
  isCloudSyncActive().then(active => {
    if (active) markDirty('settings', 'eco_stats', 'upsert');
  });
}

export function syncBookmarks(): void {
  isCloudSyncActive().then(active => {
    if (active) markDirty('bookmarks', 'all', 'upsert');
  });
}

export function syncChatUpsert(chatId: string, chatData?: string): void {
  isCloudSyncActive().then(active => {
    if (active) markDirty('chats', chatId, 'upsert', chatData);
  });
}

export function syncChatDelete(chatId: string): void {
  isCloudSyncActive().then(active => {
    if (active) markDirty('chats', chatId, 'delete');
  });
}

export function syncAllChatsDeleted(chatIds: string[]): void {
  isCloudSyncActive().then(active => {
    if (!active) return;
    for (const id of chatIds) {
      markDirty('chats', id, 'delete');
    }
  });
}

export function syncWorkspaceUpsert(wsId: string, wsData?: string): void {
  isCloudSyncActive().then(active => {
    if (active) markDirty('workspaces', wsId, 'upsert', wsData);
  });
}

export function syncWorkspaceDelete(wsId: string): void {
  isCloudSyncActive().then(active => {
    if (active) markDirty('workspaces', wsId, 'delete');
  });
}

export function syncAllWorkspacesDeleted(wsIds: string[]): void {
  isCloudSyncActive().then(active => {
    if (!active) return;
    for (const id of wsIds) {
      markDirty('workspaces', id, 'delete');
    }
  });
}

async function ensureCryptoKey(): Promise<{ key: CryptoKey; salt: Uint8Array }> {
  const existing = getCachedKey();
  const existingSalt = getCachedSalt();
  if (existing && existingSalt) return { key: existing, salt: existingSalt };

  const password = await getMasterPassword();
  if (!password) throw new Error('No master password');

  const manifestBytes = await downloadRawObject('manifest.bin');
  if (manifestBytes) {
    const salt = extractSaltFromEnvelope(manifestBytes);
    const key = await deriveKeyForDecryption(password, salt);
    setCachedKey(key, salt);
    return { key, salt };
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKeyForDecryption(password, salt);
  setCachedKey(key, salt);
  return { key, salt };
}

async function requestPresignedUrl(
  action: 'upload' | 'download' | 'delete',
  objectKey: string,
  contentLength?: number
): Promise<PresignedUrlResponse> {
  const proKey = await getProKey();
  if (!proKey) throw new Error('No PRO key found');

  const body: Record<string, unknown> = { action, object_key: objectKey, pro_key: proKey };
  if (contentLength !== undefined) body.content_length = contentLength;

  const endpoint = await getCloudSyncEndpoint();
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => null);
  if (data?.error?.includes('limit_reached')) {
    window.dispatchEvent(new CustomEvent('storageLimitReached', { detail: data.error }));
  }

  if (!response.ok) throw new Error(data?.error || `Server error: ${response.status}`);
  return data;
}

async function uploadRawObject(objectKey: string, data: Uint8Array): Promise<void> {
  const { success, upload_url, error } = await requestPresignedUrl('upload', objectKey, data.byteLength);
  if (!success || !upload_url) throw new Error(error || 'Failed to get upload URL');

  const resp = await fetch(upload_url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': data.byteLength.toString(),
    },
    body: data,
  });
  if (!resp.ok) throw new Error(`Upload failed: ${resp.status}`);
}

async function downloadRawObject(objectKey: string): Promise<Uint8Array | null> {
  try {
    const { success, download_url, error } = await requestPresignedUrl('download', objectKey);
    if (!success || !download_url) {
      if (error === 'not_found') return null;
      return null;
    }

    const resp = await fetch(download_url);
    if (resp.status === 404 || resp.status === 403) return null;
    if (!resp.ok) return null;

    const buffer = await resp.arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

async function deleteRemoteObject(objectKey: string): Promise<void> {
  try {
    const response = await requestPresignedUrl('delete', objectKey);
    if (response && response.success && response.delete_url) {
      await fetch(response.delete_url, { method: 'DELETE' });
    }
  } catch (e) {
    console.error('Failed to delete remote object:', objectKey);
  }
}

async function downloadManifest(key: CryptoKey): Promise<SyncManifest> {
  const data = await downloadRawObject('manifest.bin');
  if (!data) return { schemaVersion: 2, entries: {} };

  try {
    const json = await decryptBinary(data, key);
    return JSON.parse(json) as SyncManifest;
  } catch {
    return { schemaVersion: 2, entries: {} };
  }
}

async function uploadManifest(manifest: SyncManifest, key: CryptoKey, salt: Uint8Array): Promise<void> {
  manifest.schemaVersion = 2;
  const json = JSON.stringify(manifest);
  const encrypted = await encryptBinary(json, key, salt);
  await uploadRawObject('manifest.bin', encrypted);
}

const dirtyQueue: Map<string, DirtyItem> = new Map();

function clearDirtyQueue(): void {
  dirtyQueue.clear();
}

export function markDirty(category: SyncCategory, id: string, action: 'upsert' | 'delete', data?: string): void {
  const queueKey = `${category}/${id}`;
  dirtyQueue.set(queueKey, { category, id, action, data });
  debouncedSync();
}

async function syncDirtyItems(): Promise<void> {
  if (dirtyQueue.size === 0) return;

  const active = await isCloudSyncActive();
  if (!active) return;

  const { key, salt } = await ensureCryptoKey();
  const manifest = await downloadManifest(key);

  const items = Array.from(dirtyQueue.values());
  dirtyQueue.clear();

  const hasStorageDirty = items.some(i => i.category === 'storage' && i.id === 'all');

  for (let i = 0; i < items.length; i += MAX_CONCURRENT_UPLOADS) {
    const batch = items.slice(i, i + MAX_CONCURRENT_UPLOADS);
    await Promise.all(batch.map(item => processDirtyItem(item, key, salt, manifest)));
  }

  if (hasStorageDirty) {
    await uploadFileBlobsForDirtyStorage(key, salt, manifest);
  }

  await uploadManifest(manifest, key, salt);
  const now = new Date().toISOString();
  await capacitorStorage.setItem('cloud_last_sync', now);
  window.dispatchEvent(new CustomEvent('cloudSyncStatusChanged'));
}

async function processDirtyItem(
  item: DirtyItem,
  key: CryptoKey,
  salt: Uint8Array,
  manifest: SyncManifest
): Promise<void> {
  const manifestKey = `${item.category}/${item.id}`;
  
  if (item.action === 'delete') {
    const existingBlobId = manifest.entries[manifestKey]?.blobId;
    if (existingBlobId) {
        await deleteRemoteObject(`blobs/${existingBlobId}.bin`);
    }
    delete manifest.entries[manifestKey];
    return;
  }

  let data = item.data;
  if (!data) {
    data = await loadLocalItemData(item.category, item.id);
    if (!data) return;
  }

  const encrypted = await encryptBinary(data, key, salt);
  const blobId = manifest.entries[manifestKey]?.blobId || generateBlobId();
  
  await uploadRawObject(`blobs/${blobId}.bin`, encrypted);

  manifest.entries[manifestKey] = {
    version: (manifest.entries[manifestKey]?.version || 0) + 1,
    updatedAt: new Date().toISOString(),
    size: encrypted.byteLength,
    blobId,
  };
}

async function loadLocalItemData(category: SyncCategory, id: string): Promise<string | null> {
  switch (category) {
    case 'chats': {
      const raw = await storage.chats.get();
      if (!raw) return null;
      const chats = JSON.parse(raw);
      const chat = chats.find((c: { id: string }) => c.id === id);
      return chat ? JSON.stringify(chat) : null;
    }
    case 'workspaces': {
      const raw = await storage.workspaces.get();
      if (!raw) return null;
      const workspaces = JSON.parse(raw);
      const ws = workspaces.find((w: { id: string }) => w.id === id);
      return ws ? JSON.stringify(ws) : null;
    }
    case 'experts': {
      const { expertStore } = await import('./expertsStorage');
      const raw = await expertStore.getItem<string>('experts');
      if (!raw) return null;
      const experts = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const expert = experts.find((e: { id: string }) => e.id === id);
      return expert ? JSON.stringify(expert) : null;
    }
    case 'storage': {
      if (id === 'shared') {
        const { sharedStorageStore } = await import('./sharedStorage');
        const byMe = await sharedStorageStore.getItem<string>('shared_by_me');
        const withMe = await sharedStorageStore.getItem<string>('shared_with_me');
        const teamShare = await sharedStorageStore.getItem<string>('team_share');
        return JSON.stringify({ shared_by_me: byMe || '{}', shared_with_me: withMe || '{}', ...(teamShare ? { team_share: teamShare } : {}) });
      }
      const { storageStore } = await import('./userStorage');
      const raw = await storageStore.getItem<string>('storage_items');
      if (!raw) return null;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return JSON.stringify(parsed);
    }
    case 'settings': {
      if (id === 'eco_stats') return getEcoStatsBlobJson();
      if (id === 'doc_template') return (await import('./docTemplate')).getDocTemplateCloudJson();
      return JSON.stringify(getSearchEngineSettings());
    }
    case 'bookmarks': {
      const { getBookmarks } = await import('./browserTabStorage');
      const bookmarks = await getBookmarks();
      return JSON.stringify(bookmarks);
    }
  }
}

async function uploadFileBlobsForDirtyStorage(key: CryptoKey, salt: Uint8Array, manifest: SyncManifest): Promise<void> {
  try {
    const { storageStore } = await import('./userStorage');
    const { default: localforage } = await import('localforage');
    const { encryptRawBytes } = await import('./encryption');
    const blobStore = localforage.createInstance({ name: 'xPrivo_UserStorage', storeName: 'file_blobs' });
    const raw = await storageStore.getItem<string>('storage_items');
    if (!raw) return;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const allFiles: { id: string }[] = parsed.files || [];
    
    for (let i = 0; i < allFiles.length; i += MAX_CONCURRENT_UPLOADS) {
      const batch = allFiles.slice(i, i + MAX_CONCURRENT_UPLOADS);
      await Promise.all(batch.map(async (file) => {
        const manifestKey = `storage/blob_${file.id}`;
        if (manifest.entries[manifestKey]) return;
        
        try {
          const blob = await blobStore.getItem<ArrayBuffer>(file.id);
          if (!blob) return;
          const encryptedBlob = await encryptRawBytes(new Uint8Array(blob), key, salt);
          const blobId = generateBlobId();
          
          await uploadRawObject(`blobs/${blobId}.bin`, encryptedBlob);
          
          manifest.entries[manifestKey] = {
            version: 1,
            updatedAt: new Date().toISOString(),
            size: encryptedBlob.byteLength,
            blobId,
          };
        } catch {}
      }));
    }
  } catch {}
}

export async function activateAndSync(masterPassword: string, keepSignedIn: boolean = true): Promise<void> {
  await activateCloudSync(masterPassword, keepSignedIn);

  const manifestBytes = await downloadRawObject('manifest.bin');
  const hasData = !!manifestBytes;

  if (hasData) {
    const { key, salt } = await (async () => {
      const result = await initialDecrypt(manifestBytes!, masterPassword);
      setCachedKey(result.key, result.salt);
      return { key: result.key, salt: result.salt };
    })();

    const manifest: SyncManifest = JSON.parse(
      await decryptBinary(manifestBytes!, key)
    );

    await mergeCloudIntoLocal(manifest, key);
    await fullUpload();
  } else {
    await fullUpload();
  }

  window.dispatchEvent(new CustomEvent('dataRestored'));
}

async function mergeCloudIntoLocal(manifest: SyncManifest, key: CryptoKey): Promise<void> {
  const chatEntries = Object.keys(manifest.entries).filter(k => k.startsWith('chats/'));
  {
    const lastSyncRaw = await capacitorStorage.getItem('cloud_last_sync');
    const lastSyncTime = lastSyncRaw ? new Date(lastSyncRaw).getTime() : 0;

    const localRaw = await storage.chats.get();
    const localChats: { id: string; updatedAt?: string; createdAt?: string }[] = localRaw ? JSON.parse(localRaw) : [];

    const cloudManifestIds = new Set(chatEntries.map(e => e.replace('chats/', '')));

    const filteredLocalChats = localChats.filter(c => {
      if (cloudManifestIds.has(c.id)) return true;
      const chatTime = c.updatedAt
        ? new Date(c.updatedAt).getTime()
        : c.createdAt
          ? new Date(c.createdAt).getTime()
          : 0;
      return chatTime > lastSyncTime;
    });

    const localMap = new Map(filteredLocalChats.map(c => [c.id, c]));

    for (let i = 0; i < chatEntries.length; i += MAX_CONCURRENT_UPLOADS) {
      const batch = chatEntries.slice(i, i + MAX_CONCURRENT_UPLOADS);
      const results = await Promise.all(batch.map(async (entry) => {
        const blobId = manifest.entries[entry]?.blobId;
        if (!blobId) return null;
        
        const data = await downloadRawObject(`blobs/${blobId}.bin`);
        if (!data) return null;
        try {
          const json = await decryptBinary(data, key);
          return JSON.parse(json) as { id: string; updatedAt?: string };
        } catch { return null; }
      }));

      for (const cloudChat of results) {
        if (!cloudChat) continue;
        const local = localMap.get(cloudChat.id);
        if (!local) {
          localMap.set(cloudChat.id, cloudChat);
        } else {
          const cloudTime = cloudChat.updatedAt ? new Date(cloudChat.updatedAt).getTime() : 0;
          const localTime = local.updatedAt ? new Date(local.updatedAt).getTime() : 0;
          if (cloudTime > localTime) {
            localMap.set(cloudChat.id, cloudChat);
          }
        }
      }
    }
    const mergedChats = Array.from(localMap.values());
    mergedChats.sort((a, b) => {
      const timeA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const timeB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return timeB - timeA;
    });
    await storage.chats.set(JSON.stringify(mergedChats));
  }

  const wsEntries = Object.keys(manifest.entries).filter(k => k.startsWith('workspaces/'));
  {
    const lastSyncRaw = await capacitorStorage.getItem('cloud_last_sync');
    const lastSyncTime = lastSyncRaw ? new Date(lastSyncRaw).getTime() : 0;

    const localRaw = await storage.workspaces.get();
    const localWs: { id: string; createdAt?: string; updatedAt?: string }[] = localRaw ? JSON.parse(localRaw) : [];

    const cloudManifestWsIds = new Set(wsEntries.map(e => e.replace('workspaces/', '')));

    const filteredLocalWs = localWs.filter(w => {
      if (cloudManifestWsIds.has(w.id)) return true;
      const wsTime = w.updatedAt
        ? new Date(w.updatedAt).getTime()
        : w.createdAt
          ? new Date(w.createdAt).getTime()
          : 0;
      return wsTime > lastSyncTime;
    });

    const localMap = new Map(filteredLocalWs.map(w => [w.id, w]));

    for (let i = 0; i < wsEntries.length; i += MAX_CONCURRENT_UPLOADS) {
      const batch = wsEntries.slice(i, i + MAX_CONCURRENT_UPLOADS);
      const results = await Promise.all(batch.map(async (entry) => {
        const blobId = manifest.entries[entry]?.blobId;
        if (!blobId) return null;
        
        const data = await downloadRawObject(`blobs/${blobId}.bin`);
        if (!data) return null;
        try {
          const json = await decryptBinary(data, key);
          return JSON.parse(json) as { id: string };
        } catch { return null; }
      }));

      for (const cloudWs of results) {
        if (!cloudWs) continue;
        if (!localMap.has(cloudWs.id)) {
          localMap.set(cloudWs.id, cloudWs);
        }
      }
    }
    await storage.workspaces.set(JSON.stringify(Array.from(localMap.values())));
  }

  const expertEntries = Object.keys(manifest.entries).filter(k => k.startsWith('experts/'));
  {
    const lastSyncRaw = await capacitorStorage.getItem('cloud_last_sync');
    const lastSyncTime = lastSyncRaw ? new Date(lastSyncRaw).getTime() : 0;

    const { expertStore } = await import('./expertsStorage');
    const localRaw = await expertStore.getItem<string>('experts');
    const localExperts: { id: string; name?: string; instructions?: string; createdAt?: string }[] = localRaw
      ? (typeof localRaw === 'string' ? JSON.parse(localRaw) : localRaw)
      : [];

    const cloudManifestExpertIds = new Set(expertEntries.map(e => e.replace('experts/', '')));

    const filteredLocalExperts = localExperts.filter(e => {
      if (cloudManifestExpertIds.has(e.id)) return true;
      const expertTime = e.createdAt ? new Date(e.createdAt).getTime() : 0;
      return expertTime > lastSyncTime;
    });

    const localMap = new Map(filteredLocalExperts.map(e => [e.id, e]));
    const fingerprint = (e: { name?: string; instructions?: string }) =>
      `${(e.name || '').trim().toLowerCase()}::${(e.instructions || '').trim().toLowerCase()}`;
    const localFingerprints = new Set(filteredLocalExperts.map(e => fingerprint(e)));

    for (let i = 0; i < expertEntries.length; i += MAX_CONCURRENT_UPLOADS) {
      const batch = expertEntries.slice(i, i + MAX_CONCURRENT_UPLOADS);
      const results = await Promise.all(batch.map(async (entry) => {
        const blobId = manifest.entries[entry]?.blobId;
        if (!blobId) return null;
        
        const data = await downloadRawObject(`blobs/${blobId}.bin`);
        if (!data) return null;
        try {
          const json = await decryptBinary(data, key);
          return JSON.parse(json) as { id: string; name?: string; instructions?: string; createdAt?: string };
        } catch { return null; }
      }));

      for (const cloudExpert of results) {
        if (!cloudExpert) continue;
        if (localMap.has(cloudExpert.id)) continue;
        
        const fp = fingerprint(cloudExpert);
        if (localFingerprints.has(fp)) continue;
        
        localMap.set(cloudExpert.id, cloudExpert);
        localFingerprints.add(fp);
      }
    }
    await expertStore.setItem('experts', JSON.stringify(Array.from(localMap.values())));
  }

  if (manifest.entries['storage/all']) {
    const { storageStore } = await import('./userStorage');
    const blobId = manifest.entries['storage/all'].blobId;
    if (blobId) {
      const cloudBytes = await downloadRawObject(`blobs/${blobId}.bin`);
      if (cloudBytes) {
        try {
          const cloudJson = await decryptBinary(cloudBytes, key);
          const cloudData = JSON.parse(cloudJson);
          const localRaw = await storageStore.getItem<string>('storage_items');
          const localData = localRaw ? (typeof localRaw === 'string' ? JSON.parse(localRaw) : localRaw) : null;

          if (!localData || (localData.folders?.length === 0 && localData.files?.length === 0)) {
            await storageStore.setItem('storage_items', cloudJson);
          } else {
            const localFolders: { id: string }[] = localData.folders || [];
            const localFiles: { id: string }[] = localData.files || [];
            const cloudFolders: { id: string }[] = cloudData.folders || [];
            const cloudFiles: { id: string }[] = cloudData.files || [];

            const folderMap = new Map(localFolders.map(f => [f.id, f]));
            for (const cf of cloudFolders) {
              if (!folderMap.has(cf.id)) folderMap.set(cf.id, cf);
            }

            const fileMap = new Map(localFiles.map(f => [f.id, f]));
            for (const cf of cloudFiles) {
              if (!fileMap.has(cf.id)) fileMap.set(cf.id, cf);
            }

            const merged = {
              folders: Array.from(folderMap.values()),
              files: Array.from(fileMap.values()),
            };
            await storageStore.setItem('storage_items', JSON.stringify(merged));
          }
        } catch {}
      }
    }
  }


  if (manifest.entries['storage/shared']) {
    const { sharedStorageStore, getSharedWithMeData, refreshImportedFolder, getSharedByMeData, syncSharedByMeFolder } = await import('./sharedStorage');
    const blobId = manifest.entries['storage/shared'].blobId;
    
    if (blobId) {
      const cloudBytes = await downloadRawObject(`blobs/${blobId}.bin`);
      if (cloudBytes) {
        try {
          const cloudJson = await decryptBinary(cloudBytes, key);
          const cloudData = JSON.parse(cloudJson);
          if (cloudData.shared_by_me) {
            await sharedStorageStore.setItem('shared_by_me', typeof cloudData.shared_by_me === 'string' ? cloudData.shared_by_me : JSON.stringify(cloudData.shared_by_me));
          }
          if (cloudData.team_share) {
            await sharedStorageStore.setItem('team_share', typeof cloudData.team_share === 'string' ? cloudData.team_share : JSON.stringify(cloudData.team_share));
          }
          if (cloudData.shared_with_me) {
            await sharedStorageStore.setItem('shared_with_me', typeof cloudData.shared_with_me === 'string' ? cloudData.shared_with_me : JSON.stringify(cloudData.shared_with_me));
          }
        } catch {}
      }
    }

    try {
      const withMeData = await getSharedWithMeData();
      for (const imported of withMeData.imported) {
        const path = imported.sharePath || (imported as any).shareKey;
        const secret = imported.shareSecret || '';
        if (path && secret) {
          await refreshImportedFolder(path, secret).catch(() => {});
        }
      }
    } catch {}

    try {
      const byMeData = await getSharedByMeData();
      for (const folder of byMeData.folders || []) {
        await syncSharedByMeFolder(folder.id).catch(() => {});
      }
    } catch {}
  }

  const blobEntries = Object.keys(manifest.entries).filter(k => k.startsWith('storage/blob_'));
  if (blobEntries.length > 0) {
    const { default: localforage } = await import('localforage');
    const blobStore = localforage.createInstance({ name: 'xPrivo_UserStorage', storeName: 'file_blobs' });
    for (let i = 0; i < blobEntries.length; i += MAX_CONCURRENT_UPLOADS) {
      const batch = blobEntries.slice(i, i + MAX_CONCURRENT_UPLOADS);
      await Promise.all(batch.map(async (entry) => {
        const blobId = manifest.entries[entry]?.blobId;
        if (!blobId) return;
        
        const data = await downloadRawObject(`blobs/${blobId}.bin`);
        if (!data) return;
        try {
          const { decryptRawBytes } = await import('./encryption');
          const decrypted = await decryptRawBytes(data, key);
          const fileId = entry.replace('storage/blob_', '');
          await blobStore.setItem(fileId, decrypted.buffer);
        } catch {}
      }));
    }
  }

  if (manifest.entries['settings/eco_stats']) {
    const blobId = manifest.entries['settings/eco_stats'].blobId;
    if (blobId) {
      const cloudBytes = await downloadRawObject(`blobs/${blobId}.bin`);
      if (cloudBytes) {
        try {
          const cloudJson = await decryptBinary(cloudBytes, key);
          const cloudParsed: EcoStatsCloudData & { memory?: unknown; location?: unknown } = JSON.parse(cloudJson);
          const { memory: cloudMemory, location: cloudLocation, ...cloudEcoStats } = cloudParsed;
          try { await (await import('./memory')).applyMemorySnapshot(cloudMemory); } catch { }
          try { await (await import('./location')).applyLocationSnapshot(cloudLocation); } catch { }
          const localEcoStats = getEcoStatsCloudData();

          const merged: EcoStatsCloudData = {
            co2StatsEnabled: cloudEcoStats.co2StatsEnabled ?? localEcoStats.co2StatsEnabled,
            protectedDataEnabled: cloudEcoStats.protectedDataEnabled ?? localEcoStats.protectedDataEnabled,
            co2CloudSync: cloudEcoStats.co2CloudSync ?? localEcoStats.co2CloudSync ?? false,
            protectedDataCloudSync: cloudEcoStats.protectedDataCloudSync ?? localEcoStats.protectedDataCloudSync ?? false,
            totalCo2Saved: Math.max(cloudEcoStats.totalCo2Saved || 0, localEcoStats.totalCo2Saved || 0),
            totalProtectedData: Math.max(cloudEcoStats.totalProtectedData || 0, localEcoStats.totalProtectedData || 0),
            e2eeGlobal: cloudEcoStats.e2eeGlobal ?? localEcoStats.e2eeGlobal,
            chatTitleInTab: cloudEcoStats.chatTitleInTab ?? localEcoStats.chatTitleInTab,
          };

          applyEcoStatsCloudData(merged);

          await storage.settings.set('co2StatsEnabled', merged.co2StatsEnabled === false ? 'false' : 'true');
          await storage.settings.set('protectedDataEnabled', merged.protectedDataEnabled === false ? 'false' : 'true');
          await storage.settings.set('co2CloudSync', merged.co2CloudSync ? 'true' : 'false');
          await storage.settings.set('protectedDataCloudSync', merged.protectedDataCloudSync ? 'true' : 'false');
          if (merged.totalCo2Saved && merged.totalCo2Saved > 0) {
            await storage.settings.set('totalCo2Saved', String(merged.totalCo2Saved));
          }
          if (merged.totalProtectedData && merged.totalProtectedData > 0) {
            await storage.settings.set('totalProtectedData', String(merged.totalProtectedData));
          }
          if (typeof merged.e2eeGlobal === 'boolean') {
            await storage.settings.set('globalE2EE', merged.e2eeGlobal ? 'true' : 'false');
            window.dispatchEvent(new CustomEvent('globalE2EEChanged', { detail: { enabled: merged.e2eeGlobal } }));
          }
          if (typeof merged.chatTitleInTab === 'boolean') {
            await storage.settings.set('showChatTitleInTab', merged.chatTitleInTab ? 'true' : 'false');
            window.dispatchEvent(new CustomEvent('chatTitleInTabChanged', { detail: { enabled: merged.chatTitleInTab } }));
          }
          window.dispatchEvent(new CustomEvent('co2StatsChanged'));
          window.dispatchEvent(new CustomEvent('protectedDataChanged'));
        } catch {}
      }
    }
  }

  if (manifest.entries['settings/search']) {
    const blobId = manifest.entries['settings/search'].blobId;
    if (blobId) {
      const cloudBytes = await downloadRawObject(`blobs/${blobId}.bin`);
      if (cloudBytes) {
        try {
          const cloudJson = await decryptBinary(cloudBytes, key);
          const cloudSettings = JSON.parse(cloudJson);
          applySearchEngineSettings(cloudSettings);
        } catch {}
      }
    }
  }

  if (manifest.entries['settings/doc_template']) {
    const blobId = manifest.entries['settings/doc_template'].blobId;
    if (blobId) {
      const cloudBytes = await downloadRawObject(`blobs/${blobId}.bin`);
      if (cloudBytes) {
        try {
          const cloudJson = await decryptBinary(cloudBytes, key);
          const localIsNewer = await (await import('./docTemplate')).applyDocTemplateCloudJson(cloudJson);
          if (localIsNewer) markDirty('settings', 'doc_template', 'upsert');
        } catch {}
      }
    }
  }

  if (manifest.entries['bookmarks/all']) {
    const blobId = manifest.entries['bookmarks/all'].blobId;
    if (blobId) {
      const cloudBytes = await downloadRawObject(`blobs/${blobId}.bin`);
      if (cloudBytes) {
        try {
          const { getBookmarks, saveBookmarks } = await import('./browserTabStorage');
          const cloudJson = await decryptBinary(cloudBytes, key);
          const cloudBookmarks: { url: string; position?: number }[] = JSON.parse(cloudJson);
          const localBookmarks = await getBookmarks();
          const localMap = new Map(localBookmarks.map(b => [b.url, b]));

          for (const cb of cloudBookmarks) {
            if (!localMap.has(cb.url)) {
              localMap.set(cb.url, cb as any);
            }
          }

          const merged = Array.from(localMap.values());
          merged.sort((a, b) => (a.position || 0) - (b.position || 0));
          await saveBookmarks(merged);
          window.dispatchEvent(new CustomEvent('bookmarksRestored'));
        } catch {}
      }
    }
  }
}

async function fullUpload(): Promise<void> {
  const { key, salt } = await ensureCryptoKey();
  const oldManifest = await downloadManifest(key);
  const manifest: SyncManifest = { schemaVersion: 2, entries: {} };

  const chatsRaw = await storage.chats.get();
  if (chatsRaw) {
    const chats: { id: string }[] = JSON.parse(chatsRaw);
    for (let i = 0; i < chats.length; i += MAX_CONCURRENT_UPLOADS) {
      const batch = chats.slice(i, i + MAX_CONCURRENT_UPLOADS);
      await Promise.all(batch.map(async (chat) => {
        const data = JSON.stringify(chat);
        const encrypted = await encryptBinary(data, key, salt);
        const blobId = generateBlobId();
        await uploadRawObject(`blobs/${blobId}.bin`, encrypted);
        manifest.entries[`chats/${chat.id}`] = {
          version: 1,
          updatedAt: new Date().toISOString(),
          size: encrypted.byteLength,
          blobId,
        };
      }));
    }
  }

  const workspacesRaw = await storage.workspaces.get();
  if (workspacesRaw) {
    const workspaces: { id: string }[] = JSON.parse(workspacesRaw);
    for (let i = 0; i < workspaces.length; i += MAX_CONCURRENT_UPLOADS) {
      const batch = workspaces.slice(i, i + MAX_CONCURRENT_UPLOADS);
      await Promise.all(batch.map(async (ws) => {
        const data = JSON.stringify(ws);
        const encrypted = await encryptBinary(data, key, salt);
        const blobId = generateBlobId();
        await uploadRawObject(`blobs/${blobId}.bin`, encrypted);
        manifest.entries[`workspaces/${ws.id}`] = {
          version: 1,
          updatedAt: new Date().toISOString(),
          size: encrypted.byteLength,
          blobId,
        };
      }));
    }
  }

  try {
    const { expertStore } = await import('./expertsStorage');
    const raw = await expertStore.getItem<string>('experts');
    if (raw) {
      const experts: { id: string }[] = typeof raw === 'string' ? JSON.parse(raw) : raw;
      for (let i = 0; i < experts.length; i += MAX_CONCURRENT_UPLOADS) {
        const batch = experts.slice(i, i + MAX_CONCURRENT_UPLOADS);
        await Promise.all(batch.map(async (expert) => {
          const data = JSON.stringify(expert);
          const encrypted = await encryptBinary(data, key, salt);
          const blobId = generateBlobId();
          await uploadRawObject(`blobs/${blobId}.bin`, encrypted);
          manifest.entries[`experts/${expert.id}`] = {
            version: 1,
            updatedAt: new Date().toISOString(),
            size: encrypted.byteLength,
            blobId,
          };
        }));
      }
    }
  } catch {}

  try {
    const { storageStore } = await import('./userStorage');
    const raw = await storageStore.getItem<string>('storage_items');
    if (raw) {
      const data = typeof raw === 'string' ? raw : JSON.stringify(raw);
      const encrypted = await encryptBinary(data, key, salt);
      const storageBlobId = generateBlobId();
      await uploadRawObject(`blobs/${storageBlobId}.bin`, encrypted);
      manifest.entries['storage/all'] = {
        version: 1,
        updatedAt: new Date().toISOString(),
        size: encrypted.byteLength,
        blobId: storageBlobId,
      };

      const { encryptRawBytes } = await import('./encryption');
      const { default: localforage } = await import('localforage');
      const blobStore = localforage.createInstance({ name: 'xPrivo_UserStorage', storeName: 'file_blobs' });
      const parsedData = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const allFiles: { id: string }[] = parsedData.files || [];
      
      for (let i = 0; i < allFiles.length; i += MAX_CONCURRENT_UPLOADS) {
        const batch = allFiles.slice(i, i + MAX_CONCURRENT_UPLOADS);
        await Promise.all(batch.map(async (file) => {
          try {
            const blob = await blobStore.getItem<ArrayBuffer>(file.id);
            if (!blob) return;
            const encryptedBlob = await encryptRawBytes(new Uint8Array(blob), key, salt);
            const fileBlobId = generateBlobId();
            await uploadRawObject(`blobs/${fileBlobId}.bin`, encryptedBlob);
            manifest.entries[`storage/blob_${file.id}`] = {
              version: 1,
              updatedAt: new Date().toISOString(),
              size: encryptedBlob.byteLength,
              blobId: fileBlobId,
            };
          } catch {}
        }));
      }
    }
  } catch {}

  try {
    const { sharedStorageStore } = await import('./sharedStorage');
    const byMe = await sharedStorageStore.getItem<string>('shared_by_me');
    const withMe = await sharedStorageStore.getItem<string>('shared_with_me');
    const teamShare = await sharedStorageStore.getItem<string>('team_share');
    if (byMe || withMe || teamShare) {
      const data = JSON.stringify({ shared_by_me: byMe || '{}', shared_with_me: withMe || '{}', ...(teamShare ? { team_share: teamShare } : {}) });
      const encrypted = await encryptBinary(data, key, salt);
      const sharedBlobId = generateBlobId();
      await uploadRawObject(`blobs/${sharedBlobId}.bin`, encrypted);
      manifest.entries['storage/shared'] = {
        version: 1,
        updatedAt: new Date().toISOString(),
        size: encrypted.byteLength,
        blobId: sharedBlobId,
      };
    }
  } catch {}

  try {
    const settingsData = JSON.stringify(getSearchEngineSettings());
    const encrypted = await encryptBinary(settingsData, key, salt);
    const settingsBlobId = generateBlobId();
    await uploadRawObject(`blobs/${settingsBlobId}.bin`, encrypted);
    manifest.entries['settings/search'] = {
      version: 1,
      updatedAt: new Date().toISOString(),
      size: encrypted.byteLength,
      blobId: settingsBlobId,
    };
  } catch {}

  try {
    const ecoData = await getEcoStatsBlobJson();
    const ecoEncrypted = await encryptBinary(ecoData, key, salt);
    const ecoBlobId = generateBlobId();
    await uploadRawObject(`blobs/${ecoBlobId}.bin`, ecoEncrypted);
    manifest.entries['settings/eco_stats'] = {
      version: 1,
      updatedAt: new Date().toISOString(),
      size: ecoEncrypted.byteLength,
      blobId: ecoBlobId,
    };
  } catch {}

  try {
    const tplJson = await (await import('./docTemplate')).getDocTemplateCloudJson();
    if (tplJson) {
      const tplEncrypted = await encryptBinary(tplJson, key, salt);
      const tplBlobId = generateBlobId();
      await uploadRawObject(`blobs/${tplBlobId}.bin`, tplEncrypted);
      manifest.entries['settings/doc_template'] = {
        version: 1,
        updatedAt: new Date().toISOString(),
        size: tplEncrypted.byteLength,
        blobId: tplBlobId,
      };
    }
  } catch {}

  try {
    const { getBookmarks } = await import('./browserTabStorage');
    const bookmarks = await getBookmarks();
    if (bookmarks.length > 0) {
      const bookmarksData = JSON.stringify(bookmarks);
      const encrypted = await encryptBinary(bookmarksData, key, salt);
      const bookmarksBlobId = generateBlobId();
      await uploadRawObject(`blobs/${bookmarksBlobId}.bin`, encrypted);
      manifest.entries['bookmarks/all'] = {
        version: 1,
        updatedAt: new Date().toISOString(),
        size: encrypted.byteLength,
        blobId: bookmarksBlobId,
      };
    }
  } catch {}


  const orphanedKeys = Object.keys(oldManifest.entries).filter(k => !manifest.entries[k]);
  if (orphanedKeys.length > 0) {
    for (let i = 0; i < orphanedKeys.length; i += MAX_CONCURRENT_UPLOADS) {
      const batch = orphanedKeys.slice(i, i + MAX_CONCURRENT_UPLOADS);
      await Promise.all(batch.map(k => {
        const oldBlobId = oldManifest.entries[k]?.blobId;
        if (oldBlobId) return deleteRemoteObject(`blobs/${oldBlobId}.bin`).catch(() => {});
        return Promise.resolve();
      }));
    }
  }

  await uploadManifest(manifest, key, salt);
  const now = new Date().toISOString();
  await capacitorStorage.setItem('cloud_last_sync', now);
  window.dispatchEvent(new CustomEvent('cloudSyncStatusChanged'));
}

export async function syncToCloud(): Promise<void> {
  if (isSyncing) {
    pendingSync = true;
    return;
  }
  isSyncing = true;

  try {
    const active = await isCloudSyncActive();
    if (!active) throw new Error('Cloud sync not activated');
    
    const { key } = await ensureCryptoKey();
    const manifest = await downloadManifest(key);
    await mergeCloudIntoLocal(manifest, key);
    
    await syncDirtyItems();
    
    window.dispatchEvent(new CustomEvent('storageDataChanged'));
    window.dispatchEvent(new CustomEvent('dataRestored'));
  } finally {
    isSyncing = false;
    if (pendingSync) {
      pendingSync = false;
      debouncedSync();
    }
  }
}

const AUTO_SYNC_DEBOUNCE_MS = 2000;

export function scheduleSyncToCloud(): void {
  debouncedSync();
}

export async function flushPendingSync(): Promise<void> {
  if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
  if (autoSyncTimer) { clearTimeout(autoSyncTimer); autoSyncTimer = null; }
  if (dirtyQueue.size > 0 && !isSyncing) {
    await syncDirtyItems();
  }
}

export async function restoreFromCloud(masterPassword: string, keepSignedIn: boolean = true): Promise<boolean> {
  const proKey = await getProKey();
  if (!proKey) throw new Error('No PRO key found');

  const manifestBytes = await downloadRawObject('manifest.bin');
  if (!manifestBytes) return false;

  const { key, salt } = await (async () => {
    const result = await initialDecrypt(manifestBytes, masterPassword);
    setCachedKey(result.key, result.salt);
    return { key: result.key, salt: result.salt };
  })();

  const manifest: SyncManifest = JSON.parse(
    await decryptBinary(manifestBytes, key)
  );

  await mergeCloudIntoLocal(manifest, key);
  await activateCloudSync(masterPassword, keepSignedIn);
  await fullUpload();
  window.dispatchEvent(new CustomEvent('dataRestored'));
  return true;
}

export async function cloudHasData(): Promise<boolean> {
  const manifestBytes = await downloadRawObject('manifest.bin');
  return !!manifestBytes;
}

export async function deleteAllCloudData(): Promise<void> {
  let objectKeys: string[] = ['manifest.bin'];

  try {
    const { key } = await ensureCryptoKey();
    const manifest = await downloadManifest(key);
    objectKeys = [
      ...Object.keys(manifest.entries)
         .map(k => manifest.entries[k].blobId ? `blobs/${manifest.entries[k].blobId}.bin` : null)
         .filter(Boolean) as string[],
      'manifest.bin',
    ];
  } catch {
    objectKeys = ['manifest.bin'];
  }

  await Promise.all(objectKeys.map(obj => deleteRemoteObject(obj).catch(() => {})));
  await resetUsageCounters().catch(() => {});
  await deactivateCloudSync();
}

async function resetUsageCounters(): Promise<void> {
  const proKey = await getProKey();
  if (!proKey) return;
  const endpoint = await getCloudSyncEndpoint();
  await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'reset_usage', object_key: '', pro_key: proKey }),
  }).catch(() => {});
}

export async function getLastSyncTime(): Promise<string | null> {
  return capacitorStorage.getItem('cloud_last_sync');
}

export async function syncPrivateStorageFromCloud(): Promise<boolean> {
  const active = await isCloudSyncActive();
  if (!active) return false;

  try {
    const { key } = await ensureCryptoKey();
    const manifest = await downloadManifest(key);
    const storageEntry = manifest.entries['storage/all'];
    if (!storageEntry || !storageEntry.blobId) return false;

    const cloudBytes = await downloadRawObject(`blobs/${storageEntry.blobId}.bin`);
    if (!cloudBytes) return false;

    const cloudJson = await decryptBinary(cloudBytes, key);
    const cloudData = JSON.parse(cloudJson);
    const { storageStore } = await import('./userStorage');
    const localRaw = await storageStore.getItem<string>('storage_items');
    const localData = localRaw ? (typeof localRaw === 'string' ? JSON.parse(localRaw) : localRaw) : { folders: [], files: [] };

    const localFolders: { id: string }[] = localData.folders || [];
    const localFiles: { id: string }[] = localData.files || [];
    const cloudFolders: { id: string }[] = cloudData.folders || [];
    const cloudFiles: { id: string }[] = cloudData.files || [];

    const folderMap = new Map(localFolders.map(f => [f.id, f]));
    for (const cf of cloudFolders) {
      if (!folderMap.has(cf.id)) folderMap.set(cf.id, cf);
      else folderMap.set(cf.id, cf);
    }

    const localFileIds = new Set(localFiles.map(f => f.id));
    const fileMap = new Map(localFiles.map(f => [f.id, f]));
    for (const cf of cloudFiles) {
      if (!fileMap.has(cf.id)) fileMap.set(cf.id, cf);
      else fileMap.set(cf.id, cf);
    }

    const merged = {
      folders: Array.from(folderMap.values()),
      files: Array.from(fileMap.values()),
    };
    await storageStore.setItem('storage_items', JSON.stringify(merged));

    const { default: localforage } = await import('localforage');
    const { decryptRawBytes } = await import('./encryption');
    const blobStore = localforage.createInstance({ name: 'xPrivo_UserStorage', storeName: 'file_blobs' });
    const allMergedFiles: { id: string }[] = merged.files;
    
    for (let i = 0; i < allMergedFiles.length; i += MAX_CONCURRENT_UPLOADS) {
      const batch = allMergedFiles.slice(i, i + MAX_CONCURRENT_UPLOADS);
      await Promise.all(batch.map(async (file) => {
        try {
          const existing = await blobStore.getItem<ArrayBuffer>(file.id);
          if (existing) return;
          
          const fileBlobEntry = manifest.entries[`storage/blob_${file.id}`];
          if (!fileBlobEntry || !fileBlobEntry.blobId) return;

          const data = await downloadRawObject(`blobs/${fileBlobEntry.blobId}.bin`);
          if (!data) return;
          const decrypted = await decryptRawBytes(data, key);
          await blobStore.setItem(file.id, decrypted.buffer);
        } catch {}
      }));
    }

    window.dispatchEvent(new CustomEvent('storageDataChanged'));
    return true;
  } catch {
    return false;
  }
}