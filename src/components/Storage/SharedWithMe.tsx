import React, { useState, useEffect, useRef } from 'react';
import { Folder, FileText, Image, Trash2, Plus, ArrowLeft, Eye, Key, Loader2, RefreshCw, MessageSquare, Upload, MoreVertical, Pencil, X, Search, Filter, ChevronUp, ArrowUp, ArrowDown, Download } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import {
  SharedFile, SharedFolder, CachedSharedFolder,
  getSharedWithMeData, importSharedFolder, removeImportedFolder, adminDeleteImportedFolder,
  getCachedSharedFolder, refreshImportedFolder,
  addFileToImportedFolder, deleteFileFromImportedFolder,
  renameFileInImportedFolder,
  sortItems, filterBySearch, SortField, SortDirection
} from '../../utils/sharedStorage';
import { StorageFile, getStorageData, getFilesInFolder, getFileBlob } from '../../utils/userStorage';
import { getSharedFileBlob, parseShareLink } from '../../utils/sharedStorage';
import { saveBlob, downloadMultipleFiles } from '../../utils/documentDownload';
import { StorageFolder } from '../../utils/userStorage';
import { FilePreviewOverlay } from './FilePreviewOverlay';
import { Portal } from '../UI/Portal';
import { Capacitor } from '@capacitor/core';
import { TeamBadge } from './TeamBits';
import { dismissTeamFolder, scheduleTeamShareSync, useTeamShare, adminRemoveTeamFolderOffer, teamFolderRef } from '../../utils/teamShare';

const imageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif'];
const documentTypes = [
  'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel', 'text/plain', 'text/csv', 'application/json', 'text/markdown'
];
 
interface SharedWithMeProps {
  onBack: () => void;
  onChatWithFile?: (file: StorageFile) => void;
  teamGroupId?: string;
  teamGroupName?: string;
  teamOwnFolders?: SharedFolder[];
  onOpenOwnFolder?: (folderId: string) => void;
  onAddToGroup?: () => void;
  headerExtra?: React.ReactNode;
}

export function SharedWithMe({ onBack, onChatWithFile, teamGroupId, teamGroupName, teamOwnFolders = [], onOpenOwnFolder, onAddToGroup, headerExtra }: SharedWithMeProps) {
  const { t } = useTranslation();
  const [importedFolders, setImportedFolders] = useState<(CachedSharedFolder & { sharePath: string; shareSecret: string; team?: { from: string; ref: string; gid?: string } })[]>([]);
  const [currentFolder, setCurrentFolder] = useState<(CachedSharedFolder & { sharePath: string; shareSecret: string; team?: { from: string; ref: string; gid?: string } }) | null>(null);
  const [showAddFolder, setShowAddFolder] = useState(false);
  const [shareLinkInput, setShareLinkInput] = useState('');
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<SharedFile | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [showFilters, setShowFilters] = useState(false);
  const [activeMenu, setActiveMenu] = useState<{ type: 'folder', item: CachedSharedFolder & { sharePath: string; shareSecret: string } } | { type: 'file', item: SharedFile } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);
  const [showPickFiles, setShowPickFiles] = useState(false);
  const [privateFolders, setPrivateFolders] = useState<StorageFolder[]>([]);
  const [pickFolderId, setPickFolderId] = useState<string | null>(null);
  const [privateFiles, setPrivateFiles] = useState<StorageFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [renamingFileId, setRenamingFileId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renamingFile, setRenamingFile] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [downloadingFolder, setDownloadingFolder] = useState(false);
  const [showFolderTitle, setShowFolderTitle] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isNative = Capacitor.isNativePlatform();
  const teamSt = useTeamShare();
  const isTeamAdmin = !!teamSt?.isAdmin;
  const [adminConfirm, setAdminConfirm] = useState<string | null>(null);
  const [ownerFilter, setOwnerFilter] = useState<'all' | 'mine' | 'others'>('all');
  useEffect(() => { if (!activeMenu) setAdminConfirm(null); }, [activeMenu]);

  useEffect(() => { loadData(); scheduleTeamShareSync(300); }, []);

  useEffect(() => {
    const handler = () => loadData();
    window.addEventListener('sharedStorageChanged', handler);
    return () => window.removeEventListener('sharedStorageChanged', handler);
  }, [currentFolder]);

  const loadData = async () => {
    try {
      const withMeData = await getSharedWithMeData();
      const resolved: (CachedSharedFolder & { sharePath: string; shareSecret: string; team?: { from: string; ref: string; gid?: string } })[] = [];

      for (const imported of withMeData.imported) {
        const path = imported.sharePath || (imported as any).shareKey;
        const secret = imported.shareSecret || '';
        if (!path) continue;
        const cached = await getCachedSharedFolder(path);
        if (cached) {
          resolved.push({ ...cached, sharePath: path, shareSecret: secret, team: imported.team });
        }
      }
      setImportedFolders(resolved);
      if (currentFolder) {
        const updated = resolved.find(f => f.sharePath === currentFolder.sharePath);
        if (updated) setCurrentFolder(updated);
      }
    } catch {
      setImportedFolders([]);
    }
  };

  const handleImportFolder = async () => {
    const link = shareLinkInput.trim();
    if (!link || importing) return;
    if (link.length !== 65 || link[32] !== '-') {
      setImportError(t('shared_invalid_key'));
      return;
    }
  
    setImporting(true);
    setImportError('');
  
    try {
      const result = await importSharedFolder(link);
    
      if (!result.success) {
        if (result.error === 'already_imported') {
          setImportError(t('shared_already_imported'));
        } else if (result.error === 'not_found') {
          setImportError(t('shared_folder_not_found'));
        } else if (result.error === 'not_in_team') {
          setImportError(t('shared_not_in_team'));
        } else {
          setImportError(t('shared_import_error'));
        }
        return;
      }
    
      setShareLinkInput('');
      setShowAddFolder(false);
      setImportError('');
    
      const withMeData = await getSharedWithMeData();
      const resolved: (CachedSharedFolder & { sharePath: string; shareSecret: string; team?: { from: string; ref: string; gid?: string } })[] = [];
      for (const imported of withMeData.imported) {
        const path = imported.sharePath || (imported as any).shareKey;
        const secret = imported.shareSecret || '';
        if (!path) continue;
        const cached = await getCachedSharedFolder(path);
        if (cached) {
          resolved.push({ ...cached, sharePath: path, shareSecret: secret, team: imported.team });
        }
      }
      setImportedFolders(resolved);
      
      const parsed = parseShareLink(link);
      if (parsed) {
        const newlyAdded = resolved.find(f => f.sharePath === parsed.sharePath);
        if (newlyAdded) setCurrentFolder(newlyAdded);
      }
    } finally {
      setImporting(false);
    }
  };

  const handleRefreshFolder = async (sharePath: string, shareSecret: string) => {
    setRefreshing(sharePath);
    const updated = await refreshImportedFolder(sharePath, shareSecret);
    if (updated && currentFolder && currentFolder.sharePath === sharePath) {
      setCurrentFolder({ ...updated, sharePath, shareSecret });
    }
    await loadData();
    setRefreshing(null);
  };

  const handleRemoveFolder = async (sharePath: string) => {
    setActiveMenu(null);
    setProcessingId(sharePath);
    const teamRef = importedFolders.find(f => f.sharePath === sharePath)?.team?.ref;
    if (teamRef) await dismissTeamFolder(teamRef);
    await removeImportedFolder(sharePath);
    if (currentFolder && currentFolder.sharePath === sharePath) {
      setCurrentFolder(null);
    }
    await loadData();
    setProcessingId(null);
  };

  const handleAdminDeleteFolder = async (sharePath: string) => {
    const f = importedFolders.find(x => x.sharePath === sharePath);
    setActiveMenu(null);
    setAdminConfirm(null);
    setProcessingId(sharePath);
    try {
      if (await adminDeleteImportedFolder(sharePath, f?.shareSecret || '')) {
        await adminRemoveTeamFolderOffer(sharePath);
        await dismissTeamFolder(await teamFolderRef(sharePath));
        await removeImportedFolder(sharePath);
        if (currentFolder && currentFolder.sharePath === sharePath) setCurrentFolder(null);
      }
    } catch { }
    await loadData();
    setProcessingId(null);
  };

  const handleOpenFolder = async (folder: CachedSharedFolder & { sharePath: string; shareSecret: string }) => {
    setCurrentFolder(folder);
    setRefreshing(folder.sharePath);
    try {
      const updated = await refreshImportedFolder(folder.sharePath, folder.shareSecret);
      if (updated) {
        setCurrentFolder({ ...updated, sharePath: folder.sharePath, shareSecret: folder.shareSecret });
      }
      await loadData();
    } catch {}
    setRefreshing(null);
  };

  const handleBackToFolders = () => {
    setCurrentFolder(null);
    setShowPickFiles(false);
    setPickFolderId(null);
  };

  const handleChatWithFile = (file: SharedFile) => {
    if (!onChatWithFile) return;
    const asStorageFile: StorageFile = {
      id: file.id,
      name: file.name,
      type: file.type,
      mimeType: file.mimeType,
      size: file.size,
      folderId: file.folderId,
      createdAt: file.createdAt,
    };
    onChatWithFile(asStorageFile);
  };

  const canAdd = currentFolder?.folder?.canAddFiles === 'everyone';
  const canDel = currentFolder?.folder?.canDelete === 'everyone';
  const adminCanDel = isTeamAdmin && !!currentFolder?.team;

  const handleFileUpload = async (files: FileList | File[]) => {
    if (!currentFolder || !canAdd) return;
    const validFiles = Array.from(files).slice(0, 10).filter(file => {
      const isImage = imageTypes.includes(file.type);
      const isDoc = documentTypes.includes(file.type) || file.type.startsWith('text/');
      return isImage || isDoc;
    });
    if (validFiles.length === 0) return;

    setUploading(true);
    setUploadProgress({ current: 0, total: validFiles.length });

    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      setUploadProgress({ current: i + 1, total: validFiles.length });
      const isImage = imageTypes.includes(file.type);
      const buffer = await file.arrayBuffer();
      await addFileToImportedFolder(
        currentFolder.sharePath,
        currentFolder.shareSecret,
        { name: file.name, type: isImage ? 'image' : 'document', mimeType: file.type, size: file.size },
        buffer,
        ''
      );
    }

    setUploading(false);
    setUploadProgress(null);
    await handleRefreshFolder(currentFolder.sharePath, currentFolder.shareSecret);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      handleFileUpload(e.target.files);
      e.target.value = '';
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!currentFolder || !(canDel || adminCanDel)) return;
    setActiveMenu(null);
    setAdminConfirm(null);
    setProcessingId(fileId);
    await deleteFileFromImportedFolder(currentFolder.sharePath, currentFolder.shareSecret, fileId);
    await handleRefreshFolder(currentFolder.sharePath, currentFolder.shareSecret);
    setProcessingId(null);
  };

  const handlePickFromStorage = async () => {
    const data = await getStorageData();
    setPrivateFolders(data.folders);
    setShowPickFiles(true);
    setPickFolderId(null);
  };

  const handlePickFolder = async (folder: StorageFolder) => {
    setPickFolderId(folder.id);
    const files = await getFilesInFolder(folder.id);
    setPrivateFiles(files);
  };

  const handleSelectPrivateFile = async (file: StorageFile) => {
    if (!currentFolder) return;
    const blob = await getFileBlob(file.id);
    if (blob) {
      setUploading(true);
      setUploadProgress({ current: 1, total: 1 });
      await addFileToImportedFolder(
        currentFolder.sharePath,
        currentFolder.shareSecret,
        { name: file.name, type: file.type, mimeType: file.mimeType, size: file.size },
        blob,
        ''
      );
      setUploading(false);
      setUploadProgress(null);
      await handleRefreshFolder(currentFolder.sharePath, currentFolder.shareSecret);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (isNative || !canAdd) return;
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (isNative) return;
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    if (isNative || !canAdd) return;
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files);
    }
  };

  const handleStartRename = (file: SharedFile) => {
    setRenamingFileId(file.id);
    setRenameValue(file.name);
  };

  const handleConfirmRename = async () => {
    if (!renamingFileId || !currentFolder || !renameValue.trim() || renamingFile) return;
    setRenamingFile(true);
    try {
      await renameFileInImportedFolder(currentFolder.sharePath, currentFolder.shareSecret, renamingFileId, renameValue.trim());
      setRenamingFileId(null);
      setRenameValue('');
      await handleRefreshFolder(currentFolder.sharePath, currentFolder.shareSecret);
    } finally {
      setRenamingFile(false);
    }
  };

  const handleDownloadFile = async (file: SharedFile) => {
    const buffer = await getSharedFileBlob(file.id);
    if (!buffer) return;
    const blob = new Blob([buffer], { type: file.mimeType });
    await saveBlob(blob, file.name);
  };

  const handleDownloadAllFiles = async () => {
    if (!currentFolder || downloadingFolder) return;
    setDownloadingFolder(true);
    try {
      const filesToDownload: { name: string; blob: Blob }[] = [];
      for (const file of currentFolder.files) {
        const buffer = await getSharedFileBlob(file.id);
        if (buffer) {
          filesToDownload.push({ name: file.name, blob: new Blob([buffer], { type: file.mimeType }) });
        }
      }
      if (filesToDownload.length > 0) {
        await downloadMultipleFiles(filesToDownload, currentFolder.folder.name);
      }
    } finally {
      setDownloadingFolder(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getFilteredFolders = () => {
    const items = importedFolders
      .filter(f => !teamGroupId || (f.team && (f.team.gid || 'global') === teamGroupId))
      .map(f => ({ ...f, name: f.folder.name, createdAt: f.folder.createdAt }));
    let filtered = filterBySearch(items, searchQuery);
    return sortItems(filtered, sortField, sortDirection);
  };

  const getFilteredFiles = () => {
    if (!currentFolder) return [];
    let items = filterBySearch(currentFolder.files, searchQuery);
    return sortItems(items, sortField, sortDirection);
  };

  const handleSortToggle = (field: SortField, defaultDir: SortDirection) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection(defaultDir);
    }
  };

  const renderSearchAndFilter = (placeholder: string) => (
    <div className="space-y-2 mb-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={placeholder}
            className="w-full pl-10 pr-8 py-2.5 text-sm bg-gray-50 dark:bg-neutral-800 border-none rounded-xl focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-white transition-all"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 p-1">
              <X size={14} />
            </button>
          )}
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center flex-shrink-0 rounded-xl transition-colors ${
            showFilters 
              ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400' 
              : 'bg-gray-50 text-gray-500 hover:bg-gray-100 dark:bg-neutral-800 dark:text-gray-400 dark:hover:bg-neutral-700'
          }`}
        >
          {showFilters ? <ChevronUp size={20} className="sm:w-[18px] sm:h-[18px]" /> : <Filter size={20} className="sm:w-[18px] sm:h-[18px]" />}
        </button>
      </div>
      
      {showFilters && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {[
            { field: 'date', label: t('sharedbyme_sort_date'), defaultDir: 'desc' as SortDirection },
            { field: 'name', label: t('sharedbyme_sort_name'), defaultDir: 'asc' as SortDirection },
            { field: 'size', label: t('sharedbyme_sort_size'), defaultDir: 'desc' as SortDirection },
          ].map((opt) => {
            const isActive = sortField === opt.field;
            return (
              <button
                key={opt.field}
                onClick={() => handleSortToggle(opt.field as SortField, opt.defaultDir)}
                className={`flex items-center gap-1.5 flex-shrink-0 px-4 py-2 text-xs font-medium rounded-xl whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 shadow-sm'
                    : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-100 dark:bg-neutral-800 dark:border-neutral-700 dark:text-gray-300 dark:hover:bg-neutral-700'
                }`}
              >
                <span>{opt.label}</span>
                {isActive && (sortDirection === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} />)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  type OtherFolder = ReturnType<typeof getFilteredFolders>[number];
  type FolderRow = { kind: 'mine'; key: string; name: string; createdAt: string; folder: SharedFolder } | { kind: 'other'; key: string; name: string; createdAt: string; item: OtherFolder };
  const othersInGroup = importedFolders.filter(f => !teamGroupId || (f.team && (f.team.gid || 'global') === teamGroupId));
  const ownCount = teamGroupId ? teamOwnFolders.length : 0;
  const othersCount = othersInGroup.length;
  const showOwnerFilter = !!teamGroupId && ownCount > 0 && othersCount > 0;
  const effectiveOwnerFilter = showOwnerFilter ? ownerFilter : 'all';
  const rows: FolderRow[] = (() => {
    const others: FolderRow[] = effectiveOwnerFilter === 'mine' ? [] : getFilteredFolders().map(item => ({ kind: 'other' as const, key: item.sharePath, name: item.folder.name, createdAt: item.folder.createdAt, item }));
    const mine: FolderRow[] = !teamGroupId || effectiveOwnerFilter === 'others' ? [] : filterBySearch(
      teamOwnFolders.map(f => ({ kind: 'mine' as const, key: f.id, name: f.name, createdAt: f.createdAt, folder: f })), searchQuery);
    return sortItems([...mine, ...others], sortField, sortDirection);
  })();

  const renderOwnFolderRow = (f: SharedFolder) => (
            <div key={f.id} className="relative group">
              <div
                onClick={() => onOpenOwnFolder?.(f.id)}
                className="w-full flex items-center gap-2 sm:gap-3 p-2 sm:p-3 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-xl transition-colors text-left cursor-pointer"
              >
                <div className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0">
                  <Folder size={20} className="text-teal-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{f.name}<span className="inline-flex items-center ml-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 align-middle">{t('shared_by_me')}</span></p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{f.createdBy ? `${f.createdBy} - ` : ''}{formatDate(f.createdAt)}</p>
                </div>
              </div>
            </div>
  );

  const renderOtherFolderRow = (item: OtherFolder) => (
            <div key={item.sharePath} className="relative group">
              <div
                onClick={() => handleOpenFolder(item)}
                className="w-full flex items-center gap-2 sm:gap-3 p-2 sm:p-3 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-xl transition-colors text-left cursor-pointer"
              >
                <div className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0">
                  {processingId === item.sharePath ? (
                    <Loader2 size={20} className="text-amber-500 animate-spin" />
                  ) : (
                    <Folder size={20} className="text-amber-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{item.folder.name}{item.team && <TeamBadge />}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {item.folder.createdBy ? `${t('shared_by')} ${item.folder.createdBy} - ` : ''}{formatDate(item.folder.createdAt)}
                  </p>
                </div>
                <div className="flex items-center">
                  {refreshing === item.sharePath && (
                    <div className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0 text-blue-500">
                      <Loader2 size={20} className="sm:w-[18px] sm:h-[18px] animate-spin" />
                    </div>
                  )}
                  <button
                    onClick={(e) => { 
                      e.stopPropagation(); 
                      setActiveMenu({ type: 'folder', item }); 
                    }}
                    className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-700"
                  >
                    <MoreVertical size={20} className="sm:w-[18px] sm:h-[18px]" />
                  </button>
                </div>
              </div>
            </div>
  );

  return (
    <div className="space-y-2">
      {showPickFiles && currentFolder ? (
        <>
          <div className="flex items-center gap-2 mb-4">
            <button onClick={() => { setShowPickFiles(false); setPickFolderId(null); }} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors -ml-2 sm:ml-0">
              <ArrowLeft size={20} className="sm:w-[18px] sm:h-[18px]" />
            </button>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{t('shared_select_files')}</h3>
          </div>
          {!pickFolderId ? (
            <>
              {privateFolders.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <Folder size={40} className="text-gray-300 dark:text-neutral-600 mb-2" />
                  <p className="text-sm text-gray-500 dark:text-gray-400">{t('shared_private_empty')}</p>
                </div>
              ) : (
                privateFolders.map(folder => (
                  <button
                    key={folder.id}
                    onClick={() => handlePickFolder(folder)}
                    className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-xl transition-colors text-left"
                  >
                    <Folder size={18} className="text-blue-500 flex-shrink-0" />
                    <span className="text-sm text-gray-900 dark:text-white truncate">{folder.name}</span>
                  </button>
                ))
              )}
            </>
          ) : (
            <>
              {privateFiles.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <FileText size={40} className="text-gray-300 dark:text-neutral-600 mb-2" />
                  <p className="text-sm text-gray-500 dark:text-gray-400">{t('storage_folder_empty')}</p>
                </div>
              ) : (
                privateFiles.map(file => (
                  <button
                    key={file.id}
                    onClick={() => handleSelectPrivateFile(file)}
                    disabled={uploading}
                    className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-xl transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {file.type === 'image' ? <Image size={18} className="text-green-500 flex-shrink-0" /> : <FileText size={18} className="text-blue-500 flex-shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-900 dark:text-white truncate">{file.name}</p>
                      <p className="text-xs text-gray-500">{formatSize(file.size)}</p>
                    </div>
                    {uploading ? <Loader2 size={18} className="text-blue-500 animate-spin flex-shrink-0" /> : <Plus size={18} className="text-blue-500 flex-shrink-0" />}
                  </button>
                ))
              )}
              <button
                onClick={() => { setShowPickFiles(false); setPickFolderId(null); }}
                className="w-full py-2 text-sm text-blue-600 dark:text-blue-400 hover:underline"
              >
                {t('shared_done')}
              </button>
            </>
          )}
        </>
      ) : !currentFolder ? (
        <>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <button onClick={onBack} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors -ml-2 sm:ml-0">
                <ArrowLeft size={20} className="sm:w-[18px] sm:h-[18px]" />
              </button>
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">{teamGroupId ? (teamGroupName || t('team_group_global')) : t('shared_with_me')}</h3>
            </div>
            <div className="flex items-center">
            {headerExtra}
            {teamGroupId && onAddToGroup && (
              <button
                onClick={onAddToGroup}
                title={t('team_add_button')}
                className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
              >
                <Plus size={20} className="sm:w-[18px] sm:h-[18px]" />
              </button>
            )}
            </div>
            {!teamGroupId && (
              <button
                onClick={() => setShowAddFolder(true)}
                className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
              >
                <Plus size={20} className="sm:w-[18px] sm:h-[18px]" />
              </button>
            )}
          </div>

          {renderSearchAndFilter(t('shared_search_folders'))}

          {showOwnerFilter && (
            <div className="flex items-center gap-2 mb-3 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]" role="group">
              {([
                { id: 'all', label: t('shared_filter_all'), n: ownCount + othersCount },
                { id: 'mine', label: t('shared_by_me'), n: ownCount },
                { id: 'others', label: t('shared_filter_others'), n: othersCount },
              ] as const).map(opt => (
                <button
                  key={opt.id}
                  onClick={() => setOwnerFilter(opt.id)}
                  aria-pressed={effectiveOwnerFilter === opt.id}
                  className={`flex-shrink-0 px-3.5 py-1.5 text-xs font-medium rounded-xl whitespace-nowrap transition-all ${
                    effectiveOwnerFilter === opt.id
                      ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 shadow-sm'
                      : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-100 dark:bg-neutral-800 dark:border-neutral-700 dark:text-gray-300 dark:hover:bg-neutral-700'
                  }`}
                >{opt.label} <span className="opacity-60">{opt.n}</span></button>
              ))}
            </div>
          )}
          {teamGroupId && rows.length === 0 && ownCount + othersCount > 0 && (
            <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{t('shared_filter_none')}</p>
          )}
          {teamGroupId && ownCount + othersCount === 0 && (
            <div className="py-6 text-center space-y-3">
              <p className="text-sm text-gray-500 dark:text-gray-400 px-2 leading-relaxed">{onAddToGroup ? t('team_add_hint') : t('teamshare_empty_hint')}</p>
              {onAddToGroup && (
                <button onClick={onAddToGroup} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors">
                  <Plus size={16} /> {t('team_add_button')}
                </button>
              )}
            </div>
          )}

          {showAddFolder && (
            <div className="p-3 bg-gray-50 dark:bg-neutral-800 rounded-xl space-y-2 mb-3">
              <div className="flex items-center gap-2">
                <Key size={14} className="text-teal-500" />
                <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{t('shared_enter_key')}</span>
              </div>
              <input
                type="text"
                value={shareLinkInput}
                onChange={(e) => { setShareLinkInput(e.target.value); setImportError(''); }}
                onKeyDown={(e) => { if (e.key === 'Enter') handleImportFolder(); }}
                placeholder={t('shared_key_placeholder')}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 rounded-lg text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                autoFocus
                disabled={importing}
              />
              {importError && <p className="text-xs text-red-500">{importError}</p>}
              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={handleImportFolder}
                  disabled={importing || !shareLinkInput.trim()}
                  className="flex-1 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors flex items-center justify-center gap-1.5"
                >
                  {importing && <Loader2 size={14} className="animate-spin" />}
                  {importing ? t('shared_importing') : t('shared_add')}
                </button>
                <button onClick={() => { setShowAddFolder(false); setImportError(''); }} disabled={importing} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-lg transition-colors disabled:opacity-50">
                  <X size={18} />
                </button>
              </div>
            </div>
          )}

          {!teamGroupId && getFilteredFolders().length === 0 && !showAddFolder && (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Folder size={40} className="text-gray-300 dark:text-neutral-600 mb-2" />
              <p className="text-sm text-gray-500 dark:text-gray-400">{t('shared_no_shared_folders')}</p>
              <button onClick={() => setShowAddFolder(true)} className="mt-2 text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1">
                <Plus size={14} /> {t('shared_add_folder')}
              </button>
            </div>
          )}

          {rows.map(row => (row.kind === 'mine' ? renderOwnFolderRow(row.folder) : renderOtherFolderRow(row.item)))}
        </>
      ) : (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`space-y-2 ${isDragging ? 'ring-2 ring-blue-400 ring-inset rounded-xl bg-blue-50/50 dark:bg-blue-900/10' : ''}`}
        >
          <div className="flex items-center gap-2 mb-4">
            <button onClick={handleBackToFolders} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors -ml-2 sm:ml-0 flex-shrink-0">
              <ArrowLeft size={20} className="sm:w-[18px] sm:h-[18px]" />
            </button>
            <div className="flex-1 min-w-0 overflow-hidden">
              <h3
                className="text-sm font-bold text-gray-900 dark:text-white cursor-pointer leading-tight"
                style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', wordBreak: 'break-word' }}
                onClick={() => setShowFolderTitle(true)}
              >
                {currentFolder.folder.name}
              </h3>
              {currentFolder.folder.createdBy && (
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate leading-tight mt-0.5">
                  {t('shared_by')} {currentFolder.folder.createdBy}
                </p>
              )}
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate leading-tight mt-0.5">
                {formatDate(currentFolder.folder.createdAt)}
              </p>
            </div>
            <div className="flex items-center flex-shrink-0">
              <button
                onClick={handleDownloadAllFiles}
                disabled={downloadingFolder || (currentFolder.files.length === 0)}
                className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                title={t('shared_download_all_files')}
              >
                {downloadingFolder ? <Loader2 size={20} className="sm:w-[16px] sm:h-[16px] animate-spin" /> : <Download size={20} className="sm:w-[16px] sm:h-[16px]" />}
              </button>
              {canAdd && (
                <>
                  <button
                    onClick={handlePickFromStorage}
                    className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                    title={t('shared_add_from_storage')}
                  >
                    <Folder size={20} className="sm:w-[16px] sm:h-[16px]" />
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                    title={t('storage_upload_file')}
                  >
                    <Upload size={20} className="sm:w-[16px] sm:h-[16px]" />
                  </button>
                </>
              )}
              <button
                onClick={() => handleRefreshFolder(currentFolder.sharePath, currentFolder.shareSecret)}
                className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-blue-500 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20"
                title={t('shared_refresh')}
              >
                {refreshing === currentFolder.sharePath ? <Loader2 size={20} className="sm:w-[16px] sm:h-[16px] animate-spin" /> : <RefreshCw size={20} className="sm:w-[16px] sm:h-[16px]" />}
              </button>
            </div>
          </div>

          {renderSearchAndFilter(t('shared_search_files'))}

          {refreshing === currentFolder.sharePath && (
            <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
              <Loader2 size={16} className="animate-spin text-blue-500" />
              <span className="text-xs text-blue-600 dark:text-blue-400">{t('shared_syncing')}</span>
            </div>
          )}

          {uploading && uploadProgress && (
            <div className="flex items-center gap-3 px-3 py-2.5 bg-blue-50 dark:bg-blue-900/20 rounded-xl animate-in fade-in duration-200">
              <Loader2 size={16} className="animate-spin text-blue-500 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-blue-700 dark:text-blue-300">
                    {t('storage_uploading')} {uploadProgress.current}/{uploadProgress.total}
                  </span>
                  <span className="text-xs text-blue-500 dark:text-blue-400">
                    {Math.round((uploadProgress.current / uploadProgress.total) * 100)}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-blue-100 dark:bg-blue-900/40 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all duration-300 ease-out"
                    style={{ width: `${(uploadProgress.current / uploadProgress.total) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {getFilteredFiles().length === 0 && !uploading && !refreshing && (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <FileText size={40} className="text-gray-300 dark:text-neutral-600 mb-2" />
              <p className="text-sm text-gray-500 dark:text-gray-400">{t('storage_folder_empty')}</p>
              {canAdd && (
                <div className="mt-3 space-y-2">
                  {!isNative && (
                    <p className="text-xs text-gray-400 dark:text-gray-500">{t('shared_drag_drop_hint')}</p>
                  )}
                  <div className="flex flex-wrap justify-center gap-3">
                    <button onClick={handlePickFromStorage} className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1">
                      <Folder size={14} /> {t('shared_add_from_storage')}
                    </button>
                    <button onClick={() => fileInputRef.current?.click()} className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1">
                      <Upload size={14} /> {t('storage_upload_file')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )} 

          {getFilteredFiles().map(file => (
            <div key={file.id} className="relative group">
              <div className="w-full flex items-center gap-2 sm:gap-3 p-2 sm:p-3 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-xl transition-colors">
                <div className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0">
                  {processingId === file.id ? (
                    <Loader2 size={20} className="text-blue-500 animate-spin" />
                  ) : file.type === 'image' ? (
                    <Image size={20} className="text-green-500" />
                  ) : (
                    <FileText size={20} className="text-blue-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{file.name}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {file.addedBy ? `${file.addedBy} - ` : ''}{formatSize(file.size)} - {formatDate(file.createdAt)}
                  </p>
                </div>
                {
                  <div className="flex items-center">
                    {onChatWithFile && (
                      <button
                        onClick={() => handleChatWithFile(file)}
                        className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0 text-gray-400 hover:text-green-600 dark:hover:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20 rounded-lg transition-colors"
                        title={t('storage_chat_with_file')}
                      >
                        <MessageSquare size={20} className="sm:w-[18px] sm:h-[18px]" />
                      </button>
                    )}
                    <button
                      onClick={(e) => { 
                        e.stopPropagation(); 
                        setActiveMenu({ type: 'file', item: file }); 
                      }}
                      className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-700 transition-colors"
                    >
                      <MoreVertical size={20} className="sm:w-[18px] sm:h-[18px]" />
                    </button>
                  </div>
                }
              </div>
            </div>
          ))}
        </div>
      )}

      {activeMenu && (
        <Portal>
          <div className="fixed inset-0 z-[10050] flex items-center justify-center p-4" onClick={(e) => e.stopPropagation()}>
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setActiveMenu(null)} />
            <div className="relative max-w-sm bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
                <div className="flex items-center gap-2 overflow-hidden mr-4">
                  {activeMenu.type === 'folder' ? (
                    <Folder size={20} className="text-amber-500 flex-shrink-0" />
                  ) : (
                    <FileText size={20} className="text-blue-500 flex-shrink-0" />
                  )}
                  <h3 className="text-base font-semibold text-gray-900 dark:text-white truncate">
                    {activeMenu.type === 'folder' ? (activeMenu.item as any).folder.name : activeMenu.item.name}
                  </h3>
                </div>
                <button
                  onClick={() => setActiveMenu(null)}
                  className="w-10 h-10 sm:w-8 sm:h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors -mr-2 sm:mr-0"
                >
                  <X size={20} className="sm:w-[16px] sm:h-[16px]" />
                </button>
              </div>
              
              <div className="p-3 space-y-0.5">
                {activeMenu.type === 'folder' ? (
                  <>
                    <button
                      onClick={() => { 
                        handleRefreshFolder((activeMenu.item as CachedSharedFolder & { sharePath: string; shareSecret: string }).sharePath, (activeMenu.item as CachedSharedFolder & { sharePath: string; shareSecret: string }).shareSecret); 
                        setActiveMenu(null); 
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                    >
                      <RefreshCw size={20} className="text-gray-500 dark:text-gray-400" /> 
                      <span className="font-medium">{t('api_refresh')}</span>
                    </button>
                    <button
                      onClick={() => { 
                        handleRemoveFolder((activeMenu.item as CachedSharedFolder & { sharePath: string; shareSecret: string }).sharePath); 
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    >
                      <Trash2 size={20} /> 
                      <span className="font-medium">{t('shared_remove_from_list')}</span>
                    </button>
                    {isTeamAdmin && (activeMenu.item as any).team && (adminConfirm === `folder:${(activeMenu.item as any).sharePath}` ? (
                      <div className="mt-1 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 space-y-2">
                        <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed">{t('team_admin_delete_folder_confirm')}</p>
                        <div className="flex gap-2">
                          <button onClick={() => handleAdminDeleteFolder((activeMenu.item as any).sharePath)} className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg">{t('team_admin_delete_folder')}</button>
                          <button onClick={() => setAdminConfirm(null)} className="px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-neutral-800 rounded-lg">{t('cancel')}</button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setAdminConfirm(`folder:${(activeMenu.item as any).sharePath}`)}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      >
                        <Trash2 size={20} />
                        <span className="font-medium">{t('team_admin_delete_folder')}</span>
                      </button>
                    ))}
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        setPreviewFile(activeMenu.item as SharedFile);
                        setActiveMenu(null);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                    >
                      <Eye size={20} className="text-gray-500 dark:text-gray-400" />
                      <span className="font-medium">{t('sharedbyme_preview')}</span>
                    </button>
                    <button
                      onClick={() => {
                        handleDownloadFile(activeMenu.item as SharedFile);
                        setActiveMenu(null);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                    >
                      <Download size={20} className="text-gray-500 dark:text-gray-400" />
                      <span className="font-medium">{t('sharedbyme_download')}</span>
                    </button>
                    {canAdd && (
                      <button
                        onClick={() => {
                          handleStartRename(activeMenu.item as SharedFile);
                          setActiveMenu(null);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                      >
                        <Pencil size={20} className="text-gray-500 dark:text-gray-400" />
                        <span className="font-medium">{t('shared_rename')}</span>
                      </button>
                    )}
                    {canDel && (
                      <button
                        onClick={() => {
                          handleDeleteFile((activeMenu.item as SharedFile).id);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      >
                        <Trash2 size={20} /> 
                        <span className="font-medium">{t('storage_delete')}</span>
                      </button>
                    )}
                    {!canDel && adminCanDel && (adminConfirm === `file:${(activeMenu.item as SharedFile).id}` ? (
                      <div className="mt-1 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 space-y-2">
                        <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed">{t('team_admin_delete_file_confirm')}</p>
                        <div className="flex gap-2">
                          <button onClick={() => handleDeleteFile((activeMenu.item as SharedFile).id)} className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg">{t('team_admin_delete_file')}</button>
                          <button onClick={() => setAdminConfirm(null)} className="px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-neutral-800 rounded-lg">{t('cancel')}</button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setAdminConfirm(`file:${(activeMenu.item as SharedFile).id}`)}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      >
                        <Trash2 size={20} />
                        <span className="font-medium">{t('team_admin_delete_file')}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        </Portal>
      )}

      {previewFile && (
        <FilePreviewOverlay
          file={{ id: previewFile.id, name: previewFile.name, type: previewFile.type, mimeType: previewFile.mimeType, size: previewFile.size, folderId: previewFile.folderId, createdAt: previewFile.createdAt }}
          onClose={() => setPreviewFile(null)}
          blobSource="shared"
        />
      )}

      {showFolderTitle && currentFolder && (
        <Portal>
          <div className="fixed inset-0 z-[10080] flex items-center justify-center p-4" onClick={() => setShowFolderTitle(false)}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
            <div className="relative w-full max-w-sm bg-white dark:bg-neutral-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-neutral-700">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">{t('storage_folder_name')}</h3>
                <button onClick={() => setShowFolderTitle(false)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-neutral-700 text-gray-400">
                  <X size={20} />
                </button>
              </div>
              <div className="px-5 py-5 space-y-3">
                <div>
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">{t('storage_folder_name')}</p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white break-words whitespace-pre-wrap">{currentFolder.folder.name}</p>
                </div>
                {currentFolder.folder.createdBy && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">{t('shared_by')}</p>
                    <p className="text-sm text-gray-900 dark:text-white break-words whitespace-pre-wrap">{currentFolder.folder.createdBy}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">{t('sharedbyme_sort_date')}</p>
                  <p className="text-sm text-gray-900 dark:text-white">{formatDate(currentFolder.folder.createdAt)}</p>
                </div>
              </div>
              <div className="px-5 pb-5">
                <button onClick={() => setShowFolderTitle(false)} className="w-full py-3 rounded-xl text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors">
                  {t('shared_continue')}
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {renamingFileId && currentFolder && (
        <Portal>
          <div className="fixed inset-0 z-[10060] flex items-center justify-center p-4 sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !renamingFile && setRenamingFileId(null)} />
            <div className="relative w-full max-w-sm bg-white dark:bg-neutral-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-neutral-700">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">{t('storage_rename_file')}</h3>
                <button onClick={() => !renamingFile && setRenamingFileId(null)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-neutral-700 text-gray-400">
                  <X size={20} />
                </button>
              </div>
              <div className="px-5 py-4">
                <div className="flex items-center gap-3 px-4 py-3 bg-gray-50 dark:bg-neutral-700 rounded-xl focus-within:ring-2 focus-within:ring-blue-500 transition-all">
                  <FileText size={18} className="text-blue-500 flex-shrink-0" />
                  <input
                    type="text"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleConfirmRename();
                      if (e.key === 'Escape') setRenamingFileId(null);
                    }}
                    className="flex-1 bg-transparent border-none outline-none text-sm text-gray-900 dark:text-white placeholder:text-gray-400"
                    placeholder={t('storage_file_name')}
                    autoFocus
                    disabled={renamingFile}
                    onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
                  />
                  {renameValue && !renamingFile && (
                    <button onClick={() => setRenameValue('')} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 p-1">
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
              <div className="flex gap-3 px-5 pb-5">
                <button
                  onClick={() => setRenamingFileId(null)}
                  disabled={renamingFile}
                  className="flex-1 py-3 rounded-xl text-sm font-medium bg-gray-100 dark:bg-neutral-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-neutral-600 transition-colors disabled:opacity-50"
                >
                  {t('cancel')}
                </button>
                <button
                  onClick={handleConfirmRename}
                  disabled={!renameValue.trim() || renamingFile}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {renamingFile && <Loader2 size={16} className="animate-spin" />}
                  {renamingFile ? t('shared_saving') : t('save')}
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.json,.md,.jpg,.jpeg,.png,.gif,.webp,.heic,.heif"
        onChange={handleInputChange}
        className="hidden"
      />
    </div>
  );
}
