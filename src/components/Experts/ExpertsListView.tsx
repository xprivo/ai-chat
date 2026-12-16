import React, { useState } from 'react';
import { X, MessageCircle, Plus, Search, SkipForward, Trash2, Check, Users } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { Expert } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';
import { useExpertSort, compareExperts, ExpertFilterButton, ExpertSortChips } from './ExpertSort';

interface ExpertsListViewProps {
  isOpen: boolean;
  onClose: () => void;
  experts: Expert[];
  onChatWithExpert: (expertId: string) => void;
  onEditExpert: (expert: Expert) => void;
  onCreateExpert: () => void;
  onDeleteExperts?: (expertIds: string[]) => void;
  showContinueWithoutExpert?: boolean;
  onOpenTeamExperts?: () => void;
}

export function ExpertsListView({
  isOpen,
  onClose,
  experts,
  onChatWithExpert,
  onEditExpert,
  onCreateExpert,
  onDeleteExperts,
  showContinueWithoutExpert = false,
  onOpenTeamExperts
}: ExpertsListViewProps) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteMode, setDeleteMode] = useState(false);
  const [selectedForDelete, setSelectedForDelete] = useState<Set<string>>(new Set());
  const [showFilters, setShowFilters] = useState(false);
  const sort = useExpertSort('date');
  const showDeleteBtn = !!onDeleteExperts && experts.length > 0;

  if (!isOpen) return null;

  const getIconComponent = (iconName: string) => {
    const IconComponent = (LucideIcons as any)[iconName];
    return IconComponent || LucideIcons.Brain;
  };

  const filteredExperts = experts
    .filter(expert =>
      expert.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      expert.description.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort(compareExperts<Expert>(sort.field, sort.dir, x => ({ name: x.name, time: new Date(x.createdAt).getTime() || 0 })));

  const toggleDeleteSelection = (id: string) => {
    setSelectedForDelete(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirmDelete = () => {
    if (onDeleteExperts && selectedForDelete.size > 0) {
      onDeleteExperts(Array.from(selectedForDelete));
    }
    setSelectedForDelete(new Set());
    setDeleteMode(false);
  };

  const handleCancelDelete = () => {
    setSelectedForDelete(new Set());
    setDeleteMode(false);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-[1000px] max-w-full sm:max-w-xl md:max-w-2xl lg:max-w-4xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 p-4 border-b border-gray-200 dark:border-gray-700">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white break-words">
              {t('experts')}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full flex-shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-4 border-b border-gray-200 dark:border-gray-700 space-y-4">
          {showContinueWithoutExpert && (
            <button
              onClick={onClose}
              className="flex-1 w-full flex items-center justify-center gap-2
                bg-black text-white
                dark:bg-gray-200 dark:text-black
                hover:bg-gray-800
                dark:hover:bg-gray-300
                font-medium py-3 px-6 rounded-lg
                transition-colors duration-200
                focus:outline-none focus:ring-2 focus:ring-offset-2
                focus:ring-blue-500 focus:ring-offset-white
                dark:focus:ring-blue-500 dark:focus:ring-offset-gray-900"
            >
              {t('continueNoExpert')}
              <SkipForward className="w-5 h-5" />
            </button>
          )}
          
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex gap-2 flex-1 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('searchExperts')}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <ExpertFilterButton open={showFilters} onToggle={() => setShowFilters(v => !v)} active={sort.changed} />
            </div>
            
            <div className="grid grid-cols-2 sm:flex sm:flex-row sm:flex-wrap gap-2">
              {!deleteMode ? (
                <>
                  <button
                    onClick={onCreateExpert}
                    className="col-span-2 flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors sm:flex-none shadow-sm"
                  >
                    <Plus size={18} className="flex-shrink-0" />
                    <span className="font-medium whitespace-nowrap">{t('addNewExpert')}</span>
                  </button>
                  {onOpenTeamExperts && (
                    <button
                      onClick={onOpenTeamExperts}
                      className={`${showDeleteBtn ? '' : 'col-span-2 '}flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 text-sm sm:text-base text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/50 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors sm:flex-none`}
                    >
                      <Users size={16} className="flex-shrink-0" />
                      <span className="font-medium leading-tight">{t('team_experts_title')}</span>
                    </button>
                  )}
                  {showDeleteBtn && (
                    <button
                      onClick={() => setDeleteMode(true)}
                      className={`${onOpenTeamExperts ? '' : 'col-span-2 '}flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 text-sm sm:text-base text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/50 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/20 transition-colors sm:flex-none`}
                    >
                      <Trash2 size={16} className="flex-shrink-0" />
                      <span className="font-medium leading-tight">{t('storage_delete')}</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    onClick={handleConfirmDelete}
                    disabled={selectedForDelete.size === 0}
                    className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors sm:flex-none shadow-sm"
                  >
                    <Trash2 size={18} className="flex-shrink-0" />
                    <span className="font-medium leading-tight">{t('expert_delete_now')} {selectedForDelete.size > 0 ? `(${selectedForDelete.size})` : ''}</span>
                  </button>
                  <button
                    onClick={handleCancelDelete}
                    className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors sm:flex-none"
                  >
                    <span className="font-medium">{t('cancel')}</span>
                  </button>
                </>
              )}
            </div>
          </div>
          {showFilters && <ExpertSortChips sort={sort} />}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="space-y-3">
            {filteredExperts.map((expert) => {
              const IconComponent = getIconComponent(expert.icon);
              const isSelectedForDel = selectedForDelete.has(expert.id);

              return (
                <div
                  key={expert.id}
                  onClick={deleteMode ? () => toggleDeleteSelection(expert.id) : undefined}
                  className={`flex flex-col items-start sm:flex-row sm:items-center gap-4 p-4 rounded-lg border transition-colors ${
                    deleteMode && isSelectedForDel
                      ? 'border-red-400 bg-red-50 dark:bg-red-900/20 dark:border-red-700'
                      : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                  } ${deleteMode ? 'cursor-pointer' : ''}`}
                >
                  <div
                    onClick={!deleteMode ? () => onEditExpert(expert) : undefined}
                    className={`flex items-center gap-4 flex-1 ${!deleteMode ? 'cursor-pointer' : ''} w-full`}
                  >
                    {deleteMode ? (
                      <div className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center border-2 transition-colors ${
                        isSelectedForDel
                          ? 'bg-red-600 border-red-600'
                          : 'bg-gray-100 dark:bg-gray-700 border-gray-300 dark:border-gray-600'
                      }`}>
                        {isSelectedForDel ? (
                          <Check size={20} className="text-white" />
                        ) : (
                          <IconComponent size={24} className="text-gray-400 dark:text-gray-500" />
                        )}
                      </div>
                    ) : (
                      <div className="flex-shrink-0 w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center">
                        <IconComponent size={24} className="text-blue-600 dark:text-blue-400" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                        {expert.name}
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">
                        {expert.description}
                      </p>
                    </div>
                  </div>
                  {!deleteMode && (
                    <button
                      onClick={() => onChatWithExpert(expert.id)}
                      className="w-fit sm:w-auto flex-shrink-0 flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      <MessageCircle size={16} />
                      <span className="text-sm">{t('expert_chat')}</span>
                    </button>
                  )}
                </div>
              );
            })}
            {filteredExperts.length === 0 && experts.length > 0 && (
              <p className="text-center text-gray-500 dark:text-gray-400 py-8">
               {t('no_experts_found')}
              </p>
            )}
            {experts.length === 0 && (
              <p className="text-center text-gray-500 dark:text-gray-400 py-8">
               {t('no_experts_available')}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}