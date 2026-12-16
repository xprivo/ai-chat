import React, { useMemo, useState } from 'react';
import { X, Plus, Pencil, Trash2, Check, Brain, Lock, ShieldCheck, SlidersHorizontal, ArrowBigUpDash, PaintRoller, History, Loader2 } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { Portal } from '../UI/Portal';
import { ConfirmOverlay } from '../UI/ConfirmOverlay';
import {
  useMemory, setMemoryEnabled, setMemoryAuto, addMemoryEntry, editMemoryEntry, deleteMemoryEntry,
  clearAutoMemories, clearAllMemories, turnOffMemory, optimizeMemory, restoreMemoryBackup, memoryOptimizeAvailable, MEMORY_CONTEXT_MAX_CHARS, MEMORY_ENTRY_MAX_CHARS, MEMORY_EVERY_N_MESSAGES,
} from '../../utils/memory';

interface MemoryOverlayProps {
  hasPro: boolean;
  onClose: () => void;
  onUpgrade: () => void;
}

const Toggle: React.FC<{ checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }> = ({ checked, disabled, onChange }) => (
  <label className={`relative inline-flex items-center flex-shrink-0 ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
    <input type="checkbox" className="sr-only peer" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <div className="w-11 h-6 bg-gray-200 rounded-full peer dark:bg-neutral-700 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600 dark:peer-checked:bg-[#d9a420]" />
  </label>
);

const dateLabel = (ts: number, lang: string) => {
  try { return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ts)); }
  catch { return new Date(ts).toLocaleDateString(); }
};

export const MemoryOverlay: React.FC<MemoryOverlayProps> = ({ hasPro, onClose, onUpgrade }) => {
  const { t, language } = useTranslation();
  const [data] = useMemory();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [optimizing, setOptimizing] = useState(false);
  const [confirm, setConfirm] = useState<{ title: string; message?: string; label: string; danger?: boolean; icon?: React.ReactNode; run: () => void } | null>(null);
  const [optNote, setOptNote] = useState<{ ok: boolean; text: string } | null>(null);

  const locked = !hasPro;
  const usedChars = useMemo(
    () => Math.min(MEMORY_CONTEXT_MAX_CHARS, data.entries.reduce((n, e) => n + e.text.length + 14, 0)),
    [data.entries],
  );
  const autoCount = data.entries.filter(e => e.origin === 'auto').length;
  const sorted = useMemo(() => [...data.entries].sort((a, b) => b.createdAt - a.createdAt), [data.entries]);

  const saveNew = async () => { await addMemoryEntry(draft); setDraft(''); setAdding(false); };
  const saveEdit = async () => { if (editId) await editMemoryEntry(editId, editText); setEditId(null); };
  const doOptimize = async () => {
    setOptimizing(true); setOptNote(null);
    const res = await optimizeMemory({ hasPro });
    setOptimizing(false);
    if (!res) return;
    if ('error' in res) setOptNote({ ok: false, text: t('memory_optimize_failed') });
    else if (res.changed) setOptNote({ ok: true, text: t('memory_optimized', { from: res.before, to: res.after }) });
    else setOptNote({ ok: true, text: t('memory_optimize_nochange') });
  };
  const runOptimize = () => setConfirm({
    title: t('memory_optimize'),
    message: t('memory_optimize_confirm').replace(/^[^?]*\?\s*/, '') + (data.backup ? `\n\n${t('memory_optimize_replace_backup')}` : ''),
    label: t('memory_optimize'),
    icon: <PaintRoller size={28} className="text-blue-600 dark:text-[#d9a420]" />,
    run: doOptimize,
  });
  const runRestore = () => setConfirm({
    title: t('memory_restore'),
    message: t('memory_restore_confirm').replace(/^[^?]*\?\s*/, ''),
    label: t('memory_restore'),
    icon: <History size={28} className="text-blue-600 dark:text-[#d9a420]" />,
    run: async () => { if (await restoreMemoryBackup()) setOptNote({ ok: true, text: t('memory_restored') }); },
  });
  const askAndRun = (label: string, fn: () => Promise<void>, message?: string) => setConfirm({ title: label, message, label, danger: true, run: fn });

  return (
    <Portal>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[10003] flex items-center justify-center p-0 sm:p-4" onClick={onClose}>
        <div
          className="bg-white dark:bg-neutral-900 w-screen sm:w-[800px] sm:max-w-[90vw] h-full sm:h-auto sm:max-h-[90vh] sm:rounded-3xl shadow-2xl border border-gray-100 dark:border-neutral-800 flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-neutral-800 flex-shrink-0" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d]">
                <Brain size={18} className="text-white" />
              </div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white tracking-tight">{t('memory_title')}</h2>
              {!hasPro && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-black text-white dark:bg-white dark:text-black">
                  <ArrowBigUpDash size={11} />PRO
                </span>
              )}
            </div>
            <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors" aria-label="Close"><X size={22} /></button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {locked && (
              <div className="rounded-2xl border border-amber-300/70 dark:border-[#d9a420]/40 bg-amber-50 dark:bg-[#d9a420]/10 p-4 flex gap-3">
                <div className="w-9 h-9 flex-shrink-0 rounded-xl flex items-center justify-center bg-black dark:bg-white">
                  <ArrowBigUpDash size={18} className="text-white dark:text-black" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">{t('memory_pro_only_title')}</p>
                  <p className="text-sm text-gray-600 dark:text-gray-300 mt-0.5 leading-relaxed">{t('memory_pro_only_text')}</p>
                  <button onClick={() => { onClose(); onUpgrade(); }} className="mt-3 text-sm font-bold text-white px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d] hover:scale-[1.02] active:scale-[0.98] transition-transform">
                    {t('memory_get_pro')}
                  </button>
                </div>
              </div>
            )}

            <div className={`space-y-3 ${locked ? 'opacity-50 pointer-events-none select-none' : ''}`} aria-disabled={locked}>
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-gray-200 dark:border-neutral-800 p-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">{t('memory_enable')}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('memory_enable_desc')}</p>
                </div>
                <Toggle checked={!locked && data.enabled} disabled={locked} onChange={(v) => setMemoryEnabled(v)} />
              </div>
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-gray-200 dark:border-neutral-800 p-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">{t('memory_auto')}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('memory_auto_desc', { n: MEMORY_EVERY_N_MESSAGES })}</p>
                </div>
                <Toggle checked={!locked && data.auto} disabled={locked || !data.enabled} onChange={(v) => setMemoryAuto(v)} />
              </div>
            </div>

            <div className={`${locked || !data.enabled ? 'opacity-50 pointer-events-none select-none' : ''}`}>
              <div className="flex items-end justify-between mb-2">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                  {t('memory_saved')} <span className="font-normal text-gray-500">({data.entries.length})</span>
                </h3>
                <span className="text-[11px] text-gray-500 dark:text-gray-400">{t('memory_usage', { used: usedChars, max: MEMORY_CONTEXT_MAX_CHARS })}</span>
              </div>
              <div className="h-1 rounded-full bg-gray-100 dark:bg-neutral-800 overflow-hidden mb-3">
                <div className="h-full rounded-full bg-blue-600 dark:bg-[#d9a420]" style={{ width: `${Math.round((usedChars / MEMORY_CONTEXT_MAX_CHARS) * 100)}%` }} />
              </div>

              <div className="rounded-2xl border border-gray-200 dark:border-neutral-800 overflow-hidden">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 bg-gray-50 dark:bg-neutral-950/60 text-sm font-medium">
                  <button
                    disabled={autoCount === 0}
                    onClick={() => askAndRun(t('memory_clear_auto'), clearAutoMemories)}
                    className="text-red-500 hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed"
                  >{t('memory_clear_auto')}</button>
                  <button
                    disabled={data.entries.length === 0}
                    onClick={() => askAndRun(t('memory_clear_all'), clearAllMemories)}
                    className="text-red-500 hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed"
                  >{t('memory_clear_all')}</button>
                  <button
                    disabled={optimizing || !memoryOptimizeAvailable(data)}
                    onClick={runOptimize}
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-[#d9a420] hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed"
                  >{optimizing ? <Loader2 size={15} className="animate-spin" /> : <PaintRoller size={15} />}{optimizing ? t('memory_optimizing') : t('memory_optimize')}</button>
                  {data.backup && (
                    <button disabled={optimizing} onClick={runRestore} className="inline-flex items-center gap-1 text-gray-700 dark:text-gray-300 hover:opacity-80 disabled:opacity-40">
                      <History size={15} />{t('memory_restore')}
                    </button>
                  )}
                  <span className="flex-1" />
                  <button onClick={() => { setAdding(true); setEditId(null); }} className="inline-flex items-center gap-1 text-blue-600 dark:text-[#d9a420] hover:opacity-80" title={t('memory_add')}>
                    <Plus size={16} />{t('memory_add')}
                  </button>
                </div>

                {(optNote || data.backup) && (
                  <div className="px-4 py-2 border-t border-gray-200 dark:border-neutral-800 text-xs space-y-0.5">
                    {optNote && <p className={optNote.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}>{optNote.text}</p>}
                    {data.backup && <p className="text-gray-500 dark:text-gray-400">{t('memory_backup_info', { date: dateLabel(data.backup.savedAt, language), n: data.backup.entries.length })}</p>}
                  </div>
                )}

                {adding && (
                  <div className="px-4 py-3 border-t border-gray-200 dark:border-neutral-800">
                    <textarea
                      autoFocus value={draft} maxLength={MEMORY_ENTRY_MAX_CHARS} rows={3}
                      onChange={(e) => setDraft(e.target.value)} placeholder={t('memory_add_placeholder')}
                      className="w-full text-sm rounded-lg border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-gray-900 dark:text-white p-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-[#d9a420]"
                    />
                    <div className="flex justify-end gap-2 mt-2">
                      <button onClick={() => { setAdding(false); setDraft(''); }} className="px-3 py-1.5 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-white">{t('cancel')}</button>
                      <button onClick={saveNew} disabled={!draft.trim()} className="px-3 py-1.5 text-sm font-semibold text-white rounded-lg bg-blue-600 dark:bg-[#d9a420] disabled:opacity-50">{t('save')}</button>
                    </div>
                  </div>
                )}

                <div className="max-h-[38vh] overflow-y-auto divide-y divide-gray-100 dark:divide-neutral-800">
                  {sorted.length === 0 && !adding && (
                    <p className="px-4 py-8 text-sm text-center text-gray-500 dark:text-gray-400">{t('memory_empty')}</p>
                  )}
                  {sorted.map((e) => (
                    <div key={e.id} className="px-4 py-3 bg-white dark:bg-neutral-900">
                      <div className="flex items-center gap-2 flex-wrap text-xs text-gray-500 dark:text-gray-400 mb-1">
                        <span>{dateLabel(e.createdAt, language)}</span>
                        <span className={`px-2 py-0.5 rounded-full font-medium ${e.origin === 'user' ? 'bg-gray-100 text-gray-700 dark:bg-neutral-800 dark:text-gray-300' : 'bg-blue-100 text-blue-700 dark:bg-[#d9a420]/15 dark:text-[#d9a420]'}`}>
                          {e.origin === 'user' ? t('memory_yours') : t('memory_from_chats')}
                        </span>
                        {e.private && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                            <Lock size={10} />{t('memory_private')}
                          </span>
                        )}
                        <span className="flex-1" />
                        {editId !== e.id && (
                          <>
                            <button onClick={() => { setEditId(e.id); setEditText(e.text); setAdding(false); }} className="p-1 hover:text-gray-900 dark:hover:text-white" title={t('edit')}><Pencil size={14} /></button>
                            <button onClick={() => deleteMemoryEntry(e.id)} className="p-1 hover:text-red-500" title={t('delete')}><Trash2 size={14} /></button>
                          </>
                        )}
                      </div>
                      {editId === e.id ? (
                        <div>
                          <textarea
                            autoFocus value={editText} maxLength={MEMORY_ENTRY_MAX_CHARS} rows={3}
                            onChange={(ev) => setEditText(ev.target.value)}
                            className="w-full text-sm rounded-lg border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-gray-900 dark:text-white p-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-[#d9a420]"
                          />
                          <div className="flex justify-end gap-2 mt-2">
                            <button onClick={() => setEditId(null)} className="px-3 py-1.5 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-white">{t('cancel')}</button>
                            <button onClick={saveEdit} className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-semibold text-white rounded-lg bg-blue-600 dark:bg-[#d9a420]"><Check size={14} />{t('save')}</button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-gray-900 dark:text-gray-100 leading-relaxed break-words">{e.text}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="rounded-2xl bg-gray-50 dark:bg-neutral-950/60 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white"><SlidersHorizontal size={15} />{t('memory_control_title')}</p>
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-1.5 leading-relaxed">{t('memory_control_text')}</p>
              </div>
              <div className="rounded-2xl bg-gray-50 dark:bg-neutral-950/60 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white"><ShieldCheck size={15} className="text-emerald-600 dark:text-emerald-400" />{t('memory_protected_title')}</p>
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-1.5 leading-relaxed">{t('memory_protected_text')}</p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-gray-100 dark:border-neutral-800 flex-shrink-0" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}>
            <p className="text-xs text-gray-500 dark:text-gray-400">{t('memory_turn_off_desc')}</p>
            <button
              disabled={locked || (!data.enabled && data.entries.length === 0)}
              onClick={() => askAndRun(t('memory_turn_off'), turnOffMemory, t('memory_turn_off_desc'))}
              className="flex-shrink-0 px-4 py-2 text-sm font-medium rounded-xl border border-red-400 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40 disabled:cursor-not-allowed"
            >{t('memory_turn_off')}</button>
          </div>
        </div>
      </div>
      {confirm && (
        <ConfirmOverlay
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.label}
          tone={confirm.danger ? 'danger' : 'default'}
          icon={confirm.icon}
          onCancel={() => setConfirm(null)}
          onConfirm={() => { const run = confirm.run; setConfirm(null); run(); }}
        />
      )}
    </Portal>
  );
};
