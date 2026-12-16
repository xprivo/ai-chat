import { ShieldCheck, X, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';

interface ProtectedDataCardProps {
  totalKb: number;
  onClose: () => void;
}

function formatData(kb: number): { value: string; unit: string } {
  if (kb >= 1000000) {
    return { value: (kb / 1000000).toFixed(2), unit: 'GB' };
  }
  if (kb >= 1000) {
    return { value: (kb / 1000).toFixed(2), unit: 'MB' };
  }
  return { value: kb.toFixed(2), unit: 'KB' };
}

export function ProtectedDataCard({ totalKb, onClose }: ProtectedDataCardProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const data = formatData(totalKb);

  return (
    <div className="bg-gradient-to-br from-blue-50 to-sky-50 dark:from-blue-900/20 dark:to-sky-900/20 rounded-xl border border-blue-200 dark:border-blue-800/50 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-3 text-left flex-1 min-w-0"
        >
          <div className="w-10 h-10 flex-shrink-0 bg-blue-100 dark:bg-blue-800/30 rounded-lg flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">
             {t('protectdata_total_protected_dyn', { value: data.value, unit: data.unit })}
            </p>
            <p className="text-xs text-blue-600 dark:text-blue-400 mt-0.5 flex items-center gap-1">
              {t('protectdata_shielded_desc')}
            </p>
          </div>
        </button>
        <button
          onClick={onClose}
          className="flex-shrink-0 text-blue-400 hover:text-blue-600 dark:hover:text-blue-300 transition-colors p-1"
          aria-label={t('protectdata_close')}
        >
          <X size={18} />
        </button>
      </div>

      {expanded && (
        <div className="mt-3 pt-3 border-t border-blue-200 dark:border-blue-800/50">
          <p className="text-xs text-blue-700 dark:text-blue-400 leading-relaxed">
            {t('protectdata_explanation')}
          </p>
        </div>
      )}
    </div>
  );
}
