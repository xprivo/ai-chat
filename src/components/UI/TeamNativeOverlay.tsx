import React from 'react';
import { X, Users, Shield, Search, Lock, Server, ExternalLink } from 'lucide-react';
import { Portal } from './Portal';
import { useTranslation } from '../../hooks/useTranslation';

interface TeamNativeOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

export function TeamNativeOverlay({ isOpen, onClose }: TeamNativeOverlayProps) {
  const { t } = useTranslation();
  if (!isOpen) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[10003] flex items-center justify-center p-2 sm:p-4" style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))'
      }}>
        <div className="absolute inset-0 bg-gradient-to-br from-black/60 via-black/50 to-black/60 backdrop-blur-sm" onClick={onClose}></div>

        <div
          className="relative max-w-[560px] max-h-[90vh] flex flex-col bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-800"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={onClose}
            className="absolute top-3 right-3 z-20 flex-shrink-0 w-10 h-10 min-w-[2.5rem] min-h-[2.5rem] p-0 aspect-square flex items-center justify-center text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 transition-colors bg-white/50 dark:bg-gray-800/50 rounded-full backdrop-blur-sm"
          >
            <X size={20} />
          </button>

          <div className="relative flex-shrink-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6 text-white border-b border-white/5">
            <div className="relative flex items-center gap-4 pr-10">
              <div className="w-12 h-12 bg-gradient-to-br from-teal-500 to-teal-700 rounded-xl flex items-center justify-center shadow-lg flex-shrink-0">
                <Users className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                  xPrivo Teams
                </h2>
                <p className="text-gray-300 text-xs sm:text-sm font-medium mt-0.5">
                 {t('teamnative_subtitle')}
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 sm:p-6">
            <p className="text-gray-600 dark:text-gray-400 text-sm mb-5">
              {t('teamnative_description')}
            </p>

            <div className="space-y-3 mb-6">
              <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Shield className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="font-medium text-gray-900 dark:text-white text-sm">{t('teamnative_privacy_chat_title')}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">{t('teamnative_privacy_chat_desc')}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Search className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="font-medium text-gray-900 dark:text-white text-sm">{t('teamnative_private_search_title')}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">{t('teamnative_private_search_desc')}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Lock className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="font-medium text-gray-900 dark:text-white text-sm">{t('teamnative_e2ee_collab_title')}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">{t('teamnative_e2ee_collab_desc')}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Server className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="font-medium text-gray-900 dark:text-white text-sm">{t('teamnative_eu_hosted_title')}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">{t('teamnative_eu_hosted_desc')}</div>
                </div>
              </div>
            </div>

            <div className="p-4 bg-teal-50 dark:bg-teal-900/20 rounded-xl border border-teal-200 dark:border-teal-800">
              <div className="flex items-start gap-3">
                <ExternalLink className="w-5 h-5 text-teal-600 dark:text-teal-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-teal-800 dark:text-teal-300 mb-1">
                    {t('teamnative_manage_web_title')}
                  </p>
                  <p className="text-xs text-teal-700 dark:text-teal-400">
                    {t('teamnative_manage_web_desc')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
}
