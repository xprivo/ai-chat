import React, { useState } from 'react';
import { Plus, Trash2, Clock, Moon } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

const DAYS = [
  { key: 'monday',    label: 'Monday' },
  { key: 'tuesday',   label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday',  label: 'Thursday' },
  { key: 'friday',    label: 'Friday' },
  { key: 'saturday',  label: 'Saturday' },
  { key: 'sunday',    label: 'Sunday' },
];

const DAY_TO_NUM: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3,
  thursday: 4, friday: 5, saturday: 6,
};

interface TimeSlot {
  open: string;
  close: string;
}

interface DayEntry {
  closed: boolean;
  slots: TimeSlot[];
}

export type OpeningHoursState = Record<string, DayEntry>;

export interface TypesenseOpeningHours {
  periods: Array<{
    open: { day: number; hour: number; minute: number };
    close: { day: number; hour: number; minute: number };
  }>;
  weekdayDescriptions: string[];
}

function parseTime(t: string): { hour: number; minute: number } {
  const [h, m] = t.split(':').map(Number);
  return { hour: h || 0, minute: m || 0 };
}

export function buildTypesenseHours(state: OpeningHoursState, t?: (key: string) => string): TypesenseOpeningHours {
  const periods: TypesenseOpeningHours['periods'] = [];
  const weekdayDescriptions: string[] = [];
  const orderedDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

  const closedStr = t ? t('openinghours_closed') : 'Closed';

  for (const dayKey of orderedDays) {
    const entry = state[dayKey];
    const dayNum = DAY_TO_NUM[dayKey];
    const dayLabel = t ? t(`openinghours_${dayKey}`) : (DAYS.find(d => d.key === dayKey)?.label || dayKey);

    if (!entry || entry.closed || entry.slots.length === 0) {
      weekdayDescriptions.push(`${dayLabel}: ${closedStr}`);
      continue;
    }

    const slotDescs: string[] = [];
    for (const slot of entry.slots) {
      if (!slot.open || !slot.close) continue;
      const o = parseTime(slot.open);
      const c = parseTime(slot.close);
      periods.push({
        open: { day: dayNum, hour: o.hour, minute: o.minute },
        close: { day: dayNum, hour: c.hour, minute: c.minute },
      });
      slotDescs.push(`${slot.open}–${slot.close}`);
    }
    
    if (slotDescs.length > 0) {
      weekdayDescriptions.push(`${dayLabel}: ${slotDescs.join(', ')}`);
    } else {
      weekdayDescriptions.push(`${dayLabel}: ${closedStr}`);
    }
  }

  return { periods, weekdayDescriptions };
}

export function createEmptyHours(): OpeningHoursState {
  const state: OpeningHoursState = {};
  for (const d of DAYS) {
    state[d.key] = { closed: true, slots: [] };
  }
  return state;
}

interface OpeningHoursEditorProps {
  value: OpeningHoursState;
  onChange: (v: OpeningHoursState) => void;
}

export function OpeningHoursEditor({ value, onChange }: OpeningHoursEditorProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  const toggleClosed = (dayKey: string) => {
    const entry = value[dayKey];
    const nowClosed = entry?.closed ?? true;
    onChange({
      ...value,
      [dayKey]: {
        closed: !nowClosed,
        slots: !nowClosed ? [] : [{ open: '09:00', close: '18:00' }],
      },
    });
  };

  const addSlot = (dayKey: string) => {
    const entry = value[dayKey];
    onChange({
      ...value,
      [dayKey]: { ...entry, slots: [...(entry?.slots || []), { open: '09:00', close: '18:00' }] },
    });
  };

  const removeSlot = (dayKey: string, idx: number) => {
    const entry = value[dayKey];
    const slots = (entry?.slots || []).filter((_, i) => i !== idx);
    onChange({
      ...value,
      [dayKey]: { ...entry, closed: slots.length === 0 ? true : entry.closed, slots },
    });
  };

  const updateSlot = (dayKey: string, idx: number, field: 'open' | 'close', val: string) => {
    const entry = value[dayKey];
    const slots = (entry?.slots || []).map((s, i) => i === idx ? { ...s, [field]: val } : s);
    onChange({ ...value, [dayKey]: { ...entry, slots } });
  };

  const openCount = DAYS.filter(d => !value[d.key]?.closed && (value[d.key]?.slots?.length ?? 0) > 0).length;
  const timeInput = "px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all min-w-0";

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(v => !v)}
        className="w-full flex items-center justify-between px-4 py-3.5 bg-gray-50 dark:bg-gray-800/60 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <Clock size={15} className="text-gray-400 flex-shrink-0" />
          <span className="text-sm font-medium text-gray-700 dark:text-gray-200">{t('openinghours_title')}</span>
          {openCount > 0 && (
            <span className="text-sm text-gray-500 dark:text-gray-400">
              {openCount === 1 
                ? t('openinghours_days_set_one', { count: 1 }) 
                : t('openinghours_days_set_other', { count: openCount })}
            </span>
          )}
        </div>
        <span className="text-sm text-blue-600 dark:text-blue-400 flex-shrink-0">
          {expanded ? t('openinghours_collapse') : t('openinghours_edit_hours')}
        </span>
      </button>

      {expanded && (
        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          {DAYS.map(day => {
            const entry = value[day.key] || { closed: true, slots: [] };
            return (
              <div key={day.key} className="px-4 py-3.5">
                <div className="flex items-center justify-between mb-2.5">
                  <button type="button" onClick={() => toggleClosed(day.key)} className="flex items-center gap-3">
                    <div className={`w-10 h-6 rounded-full flex items-center px-0.5 transition-colors flex-shrink-0 ${!entry.closed ? 'bg-blue-600' : 'bg-gray-200 dark:bg-gray-700'}`}>
                      <div className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform flex-shrink-0 ${!entry.closed ? 'translate-x-4' : 'translate-x-0'}`} />
                    </div>
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-200 w-28 text-left">
                      {t(`openinghours_${day.key}`)}
                    </span>
                  </button>
                  {entry.closed ? (
                    <div className="flex items-center gap-1.5 text-sm text-gray-400 dark:text-gray-500">
                      <Moon size={13} className="flex-shrink-0" />
                      {t('openinghours_closed')}
                    </div>
                  ) : (
                    <button type="button" onClick={() => addSlot(day.key)} className="flex items-center gap-1.5 text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 transition-colors">
                      <Plus size={13} className="flex-shrink-0" />
                      {t('openinghours_add_slot')}
                    </button>
                  )}
                </div>

                {!entry.closed && entry.slots.map((slot, idx) => (
                  <div key={idx} className="flex items-center gap-2 mb-2 ml-[3.25rem]">
                    <input type="time" value={slot.open} onChange={e => updateSlot(day.key, idx, 'open', e.target.value)} className={timeInput} />
                    <span className="text-sm text-gray-400 flex-shrink-0">–</span>
                    <input type="time" value={slot.close} onChange={e => updateSlot(day.key, idx, 'close', e.target.value)} className={timeInput} />
                    <button type="button" onClick={() => removeSlot(day.key, idx)} className="text-gray-300 dark:text-gray-600 hover:text-red-500 dark:hover:text-red-400 transition-colors flex-shrink-0 p-1">
                      <Trash2 size={15} className="flex-shrink-0" />
                    </button>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}