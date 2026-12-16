import { Leaf, X, Car } from 'lucide-react';
import { useState } from 'react';

interface Co2StatsCardProps {
  totalGrams: number;
  onClose: () => void;
  t: (key: string, options?: any) => string;
}

function formatCo2(grams: number): { value: string; unit: string } {
  if (grams >= 1000) {
    return { value: (grams / 1000).toFixed(2), unit: 'kg' };
  }
  return { value: grams.toFixed(2), unit: 'g' };
}

export function Co2StatsCard({ totalGrams, onClose, t }: Co2StatsCardProps) {
  const [expanded, setExpanded] = useState(false);
  const co2 = formatCo2(totalGrams);
  const kmSaved = (totalGrams / 150).toFixed(1);
  const kmValue = parseFloat(kmSaved) >= 1 ? kmSaved : (totalGrams / 150).toFixed(2);
  const kmUnit = parseFloat(kmSaved) >= 1 ? 'km' : 'm';
  const kmDisplay = kmUnit === 'm' ? (totalGrams / 150 * 1000).toFixed(0) : kmValue;

  return (
    <div className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 rounded-xl border border-green-200 dark:border-green-800/50 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-3 text-left flex-1 min-w-0"
        >
          <div className="w-10 h-10 flex-shrink-0 bg-green-100 dark:bg-green-800/30 rounded-lg flex items-center justify-center">
            <Leaf className="w-5 h-5 text-green-600 dark:text-green-400" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-green-800 dark:text-green-300">
              {t('co2_total_saved')}: {co2.value} {co2.unit} CO₂
            </p>
            <p className="text-xs text-green-600 dark:text-green-400 mt-0.5 flex items-center gap-1">
              <Car size={18} className="flex-shrink-0" />
              {t('costats_saved_drive_dyn', { kmDisplay, kmUnit })}
            </p>
          </div>
        </button>
        <button
          onClick={onClose}
          className="flex-shrink-0 text-green-400 hover:text-green-600 dark:hover:text-green-300 transition-colors p-1"
          aria-label={t('modal_close')}
        >
          <X size={18} />
        </button>
      </div>

      {expanded && (
        <div className="mt-3 pt-3 border-t border-green-200 dark:border-green-800/50">
          <p className="text-xs text-green-700 dark:text-green-400 leading-relaxed">
            {t('co2_explanation')}
          </p>
        </div>
      )}
    </div>
  );
}
