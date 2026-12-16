import { SETUP_CONFIG } from '../../config/setup';
import React, { useState, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';

import { X, Lock, Shield, ShieldCheck, EyeOff, Heart, Leaf, Mic, AlertTriangle } from 'lucide-react';
import { BetaChip } from '../UI/BetaChip';
import { useTranslation } from '../../hooks/useTranslation';
import { storage } from '../../utils/storage';
import { useAISettings } from '../../hooks/useLocalStorage';
import { getTranscriptionModel } from '../../utils/privatemodeClient';
import { fetchInfoBoxConfig, DEFAULT_INFOBOX, InfoBoxConfig } from '../../utils/proModels';

export function InfoBoxes() {
  const { t, language } = useTranslation();
  const { aiSettings, saveAISettings } = useAISettings();
  const [isVisible, setIsVisible] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [voiceEncrypted, setVoiceEncrypted] = useState(false);
  const [ibCfg, setIbCfg] = useState<InfoBoxConfig | null>(null);

  useEffect(() => {
    let alive = true;
    getTranscriptionModel().then((m) => { if (alive) setVoiceEncrypted(!!m); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    fetchInfoBoxConfig().then((c) => { if (alive) setIbCfg(c); }).catch(() => { if (alive) setIbCfg(DEFAULT_INFOBOX); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      setIsMobile(true);
    }
  }, []);

  useEffect(() => {
    const loadVisibility = async () => {
      if (!SETUP_CONFIG.infobox_hide_forever) {
        setIsVisible(true);
        return;
      }
      try {
        const stored = await storage.settings.get('hideInfoBoxes');
        setIsVisible(stored !== 'true');
      } catch (error) {
        console.error('Error loading info boxes visibility:', error);
      }
    };

    loadVisibility();
  }, []);

  const handleLinkClick = async (event: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    event.preventDefault();
    if (isMobile) {
      await Browser.open({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleDismiss = async () => {
    if (SETUP_CONFIG.infobox_hide_forever) {
      setIsVisible(false);
      try {
        await storage.settings.set('hideInfoBoxes', 'true');
      } catch (error) {
        console.error('Error saving info boxes visibility:', error);
      }
    } else {
      setIsExpanded(false);
    }
  };

  const selectedEndpoint = aiSettings.endpoints.find(ep => ep.models.includes(aiSettings.selectedModel));
  const isPrivateSelected = selectedEndpoint?.modelMetadata?.[aiSettings.selectedModel]?.is_private_mode === true;
  const isXpSelected = isPrivateSelected && selectedEndpoint?.modelMetadata?.[aiSettings.selectedModel]?.provider === 'xp_e2ee';
  const pk = isXpSelected ? 'infoboxes_xp' : 'infoboxes_private';
  const privateModels = aiSettings.endpoints
    .flatMap(ep => ep.models.map(id => ({ id, meta: ep.modelMetadata?.[id] })))
    .filter(m => m.meta?.is_private_mode === true && m.meta?.provider !== 'xp_e2ee' && !m.meta?.model_type)
    .slice(0, 6);
  const xpModels = aiSettings.endpoints
    .flatMap(ep => ep.models.map(id => ({ id, meta: ep.modelMetadata?.[id] })))
    .filter(m => m.meta?.is_private_mode === true && m.meta?.provider === 'xp_e2ee' && !m.meta?.model_type)
    .slice(0, 6);
  const hintModels = !ibCfg || !ibCfg.enabled || ibCfg.e2eeHint === 'none' ? [] : ibCfg.e2eeHint === 'encrypted_chat' ? xpModels : privateModels;

  const selectPrivateModel = (id: string) => {
    saveAISettings({ ...aiSettings, selectedModel: id });
  };

  if (!isVisible) return null;

  if (isPrivateSelected && !isExpanded) {
    return (
      <div className="mt-8 max-w-3xl mx-auto pointer-events-auto px-4">
        <div className="relative rounded-2xl border border-emerald-300/60 dark:border-emerald-400/25 bg-gradient-to-br from-emerald-50 via-white to-teal-50 dark:from-emerald-950/50 dark:via-gray-800 dark:to-teal-950/40 p-4 sm:p-5 shadow-sm transition-all">
          {!isXpSelected && (
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-white dark:bg-gray-900 shadow-sm">
              <BetaChip className="px-2.5 py-1" />
            </div>
          )}
          <div className="flex items-start gap-3.5">
            <div className="flex-shrink-0 w-10 h-10 bg-emerald-600 dark:bg-emerald-500 rounded-xl flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm sm:text-base font-semibold text-gray-900 dark:text-white">{t(`${pk}_title`)}</p>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase bg-emerald-600/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                  <Lock className="w-3 h-3" />{t(`${pk}_badge`)}
                </span>
                {voiceEncrypted && !isXpSelected && (
                  <span className="hidden min-[500px]:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase bg-emerald-600/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                    <Mic className="w-3 h-3" />{t('infoboxes_private_voice_badge')}
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">{t(`${pk}_subtitle`)}</p>
              <button
                onClick={() => setIsExpanded(true)}
                className="text-sm font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-300 dark:hover:text-emerald-200 mt-1 transition-colors"
              >
                {t('infoboxes_learn_more')}
              </button>
            </div>
          </div>
          {ibCfg?.pmBusy && !isXpSelected && (
            <div className="mt-3 rounded-xl border border-amber-300/70 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-900/20 p-3">
              <div className="flex justify-center sm:justify-start">
                <span className="inline-flex items-start gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-bold tracking-wide uppercase leading-snug text-center sm:text-left bg-amber-500/15 text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 min-w-[0.875rem]" />
                  <span className="min-w-0">{t('infoboxes_busy_badge')}</span>
                </span>
              </div>
              <p className="text-[13px] text-amber-900 dark:text-amber-100 mt-2 leading-relaxed text-center sm:text-left">{t('infoboxes_busy_desc')}</p>
            </div>
          )}
          {!isXpSelected && (
            <div className="hidden min-[500px]:block mt-4 pt-3 border-t border-emerald-200/70 dark:border-emerald-400/15">
              <p className="text-[13px] text-gray-600 dark:text-gray-400 leading-relaxed">{t(`${pk}_disclaimer`)}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (isPrivateSelected && isExpanded) {
    return (
      <div className="mt-8 max-w-4xl mx-auto pointer-events-auto px-4">
        <div className="relative rounded-2xl border border-emerald-300/60 dark:border-emerald-400/25 bg-gradient-to-br from-emerald-50 via-white to-teal-50 dark:from-emerald-950/50 dark:via-gray-800 dark:to-teal-950/40 p-6 shadow-lg transition-all">
          {!isXpSelected && (
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-white dark:bg-gray-900 shadow-sm">
              <BetaChip className="px-2.5 py-1" />
            </div>
          )}
          <div className="flex items-start justify-between mb-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="min-w-0">{t(`${pk}_title`)}</span>
            </h3>
            <button onClick={() => setIsExpanded(false)} className="text-gray-400 hover:text-gray-500 dark:hover:text-gray-300 transition-colors p-1" aria-label="Close">
              <X size={20} />
            </button>
          </div>
          <div className={`grid grid-cols-1 gap-6 mb-6 ${isXpSelected ? 'md:grid-cols-2 max-w-2xl mx-auto' : 'md:grid-cols-3'}`}>
            {[
              ...(isXpSelected
                ? [
                    { icon: Lock, title: 'infoboxes_xp_c1_title', desc: 'infoboxes_xp_c1_desc' },
                    { icon: EyeOff, title: 'infoboxes_xp_c2_title', desc: 'infoboxes_xp_c2_desc' },
                  ]
                : [
                    { icon: Lock, title: 'infoboxes_private_e2e_title', desc: 'infoboxes_private_e2e_desc' },
                    { icon: ShieldCheck, title: 'infoboxes_private_verified_title', desc: 'infoboxes_private_verified_desc' },
                    { icon: EyeOff, title: 'infoboxes_private_unreadable_title', desc: 'infoboxes_private_unreadable_desc' },
                  ]),
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="text-center">
                <div className="w-12 h-12 mx-auto mb-3 bg-emerald-100 dark:bg-emerald-900/40 rounded-lg flex items-center justify-center">
                  <Icon className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                </div>
                <h4 className="font-semibold text-gray-900 dark:text-white mb-2">{t(title)}</h4>
                <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{t(desc)}</p>
              </div>
            ))}
          </div>
          {ibCfg?.pmBusy && !isXpSelected && (
            <div className="mb-6 rounded-xl border border-amber-300/70 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-900/20 p-3">
              <div className="flex justify-center sm:justify-start">
                <span className="inline-flex items-start gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-bold tracking-wide uppercase leading-snug text-center sm:text-left bg-amber-500/15 text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 min-w-[0.875rem]" />
                  <span className="min-w-0">{t('infoboxes_busy_badge')}</span>
                </span>
              </div>
              <p className="text-[13px] text-amber-900 dark:text-amber-100 mt-2 leading-relaxed text-center sm:text-left">{t('infoboxes_busy_desc')}</p>
            </div>
          )}
          {!isXpSelected && (
            <div className="pt-4 border-t border-emerald-200/70 dark:border-emerald-400/15">
              <p className="text-[13px] text-gray-600 dark:text-gray-400 leading-relaxed text-center">{t(`${pk}_disclaimer`)}</p>
            </div>
          )}
          <div className="flex justify-center mt-4">
            <button onClick={() => setIsExpanded(false)} className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors">
              {t('modal_close')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!ibCfg) return null;

  if (!isExpanded) {
    return (
      <div className="mt-8 max-w-3xl mx-auto pointer-events-auto px-4">
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 sm:p-5 shadow-sm transition-all">
          
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="flex-shrink-0 w-10 h-10 bg-green-100 dark:bg-green-900/30 rounded-xl flex items-center justify-center">
              <Shield className="w-5 h-5 text-green-600 dark:text-green-400" />
            </div>
            <div className="flex-1">
              <p className="text-sm sm:text-base font-semibold text-gray-900 dark:text-white">
               {t('infoboxes_chats_protected')}
              </p>
              <button
                onClick={() => setIsExpanded(true)}
                className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 mt-0.5 transition-colors"
              >
                {t('infoboxes_learn_more')}
              </button>
            </div>
          </div>
          
          {hintModels.length > 0 && (
            <div className="mt-3 ml-0 sm:ml-[3.375rem]">
              <p className="text-[13px] text-gray-500 dark:text-gray-400">{t(ibCfg.e2eeHint === 'encrypted_chat' ? 'infoboxes_xp_try' : 'infoboxes_private_try')}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {hintModels.map(m => (
                  <button
                    key={m.id}
                    onClick={() => selectPrivateModel(m.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-emerald-300/70 dark:border-emerald-400/30 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
                  >
                    <Lock className="w-3 h-3" />
                    {m.meta?.name || m.id}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-700">
            <p className="text-[13px] text-gray-500 dark:text-gray-400 leading-relaxed">
              {t('infoboxes_ai_disclaimer')}
            </p>
          </div>

        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 max-w-4xl mx-auto pointer-events-auto px-4">
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 shadow-lg transition-all">
        
        <div className="flex items-start justify-between mb-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            {t('whateverYouAskMeIs')}
          </h3>
          <button
            onClick={handleDismiss}
            className="text-gray-400 hover:text-gray-500 dark:hover:text-gray-300 transition-colors p-1"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="text-center">
            <div className="w-12 h-12 mx-auto mb-3 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center">
              <Lock className="w-6 h-6 text-green-600 dark:text-green-400" />
            </div>
            <h4 className="font-semibold text-gray-900 dark:text-white mb-2">{t('private')}</h4>
            <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
              {t('unlikeOtherAssistants')}
            </p>
          </div>

          <div className="text-center">
            <div className="w-12 h-12 mx-auto mb-3 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center">
              <Shield className="w-6 h-6 text-green-600 dark:text-green-400" />
            </div>
            <h4 className="font-semibold text-gray-900 dark:text-white mb-2">{t('safeguarded')}</h4>
            <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
              {t('notEvenWeCanAccess')}
            </p>
          </div>

          <div className="text-center">
            <div className="w-12 h-12 mx-auto mb-3 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center">
              <Heart className="w-6 h-6 text-green-600 dark:text-green-400" />
            </div>
            <h4 className="font-semibold text-gray-900 dark:text-white mb-2">{t('treatedWithRespect')}</h4>
            <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
              {t('conversationsNeverUsedForTraining')}
            </p>
          </div>
        </div>

        {SETUP_CONFIG.infobox_addition && (
          <div className="border-t border-gray-100 dark:border-gray-700 pt-8 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-2xl mx-auto">
              
              <div className="text-center">
                <div className="w-12 h-12 mx-auto mb-3 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center">
                  <Leaf className="w-6 h-6 text-green-600 dark:text-green-400" />
                </div>
                <h4 className="font-semibold text-gray-900 dark:text-white mb-2">{t('infoboxes_sustainable_title')}</h4>
                <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                 {t('infoboxes_sustainable_desc')}
                </p>
              </div>

              <div className="text-center">
                <div className="w-12 h-12 mx-auto mb-3 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="w-9 h-9 text-green-600 dark:text-green-400" fill="currentColor">
                    <defs>
                      <path id="eu-star" transform="scale(2)" d="M 0 -6 L 1.35 -1.86 L 5.71 -1.86 L 2.18 0.7 L 3.53 4.85 L 0 2.29 L -3.53 4.85 L -2.18 0.7 L -5.71 -1.86 L -1.35 -1.86 Z" />
                    </defs>
                    <use href="#eu-star" x="50" y="15" />
                    <use href="#eu-star" x="67.5" y="19.7" />
                    <use href="#eu-star" x="80.3" y="32.5" />
                    <use href="#eu-star" x="85" y="50" />
                    <use href="#eu-star" x="80.3" y="67.5" />
                    <use href="#eu-star" x="67.5" y="80.3" />
                    <use href="#eu-star" x="50" y="85" />
                    <use href="#eu-star" x="32.5" y="80.3" />
                    <use href="#eu-star" x="19.7" y="67.5" />
                    <use href="#eu-star" x="15" y="50" />
                    <use href="#eu-star" x="19.7" y="32.5" />
                    <use href="#eu-star" x="32.5" y="19.7" />
                  </svg>
                </div>
                <h4 className="font-semibold text-gray-900 dark:text-white mb-2">{t('infoboxes_eu_sovereign_title')}</h4>
                <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                 {t('infoboxes_eu_sovereign_desc')}
                </p>
              </div>

            </div>
          </div>
        )}

        <div className="flex items-center justify-center gap-x-6 mb-6">
          <a
            href={language === "en" ? "https://www.xprivo.com/mission" : `https://www.xprivo.com/mission/${language}`}
            onClick={(e) => handleLinkClick(e, language === "en" ? "https://www.xprivo.com/mission" : `https://www.xprivo.com/mission/${language}`)}
            className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400 transition-colors"
          >
            {t('home_ourMissionLink')}
          </a>

          <button
            onClick={handleDismiss}
            className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
          >
            {t('modal_close')}
          </button>
        </div>

        <div className="pt-4 border-t border-gray-100 dark:border-gray-700 flex items-center justify-center text-center">
          <p className="text-[14px] text-gray-500 dark:text-gray-400 flex items-center gap-2">
            {t('infoboxes_ai_disclaimer')}
          </p>
        </div>
        
      </div>
    </div>
  );
}