import localforage from 'localforage';

export interface StorageFile {
  id: string;
  name: string;
  folderId: string;
  type: 'document' | 'image';
  mimeType: string;
  size: number;
  createdAt: string;
}

export interface StorageFolder {
  id: string;
  name: string;
  createdAt: string;
}

export interface StorageData {
  folders: StorageFolder[];
  files: StorageFile[];
}

export const storageStore = localforage.createInstance({
  name: 'xPrivo_UserStorage',
  storeName: 'user_storage'
});

const blobStore = localforage.createInstance({
  name: 'xPrivo_UserStorage',
  storeName: 'file_blobs'
});

function generateId(): string {
  return `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function notifyDirty(): void {
  import('./cloudSync').then(({ markDirty, isCloudSyncActive }) => {
    isCloudSyncActive().then(active => {
      if (active) markDirty('storage', 'all', 'upsert');
    });
  }).catch(() => {});
}

export async function getStorageData(): Promise<StorageData> {
  try {
    const raw = await storageStore.getItem<string>('storage_items');
    if (raw) {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return parsed as StorageData;
    }
  } catch {}
  return { folders: [], files: [] };
}

async function saveStorageData(data: StorageData): Promise<void> {
  await storageStore.setItem('storage_items', JSON.stringify(data));
  window.dispatchEvent(new CustomEvent('storageDataChanged'));
  notifyDirty();
}

export async function createFolder(name: string): Promise<StorageFolder> {
  const data = await getStorageData();
  const folder: StorageFolder = {
    id: generateId(),
    name,
    createdAt: new Date().toISOString(),
  };
  data.folders.push(folder);
  await saveStorageData(data);
  return folder;
}

export async function renameFolder(folderId: string, newName: string): Promise<void> {
  const data = await getStorageData();
  const folder = data.folders.find(f => f.id === folderId);
  if (folder) {
    folder.name = newName;
    await saveStorageData(data);
  }
}

export async function deleteFolder(folderId: string): Promise<void> {
  const data = await getStorageData();
  const filesToDelete = data.files.filter(f => f.folderId === folderId);
  for (const file of filesToDelete) {
    await blobStore.removeItem(file.id);
    import('./ocrCache').then(m => m.removeCachedOcr(file.id)).catch(() => {});
  }
  data.folders = data.folders.filter(f => f.id !== folderId);
  data.files = data.files.filter(f => f.folderId !== folderId);
  await saveStorageData(data);
}

export async function addFile(
  folderId: string,
  file: { name: string; type: 'document' | 'image'; mimeType: string; size: number },
  blob: ArrayBuffer
): Promise<StorageFile> {
  const data = await getStorageData();
  const storageFile: StorageFile = {
    id: generateId(),
    name: file.name,
    type: file.type,
    mimeType: file.mimeType,
    size: file.size,
    folderId,
    createdAt: new Date().toISOString(),
  };
  await blobStore.setItem(storageFile.id, blob);
  data.files.push(storageFile);
  await saveStorageData(data);
  return storageFile;
}

export async function renameFile(fileId: string, newName: string): Promise<void> {
  const data = await getStorageData();
  const file = data.files.find(f => f.id === fileId);
  if (file) {
    file.name = newName;
    await saveStorageData(data);
  }
}

export async function deleteFile(fileId: string): Promise<void> {
  const data = await getStorageData();
  data.files = data.files.filter(f => f.id !== fileId);
  await blobStore.removeItem(fileId);
  import('./ocrCache').then(m => m.removeCachedOcr(fileId)).catch(() => {});
  await saveStorageData(data);
}

export async function getFilesInFolder(folderId: string): Promise<StorageFile[]> {
  const data = await getStorageData();
  return data.files.filter(f => f.folderId === folderId);
}

export async function getAllFolders(): Promise<StorageFolder[]> {
  const data = await getStorageData();
  return data.folders;
}

export async function getFileById(fileId: string): Promise<StorageFile | null> {
  const data = await getStorageData();
  return data.files.find(f => f.id === fileId) || null;
}

export async function getFileBlob(fileId: string): Promise<ArrayBuffer | null> {
  try {
    const blob = await blobStore.getItem<ArrayBuffer>(fileId);
    return blob;
  } catch {
    return null;
  }
}

export async function clearAllUserStorage(): Promise<void> {
  await storageStore.clear();
  await blobStore.clear();
  import('./ocrCache').then(m => m.clearCachedOcr()).catch(() => {});
}

export function createObjectUrl(buffer: ArrayBuffer, mimeType: string): string {
  const blob = new Blob([buffer], { type: mimeType });
  return URL.createObjectURL(blob);
}

export function revokeObjectUrl(url: string): void {
  URL.revokeObjectURL(url);
}

export async function getFileAsDataUrl(fileId: string, mimeType: string): Promise<string | null> {
  let buffer = await getFileBlob(fileId);
  if (!buffer) {
    const { getSharedFileBlob } = await import('./sharedStorage');
    buffer = await getSharedFileBlob(fileId);
  }
  if (!buffer) return null;
  return new Promise((resolve) => {
    const blob = new Blob([buffer], { type: mimeType });
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export async function extractTextFromStorageFile(fileId: string, mimeType: string, fileName: string): Promise<string> {
  let buffer = await getFileBlob(fileId);
  if (!buffer) {
    const { getSharedFileBlob } = await import('./sharedStorage');
    buffer = await getSharedFileBlob(fileId);
  }
  if (!buffer) throw new Error('File data not found');
  const file = new File([buffer], fileName, { type: mimeType });
  const { extractDocumentText } = await import('./documentExtract');
  return extractDocumentText(file, { storageId: fileId });
}
