import { useState } from 'react';
import { Filter, ChevronUp, ArrowUp, ArrowDown } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

export type ExpertSortField = 'date' | 'name';
export type ExpertSortDir = 'asc' | 'desc';

const DEFAULT_DIR: Record<ExpertSortField, ExpertSortDir> = { date: 'desc', name: 'asc' };

export function useExpertSort(initialField: ExpertSortField) {
  const [field, setField] = useState<ExpertSortField>(initialField);
  const [dir, setDir] = useState<ExpertSortDir>(DEFAULT_DIR[initialField]);
  const toggle = (f: ExpertSortField) => {
    if (f === field) setDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else { setField(f); setDir(DEFAULT_DIR[f]); }
  };
  const reset = () => { setField(initialField); setDir(DEFAULT_DIR[initialField]); };
  const changed = field !== initialField || dir !== DEFAULT_DIR[initialField];
  return { field, dir, toggle, reset, changed };
}

export function compareExperts<T>(field: ExpertSortField, dir: ExpertSortDir, get: (x: T) => { name: string; time: number }) {
  const sign = dir === 'asc' ? 1 : -1;
  return (a: T, b: T) => {
    const x = get(a), y = get(b);
    const c = field === 'name'
      ? x.name.localeCompare(y.name, undefined, { sensitivity: 'base', numeric: true })
      : (x.time - y.time) || x.name.localeCompare(y.name, undefined, { sensitivity: 'base' });
    return c * sign;
  };
}

type Sort = ReturnType<typeof useExpertSort>;

export function ExpertFilterButton({ open, onToggle, active }: { open: boolean; onToggle: () => void; active: boolean }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className={`relative w-10 h-10 flex items-center justify-center flex-shrink-0 rounded-lg border transition-colors ${
        open
          ? 'bg-blue-100 text-blue-600 border-blue-200 dark:bg-blue-900/40 dark:text-blue-400 dark:border-blue-800'
          : 'bg-white text-gray-500 border-gray-300 hover:bg-gray-50 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-600'
      }`}
    >
      {open ? <ChevronUp size={18} /> : <Filter size={18} />}
      {active && !open && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-600" />}
    </button>
  );
}

const chip = (on: boolean) =>
  `flex items-center gap-1.5 flex-shrink-0 px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-all ${
    on
      ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 shadow-sm'
      : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200 dark:bg-neutral-800 dark:border-neutral-700 dark:text-gray-300 dark:hover:bg-neutral-700'
  }`;

export type OwnerFilter = 'all' | 'mine' | 'others';

export function ExpertSortChips({ sort, owner, onOwner }: { sort: Sort; owner?: OwnerFilter; onOwner?: (v: OwnerFilter) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
      {([['date', t('sharedbyme_sort_date')], ['name', t('sharedbyme_sort_name')]] as [ExpertSortField, string][]).map(([f, label]) => {
        const on = sort.field === f;
        return (
          <button key={f} type="button" onClick={() => sort.toggle(f)} className={chip(on)}>
            <span>{label}</span>
            {on && (sort.dir === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} />)}
          </button>
        );
      })}
      {owner && onOwner && (
        <>
          <span className="w-px h-5 bg-gray-200 dark:bg-gray-600 flex-shrink-0" />
          {([['all', t('shared_filter_all')], ['mine', t('team_experts_by_you')], ['others', t('shared_filter_others')]] as [OwnerFilter, string][]).map(([v, label]) => (
            <button key={v} type="button" onClick={() => onOwner(v)} className={chip(owner === v)}>{label}</button>
          ))}
        </>
      )}
    </div>
  );
}
