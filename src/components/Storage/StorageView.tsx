import React, { useState, useEffect, useRef } from 'react';
import { FolderPlus, Folder, FileText, Image, Trash2, Pencil, Plus, ArrowLeft, Upload, MessageSquare, Check, MoreVertical, Eye, Share2, Users, Loader2, Search, Filter, ChevronUp, ArrowUp, ArrowDown, X, Download, CloudOff } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from '../../hooks/useTranslation';
import { Portal } from '../UI/Portal';
import {
  StorageFolder, StorageFile, getStorageData, createFolder, renameFolder,
  deleteFolder, addFile, renameFile, deleteFile, getFilesInFolder, getFileBlob
} from '../../utils/userStorage';
import { SortField, SortDirection, sortItems, filterBySearch } from '../../utils/sharedStorage';
import { saveBlob, downloadMultipleFiles } from '../../utils/documentDownload';
import { syncPrivateStorageFromCloud, isCloudSyncActive } from '../../utils/cloudSync';
import { FilePreviewOverlay } from './FilePreviewOverlay';
import { SharedByMe } from './SharedByMe';
import { SharedWithMe } from './SharedWithMe';
import { TeamStorage } from './TeamStorage';
import { useTeamShare } from '../../utils/teamShare';
import { CloudSyncOverlay } from '../UI/CloudSyncOverlay';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { SETUP_CONFIG } from '../../config/setup';

import { scheduleSyncToCloud, markDirty } from '../../utils/cloudSync';

const imageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif'];
const documentTypes = [
  'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel', 'text/plain', 'text/csv', 'application/json', 'text/markdown'
];

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const RATE_LIMIT_BYTES_PER_MINUTE = 100 * 1024 * 1024;

type SharedView = 'none' | 'shared_by_me' | 'shared_with_me' | 'team';

interface StorageViewProps {
  isOpen: boolean;
  onClose: () => void;
  onChatWithFile?: (file: StorageFile) => void;
  initialView?: 'team' | null;
}

export function StorageView({ isOpen, onClose, onChatWithFile, initialView }: StorageViewProps) {
  const { t } = useTranslation();
  const [folders, setFolders] = useState<StorageFolder[]>([]);
  const [currentFolder, setCurrentFolder] = useState<StorageFolder | null>(null);
  const [folderFiles, setFolderFiles] = useState<StorageFile[]>([]);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [processingId, setProcessingId] = useState<string | null>(null);
  
  const [showRenameOverlay, setShowRenameOverlay] = useState(false);
  const [renameType, setRenameType] = useState<'folder' | 'file'>('folder');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [activeMenu, setActiveMenu] = useState<{ type: 'folder', item: StorageFolder } | { type: 'file', item: StorageFile } | null>(null);
  const [previewFile, setPreviewFile] = useState<StorageFile | null>(null);
  const [sharedView, setSharedView] = useState<SharedView>('none');
  const teamStatus = useTeamShare();
  const [showCloudLogin, setShowCloudLogin] = useState(false);
  useEffect(() => { if (isOpen && initialView) setSharedView(initialView); }, [isOpen, initialView]);
  const [hasProKey, setHasProKey] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [showFilters, setShowFilters] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [cloudActive, setCloudActive] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);
  const [limitError, setLimitError] = useState<string | null>(null);
  const [downloadingFolder, setDownloadingFolder] = useState(false);
  const [showFolderTitle, setShowFolderTitle] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounter = useRef(0);
  const uploadedThisMinute = useRef(0);
  const minuteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isNative = Capacitor.isNativePlatform();

  useEffect(() => {
    if (isOpen) {
      loadData();
      checkProKey();
      syncFromCloud();
    }
  }, [isOpen]);

  const syncFromCloud = async () => {
    setSyncing(true);
    try {
      const changed = await syncPrivateStorageFromCloud();
      if (changed) await loadData();
    } catch {}
    setSyncing(false);
  };

  useEffect(() => {
    const handler = () => loadData();
    window.addEventListener('storageDataChanged', handler);
    return () => window.removeEventListener('storageDataChanged', handler);
  }, [currentFolder]);

  useEffect(() => {
    const limitHandler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail) setLimitError(detail);
    };
    window.addEventListener('storageLimitReached', limitHandler);
    return () => window.removeEventListener('storageLimitReached', limitHandler);
  }, []);

 const checkProKey = async () => {
    const key = await capacitorStorage.getItem('pro_key');
    const customKey = await capacitorStorage.getItem('custom_cloud_key');
    const setupKey = SETUP_CONFIG.cloudSync?.defaultKey;
    setHasProKey(!!(key || customKey || setupKey));
    
    const syncActive = await isCloudSyncActive();
    setCloudActive(syncActive);
  };

  const loadData = async () => {
    const data = await getStorageData();
    setFolders(data.folders);
    if (currentFolder) {
      const files = data.files.filter(f => f.folderId === currentFolder.id);
      setFolderFiles(files);
    }
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim() || creatingFolder) return;
    setCreatingFolder(true);
    try {
      await createFolder(newFolderName.trim());
      setNewFolderName('');
      setShowNewFolder(false);
      await loadData();
      markDirty('storage', 'all', 'upsert');
      scheduleSyncToCloud();
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    setActiveMenu(null);
    setProcessingId(folderId);
    await deleteFolder(folderId);
    await loadData();
    setProcessingId(null);
  };

  const handleRenameStart = (id: string, name: string, type: 'folder' | 'file') => {
    setEditingId(id);
    setEditingName(name);
    setRenameType(type);
    setShowRenameOverlay(true);
    setActiveMenu(null);
  };

  const handleRenameSave = async () => {
    if (!editingId || !editingName.trim() || renaming) return;
    setRenaming(true);
    try {
      if (renameType === 'folder') {
        await renameFolder(editingId, editingName.trim());
      } else {
        await renameFile(editingId, editingName.trim());
      }
      setShowRenameOverlay(false);
      setEditingId(null);
      setEditingName('');
      await loadData();

      markDirty('storage', 'all', 'upsert');
      scheduleSyncToCloud();
    } finally {
      setRenaming(false);
    }
  };

  const handleRenameCancel = () => {
    if (renaming) return;
    setShowRenameOverlay(false);
    setEditingId(null);
    setEditingName('');
  };

  const handleDeleteFile = async (fileId: string) => {
    setActiveMenu(null);
    setProcessingId(fileId);
    await deleteFile(fileId);
    await loadData();
    markDirty('storage', 'all', 'upsert');
    scheduleSyncToCloud();
    setProcessingId(null);
  };

  const handleDeleteLocalStorage = async () => {
    const data = await getStorageData();
    for (const folder of data.folders) {
      await deleteFolder(folder.id);
    }
    setShowDeleteConfirm(false);
    setCurrentFolder(null);
    setFolderFiles([]);
    await loadData();
  };

  const processFiles = async (fileList: File[]) => {
    if (!currentFolder) return;
    const validFiles = fileList.filter(file => {
      if (file.size > MAX_FILE_SIZE) return false;
      if (uploadedThisMinute.current + file.size > RATE_LIMIT_BYTES_PER_MINUTE) return false;
      const isImage = imageTypes.includes(file.type);
      const isDoc = documentTypes.includes(file.type) || file.type.startsWith('text/');
      return isImage || isDoc;
    });
    if (validFiles.length === 0) return;

    setUploadProgress({ current: 0, total: validFiles.length });

    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      setUploadProgress({ current: i + 1, total: validFiles.length });
      const isImage = imageTypes.includes(file.type);
      const buffer = await file.arrayBuffer();
      await addFile(
        currentFolder.id,
        { name: file.name, type: isImage ? 'image' : 'document', mimeType: file.type, size: file.size },
        buffer
      );
      uploadedThisMinute.current += file.size;
      if (!minuteTimer.current) {
        minuteTimer.current = setTimeout(() => {
          uploadedThisMinute.current = 0;
          minuteTimer.current = null;
        }, 60000);
      }
    }

    setUploadProgress(null);
    await loadData();

    markDirty('storage', 'all', 'upsert');
    scheduleSyncToCloud();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    await processFiles(Array.from(files));
    e.target.value = '';
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current++;
    if (dragCounter.current === 1) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current--;
    if (dragCounter.current === 0) setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounter.current = 0;
    if (isNative || !currentFolder) return;
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;
    await processFiles(files);
  };

  const handleOpenFolder = async (folder: StorageFolder) => {
    setCurrentFolder(folder);
    const files = await getFilesInFolder(folder.id);
    setFolderFiles(files);
  };

  const handleBackToFolders = () => {
    setCurrentFolder(null);
    setFolderFiles([]);
  };

  const handlePreview = (file: StorageFile) => {
    setPreviewFile(file);
    setActiveMenu(null);
  };

  const handleDownloadFile = async (file: StorageFile) => {
    const buffer = await getFileBlob(file.id);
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
        const buffer = await getFileBlob(file.id);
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

  if (!isOpen) return null;

  return (
    <Portal>
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[10005] flex items-center justify-center p-4" onClick={onClose}>
        <div
          className="bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl max-w-2xl max-h-[80vh] overflow-hidden border border-gray-100 dark:border-neutral-800 flex flex-col"
          onClick={(e) => e.stopPropagation()}
          onDragEnter={!isNative && currentFolder ? handleDragEnter : undefined}
          onDragLeave={!isNative && currentFolder ? handleDragLeave : undefined}
          onDragOver={!isNative && currentFolder ? handleDragOver : undefined}
          onDrop={!isNative && currentFolder ? handleDrop : undefined}
        >
          <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-neutral-800">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {currentFolder && sharedView === 'none' && (
                <button onClick={handleBackToFolders} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors -ml-2 sm:ml-0 flex-shrink-0">
                  <ArrowLeft size={20} />
                </button>
              )}
              <div className="min-w-0 overflow-hidden">
                <h2
                  className="text-lg font-bold text-gray-900 dark:text-white cursor-pointer leading-tight"
                  style={currentFolder && sharedView === 'none' ? { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', wordBreak: 'break-word' } : undefined}
                  onClick={() => currentFolder && sharedView === 'none' && setShowFolderTitle(true)}
                >
                  {sharedView !== 'none' ? (
                    t('shared_storage')
                  ) : currentFolder ? (
                    currentFolder.name
                  ) : (
                    <span className="flex items-center gap-2">
                      {t('storage_title')}
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wider bg-black text-white dark:bg-white dark:text-black uppercase shadow-sm">
                        BETA
                      </span>
                    </span>
                  )}
                </h2>
                {currentFolder && sharedView === 'none' && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate leading-tight mt-0.5">
                    {formatDate(currentFolder.createdAt)}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {currentFolder && sharedView === 'none' && (
                <>
                  <button
                    onClick={handleDownloadAllFiles}
                    disabled={downloadingFolder || folderFiles.length === 0}
                    className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    title={t('shared_download_all_files')}
                  >
                    {downloadingFolder ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                  >
                    <Upload size={20} />
                  </button>
                </>
              )}
              {!currentFolder && sharedView === 'none' && (
                <button
                  onClick={() => setShowNewFolder(true)}
                  className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                >
                  <FolderPlus size={20} />
                </button>
              )}
              <button onClick={onClose} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
                <X size={20} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-4 relative">
            {isDragging && currentFolder && !isNative && (
              <div className="absolute inset-0 flex items-center justify-center z-10 bg-blue-50/90 dark:bg-blue-900/20 rounded-xl border-2 border-dashed border-blue-400 m-2">
                <div className="text-center">
                  <Upload size={32} className="text-blue-500 mx-auto mb-2" />
                  <p className="text-blue-600 dark:text-blue-400 text-sm font-semibold">{t('storage_drop_files')}</p>
                </div>
              </div>
            )}

            {sharedView === 'shared_by_me' && <SharedByMe onBack={() => setSharedView('none')} onChatWithFile={onChatWithFile} />}
            {sharedView === 'shared_with_me' && <SharedWithMe onBack={() => setSharedView('none')} onChatWithFile={onChatWithFile} />}
            {sharedView === 'team' && <TeamStorage onBack={() => setSharedView('none')} onChatWithFile={onChatWithFile} />}
            {sharedView === 'none' && !currentFolder && (
              <div className="space-y-4">
                {hasProKey && !showNewFolder && (
                  <div className="mb-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Share2 size={14} className="text-teal-500" />
                      <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">{t('shared_storage')}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => setSharedView('shared_by_me')} className="flex-1 min-w-[160px] flex items-center justify-center gap-2 p-3 bg-teal-50 dark:bg-teal-900/10 hover:bg-teal-100 dark:hover:bg-teal-900/20 border border-teal-200 dark:border-teal-800 rounded-xl transition-colors">
                        <Upload size={16} className="text-teal-600 dark:text-teal-400 flex-shrink-0" />
                        <span className="text-sm font-medium text-teal-700 dark:text-teal-300 break-words text-center">{t('shared_by_me')}</span>
                      </button>
                      <button onClick={() => setSharedView('shared_with_me')} className="flex-1 min-w-[160px] flex items-center justify-center gap-2 p-3 bg-amber-50 dark:bg-amber-900/10 hover:bg-amber-100 dark:hover:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl transition-colors">
                        <Users size={16} className="text-amber-600 dark:text-amber-400 flex-shrink-0" />
                        <span className="text-sm font-medium text-amber-700 dark:text-amber-300 break-words text-center">{t('shared_with_me')}</span>
                      </button>
                      {teamStatus?.inTeam && (
                        <button onClick={() => setSharedView('team')} className="flex-1 min-w-[160px] flex items-center justify-center gap-2 p-3 bg-indigo-50 dark:bg-indigo-900/10 hover:bg-indigo-100 dark:hover:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-xl transition-colors">
                          <Users size={16} className="text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                          <span className="text-sm font-medium text-indigo-700 dark:text-indigo-300 break-words text-center">{t('team_title')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {!hasProKey && !showNewFolder && (
                  <div className="mb-4 p-3 bg-gradient-to-br from-indigo-50 via-white to-purple-50 dark:from-indigo-900/20 dark:via-neutral-900 dark:to-purple-900/20 border border-indigo-100 dark:border-indigo-800/30 rounded-xl flex items-start gap-3 shadow-sm">
                    <div className="p-2 bg-indigo-100 dark:bg-indigo-900/50 rounded-lg flex-shrink-0">
                      <CloudOff size={16} className="text-indigo-600 dark:text-indigo-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-sm font-semibold text-gray-900 dark:text-white">
                         {t('storageview_local_only')}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                        <span className="inline-block align-middle mr-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none bg-gradient-to-r from-amber-400 to-orange-500 text-white uppercase tracking-wider shadow-sm">
                          PRO
                        </span>
                        {t('storageview_upgrade_sync')}
                      </p>
                    </div>
                  </div>
                )}

                {hasProKey && !cloudActive && !showNewFolder && (
                  <div className="mb-4 p-3 bg-gray-50 dark:bg-neutral-800/50 border border-gray-200 dark:border-neutral-700/50 rounded-xl flex items-start gap-3">
                    <div className="p-1.5 bg-gray-200 dark:bg-neutral-700 rounded-lg flex-shrink-0">
                      <CloudOff size={16} className="text-gray-500 dark:text-gray-400" />
                    </div>
                    <div className="flex-1 min-w-0 pt-0.5">
                      <span className="block text-sm font-medium text-gray-900 dark:text-gray-200 mb-0.5">
                        {t('storageview_sync_inactive')}
                      </span>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {t('storageview_saved_locally')}
                      </p>
                      <button
                        onClick={() => setShowCloudLogin(true)}
                        className="mt-2 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                      >
                        {t('team_cloud_signin')}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 mb-2">
                  <Folder size={14} className="text-blue-500" />
                  <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">{t('storage_private')}</span>
                </div>

                {renderSearchAndFilter(t('shared_search_folders'))}

                {syncing && (
                  <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg mb-2">
                    <Loader2 size={14} className="animate-spin text-blue-500" />
                    <span className="text-xs text-blue-600 dark:text-blue-400">{t('shared_syncing')}</span>
                  </div>
                )}

                {showNewFolder && (
                  <div className="flex flex-col sm:flex-row gap-2 p-3 bg-gray-50 dark:bg-neutral-800 rounded-xl mb-3">
                    <div className="flex items-center gap-2 flex-1">
                      <Folder size={18} className="text-blue-500 flex-shrink-0" />
                      <input
                        type="text"
                        value={newFolderName}
                        onChange={(e) => setNewFolderName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') handleCreateFolder(); if (e.key === 'Escape') setShowNewFolder(false); }}
                        placeholder={t('storage_folder_name')}
                        className="flex-1 bg-transparent border-none outline-none text-sm text-gray-900 dark:text-white"
                        autoFocus
                        disabled={creatingFolder}
                      />
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button onClick={handleCreateFolder} disabled={creatingFolder || !newFolderName.trim()} className="flex-1 sm:flex-none w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                        {creatingFolder ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                      </button>
                      <button onClick={() => setShowNewFolder(false)} disabled={creatingFolder} className="flex-1 sm:flex-none w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-700 rounded-lg transition-colors disabled:opacity-50"><X size={18} /></button>
                    </div>
                  </div>
                )}

                {getFilteredFolders().length === 0 && !showNewFolder && (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <Folder size={48} className="text-gray-300 dark:text-neutral-600 mb-3" />
                    <p className="text-gray-500 dark:text-gray-400 text-sm">{t('storage_empty')}</p>
                    <button onClick={() => setShowNewFolder(true)} className="mt-3 text-sm text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1">
                      <Plus size={14} /> {t('storage_create_folder')}
                    </button>
                  </div>
                )}

                {getFilteredFolders().map((folder) => (
                  <div key={folder.id} className="relative group">
                    <div
                      onClick={() => handleOpenFolder(folder)}
                      className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-xl transition-colors cursor-pointer"
                    >
                      {processingId === folder.id ? (
                        <Loader2 size={20} className="text-blue-500 animate-spin" />
                      ) : (
                        <Folder size={20} className="text-blue-500" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{folder.name}</p>
                        <p className="text-xs text-gray-500">{formatDate(folder.createdAt)}</p>
                      </div>
                      <button
                        onClick={(e) => { e.stopPropagation(); setActiveMenu({ type: 'folder', item: folder }); }}
                        className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-700"
                      >
                        <MoreVertical size={18} />
                      </button>
                    </div>
                  </div>
                ))}

                {!hasProKey && !cloudActive && folders.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-gray-100 dark:border-neutral-800">
                    <button
                      onClick={() => setShowDeleteConfirm(true)}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/10 hover:bg-red-100 dark:hover:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-xl transition-colors"
                    >
                      <Trash2 size={16} />
                      {t('storage_delete_local')}
                    </button>
                  </div>
                )}
              </div>
            )}

            {sharedView === 'none' && currentFolder && (
              <div className="space-y-2">
                {uploadProgress && (
                  <div className="flex items-center gap-3 px-3 py-2.5 bg-blue-50 dark:bg-blue-900/20 rounded-xl mb-2 animate-in fade-in duration-200">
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

                {renderSearchAndFilter(t('shared_search_files'))}

                {!isNative && (
                  <p className="text-xs text-gray-400 dark:text-gray-500 text-center pb-1">{t('storage_drag_drop_hint')}</p>
                )}

                {getFilteredFiles().length === 0 && (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <FileText size={48} className="text-gray-300 dark:text-neutral-600 mb-3" />
                    <p className="text-gray-500 dark:text-gray-400 text-sm">{t('storage_folder_empty')}</p>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-3 text-sm text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                    >
                      <Upload size={14} /> {t('storage_upload_file')}
                    </button>
                  </div>
                )}

                {getFilteredFiles().map((file) => (
                  <div key={file.id} className="relative group">
                    <div className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-neutral-800 rounded-xl transition-colors">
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
                        <p className="text-xs text-gray-500 dark:text-gray-400">{formatSize(file.size)} - {formatDate(file.createdAt)}</p>
                      </div>
                      <div className="flex items-center">
                        {onChatWithFile && (
                          <button onClick={() => onChatWithFile(file)} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-green-600 rounded-lg hover:bg-green-50 dark:hover:bg-green-900/20"><MessageSquare size={18} /></button>
                        )}
                        <button onClick={(e) => { e.stopPropagation(); setActiveMenu({ type: 'file', item: file }); }} className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-700"><MoreVertical size={18} /></button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {activeMenu && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
              <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setActiveMenu(null)} />
              <div className="relative max-w-sm bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
                  <h3 className="text-base font-semibold text-gray-900 dark:text-white truncate">{activeMenu.item.name}</h3>
                  <button onClick={() => setActiveMenu(null)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-700"><X size={20} /></button>
                </div>
                <div className="p-2 space-y-1">
                  {activeMenu.type === 'folder' ? (
                    <>
                      <button
                        onClick={() => handleRenameStart(activeMenu.item.id, activeMenu.item.name, 'folder')}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm hover:bg-gray-50 dark:hover:bg-gray-700/50"
                      >
                        <Pencil size={18} /> {t('storage_rename')}
                      </button>
                      <button
                        onClick={() => handleDeleteFolder(activeMenu.item.id)}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                      >
                        <Trash2 size={18} /> {t('storage_delete')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => { handlePreview(activeMenu.item as StorageFile); setActiveMenu(null); }}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm hover:bg-gray-50 dark:hover:bg-gray-700/50"
                      >
                        <Eye size={18} /> {t('sharedbyme_preview')}
                      </button>
                      <button
                        onClick={() => { handleDownloadFile(activeMenu.item as StorageFile); setActiveMenu(null); }}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm hover:bg-gray-50 dark:hover:bg-gray-700/50"
                      >
                        <Download size={18} /> {t('sharedbyme_download')}
                      </button>
                      <button
                        onClick={() => handleRenameStart(activeMenu.item.id, activeMenu.item.name, 'file')}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm hover:bg-gray-50 dark:hover:bg-gray-700/50"
                      >
                        <Pencil size={18} /> {t('storage_rename')}
                      </button>
                      <button
                        onClick={() => handleDeleteFile(activeMenu.item.id)}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                      >
                        <Trash2 size={18} /> {t('storage_delete')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {showRenameOverlay && (
  <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6">
    <div
      className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      onClick={handleRenameCancel}
    />
    <div className="relative max-w-sm bg-white dark:bg-neutral-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-neutral-700">
                  <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                    {renameType === 'folder' ? t('storage_rename_folder') : t('storage_rename_file')}
                  </h3>
                  <button
                    onClick={handleRenameCancel}
                    className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-neutral-700 text-gray-400"
                    aria-label="Cancel"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="px-5 py-4">
                  <div className="flex items-center gap-3 px-4 py-3 bg-gray-50 dark:bg-neutral-700 rounded-xl focus-within:ring-2 focus-within:ring-blue-500 transition-all">
                    {renameType === 'folder'
                      ? <Folder size={18} className="text-blue-500 flex-shrink-0" />
                      : <FileText size={18} className="text-blue-500 flex-shrink-0" />
                    }
                    <input
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRenameSave();
                        if (e.key === 'Escape') handleRenameCancel();
                      }}
                      className="flex-1 bg-transparent border-none outline-none text-sm text-gray-900 dark:text-white placeholder:text-gray-400"
                      placeholder={renameType === 'folder' ? t('storage_folder_name') : t('storage_file_name')}
                      autoFocus
                      onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
                    />
                    {editingName && (
                      <button
                        onClick={() => setEditingName('')}
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 p-1"
                        aria-label="Clear"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex gap-3 px-5 pb-5">
                  <button
                    onClick={handleRenameCancel}
                    disabled={renaming}
                    className="flex-1 py-3 rounded-xl text-sm font-medium bg-gray-100 dark:bg-neutral-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-neutral-600 transition-colors disabled:opacity-50"
                  >
                    {t('cancel') ?? 'Cancel'}
                  </button>
                  <button
                    onClick={handleRenameSave}
                    disabled={!editingName.trim() || renaming}
                    className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    {renaming && <Loader2 size={16} className="animate-spin" />}
                    {renaming ? (t('shared_saving') ?? 'Saving...') : (t('save') ?? 'Save')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {showDeleteConfirm && (
            <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6">
              <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowDeleteConfirm(false)} />
              <div className="relative w-full max-w-sm bg-white dark:bg-neutral-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-neutral-700">
                  <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                    {t('storage_delete_local')}
                  </h3>
                  <button onClick={() => setShowDeleteConfirm(false)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-neutral-700 text-gray-400">
                    <X size={20} />
                  </button>
                </div>
                <div className="px-5 py-4">
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {t('storage_delete_local_desc')}
                  </p>
                </div>
                <div className="flex gap-3 px-5 pb-5">
                  <button
                    onClick={() => setShowDeleteConfirm(false)}
                    className="flex-1 py-3 rounded-xl text-sm font-medium bg-gray-100 dark:bg-neutral-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-neutral-600 transition-colors"
                  >
                    {t('cancel') ?? 'Cancel'}
                  </button>
                  <button
                    onClick={handleDeleteLocalStorage}
                    className="flex-1 py-3 rounded-xl text-sm font-medium bg-red-600 text-white hover:bg-red-700 transition-colors"
                  >
                    {t('storage_delete_confirm')}
                  </button>
                </div>
              </div>
            </div>
          )}

         {previewFile && (
            <FilePreviewOverlay file={previewFile} onClose={() => setPreviewFile(null)} />
          )}

          {showFolderTitle && currentFolder && (
            <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" onClick={() => setShowFolderTitle(false)}>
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
          )}

         <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileUpload} />
        </div>

        {limitError && (
          <div className="fixed inset-0 z-[10020] flex items-center justify-center p-4 sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setLimitError(null)} />
            <div className="relative w-full max-w-sm bg-white dark:bg-neutral-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-neutral-700">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                 {limitError === 'private_storage_limit_reached' ? t('storageview_private_limit_title') : limitError === 'shared_storage_limit_reached' ? t('storageview_shared_limit_title') : t('storageview_cloud_limit_title')}
                </h3>
                <button onClick={() => setLimitError(null)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-neutral-700 text-gray-400">
                  <X size={20} />
                </button>
              </div>
              <div className="px-5 py-4 text-sm text-gray-600 dark:text-gray-400 space-y-2">
                {limitError === 'private_storage_limit_reached' && (
                  <p>{t('storageview_private_limit_desc')}</p>
                )}
               {limitError === 'shared_storage_limit_reached' && (
                  <p>{t('storageview_shared_limit_desc')}</p>
                )}
               {limitError !== 'private_storage_limit_reached' && limitError !== 'shared_storage_limit_reached' && (
                  <p>{t('storageview_cloud_limit_desc')}</p>
                )}
              </div>
              <div className="px-5 pb-5">
                <button onClick={() => setLimitError(null)} className="w-full py-3 rounded-xl text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors">
                  {t('understood')}
                </button>
              </div>
            </div>
          </div>
        )}
        {showCloudLogin && (
          <Portal>
            <CloudSyncOverlay onClose={() => setShowCloudLogin(false)} onActivated={() => setCloudActive(true)} />
          </Portal>
        )}
      </div>
    </Portal>
  );
}