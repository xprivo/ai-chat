import React, { useState, useEffect } from 'react';
import { X, UsersRound, Loader2, Copy, CheckCircle, Pencil, Shield, AlertCircle, Plus, Minus, Download, Eye, EyeOff, Lock, CloudOff, FolderOpen, Info, ExternalLink } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { BetaChip } from './BetaChip';
import { SETUP_CONFIG } from '../../config/setup';
import { Portal } from './Portal';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { downloadFile } from '../../utils/documentDownload';
import { useTranslation } from '../../hooks/useTranslation';
import { setTeamE2eeOnly, setTeamPolicy, setTeamOwnName, ownNameFromTeamResponse } from '../../utils/teamPolicy';
import { isCloudSyncActive } from '../../utils/cloudSync';
import { markTeamNamesChanged, useTeamShare } from '../../utils/teamShare';
import { AdminPanel as TeamGroupsPanel } from '../Storage/TeamStorage';
import { ListSearchBar, matchesQuery, sortByName, NameSort } from './ListSearch';
import { CloudSyncOverlay } from './CloudSyncOverlay';
import { TeamTemplateBlock } from './TeamTemplateBlock';

interface TeamMember {
  pro_key: string;
  email: string;
  name?: string;
  requests_remaining: number;
  pro_requests_remaining: number;
  is_inactivated?: number | boolean;
  expires_at?: number;
}

interface TeamData {
  team_name: string;
  role: 'admin' | 'member' | 'unauthorized';
  seats?: number;
  models?: 'all' | 'eu_only';
  status?: string;
  plan_name?: string;
  members?: TeamMember[];
  custom_plan_name?: string;
  unique_team_id?: string;
  name?: string;
  name_supported?: boolean;
}

interface TeamManageOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

const MEMBER_PREVIEW = 5;
const isNative = Capacitor.isNativePlatform();

export function TeamManageOverlay({ isOpen, onClose }: TeamManageOverlayProps) {
  const { t } = useTranslation();
  const [teamData, setTeamData] = useState<TeamData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedOrgId, setCopiedOrgId] = useState(false);
  
  const [editingMember, setEditingMember] = useState<string | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editName, setEditName] = useState('');
  const [cloudOn, setCloudOn] = useState<boolean | null>(null);
  const [showCloudLogin, setShowCloudLogin] = useState(false);
  const teamSt = useTeamShare();
  const [showGroups, setShowGroups] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const [isEuOnly, setIsEuOnly] = useState(false);
  const [isE2eeOnly, setIsE2eeOnly] = useState(false);
  const [showE2eeInfo, setShowE2eeInfo] = useState(false);
  const [features, setFeatures] = useState({ web_search: true, deep_search: true, search_engine: true, image_search: true });
  const [showSovereigntyInfo, setShowSovereigntyInfo] = useState(false); 
  const [showCancelWarning, setShowCancelWarning] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const [isEditingSeats, setIsEditingSeats] = useState(false);
  const [newSeatCount, setNewSeatCount] = useState<number>(1);
  const [isUpdatingSeats, setIsUpdatingSeats] = useState(false);

  const [selectionMode, setSelectionMode] = useState<'remove' | 'reactivate' | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  
  const [currentProKey, setCurrentProKey] = useState<string | null>(null);
  const [showOrgId, setShowOrgId] = useState(false);
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberSort, setMemberSort] = useState<NameSort>(null);
  const [seatQuery, setSeatQuery] = useState('');
  
  useEffect(() => {
    if (!isOpen) {
      setTeamData(null);
      setError('');
      setEditingMember(null);
      setIsEditingSeats(false);
      setSelectionMode(null);
      setSelectedKeys([]);
      setShowOrgId(false);
      setShowAllMembers(false);
      return;
    }
    fetchTeamData();
  }, [isOpen]);

  useEffect(() => { setSeatQuery(''); }, [selectionMode]);

  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    const check = () => { isCloudSyncActive().then(v => { if (alive) setCloudOn(v); }).catch(() => {}); };
    check();
    window.addEventListener('cloudSyncStatusChanged', check);
    return () => { alive = false; window.removeEventListener('cloudSyncStatusChanged', check); };
  }, [isOpen]);

  const fetchTeamData = async () => {
    setIsLoading(true);
    setError('');
    try {
      const proKey = await capacitorStorage.getItem('pro_key');
      if (!proKey) {
        setError(t('team_manage_error_no_session'));
        setIsLoading(false);
        return;
      }

      setCurrentProKey(proKey);
      
      const response = await fetch('https://www.xprivo.com/auth/quota-team', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Pro-Key': proKey
        },
        body: JSON.stringify({ pro_key: proKey })
      });

      if (!response.ok) {
       throw new Error(t('team_manage_error_fetch'));
      }

      const data = await response.json();
      setTeamData({
        team_name: data.team_name || '',
        role: data.role || 'unauthorized',
        members: data.members || [],
        seats: data.seats || 1,
        models: data.models || 'all',
        status: data.status || 'active',
        plan_name: data.plan_name || 'team',
        custom_plan_name: data.custom_plan_name,
        unique_team_id: data.unique_team_id || '',
        name: data.role === 'member' ? String(data.name || '') : undefined,
        name_supported: data.name_supported === true
      });
      if (data.role === 'admin' || data.role === 'member') setTeamOwnName(ownNameFromTeamResponse(data, proKey));
      setIsEuOnly(data.models === 'eu_only');
      setIsE2eeOnly(data.e2ee_only === true);
      setFeatures({ web_search: data.web_search_enabled !== false, deep_search: data.deep_search_enabled !== false, search_engine: data.search_engine_enabled !== false, image_search: data.image_search_enabled !== false });
      if (data.role === 'admin' || data.role === 'member') {
        setTeamPolicy({ e2eeOnly: data.e2ee_only === true, euOnly: data.models === 'eu_only', webSearch: data.web_search_enabled !== false, deepSearch: data.deep_search_enabled !== false, searchEngine: data.search_engine_enabled !== false, imageSearch: data.image_search_enabled !== false });
      }
    } catch (err) {
      setError(t('team_manage_error_load'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleModels = async (toggleEu: boolean) => {
      setIsEuOnly(toggleEu);
      setTeamPolicy({ euOnly: toggleEu });
      const adminKey = await capacitorStorage.getItem('pro_key');
      await fetch('https://www.xprivo.com/auth/quota-team-manage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Pro-Key': adminKey },
          body: JSON.stringify({ 
              action: 'update_models', 
              models: toggleEu ? 'eu_only' : 'all' 
          })
      });
  };

  const handleToggleE2ee = async (enabled: boolean) => {
      setIsE2eeOnly(enabled);
      try {
        const adminKey = await capacitorStorage.getItem('pro_key');
        const res = await fetch('https://www.xprivo.com/auth/quota-team-manage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Pro-Key': adminKey },
            body: JSON.stringify({ action: 'update_e2ee', e2ee_only: enabled })
        });
        if (!res.ok) throw new Error('failed');
        setTeamE2eeOnly(enabled);
      } catch {
        setIsE2eeOnly(!enabled);
      }
  };

  const handleToggleFeature = async (feature: 'web_search' | 'deep_search' | 'search_engine' | 'image_search', enabled: boolean) => {
      const before = features;
      setFeatures({ ...features, [feature]: enabled });
      try {
        const adminKey = await capacitorStorage.getItem('pro_key');
        const res = await fetch('https://www.xprivo.com/auth/quota-team-manage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Pro-Key': adminKey },
            body: JSON.stringify({ action: 'update_features', [feature]: enabled })
        });
        if (!res.ok) throw new Error('failed');
        setTeamPolicy({ webSearch: feature === 'web_search' ? enabled : features.web_search, deepSearch: feature === 'deep_search' ? enabled : features.deep_search, searchEngine: feature === 'search_engine' ? enabled : features.search_engine, imageSearch: feature === 'image_search' ? enabled : features.image_search });
      } catch {
        setFeatures(before);
      }
  };

  const handleManagePlan = () => {
      setNewSeatCount(teamData?.seats || 1);
      setIsEditingSeats(true);
      setShowCancelWarning(false);
      setSelectionMode(null);
      setSelectedKeys([]);
  };

  const handleSaveSeats = async () => {
      const currentSeats = teamData?.seats || 1;
      const inactivatedMembers = teamData?.members?.filter(m => m.is_inactivated && m.pro_key !== currentProKey) || [];

      if (newSeatCount < currentSeats && selectionMode !== 'remove') {
          setSelectionMode('remove');
          setSelectedKeys([]);
          return;
      }

      if (newSeatCount > currentSeats && inactivatedMembers.length > 0 && selectionMode !== 'reactivate') {
          setSelectionMode('reactivate');
          setSelectedKeys([]);
          return;
      }

      setIsUpdatingSeats(true);
      setError('');
      try {
          const adminKey = await capacitorStorage.getItem('pro_key');
          const res = await fetch('https://www.xprivo.com/auth/quota-team-manage', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-Pro-Key': adminKey },
              body: JSON.stringify({ 
                  action: 'update_seats', 
                  seats: newSeatCount,
                  keys_to_remove: selectionMode === 'remove' ? selectedKeys : [],
                  keys_to_reactivate: selectionMode === 'reactivate' ? selectedKeys : []
              })
          });
          
          if (!res.ok) throw new Error(t('team_manage_error_update_seats'));

          setTeamData(prev => prev ? { ...prev, seats: newSeatCount } : null);
          setIsEditingSeats(false);
          setSelectionMode(null);

          setTimeout(() => {
              fetchTeamData();
          }, 3000);

      } catch (e) {
          setError(t('team_manage_error_payment_declined'));
      } finally {
          setIsUpdatingSeats(false);
      }
  };

  const toggleKeySelection = (key: string) => {
      setSelectedKeys(prev => {
          if (prev.includes(key)) return prev.filter(k => k !== key);
          if (selectionMode === 'reactivate') {
              const seatsDiff = newSeatCount - (teamData?.seats || 1);
              if (prev.length >= seatsDiff) return prev;
          }
          return [...prev, key];
      });
  };
   
  const handleCancelSubscription = async () => {
      setIsCancelling(true);
      try {
          const adminKey = await capacitorStorage.getItem('pro_key');
          const res = await fetch('https://www.xprivo.com/auth/quota-team-manage', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-Pro-Key': adminKey },
              body: JSON.stringify({ action: 'cancel_subscription' })
          });
          if (res.ok) {
              setTeamData(prev => prev ? { ...prev, status: 'cancelled' } : null);
              setShowCancelWarning(false);
          }
      } catch (e) {
          setError(t('team_manage_error_cancel_subscription'));
      } finally {
          setIsCancelling(false);
      }
  };
  
  const handleCopyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {}
  };

  const handleCopyOrgId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedOrgId(true);
      setTimeout(() => setCopiedOrgId(false), 2000);
    } catch {}
  };

  const handleEditStart = (member: TeamMember) => {
    setEditingMember(member.pro_key);
    setEditEmail(member.email || '');
    setEditName(member.name || '');
    setSaveSuccess(null);
  };

  const handleEditCancel = () => {
    setEditingMember(null);
    setEditEmail('');
  };

  const handleEditSave = async (memberProKey: string) => {
    setIsSaving(true);
    setSaveSuccess(null);
    try {
      const adminKey = await capacitorStorage.getItem('pro_key');
      if (!adminKey) throw new Error(t('team_manage_error_no_admin_key'));

      const response = await fetch('https://www.xprivo.com/auth/quota-team-manage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Pro-Key': adminKey
        },
        body: JSON.stringify({
          admin_key: adminKey,
          user_key: memberProKey,
          email: editEmail.trim(),
          ...(teamData?.name_supported ? { name: editName.trim() } : {})
        })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || t('team_manage_error_update_email'));
      }

      setSaveSuccess(memberProKey);
      setEditingMember(null);
      if (teamData?.name_supported) markTeamNamesChanged();

      if (teamData && teamData.members) {
        setTeamData({
          ...teamData,
          members: teamData.members.map(m =>
            m.pro_key === memberProKey ? { ...m, email: editEmail.trim(), ...(teamData?.name_supported ? { name: editName.trim() } : {}) } : m
          )
        });
      }
    } catch (err: any) {
      setError(err.message || t('team_manage_error_update_email'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadAllKeys = () => {
    if (!teamData || !teamData.members) return;

    let hasPendingCancel = false;
    let hasCancelled = false;

    const nonAdminKeys = teamData.members
      .filter((m) => m.pro_key !== currentProKey)
      .map((m) => {
        const isInactivated = m.is_inactivated == 1 || m.is_inactivated === true;
        const isPastExpiration = (m.expires_at || 0) * 1000 <= Date.now();
        
        if (isInactivated && isPastExpiration) {
          hasCancelled = true;
          return `${m.pro_key} (x)`;
        } else if (isInactivated && !isPastExpiration) {
          hasPendingCancel = true;
          return `${m.pro_key} (-)`;
        }
        return m.pro_key;
      });

    let fileContent = [
      t('team_manage_download_keys_header'),
      ...nonAdminKeys
    ].join('\n');

    if (hasPendingCancel || hasCancelled) {
      fileContent += '\n\n';
      if (hasPendingCancel) {
        fileContent += t('team_manage_download_keys_pending_cancel') + '\n';
      }
      if (hasCancelled) {
        fileContent += t('team_manage_download_keys_cancelled') + '\n';
      }
    }

    downloadFile(fileContent, 'team_pro_keys.txt', 'text/plain', 'download');
  };

  const getTranslatedStatus = (status?: string) => {
    if (!status) return '';
    if (['active', 'expired', 'refunded', 'cancelled'].includes(status)) {
      return t(`team_manage_status_${status}`);
    }
    return status;
  };

  const renderMemberCard = (member: TeamMember) => {
                        const isAdminKey = member.pro_key === currentProKey;
                        const isInactivated = member.is_inactivated == 1 || member.is_inactivated === true;
                        const isPastExpiration = (member.expires_at || 0) * 1000 <= Date.now();
                        const isCancelledNow = isInactivated && isPastExpiration;
                        const isCancellingLater = isInactivated && !isPastExpiration;
                        
                        return (
                        <div key={member.pro_key} className={`rounded-lg border p-3 ${isAdminKey ? 'bg-red-50/30 dark:bg-red-900/10 border-red-100 dark:border-red-900/30' : isInactivated ? 'bg-gray-100 dark:bg-gray-800/80 border-gray-300 dark:border-gray-600 opacity-80' : 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700'}`}>
                          
                          {isAdminKey && (
                            <div className="mb-3 flex items-center gap-1.5 w-fit px-2 py-1 bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400 rounded-md text-[10px] font-bold uppercase tracking-wider">
                              <Shield size={12} className="flex-shrink-0" />
                             {t('team_manage_admin_you')} | {t('team_manage_dont_share')}
                            </div>
                          )}
                         {!isAdminKey && isCancellingLater && (
                            <div className="mb-3 flex items-center gap-1.5 w-fit px-2 py-1 bg-yellow-100 dark:bg-yellow-900/40 text-yellow-800 dark:text-yellow-400 rounded-md text-[10px] font-bold uppercase tracking-wider border border-yellow-200 dark:border-yellow-800/50">
                              <AlertCircle size={12} className="flex-shrink-0" />
                              {t('team_manage_cancels_next_billing')}
                            </div>
                          )}
                          {!isAdminKey && isCancelledNow && (
                            <div className="mb-3 flex items-center gap-1.5 w-fit px-2 py-1 bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-400 rounded-md text-[10px] font-bold uppercase tracking-wider border border-red-200 dark:border-red-800/50">
                              <AlertCircle size={12} className="flex-shrink-0" />
                              {t('team_manage_cancelled')}
                            </div>
                          )}
                          
                          {editingMember === member.pro_key ? (
                            <div className="space-y-3">
                              {teamData?.name_supported && (
                                <>
                                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">{t('team_manage_set_name')}</label>
                                  <input
                                    type="text"
                                    value={editName}
                                    maxLength={80}
                                    onChange={(e) => setEditName(e.target.value)}
                                    placeholder={t('team_manage_name_ph')}
                                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm"
                                  />
                                </>
                              )}
                              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                               {t('team_manage_set_email')} <br/><small>{t('team_manage_set_email_desc')}</small>
                              </label>
                              <input
                                type="email"
                                value={editEmail}
                                onChange={(e) => setEditEmail(e.target.value)}
                                placeholder="user@company.com"
                                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm"
                              />
                              <div className="flex gap-2">
                                <button
                                  onClick={() => handleEditSave(member.pro_key)}
                                  disabled={isSaving}
                                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium rounded-lg transition-colors disabled:opacity-50"
                                >
                                 {isSaving ? t('team_manage_saving') : t('save')}
                                </button>
                                <button
                                  onClick={handleEditCancel}
                                  className="px-3 py-1.5 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-medium rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                                >
                                  {t('cancel')}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center justify-between mb-2">
                                <div className="flex-1 min-w-0">
                                  <div className={`text-sm font-medium truncate ${isInactivated ? 'text-gray-500 dark:text-gray-400 line-through' : 'text-gray-900 dark:text-white'}`}>
                                    {member.name || member.email || <span className="text-gray-400 italic no-underline">{t('team_manage_no_email_set')}</span>}
                                  </div>
                                  {member.name && member.email && (
                                    <div className="text-xs text-gray-500 dark:text-gray-400 truncate">{member.email}</div>
                                  )}
                                  <div className="text-xs text-gray-500 dark:text-gray-400 font-mono truncate mt-0.5">
                                    {member.pro_key.slice(0, 8)}...{member.pro_key.slice(-4)}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 ml-2 flex-shrink-0">
                                  <button
                                    onClick={() => handleEditStart(member)}
                                    className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 transition-colors"
                                    title={t('team_manage_edit_email')}
                                  >
                                    <Pencil size={14} />
                                  </button>
                                  
                                  {!isAdminKey && !isCancelledNow && (
                                    <button
                                      onClick={() => handleCopyKey(member.pro_key)}
                                      className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 transition-colors"
                                      title={t('copy_key_action')}
                                    >
                                      {copiedKey === member.pro_key ? (
                                        <CheckCircle size={14} className="text-green-500" />
                                      ) : (
                                        <Copy size={14} />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </div>
                              <div className="flex gap-4 text-xs text-gray-500 dark:text-gray-400">
                                <span>{t('team_manage_requests')}: <strong className="text-gray-700 dark:text-gray-300">{member.requests_remaining.toLocaleString()}</strong></span>
                                <span>Pro: <strong className="text-gray-700 dark:text-gray-300">{member.pro_requests_remaining.toLocaleString()}</strong></span>
                              </div>
                              {saveSuccess === member.pro_key && (
                                <div className="mt-2 flex items-center gap-1.5 text-xs text-green-600 dark:text-green-400">
                                  <CheckCircle size={12} />
                                  <span>{t('team_manage_email_updated')}</span>
                                </div>
                              )}
                            </>
                          )}
                        </div>
      );
  };

  const renderSelectionUI = () => {
    const seatsDiff = Math.abs(newSeatCount - (teamData?.seats || 1));
    const isRemoving = selectionMode === 'remove';
    const isReactivating = selectionMode === 'reactivate';
    
    const selectableMembers = teamData?.members?.filter(m => 
      m.pro_key !== currentProKey && 
      (isRemoving ? !m.is_inactivated : m.is_inactivated)
    ) || [];

    const searchable = selectableMembers.length > 6;
    const visibleMembers = searchable ? selectableMembers.filter(m => matchesQuery(seatQuery, m.name, m.email)) : selectableMembers;
    const isConfirmDisabled = isUpdatingSeats || (isRemoving && selectedKeys.length !== seatsDiff);

    let confirmText = isUpdatingSeats ? t('team_manage_processing') : t('team_manage_confirm');
    if (!isUpdatingSeats) {
      if (isRemoving) {
        confirmText = `${t('team_manage_btn_remove')} ${selectedKeys.length} / ${seatsDiff}`;
      } else if (isReactivating) {
        if (selectedKeys.length > 0) {
          const remainder = seatsDiff - selectedKeys.length;
          confirmText = `${t('team_manage_btn_reactivate')} ${selectedKeys.length}${remainder > 0 ? ` ${t('team_manage_btn_and_add')} ${remainder}${t('team_manage_btn_new')}` : ''}`;
        } else {
          confirmText = `${t('team_manage_btn_add')} ${seatsDiff} ${t('team_manage_btn_new_seats')}`;
        }
      }
    }

    return (
      <div className={`mb-6 p-4 rounded-xl border ${isRemoving ? 'bg-yellow-50 dark:bg-yellow-900/10 border-yellow-200 dark:border-yellow-800/50' : 'bg-teal-50 dark:bg-teal-900/10 border-teal-200 dark:border-teal-800/50'}`}>
        <h4 className={`text-sm font-semibold mb-2 ${isRemoving ? 'text-yellow-900 dark:text-yellow-400' : 'text-teal-900 dark:text-teal-400'}`}>
          {isRemoving ? t('team_manage_select_members_remove') : t('team_manage_reactivate_members')}
        </h4>
        <p className={`text-xs mb-4 ${isRemoving ? 'text-yellow-800 dark:text-yellow-300' : 'text-teal-800 dark:text-teal-300'}`}>
          {isRemoving 
            ? `${t('team_manage_removing_seats_prefix')} ${seatsDiff} ${t('team_manage_removing_seats_suffix')}`
            : `${t('team_manage_adding_seats_prefix')} ${seatsDiff} ${t('team_manage_adding_seats_suffix')}`
          }
        </p>
        
        {searchable && <div className="mb-3"><ListSearchBar value={seatQuery} onChange={setSeatQuery} placeholder={t('team_search_members_ph')} /></div>}
        <div className="space-y-2 mb-4 max-h-[240px] overflow-y-auto pr-1">
          {searchable && !visibleMembers.length && <p className="text-xs text-gray-500 dark:text-gray-400 py-2 text-center">{t('team_search_no_results')}</p>}
          {visibleMembers.map(member => {
            const isChecked = selectedKeys.includes(member.pro_key);
            const isDisabled = !isChecked && isReactivating && selectedKeys.length >= seatsDiff;
            
            return (
              <label key={member.pro_key} className={`flex items-center gap-3 p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 transition-colors ${isDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700'}`}>
                <input 
                  type="checkbox"
                  className="w-4 h-4 text-teal-600 rounded border-gray-300 focus:ring-teal-500 disabled:opacity-50 cursor-pointer"
                  checked={isChecked}
                  disabled={isDisabled}
                  onChange={() => toggleKeySelection(member.pro_key)}
                />
                <div className="flex-1 min-w-0 text-left">
                  <div className="text-sm font-medium text-gray-900 dark:text-white truncate">
                    {member.name || member.email || <span className="text-gray-400 italic">{t('team_manage_no_email_italic')}</span>}
                  </div>
                  {member.name && member.email && <div className="text-xs text-gray-500 dark:text-gray-400 truncate">{member.email}</div>}
                  <div className="text-xs text-gray-500 dark:text-gray-400 font-mono truncate mt-0.5">
                    {member.pro_key.slice(0, 8)}...{member.pro_key.slice(-4)}
                  </div>
                </div>
              </label>
            );
          })}
        </div>

        <div className="flex gap-2 justify-end mt-4">
          <button 
            onClick={() => {
              setSelectionMode(null);
              setSelectedKeys([]);
            }} 
            className="text-xs font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 px-4 py-2 rounded-lg transition-colors"
          >
            {t('team_manage_go_back')}
          </button>
          <button 
            onClick={handleSaveSeats} 
            disabled={isConfirmDisabled} 
            className={`text-xs font-semibold text-white px-4 py-2 rounded-lg transition-colors ${isConfirmDisabled ? 'opacity-50 cursor-not-allowed bg-gray-400' : isRemoving ? 'bg-red-600 hover:bg-red-700' : 'bg-teal-600 hover:bg-teal-700'}`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    );
  };

  if (!isOpen) return null;

  const openTeamStorage = () => {
    onClose();
    window.dispatchEvent(new CustomEvent('openStorageView', { detail: { view: 'team' } }));
  };

  const openGroupsPanel = () => {
    if (teamSt?.phase === 'ready') setShowGroups(true);
    else openTeamStorage();
  };

  const cloudWarning = cloudOn === false ? (
    <div className="mb-4 p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-900/20 flex items-start gap-3 text-left">
      <CloudOff className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-1">{t('team_cloud_warn_title')}</h4>
        <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed mb-3">{t('team_cloud_warn_text')}</p>
        <button
          onClick={() => setShowCloudLogin(true)}
          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium rounded-lg transition-colors"
        >
          {t('team_cloud_open')}
        </button>
      </div>
    </div>
  ) : null;

  const teamGroupsBlock = (
    <div className="mb-6 p-4 bg-indigo-50/60 dark:bg-indigo-900/10 rounded-xl border border-indigo-100 dark:border-indigo-900/30 flex items-start gap-3 text-left">
      <UsersRound className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-1">{t('team_groups_block_title')}</h4>
        <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed mb-3">{t('team_groups_block_desc')}</p>
        <button
          onClick={openGroupsPanel}
          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg transition-colors"
        >
          {t('team_manage_groups_btn')}
        </button>
      </div>
    </div>
  );

  const teamStorageBlock = (admin: boolean) => (
    <div className="mb-6 p-4 bg-blue-50/60 dark:bg-blue-900/10 rounded-xl border border-blue-100 dark:border-blue-900/30 flex items-start gap-3 text-left">
      <FolderOpen className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-1">{t('team_storage_block_title')}</h4>
        <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed mb-3">{admin ? t('team_storage_block_admin') : t('team_storage_block_member')}</p>
        <button
          onClick={openTeamStorage}
          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg transition-colors"
        >
          {t('team_open_folders')}
        </button>
      </div>
    </div>
  );

  return (
    <Portal>
      {showCloudLogin && (
        <CloudSyncOverlay onClose={() => setShowCloudLogin(false)} onActivated={() => setCloudOn(true)} />
      )}
      {showGroups && <TeamGroupsPanel onClose={() => setShowGroups(false)} />}
      {showAllMembers && teamData?.members && (
        <div className="fixed inset-0 z-[10004] flex items-center justify-center p-2 sm:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowAllMembers(false)} />
          <div className="relative max-w-[620px] max-h-[90vh] flex flex-col bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-800" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 p-4 border-b border-gray-200 dark:border-gray-800">
              <h3 className="text-base font-bold text-gray-900 dark:text-white truncate">{t('team_manage_members_title')} ({teamData.members.length})</h3>
              <button onClick={() => setShowAllMembers(false)} className="w-9 h-9 flex items-center justify-center text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 flex-shrink-0"><X size={20} /></button>
            </div>
            <div className="p-4 pb-2">
              <ListSearchBar value={memberQuery} onChange={setMemberQuery} placeholder={t('team_search_members_ph')} sort={memberSort} onSort={setMemberSort} autoFocus />
            </div>
            <div className="flex-1 overflow-y-auto p-4 pt-2 space-y-2">
              {(() => {
                const list = sortByName(teamData.members.filter(m => matchesQuery(memberQuery, m.name, m.email)), memberSort, m => m.name || m.email || '');
                return list.length ? list.map(renderMemberCard) : <p className="text-sm text-gray-500 dark:text-gray-400 py-4 text-center">{t('team_search_no_results')}</p>;
              })()}
            </div>
          </div>
        </div>
      )}
      <div className="fixed inset-0 z-[10003] flex items-center justify-center p-2 sm:p-4" style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))'
      }}>
        <div className="absolute inset-0 bg-gradient-to-br from-black/60 via-black/50 to-black/60 backdrop-blur-sm" onClick={onClose}></div>

        <div
          className="relative max-w-[620px] max-h-[90vh] flex flex-col bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-800"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={onClose}
            className="absolute top-3 right-3 z-20 flex-shrink-0 w-10 h-10 min-w-[2.5rem] min-h-[2.5rem] p-0 aspect-square flex items-center justify-center text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 transition-colors bg-white/50 dark:bg-gray-800/50 rounded-full backdrop-blur-sm"
          >
            <X size={20} />
          </button>

          <div className="relative flex-shrink-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-5 text-white border-b border-white/5">
            <div className="flex items-center gap-3 pr-10">
              <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-teal-700 rounded-xl flex items-center justify-center shadow-lg flex-shrink-0">
                <UsersRound className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold tracking-tight">{t('team_manage_title')}</h2>
                {teamData && teamData.team_name && (
                  <p className="text-gray-300 text-xs font-medium mt-0.5">{teamData.team_name}</p>
                )}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 sm:p-6">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
              </div>
            ) : error && !teamData ? (
              <div className="text-center py-8">
                <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
                <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
              </div>
            ) : teamData?.role === 'unauthorized' ? (
              <div className="text-center py-8">
                <div className="w-14 h-14 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-4">
                  <AlertCircle className="w-7 h-7 text-gray-400" />
                </div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-2">{t('team_manage_not_part_of_team')}</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">{t('team_manage_not_associated')}</p>
              </div>
           ) : teamData?.role === 'member' ? (
              <div className="text-center py-4">
                <div className="flex flex-col items-center justify-center mb-4">
                  <div className="flex items-center gap-2 justify-center">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-teal-50 dark:bg-teal-900/20 rounded-full">
                      <Shield className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span className="text-xs font-medium text-teal-700 dark:text-teal-400">{t('team_manage_role_member')}</span>
                    </div>
                   {teamData.unique_team_id && (
                      <button 
                        onClick={() => setShowOrgId(!showOrgId)} 
                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full text-gray-600 dark:text-gray-300 transition-colors"
                      >
                        <span className="text-xs font-medium">{t('team_manage_org_id')}</span>
                        {showOrgId ? <Eye size={14} /> : <EyeOff size={14} />}
                      </button>
                    )}
                  </div>
                  
                  {showOrgId && teamData.unique_team_id && (
                    <div className="mt-3 p-3 max-w-xs w-full bg-gray-50 dark:bg-gray-800/80 rounded-lg border border-gray-200 dark:border-gray-700 flex items-center justify-between shadow-sm">
                      <code className="text-xs font-mono text-gray-800 dark:text-gray-200">{teamData.unique_team_id}</code>
                      <button 
                        onClick={() => handleCopyOrgId(teamData.unique_team_id!)}
                        className="p-1.5 rounded-md hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-500 dark:text-gray-400 transition-colors"
                      >
                        {copiedOrgId ? <CheckCircle size={14} className="text-green-500" /> : <Copy size={14} />}
                      </button>
                    </div>
                  )}
                </div>

                {teamData.name_supported && (
                  <div className="mb-4 px-4 py-3 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 text-left">
                    <span className="text-xs text-gray-500">{t('team_manage_your_name')}</span>
                    {teamData.name ? (
                      <div className="text-sm font-semibold text-gray-900 dark:text-white mt-0.5">{teamData.name}</div>
                    ) : (
                      <div className="mt-0.5">
                        <div className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('team_manage_no_name_yet')}</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">{t('team_manage_no_name_hint')}</div>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-2 mb-4">{cloudWarning}{teamStorageBlock(false)}<TeamTemplateBlock admin={false} onClose={onClose} /></div>

                <p className="text-sm text-gray-600 dark:text-gray-400">{t('team_manage_member_no_rights')}</p>
              </div>
            ) : teamData?.role === 'admin' ? (
              <>
                <div className="mb-5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-teal-50 dark:bg-teal-900/20 rounded-full">
                      <Shield className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span className="text-xs font-medium text-teal-700 dark:text-teal-400">{t('team_manage_role_admin')}</span>
                    </div>
                    {teamData.unique_team_id && (
                      <button 
                        onClick={() => setShowOrgId(!showOrgId)} 
                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full text-gray-600 dark:text-gray-300 transition-colors"
                      >
                        <span className="text-xs font-medium">Org. ID</span>
                        {showOrgId ? <Eye size={14} /> : <EyeOff size={14} />}
                      </button>
                    )}
                  </div>
                  
                  {showOrgId && teamData.unique_team_id && (
                    <div className="mt-3 p-3 max-w-sm bg-gray-50 dark:bg-gray-800/80 rounded-lg border border-gray-200 dark:border-gray-700 flex items-center justify-between shadow-sm">
                      <code className="text-xs font-mono text-gray-800 dark:text-gray-200">{teamData.unique_team_id}</code>
                      <button 
                        onClick={() => handleCopyOrgId(teamData.unique_team_id!)}
                        className="p-1.5 rounded-md hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-500 dark:text-gray-400 transition-colors"
                      >
                        {copiedOrgId ? <CheckCircle size={14} className="text-green-500" /> : <Copy size={14} />}
                      </button>
                    </div>
                  )}
                </div>

                {error && (
                  <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                    <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
                  </div>
                )}

                <div className="flex gap-4 mb-6 overflow-x-auto pb-2">
                  <div className="px-4 py-3 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 flex-1 min-h-[72px]">
                     <span className="text-xs text-gray-500">{t('team_manage_active_seats')}</span>
                     <div className="text-lg font-bold text-gray-900 dark:text-white mt-1">{teamData.seats}</div>
                  </div>

                  <div className="px-4 py-3 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 flex-1 min-h-[72px]">
                     <span className="text-xs text-gray-500">{t('team_manage_plan')}</span>
                     <div className="text-lg font-bold text-gray-900 dark:text-white mt-1">
                      {teamData.plan_name === 'custom' ? teamData.custom_plan_name : teamData.plan_name === 'team_plus' ? 'Team+' : 'Team'}
                     </div>
                  </div>
                  
                  <div className="px-4 py-3 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 flex-1 min-h-[72px]">
                     <span className="text-xs text-gray-500">{t('team_manage_status')}</span>
                     <div className={`text-lg font-bold capitalize mt-1 ${
                        teamData.status === 'active' 
                          ? 'text-green-600 dark:text-green-400' 
                          : 'text-red-600 dark:text-red-400'
                     }`}>
                       {getTranslatedStatus(teamData.status)}
                     </div>
                  </div>
                </div>
                

                {cloudWarning}
                {teamGroupsBlock}
                {teamStorageBlock(true)}
                <TeamTemplateBlock admin={true} onClose={onClose} />

                <div className="mb-6 p-4 bg-teal-50/50 dark:bg-teal-900/10 rounded-xl border border-teal-100 dark:border-teal-900/30 flex items-start gap-3">
                  <Shield className="w-5 h-5 text-teal-600 mt-0.5 flex-shrink-0" />
                  <div className="flex-1">
                    <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-1">
                     {t('team_manage_eu_sovereignty_title')}
                    </h4>
                    
                    {!showSovereigntyInfo ? (
                      <button
                        type="button"
                        onClick={() => setShowSovereigntyInfo(true)}
                        className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 hover:underline mb-3 block text-left transition-colors"
                      >
                        {t('team_manage_learn_more')}
                      </button>
                    ) : (
                      <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed mb-3">
                       {t('team_manage_eu_sovereignty_desc')}
                      </p>
                    )}

                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        className="sr-only peer" 
                        checked={isEuOnly} 
                        onChange={(e) => handleToggleModels(e.target.checked)} 
                        disabled={teamData.status === 'expired' || teamData.status === 'refunded'}
                      />
                      <div className="relative flex-shrink-0 w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-teal-600"></div>
                      <span className="ml-3 text-xs font-medium text-gray-700 dark:text-gray-300">
                        {isEuOnly ? t('team_manage_eu_only_allowed') : t('team_manage_all_models_allowed')}
                      </span>
                    </label>
                  </div>
                </div>

                <div className="mb-6 p-4 bg-green-50/50 dark:bg-green-900/10 rounded-xl border border-green-100 dark:border-green-900/30 flex items-start gap-3">
                  <Lock className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                  <div className="flex-1">
                    <h4 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-gray-900 dark:text-white mb-1">
                     {t('team_manage_e2ee_title')}
                     <BetaChip />
                    </h4>
                    {!showE2eeInfo ? (
                      <button
                        type="button"
                        onClick={() => setShowE2eeInfo(true)}
                        className="text-xs font-medium text-green-600 dark:text-green-400 hover:text-green-800 dark:hover:text-green-300 hover:underline mb-3 block text-left transition-colors"
                      >
                        {t('team_manage_learn_more')}
                      </button>
                    ) : (
                      <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed mb-3">
                       {t('team_manage_e2ee_desc')}
                      </p>
                    )}
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={isE2eeOnly}
                        onChange={(e) => handleToggleE2ee(e.target.checked)}
                        disabled={teamData.status === 'expired' || teamData.status === 'refunded'}
                      />
                      <div className="relative flex-shrink-0 w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-green-600"></div>
                      <span className="ml-3 text-xs font-medium text-gray-700 dark:text-gray-300">
                        {isE2eeOnly ? t('team_manage_e2ee_only_allowed') : t('team_manage_all_models_allowed')}
                      </span>
                    </label>
                    {SETUP_CONFIG.E2EE_BETA && (
                      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg px-3 py-2">
                        <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                        <span>{t('e2ee_beta_warning')}</span>
                      </p>
                    )}
                  </div>
                </div>
                
                <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700">
                  <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-3">{t('team_manage_features_title')}</h4>
                  <div className="space-y-3">
                    {([
                      ['web_search', 'team_manage_feature_web'],
                      ['deep_search', 'team_manage_feature_deep'],
                      ['search_engine', 'team_manage_feature_search'],
                      ['image_search', 'team_manage_feature_images'],
                    ] as const).map(([feature, labelKey]) => (
                      <label key={feature} className="relative flex items-center justify-between gap-3 cursor-pointer">
                        <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{t(labelKey)}</span>
                        <span className="inline-flex items-center flex-shrink-0">
                          <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={features[feature]}
                            onChange={(e) => handleToggleFeature(feature, e.target.checked)}
                            disabled={teamData.status === 'expired' || teamData.status === 'refunded'}
                          />
                          <div className="relative flex-shrink-0 w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-blue-600"></div>
                        </span>
                      </label>
                    ))}
                  </div>
                  <p className="mt-4 pt-3 border-t border-gray-200 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{t('team_manage_features_note')}</p>
                </div>

                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-gray-900 dark:text-white">{t('team_manage_members_title')} ({teamData.members?.length || 0})</h4>

                  {teamData.members && teamData.members.length > 0 ? (
                    <div className="space-y-2">
                      {teamData.members.slice(0, MEMBER_PREVIEW).map(renderMemberCard)}
                      {teamData.members.length > MEMBER_PREVIEW && (
                        <button
                          onClick={() => setShowAllMembers(true)}
                          className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60 hover:bg-teal-50 dark:hover:bg-teal-900/20 rounded-lg transition-colors"
                        >
                          <UsersRound size={16} /> {t('team_all_members_btn')} ({teamData.members.length})
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('team_manage_no_members_found')}</p>
                  )}

                  {teamData.members && teamData.members.some(m => m.pro_key !== currentProKey) && (
                    <div className="flex justify-center mt-6 mb-2">
                      <button
                        onClick={handleDownloadAllKeys}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors"
                      >
                        <Download size={16} />
                        {t('team_manage_download_all_keys')}
                      </button>
                    </div>
                  )}

                </div>

                <div className="mt-8 pt-5 border-t border-gray-200 dark:border-gray-800">
                    {teamData.status === 'cancelled' || teamData.status === 'refunded' || teamData.status === 'expired' ? (
                        <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700 text-center sm:text-left">
                            <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-1">{t('team_manage_subscription')} {getTranslatedStatus(teamData.status)}</h4>
                            <p className="text-xs text-gray-600 dark:text-gray-400">
                               {t('team_manage_subscription_cancelled_new')} {getTranslatedStatus(teamData.status)}.
                            </p>
                        </div>
                    ) : (
                        <>
                            {selectionMode ? (
                                renderSelectionUI()
                            ) : isEditingSeats ? (
                                <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700">
                                    <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-2">{t('team_manage_manage_seats')}</h4>
                                    <div className="flex items-center gap-4 justify-between">
                                        <div className="flex items-center gap-2">
                                             <button onClick={() => setNewSeatCount(p => Math.max(1, p - 1))} className="w-8 h-8 flex items-center justify-center bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded text-gray-600 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                                               <Minus size={16} />
                                             </button>
                                             <span className="font-bold text-gray-900 dark:text-white w-8 text-center text-lg">{newSeatCount}</span>
                                             <button onClick={() => setNewSeatCount(p => Math.max(1, p + 1))} className="w-8 h-8 flex items-center justify-center bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded text-gray-600 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors">
                                               <Plus size={16} />
                                             </button>
                                        </div>
                                        <div className="flex gap-2">
                                             <button 
                                               onClick={handleSaveSeats} 
                                               disabled={isUpdatingSeats || newSeatCount === teamData?.seats} 
                                               className="text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-lg disabled:opacity-50 transition-colors"
                                             >
                                              {isUpdatingSeats ? t('team_manage_saving') : t('team_manage_confirm')}
                                             </button>
                                             <button 
                                               onClick={() => {
                                                   setIsEditingSeats(false);
                                                   setNewSeatCount(teamData?.seats || 1);
                                               }} 
                                               className="text-xs font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 px-4 py-2 rounded-lg transition-colors"
                                             >
                                               {t('cancel')}
                                             </button>
                                        </div>
                                    </div>
                                    {(() => {
                                      const diff = (teamData?.seats || 1) - newSeatCount;
                                      const reducing = diff > 0;
                                      return (
                                        <div className={`mt-3 p-3 rounded-lg border flex items-start gap-2 text-xs leading-relaxed ${reducing ? 'bg-yellow-50 dark:bg-yellow-900/10 border-yellow-200 dark:border-yellow-800/50 text-yellow-900 dark:text-yellow-300' : 'bg-blue-50/60 dark:bg-blue-900/10 border-blue-100 dark:border-blue-900/30 text-gray-600 dark:text-gray-400'}`}>
                                          {reducing ? <AlertCircle size={14} className="mt-0.5 flex-shrink-0" /> : <Info size={14} className="mt-0.5 flex-shrink-0 text-blue-600 dark:text-blue-400" />}
                                          <span>{reducing ? t('team_seats_notice_reduce', { count: diff }) : t('team_seats_notice')}</span>
                                        </div>
                                      );
                                    })()}
                                </div>
                            ) : isNative ? (
                                <div className="p-4 bg-teal-50 dark:bg-teal-900/20 rounded-xl border border-teal-200 dark:border-teal-800">
                                  <div className="flex items-start gap-3">
                                    <ExternalLink className="w-5 h-5 text-teal-600 dark:text-teal-400 flex-shrink-0 mt-0.5" />
                                    <div>
                                      <p className="text-sm font-medium text-teal-800 dark:text-teal-300 mb-1">{t('teamnative_manage_web_title')}</p>
                                      <p className="text-xs text-teal-700 dark:text-teal-400">{t('teamnative_manage_web_desc')}</p>
                                    </div>
                                  </div>
                                </div>
                            ) : (
                                <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between mb-4">
                                  <div>
                                    <h4 className="text-sm font-semibold text-gray-900 dark:text-white">{t('team_manage_billing_subscription')}</h4>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('team_manage_billing_desc')}</p>
                                  </div>
                                  <button 
                                    onClick={handleManagePlan}
                                    className="px-4 py-2 bg-gray-900 hover:bg-gray-800 dark:bg-white dark:hover:bg-gray-200 text-white dark:text-gray-900 text-sm font-semibold rounded-lg transition-colors flex-shrink-0"
                                  >
                                    {t('team_manage_manage_plan')}
                                  </button>
                                </div>
                            )}

                            {!isNative && !isEditingSeats && !selectionMode && (
                                <button
                                  onClick={() => setShowCancelWarning(true)}
                                  className="text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400 transition-colors"
                                >
                                  {t('team_manage_cancel_directly')}
                                </button>
                            )}
                            
                            {!isNative && showCancelWarning && !isEditingSeats && (
                              <div className="mt-3 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                                <h4 className="text-sm font-bold text-red-800 dark:text-red-400 mb-2">{t('team_manage_are_you_sure')}</h4>
                                <p className="text-xs text-red-700 dark:text-red-300 mb-4">
                                 {t('team_manage_cancel_warning_desc')}
                                </p>
                                <div className="flex gap-2">
                                  <button 
                                    onClick={handleCancelSubscription} 
                                    disabled={isCancelling}
                                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-md disabled:opacity-50 transition-colors"
                                  >
                                   {isCancelling ? t('team_manage_processing') : t('team_manage_confirm_cancellation')}
                                  </button>
                                  <button 
                                    onClick={() => setShowCancelWarning(false)}
                                    className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-medium rounded-md transition-colors"
                                  >
                                    {t('team_manage_go_back')}
                                  </button>
                                </div>
                              </div>
                            )}
                        </>
                    )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </Portal>
  );
}