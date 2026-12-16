import { useEffect } from 'react';
import { Users } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { useTeamShare, GLOBAL_GROUP, TeamGroup } from '../../utils/teamShare';

export function groupLabel(g: TeamGroup | undefined, t: (k: string) => string): string {
  if (!g || g.id === GLOBAL_GROUP) return t('team_group_global');
  return g.name || '…';
}

export function TeamBadge() {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1 ml-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 align-middle">
      <Users size={10} /> {t('teamshare_badge')}
    </span>
  );
}

export function TeamGroupLine({ groupId }: { groupId: string }) {
  const { t } = useTranslation();
  const st = useTeamShare();
  const g = st?.groups.find(x => x.id === groupId);
  const label = groupId === GLOBAL_GROUP || g ? groupLabel(g, t) : '…';
  return (
    <p className="text-xs text-blue-600 dark:text-blue-400 flex items-center gap-1 mt-0.5">
      <Users size={11} /> {t('teamshare_badge')} · {label}
    </p>
  );
}

export function TeamGroupPicker({ value, onChange }: { value: string; onChange: (gid: string) => void }) {
  const { t } = useTranslation();
  const st = useTeamShare();
  const allowed = (st?.groups || []).filter(g => g.canAdd !== false);
  const current = allowed.some(g => g.id === value) ? value : (allowed[0]?.id ?? GLOBAL_GROUP);
  useEffect(() => { if (st?.phase === 'ready' && allowed.length && current !== value) onChange(current); }, [st?.phase, current, value]);
  if (!st || !st.inTeam) return null;
  if (!st.cloudSync) return <p className="text-xs text-gray-500 dark:text-gray-400 px-1 leading-relaxed">{t('teamshare_needs_sync')}</p>;
  if (st.phase !== 'ready') return <p className="text-xs text-gray-500 dark:text-gray-400 px-1 leading-relaxed">{t('team_unlock_first')}</p>;
  if (!allowed.length) return <p className="text-xs text-gray-500 dark:text-gray-400 px-1 leading-relaxed">{t('team_no_add_rights')}</p>;
  return (
    <div className="space-y-1.5 px-1">
      <label className="text-xs font-medium text-gray-600 dark:text-gray-400">{t('team_share_pick_group')}</label>
      <select
        value={current}
        onChange={e => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 rounded-lg text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
      >
        {allowed.map(g => <option key={g.id} value={g.id}>{groupLabel(g, t)}</option>)}
      </select>
      <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{t('teamshare_toggle_hint')}</p>
    </div>
  );
}
