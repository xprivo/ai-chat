import { useEffect, useState } from 'react';
import { ArrowLeft, Users, Folder, ChevronRight, KeyRound, Loader2, Copy, Check, Settings, X, Trash2, Plus, Minus, Pencil, Globe, Lightbulb } from 'lucide-react';
import { Portal } from '../UI/Portal';
import { useTranslation } from '../../hooks/useTranslation';
import { StorageFile } from '../../utils/userStorage';
import {
  useTeamShare, GLOBAL_GROUP, scheduleTeamShareSync, syncTeamShare, enterTeamKey, createTeamKey, getTeamKeyDisplay,
  countTeamFolders, getAdminMembers, AdminMember, adminCreateGroup, adminRenameGroup, adminDeleteGroup,
  adminSetMemberGroups, adminSetGroupMembers, adminSetGroupWriters, getGroupWriters, adminSetGroupExpertWriters, getGroupExpertWriters, TeamGroup,
} from '../../utils/teamShare';
import { SharedWithMe } from './SharedWithMe';
import { SharedByMe } from './SharedByMe';
import { CloudSyncOverlay } from '../UI/CloudSyncOverlay';
import { getSharedByMeData, SharedFolder } from '../../utils/sharedStorage';
import { groupLabel } from './TeamBits';
import { ListSearchBar, matchesQuery, sortByName, NameSort } from '../UI/ListSearch';

interface TeamStorageProps {
  onBack: () => void;
  onChatWithFile?: (file: StorageFile) => void;
}

function KeyBox({ value }: { value: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2">
      <div className="p-3 rounded-xl bg-gray-50 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700">
        <p className="font-mono text-sm break-all leading-relaxed text-gray-900 dark:text-white select-all">{value}</p>
      </div>
      <button
        onClick={() => { navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg"
      >
        {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? t('team_key_copied') : t('team_key_copy')}
      </button>
      <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{t('team_key_share_hint')}</p>
    </div>
  );
}


function Modal({ children, onClose, z = 10090, wide = false, top = false }: { children: React.ReactNode; onClose: () => void; z?: number; wide?: boolean; top?: boolean }) {
  const [kb, setKb] = useState(false);
  const touch = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const up = touch && (top || kb);
  const isField = (el: EventTarget | null) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'range'].includes(el.type));
  return (
    <Portal>
      <div
        className={`fixed inset-0 flex ${up ? 'items-start' : 'items-end'} sm:items-center justify-center bg-black/50 p-0 sm:p-4`}
        style={{ zIndex: z, paddingTop: up ? 'calc(env(safe-area-inset-top, 0px) + 12px)' : undefined }}
        onClick={onClose}
      >
        <div
          className={`max-w-[800px] max-h-[90vh] overflow-y-auto bg-white dark:bg-neutral-900 ${up ? 'rounded-2xl w-[calc(100%-1.5rem)]' : 'rounded-t-2xl'} sm:rounded-2xl shadow-xl`}
          style={up ? { maxHeight: 'min(90vh, calc(100dvh - 430px))' } : undefined}
          onClick={e => e.stopPropagation()}
          onFocus={e => { if (isField(e.target)) setKb(true); }}
          onBlur={() => { setTimeout(() => { if (!isField(document.activeElement)) setKb(false); }, 150); }}
        >
          {children}
        </div>
      </div>
    </Portal>
  );
}

function ModalHeader({ title, onClose, onBack }: { title: string; onClose: () => void; onBack?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-2 px-5 pt-5 pb-2">
      <div className="flex items-center gap-2 min-w-0">
        {onBack && <button onClick={onBack} className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 flex-shrink-0 -ml-2"><ArrowLeft size={18} /></button>}
        <h3 className="text-base font-bold text-gray-900 dark:text-white truncate">{title}</h3>
      </div>
      <button onClick={onClose} aria-label={t('teamshare_close')} className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 flex-shrink-0"><X size={18} /></button>
    </div>
  );
}

function MemberText({ m }: { m: AdminMember }) {
  const { t } = useTranslation();
  return (
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{m.name || m.email || t('team_unnamed_user')}{m.isSelf ? <span className="text-xs font-normal text-gray-500"> · {t('team_member_you')}</span> : null}</p>
      {m.name && m.email && <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{m.email}</p>}
    </div>
  );
}

export function GroupMembersPopup({ title, names, members, onClose, onAddMember }: { title: string; names?: string[]; members?: AdminMember[]; onClose: () => void; onAddMember?: () => void }) {
  const { t } = useTranslation();
  const empty = (members ? members.length : names?.length || 0) === 0;
  return (
    <Modal onClose={onClose}>
      <ModalHeader title={title} onClose={onClose} />
      <div className={`px-5 space-y-2 ${onAddMember ? 'pb-3' : 'pb-5'}`}>
        {empty && <p className="text-sm text-gray-500 dark:text-gray-400">{t('team_no_members_in_group')}</p>}
        {members?.map(m => <div key={m.id} className="flex items-center gap-2 p-2.5 rounded-lg bg-gray-50 dark:bg-neutral-800"><MemberText m={m} /></div>)}
        {!members && names?.map((n, i) => <div key={i} className="p-2.5 rounded-lg bg-gray-50 dark:bg-neutral-800 text-sm text-gray-900 dark:text-white">{n || <span className="italic text-gray-500 dark:text-gray-400">{t('team_unnamed_user')}</span>}</div>)}
        {!members && <p className="text-xs text-gray-500 dark:text-gray-400 pt-1">{t('team_members_visible_hint')}</p>}
      </div>
      {onAddMember && (
        <div className="sticky bottom-0 px-5 pt-3 pb-5 bg-white dark:bg-neutral-900 border-t border-gray-100 dark:border-neutral-800">
          <button onClick={onAddMember} className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl">
            <Plus size={16} /> {t('team_add_member')}
          </button>
        </div>
      )}
    </Modal>
  );
}


type GView = 'menu' | 'rename' | 'members' | 'writers';

function GroupModal({ group, members, onClose, onChanged, startAdd = false }: { group: TeamGroup; members: AdminMember[]; onClose: () => void; onChanged: () => Promise<void>; startAdd?: boolean }) {
  const { t } = useTranslation();
  const isGlobal = group.id === GLOBAL_GROUP;
  const addNow = startAdd && !isGlobal;
  const [view, setView] = useState<GView>(addNow ? 'members' : 'menu');
  const [mode, setMode] = useState<'view' | 'add' | 'remove'>(addNow ? 'add' : 'view');
  const [sel, setSel] = useState<string[]>([]);
  const [name, setName] = useState(group.name);
  const [writersKind, setWritersKind] = useState<'folders' | 'experts'>('folders');
  const [writers, setWriters] = useState<'all' | string[]>(() => getGroupWriters(group.id));
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => { setQ(''); }, [view, mode]);

  const inGroup = isGlobal ? members : members.filter(m => m.groups.includes(group.id));
  const outGroup = isGlobal ? [] : members.filter(m => !m.groups.includes(group.id));
  const title = isGlobal ? t('team_group_global') : group.name;
  const shownList = mode === 'add' ? outGroup : inGroup;
  const searchable = view === 'members' && shownList.length > 6;
  const vis = (l: AdminMember[]) => l.filter(m => matchesQuery(q, m.name, m.email));
  const noMatch = <p className="text-sm text-gray-500 dark:text-gray-400">{t('team_search_no_results')}</p>;
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); await onChanged(); } finally { setBusy(false); } };
  const toggle = (id: string) => setSel(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));
  const back = () => { if (view === 'members' && mode !== 'view') { setMode('view'); setSel([]); } else { setView('menu'); setMode('view'); setSel([]); } };

  const menuBtn = (label: string, onClick: () => void, icon: React.ReactNode, danger = false) => (
    <button onClick={onClick} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-left transition-colors hover:bg-gray-50 dark:hover:bg-neutral-800 ${danger ? 'text-red-600 dark:text-red-400' : 'text-gray-700 dark:text-gray-300'}`}>
      {icon}<span className="font-medium">{label}</span>
    </button>
  );
  const checkRow = (m: AdminMember, checked: boolean, onChange: () => void) => (
    <label key={m.id} className="flex items-center gap-3 p-2.5 rounded-lg bg-gray-50 dark:bg-neutral-800 cursor-pointer">
      <input type="checkbox" checked={checked} onChange={onChange} className="w-4 h-4 accent-blue-600 flex-shrink-0" />
      <MemberText m={m} />
    </label>
  );

  return (
    <Modal onClose={onClose} z={10095} top={view === 'rename'}>
      <ModalHeader title={view === 'menu' ? title : view === 'rename' ? t('team_edit_name') : view === 'members' ? (mode === 'add' ? t('team_add_member') : mode === 'remove' ? t('team_remove_member') : t('team_show_members')) : writersKind === 'experts' ? t('team_who_can_add_experts') : t('team_who_can_add')} onClose={onClose} onBack={view === 'menu' ? undefined : back} />
      <div className="px-5 pb-5">
        {view === 'menu' && (
          <div className="space-y-1">
            {!isGlobal && menuBtn(t('team_edit_name'), () => setView('rename'), <Pencil size={18} className="text-gray-500" />)}
            {menuBtn(t('team_show_members'), () => setView('members'), <Users size={18} className="text-gray-500" />)}
            {menuBtn(t('team_who_can_add'), () => { setWritersKind('folders'); setWriters(getGroupWriters(group.id)); setView('writers'); }, <Check size={18} className="text-gray-500" />)}
            {menuBtn(t('team_who_can_add_experts'), () => { setWritersKind('experts'); setWriters(getGroupExpertWriters(group.id)); setView('writers'); }, <Lightbulb size={18} className="text-gray-500" />)}
            {!isGlobal && (confirmDelete ? (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/10 space-y-2">
                <p className="text-sm text-red-700 dark:text-red-300">{t('team_group_delete_confirm')}</p>
                <div className="flex gap-2">
                  <button disabled={busy} onClick={async () => { setBusy(true); try { await adminDeleteGroup(group.id); await onChanged(); onClose(); } finally { setBusy(false); } }} className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-50">{t('team_delete_group')}</button>
                  <button onClick={() => setConfirmDelete(false)} className="px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-neutral-800 rounded-lg">{t('cancel')}</button>
                </div>
              </div>
            ) : menuBtn(t('team_delete_group'), () => setConfirmDelete(true), <Trash2 size={18} />, true))}
          </div>
        )}

        {view === 'rename' && (
          <div className="space-y-3">
            <input
              value={name}
              maxLength={40}
              autoFocus
              onChange={e => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 rounded-lg text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <button disabled={busy || !name.trim()} onClick={() => run(async () => { if (await adminRenameGroup(group.id, name)) setView('menu'); })} className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-40">
              {busy && <Loader2 size={14} className="animate-spin" />} {t('save')}
            </button>
          </div>
        )}

        {view === 'members' && (
          <div className="space-y-3">
            {isGlobal && <p className="text-xs text-gray-500 dark:text-gray-400">{t('team_members_global_hint')}</p>}
            {!isGlobal && mode === 'view' && (
              <div className="flex gap-2">
                <button onClick={() => { setMode('add'); setSel([]); }} className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg"><Plus size={14} /> {t('team_add_member')}</button>
                <button onClick={() => { setMode('remove'); setSel([]); }} disabled={!inGroup.length} className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-lg disabled:opacity-40"><Minus size={14} /> {t('team_remove_member')}</button>
              </div>
            )}
            {searchable && <ListSearchBar value={q} onChange={setQ} placeholder={t('team_search_members_ph')} />}
            {mode === 'view' && (
              <div className="space-y-1.5">
                {!inGroup.length && <p className="text-sm text-gray-500 dark:text-gray-400">{t('team_no_members_in_group')}</p>}
                {!!inGroup.length && !vis(inGroup).length && noMatch}
                {vis(inGroup).map(m => <div key={m.id} className="flex items-center gap-2 p-2.5 rounded-lg bg-gray-50 dark:bg-neutral-800"><MemberText m={m} /></div>)}
              </div>
            )}
            {mode === 'add' && (
              <>
                <div className="space-y-1.5">
                  {!outGroup.length && <p className="text-sm text-gray-500 dark:text-gray-400">{t('team_no_members_to_add')}</p>}
                  {!!outGroup.length && !vis(outGroup).length && noMatch}
                  {vis(outGroup).map(m => checkRow(m, sel.includes(m.id), () => toggle(m.id)))}
                </div>
                <button disabled={busy || !sel.length} onClick={() => run(async () => { if (await adminSetGroupMembers(group.id, [...inGroup.map(m => m.id), ...sel])) { setMode('view'); setSel([]); } })} className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-40">
                  {busy && <Loader2 size={14} className="animate-spin" />} {t('team_add_selected')}
                </button>
              </>
            )}
            {mode === 'remove' && (
              <>
                <div className="space-y-1.5">{!!inGroup.length && !vis(inGroup).length && noMatch}{vis(inGroup).map(m => checkRow(m, sel.includes(m.id), () => toggle(m.id)))}</div>
                <button disabled={busy || !sel.length} onClick={() => run(async () => { if (await adminSetGroupMembers(group.id, inGroup.map(m => m.id).filter(id => !sel.includes(id)))) { setMode('view'); setSel([]); } })} className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-xl disabled:opacity-40">
                  {busy && <Loader2 size={14} className="animate-spin" />} {t('team_remove_selected')}
                </button>
              </>
            )}
          </div>
        )}

        {view === 'writers' && (
          <div className="space-y-3">
            <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 dark:border-neutral-700 cursor-pointer">
              <input type="radio" checked={writers === 'all'} onChange={() => setWriters('all')} className="accent-blue-600" />
              <span className="text-sm text-gray-900 dark:text-white">{t('team_writers_all')}</span>
            </label>
            <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 dark:border-neutral-700 cursor-pointer">
              <input type="radio" checked={writers !== 'all'} onChange={() => setWriters(writers === 'all' ? [] : writers)} className="accent-blue-600" />
              <span className="text-sm text-gray-900 dark:text-white">{t('team_writers_selected')}</span>
            </label>
            {writers !== 'all' && (
              <div className="space-y-1.5">
                {!inGroup.length && <p className="text-sm text-gray-500 dark:text-gray-400">{t('team_no_members_in_group')}</p>}
                {inGroup.map(m => checkRow(m, (writers as string[]).includes(m.id), () => setWriters(p => { const a = p as string[]; return a.includes(m.id) ? a.filter(x => x !== m.id) : [...a, m.id]; })))}
              </div>
            )}
            <p className="text-xs text-gray-500 dark:text-gray-400">{writersKind === 'experts' ? t('team_writers_experts_hint') : t('team_writers_hint')}</p>
            <button disabled={busy} onClick={() => run(async () => { if (await (writersKind === 'experts' ? adminSetGroupExpertWriters : adminSetGroupWriters)(group.id, writers)) setView('menu'); })} className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-40">
              {busy && <Loader2 size={14} className="animate-spin" />} {t('save')}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}


export function AdminPanel({ onClose, openGroupId }: { onClose: () => void; openGroupId?: string }) {
  const { t } = useTranslation();
  const st = useTeamShare();
  const [members, setMembers] = useState<AdminMember[] | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [newGroup, setNewGroup] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);
  const [editGroupId, setEditGroupId] = useState<string | null>(openGroupId ?? null);
  const [gq, setGq] = useState('');
  const [gSort, setGSort] = useState<NameSort>(null);
  const [mq, setMq] = useState('');
  const [mSort, setMSort] = useState<NameSort>(null);
  const [startAddFor, setStartAddFor] = useState<string | null>(openGroupId ?? null);
  const groups = (st?.groups || []).filter(g => g.id !== GLOBAL_GROUP);
  const editGroup = editGroupId ? (st?.groups || []).find(g => g.id === editGroupId) : undefined;

  const reload = async () => { setMembers(await getAdminMembers()); };
  useEffect(() => { reload(); }, [st?.groups.length, st?.phase]);

  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); await reload(); } finally { setBusy(false); } };
  const toggleGroup = (m: AdminMember, gid: string) =>
    run(() => adminSetMemberGroups(m.id, m.groups.includes(gid) ? m.groups.filter(x => x !== gid) : [...m.groups, gid]));
  const addGroup = async () => {
    const name = newGroup.trim();
    if (!name || busy) return;
    setBusy(true); setCreating(name); setNewGroup('');
    try { if (!(await adminCreateGroup(name))) setNewGroup(name); }
    finally { setCreating(null); setBusy(false); }
  };
  const replaceKey = async () => {
    if (!window.confirm(t('team_key_replace_confirm'))) return;
    setBusy(true);
    try { const r = await createTeamKey(); if (r.ok) { setKey(r.key); setShowKey(true); } } finally { setBusy(false); }
  };

  const groupRow = (g: TeamGroup) => (
    <div key={g.id} className="flex items-center gap-2 p-2.5 rounded-lg bg-gray-50 dark:bg-neutral-800">
      <div className="flex items-center gap-2 min-w-0 flex-1 text-sm text-gray-900 dark:text-white">
        {g.id === GLOBAL_GROUP ? <Globe size={15} className="flex-shrink-0 text-gray-500" /> : <Folder size={15} className="flex-shrink-0 text-gray-500" />}
        <span className="font-medium truncate">{groupLabel(g, t)}</span>
        {g.id === GLOBAL_GROUP && <span className="text-xs text-gray-500 truncate">· {t('team_group_global_hint')}</span>}
      </div>
      <button onClick={() => setEditGroupId(g.id)} aria-label={t('team_edit_group')} title={t('team_edit_group')} className="w-9 h-9 flex items-center justify-center text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 rounded-lg hover:bg-gray-200 dark:hover:bg-neutral-700 flex-shrink-0"><Pencil size={16} /></button>
    </div>
  );

  return (
    <>
      <Modal onClose={onClose} wide>
        <ModalHeader title={t('team_manage')} onClose={onClose} />
        <div className="px-5 pb-6 space-y-6">

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2"><KeyRound size={15} /> {t('team_key_title')}</h4>
            {showKey && key ? <KeyBox value={key} /> : (
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={async () => { setKey(await getTeamKeyDisplay()); setShowKey(true); }}
                  className="px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg"
                >{t('team_key_show')}</button>
                <button onClick={replaceKey} disabled={busy} className="px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-lg disabled:opacity-50">{t('team_key_replace')}</button>
              </div>
            )}
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2"><Users size={15} /> {t('team_groups_title')}</h4>
            <ListSearchBar value={gq} onChange={setGq} placeholder={t('team_search_groups_ph')} sort={gSort} onSort={setGSort} />
            {matchesQuery(gq, t('team_group_global')) && groupRow({ id: GLOBAL_GROUP, name: '' })}
            {sortByName(groups.filter(g => matchesQuery(gq, g.name)), gSort, g => g.name).map(groupRow)}
            {creating && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-gray-50 dark:bg-neutral-800 opacity-80">
                <Loader2 size={15} className="animate-spin flex-shrink-0 text-gray-500" />
                <span className="text-sm font-medium truncate text-gray-900 dark:text-white">{creating}</span>
              </div>
            )}
            {!!gq.trim() && !matchesQuery(gq, t('team_group_global')) && !groups.some(g => matchesQuery(gq, g.name)) && <p className="text-sm text-gray-500 dark:text-gray-400">{t('team_search_no_results')}</p>}
            <div className="flex items-center gap-2 pt-1">
              <input
                value={newGroup}
                maxLength={40}
                onChange={e => setNewGroup(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') addGroup(); }}
                placeholder={t('team_group_new_ph')}
                className="flex-1 px-3 py-2 text-sm bg-gray-50 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 rounded-lg text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <button
                disabled={busy || !newGroup.trim()}
                onClick={addGroup}
                className="flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-40"
              >{busy && creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} {t('team_group_add')}</button>
            </div>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-gray-900 dark:text-white">{t('team_members_title')}</h4>
            <p className="text-xs text-gray-500 dark:text-gray-400">{t('team_members_hint')}</p>
            {!members && <Loader2 size={16} className="animate-spin text-gray-400" />}
            {!!members && <ListSearchBar value={mq} onChange={setMq} placeholder={t('team_search_members_ph')} sort={mSort} onSort={setMSort} />}
            {!!members && !!mq.trim() && !members.some(m => matchesQuery(mq, m.name, m.email)) && <p className="text-sm text-gray-500 dark:text-gray-400">{t('team_search_no_results')}</p>}
            {members && sortByName(members.filter(m => matchesQuery(mq, m.name, m.email)), mSort, m => m.name || m.email || '').map(m => (
              <div key={m.id} className="p-3 rounded-xl border border-gray-200 dark:border-neutral-700 space-y-2">
                <p className="text-sm text-gray-900 dark:text-white truncate">
                  <span className="font-medium">{m.name || m.email || t('team_member_no_email')}</span>
                  {m.name && m.email ? <span className="text-xs text-gray-500 dark:text-gray-400"> · {m.email}</span> : null}
                  <span className="text-xs text-gray-500 dark:text-gray-400">{m.isSelf ? ` · ${t('team_member_you')}` : ''}{m.inactive ? ` · ${t('team_member_inactive')}` : ''}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs leading-normal border border-transparent bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300">{t('team_group_global')}</span>
                  {groups.map(g => {
                    const on = m.groups.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        disabled={busy}
                        onClick={() => toggleGroup(m, g.id)}
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs leading-normal border transition-colors disabled:opacity-50 ${on ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'border-gray-200 dark:border-neutral-700 text-gray-500 dark:text-gray-400'}`}
                      >{on ? '✓ ' : ''}{g.name}</button>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        </div>
      </Modal>
      {editGroup && members && (
        <GroupModal key={editGroup.id} group={editGroup} members={members} startAdd={editGroup.id === startAddFor} onClose={() => { setEditGroupId(null); setStartAddFor(null); }} onChanged={reload} />
      )}
    </>
  );
}


export function TeamStorage({ onBack, onChatWithFile }: TeamStorageProps) {
  const { t } = useTranslation();
  const st = useTeamShare();
  const [groupId, setGroupId] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [showAdmin, setShowAdmin] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [showCloudLogin, setShowCloudLogin] = useState(false);
  const [ownFolders, setOwnFolders] = useState<SharedFolder[]>([]);
  const [byMe, setByMe] = useState<{ folderId?: string; createGroup?: string } | null>(null);
  const [membersFor, setMembersFor] = useState<string | null>(null);
  const [adminMembers, setAdminMembers] = useState<AdminMember[]>([]);
  const [manageGroupId, setManageGroupId] = useState<string | null>(null);

  useEffect(() => { scheduleTeamShareSync(200); }, []);
  useEffect(() => {
    const load = () => countTeamFolders().then(setCounts).catch(() => {});
    const loadOwn = () => getSharedByMeData().then(d => setOwnFolders(d.folders.filter(f => f.teamOnly === 1))).catch(() => {});
    load(); loadOwn();
    const both = () => { load(); loadOwn(); };
    window.addEventListener('sharedStorageChanged', both);
    return () => window.removeEventListener('sharedStorageChanged', both);
  }, [st?.phase, groupId, byMe]);

  if (byMe) {
    return (
      <SharedByMe
        onBack={() => setByMe(null)}
        onChatWithFile={onChatWithFile}
        initialFolderId={byMe.folderId}
        startCreateTeamGroup={byMe.createGroup}
      />
    );
  }

  if (groupId) {
    const g = st?.groups.find(x => x.id === groupId);
    const canSeeMembers = !!g && (st?.isAdmin || (g.id !== GLOBAL_GROUP && !!g.members));
    const membersOfThis = st?.isAdmin ? adminMembers.filter(m => g?.id === GLOBAL_GROUP || m.groups.includes(groupId)) : undefined;
    return (
      <>
      <SharedWithMe
        headerExtra={canSeeMembers ? (
          <button
            onClick={async () => { if (st?.isAdmin) setAdminMembers(await getAdminMembers()); setMembersFor(groupId); }}
            title={t('team_group_members')}
            aria-label={t('team_group_members')}
            className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
          ><Users size={20} className="sm:w-[18px] sm:h-[18px]" /></button>
        ) : undefined}
        onBack={() => setGroupId(null)}
        onChatWithFile={onChatWithFile}
        teamGroupId={groupId}
        teamGroupName={groupLabel(g, t)}
        teamOwnFolders={ownFolders.filter(f => (f.teamGroup || GLOBAL_GROUP) === groupId)}
        onOpenOwnFolder={(id) => setByMe({ folderId: id })}
        onAddToGroup={g?.canAdd === false ? undefined : () => setByMe({ createGroup: groupId })}
      />
      {membersFor === groupId && (
        <GroupMembersPopup
          title={`${t('team_group_members')} · ${groupLabel(g, t)}`}
          names={st?.isAdmin ? undefined : g?.members}
          members={membersOfThis}
          onClose={() => setMembersFor(null)}
          onAddMember={st?.isAdmin && groupId !== GLOBAL_GROUP ? () => setManageGroupId(groupId) : undefined}
        />
      )}
      {manageGroupId && (
        <AdminPanel
          openGroupId={manageGroupId}
          onClose={() => { setManageGroupId(null); getAdminMembers().then(setAdminMembers).catch(() => {}); }}
        />
      )}
      </>
    );
  }

  const unlock = async () => {
    if (!input.trim() || busy) return;
    setBusy(true); setError('');
    try {
      const r = await enterTeamKey(input);
      if (r.ok) setInput('');
      else setError(t({ format: 'team_err_format', wrong_key: 'team_err_wrong', not_set_up: 'team_err_not_set_up', network: 'team_err_network' }[r.error]));
    } finally { setBusy(false); }
  };
  const create = async () => {
    setBusy(true); setError('');
    try {
      const r = await createTeamKey();
      if (r.ok) setCreatedKey(r.key); else setError(t('team_err_network'));
    } finally { setBusy(false); }
  };

  const header = (
    <div className="flex items-center justify-between mb-4">
      <div className="flex items-center gap-2">
        <button onClick={onBack} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors -ml-2 sm:ml-0">
          <ArrowLeft size={20} className="sm:w-[18px] sm:h-[18px]" />
        </button>
        <h3 className="text-sm font-bold text-gray-900 dark:text-white">{t('team_title')}</h3>
      </div>
      {st?.isAdmin && st.phase === 'ready' && (
        <button onClick={() => setShowAdmin(true)} aria-label={t('team_manage')} title={t('team_manage')} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded-lg">
          <Settings size={20} className="sm:w-[18px] sm:h-[18px]" />
        </button>
      )}
    </div>
  );

  const keyForm = (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2"><KeyRound size={16} /> {t('team_enter_key_title')}</h4>
      <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{st?.phase === 'key_invalid' ? t('team_key_invalid') : t('team_enter_key_text')}</p>
      <textarea
        value={input}
        onChange={e => setInput(e.target.value)}
        rows={3}
        spellCheck={false}
        autoCapitalize="characters"
        placeholder={t('team_key_placeholder')}
        className="w-full px-3 py-2 font-mono text-sm bg-gray-50 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 rounded-lg text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <button onClick={unlock} disabled={busy || !input.trim()} className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-40">
        {busy && <Loader2 size={14} className="animate-spin" />} {t('team_key_unlock')}
      </button>
      {st?.isAdmin && (
        <button onClick={create} disabled={busy} className="w-full text-xs text-gray-500 dark:text-gray-400 hover:underline">{t('team_key_replace')}</button>
      )}
    </div>
  );

  let body: React.ReactNode;
  if (!st || st.phase === 'loading' && st.available) {
    body = <div className="flex justify-center py-10"><Loader2 size={20} className="animate-spin text-gray-400" /></div>;
  } else if (!st.inTeam) {
    body = <p className="text-sm text-gray-500 dark:text-gray-400">{t('team_not_in_team')}</p>;
  } else if (!st.cloudSync) {
    body = (
      <div className="text-sm text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 rounded-lg p-3 leading-relaxed space-y-2.5">
        <p>{t('teamshare_needs_sync')}</p>
        <button onClick={() => setShowCloudLogin(true)} className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg">{t('team_cloud_signin')}</button>
      </div>
    );
  } else if (createdKey) {
    body = (
      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white">{t('team_key_created')}</h4>
        <KeyBox value={createdKey} />
        <button onClick={() => setCreatedKey(null)} className="w-full py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl">{t('teamshare_close')}</button>
      </div>
    );
  } else if (st.phase === 'error') {
    body = (
      <div className="space-y-3">
        <p className="text-sm text-red-600 dark:text-red-400">{t('teamshare_error')}</p>
        <button onClick={() => syncTeamShare(true)} className="px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded-lg">OK</button>
      </div>
    );
  } else if (st.phase === 'not_set_up') {
    body = st.isAdmin ? (
      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white">{t('team_setup_title')}</h4>
        <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{t('team_setup_text')}</p>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button onClick={create} disabled={busy} className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-40">
          {busy && <Loader2 size={14} className="animate-spin" />} {t('team_create_key')}
        </button>
      </div>
    ) : <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{t('team_not_set_up_member')}</p>;
  } else if (st.phase === 'needs_key' || st.phase === 'key_invalid') {
    body = keyForm;
  } else {
    body = (
      <div className="space-y-2">
        {st.groups.map(g => (
          <button key={g.id} onClick={() => setGroupId(g.id)} className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-xl transition-colors text-left">
            <div className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0 text-blue-500">
              {g.id === GLOBAL_GROUP ? <Globe size={20} /> : <Folder size={20} />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{groupLabel(g, t)}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{g.id === GLOBAL_GROUP ? `${t('team_group_global_hint')} · ` : ''}{t('team_folders_label').replace('{n}', String(counts[g.id] || 0))}</p>
            </div>
            <ChevronRight size={18} className="text-gray-400" />
          </button>
        ))}
        <p className="text-xs text-gray-500 dark:text-gray-400 px-1 pt-2 leading-relaxed">{t('team_share_how')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {header}
      {body}
      {showAdmin && <AdminPanel onClose={() => setShowAdmin(false)} />}
      {showCloudLogin && (
        <Portal>
          <CloudSyncOverlay onClose={() => setShowCloudLogin(false)} onActivated={() => scheduleTeamShareSync(500)} />
        </Portal>
      )}
    </div>
  );
}
