import React, { useState, useEffect, useCallback } from 'react';
import { ArrowLeftRight, Thermometer, Ruler, Zap, Scale, Droplets } from 'lucide-react';
import { UNIT_GROUPS, UnitCategory, UnitDef, ParsedUnitConversion } from '../../utils/unitConverterDetector';

interface UnitConverterWidgetProps {
  initialConversion?: ParsedUnitConversion | null;
  t: (key: string) => string;
}

const CATEGORY_ICONS: Record<UnitCategory, React.ReactNode> = {
  temperature: <Thermometer size={16} />,
  distance: <Ruler size={16} />,
  speed: <Zap size={16} />,
  weight: <Scale size={16} />,
  volume: <Droplets size={16} />,
};

const CATEGORY_COLORS: Record<UnitCategory, string> = {
  temperature: 'from-orange-500 to-red-500',
  distance: 'from-blue-500 to-cyan-500',
  speed: 'from-green-500 to-teal-500',
  weight: 'from-slate-500 to-gray-600',
  volume: 'from-sky-500 to-blue-500',
};

const CATEGORY_BG: Record<UnitCategory, string> = {
  temperature: 'bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/40',
  distance: 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/40',
  speed: 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border-green-200 dark:border-green-800/40',
  weight: 'bg-slate-50 dark:bg-slate-900/20 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800/40',
  volume: 'bg-sky-50 dark:bg-sky-900/20 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/40',
};

function formatValue(n: number): string {
  if (!isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs === 0) return '0';
  if (abs >= 1e9) return n.toExponential(3);
  if (abs >= 1000) return parseFloat(n.toPrecision(7)).toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (abs >= 1) return parseFloat(n.toPrecision(7)).toLocaleString('en-US', { maximumFractionDigits: 4 });
  if (abs >= 0.001) return parseFloat(n.toPrecision(5)).toLocaleString('en-US', { maximumFractionDigits: 6 });
  return n.toExponential(4);
}

function convert(value: number, fromId: string, toId: string, category: UnitCategory): number {
  const group = UNIT_GROUPS[category];
  const base = group.toBase(value, fromId);
  return group.fromBase(base, toId);
}

const ALL_CATEGORIES = Object.keys(UNIT_GROUPS) as UnitCategory[];

export function UnitConverterWidget({ initialConversion, t }: UnitConverterWidgetProps) {
  const [activeCategory, setActiveCategory] = useState<UnitCategory>(
    initialConversion?.category ?? 'temperature'
  );
  const group = UNIT_GROUPS[activeCategory];

  const [fromUnitId, setFromUnitId] = useState<string>(
    initialConversion?.fromUnitId ?? group.units[0].id
  );
  const [toUnitId, setToUnitId] = useState<string>(
    initialConversion?.toUnitId ?? group.units[1].id
  );
  const [fromValue, setFromValue] = useState<string>(
    initialConversion?.amount != null ? String(initialConversion.amount) : '1'
  );
  const [toValue, setToValue] = useState<string>('');

  useEffect(() => {
    if (initialConversion) {
      setActiveCategory(initialConversion.category);
      setFromUnitId(initialConversion.fromUnitId);
      setToUnitId(initialConversion.toUnitId);
      setFromValue(initialConversion.amount != null ? String(initialConversion.amount) : '1');
    }
  }, [initialConversion]);

  useEffect(() => {
    const n = parseFloat(fromValue.replace(',', '.'));
    if (isNaN(n)) { setToValue(''); return; }
    setToValue(formatValue(convert(n, fromUnitId, toUnitId, activeCategory)));
  }, [fromValue, fromUnitId, toUnitId, activeCategory]);

  const handleFromChange = (val: string) => {
    const clean = val.replace(/[^0-9.,\-]/g, '');
    setFromValue(clean);
    const n = parseFloat(clean.replace(',', '.'));
    if (!isNaN(n)) setToValue(formatValue(convert(n, fromUnitId, toUnitId, activeCategory)));
    else setToValue('');
  };

  const handleToChange = (val: string) => {
    const clean = val.replace(/[^0-9.,\-]/g, '');
    setToValue(clean);
    const n = parseFloat(clean.replace(',', '.'));
    if (!isNaN(n)) setFromValue(formatValue(convert(n, toUnitId, fromUnitId, activeCategory)));
    else setFromValue('');
  };

  const handleSwap = () => {
    setFromUnitId(toUnitId);
    setToUnitId(fromUnitId);
    setFromValue(toValue || '1');
  };

  const handleCategoryChange = (cat: UnitCategory) => {
    setActiveCategory(cat);
    const newGroup = UNIT_GROUPS[cat];
    setFromUnitId(newGroup.units[0].id);
    setToUnitId(newGroup.units[1].id);
    setFromValue('1');
    setToValue('');
  };

  const fromUnit = group.units.find(u => u.id === fromUnitId) ?? group.units[0];
  const toUnit = group.units.find(u => u.id === toUnitId) ?? group.units[1];
  const colorClass = CATEGORY_COLORS[activeCategory];
  const bgClass = CATEGORY_BG[activeCategory];

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm mt-4 mb-2">
      <div className={`bg-gradient-to-r ${colorClass} px-4 py-3`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-white">
            {CATEGORY_ICONS[activeCategory]}
            <span className="text-sm font-semibold">{t(`unitconv_${activeCategory}`)} {t('unitconv_converter')}</span>
          </div>
          <div className="flex gap-1.5">
            {ALL_CATEGORIES.map(cat => (
              <button
                key={cat}
                onClick={() => handleCategoryChange(cat)}
                className={`w-7 h-7 flex items-center justify-center rounded-lg text-white transition-all ${
                  cat === activeCategory
                    ? 'bg-white/30 shadow-inner'
                    : 'hover:bg-white/20 opacity-70 hover:opacity-100'
                }`}
                title={t(`unitconv_${cat}`)}
              >
                {CATEGORY_ICONS[cat]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="p-4">
        <div className="flex items-stretch gap-2">
          <div className="flex-1 min-w-0">
            <UnitInput
              value={fromValue}
              onChange={handleFromChange}
              unit={fromUnit}
              units={group.units}
              onUnitChange={setFromUnitId}
              bgClass={bgClass}
              label={t('unitconv_from')}
            />
          </div>

          <button
            onClick={handleSwap}
            className="flex-shrink-0 self-center mt-4 w-9 h-9 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors border border-gray-200 dark:border-gray-600"
            title={t('unitconv_swap')}
          >
            <ArrowLeftRight size={15} />
          </button>

          <div className="flex-1 min-w-0">
            <UnitInput
              value={toValue}
              onChange={handleToChange}
              unit={toUnit}
              units={group.units}
              onUnitChange={setToUnitId}
              bgClass={bgClass}
              label={t('unitconv_to')}
            />
          </div>
        </div>

        <QuickConversions
          category={activeCategory}
          fromUnitId={fromUnitId}
          toUnitId={toUnitId}
          onSelect={(from, to) => { setFromUnitId(from); setToUnitId(to); setFromValue('1'); }}
        />
      </div>
    </div>
  );
}

interface UnitInputProps {
  value: string;
  onChange: (v: string) => void;
  unit: UnitDef;
  units: UnitDef[];
  onUnitChange: (id: string) => void;
  bgClass: string;
  label: string;
}

function UnitInput({ value, onChange, unit, units, onUnitChange, bgClass, label }: UnitInputProps) {
  return (
    <div>
      <label className="text-xs font-medium text-gray-400 dark:text-gray-500 mb-1 block">{label}</label>
      <div className="relative">
        <input
          type="text"
          inputMode="decimal"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="0"
          className="w-full bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 rounded-xl py-3 px-3 text-right text-base font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all pr-3"
        />
      </div>
      <div className="mt-1.5">
        <select
          value={unit.id}
          onChange={e => onUnitChange(e.target.value)}
          className={`w-full text-xs font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors ${bgClass} appearance-none`}
        >
          {units.map(u => (
            <option key={u.id} value={u.id}>{u.symbol} — {u.label}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

const QUICK_PAIRS: Record<UnitCategory, Array<[string, string, string]>> = {
  temperature: [
    ['celsius', 'fahrenheit', '°C → °F'],
    ['fahrenheit', 'celsius', '°F → °C'],
    ['celsius', 'kelvin', '°C → K'],
  ],
  distance: [
    ['kilometer', 'mile', 'km → mi'],
    ['mile', 'kilometer', 'mi → km'],
    ['meter', 'foot', 'm → ft'],
    ['foot', 'meter', 'ft → m'],
    ['centimeter', 'inch', 'cm → in'],
  ],
  speed: [
    ['kmh', 'mph', 'km/h → mph'],
    ['mph', 'kmh', 'mph → km/h'],
    ['ms', 'kmh', 'm/s → km/h'],
    ['kmh', 'knot', 'km/h → kn'],
  ],
  weight: [
    ['kilogram', 'pound', 'kg → lb'],
    ['pound', 'kilogram', 'lb → kg'],
    ['gram', 'ounce', 'g → oz'],
    ['ton', 'kilogram', 't → kg'],
  ],
  volume: [
    ['liter', 'gallon_us', 'L → gal'],
    ['gallon_us', 'liter', 'gal → L'],
    ['milliliter', 'fluid_oz', 'mL → fl oz'],
    ['liter', 'pint', 'L → pt'],
  ],
};

function QuickConversions({
  category, fromUnitId, toUnitId, onSelect
}: {
  category: UnitCategory;
  fromUnitId: string;
  toUnitId: string;
  onSelect: (from: string, to: string) => void;
}) {
  const pairs = QUICK_PAIRS[category] ?? [];
  return (
    <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
      {pairs.map(([from, to, label]) => {
        const active = from === fromUnitId && to === toUnitId;
        return (
          <button
            key={`${from}-${to}`}
            onClick={() => onSelect(from, to)}
            className={`text-xs px-2.5 py-1 rounded-lg font-medium transition-colors border ${
              active
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:bg-gray-200 dark:hover:bg-gray-600'
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}