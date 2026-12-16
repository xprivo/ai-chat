import { Search, ArrowDownAZ, ArrowUpAZ } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

export type NameSort = null | 'asc' | 'desc';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function matchesQuery(query: string, ...fields: (string | undefined | null)[]): boolean {
  const q = norm(query.trim());
  if (!q) return true;
  return fields.some(f => !!f && norm(f).includes(q));
}

export function sortByName<T>(items: T[], sort: NameSort, name: (x: T) => string): T[] {
  if (!sort) return items;
  const sign = sort === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => sign * name(a).localeCompare(name(b), undefined, { sensitivity: 'base', numeric: true }));
}

const nextSort = (s: NameSort): NameSort => (s === null ? 'asc' : s === 'asc' ? 'desc' : null);

interface Props {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  sort?: NameSort;
  onSort?: (s: NameSort) => void;
  autoFocus?: boolean;
}

export function ListSearchBar({ value, onChange, placeholder, sort = null, onSort, autoFocus }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex gap-2">
      <div className="relative flex-1 min-w-0">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
        <input
          type="text"
          value={value}
          autoFocus={autoFocus}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full pl-9 pr-3 py-2 text-sm bg-gray-50 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 rounded-lg text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>
      {onSort && (
        <button
          type="button"
          onClick={() => onSort(nextSort(sort))}
          title={t('team_sort_name_label')}
          aria-label={t('team_sort_name_label')}
          className={`w-9 h-9 flex items-center justify-center flex-shrink-0 rounded-lg border transition-colors ${
            sort ? 'bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900 dark:border-white'
                 : 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100 dark:bg-neutral-800 dark:text-gray-400 dark:border-neutral-700 dark:hover:bg-neutral-700'
          }`}
        >
          {sort === 'desc' ? <ArrowUpAZ size={16} /> : <ArrowDownAZ size={16} />}
        </button>
      )}
    </div>
  );
}
