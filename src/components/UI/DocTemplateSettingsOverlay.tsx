import React, { useEffect, useState } from 'react';
import { X, Check, Loader2, Lock, CloudOff, KeyRound, UsersRound } from 'lucide-react';
import { Button } from './Button';
import { Portal } from './Portal';
import { ConfirmOverlay } from './ConfirmOverlay';
import { DocTemplateForm } from './DocTemplateForm';
import { TemplatePreviewOverlay } from './TemplatePreviewOverlay';
import { useTranslation } from '../../hooks/useTranslation';
import { isCloudSyncActive } from '../../utils/cloudSync';
import {
  DEFAULT_DOC_TEMPLATE,
  DocTemplateData,
  DocTemplateSource,
  getDocTemplate,
  resetDocTemplate,
  sanitizeDocTemplate,
  saveDocTemplate,
} from '../../utils/docTemplate';
import {
  adminPublishTeamTemplate,
  adminRemoveTeamTemplate,
  fetchTeamTemplate,
  useTeamShare,
} from '../../utils/teamShare';

export type DocTemplateMode = 'own' | 'team';

interface Props {
  isOpen: boolean;
  mode: DocTemplateMode;
  onClose: () => void;
}

export function DocTemplateSettingsOverlay({ isOpen, mode, onClose }: Props) {
  const { t } = useTranslation();
  const team = useTeamShare();
  const [tpl, setTpl] = useState<DocTemplateData>(DEFAULT_DOC_TEMPLATE);
  const [source, setSource] = useState<DocTemplateSource | null>(null);
  const [exists, setExists] = useState(false);
  const [cloudOn, setCloudOn] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<'reset' | 'remove' | null>(null);
  const [previewOptions, setPreviewOptions] = useState<any>(null);

  const teamReady = !!team && team.available && team.isAdmin && team.phase === 'ready';

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setTpl(DEFAULT_DOC_TEMPLATE);
    setSource(null);
    setExists(false);
    setSaved(false);
    setError('');
    setConfirm(null);
    setPreviewOptions(null);
    isCloudSyncActive().then((on) => { if (!cancelled) setCloudOn(on); }).catch(() => {});

    if (mode === 'own') {
      setLoading(true);
      getDocTemplate()
        .then((r) => {
          if (cancelled) return;
          if (r) { setTpl(r.data); setSource(r.source); setExists(true); }
        })
        .finally(() => { if (!cancelled) setLoading(false); });
    }
    return () => { cancelled = true; };
  }, [isOpen, mode]);

  useEffect(() => {
    if (!isOpen || mode !== 'team' || !teamReady) return;
    let cancelled = false;
    setLoading(true);
    fetchTeamTemplate()
      .then((r) => {
        if (cancelled) return;
        if (r.status === 'ok') {
          try {
            const rec = JSON.parse(r.json);
            setTpl(sanitizeDocTemplate(rec?.data));
            setExists(true);
          } catch { setError(t('doctpl_team_unreadable')); }
        } else if (r.status === 'unreadable') {
          setError(t('doctpl_team_unreadable'));
        } else if (r.status === 'error') {
          setError(t('doctpl_error_network'));
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode, teamReady]);

  if (!isOpen) return null;

  const update = (next: DocTemplateData) => {
    setTpl(next);
    setSaved(false);
  };

  const sampleOptions = () => ({ ...tpl, response: t('doctpl_sample_text') });

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      if (mode === 'own') {
        await saveDocTemplate(tpl, 'own');
        setSource('own');
        setExists(true);
        setSaved(true);
      } else {
        const res = await adminPublishTeamTemplate(JSON.stringify({ v: 1, updatedAt: new Date().toISOString(), data: sanitizeDocTemplate(tpl) }));
        if (res.ok) { setExists(true); setSaved(true); }
        else setError(res.error === 'too_large' ? t('doctpl_error_too_large') : res.error === 'needs_key' ? t('doctpl_team_need_key') : t('doctpl_error_network'));
      }
    } finally {
      setBusy(false);
    }
  };

  const doReset = async () => {
    setConfirm(null);
    setBusy(true);
    setError('');
    try {
      if (mode === 'own') {
        await resetDocTemplate();
        setTpl(DEFAULT_DOC_TEMPLATE);
        setSource(null);
        setExists(false);
        setSaved(false);
      } else {
        const ok = await adminRemoveTeamTemplate();
        if (ok) { setTpl(DEFAULT_DOC_TEMPLATE); setExists(false); setSaved(false); }
        else setError(t('doctpl_error_network'));
      }
    } finally {
      setBusy(false);
    }
  };

  const note = (icon: React.ReactNode, text: string, tone: 'info' | 'warn' = 'info') => (
    <div
      className={`mb-4 p-3 rounded-lg border flex items-start gap-3 text-xs leading-relaxed ${
        tone === 'warn'
          ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-900/20 text-gray-700 dark:text-gray-200'
          : 'border-blue-100 dark:border-blue-900/40 bg-blue-50/60 dark:bg-blue-900/10 text-gray-700 dark:text-gray-300'
      }`}
    >
      <span className="mt-0.5 flex-shrink-0">{icon}</span>
      <span>{text}</span>
    </div>
  );

  let teamBlocker: React.ReactNode = null;
  if (mode === 'team') {
    if (!team) {
      teamBlocker = <div className="py-10 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-gray-400" /></div>;
    } else if (!team.cloudSync) {
      teamBlocker = note(<CloudOff size={16} className="text-amber-600" />, t('doctpl_team_need_cloud'), 'warn');
    } else if (!team.inTeam || !team.isAdmin) {
      teamBlocker = note(<UsersRound size={16} className="text-amber-600" />, t('doctpl_team_admin_only'), 'warn');
    } else if (team.phase === 'loading') {
      teamBlocker = <div className="py-10 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-gray-400" /></div>;
    } else if (team.phase !== 'ready') {
      teamBlocker = (
        <div>
          {note(<KeyRound size={16} className="text-amber-600" />, t('doctpl_team_need_key'), 'warn')}
          <Button
            onClick={() => {
              onClose();
              window.dispatchEvent(new CustomEvent('openStorageView', { detail: { view: 'team' } }));
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            {t('team_open_folders')}
          </Button>
        </div>
      );
    }
  }

  const showForm = mode === 'own' || teamReady;
  const title = mode === 'own' ? t('doctpl_settings_title') : t('doctpl_team_title');

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[10003] flex items-center justify-center p-4"
        style={{
          paddingTop: 'max(1rem, env(safe-area-inset-top))',
          paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        }}
      >
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
        <div
          className="relative max-h-[88vh] w-[1000px] max-w-full flex flex-col bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-800"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex-shrink-0 border-b border-gray-200 dark:border-gray-800 p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">{title}</h2>
              <button
                onClick={onClose}
                className="shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                aria-label={t('template_preview_close')}
              >
                <X size={24} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
              {mode === 'own' ? t('doctpl_settings_desc') : t('doctpl_team_desc')}
            </p>
            {mode === 'own' && source === 'team' && note(<UsersRound size={16} className="text-blue-600" />, t('doctpl_from_team_note'))}
            {mode === 'own' && cloudOn !== null && (
              cloudOn
                ? note(<Lock size={16} className="text-green-600" />, t('doctpl_storage_cloud'))
                : note(<CloudOff size={16} className="text-gray-500" />, t('doctpl_storage_local'))
            )}
            {mode === 'team' && showForm && note(<Lock size={16} className="text-green-600" />, t('doctpl_team_e2ee_note'))}

            {teamBlocker}

            {showForm && (loading
              ? <div className="py-10 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-gray-400" /></div>
              : <DocTemplateForm value={tpl} onChange={update} />)}

            {error && <p className="mt-4 text-sm text-red-600 dark:text-red-400">{error}</p>}
          </div>

          {showForm && (
            <div className="flex-shrink-0 p-6 border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
              <div className="flex items-center justify-between gap-3 mb-3 min-h-[24px]">
                <button
                  type="button"
                  disabled={!exists || busy}
                  onClick={() => setConfirm(mode === 'own' ? 'reset' : 'remove')}
                  className="text-sm text-red-600 dark:text-red-400 hover:underline disabled:opacity-40 disabled:no-underline"
                >
                  {mode === 'own' ? t('doctpl_reset') : t('doctpl_team_remove')}
                </button>
                {saved && (
                  <span className="inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                    <Check size={14} /> {mode === 'own' ? t('doctpl_saved') : t('doctpl_team_published')}
                  </span>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <Button variant="outline" onClick={() => setPreviewOptions(sampleOptions())} disabled={busy} className="flex-1">
                  {t('template_btn_preview')}
                </Button>
                <Button onClick={save} disabled={busy || loading} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white">
                  {busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : mode === 'own' ? t('doctpl_save') : t('doctpl_team_publish')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <TemplatePreviewOverlay
        isOpen={!!previewOptions}
        options={previewOptions || sampleOptions()}
        onClose={() => setPreviewOptions(null)}
      />

      {confirm && (
        <ConfirmOverlay
          title={confirm === 'reset' ? t('doctpl_reset_confirm_title') : t('doctpl_team_remove_confirm_title')}
          message={confirm === 'reset' ? t('doctpl_reset_confirm_text') : t('doctpl_team_remove_confirm_text')}
          confirmLabel={confirm === 'reset' ? t('doctpl_reset') : t('doctpl_team_remove')}
          tone="danger"
          onConfirm={doReset}
          onCancel={() => setConfirm(null)}
        />
      )}
    </Portal>
  );
}
