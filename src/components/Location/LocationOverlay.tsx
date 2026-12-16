import React, { useEffect, useMemo, useState } from 'react';
import { X, MapPin, ShieldCheck, Trash2, MessageSquare, Globe, Telescope } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { Portal } from '../UI/Portal';
import { ConfirmOverlay } from '../UI/ConfirmOverlay';
import { countryOptions } from '../../utils/countries';
import { useLocationSetting, saveLocation, removeLocation, cleanCity, LOCATION_CITY_MAX_CHARS } from '../../utils/location';

interface LocationOverlayProps {
  onClose: () => void;
}

const Toggle: React.FC<{ checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }> = ({ checked, disabled, onChange }) => (
  <label className={`relative inline-flex items-center flex-shrink-0 ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
    <input type="checkbox" className="sr-only peer" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <div className="w-11 h-6 bg-gray-200 rounded-full peer dark:bg-neutral-700 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600 dark:peer-checked:bg-[#d9a420]" />
  </label>
);

const fieldClass = 'w-full text-sm rounded-lg border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-gray-900 dark:text-white p-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-[#d9a420] disabled:opacity-50';

export const LocationOverlay: React.FC<LocationOverlayProps> = ({ onClose }) => {
  const { t, language } = useTranslation();
  const [data, loading] = useLocationSetting();
  const [city, setCity] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const countries = useMemo(() => countryOptions(language), [language]);

  useEffect(() => { if (!loading) setCity(data.city); }, [loading, data.city]);

  const hasCountry = data.country !== '';

  return (
    <Portal>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[10003] flex items-center justify-center p-0 sm:p-4" onClick={onClose}>
        <div
          className="bg-white dark:bg-neutral-900 w-screen sm:w-[560px] sm:max-w-[90vw] h-full sm:h-auto sm:max-h-[90vh] sm:rounded-3xl shadow-2xl border border-gray-100 dark:border-neutral-800 flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-neutral-800 flex-shrink-0" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d]">
                <MapPin size={18} className="text-white" />
              </div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white tracking-tight">{t('location_title')}</h2>
            </div>
            <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors" aria-label="Close"><X size={22} /></button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{t('location_enable_desc')}</p>

            <div className="rounded-2xl border border-gray-200 dark:border-neutral-800 p-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">{t('location_country')}</label>
                <select
                  value={data.country}
                  onChange={(e) => {
                    const code = e.target.value;
                    if (code === '') saveLocation({ country: '', city: '', chat: false, web: false, deep: false });
                    else if (!hasCountry) saveLocation({ country: code, chat: true, web: true, deep: true });
                    else saveLocation({ country: code });
                  }}
                  className={fieldClass}
                >
                  <option value="">{t('location_country_placeholder')}</option>
                  {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">{t('location_city')}</label>
                <input
                  type="text"
                  value={city}
                  maxLength={LOCATION_CITY_MAX_CHARS}
                  disabled={!hasCountry}
                  onChange={(e) => setCity(e.target.value)}
                  onBlur={() => { const c = cleanCity(city); setCity(c); if (c !== data.city) saveLocation({ city: c }); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                  placeholder={t('location_city_placeholder')}
                  className={fieldClass}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 dark:border-neutral-800 divide-y divide-gray-100 dark:divide-neutral-800">
              {([
                { key: 'chat' as const, icon: <MessageSquare size={16} />, title: t('location_toggle_chat'), desc: t('location_toggle_chat_desc') },
                { key: 'web' as const, icon: <Globe size={16} />, title: t('location_toggle_web'), desc: t('location_toggle_web_desc') },
                { key: 'deep' as const, icon: <Telescope size={16} />, title: t('location_toggle_deep'), desc: t('location_toggle_deep_desc') },
              ]).map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-4 p-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="mt-0.5 text-gray-500 dark:text-gray-400 flex-shrink-0">{row.icon}</span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white">{row.title}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{row.desc}</p>
                    </div>
                  </div>
                  <Toggle checked={data[row.key]} disabled={!hasCountry} onChange={(v) => saveLocation({ [row.key]: v })} />
                </div>
              ))}
            </div>

            {showInfo ? (
              <div className="rounded-2xl bg-gray-50 dark:bg-neutral-950/60 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white"><ShieldCheck size={15} className="text-emerald-600 dark:text-emerald-400" />{t('location_info_title')}</p>
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-1.5 leading-relaxed">{t('location_info_text')}</p>
              </div>
            ) : (
              <button onClick={() => setShowInfo(true)} className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-[#d9a420] hover:underline">
                <ShieldCheck size={14} />{t('location_more')}
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-gray-100 dark:border-neutral-800 flex-shrink-0" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}>
            <p className="text-xs text-gray-500 dark:text-gray-400">{t('location_remove_desc')}</p>
            <button
              disabled={!hasCountry}
              onClick={() => setConfirmRemove(true)}
              className="flex-shrink-0 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl border border-red-400 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40 disabled:cursor-not-allowed"
            ><Trash2 size={14} />{t('location_remove')}</button>
          </div>
        </div>
      </div>
      {confirmRemove && (
        <ConfirmOverlay
          title={t('location_remove')}
          message={t('location_remove_desc')}
          confirmLabel={t('location_remove')}
          tone="danger"
          onCancel={() => setConfirmRemove(false)}
          onConfirm={async () => { setConfirmRemove(false); await removeLocation(); setCity(''); }}
        />
      )}
    </Portal>
  );
};
