import React, { useEffect, useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { DefaultWebMode, getChatDefaults, setDefaultCitations, setDefaultWebMode } from '../../utils/chatDefaults';

const Segmented: React.FC<{ options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }> = ({ options, value, onChange }) => (
  <div className="inline-flex rounded-lg border border-gray-300 dark:border-gray-600 overflow-hidden mt-2">
    {options.map((o) => (
      <button
        key={o.value}
        type="button"
        onClick={() => onChange(o.value)}
        className={`px-3 py-1.5 text-sm transition-colors ${value === o.value ? 'bg-blue-600 text-white' : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600'}`}
      >
        {o.label}
      </button>
    ))}
  </div>
);

export const ChatDefaultsSettings: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { t } = useTranslation();
  const [web, setWeb] = useState<DefaultWebMode>('auto');
  const [cite, setCite] = useState(true);

  useEffect(() => { getChatDefaults().then((d) => { setWeb(d.web); setCite(d.citations); }); }, []);

  const notify = () => { try { window.dispatchEvent(new Event('chatDefaultsChanged')); } catch { } };

  return (
    <div className={`space-y-4 ${className}`}>
      <div>
        <div className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('settings_default_web_title')}</div>
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('settings_default_web_desc')}</div>
        <Segmented
          value={web}
          onChange={(v) => { setWeb(v as DefaultWebMode); setDefaultWebMode(v as DefaultWebMode).then(notify); }}
          options={[
            { value: 'off', label: t('chatinput_search_off') },
            { value: 'auto', label: t('chatinput_search_automatic') },
            { value: 'web', label: t('chatinput_search_on') },
          ]}
        />
      </div>
      <div>
        <div className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('settings_default_cite_title')}</div>
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('settings_default_cite_desc')}</div>
        <Segmented
          value={cite ? 'on' : 'off'}
          onChange={(v) => { setCite(v === 'on'); setDefaultCitations(v === 'on').then(notify); }}
          options={[
            { value: 'off', label: t('chatinput_search_off') },
            { value: 'on', label: t('chatinput_search_on') },
          ]}
        />
      </div>
    </div>
  );
};
