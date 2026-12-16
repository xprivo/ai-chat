import { storage } from './storage';
import { capacitorStorage } from './capacitorStorage';
import { DEFAULT_TEMPLATE_FONT_SIZE, MIN_TEMPLATE_FONT_SIZE, MAX_TEMPLATE_FONT_SIZE } from './documentDownload';


const STORE_KEY = 'doc_template';
export const DOC_TEMPLATE_EVENT = 'docTemplateChanged';

export type DocLayout = 'simple' | 'header' | 'footer';
export type DocFont = 'helvetica' | 'times' | 'courier';
export type DocLogoPosition = 'top-left' | 'top-right' | 'top-center';

export interface DocTemplateData {
  template: DocLayout;
  font: DocFont;
  fontSize: number;
  logo: string | null;
  position: DocLogoPosition;
  senderInfo: string;
  recipientInfo: string;
  footerInfo: string;
  showPageNumbers: boolean;
}

export const DEFAULT_DOC_TEMPLATE: DocTemplateData = {
  template: 'simple',
  font: 'helvetica',
  fontSize: DEFAULT_TEMPLATE_FONT_SIZE,
  logo: null,
  position: 'top-left',
  senderInfo: '',
  recipientInfo: '',
  footerInfo: '',
  showPageNumbers: false,
};

export type DocTemplateSource = 'own' | 'team';

export interface DocTemplateRecord {
  v: 1;
  updatedAt: string;
  deleted?: boolean;
  source?: DocTemplateSource;
  owner?: string;
  data?: DocTemplateData;
}

const MAX_TEXT = 2000;
const MAX_LOGO_CHARS = 1_400_000;

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  (typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback);

const text = (v: unknown): string =>
  typeof v === 'string' ? v.replace(/\u0000/g, '').slice(0, MAX_TEXT) : '';

export function sanitizeDocTemplate(raw: unknown): DocTemplateData {
  const r: any = raw && typeof raw === 'object' ? raw : {};
  const size = Number(r.fontSize);
  const logo =
    typeof r.logo === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(r.logo) && r.logo.length <= MAX_LOGO_CHARS
      ? r.logo
      : null;
  return {
    template: oneOf(r.template, ['simple', 'header', 'footer'] as const, 'simple'),
    font: oneOf(r.font, ['helvetica', 'times', 'courier'] as const, 'helvetica'),
    fontSize: isFinite(size) && size > 0 ? Math.min(MAX_TEMPLATE_FONT_SIZE, Math.max(MIN_TEMPLATE_FONT_SIZE, size)) : DEFAULT_DOC_TEMPLATE.fontSize,
    logo,
    position: oneOf(r.position, ['top-left', 'top-right', 'top-center'] as const, 'top-left'),
    senderInfo: text(r.senderInfo),
    recipientInfo: text(r.recipientInfo),
    footerInfo: text(r.footerInfo),
    showPageNumbers: r.showPageNumbers === true,
  };
}

export function isDefaultDocTemplate(t: DocTemplateData): boolean {
  const d = DEFAULT_DOC_TEMPLATE;
  return (
    t.template === d.template && t.font === d.font && t.fontSize === d.fontSize && !t.logo && t.position === d.position &&
    !t.senderInfo.trim() && !t.recipientInfo.trim() && !t.footerInfo.trim() && t.showPageNumbers === d.showPageNumbers
  );
}


function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('read'));
    reader.readAsDataURL(file);
  });
}

export async function prepareLogo(file: File): Promise<string | null> {
  if (!/^image\/(png|jpe?g)$/i.test(file.type)) return null;
  try {
    const original = await readAsDataUrl(file);
    const img = await loadImage(original);
    const isJpeg = /jpe?g/i.test(file.type);
    for (const maxSide of [800, 500, 300]) {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return original.length <= MAX_LOGO_CHARS ? original : null;
      if (isJpeg) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const out = isJpeg ? canvas.toDataURL('image/jpeg', 0.88) : canvas.toDataURL('image/png');
      if (out.length <= MAX_LOGO_CHARS) return out;
    }
    return null;
  } catch {
    return null;
  }
}


async function readRecord(): Promise<DocTemplateRecord | null> {
  try {
    const raw = await storage.settings.get(STORE_KEY);
    if (!raw) return null;
    const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!p || p.v !== 1 || typeof p.updatedAt !== 'string') return null;
    return {
      v: 1,
      updatedAt: p.updatedAt,
      deleted: p.deleted === true ? true : undefined,
      source: p.source === 'team' ? 'team' : 'own',
      owner: typeof p.owner === 'string' ? p.owner.slice(0, 32) : undefined,
      data: p.deleted ? undefined : sanitizeDocTemplate(p.data),
    };
  } catch {
    return null;
  }
}

async function writeRecord(rec: DocTemplateRecord): Promise<void> {
  await storage.settings.set(STORE_KEY, JSON.stringify(rec));
  try { window.dispatchEvent(new CustomEvent(DOC_TEMPLATE_EVENT)); } catch { }
}

function queueCloudSync(action: 'upsert' | 'delete' = 'upsert'): void {
  import('./cloudSync')
    .then(({ isCloudSyncActive, markDirty }) =>
      isCloudSyncActive().then(on => { if (on) markDirty('settings', 'doc_template', action); })
    )
    .catch(() => { });
}

export async function getDocTemplate(): Promise<{ data: DocTemplateData; source: DocTemplateSource; updatedAt: string } | null> {
  const rec = await readRecord();
  if (!rec || rec.deleted || !rec.data) return null;
  return { data: rec.data, source: rec.source || 'own', updatedAt: rec.updatedAt };
}

async function ownerTag(): Promise<string> {
  try {
    const k = await capacitorStorage.getItem('pro_key');
    if (!k) return '';
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('doctpl|' + k));
    return Array.from(new Uint8Array(h)).slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch { return ''; }
}

export async function isTeamTemplateInUse(): Promise<boolean> {
  const rec = await readRecord();
  if (!rec || rec.deleted || !rec.data || rec.source !== 'team' || !rec.owner) return false;
  return rec.owner === (await ownerTag());
}

export async function clearLocalDocTemplate(): Promise<void> {
  try { await storage.settings.remove(STORE_KEY); } catch { }
  try { window.dispatchEvent(new CustomEvent(DOC_TEMPLATE_EVENT)); } catch { }
}

export async function saveDocTemplate(data: DocTemplateData, source: DocTemplateSource = 'own'): Promise<void> {
  const owner = source === 'team' ? (await ownerTag()) || undefined : undefined;
  await writeRecord({ v: 1, updatedAt: new Date().toISOString(), source, owner, data: sanitizeDocTemplate(data) });
  queueCloudSync();
}

export async function resetDocTemplate(): Promise<void> {
  await writeRecord({ v: 1, updatedAt: new Date().toISOString(), deleted: true });
  queueCloudSync();
}


export async function getDocTemplateCloudJson(): Promise<string | null> {
  const rec = await readRecord();
  return rec ? JSON.stringify(rec) : null;
}

export async function applyDocTemplateCloudJson(json: string): Promise<boolean> {
  let cloud: any;
  try { cloud = JSON.parse(json); } catch { return false; }
  if (!cloud || cloud.v !== 1 || typeof cloud.updatedAt !== 'string' || isNaN(Date.parse(cloud.updatedAt))) return false;
  const local = await readRecord();
  if (local && Date.parse(local.updatedAt) >= Date.parse(cloud.updatedAt)) {
    return Date.parse(local.updatedAt) > Date.parse(cloud.updatedAt);
  }
  await writeRecord({
    v: 1,
    updatedAt: cloud.updatedAt,
    deleted: cloud.deleted === true ? true : undefined,
    source: cloud.source === 'team' ? 'team' : 'own',
    owner: typeof cloud.owner === 'string' ? cloud.owner.slice(0, 32) : undefined,
    data: cloud.deleted ? undefined : sanitizeDocTemplate(cloud.data),
  });
  return false;
}
