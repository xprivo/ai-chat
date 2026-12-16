import React, { useState, useEffect, useRef } from 'react';
import { Folder, FileText, Image, Trash2, Plus, ArrowLeft, Upload, Check, MoreVertical, Eye, Copy, Link, X, Users, Lock, Pencil, Loader2, MessageSquare, Search, Filter, ChevronUp, ArrowUp, ArrowDown, Download, Shield } from 'lucide-react';
import { Portal } from '../UI/Portal';
import { useTranslation } from '../../hooks/useTranslation';
import {
  SharedFolder, SharedFile, getSharedByMeData, createSharedFolder,
  deleteSharedFolder, deleteSharedFile, addFileToSharedFolder, addMultipleFilesToSharedFolder,
  getSharedFilesInFolder, renameSharedFile, renameSharedFolder, syncSharedByMeFolder,
  updateSharedFolderPermissions,
  sortItems, filterBySearch, SortField, SortDirection,
  formatShareLink, getSharedFileBlob
} from '../../utils/sharedStorage';
import { StorageFolder, StorageFile, getStorageData, getFilesInFolder, getFileBlob } from '../../utils/userStorage';
import { saveBlob, downloadMultipleFiles } from '../../utils/documentDownload';
import { FilePreviewOverlay } from './FilePreviewOverlay';
import { Capacitor } from '@capacitor/core';
import { TeamGroupPicker, TeamGroupLine } from './TeamBits';
import { scheduleTeamShareSync } from '../../utils/teamShare';
import { getTeamOwnName, isInTeam } from '../../utils/teamPolicy';
 
interface SharedByMeProps {
  onBack: () => void;
  onChatWithFile?: (file: StorageFile) => void;
  initialFolderId?: string;
  startCreateTeamGroup?: string;
}

const imageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif'];
const documentTypes = [
  'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel', 'text/plain', 'text/csv', 'application/json', 'text/markdown'
];

export function SharedByMe({ onBack, onChatWithFile, initialFolderId, startCreateTeamGroup }: SharedByMeProps) {
  const { t } = useTranslation();
  const [folders, setFolders] = useState<SharedFolder[]>([]);
  const [currentFolder, setCurrentFolder] = useState<SharedFolder | null>(null);
  const [folderFiles, setFolderFiles] = useState<SharedFile[]>([]);
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatorName, setCreatorName] = useState('');
  const [inTeam, setInTeam] = useState(false);
  const [ownTeamName, setOwnTeamName] = useState('');
  useEffect(() => {
    isInTeam().then(setInTeam).catch(() => {});
    getTeamOwnName().then(setOwnTeamName).catch(() => {});
  }, []);
  const nameFor = (_isTeam?: boolean) => (inTeam ? ownTeamName : creatorName).trim();
  const [canAddFiles, setCanAddFiles] = useState<'only_me' | 'everyone'>('only_me');
  const [canDelete, setCanDelete] = useState<'only_me' | 'everyone'>('only_me');
  const [activeMenu, setActiveMenu] = useState<{ type: 'folder', item: SharedFolder } | { type: 'file', item: SharedFile } | null>(null);
  const [showShareLink, setShowShareLink] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [showPickExisting, setShowPickExisting] = useState(false);
  const [existingFolders, setExistingFolders] = useState<StorageFolder[]>([]);
  const [showPickFiles, setShowPickFiles] = useState(false);
  const [existingFiles, setExistingFiles] = useState<StorageFile[]>([]);
  const [pickFileFolderId, setPickFileFolderId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<SharedFile | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [showFilters, setShowFilters] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [renamingFileId, setRenamingFileId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderValue, setRenameFolderValue] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);
  const [renamingFile, setRenamingFile] = useState(false);
  const [renamingFolder, setRenamingFolder] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isNative = Capacitor.isNativePlatform();
  const [teamOnly, setTeamOnly] = useState<number>(0);
  const [teamGroup, setTeamGroup] = useState<string>('global');
  const [permTeamGroup, setPermTeamGroup] = useState<string>('global');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [pickExistingSettings, setPickExistingSettings] = useState(false);
  const [selectedExistingFolder, setSelectedExistingFolder] = useState<StorageFolder | null>(null);
  const [permissionsFolder, setPermissionsFolder] = useState<SharedFolder | null>(null);
  const [permCanAddFiles, setPermCanAddFiles] = useState<'only_me' | 'everyone'>('only_me');
  const [permCanDelete, setPermCanDelete] = useState<'only_me' | 'everyone'>('only_me');
  const [permTeamOnly, setPermTeamOnly] = useState<number>(0);
  const [savingPermissions, setSavingPermissions] = useState(false);
  const [downloadingFolder, setDownloadingFolder] = useState(false);
  const [showFolderTitle, setShowFolderTitle] = useState(false);
  const [pickExistingSearch, setPickExistingSearch] = useState('');
  const [pickExistingSortField, setPickExistingSortField] = useState<SortField>('date');
  const [pickExistingSortDirection, setPickExistingSortDirection] = useState<SortDirection>('desc');
  const [pickExistingShowFilters, setPickExistingShowFilters] = useState(false);
  const [editedFolderName, setEditedFolderName] = useState('');

  useEffect(() => { loadData(); scheduleTeamShareSync(300); }, []);
  useEffect(() => {
    if (startCreateTeamGroup) { setShowCreateFolder(true); setTeamOnly(1); setTeamGroup(startCreateTeamGroup); }
    if (initialFolderId) {
      getSharedByMeData().then(d => { const f = d.folders.find(x => x.id === initialFolderId); if (f) handleOpenFolder(f); }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    const handler = () => loadData();
    window.addEventListener('sharedStorageChanged', handler);
    return () => window.removeEventListener('sharedStorageChanged', handler);
  }, [currentFolder]);

  const loadData = async () => {
    try {
      const data = await getSharedByMeData();
      setFolders(data.folders || []);
      if (currentFolder) {
        const files = await getSharedFilesInFolder(currentFolder.id);
        setFolderFiles(files);
      }
    } catch {
      setFolders([]);
    }
  };

 const handleCreateFolder = async () => {
    if (!newFolderName.trim() || isCreatingFolder) return;
    setIsCreatingFolder(true);
    const isTeam = teamOnly === 1;
    try {
      const folder = await createSharedFolder(newFolderName.trim(), nameFor(teamOnly === 1), canAddFiles, canDelete, teamOnly, teamOnly === 1 ? teamGroup : undefined);
      resetCreateForm();
      await loadData();
      if (!isTeam) setShowShareLink(formatShareLink(folder.sharePath, folder.shareSecret));
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handlePickExisting = async () => {
    const data = await getStorageData();
    setExistingFolders(data.folders);
    setShowPickExisting(true);
    setPickExistingSettings(false);
    setSelectedExistingFolder(null);
  };

  const handleSelectExistingFolder = (folder: StorageFolder) => {
    setSelectedExistingFolder(folder);
    setEditedFolderName(folder.name);
    setPickExistingSettings(true);
  };

  const handleConfirmPickExisting = async () => {
    if (!selectedExistingFolder || isCreatingFolder) return;
    setIsCreatingFolder(true);
    const isTeam = teamOnly === 1;
    try {
      const sharedFolder = await createSharedFolder(editedFolderName.trim() || selectedExistingFolder.name, nameFor(teamOnly === 1), canAddFiles, canDelete, teamOnly, teamOnly === 1 ? teamGroup : undefined);
      const files = await getFilesInFolder(selectedExistingFolder.id);
      
      const filesToAdd = [];
      for (const file of files) {
        const blob = await getFileBlob(file.id);
        if (blob) {
          filesToAdd.push({
            file: { name: file.name, type: file.type, mimeType: file.mimeType, size: file.size },
            blob
          });
        }
      }
    
      if (filesToAdd.length > 0) {
        await addMultipleFilesToSharedFolder(
          sharedFolder.id,
          filesToAdd,
          nameFor(teamOnly === 1),
          (current, total) => setUploadProgress({ current, total })
        );
      }
    
      setShowPickExisting(false);
      setPickExistingSettings(false);
      setSelectedExistingFolder(null);
      setEditedFolderName('');
      setPickExistingSearch('');
      setPickExistingShowFilters(false);
      resetCreateForm();
      setUploadProgress(null);
      
      await loadData();
      
      const data = await getSharedByMeData();
      const newlyAdded = data.folders.find(f => f.id === sharedFolder.id);
      if (newlyAdded) {
         setCurrentFolder(newlyAdded);
         const localFiles = await getSharedFilesInFolder(newlyAdded.id);
         setFolderFiles(localFiles);
      }
      
      if (!isTeam) setShowShareLink(formatShareLink(sharedFolder.sharePath, sharedFolder.shareSecret));
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const resetCreateForm = () => {
    setNewFolderName('');
    setCreatorName('');
    setCanAddFiles('only_me');
    setCanDelete('only_me');
    setTeamOnly(0);
    setShowCreateFolder(false);
  };

  const handleDeleteFolder = async (folderId: string) => {
    setActiveMenu(null);
    setProcessingId(folderId);
    await deleteSharedFolder(folderId);
    await loadData();
    setProcessingId(null);
  };

  const handleDeleteFile = async (fileId: string) => {
    setActiveMenu(null);
    setProcessingId(fileId);
    await deleteSharedFile(fileId);
    await loadData();
    setProcessingId(null);
  };

  const handleOpenFolder = async (folder: SharedFolder) => {
    setCurrentFolder(folder);
    const localFiles = await getSharedFilesInFolder(folder.id);
    setFolderFiles(localFiles);
    setSyncing(true);
    try {
      const synced = await syncSharedByMeFolder(folder.id);
      setFolderFiles(synced);
    } catch {}
    setSyncing(false);
  };

  const handleBackToFolders = () => {
    setCurrentFolder(null);
    setFolderFiles([]);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !currentFolder) return;
    await processFiles(Array.from(files));
    e.target.value = '';
  };

const processFiles = async (files: File[]) => {
    if (!currentFolder) return;
    const validFiles = files.slice(0, 10).filter(file => {
      const isImage = imageTypes.includes(file.type);
      const isDoc = documentTypes.includes(file.type) || file.type.startsWith('text/');
      return isImage || isDoc;
    });
    if (validFiles.length === 0) return;

    setUploadProgress({ current: 0, total: validFiles.length });

    const filesToAdd = [];
    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      const isImage = imageTypes.includes(file.type);
      const buffer = await file.arrayBuffer();
      
      filesToAdd.push({
        file: { name: file.name, type: isImage ? 'image' : 'document', mimeType: file.type, size: file.size },
        blob: buffer
      });
    }

    if (filesToAdd.length > 0) {
      await addMultipleFilesToSharedFolder(
        currentFolder.id,
        filesToAdd,
        nameFor(currentFolder.teamOnly === 1),
        (current, total) => setUploadProgress({ current, total })
      );
    }

    setUploadProgress(null);
    await loadData();
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (isNative) return;
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (isNative) return;
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    if (isNative) return;
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files.length > 0) {
      processFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleStartFolderRename = (folder: SharedFolder) => {
    setRenamingFolderId(folder.id);
    setRenameFolderValue(folder.name);
    setActiveMenu(null);
  };

  const handleConfirmFolderRename = async () => {
    if (!renamingFolderId || !renameFolderValue.trim() || renamingFolder) return;
    setRenamingFolder(true);
    try {
      await renameSharedFolder(renamingFolderId, renameFolderValue.trim());
      setRenamingFolderId(null);
      setRenameFolderValue('');
      await loadData();
    } finally {
      setRenamingFolder(false);
    }
  };

  const handleStartRename = (file: SharedFile) => {
    setRenamingFileId(file.id);
    setRenameValue(file.name);
    setActiveMenu(null);
  };

  const handleConfirmRename = async () => {
    if (!renamingFileId || !currentFolder || !renameValue.trim() || renamingFile) return;
    setRenamingFile(true);
    try {
      await renameSharedFile(currentFolder.id, renamingFileId, renameValue.trim());
      setRenamingFileId(null);
      setRenameValue('');
      await loadData();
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
      for (const file of folderFiles) {
        const buffer = await getSharedFileBlob(file.id);
        if (buffer) {
          filesToDownload.push({ name: file.name, blob: new Blob([buffer], { type: file.mimeType }) });
        }
      }
      if (filesToDownload.length > 0) {
        await downloadMultipleFiles(filesToDownload, currentFolder.name);
      }
    } finally {
      setDownloadingFolder(false);
    }
  };

  const handleOpenPermissions = (folder: SharedFolder) => {
    setPermissionsFolder(folder);
    setPermCanAddFiles(folder.canAddFiles || 'only_me');
    setPermCanDelete(folder.canDelete || 'only_me');
    setPermTeamOnly(folder.teamOnly || 0);
    setPermTeamGroup(folder.teamGroup || 'global');
    setActiveMenu(null);
  };

  const handleSavePermissions = async () => {
    if (!permissionsFolder || savingPermissions) return;
    setSavingPermissions(true);
    try {
      await updateSharedFolderPermissions(
        permissionsFolder.id,
        permCanAddFiles,
        permCanDelete,
        permTeamOnly,
        permTeamOnly === 1 ? permTeamGroup : undefined
      );
      setPermissionsFolder(null);
      await loadData();
    } finally {
      setSavingPermissions(false);
    }
  };

  const handlePickExistingFiles = async () => {
    const data = await getStorageData();
    setExistingFolders(data.folders);
    setShowPickFiles(true);
    setPickFileFolderId(null);
    setExistingFiles([]);
    setAddedFileIds(new Set());
    setUploadingFileIds(new Set());
  };

  const handlePickFolderForFiles = async (folder: StorageFolder) => {
    setPickFileFolderId(folder.id);
    const files = await getFilesInFolder(folder.id);
    setExistingFiles(files);
  };

  const [addedFileIds, setAddedFileIds] = useState<Set<string>>(new Set());
  const [uploadingFileIds, setUploadingFileIds] = useState<Set<string>>(new Set());

  const handleSelectExistingFile = async (file: StorageFile) => {
    if (!currentFolder) return;
    if (addedFileIds.has(file.id) || uploadingFileIds.has(file.id)) return;
    setUploadingFileIds(prev => new Set(prev).add(file.id));
    try {
      const blob = await getFileBlob(file.id);
      if (blob) {
        await addFileToSharedFolder(
          currentFolder.id,
          { name: file.name, type: file.type, mimeType: file.mimeType, size: file.size },
          blob,
          nameFor(currentFolder.teamOnly === 1)
        );
        setAddedFileIds(prev => new Set(prev).add(file.id));
      }
      await loadData();
    } finally {
      setUploadingFileIds(prev => { const next = new Set(prev); next.delete(file.id); return next; });
    }
  };

  const handleCopyShareKey = (key: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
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
    let items = filterBySearch(folders, searchQuery);
    return sortItems(items, sortField, sortDirection);
  };

  const getFilteredFiles = () => {
    let items = filterBySearch(folderFiles, searchQuery);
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
            const isAsc = isActive ? sortDirection === 'asc' : opt.defaultDir === 'asc';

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
                {isActive && (
                  isAsc ? <ArrowUp size={14} /> : <ArrowDown size={14} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderSharingSettings = () => (
    <>
      {!inTeam && (
        <input
          type="text"
          value={creatorName}
          onChange={(e) => setCreatorName(e.target.value)}
          placeholder={t('shared_your_name_optional')}
          className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 rounded-lg text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      )}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-600 dark:text-gray-400">{t('shared_who_can_add')}</label>
        <div className="flex gap-2">
          <button
            onClick={() => setCanAddFiles('only_me')}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs rounded-lg border transition-colors ${canAddFiles === 'only_me' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400'}`}
          >
            <Lock size={14} /> {t('shared_only_me')}
          </button>
          <button
            onClick={() => setCanAddFiles('everyone')}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs rounded-lg border transition-colors ${canAddFiles === 'everyone' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400'}`}
          >
            <Users size={14} /> {t('shared_everyone_with_key')}
          </button>
        </div>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-600 dark:text-gray-400">{t('shared_who_can_delete')}</label>
        <div className="flex gap-2">
          <button
            onClick={() => setCanDelete('only_me')}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs rounded-lg border transition-colors ${canDelete === 'only_me' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400'}`}
          >
            <Lock size={14} /> {t('shared_only_me')}
          </button>
          <button
            onClick={() => setCanDelete('everyone')}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs rounded-lg border transition-colors ${canDelete === 'everyone' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400'}`}
          >
            <Users size={14} /> {t('shared_everyone_with_key')}
          </button>
        </div>
      </div>
      <div className="space-y-1.5 pt-1 pb-1">
        <button
          onClick={() => setTeamOnly(teamOnly === 1 ? 0 : 1)}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg border transition-colors ${teamOnly === 1 ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-gray-700 dark:text-gray-300'}`}
        >
          <div className="flex items-center gap-2">
            <Users size={16} />
            <span className="text-sm font-medium">{t('sharedbyme_only_team_members')}</span>
          </div>
          <div className={`w-8 h-4 rounded-full flex items-center p-0.5 transition-colors ${teamOnly === 1 ? 'bg-blue-500' : 'bg-gray-300 dark:bg-gray-600'}`}>
            <div className={`w-3 h-3 bg-white rounded-full shadow-sm transform transition-transform ${teamOnly === 1 ? 'translate-x-4' : 'translate-x-0'}`} />
          </div>
        </button>
        {teamOnly === 1 && <TeamGroupPicker value={teamGroup} onChange={setTeamGroup} />}
      </div>
    </>
  );

  const handlePickExistingSortToggle = (field: SortField, defaultDir: SortDirection) => {
    if (pickExistingSortField === field) {
      setPickExistingSortDirection(pickExistingSortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setPickExistingSortField(field);
      setPickExistingSortDirection(defaultDir);
    }
  };

  const getFilteredExistingFolders = () => {
    let items = filterBySearch(existingFolders, pickExistingSearch);
    return sortItems(items, pickExistingSortField, pickExistingSortDirection);
  };

  if (showPickExisting) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2 mb-3">
          <button onClick={() => { setShowPickExisting(false); setPickExistingSettings(false); setSelectedExistingFolder(null); setEditedFolderName(''); setPickExistingSearch(''); setPickExistingShowFilters(false); }} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors -ml-2 sm:ml-0">
            <ArrowLeft size={20} className="sm:w-[18px] sm:h-[18px]" />
          </button>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{t('shared_pick_folder')}</h3>
        </div>
        {!pickExistingSettings ? (
          <>
            {existingFolders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Folder size={40} className="text-gray-300 dark:text-neutral-600 mb-2" />
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('shared_private_empty')}</p>
              </div>
            ) : (
              <>
                <div className="space-y-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="text"
                        value={pickExistingSearch}
                        onChange={(e) => setPickExistingSearch(e.target.value)}
                        placeholder={t('shared_search_folders')}
                        className="w-full pl-10 pr-8 py-2.5 text-sm bg-gray-50 dark:bg-neutral-800 border-none rounded-xl focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-white transition-all"
                      />
                      {pickExistingSearch && (
                        <button onClick={() => setPickExistingSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 p-1">
                          <X size={14} />
                        </button>
                      )}
                    </div>
                    <button
                      onClick={() => setPickExistingShowFilters(!pickExistingShowFilters)}
                      className={`w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center flex-shrink-0 rounded-xl transition-colors ${
                        pickExistingShowFilters
                          ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400'
                          : 'bg-gray-50 text-gray-500 hover:bg-gray-100 dark:bg-neutral-800 dark:text-gray-400 dark:hover:bg-neutral-700'
                      }`}
                    >
                      {pickExistingShowFilters ? <ChevronUp size={20} className="sm:w-[18px] sm:h-[18px]" /> : <Filter size={20} className="sm:w-[18px] sm:h-[18px]" />}
                    </button>
                  </div>
                  {pickExistingShowFilters && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                      {[
                        { field: 'date', label: t('sharedbyme_sort_date'), defaultDir: 'desc' as SortDirection },
                        { field: 'name', label: t('sharedbyme_sort_name'), defaultDir: 'asc' as SortDirection },
                      ].map((opt) => {
                        const isActive = pickExistingSortField === opt.field;
                        const isAsc = isActive ? pickExistingSortDirection === 'asc' : opt.defaultDir === 'asc';
                        return (
                          <button
                            key={opt.field}
                            onClick={() => handlePickExistingSortToggle(opt.field as SortField, opt.defaultDir)}
                            className={`flex items-center gap-1.5 flex-shrink-0 px-4 py-2 text-xs font-medium rounded-xl whitespace-nowrap transition-all ${
                              isActive
                                ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 shadow-sm'
                                : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-100 dark:bg-neutral-800 dark:border-neutral-700 dark:text-gray-300 dark:hover:bg-neutral-700'
                            }`}
                          >
                            <span>{opt.label}</span>
                            {isActive && (isAsc ? <ArrowUp size={14} /> : <ArrowDown size={14} />)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                {getFilteredExistingFolders().length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <Folder size={40} className="text-gray-300 dark:text-neutral-600 mb-2" />
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('shared_private_empty')}</p>
                  </div>
                ) : (
                  getFilteredExistingFolders().map(folder => (
                    <button
                      key={folder.id}
                      onClick={() => handleSelectExistingFolder(folder)}
                      disabled={isCreatingFolder}
                      className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-xl transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Folder size={18} className="text-blue-500 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-gray-900 dark:text-white truncate">{folder.name}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{formatDate(folder.createdAt)}</p>
                      </div>
                    </button>
                  ))
                )}
              </>
            )}
          </>
        ) : (
          <div className="p-3 bg-gray-50 dark:bg-neutral-800 rounded-xl space-y-2.5">
            <div className="flex items-center gap-2 mb-1">
              <Folder size={16} className="text-blue-500 flex-shrink-0" />
              <span className="text-sm font-medium text-gray-900 dark:text-white truncate">{selectedExistingFolder?.name}</span>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-600 dark:text-gray-400">{t('storage_folder_name')}</label>
              <input
                type="text"
                value={editedFolderName}
                onChange={(e) => setEditedFolderName(e.target.value)}
                placeholder={t('storage_folder_name')}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 rounded-lg text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                autoFocus
                disabled={isCreatingFolder}
              />
            </div>
            {renderSharingSettings()}
            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={handleConfirmPickExisting}
                disabled={isCreatingFolder || !editedFolderName.trim()}
                className="flex-1 flex items-center justify-center gap-2 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors"
              >
                {isCreatingFolder && <Loader2 size={14} className="animate-spin" />}
                {isCreatingFolder ? t('shared_saving') : t('shared_create_folder')}
              </button>
              <button onClick={() => { setPickExistingSettings(false); setSelectedExistingFolder(null); setEditedFolderName(''); }} disabled={isCreatingFolder} className="flex-1 py-2 text-xs font-medium text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-neutral-700 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-lg transition-colors disabled:opacity-50">
                {t('cancel')}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (showPickFiles && !pickFileFolderId) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2 mb-3">
          <button onClick={() => setShowPickFiles(false)} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors -ml-2 sm:ml-0">
            <ArrowLeft size={20} className="sm:w-[18px] sm:h-[18px]" />
          </button>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{t('shared_pick_folder_for_files')}</h3>
        </div>
        {existingFolders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <Folder size={40} className="text-gray-300 dark:text-neutral-600 mb-2" />
            <p className="text-sm text-gray-500 dark:text-gray-400">{t('shared_private_empty')}</p>
          </div>
        ) : (
          existingFolders.map(folder => (
            <button
              key={folder.id}
              onClick={() => handlePickFolderForFiles(folder)}
              className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-xl transition-colors text-left"
            >
              <Folder size={18} className="text-blue-500 flex-shrink-0" />
              <span className="text-sm text-gray-900 dark:text-white truncate">{folder.name}</span>
            </button>
          ))
        )}
      </div>
    );
  }

  if (showPickFiles && pickFileFolderId) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2 mb-3">
          <button onClick={() => setPickFileFolderId(null)} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors -ml-2 sm:ml-0">
            <ArrowLeft size={20} className="sm:w-[18px] sm:h-[18px]" />
          </button>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{t('shared_select_files')}</h3>
        </div>
        {existingFiles.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <FileText size={40} className="text-gray-300 dark:text-neutral-600 mb-2" />
            <p className="text-sm text-gray-500 dark:text-gray-400">{t('storage_folder_empty')}</p>
          </div>
        ) : (
          existingFiles.map(file => {
            const isAdded = addedFileIds.has(file.id);
            const isUploading = uploadingFileIds.has(file.id);
            return (
              <button
                key={file.id}
                onClick={() => handleSelectExistingFile(file)}
                disabled={isAdded || isUploading}
                className={`w-full flex items-center gap-3 p-3 rounded-xl transition-colors text-left disabled:cursor-not-allowed ${
                  isAdded
                    ? 'bg-green-50 dark:bg-green-900/10 border border-green-200 dark:border-green-800'
                    : isUploading
                      ? 'bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800'
                      : 'hover:bg-gray-50 dark:hover:bg-neutral-800'
                }`}
              >
                {file.type === 'image' ? <Image size={18} className="text-green-500 flex-shrink-0" /> : <FileText size={18} className="text-blue-500 flex-shrink-0" />}
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900 dark:text-white truncate">{file.name}</p>
                  <p className="text-xs text-gray-500">{formatSize(file.size)}</p>
                </div>
                {isAdded ? (
                  <Check size={18} className="text-green-600 dark:text-green-400 flex-shrink-0" />
                ) : isUploading ? (
                  <Loader2 size={18} className="text-blue-500 animate-spin flex-shrink-0" />
                ) : (
                  <Plus size={18} className="text-blue-500 flex-shrink-0" />
                )}
              </button>
            );
          })
        )}
        <button
          onClick={() => { setShowPickFiles(false); setAddedFileIds(new Set()); setUploadingFileIds(new Set()); }}
          className="w-full py-2 text-sm text-blue-600 dark:text-blue-400 hover:underline"
        >
          {t('shared_done')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {!currentFolder ? (
        <>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <button onClick={onBack} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors -ml-2 sm:ml-0">
                <ArrowLeft size={20} className="sm:w-[18px] sm:h-[18px]" />
              </button>
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">{t('shared_by_me')}</h3>
            </div>
            <button
              onClick={() => setShowCreateFolder(true)}
              className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
            >
              <Plus size={20} className="sm:w-[18px] sm:h-[18px]" />
            </button>
          </div>

          {renderSearchAndFilter(t('shared_search_folders'))}

          {showCreateFolder && (
            <div className="p-3 bg-gray-50 dark:bg-neutral-800 rounded-xl space-y-2.5 mb-3">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={t('storage_folder_name')}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 rounded-lg text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                autoFocus
              />
              {renderSharingSettings()}
              <div className="flex items-center gap-2 pt-1">
                <button 
                  onClick={handleCreateFolder}
                  disabled={isCreatingFolder || !newFolderName.trim()}
                  className="flex-1 flex items-center justify-center gap-2 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors"
                >
                  {isCreatingFolder && <Loader2 size={14} className="animate-spin" />}
                  {t('shared_create_folder')}
                </button>
                <button onClick={handlePickExisting} className="flex-1 py-2 text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-700 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors">
                  {t('shared_from_existing')}
                </button>
                <button onClick={resetCreateForm} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-lg transition-colors">
                  <X size={18} />
                </button>
              </div>
            </div>
          )}

          {getFilteredFolders().length === 0 && !showCreateFolder && (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Folder size={40} className="text-gray-300 dark:text-neutral-600 mb-2" />
              <p className="text-sm text-gray-500 dark:text-gray-400">{t('shared_no_folders')}</p>
              <button onClick={() => setShowCreateFolder(true)} className="mt-2 text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1">
                <Plus size={14} /> {t('shared_create_first')}
              </button>
            </div>
          )}

          {getFilteredFolders().map(folder => (
            <div key={folder.id} className="relative group">
              <div
                onClick={() => handleOpenFolder(folder)}
                className="w-full flex items-center gap-2 sm:gap-3 p-2 sm:p-3 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-xl transition-colors text-left cursor-pointer"
              >
                <div className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0">
                  {processingId === folder.id ? (
                    <Loader2 size={20} className="text-teal-500 animate-spin" />
                  ) : (
                    <Folder size={20} className="text-teal-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{folder.name}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {folder.createdBy ? `${folder.createdBy} - ` : ''}{formatDate(folder.createdAt)}
                  </p>
                  {folder.teamOnly === 1 && <TeamGroupLine groupId={folder.teamGroup || 'global'} />}
                </div>
                <button
                  onClick={(e) => { 
                    e.stopPropagation(); 
                    setActiveMenu({ type: 'folder', item: folder }); 
                  }}
                  className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-700"
                >
                  <MoreVertical size={20} className="sm:w-[18px] sm:h-[18px]" />
                </button>
              </div>
            </div>
          ))}
        </>
      ) : (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`space-y-2 ${isDragging ? 'ring-2 ring-blue-400 ring-inset rounded-xl bg-blue-50/50 dark:bg-blue-900/10' : ''}`}
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button onClick={handleBackToFolders} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors -ml-2 sm:ml-0 flex-shrink-0">
                <ArrowLeft size={20} className="sm:w-[18px] sm:h-[18px]" />
              </button>
              <div className="min-w-0 overflow-hidden">
                <h3
                  className="text-sm font-bold text-gray-900 dark:text-white cursor-pointer leading-tight"
                  style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', wordBreak: 'break-word' }}
                  onClick={() => setShowFolderTitle(true)}
                >
                  {currentFolder.name}
                </h3>
                {currentFolder.createdBy && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate leading-tight mt-0.5">
                    {t('shared_by')} {currentFolder.createdBy}
                  </p>
                )}
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate leading-tight mt-0.5">
                  {formatDate(currentFolder.createdAt)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                onClick={handleDownloadAllFiles}
                disabled={downloadingFolder || folderFiles.length === 0}
                className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                title={t('shared_download_all_files')}
              >
                {downloadingFolder ? <Loader2 size={18} className="sm:w-[16px] sm:h-[16px] animate-spin" /> : <Download size={18} className="sm:w-[16px] sm:h-[16px]" />}
              </button>
              <button
                onClick={handlePickExistingFiles}
                className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                title={t('shared_add_existing_file')}
              >
                <Folder size={18} className="sm:w-[16px] sm:h-[16px]" />
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
              >
                <Upload size={18} className="sm:w-[16px] sm:h-[16px]" />
              </button>
            </div>
          </div>

          {renderSearchAndFilter(t('shared_search_files'))}

          {uploadProgress && (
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

          {syncing && (
            <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
              <Loader2 size={16} className="animate-spin text-blue-500" />
              <span className="text-xs text-blue-600 dark:text-blue-400">{t('shared_syncing')}</span>
            </div>
          )}

          {getFilteredFiles().length === 0 && !syncing && (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <FileText size={40} className="text-gray-300 dark:text-neutral-600 mb-2" />
              <p className="text-sm text-gray-500 dark:text-gray-400">{t('storage_folder_empty')}</p>
              <div className="mt-3 space-y-2">
                {!isNative && (
                  <p className="text-xs text-gray-400 dark:text-gray-500">{t('shared_drag_drop_hint')}</p>
                )}
                <div className="flex flex-wrap justify-center gap-3">
                  <button onClick={handlePickExistingFiles} className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1">
                    <Folder size={14} /> {t('shared_add_from_storage')}
                  </button>
                  <button onClick={() => fileInputRef.current?.click()} className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1">
                    <Upload size={14} /> {t('storage_upload_file')}
                  </button>
                </div>
              </div>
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
                <div className="flex items-center">
                    {onChatWithFile && (
                      <button
                        onClick={() => onChatWithFile(file as unknown as StorageFile)}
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
                    <Folder size={20} className="text-teal-500 flex-shrink-0" />
                  ) : (
                    <FileText size={20} className="text-blue-500 flex-shrink-0" />
                  )}
                  <h3 className="text-base font-semibold text-gray-900 dark:text-white truncate">
                    {activeMenu.item.name}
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
                      onClick={() => handleStartFolderRename(activeMenu.item as SharedFolder)}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                    >
                      <Pencil size={20} className="text-gray-500 dark:text-gray-400" />
                      <span className="font-medium">{t('storage_rename')}</span>
                    </button>
                    {(activeMenu.item as SharedFolder).teamOnly !== 1 && (
                    <button
                      onClick={() => {
                        setShowShareLink(formatShareLink((activeMenu.item as SharedFolder).sharePath, (activeMenu.item as SharedFolder).shareSecret));
                        setActiveMenu(null);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                    >
                      <Link size={20} className="text-gray-500 dark:text-gray-400" />
                      <span className="font-medium">{t('shared_show_key')}</span>
                    </button>
                    )}
                    <button
                      onClick={() => handleOpenPermissions(activeMenu.item as SharedFolder)}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                    >
                      <Shield size={20} className="text-gray-500 dark:text-gray-400" />
                      <span className="font-medium">{t('shared_permissions')}</span>
                    </button>
                    <button
                      onClick={() => handleDeleteFolder(activeMenu.item.id)}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    >
                      <Trash2 size={20} />
                      <span className="font-medium">{t('storage_delete')}</span>
                    </button>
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
                    <button
                      onClick={() => handleStartRename(activeMenu.item as SharedFile)}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                    >
                      <Pencil size={20} className="text-gray-500 dark:text-gray-400" />
                      <span className="font-medium">{t('sharedbyme_rename')}</span>
                    </button>
                    <button
                      onClick={() => handleDeleteFile(activeMenu.item.id)}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    >
                      <Trash2 size={20} /> 
                      <span className="font-medium">{t('storage_delete')}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </Portal>
      )}

      {renamingFolderId && (
        <Portal>
          <div className="fixed inset-0 z-[10060] flex items-center justify-center p-4 sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !renamingFolder && setRenamingFolderId(null)} />
            <div className="relative max-w-sm bg-white dark:bg-neutral-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-neutral-700">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                  {t('storage_rename_folder')}
                </h3>
                <button onClick={() => !renamingFolder && setRenamingFolderId(null)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-neutral-700 text-gray-400">
                  <X size={20} />
                </button>
              </div>
              <div className="px-5 py-4">
                <div className="flex items-center gap-3 px-4 py-3 bg-gray-50 dark:bg-neutral-700 rounded-xl focus-within:ring-2 focus-within:ring-blue-500 transition-all">
                  <Folder size={18} className="text-teal-500 flex-shrink-0" />
                  <input
                    type="text"
                    value={renameFolderValue}
                    onChange={(e) => setRenameFolderValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleConfirmFolderRename();
                      if (e.key === 'Escape') setRenamingFolderId(null);
                    }}
                    className="flex-1 bg-transparent border-none outline-none text-sm text-gray-900 dark:text-white placeholder:text-gray-400"
                    placeholder={t('storage_folder_name')}
                    autoFocus
                    disabled={renamingFolder}
                    onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
                  />
                  {renameFolderValue && !renamingFolder && (
                    <button onClick={() => setRenameFolderValue('')} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 p-1">
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
              <div className="flex gap-3 px-5 pb-5">
                <button
                  onClick={() => setRenamingFolderId(null)}
                  disabled={renamingFolder}
                  className="flex-1 py-3 rounded-xl text-sm font-medium bg-gray-100 dark:bg-neutral-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-neutral-600 transition-colors disabled:opacity-50"
                >
                  {t('cancel')}
                </button>
                <button
                  onClick={handleConfirmFolderRename}
                  disabled={!renameFolderValue.trim() || renamingFolder}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {renamingFolder && <Loader2 size={16} className="animate-spin" />}
                  {renamingFolder ? t('shared_saving') : t('save')}
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {showShareLink && (
        <Portal>
          <div className="fixed inset-0 bg-black/50 z-[10070] flex items-center justify-center p-4" onClick={(e) => { e.stopPropagation(); setShowShareLink(null); }}>
            <div className="bg-white dark:bg-neutral-800 rounded-2xl shadow-xl p-5 max-w-sm w-full animate-in fade-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
              <div className="flex items-center gap-2 mb-3">
                <Link size={20} className="text-teal-500" />
                <h4 className="text-sm font-bold text-gray-900 dark:text-white">{t('shared_share_key')}</h4>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{t('shared_share_key_desc')}</p>
              <div className="flex items-center gap-2 p-2.5 bg-gray-50 dark:bg-neutral-900 rounded-lg border border-gray-200 dark:border-neutral-700">
                <code className="flex-1 text-xs text-gray-800 dark:text-gray-200 break-all font-mono">{showShareLink}</code>
                <button
                  onClick={() => handleCopyShareKey(showShareLink)}
                  className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center flex-shrink-0 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                >
                  {copiedKey ? <Check size={18} className="sm:w-[16px] sm:h-[16px]" /> : <Copy size={18} className="sm:w-[16px] sm:h-[16px]" />}
                </button>
              </div>
              <button onClick={() => setShowShareLink(null)} className="w-full mt-3 py-2.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors">
                {t('shared_continue')}
              </button>
            </div>
          </div>
        </Portal>
      )}

      {permissionsFolder && (
        <Portal>
          <div className="fixed inset-0 z-[10060] flex items-center justify-center p-4 sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !savingPermissions && setPermissionsFolder(null)} />
            <div className="relative w-full max-w-sm bg-white dark:bg-neutral-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-neutral-700">
                <div className="flex items-center gap-2 overflow-hidden mr-4">
                  <Shield size={20} className="text-blue-500 flex-shrink-0" />
                  <h3 className="text-base font-semibold text-gray-900 dark:text-white truncate">
                    {t('shared_permissions')}
                  </h3>
                </div>
                <button onClick={() => !savingPermissions && setPermissionsFolder(null)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-neutral-700 text-gray-400 disabled:opacity-50" disabled={savingPermissions}>
                  <X size={20} />
                </button>
              </div>
              <div className="px-5 py-4 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-600 dark:text-gray-400">{t('shared_who_can_add')}</label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setPermCanAddFiles('only_me')}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2 text-xs rounded-lg border transition-colors ${permCanAddFiles === 'only_me' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400'}`}
                    >
                      <Lock size={14} /> {t('shared_only_me')}
                    </button>
                    <button
                      onClick={() => setPermCanAddFiles('everyone')}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2 text-xs rounded-lg border transition-colors ${permCanAddFiles === 'everyone' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400'}`}
                    >
                      <Users size={14} /> {t('shared_everyone_with_key')}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-600 dark:text-gray-400">{t('shared_who_can_delete')}</label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setPermCanDelete('only_me')}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2 text-xs rounded-lg border transition-colors ${permCanDelete === 'only_me' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400'}`}
                    >
                      <Lock size={14} /> {t('shared_only_me')}
                    </button>
                    <button
                      onClick={() => setPermCanDelete('everyone')}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2 text-xs rounded-lg border transition-colors ${permCanDelete === 'everyone' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-400'}`}
                    >
                      <Users size={14} /> {t('shared_everyone_with_key')}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <button
                    onClick={() => setPermTeamOnly(permTeamOnly === 1 ? 0 : 1)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg border transition-colors ${permTeamOnly === 1 ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-gray-700 dark:text-gray-300'}`}
                  >
                    <div className="flex items-center gap-2">
                      <Users size={16} />
                      <span className="text-sm font-medium">{t('sharedbyme_only_team_members')}</span>
                    </div>
                    <div className={`w-8 h-4 rounded-full flex items-center p-0.5 transition-colors ${permTeamOnly === 1 ? 'bg-blue-500' : 'bg-gray-300 dark:bg-gray-600'}`}>
                      <div className={`w-3 h-3 bg-white rounded-full shadow-sm transform transition-transform ${permTeamOnly === 1 ? 'translate-x-4' : 'translate-x-0'}`} />
                    </div>
                  </button>
                  {permTeamOnly === 1 && <TeamGroupPicker value={permTeamGroup} onChange={setPermTeamGroup} />}
                </div>
              </div>
              <div className="flex gap-3 px-5 pb-5">
                <button
                  onClick={() => setPermissionsFolder(null)}
                  disabled={savingPermissions}
                  className="flex-1 py-3 rounded-xl text-sm font-medium bg-gray-100 dark:bg-neutral-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-neutral-600 transition-colors disabled:opacity-50"
                >
                  {t('cancel')}
                </button>
                <button
                  onClick={handleSavePermissions}
                  disabled={savingPermissions}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {savingPermissions && <Loader2 size={16} className="animate-spin" />}
                  {savingPermissions ? t('shared_saving') : t('save')}
                </button>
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
                  <p className="text-sm font-medium text-gray-900 dark:text-white break-words whitespace-pre-wrap">{currentFolder.name}</p>
                </div>
                {currentFolder.createdBy && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">{t('shared_by')}</p>
                    <p className="text-sm text-gray-900 dark:text-white break-words whitespace-pre-wrap">{currentFolder.createdBy}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">{t('sharedbyme_sort_date')}</p>
                  <p className="text-sm text-gray-900 dark:text-white">{formatDate(currentFolder.createdAt)}</p>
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
        onChange={handleFileUpload}
        className="hidden"
      />
    </div>
  );
}
