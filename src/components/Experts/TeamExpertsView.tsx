import { useEffect, useMemo, useState } from 'react';
import { X, MessageCircle, Plus, Search, Copy, Check, Trash2, Pencil, Undo2, ChevronDown, ChevronUp, Loader2, Users, Globe, Folder } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { Expert, TeamExpert } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';
import {
  useTeamShare, useTeamExperts, GLOBAL_GROUP, syncTeamExperts, scheduleTeamShareSync, adminRemoveTeamExpert,
} from '../../utils/teamShare';
import { createExpert } from '../../utils/expertsStorage';
import { groupLabel } from '../Storage/TeamBits';
import { ListSearchBar, matchesQuery, sortByName, NameSort } from '../UI/ListSearch';
import { useExpertSort, compareExperts, ExpertFilterButton, ExpertSortChips, OwnerFilter } from './ExpertSort';

interface TeamExpertsViewProps {
  isOpen: boolean;
  onClose: () => void;
  experts: Expert[];
  onUpdateExperts: (experts: Expert[]) => void;
  onChatWithExpert: (expertId: string) => void;
  onEditExpert: (expert: Expert) => void;
  onCreateInGroup: (groupId: string) => void;
  onLimitReached: () => void;
}

interface Row {
  key: string;
  chatId: string;
  name: string;
  description: string;
  instructions: string;
  icon: string;
  by: string;
  time: number;
  mine?: Expert;
  team?: TeamExpert;
}

const MAX_EXPERTS = 40;
const MAX_GROUP_CHIPS = 4;

const iconOf = (name: string) => (LucideIcons as any)[name] || LucideIcons.Brain;

export function TeamExpertsView({ isOpen, onClose, experts, onUpdateExperts, onChatWithExpert, onEditExpert, onCreateInGroup, onLimitReached }: TeamExpertsViewProps) {
  const { t } = useTranslation();
  const st = useTeamShare();
  const teamExperts = useTeamExperts();
  const [groupId, setGroupId] = useState<string>(GLOBAL_GROUP);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [copied, setCopied] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [pickGroup, setPickGroup] = useState(false);
  const [gq, setGq] = useState('');
  const [gSort, setGSort] = useState<NameSort>('asc');
  const [owner, setOwner] = useState<OwnerFilter>('all');
  const sort = useExpertSort('name');

  const ready = !!st && st.available && st.phase === 'ready';

  useEffect(() => {
    if (!isOpen) return;
    setConfirmRemove(null);
    if (st?.phase === 'ready') {
      setRefreshing(true);
      syncTeamExperts(true).finally(() => setRefreshing(false));
    } else if (st?.available) {
      scheduleTeamShareSync(300);
    }
  }, [isOpen, st?.phase]);

  useEffect(() => {
    if (st && !st.groups.some(g => g.id === groupId)) setGroupId(GLOBAL_GROUP);
  }, [st?.groups, groupId]);

  const groups = st?.groups || [];
  const group = groups.find(g => g.id === groupId);

  const rowsFor = (gid: string): Row[] => {
    const mine: Row[] = experts.filter(e => (e.teamShares || []).includes(gid)).map(e => ({
      key: `m:${e.id}`, chatId: e.id, name: e.name, description: e.description, instructions: e.instructions, icon: e.icon, by: '', time: new Date(e.createdAt).getTime() || 0, mine: e,
    }));
    const others: Row[] = teamExperts.filter(te => te.groups.includes(gid)).map(te => ({
      key: te.id, chatId: te.id, name: te.name, description: te.description, instructions: te.instructions, icon: te.icon, by: te.by, time: te.sharedAt || 0, team: te,
    }));
    return [...mine, ...others];
  };

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const g of groups) out[g.id] = rowsFor(g.id).length;
    return out;
  }, [groups, experts, teamExperts]);

  const kinds = useMemo(() => {
    const all = rowsFor(groupId);
    return { mine: all.filter(r => r.mine).length, others: all.filter(r => r.team).length };
  }, [groupId, experts, teamExperts]);
  const showOwner = kinds.mine > 0 && kinds.others > 0;
  const effOwner: OwnerFilter = showOwner ? owner : 'all';

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rowsFor(groupId)
      .filter(r => effOwner === 'all' || (effOwner === 'mine' ? !!r.mine : !!r.team))
      .filter(r => !q || r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q))
      .sort(compareExperts<Row>(sort.field, sort.dir, r => ({ name: r.name, time: r.time })));
  }, [groupId, experts, teamExperts, query, effOwner, sort.field, sort.dir]);

  if (!isOpen) return null;

  const handleCopy = (te: TeamExpert) => {
    if (experts.length >= MAX_EXPERTS) { onLimitReached(); return; }
    const copy = createExpert({
      name: te.name.slice(0, 30),
      description: te.description.slice(0, 60),
      instructions: te.instructions.slice(0, 1500),
      icon: te.icon,
    });
    onUpdateExperts([...experts, copy]);
    setCopied(prev => new Set(prev).add(te.id));
  };

  const handleUnshare = (e: Expert) => {
    onUpdateExperts(experts.map(x => x.id === e.id ? { ...x, teamShares: (x.teamShares || []).filter(g => g !== groupId) } : x));
  };

  const handleAdminRemove = async (te: TeamExpert) => {
    setBusy(true);
    try { await adminRemoveTeamExpert(te); } finally { setBusy(false); setConfirmRemove(null); }
  };

  const title = groupLabel(group, t);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-[1000px] max-w-full sm:max-w-xl md:max-w-2xl lg:max-w-4xl max-h-[90vh] min-h-[min(520px,80vh)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 p-4 border-b border-gray-200 dark:border-gray-700">
          <div className="flex-1 min-w-0 flex items-center gap-2">
            <Users size={20} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white break-words">{t('team_experts_title')}</h2>
            {refreshing && <Loader2 size={16} className="animate-spin text-gray-400" />}
          </div>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full flex-shrink-0">
            <X size={20} />
          </button>
        </div>

        {!ready ? (
          <div className="p-6 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
            {!st?.available ? t('team_experts_needs_sync') : st.phase === 'loading' ? t('team_experts_loading') : st.phase === 'error' ? t('team_experts_error') : t('team_experts_needs_key')}
          </div>
        ) : (
          <>
            <div className="p-4 pb-3 border-b border-gray-200 dark:border-gray-700 space-y-3">
              {groups.length > MAX_GROUP_CHIPS ? (
                <button
                  type="button"
                  onClick={() => { setGq(''); setPickGroup(true); }}
                  aria-haspopup="dialog"
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm font-medium border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors"
                >
                  {groupId === GLOBAL_GROUP ? <Globe size={16} className="text-gray-500 flex-shrink-0" /> : <Folder size={16} className="text-gray-500 flex-shrink-0" />}
                  <span className="flex-1 min-w-0 truncate text-left">{groupLabel(group, t)}</span>
                  {!!counts[groupId] && <span className="text-xs text-gray-500 dark:text-gray-400">{counts[groupId]}</span>}
                  <ChevronDown size={16} className="text-gray-400 flex-shrink-0" />
                </button>
              ) : (
                <div className="flex gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                  {groups.map(g => (
                    <button
                      key={g.id}
                      onClick={() => { setGroupId(g.id); setOpen(null); setConfirmRemove(null); }}
                      className={`flex-shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full text-sm border transition-colors ${
                        g.id === groupId
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600'
                      }`}
                    >
                      {groupLabel(g, t)}{counts[g.id] ? <span className="ml-1.5 opacity-80">{counts[g.id]}</span> : null}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('searchExperts')}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <ExpertFilterButton open={showFilters} onToggle={() => setShowFilters(v => !v)} active={sort.changed || effOwner !== 'all'} />
                {group?.canAddExperts !== false && (
                  <button
                    onClick={() => onCreateInGroup(groupId)}
                    title={t('team_expert_new')}
                    aria-label={t('team_expert_new')}
                    className="flex items-center justify-center gap-2 h-10 px-3 sm:px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex-shrink-0 shadow-sm"
                  >
                    <Plus size={18} className="flex-shrink-0" />
                    <span className="font-medium hidden sm:inline">{t('team_expert_new')}</span>
                  </button>
                )}
              </div>

              {showFilters && <ExpertSortChips sort={sort} owner={showOwner ? owner : undefined} onOwner={setOwner} />}
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <div className="space-y-3">
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{t('team_experts_hint')}</p>
                {rows.map(r => {
                  const Icon = iconOf(r.icon);
                  const expanded = open === r.key;
                  const isCopied = !!r.team && copied.has(r.team.id);
                  return (
                    <div key={r.key} className="rounded-lg border border-gray-200 dark:border-gray-700">
                      <div className="flex flex-col items-start sm:flex-row sm:items-center gap-3 p-4">
                        <div
                          onClick={() => setOpen(expanded ? null : r.key)}
                          className="flex items-center gap-4 flex-1 min-w-0 cursor-pointer w-full"
                        >
                          <div className="flex-shrink-0 w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center">
                            <Icon size={24} className="text-blue-600 dark:text-blue-400" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="text-sm font-semibold text-gray-900 dark:text-white break-words">{r.name}</h3>
                            {r.description && <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">{r.description}</p>}
                            <p className="text-xs text-blue-600 dark:text-blue-400 mt-0.5">
                              {r.mine ? t('team_experts_by_you') : r.by ? t('team_experts_by', { name: r.by }) : t('team_experts_by_unknown')}
                            </p>
                          </div>
                          {expanded ? <ChevronUp size={18} className="text-gray-400 flex-shrink-0" /> : <ChevronDown size={18} className="text-gray-400 flex-shrink-0" />}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                          <button
                            onClick={() => onChatWithExpert(r.chatId)}
                            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                          >
                            <MessageCircle size={16} />
                            <span className="text-sm">{t('expert_chat')}</span>
                          </button>
                          {r.team && (
                            <button
                              onClick={() => handleCopy(r.team!)}
                              disabled={isCopied}
                              title={t('team_expert_copy_hint')}
                              className="flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-60 transition-colors"
                            >
                              {isCopied ? <Check size={16} className="text-green-600" /> : <Copy size={16} />}
                              <span>{isCopied ? t('team_expert_copied') : t('team_expert_copy')}</span>
                            </button>
                          )}
                          {r.mine && (
                            <>
                              <button
                                onClick={() => onEditExpert(r.mine!)}
                                title={t('editExpert')}
                                className="flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                              >
                                <Pencil size={16} />
                              </button>
                              <button
                                onClick={() => handleUnshare(r.mine!)}
                                className="flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                              >
                                <Undo2 size={16} />
                                <span>{t('team_expert_unshare')}</span>
                              </button>
                            </>
                          )}
                          {r.team && st?.isAdmin && (
                            <button
                              onClick={() => setConfirmRemove(confirmRemove === r.key ? null : r.key)}
                              title={t('team_expert_admin_remove')}
                              className="flex items-center gap-2 px-3 py-2 text-sm text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800/50 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </div>
                      {confirmRemove === r.key && r.team && (
                        <div className="mx-4 mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 space-y-2">
                          <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed">{t('team_expert_admin_remove_confirm')}</p>
                          <div className="flex gap-2">
                            <button disabled={busy} onClick={() => handleAdminRemove(r.team!)} className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-50">{t('team_expert_admin_remove')}</button>
                            <button onClick={() => setConfirmRemove(null)} className="px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-neutral-800 rounded-lg">{t('cancel')}</button>
                          </div>
                        </div>
                      )}
                      {expanded && (
                        <div className="px-4 pb-4">
                          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">{t('expertInstructions')}</p>
                          <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-words max-h-60 overflow-y-auto bg-gray-50 dark:bg-gray-900/40 rounded-lg p-3">
                            {r.instructions || '—'}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
                {rows.length === 0 && (
                  <p className="text-center text-gray-500 dark:text-gray-400 py-8">
                    {query || effOwner !== 'all' ? t('no_experts_found') : t('team_experts_empty', { group: title })}
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {pickGroup && (
        <div className="fixed inset-0 z-[60] bg-black bg-opacity-50 flex items-center justify-center p-4" onClick={(e) => { e.stopPropagation(); setPickGroup(false); }}>
          <div className="max-w-[800px] max-h-[80vh] flex flex-col bg-white dark:bg-gray-800 rounded-2xl shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 p-4 pb-2">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">{t('team_groups_title')} ({groups.length})</h3>
              <button onClick={() => setPickGroup(false)} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full"><X size={20} /></button>
            </div>
            <div className="px-4 pb-2">
              <ListSearchBar value={gq} onChange={setGq} placeholder={t('team_search_groups_ph')} sort={gSort} onSort={setGSort} autoFocus />
            </div>
            <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-1.5">
              {(() => {
                const glob = groups.filter(g => g.id === GLOBAL_GROUP && matchesQuery(gq, groupLabel(g, t)));
                const rest = sortByName(groups.filter(g => g.id !== GLOBAL_GROUP && matchesQuery(gq, g.name)), gSort, g => g.name);
                const list = [...glob, ...rest];
                if (!list.length) return <p className="text-sm text-gray-500 dark:text-gray-400 py-4 text-center">{t('team_search_no_results')}</p>;
                return list.map(g => {
                  const on = g.id === groupId;
                  return (
                    <button
                      key={g.id}
                      onClick={() => { setGroupId(g.id); setOpen(null); setConfirmRemove(null); setPickGroup(false); }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left text-sm transition-colors ${
                        on ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300'
                           : 'border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                      }`}
                    >
                      {g.id === GLOBAL_GROUP ? <Globe size={16} className="flex-shrink-0 opacity-70" /> : <Folder size={16} className="flex-shrink-0 opacity-70" />}
                      <span className="flex-1 min-w-0 truncate font-medium">{groupLabel(g, t)}</span>
                      {!!counts[g.id] && <span className="text-xs opacity-70">{counts[g.id]}</span>}
                      {on && <Check size={16} className="flex-shrink-0" />}
                    </button>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
