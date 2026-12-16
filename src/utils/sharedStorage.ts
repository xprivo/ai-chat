import localforage from 'localforage';
import { capacitorStorage } from './capacitorStorage';
import { SETUP_CONFIG } from '../config/setup';
import { getCloudSyncEndpoint } from './cloudSync';

export interface SharedFolder {
  id: string;
  name: string;
  sharePath: string;
  shareSecret: string;
  createdAt: string;
  createdBy: string;
  canAddFiles: 'only_me' | 'everyone';
  canDelete: 'only_me' | 'everyone';
  teamOnly?: number;
  teamGroup?: string;
}

export interface SharedFile {
  id: string;
  folderId: string;
  name: string;
  type: 'document' | 'image';
  mimeType: string;
  size: number;
  createdAt: string;
  addedBy: string;
}

export interface SharedFolderPayload {
  folder: Omit<SharedFolder, 'sharePath' | 'shareSecret'>;
  files: SharedFile[];
}

export interface SharedByMeData {
  folders: SharedFolder[];
  files: SharedFile[];
}

export interface ImportedSharedFolder {
  sharePath: string;
  shareSecret: string;
  addedAt: string;
  team?: { from: string; ref: string; gid?: string };
}

export interface SharedWithMeData {
  imported: ImportedSharedFolder[];
}

export interface CachedSharedFolder {
  folder: SharedFolder;
  files: SharedFile[];
  cachedAt: string;
}

export const sharedStorageStore = localforage.createInstance({
  name: 'xPrivo_SharedStorage',
  storeName: 'shared_storage'
});

export const sharedBlobStore = localforage.createInstance({
  name: 'xPrivo_SharedStorage',
  storeName: 'shared_blobs'
});

function generateId(): string {
  return `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function generateHex(bytes: number): string {
  const arr = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function generateShareCredentials(): { sharePath: string; shareSecret: string } {
  return {
    sharePath: generateHex(16),
    shareSecret: generateHex(16),
  };
}

export function formatShareLink(sharePath: string, shareSecret: string): string {
  return `${sharePath}-${shareSecret}`;
}

export function parseShareLink(link: string): { sharePath: string; shareSecret: string } | null {
  const clean = link.trim();
  if (clean.length !== 65 || clean[32] !== '-') return null;
  const sharePath = clean.slice(0, 32);
  const shareSecret = clean.slice(33);
  if (!/^[a-f0-9]{32}$/.test(sharePath) || !/^[a-f0-9]{32}$/.test(shareSecret)) return null;
  return { sharePath, shareSecret };
}

function notifySharedDirty(): void {
  import('./cloudSync').then(({ markDirty, isCloudSyncActive }) => {
    isCloudSyncActive().then(active => {
      if (active) markDirty('storage', 'shared', 'upsert');
    });
  }).catch(() => {});
}

async function getProKey(): Promise<string | null> {
  const customKey = await capacitorStorage.getItem('custom_cloud_key');
  if (customKey) return customKey;
  
  const setupKey = SETUP_CONFIG.cloudSync?.defaultKey;
  if (setupKey) return setupKey;
  
  return capacitorStorage.getItem('pro_key');
}

async function deriveKeyFromSecret(shareSecret: string): Promise<{ key: CryptoKey; salt: Uint8Array }> {
  const encoder = new TextEncoder();
  const salt = encoder.encode(shareSecret.padEnd(16, '0').slice(0, 16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(shareSecret),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  return { key, salt };
}

async function encryptSharedData(plaintext: string, shareSecret: string): Promise<Uint8Array> {
  const { key, salt } = await deriveKeyFromSecret(shareSecret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  const result = new Uint8Array(16 + 12 + ciphertext.byteLength);
  result.set(salt, 0);
  result.set(iv, 16);
  result.set(new Uint8Array(ciphertext), 28);
  return result;
}

async function decryptSharedData(data: Uint8Array, shareSecret: string): Promise<string> {
  const { key } = await deriveKeyFromSecret(shareSecret);
  const iv = data.slice(16, 28);
  const ciphertext = data.slice(28);
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return new TextDecoder().decode(decrypted);
}

async function encryptSharedBlob(data: Uint8Array, shareSecret: string): Promise<Uint8Array> {
  const { key, salt } = await deriveKeyFromSecret(shareSecret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  const result = new Uint8Array(16 + 12 + ciphertext.byteLength);
  result.set(salt, 0);
  result.set(iv, 16);
  result.set(new Uint8Array(ciphertext), 28);
  return result;
}

async function decryptSharedBlob(data: Uint8Array, shareSecret: string): Promise<Uint8Array> {
  const { key } = await deriveKeyFromSecret(shareSecret);
  const iv = data.slice(16, 28);
  const ciphertext = data.slice(28);
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return new Uint8Array(decrypted);
}

async function uploadSharedBlob(sharePath: string, blobId: string, encrypted: Uint8Array, storageType: string = 'shared'): Promise<boolean> {
  const proKey = await getProKey();
  if (!proKey) return false;

  const endpoint = await getCloudSyncEndpoint();
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'shared_blob_upload',
      blob_id: blobId,
      pro_key: proKey,
      share_key: sharePath,
      content_length: encrypted.byteLength,
      storage_type: storageType,
    }),
  });

  const result = await response.json();
  if (result.error?.includes('limit_reached')) {
    window.dispatchEvent(new CustomEvent('storageLimitReached', { detail: result.error }));
    return false;
  }
  if (!result.success || !result.upload_url) return false;

  await fetch(result.upload_url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': encrypted.byteLength.toString(),
    },
    body: encrypted,
  });
  return true;
}

async function downloadSharedBlob(sharePath: string, blobId: string): Promise<Uint8Array | null> {
  const proKey = await getProKey();
  if (!proKey) return null;

  const endpoint = await getCloudSyncEndpoint();   
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'shared_blob_download',
      blob_id: blobId,
      pro_key: proKey,
      share_key: sharePath,
    }),
  });

  const result = await response.json();
  if (!result.success || !result.download_url) return null;

  const downloadResp = await fetch(result.download_url);
  if (!downloadResp.ok) return null;

  const buffer = await downloadResp.arrayBuffer();
  if (buffer.byteLength === 0) return null;
  return new Uint8Array(buffer);
}

async function deleteSharedBlob(sharePath: string, blobId: string, storageType: string = 'shared'): Promise<void> {
  const proKey = await getProKey();
  if (!proKey) return;

  const endpoint = await getCloudSyncEndpoint();   
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'shared_blob_delete',
      blob_id: blobId,
      pro_key: proKey,
      share_key: sharePath,
      storage_type: storageType,
    }),
  });

  const result = await response.json();
  if (result.success && result.delete_url) {
    await fetch(result.delete_url, { method: 'DELETE' }).catch(() => {});
  }
}

async function mergeWithRemoteFiles(folder: SharedFolder, localFiles: SharedFile[]): Promise<SharedFile[]> {
  const remote = await fetchSharedFolderFromCloud(folder.sharePath, folder.shareSecret);
  if (!remote) return localFiles;

  const localIds = new Set(localFiles.map(f => f.id));
  const remoteOnly = remote.files.filter(f => !localIds.has(f.id));

  for (const file of remoteOnly) {
    const existingBlob = await sharedBlobStore.getItem<ArrayBuffer>(file.id);
    if (!existingBlob) {
      const blobData = await fetchSharedFileBlob(folder.sharePath, folder.shareSecret, file.id);
      if (blobData) {
        await sharedBlobStore.setItem(file.id, blobData);
      }
    }
  }

  return [...localFiles, ...remoteOnly];
}

export async function publishSharedFolderToCloud(
  folder: SharedFolder,
  allFiles: SharedFile[],
  filesToUploadBlobsFor: SharedFile[] | null = null
): Promise<void> {
  const proKey = await getProKey();
  if (!proKey) return;

  const mergedFiles = await mergeWithRemoteFiles(folder, allFiles);

  const ownerHash = await computeOwnerHash(proKey, folder.shareSecret);

  const payload: SharedFolderPayload = {
    folder: {
        id: folder.id, name: folder.name, createdAt: folder.createdAt,
        createdBy: folder.createdBy, canAddFiles: folder.canAddFiles,
        canDelete: folder.canDelete, teamOnly: folder.teamOnly
    },
    files: mergedFiles,
  };
  const plaintext = JSON.stringify(payload);
  const encrypted = await encryptSharedData(plaintext, folder.shareSecret);

  const endpoint = await getCloudSyncEndpoint();   
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'shared_upload',
      object_key: '',
      pro_key: proKey,
      share_key: folder.sharePath,
      content_length: encrypted.byteLength,
      owner_hash: ownerHash,
      team_only: folder.teamOnly || 0,
      can_add_files: folder.canAddFiles || 'only_me',
      can_delete: folder.canDelete || 'only_me'
    }),
  });

  const result = await response.json();
  if (result.error?.includes('limit_reached')) window.dispatchEvent(new CustomEvent('storageLimitReached', { detail: result.error }));
  if (!result.success || !result.upload_url) return;

  await fetch(result.upload_url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': encrypted.byteLength.toString(),
    },
    body: encrypted,
  });

  const blobsToUpload = filesToUploadBlobsFor || allFiles;
  for (const file of blobsToUpload) {
    const blob = await sharedBlobStore.getItem<ArrayBuffer>(file.id);
    if (blob) {
      const encryptedBlob = await encryptSharedBlob(new Uint8Array(blob), folder.shareSecret);
      await uploadSharedBlob(folder.sharePath, file.id, encryptedBlob);
    }
  }
}

export async function fetchSharedFolderFromCloud(sharePath: string, shareSecret: string): Promise<SharedFolderPayload | null> {
  const proKey = await getProKey();
  if (!proKey) return null;

  const endpoint = await getCloudSyncEndpoint();   
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'shared_download',
      object_key: '',
      pro_key: proKey,
      share_key: sharePath,
    }),
  });

  const result = await response.json();
  if (!result.success || !result.download_url) return null;

  const downloadResp = await fetch(result.download_url);
  if (!downloadResp.ok) return null;

  const buffer = await downloadResp.arrayBuffer();
  if (buffer.byteLength === 0) return null;

  try {
    const plaintext = await decryptSharedData(new Uint8Array(buffer), shareSecret);
    const parsed = JSON.parse(plaintext);
    if (parsed.blobs) delete parsed.blobs;
    return parsed as SharedFolderPayload;
  } catch {
    return null;
  }
}

export async function fetchSharedFileBlob(sharePath: string, shareSecret: string, fileId: string): Promise<ArrayBuffer | null> {
  const encrypted = await downloadSharedBlob(sharePath, fileId);
  if (!encrypted) return null;
  try {
    const decrypted = await decryptSharedBlob(encrypted, shareSecret);
    return decrypted.buffer;
  } catch {
    return null;
  }
}

export async function deleteSharedFolderFromCloud(sharePath: string, shareSecret: string): Promise<void> {
  const proKey = await getProKey();
  if (!proKey) return;

  const ownerHash = await computeOwnerHash(proKey, shareSecret);

  const endpoint = await getCloudSyncEndpoint();   
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'shared_delete',
      object_key: '',
      pro_key: proKey,
      share_key: sharePath,
      owner_hash: ownerHash,
    }),
  });

  const result = await response.json();
  if (!result.success || !result.delete_url) return;

  await fetch(result.delete_url, { method: 'DELETE' });
}

async function computeOwnerHash(proKey: string, shareSecret: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(proKey + ':' + shareSecret);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = new Uint8Array(hashBuffer);
  return Array.from(hashArray).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function getSharedByMeData(): Promise<SharedByMeData> {
  try {
    const raw = await sharedStorageStore.getItem<string>('shared_by_me');
    if (raw) {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return { folders: Array.isArray(parsed.folders) ? parsed.folders : [], files: Array.isArray(parsed.files) ? parsed.files : [] };
    }
  } catch {}
  return { folders: [], files: [] };
}

async function saveSharedByMeData(data: SharedByMeData): Promise<void> {
  await sharedStorageStore.setItem('shared_by_me', JSON.stringify(data));
  window.dispatchEvent(new CustomEvent('sharedStorageChanged'));
  notifySharedDirty();
}

export async function getSharedWithMeData(): Promise<SharedWithMeData> {
  try {
    const raw = await sharedStorageStore.getItem<string>('shared_with_me');
    if (raw) {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return { imported: Array.isArray(parsed.imported) ? parsed.imported : [] };
    }
  } catch {}
  return { imported: [] };
}

async function saveSharedWithMeData(data: SharedWithMeData): Promise<void> {
  await sharedStorageStore.setItem('shared_with_me', JSON.stringify(data));
  window.dispatchEvent(new CustomEvent('sharedStorageChanged'));
  notifySharedDirty();
}

export async function getCachedSharedFolder(sharePath: string): Promise<CachedSharedFolder | null> {
  try {
    const raw = await sharedStorageStore.getItem<string>(`cached_shared_${sharePath}`);
    if (raw) return JSON.parse(raw) as CachedSharedFolder;
  } catch {}
  return null;
}

async function cacheSharedFolder(sharePath: string, shareSecret: string, folder: SharedFolder, files: SharedFile[]): Promise<void> {
  const fullFolder: SharedFolder = { ...folder, sharePath, shareSecret };
  const cached: CachedSharedFolder = { folder: fullFolder, files, cachedAt: new Date().toISOString() };
  await sharedStorageStore.setItem(`cached_shared_${sharePath}`, JSON.stringify(cached));
}

export async function createSharedFolder(
  name: string,
  createdBy: string,
  canAddFiles: 'only_me' | 'everyone',
  canDelete: 'only_me' | 'everyone',
  teamOnly: number = 0,
  teamGroup?: string
): Promise<SharedFolder> {
  const data = await getSharedByMeData();
  const { sharePath, shareSecret } = generateShareCredentials();
  const folder: SharedFolder = {
    id: generateId(),
    name,
    sharePath,
    shareSecret,
    createdAt: new Date().toISOString(),
    createdBy,
    canAddFiles,
    canDelete,
    teamOnly,
    ...(teamOnly === 1 && teamGroup && teamGroup !== 'global' ? { teamGroup } : {}),
  };
  data.folders.push(folder);
  await saveSharedByMeData(data);
  await publishSharedFolderToCloud(folder, [], []); 
  return folder;
}

export async function renameSharedFolder(folderId: string, newName: string): Promise<void> {
  const data = await getSharedByMeData();
  const folder = data.folders.find(f => f.id === folderId);
  if (!folder) return;
  folder.name = newName;
  const localIds = new Set(data.files.filter(f => f.folderId === folderId).map(f => f.id));
  const remote = await fetchSharedFolderFromCloud(folder.sharePath, folder.shareSecret);
  if (remote) {
    for (const rf of remote.files) {
      if (!localIds.has(rf.id)) {
        data.files.push(rf);
        const existingBlob = await sharedBlobStore.getItem<ArrayBuffer>(rf.id);
        if (!existingBlob) {
          const blobData = await fetchSharedFileBlob(folder.sharePath, folder.shareSecret, rf.id);
          if (blobData) await sharedBlobStore.setItem(rf.id, blobData);
        }
      }
    }
  }
  await saveSharedByMeData(data);
  const folderFiles = data.files.filter(f => f.folderId === folderId);
  
  await publishSharedFolderToCloud(folder, folderFiles, []);
}

export async function deleteSharedFolder(folderId: string): Promise<void> {
  const data = await getSharedByMeData();
  const folder = data.folders.find(f => f.id === folderId);
  const filesToDelete = data.files.filter(f => f.folderId === folderId);

  if (folder) {
    for (const file of filesToDelete) {
      await deleteSharedBlob(folder.sharePath, file.id, 'shared');
    }
    await deleteSharedFolderFromCloud(folder.sharePath, folder.shareSecret).catch(() => {});
  }

  for (const file of filesToDelete) {
    await sharedBlobStore.removeItem(file.id);
  }
  
  data.folders = data.folders.filter(f => f.id !== folderId);
  data.files = data.files.filter(f => f.folderId !== folderId);
  await saveSharedByMeData(data);
}

export async function deleteSharedFile(fileId: string): Promise<void> {
  const data = await getSharedByMeData();
  const file = data.files.find(f => f.id === fileId);
  data.files = data.files.filter(f => f.id !== fileId);
  await sharedBlobStore.removeItem(fileId);

  if (file) {
    const folder = data.folders.find(f => f.id === file.folderId);
    if (folder) {
      await deleteSharedBlob(folder.sharePath, file.id, 'shared');
      const localIds = new Set(data.files.filter(f => f.folderId === folder.id).map(f => f.id));
      const remote = await fetchSharedFolderFromCloud(folder.sharePath, folder.shareSecret);
      if (remote) {
        for (const rf of remote.files) {
          if (rf.id !== fileId && !localIds.has(rf.id)) {
            data.files.push(rf);
            const existingBlob = await sharedBlobStore.getItem<ArrayBuffer>(rf.id);
            if (!existingBlob) {
              const blobData = await fetchSharedFileBlob(folder.sharePath, folder.shareSecret, rf.id);
              if (blobData) await sharedBlobStore.setItem(rf.id, blobData);
            }
          }
        }
      }
    }
  }
  await saveSharedByMeData(data);

  if (file) {
    const folder = data.folders.find(f => f.id === file.folderId);
    if (folder) {
      const remainingFiles = data.files.filter(f => f.folderId === folder.id);
      await publishSharedFolderToCloud(folder, remainingFiles, []);
    }
  }
}

export async function addMultipleFilesToSharedFolder(
  folderId: string,
  filesToAdd: { file: { name: string; type: 'document' | 'image'; mimeType: string; size: number }, blob: ArrayBuffer }[],
  addedBy: string,
  onProgress?: (current: number, total: number) => void
): Promise<SharedFile[]> {
  const data = await getSharedByMeData();
  const folder = data.folders.find(f => f.id === folderId);
  if (!folder) return [];

  const localIds = new Set(data.files.filter(f => f.folderId === folderId).map(f => f.id));
  const remote = await fetchSharedFolderFromCloud(folder.sharePath, folder.shareSecret);
  if (remote) {
    for (const rf of remote.files) {
      if (!localIds.has(rf.id)) {
        data.files.push(rf);
        const existingBlob = await sharedBlobStore.getItem<ArrayBuffer>(rf.id);
        if (!existingBlob) {
          const blobData = await fetchSharedFileBlob(folder.sharePath, folder.shareSecret, rf.id);
          if (blobData) await sharedBlobStore.setItem(rf.id, blobData);
        }
      }
    }
  }

  const newSharedFiles: SharedFile[] = [];

  for (let i = 0; i < filesToAdd.length; i++) {
    if (onProgress) onProgress(i + 1, filesToAdd.length);
    const { file, blob } = filesToAdd[i];
    
    const sharedFile: SharedFile = {
      id: `${Date.now()}_${i}_${Math.random().toString(36).substr(2, 9)}`,
      folderId,
      name: file.name,
      type: file.type,
      mimeType: file.mimeType,
      size: file.size,
      createdAt: new Date().toISOString(),
      addedBy,
    };
    
    await sharedBlobStore.setItem(sharedFile.id, blob);
    data.files.push(sharedFile);
    newSharedFiles.push(sharedFile);
  }

  await saveSharedByMeData(data);

  const folderFiles = data.files.filter(f => f.folderId === folderId);
  
  await publishSharedFolderToCloud(folder, folderFiles, newSharedFiles);

  return newSharedFiles;
}

export async function addFileToSharedFolder(
  folderId: string,
  file: { name: string; type: 'document' | 'image'; mimeType: string; size: number },
  blob: ArrayBuffer,
  addedBy: string
): Promise<SharedFile> {
  const res = await addMultipleFilesToSharedFolder(folderId, [{ file, blob }], addedBy);
  return res[0];
}

export async function getSharedFilesInFolder(folderId: string): Promise<SharedFile[]> {
  const data = await getSharedByMeData();
  return data.files.filter(f => f.folderId === folderId);
}

export async function getSharedFileBlob(fileId: string): Promise<ArrayBuffer | null> {
  try {
    return await sharedBlobStore.getItem<ArrayBuffer>(fileId);
  } catch {
    return null;
  }
}

export async function renameSharedFile(folderId: string, fileId: string, newName: string): Promise<boolean> {
  const data = await getSharedByMeData();
  const file = data.files.find(f => f.id === fileId && f.folderId === folderId);
  if (!file) return false;
  file.name = newName;
  const folder = data.folders.find(f => f.id === folderId);
  if (folder) {
    const localIds = new Set(data.files.filter(f => f.folderId === folderId).map(f => f.id));
    const remote = await fetchSharedFolderFromCloud(folder.sharePath, folder.shareSecret);
    if (remote) {
      for (const rf of remote.files) {
        if (!localIds.has(rf.id)) {
          data.files.push(rf);
          const existingBlob = await sharedBlobStore.getItem<ArrayBuffer>(rf.id);
          if (!existingBlob) {
            const blobData = await fetchSharedFileBlob(folder.sharePath, folder.shareSecret, rf.id);
            if (blobData) await sharedBlobStore.setItem(rf.id, blobData);
          }
        }
      }
    }
  }
  await saveSharedByMeData(data);
  if (folder) {
    const folderFiles = data.files.filter(f => f.folderId === folderId);
    await publishSharedFolderToCloud(folder, folderFiles, []);
  }
  return true;
}

export async function renameFileInImportedFolder(
  sharePath: string,
  shareSecret: string,
  fileId: string,
  newName: string
): Promise<boolean> {
  const payload = await fetchSharedFolderFromCloud(sharePath, shareSecret);
  if (!payload) return false;

  const file = payload.files.find(f => f.id === fileId);
  if (!file) return false;
  file.name = newName;

  const fullFolder: SharedFolder = { ...payload.folder, sharePath, shareSecret };
  const plaintext = JSON.stringify(payload);
  const encrypted = await encryptSharedData(plaintext, shareSecret);

  const proKey = await getProKey();
  if (!proKey) return false;

  const endpoint = await getCloudSyncEndpoint();   
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'shared_upload',
      object_key: '',
      pro_key: proKey,
      share_key: sharePath,
      content_length: encrypted.byteLength,
      storage_type: 'shared_with_me',
    }),
  });

  const result = await response.json();
  if (result.error?.includes('limit_reached')) window.dispatchEvent(new CustomEvent('storageLimitReached', { detail: result.error }));
  if (!result.success || !result.upload_url) return false;

  await fetch(result.upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': encrypted.byteLength.toString() },
    body: encrypted,
  });

  await cacheSharedFolder(sharePath, shareSecret, fullFolder, payload.files);
  window.dispatchEvent(new CustomEvent('sharedStorageChanged'));
  return true;
}

export async function updateSharedFolderPermissions(
  folderId: string,
  canAddFiles: 'only_me' | 'everyone',
  canDelete: 'only_me' | 'everyone',
  teamOnly: number,
  teamGroup?: string
): Promise<boolean> {
  const data = await getSharedByMeData();
  const folder = data.folders.find(f => f.id === folderId);
  if (!folder) return false;

  folder.canAddFiles = canAddFiles;
  folder.canDelete = canDelete;
  folder.teamOnly = teamOnly;
  if (teamOnly === 1 && teamGroup && teamGroup !== 'global') folder.teamGroup = teamGroup; else delete folder.teamGroup;

  const localIds = new Set(data.files.filter(f => f.folderId === folderId).map(f => f.id));
  const remote = await fetchSharedFolderFromCloud(folder.sharePath, folder.shareSecret);
  if (remote) {
    for (const rf of remote.files) {
      if (!localIds.has(rf.id)) {
        data.files.push(rf);
        const existingBlob = await sharedBlobStore.getItem<ArrayBuffer>(rf.id);
        if (!existingBlob) {
          const blobData = await fetchSharedFileBlob(folder.sharePath, folder.shareSecret, rf.id);
          if (blobData) await sharedBlobStore.setItem(rf.id, blobData);
        }
      }
    }
  }

  await saveSharedByMeData(data);
  const folderFiles = data.files.filter(f => f.folderId === folderId);
  await publishSharedFolderToCloud(folder, folderFiles, []);
  return true;
}

export async function syncSharedByMeFolder(folderId: string): Promise<SharedFile[]> {
  const data = await getSharedByMeData();
  const folder = data.folders.find(f => f.id === folderId);
  if (!folder) return data.files.filter(f => f.folderId === folderId);

  const payload = await fetchSharedFolderFromCloud(folder.sharePath, folder.shareSecret);
  if (!payload) return data.files.filter(f => f.folderId === folderId);

  const localFiles = data.files.filter(f => f.folderId === folderId);
  const localIds = new Set(localFiles.map(f => f.id));
  const remoteIds = new Set(payload.files.map(f => f.id));

  let changed = false;

  for (const remoteFile of payload.files) {
    if (!localIds.has(remoteFile.id)) {
      data.files.push(remoteFile);
      changed = true;
      const blobData = await fetchSharedFileBlob(folder.sharePath, folder.shareSecret, remoteFile.id);
      if (blobData) {
        await sharedBlobStore.setItem(remoteFile.id, blobData);
      }
    } else {
      const localFile = localFiles.find(f => f.id === remoteFile.id);
      if (localFile && localFile.name !== remoteFile.name) {
        localFile.name = remoteFile.name;
        changed = true;
      }
      const existingBlob = await sharedBlobStore.getItem<ArrayBuffer>(remoteFile.id);
      if (!existingBlob) {
        const blobData = await fetchSharedFileBlob(folder.sharePath, folder.shareSecret, remoteFile.id);
        if (blobData) {
          await sharedBlobStore.setItem(remoteFile.id, blobData);
        }
      }
    }
  }

  for (const localFile of localFiles) {
    if (!remoteIds.has(localFile.id)) {
      data.files = data.files.filter(f => f.id !== localFile.id);
      await sharedBlobStore.removeItem(localFile.id);
      changed = true;
    }
  }

  if (changed) {
    await saveSharedByMeData(data);
  }

  const allFolderFiles = data.files.filter(f => f.folderId === folderId);
  await publishSharedFolderToCloud(folder, allFolderFiles);

  return data.files.filter(f => f.folderId === folderId);
}

export async function importSharedFolder(shareLink: string, team?: { from: string; ref: string; gid?: string }): Promise<{ success: boolean; error?: string }> {
  const parsed = parseShareLink(shareLink);
  if (!parsed) {
    return { success: false, error: 'invalid_key' };
  }

  const { sharePath, shareSecret } = parsed;

  const withMeData = await getSharedWithMeData();
  if (withMeData.imported.some(i => i.sharePath === sharePath)) {
    return { success: false, error: 'already_imported' };
  }

  const payload = await fetchSharedFolderFromCloud(sharePath, shareSecret);
  if (!payload) {
    return { success: false, error: 'not_found' };
  }

  for (const file of payload.files) {
    const blobData = await fetchSharedFileBlob(sharePath, shareSecret, file.id);
    if (blobData) {
      await sharedBlobStore.setItem(file.id, blobData);
    }
  }

  const fullFolder: SharedFolder = {
    ...payload.folder,
    sharePath,
    shareSecret,
  };

  withMeData.imported.push({ sharePath, shareSecret, addedAt: new Date().toISOString(), ...(team ? { team } : {}) });
  await saveSharedWithMeData(withMeData);
  await cacheSharedFolder(sharePath, shareSecret, fullFolder, payload.files);

  return { success: true };
}

export async function refreshImportedFolder(sharePath: string, shareSecret: string): Promise<CachedSharedFolder | null> {
  const payload = await fetchSharedFolderFromCloud(sharePath, shareSecret);
  if (!payload) return null;

  for (const file of payload.files) {
    const existingBlob = await sharedBlobStore.getItem<ArrayBuffer>(file.id);
    if (!existingBlob) {
      const blobData = await fetchSharedFileBlob(sharePath, shareSecret, file.id);
      if (blobData) {
        await sharedBlobStore.setItem(file.id, blobData);
      }
    }
  }

  const fullFolder: SharedFolder = { ...payload.folder, sharePath, shareSecret };
  await cacheSharedFolder(sharePath, shareSecret, fullFolder, payload.files);
  return { folder: fullFolder, files: payload.files, cachedAt: new Date().toISOString() };
}

export async function adminDeleteImportedFolder(sharePath: string, shareSecret: string): Promise<boolean> {
  const proKey = await getProKey();
  if (!proKey) return false;
  const payload = await fetchSharedFolderFromCloud(sharePath, shareSecret).catch(() => null);
  if (payload) {
    for (const f of payload.files) await deleteSharedBlob(sharePath, f.id, 'shared_with_me');
  }
  const endpoint = await getCloudSyncEndpoint();
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'shared_delete', object_key: '', pro_key: proKey, share_key: sharePath, storage_type: 'shared_with_me' }),
  });
  const result = await response.json().catch(() => null);
  if (!result?.success || !result.delete_url) return false;
  await fetch(result.delete_url, { method: 'DELETE' }).catch(() => {});
  return true;
}

export async function removeImportedFolder(sharePath: string): Promise<void> {
  const data = await getSharedWithMeData();
  data.imported = data.imported.filter(i => i.sharePath !== sharePath);
  await saveSharedWithMeData(data);
  await sharedStorageStore.removeItem(`cached_shared_${sharePath}`);
}

export async function addMultipleFilesToImportedFolder(
  sharePath: string,
  shareSecret: string,
  filesToAdd: { file: { name: string; type: 'document' | 'image'; mimeType: string; size: number }, blob: ArrayBuffer }[],
  addedBy: string,
  onProgress?: (current: number, total: number) => void
): Promise<SharedFile[]> {
  const payload = await fetchSharedFolderFromCloud(sharePath, shareSecret);
  if (!payload) return [];

  const newSharedFiles: SharedFile[] = [];

  for (let i = 0; i < filesToAdd.length; i++) {
    if (onProgress) onProgress(i + 1, filesToAdd.length);
    const { file, blob } = filesToAdd[i];

    const newFile: SharedFile = {
      id: `${Date.now()}_${i}_${Math.random().toString(36).substr(2, 9)}`,
      folderId: payload.folder.id,
      name: file.name,
      type: file.type,
      mimeType: file.mimeType,
      size: file.size,
      createdAt: new Date().toISOString(),
      addedBy,
    };

    payload.files.push(newFile);
    newSharedFiles.push(newFile);
    await sharedBlobStore.setItem(newFile.id, blob);
  }

  const fullFolder: SharedFolder = { ...payload.folder, sharePath, shareSecret };
  const plaintext = JSON.stringify(payload);
  const encrypted = await encryptSharedData(plaintext, shareSecret);

  const proKey = await getProKey();
  if (!proKey) return [];

  const endpoint = await getCloudSyncEndpoint();   
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'shared_upload',
      object_key: '',
      pro_key: proKey,
      share_key: sharePath,
      content_length: encrypted.byteLength,
      storage_type: 'shared_with_me',
    }),
  });

  const result = await response.json();
  if (result.error?.includes('limit_reached')) window.dispatchEvent(new CustomEvent('storageLimitReached', { detail: result.error }));
  
  if (result.success && result.upload_url) {
    await fetch(result.upload_url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': encrypted.byteLength.toString() },
      body: encrypted,
    });
  }

  const uploadPromises = newSharedFiles.map(async (nf, index) => {
    const { blob } = filesToAdd[index];
    const encryptedBlob = await encryptSharedBlob(new Uint8Array(blob), shareSecret);
    await uploadSharedBlob(sharePath, nf.id, encryptedBlob, 'shared_with_me');
  });

  await Promise.all(uploadPromises);

  await cacheSharedFolder(sharePath, shareSecret, fullFolder, payload.files);
  window.dispatchEvent(new CustomEvent('sharedStorageChanged'));
  return newSharedFiles;
}

export async function addFileToImportedFolder(
  sharePath: string,
  shareSecret: string,
  file: { name: string; type: 'document' | 'image'; mimeType: string; size: number },
  blob: ArrayBuffer,
  addedBy: string
): Promise<SharedFile | null> {
  const res = await addMultipleFilesToImportedFolder(sharePath, shareSecret, [{ file, blob }], addedBy);
  return res.length > 0 ? res[0] : null;
}

export async function deleteFileFromImportedFolder(
  sharePath: string,
  shareSecret: string,
  fileId: string
): Promise<boolean> {
  const payload = await fetchSharedFolderFromCloud(sharePath, shareSecret);
  if (!payload) return false;

  payload.files = payload.files.filter(f => f.id !== fileId);

  const fullFolder: SharedFolder = { ...payload.folder, sharePath, shareSecret };
  const plaintext = JSON.stringify(payload);
  const encrypted = await encryptSharedData(plaintext, shareSecret);

  const proKey = await getProKey();
  if (!proKey) return false;

  const endpoint = await getCloudSyncEndpoint();   
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'shared_upload',
      object_key: '',
      pro_key: proKey,
      share_key: sharePath,
      content_length: encrypted.byteLength,
      storage_type: 'shared_with_me',
    }),
  });

  const result = await response.json();
  if (result.error?.includes('limit_reached')) window.dispatchEvent(new CustomEvent('storageLimitReached', { detail: result.error }));
  if (!result.success || !result.upload_url) return false;

  await fetch(result.upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': encrypted.byteLength.toString() },
    body: encrypted,
  });

  await deleteSharedBlob(sharePath, fileId, 'shared_with_me');

  await sharedBlobStore.removeItem(fileId);
  await cacheSharedFolder(sharePath, shareSecret, fullFolder, payload.files);
  window.dispatchEvent(new CustomEvent('sharedStorageChanged'));
  return true;
}

export async function getSharedByMeTotalSize(): Promise<number> {
  const data = await getSharedByMeData();
  return data.files.reduce((sum, f) => sum + f.size, 0);
}

export type SortField = 'name' | 'date' | 'size';
export type SortDirection = 'asc' | 'desc';

export function sortItems<T extends { name?: string; createdAt?: string; size?: number }>(
  items: T[],
  field: SortField,
  direction: SortDirection
): T[] {
  return [...items].sort((a, b) => {
    let cmp = 0;
    switch (field) {
      case 'name':
        cmp = (a.name || '').localeCompare(b.name || '');
        break;
      case 'date':
        cmp = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
        break;
      case 'size':
        cmp = (a.size || 0) - (b.size || 0);
        break;
    }
    return direction === 'asc' ? cmp : -cmp;
  });
}

export function filterBySearch<T extends { name?: string }>(items: T[], query: string): T[] {
  if (!query.trim()) return items;
  const lower = query.toLowerCase();
  return items.filter(item => (item.name || '').toLowerCase().includes(lower));
}

export async function clearAllSharedStorage(): Promise<void> {
  await sharedStorageStore.clear();
  await sharedBlobStore.clear();
}
export async function setCreatorNameOnTeamFolders(name: string): Promise<boolean> {
  if (!name) return false;
  const data = await getSharedByMeData();
  const stale = data.folders.filter(f => f.teamOnly === 1 && f.createdBy !== name);
  if (!stale.length) return false;
  for (const f of stale) f.createdBy = name;
  await saveSharedByMeData(data);
  for (const f of stale) {
    await publishSharedFolderToCloud(f, data.files.filter(x => x.folderId === f.id), []).catch(() => {});
  }
  return true;
}
