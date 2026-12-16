import type { OcrConfig, OcrFlow } from './pdfOcr';

export type OcrChoiceOutcome =
  | { kind: 'regular' }
  | { kind: 'cancel' }
  | { kind: 'ocr'; text: string; ocrPages: number };

export interface OcrChoiceRequest {
  fileName: string;
  cfg: OcrConfig;
  flow: OcrFlow;
  resolve: (o: OcrChoiceOutcome) => void;
}

export const OCR_CHOICE_EVENT = 'xp-ocr-choice';
let hosts = 0;

export function setOcrHostMounted(mounted: boolean): void { hosts = Math.max(0, hosts + (mounted ? 1 : -1)); }
export function isOcrHostMounted(): boolean { return hosts > 0; }

export function askOcrChoice(req: Omit<OcrChoiceRequest, 'resolve'>): Promise<OcrChoiceOutcome> {
  return new Promise((resolve) => {
    if (!isOcrHostMounted()) { resolve({ kind: 'regular' }); return; }
    window.dispatchEvent(new CustomEvent<OcrChoiceRequest>(OCR_CHOICE_EVENT, { detail: { ...req, resolve } }));
  });
}
