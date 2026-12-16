import React from 'react';
import { Search, ArrowUpDown } from 'lucide-react';
import { SortField, SortDirection } from '../../utils/sharedStorage';
import { useTranslation } from '../../hooks/useTranslation';

interface StorageFiltersProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  sortField: SortField;
  sortDirection: SortDirection;
  onSortChange: (field: SortField, direction: SortDirection) => void;
  placeholder?: string;
}

export function StorageFilters({ searchQuery, onSearchChange, sortField, sortDirection, onSortChange, placeholder }: StorageFiltersProps) {
  const { t } = useTranslation();
  const handleSortClick = () => {
    const fields: SortField[] = ['name', 'date', 'size'];
    const currentIndex = fields.indexOf(sortField);
    if (sortDirection === 'asc') {
      onSortChange(sortField, 'desc');
    } else {
      const nextField = fields[(currentIndex + 1) % fields.length];
      onSortChange(nextField, 'asc');
    }
  };

  const getSortLabel = () => {
    if (sortField === 'date') return sortDirection === 'asc' ? t('storagefilter_sort_date_asc') : t('storagefilter_sort_date_desc');
    if (sortField === 'size') return sortDirection === 'asc' ? t('storagefilter_sort_size_asc') : t('storagefilter_sort_size_desc');
    return sortDirection === 'asc' ? t('storagefilter_sort_name_asc') : t('storagefilter_sort_name_desc');
  };

  return (
    <div className="flex items-center gap-2 px-1 pb-3">
      <div className="flex-1 relative">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
         placeholder={placeholder || t('storagefilter_search')}
          className="w-full pl-8 pr-3 py-1.5 text-xs bg-gray-50 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 rounded-lg text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>
      <button
        onClick={handleSortClick}
        className="flex items-center gap-1 px-2.5 py-1.5 text-xs text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
      >
        <ArrowUpDown size={12} />
        {getSortLabel()}
      </button>
    </div>
  );
}
