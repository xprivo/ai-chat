import localforage from 'localforage';

const store = localforage.createInstance({ name: 'xPrivo_OcrCache', storeName: 'ocr_text' });

export async function getCachedOcr(fileId: string): Promise<string | null> {
  try {
    const v = await store.getItem<string>(fileId);
    return typeof v === 'string' && v.trim() ? v : null;
  } catch { return null; }
}

export async function setCachedOcr(fileId: string, text: string): Promise<void> {
  try { await store.setItem(fileId, text); } catch { }
}

export async function removeCachedOcr(fileId: string): Promise<void> {
  try { await store.removeItem(fileId); } catch { }
}

export async function clearCachedOcr(): Promise<void> {
  try { await store.clear(); } catch { }
}
