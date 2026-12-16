import React, { useState } from 'react';
import { Clock, MapPin, X, Check } from 'lucide-react';
import { REGIONS } from './regions';
import { useTranslation } from '../../hooks/useTranslation';

export type TimeFilter = '' | 'day' | 'week' | 'month' | 'year';

interface SearchFiltersProps {
  timeFilter: TimeFilter;
  onTimeFilterChange: (filter: TimeFilter) => void;
  selectedRegion: string;
  onRegionChange: (regionCode: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export function SearchFilters({
  timeFilter,
  onTimeFilterChange,
  selectedRegion,
  onRegionChange,
  isOpen,
  onClose,
}: SearchFiltersProps) {
  const { t } = useTranslation();
  const [regionSearch, setRegionSearch] = useState('');

  const timeOptions: { value: TimeFilter; labelKey: string }[] = [
    { value: '', labelKey: 'filter_anytime' },
    { value: 'day', labelKey: 'filter_24h' },
    { value: 'week', labelKey: 'filter_week' },
    { value: 'month', labelKey: 'filter_month' },
    { value: 'year', labelKey: 'filter_year' },
  ];

  const filteredRegions = regionSearch
    ? REGIONS.filter((r) =>
        t(r.labelKey).toLowerCase().includes(regionSearch.toLowerCase()) ||
        r.code.toLowerCase().includes(regionSearch.toLowerCase())
      )
    : REGIONS;

  const selectedRegionObj = REGIONS.find((r) => r.code === selectedRegion);
  const hasActiveFilters = timeFilter !== '' || selectedRegion !== '';

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center sm:justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative sm:max-w-md bg-white dark:bg-gray-800 rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[85vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom sm:animate-none">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">
            {t('search_filter_title')}
          </h3>
          <div className="flex items-center gap-3">
            {hasActiveFilters && (
              <button
                onClick={() => { onTimeFilterChange(''); onRegionChange(''); }}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {t('filter_reset')}
              </button>
            )}
            <button
              onClick={onClose}
              className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Clock size={15} className="text-gray-500 dark:text-gray-400" />
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                {t('filter_time_label')}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {timeOptions.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => onTimeFilterChange(opt.value)}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                    timeFilter === opt.value
                      ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-sm'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                  }`}
                >
                  {t(opt.labelKey)}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-gray-100 dark:border-gray-700 pt-5">
            <div className="flex items-center gap-2 mb-3">
              <MapPin size={15} className="text-gray-500 dark:text-gray-400" />
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                {t('filter_region_label')}
              </span>
            </div>

            {selectedRegionObj && (
              <div className="flex items-center gap-2.5 mb-3 px-3.5 py-2.5 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-800/30">
                <span className="text-lg">{selectedRegionObj.flag}</span>
                <span className="text-sm font-medium text-blue-700 dark:text-blue-300 flex-1">{t(selectedRegionObj.labelKey)}</span>
                <button
                  onClick={() => onRegionChange('')}
                  className="p-1 text-blue-600 dark:text-blue-400 hover:text-blue-800 rounded-full hover:bg-blue-100 dark:hover:bg-blue-800/30 transition-colors flex-shrink-0"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            <input
              type="text"
              value={regionSearch}
              onChange={(e) => setRegionSearch(e.target.value)}
              placeholder={t('filter_region_search')}
              className="w-full px-4 py-2.5 text-sm bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 outline-none focus:border-gray-400 dark:focus:border-gray-500 transition-colors mb-3"
            />

            <div className="max-h-52 overflow-y-auto space-y-0.5 -mx-1">
              <button
                onClick={() => { onRegionChange(''); setRegionSearch(''); }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors ${
                  selectedRegion === ''
                    ? 'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white font-medium'
                    : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                }`}
              >
                <span className="text-lg">🌐</span>
                <span className="flex-1 text-left">{t('filter_region_default')}</span>
                {selectedRegion === '' && <Check size={15} className="text-gray-900 dark:text-white" />}
              </button>
              {filteredRegions.map((region) => (
                <button
                  key={region.code}
                  onClick={() => { onRegionChange(region.code); setRegionSearch(''); }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors ${
                    selectedRegion === region.code
                      ? 'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white font-medium'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                  }`}
                >
                  <span className="text-lg">{region.flag}</span>
                  <span className="flex-1 text-left">{t(region.labelKey)}</span>
                  {selectedRegion === region.code && <Check size={15} className="text-gray-900 dark:text-white" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
} 