import React from 'react';
import { X, Shield, Globe, Lock, UsersRound, Search, FileText, Server, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { Portal } from './Portal';
import { useTranslation } from '../../hooks/useTranslation';

interface TeamBenefitsOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onGetStarted: () => void;
  onLogin: () => void;
}

export function TeamBenefitsOverlay({ isOpen, onClose, onGetStarted, onLogin }: TeamBenefitsOverlayProps) {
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
                <UsersRound className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                  xPrivo Teams
                </h2>
                <p className="text-gray-300 text-xs sm:text-sm font-medium mt-0.5">
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 sm:p-6">
            <p className="text-gray-600 dark:text-gray-400 text-sm mb-5">
             {t('teambenefits_description')}
            </p>

            <div className="space-y-3 mb-6">
              <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Shield className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="font-medium text-gray-900 dark:text-white text-sm">{t('teambenefits_privacy_chat_title')}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">{t('teambenefits_privacy_chat_desc')}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Search className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="font-medium text-gray-900 dark:text-white text-sm">{t('teambenefits_private_search_title')}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">{t('teambenefits_private_search_desc')}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Lock className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="font-medium text-gray-900 dark:text-white text-sm">{t('teambenefits_e2ee_collab_title')}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">{t('teambenefits_e2ee_collab_desc')}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <ShieldCheck className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="font-medium text-gray-900 dark:text-white text-sm">{t('teambenefits_zerotrust_title')}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">{t('teambenefits_zerotrust_desc')}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Server className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="font-medium text-gray-900 dark:text-white text-sm">{t('teambenefits_eu_hosted_title')}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">{t('teambenefits_eu_hosted_desc')}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <UsersRound className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="font-medium text-gray-900 dark:text-white text-sm">{t('teambenefits_team_management_title')}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">{t('teambenefits_team_management_desc')}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <SlidersHorizontal className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="font-medium text-gray-900 dark:text-white text-sm">{t('teambenefits_controls_title')}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">{t('teambenefits_controls_desc')}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex-shrink-0 p-4 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border-t border-gray-200 dark:border-gray-800">
            <button
              onClick={onGetStarted}
              className="w-full bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white font-bold py-3.5 px-6 rounded-xl transition-all duration-200 transform hover:scale-[1.02] shadow-md hover:shadow-lg text-sm sm:text-base"
            >
             {t('teambenefits_get_started')}
            </button>
            <div className="mt-3 text-center">
              <span className="text-xs text-gray-500 dark:text-gray-400">{t('teambenefits_already_user')} </span>
              <button
                onClick={onLogin}
                className="text-xs text-teal-600 dark:text-teal-400 hover:underline font-medium"
              >
                {t('teambenefits_login')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
}
