import { Chat } from '../types';

export function resolveChatModelInfo(chat: Chat): { lastModel?: string; lastModelPrivate: boolean; usedPrivateMode: boolean } {
  let lastModel = chat.lastModel;
  let lastModelPrivate = chat.lastModelPrivate;
  let usedPrivateMode = chat.usedPrivateMode === true;

  for (let i = chat.messages.length - 1; i >= 0; i--) {
    const m = chat.messages[i];
    if (m.role === 'assistant' && m.model && !m.isError && !m.contextLimit) {
      if (lastModel === undefined) lastModel = m.model;
      if (lastModelPrivate === undefined) lastModelPrivate = m.privateMode === true;
      break;
    }
  }
  if (!usedPrivateMode) usedPrivateMode = chat.messages.some(m => m.privateMode === true) || lastModelPrivate === true;

  return { lastModel, lastModelPrivate: lastModelPrivate === true, usedPrivateMode };
}

export function withModelInfo(chat: Chat): Chat {
  const info = resolveChatModelInfo(chat);
  if (info.lastModel === undefined && !info.usedPrivateMode) return chat;
  return {
    ...chat,
    ...(info.lastModel !== undefined && { lastModel: info.lastModel }),
    lastModelPrivate: info.lastModelPrivate,
    usedPrivateMode: info.usedPrivateMode,
  };
}

const DEFAULT_NORMAL_MODEL = 'xprivo';

export function pickRestoredModel(
  chat: Chat,
  models: Array<{ id: string; meta?: any }>,
  currentSelected?: string,
  opts?: { globalE2ee?: boolean; hasPro?: boolean },
): string | null {
  const isSelectable = (m: { meta?: any }) => !m.meta?.model_type;
  const isPrivate = (m: { meta?: any }) => m.meta?.is_private_mode === true && m.meta?.provider !== 'xp_e2ee';

  if (chat.messages.length === 0) {
    if (!opts?.globalE2ee) return null;
    const current = currentSelected ? models.find(m => m.id === currentSelected) : undefined;
    if (current && isPrivate(current)) return null;
    const usable = (m: { meta?: any }) => isPrivate(m) && isSelectable(m)
      && (opts.hasPro || (m.meta?.free_access === true && m.meta?.uses_pro_model !== true));
    return models.find(usable)?.id ?? null;
  }
  const info = resolveChatModelInfo(chat);

  if (info.lastModelPrivate) {
    const priv = models.filter(m => isPrivate(m) && isSelectable(m));
    return (priv.find(m => m.id === info.lastModel) ?? priv[0])?.id ?? null;
  }

  const defaultNormal = (): string | null =>
    (models.find(m => m.id === DEFAULT_NORMAL_MODEL && !isPrivate(m)) ?? models.find(m => !isPrivate(m) && isSelectable(m)))?.id ?? null;

  if (info.lastModel) {
    const last = models.find(m => m.id === info.lastModel);
    if (last && !isPrivate(last) && isSelectable(last)) return last.id;
    return defaultNormal();
  }

  const current = currentSelected ? models.find(m => m.id === currentSelected) : undefined;
  return current && isPrivate(current) ? defaultNormal() : null;
}
