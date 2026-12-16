import React, { useState, useEffect } from 'react';
import { X, Folder, FileText, Image, ArrowLeft, HardDrive, Eye, Users, Upload as UploadIcon, Loader2, MessageSquare, Search, Filter, ChevronUp, ArrowUp, ArrowDown, Globe } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { Portal } from '../UI/Portal';
import { StorageFolder, StorageFile, getStorageData, getFilesInFolder } from '../../utils/userStorage';
import { SharedFolder, SharedFile, getSharedByMeData, getSharedWithMeData, getSharedFilesInFolder, getCachedSharedFolder, syncSharedByMeFolder, refreshImportedFolder, SortField, SortDirection, sortItems, filterBySearch } from '../../utils/sharedStorage';
import { syncPrivateStorageFromCloud } from '../../utils/cloudSync';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { FilePreviewOverlay } from './FilePreviewOverlay';
import { useTeamShare, GLOBAL_GROUP, scheduleTeamShareSync } from '../../utils/teamShare';
import { groupLabel } from './TeamBits';

interface StoragePickerProps {
  isOpen: boolean;
  onClose: () => void;
  onFileSelected: (file: StorageFile) => void;
}

type PickerSection = 'root' | 'private' | 'shared_by_me' | 'shared_with_me' | 'team';
interface TeamItem { folder: SharedFolder; own: boolean; gid: string }

export function StoragePicker({ isOpen, onClose, onFileSelected }: StoragePickerProps) {
  const { t } = useTranslation();
  const [section, setSection] = useState<PickerSection>('root');
  const teamStatus = useTeamShare();
  const [teamGroupId, setTeamGroupId] = useState<string | null>(null);
  const [teamItems, setTeamItems] = useState<TeamItem[]>([]);
  const [folders, setFolders] = useState<StorageFolder[]>([]);
  const [currentFolder, setCurrentFolder] = useState<StorageFolder | null>(null);
  const [folderFiles, setFolderFiles] = useState<StorageFile[]>([]);
  const [sharedByMeFolders, setSharedByMeFolders] = useState<SharedFolder[]>([]);
  const [sharedWithMeFolders, setSharedWithMeFolders] = useState<SharedFolder[]>([]);
  const [currentSharedFolder, setCurrentSharedFolder] = useState<SharedFolder | null>(null);
  const [sharedFiles, setSharedFiles] = useState<SharedFile[]>([]);
  const [previewFile, setPreviewFile] = useState<StorageFile | null>(null);
  const [previewBlobSource, setPreviewBlobSource] = useState<'private' | 'shared'>('private');
  const [hasProKey, setHasProKey] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadData();
      setSection('root');
      setTeamGroupId(null);
      setCurrentFolder(null);
      setCurrentSharedFolder(null);
      setSearchQuery('');
      setShowFilters(false);
      syncAll();
      scheduleTeamShareSync(300);
      const reload = () => { loadData(); };
      window.addEventListener('sharedStorageChanged', reload);
      return () => window.removeEventListener('sharedStorageChanged', reload);
    }
  }, [isOpen]);

  const syncAll = async () => {
    setSyncing(true);
    try {
      const changed = await syncPrivateStorageFromCloud();
      if (changed) {
        const data = await getStorageData();
        setFolders(data.folders);
      }
    } catch {}
    setSyncing(false);
  };

  const loadData = async () => {
    const data = await getStorageData();
    setFolders(data.folders);
    const key = await capacitorStorage.getItem('pro_key');
    setHasProKey(!!key);
    if (key) {
      try {
        const byMe = await getSharedByMeData();
        setSharedByMeFolders(byMe.folders || []);
      } catch {
        setSharedByMeFolders([]);
      }
      try {
        const withMe = await getSharedWithMeData();
        const resolved: SharedFolder[] = [];
        for (const imp of withMe.imported) {
          const path = imp.sharePath || (imp as any).shareKey;
          if (!path) continue;
          const cached = await getCachedSharedFolder(path);
          if (cached) resolved.push(cached.folder);
        }
        setSharedWithMeFolders(resolved);
      } catch {
        setSharedWithMeFolders([]);
      }
      try {
        const items: TeamItem[] = [];
        const byMe = await getSharedByMeData();
        for (const f of byMe.folders || []) if (f.teamOnly === 1) items.push({ folder: f, own: true, gid: f.teamGroup || GLOBAL_GROUP });
        const withMe = await getSharedWithMeData();
        for (const imp of withMe.imported) {
          if (!imp.team) continue;
          const cached = await getCachedSharedFolder(imp.sharePath);
          if (cached) items.push({ folder: cached.folder, own: false, gid: imp.team.gid || GLOBAL_GROUP });
        }
        setTeamItems(items);
      } catch {
        setTeamItems([]);
      }
    }
  };

  const handleOpenPrivateFolder = async (folder: StorageFolder) => {
    setCurrentFolder(folder);
    setSearchQuery('');
    setShowFilters(false);
    const files = await getFilesInFolder(folder.id);
    setFolderFiles(files);
  };

  const handleOpenSharedFolder = async (folder: SharedFolder, ownFolder?: boolean) => {
    setCurrentSharedFolder(folder);
    setSearchQuery('');
    setShowFilters(false);
    setSyncing(true);

    if (ownFolder ?? section === 'shared_by_me') {
      const localFiles = await getSharedFilesInFolder(folder.id);
      setSharedFiles(localFiles);
      try {
        const synced = await syncSharedByMeFolder(folder.id);
        setSharedFiles(synced);
      } catch {}
    } else {
      const path = folder.sharePath || (folder as any).shareKey;
      const secret = folder.shareSecret || '';
      if (path && secret) {
        try {
          const updated = await refreshImportedFolder(path, secret);
          if (updated) {
            setSharedFiles(updated.files);
          } else {
            const cached = await getCachedSharedFolder(path);
            setSharedFiles(cached ? cached.files : []);
          }
        } catch {
          const cached = await getCachedSharedFolder(path);
          setSharedFiles(cached ? cached.files : []);
        }
      } else if (path) {
        const cached = await getCachedSharedFolder(path);
        setSharedFiles(cached ? cached.files : []);
      } else {
        setSharedFiles([]);
      }
    }

    setSyncing(false);
  };

  const handleBack = () => {
    if (currentFolder) { setCurrentFolder(null); setFolderFiles([]); setSearchQuery(''); setShowFilters(false); return; }
    if (currentSharedFolder) { setCurrentSharedFolder(null); setSharedFiles([]); setSearchQuery(''); setShowFilters(false); return; }
    if (section === 'team' && teamGroupId) { setTeamGroupId(null); setSearchQuery(''); setShowFilters(false); return; }
    setSection('root');
    setSearchQuery('');
    setShowFilters(false);
  };

  const handleSelectFile = (file: StorageFile) => {
    onFileSelected(file);
    onClose();
  };

  const handleSelectSharedFile = (file: SharedFile) => {
    const asStorageFile: StorageFile = {
      id: file.id,
      name: file.name,
      type: file.type,
      mimeType: file.mimeType,
      size: file.size,
      folderId: file.folderId,
      createdAt: file.createdAt,
    };
    onFileSelected(asStorageFile);
    onClose();
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const handleSortToggle = (field: SortField, defaultDir: SortDirection) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection(defaultDir);
    }
  };

  const getFilteredPrivateFolders = () => {
    const items = folders.map(f => ({ ...f, name: f.name, createdAt: f.createdAt }));
    let filtered = filterBySearch(items, searchQuery);
    return sortItems(filtered, sortField, sortDirection);
  };

  const getFilteredPrivateFiles = () => {
    let filtered = filterBySearch(folderFiles, searchQuery);
    return sortItems(filtered, sortField, sortDirection);
  };

  const getFilteredSharedByMeFolders = () => {
    const items = sharedByMeFolders.map(f => ({ ...f, name: f.name, createdAt: f.createdAt }));
    let filtered = filterBySearch(items, searchQuery);
    return sortItems(filtered, sortField, sortDirection);
  };

  const getFilteredSharedWithMeFolders = () => {
    const items = sharedWithMeFolders.map(f => ({ ...f, name: f.name, createdAt: f.createdAt }));
    let filtered = filterBySearch(items, searchQuery);
    return sortItems(filtered, sortField, sortDirection);
  };

  const getFilteredTeamFolders = () => {
    const items = teamItems.filter(i => i.gid === teamGroupId).map(i => ({ ...i.folder, name: i.folder.name, createdAt: i.folder.createdAt, own: i.own }));
    return sortItems(filterBySearch(items, searchQuery), sortField, sortDirection);
  };

  const getFilteredSharedFiles = () => {
    let filtered = filterBySearch(sharedFiles, searchQuery);
    return sortItems(filtered, sortField, sortDirection);
  };

  const renderSearchAndFilter = (placeholder: string, showSizeSort: boolean) => (
    <div className="space-y-2 mb-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={placeholder}
            className="w-full pl-9 pr-8 py-2 text-sm bg-gray-50 dark:bg-neutral-700 border-none rounded-xl focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-white transition-all"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 p-1">
              <X size={14} />
            </button>
          )}
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`w-9 h-9 flex items-center justify-center flex-shrink-0 rounded-xl transition-colors ${
            showFilters
              ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400'
              : 'bg-gray-50 text-gray-500 hover:bg-gray-100 dark:bg-neutral-700 dark:text-gray-400 dark:hover:bg-neutral-600'
          }`}
        >
          {showFilters ? <ChevronUp size={18} /> : <Filter size={18} />}
        </button>
      </div>

      {showFilters && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {[
            { field: 'date', label: t('sharedbyme_sort_date'), defaultDir: 'desc' as SortDirection },
            { field: 'name', label: t('sharedbyme_sort_name'), defaultDir: 'asc' as SortDirection },
            ...(showSizeSort ? [{ field: 'size', label: t('sharedbyme_sort_size'), defaultDir: 'desc' as SortDirection }] : []),
          ].map((opt) => {
            const isActive = sortField === opt.field;
            return (
              <button
                key={opt.field}
                onClick={() => handleSortToggle(opt.field as SortField, opt.defaultDir)}
                className={`flex items-center gap-1.5 flex-shrink-0 px-3 py-1.5 text-xs font-medium rounded-xl whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 shadow-sm'
                    : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-100 dark:bg-neutral-700 dark:border-neutral-600 dark:text-gray-300 dark:hover:bg-neutral-600'
                }`}
              >
                <span>{opt.label}</span>
                {isActive && (sortDirection === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  if (!isOpen) return null;

  const showBackButton = section !== 'root' || currentFolder || currentSharedFolder;

  return (
    <Portal>
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[10003] flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="bg-white dark:bg-neutral-800 rounded-2xl shadow-xl w-full max-w-lg max-h-[70vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-neutral-700">
            <div className="flex items-center gap-3 min-w-0">
              {showBackButton && (
                <button onClick={handleBack} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors flex-shrink-0">
                  <ArrowLeft size={18} />
                </button>
              )}
              <div className="flex items-center gap-2 min-w-0">
                <HardDrive size={18} className="text-blue-500 flex-shrink-0" />
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white truncate">
                  {currentFolder ? currentFolder.name : currentSharedFolder ? currentSharedFolder.name : section === 'team' ? (teamGroupId ? groupLabel(teamStatus?.groups.find(g => g.id === teamGroupId), t) : t('team_title')) : t('storage_title')}
                </h3>
                {syncing && <Loader2 size={14} className="animate-spin text-blue-500 flex-shrink-0" />}
              </div>
            </div>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-500 dark:hover:text-gray-300 transition-colors flex-shrink-0">
              <X size={20} />
            </button>
          </div>

          <div className="overflow-auto max-h-[55vh] p-3">
            {section === 'root' && !currentFolder && !currentSharedFolder && (
              <div className="space-y-1">
                <button
                  onClick={() => setSection('private')}
                  className="w-full flex items-center gap-3 px-3 py-3 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-xl transition-colors text-left"
                >
                  <Folder size={18} className="text-blue-500" />
                  <span className="text-sm font-medium text-gray-900 dark:text-white">{t('storage_private')}</span>
                </button>
                {hasProKey && (
                  <>
                    <button
                      onClick={() => setSection('shared_by_me')}
                      className="w-full flex items-center gap-3 px-3 py-3 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-xl transition-colors text-left"
                    >
                      <UploadIcon size={18} className="text-teal-500" />
                      <span className="text-sm font-medium text-gray-900 dark:text-white">{t('shared_by_me')}</span>
                    </button>
                    <button
                      onClick={() => setSection('shared_with_me')}
                      className="w-full flex items-center gap-3 px-3 py-3 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-xl transition-colors text-left"
                    >
                      <Users size={18} className="text-amber-500" />
                      <span className="text-sm font-medium text-gray-900 dark:text-white">{t('shared_with_me')}</span>
                    </button>
                    {teamStatus?.inTeam && (
                      <button
                        onClick={() => { setSection('team'); setTeamGroupId(null); }}
                        className="w-full flex items-center gap-3 px-3 py-3 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-xl transition-colors text-left"
                      >
                        <Users size={18} className="text-indigo-500" />
                        <span className="text-sm font-medium text-gray-900 dark:text-white">{t('team_title')}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {section === 'private' && !currentFolder && (
              <div className="space-y-1">
                {renderSearchAndFilter(t('shared_search_folders'), false)}
                {getFilteredPrivateFolders().length === 0 && !syncing && (
                  <div className="py-8 text-center">
                    <Folder size={40} className="mx-auto text-gray-300 dark:text-neutral-600 mb-2" />
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('storage_empty')}</p>
                  </div>
                )}
                {getFilteredPrivateFolders().map((folder) => (
                  <button
                    key={folder.id}
                    onClick={() => handleOpenPrivateFolder(folder)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-xl transition-colors text-left"
                  >
                    <Folder size={18} className="text-blue-500 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-900 dark:text-white truncate">{folder.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{formatDate(folder.createdAt)}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {section === 'private' && currentFolder && (
              <div className="space-y-1">
                {renderSearchAndFilter(t('shared_search_files'), true)}
                {getFilteredPrivateFiles().length === 0 && (
                  <div className="py-8 text-center">
                    <FileText size={40} className="mx-auto text-gray-300 dark:text-neutral-600 mb-2" />
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('storage_folder_empty')}</p>
                  </div>
                )}
                {getFilteredPrivateFiles().map((file) => (
                  <div key={file.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-xl transition-colors">
                    {file.type === 'image' ? <Image size={18} className="text-green-500 flex-shrink-0" /> : <FileText size={18} className="text-blue-500 flex-shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-900 dark:text-white truncate">{file.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{formatDate(file.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        onClick={() => { setPreviewFile(file); setPreviewBlobSource('private'); }}
                        className="p-1.5 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        onClick={() => handleSelectFile(file)}
                        className="px-2.5 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg transition-colors"
                      >
                        <MessageSquare size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {section === 'shared_by_me' && !currentSharedFolder && (
              <div className="space-y-1">
                {renderSearchAndFilter(t('shared_search_folders'), false)}
                {getFilteredSharedByMeFolders().length === 0 && !syncing && (
                  <div className="py-8 text-center">
                    <Folder size={40} className="mx-auto text-gray-300 dark:text-neutral-600 mb-2" />
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('shared_no_folders')}</p>
                  </div>
                )}
                {getFilteredSharedByMeFolders().map((folder) => (
                  <button
                    key={folder.id}
                    onClick={() => handleOpenSharedFolder(folder)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-xl transition-colors text-left"
                  >
                    <Folder size={18} className="text-teal-500 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-900 dark:text-white truncate">{folder.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {folder.createdBy ? `${folder.createdBy} - ` : ''}{formatDate(folder.createdAt)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {section === 'shared_with_me' && !currentSharedFolder && (
              <div className="space-y-1">
                {renderSearchAndFilter(t('shared_search_folders'), false)}
                {getFilteredSharedWithMeFolders().length === 0 && !syncing && (
                  <div className="py-8 text-center">
                    <Folder size={40} className="mx-auto text-gray-300 dark:text-neutral-600 mb-2" />
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('shared_no_shared_folders')}</p>
                  </div>
                )}
                {getFilteredSharedWithMeFolders().map((folder) => (
                  <button
                    key={folder.id}
                    onClick={() => handleOpenSharedFolder(folder)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-xl transition-colors text-left"
                  >
                    <Folder size={18} className="text-amber-500 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-900 dark:text-white truncate">{folder.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {folder.createdBy ? `${folder.createdBy} - ` : ''}{formatDate(folder.createdAt)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {section === 'team' && !currentSharedFolder && (
              <div className="space-y-1">
                {teamStatus?.phase !== 'ready' ? (
                  <p className="py-6 px-2 text-sm text-gray-500 dark:text-gray-400 leading-relaxed text-center">
                    {teamStatus && !teamStatus.cloudSync ? t('teamshare_needs_sync') : t('team_picker_locked')}
                  </p>
                ) : !teamGroupId ? (
                  teamStatus.groups.map(g => (
                    <button
                      key={g.id}
                      onClick={() => { setTeamGroupId(g.id); setSearchQuery(''); }}
                      className="w-full flex items-center gap-3 px-3 py-3 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-xl transition-colors text-left"
                    >
                      {g.id === GLOBAL_GROUP ? <Globe size={18} className="text-indigo-500 flex-shrink-0" /> : <Folder size={18} className="text-indigo-500 flex-shrink-0" />}
                      <span className="flex-1 min-w-0 text-sm font-medium text-gray-900 dark:text-white truncate">{groupLabel(g, t)}</span>
                      <span className="text-xs text-gray-500 dark:text-gray-400">{teamItems.filter(i => i.gid === g.id).length}</span>
                    </button>
                  ))
                ) : (
                  <>
                    {renderSearchAndFilter(t('shared_search_folders'), false)}
                    {getFilteredTeamFolders().length === 0 && !syncing && (
                      <div className="py-8 text-center">
                        <Folder size={40} className="mx-auto text-gray-300 dark:text-neutral-600 mb-2" />
                        <p className="text-sm text-gray-500 dark:text-gray-400">{t('teamshare_empty_hint')}</p>
                      </div>
                    )}
                    {getFilteredTeamFolders().map((folder) => (
                      <button
                        key={folder.id + (folder.own ? '-own' : '')}
                        onClick={() => handleOpenSharedFolder(folder, folder.own)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-xl transition-colors text-left"
                      >
                        <Folder size={18} className="text-indigo-500 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-gray-900 dark:text-white truncate">{folder.name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {folder.createdBy ? `${folder.createdBy} - ` : ''}{formatDate(folder.createdAt)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}

            {(section === 'shared_by_me' || section === 'shared_with_me' || section === 'team') && currentSharedFolder && (
              <div className="space-y-1">
                {renderSearchAndFilter(t('shared_search_files'), true)}
                {getFilteredSharedFiles().length === 0 && !syncing && (
                  <div className="py-8 text-center">
                    <FileText size={40} className="mx-auto text-gray-300 dark:text-neutral-600 mb-2" />
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('storage_folder_empty')}</p>
                  </div>
                )}
                {syncing && sharedFiles.length === 0 && (
                  <div className="py-8 text-center">
                    <Loader2 size={24} className="mx-auto text-blue-500 animate-spin mb-2" />
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('shared_syncing')}</p>
                  </div>
                )}
                {getFilteredSharedFiles().map((file) => (
                  <div key={file.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-xl transition-colors">
                    {file.type === 'image' ? <Image size={18} className="text-green-500 flex-shrink-0" /> : <FileText size={18} className="text-blue-500 flex-shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-900 dark:text-white truncate">{file.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{file.addedBy ? `${file.addedBy} - ` : ''}{formatDate(file.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        onClick={() => { setPreviewFile(file as unknown as StorageFile); setPreviewBlobSource('shared'); }}
                        className="p-1.5 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        onClick={() => handleSelectSharedFile(file)}
                        className="px-2.5 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg transition-colors"
                      >
                        <MessageSquare size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {previewFile && (
        <FilePreviewOverlay
          file={previewFile}
          onClose={() => setPreviewFile(null)}
          blobSource={previewBlobSource}
        />
      )}
    </Portal>
  );
}
