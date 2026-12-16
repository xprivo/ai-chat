import { extractTextFromFile } from './fileProcessor';
import { capacitorStorage } from './capacitorStorage';

export class OcrCancelled extends Error {
  constructor() { super('ocr_cancelled'); this.name = 'OcrCancelled'; }
}

export async function extractDocumentText(file: File, opts: { storageId?: string } = {}): Promise<string> {
  const isPdf = file.type.toLowerCase().includes('pdf') || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) return extractTextFromFile(file);

  if (opts.storageId) {
    const { getCachedOcr } = await import('./ocrCache');
    const cached = await getCachedOcr(opts.storageId);
    if (cached) return cached;
  }

  try { if (!(await capacitorStorage.getItem('pro_key'))) return extractTextFromFile(file); } catch { return extractTextFromFile(file); }

  try {
    const [{ getOcrConfig, createOcrFlow }, { askOcrChoice, isOcrHostMounted }, { getServiceModel }] = await Promise.all([
      import('./pdfOcr'), import('./ocrChoice'), import('./privatemodeClient'),
    ]);
    const cfg = await getOcrConfig();
    if (!cfg || !cfg.eligible || !isOcrHostMounted()) return extractTextFromFile(file);
    const model = await getServiceModel('ocr');
    if (!model) return extractTextFromFile(file);

    const flow = createOcrFlow(file, cfg, model);
    try {
      const outcome = await askOcrChoice({ fileName: file.name, cfg, flow });
      if (outcome.kind === 'cancel') throw new OcrCancelled();
      if (outcome.kind === 'ocr') {
        if (opts.storageId) { const { setCachedOcr } = await import('./ocrCache'); await setCachedOcr(opts.storageId, outcome.text); }
        return outcome.text;
      }
    } finally {
      flow.dispose();
    }
  } catch (e) {
    if (e instanceof OcrCancelled) throw e;
    console.warn('[ocr] not available, using the regular extraction', e);
  }
  return extractTextFromFile(file);
}
