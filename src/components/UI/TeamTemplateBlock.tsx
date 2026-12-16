import React, { useEffect, useState } from 'react';
import { FileText, Loader2, Check } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { ConfirmOverlay } from './ConfirmOverlay';
import { fetchTeamTemplate } from '../../utils/teamShare';
import {
  DOC_TEMPLATE_EVENT,
  DocTemplateData,
  getDocTemplate,
  isTeamTemplateInUse,
  isDefaultDocTemplate,
  sanitizeDocTemplate,
  saveDocTemplate,
} from '../../utils/docTemplate';

interface Props {
  admin: boolean;
  onClose: () => void;
}

export function TeamTemplateBlock({ admin, onClose }: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);
  const [usingTeam, setUsingTeam] = useState(false);
  const [pending, setPending] = useState<DocTemplateData | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = () => isTeamTemplateInUse().then((v) => { if (alive) setUsingTeam(v); });
    refresh();
    window.addEventListener(DOC_TEMPLATE_EVENT, refresh);
    return () => { alive = false; window.removeEventListener(DOC_TEMPLATE_EVENT, refresh); };
  }, []);

  const openEditor = () => {
    onClose();
    window.dispatchEvent(new CustomEvent('openDocTemplateSettings', { detail: { mode: 'team' } }));
  };

  const apply = async (data: DocTemplateData) => {
    await saveDocTemplate(data, 'team');
    setPending(null);
    setMessage({ text: t('doctpl_team_applied'), tone: 'ok' });
  };

  const useTeamTemplate = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await fetchTeamTemplate();
      if (r.status !== 'ok') {
        const key =
          r.status === 'not_available' ? 'doctpl_team_need_cloud'
          : r.status === 'needs_key' ? 'doctpl_member_need_key'
          : r.status === 'none' ? 'doctpl_team_none'
          : r.status === 'unreadable' ? 'doctpl_team_unreadable'
          : 'doctpl_error_network';
        setMessage({ text: t(key as any), tone: 'warn' });
        return;
      }
      let data: DocTemplateData;
      try { data = sanitizeDocTemplate(JSON.parse(r.json)?.data); }
      catch { setMessage({ text: t('doctpl_team_unreadable'), tone: 'warn' }); return; }
      const own = await getDocTemplate();
      if (own && own.source === 'own' && !isDefaultDocTemplate(own.data)) setPending(data);
      else await apply(data);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-6 p-4 bg-blue-50/60 dark:bg-blue-900/10 rounded-xl border border-blue-100 dark:border-blue-900/30 flex items-start gap-3 text-left">
      <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-1">{t('doctpl_team_block_title')}</h4>
        <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed mb-3">
          {admin ? t('doctpl_team_block_admin') : t('doctpl_team_block_member')}
        </p>
        {admin ? (
          <button
            onClick={openEditor}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg transition-colors"
          >
            {t('doctpl_team_block_edit')}
          </button>
        ) : (
          <>
            <button
              onClick={useTeamTemplate}
              disabled={busy}
              className="inline-flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-medium rounded-lg transition-colors"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {t('doctpl_team_use')}
            </button>
            {usingTeam && !message && (
              <p className="mt-2 inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                <Check size={13} /> {t('doctpl_team_in_use')}
              </p>
            )}
          </>
        )}
        {message && (
          <p className={`mt-2 text-xs ${message.tone === 'ok' ? 'text-green-600 dark:text-green-400' : 'text-amber-700 dark:text-amber-400'}`}>
            {message.text}
          </p>
        )}
      </div>

      {pending && (
        <ConfirmOverlay
          title={t('doctpl_team_replace_title')}
          message={t('doctpl_team_replace_text')}
          confirmLabel={t('doctpl_team_replace_confirm')}
          icon={<FileText size={28} className="text-blue-600 dark:text-[#d9a420]" />}
          onConfirm={() => apply(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
}
