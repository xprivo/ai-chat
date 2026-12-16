import React, { useState } from 'react';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { SETUP_CONFIG } from '../../config/setup';
import { AddBusinessModal } from './AddBusinessModal';

interface SearchResultsFooterProps {
  language: string;
  t: (key: string) => string;
  onOpenChat?: () => void;
}

export function SearchResultsFooter({ language, t, onOpenChat }: SearchResultsFooterProps) {
  const isNative = Capacitor.isNativePlatform();
  const [showAddBusiness, setShowAddBusiness] = useState(false);

  const handleLinkClick = async (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    e.preventDefault();
    if (isNative) {
      await Browser.open({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const apiDocsUrl = language === 'fr' ? 'https://api.xprivo.com/fr/docs/' : language === 'de' ? 'https://api.xprivo.com/de/docs/' : 'https://api.xprivo.com/docs/';

  const enterpriseUrl = language === 'fr' ? 'https://www.xprivo.com/teams/fr' : language === 'de' ? 'https://www.xprivo.com/teams/de' : 'https://www.xprivo.com/teams';
  
  const privacySimpleUrl = language === 'es' ? 'https://www.xprivo.com/data/es'
    : language === 'fr' ? 'https://www.xprivo.com/data/fr'
    : language === 'de' ? 'https://www.xprivo.com/data/de'
    : 'https://www.xprivo.com/data';

  const aboutUrl = language === 'es' ? 'https://www.xprivo.com/about/es'
    : language === 'fr' ? 'https://www.xprivo.com/about/fr'
    : language === 'de' ? 'https://www.xprivo.com/about/de'
    : 'https://www.xprivo.com/about';

  const advertiseUrl = 'https://www.xprivo.com/advertise';
  const termsOfServiceUrl = SETUP_CONFIG.termsOfServiceUrl;
  const impressumUrl = SETUP_CONFIG.imprintUrl;
  const helpUrl = 'https://www.xprivo.com/tutorials/xprivo-search';

  const linkClass = "text-[14px] text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors";

  return (
    <>
      <div className="mt-10 pt-6 border-t border-gray-100 dark:border-gray-800">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <a href={privacySimpleUrl} onClick={(e) => handleLinkClick(e, privacySimpleUrl)} className={linkClass}>
            {t('general_privacy')}
          </a>
          <a href={aboutUrl} onClick={(e) => handleLinkClick(e, aboutUrl)} className={linkClass}>
            {t('general_about')}
          </a>
          <button onClick={onOpenChat} className={linkClass}>
            {t('search_new_chat')}
          </button>
         <a href={enterpriseUrl} onClick={(e) => handleLinkClick(e, enterpriseUrl)} className={linkClass}>
              {t('for_enterprise')} <small>Teams</small>
            </a>
          <a href={advertiseUrl} onClick={(e) => handleLinkClick(e, advertiseUrl)} className={linkClass}>
            {t('search_footer_advertise')}
          </a>
           <a href={apiDocsUrl} onClick={(e) => handleLinkClick(e, apiDocsUrl)} className={linkClass}>
              API
          </a>
          <button onClick={() => setShowAddBusiness(true)} className={linkClass}>
           {t('footer_add_business')}
          </button>
          {language === 'de' && (
            <a href={impressumUrl} onClick={(e) => handleLinkClick(e, impressumUrl)} className={linkClass}>
              {t('footer_imprint')}
            </a>
          )}
          <a href={termsOfServiceUrl} onClick={(e) => handleLinkClick(e, termsOfServiceUrl)} className={linkClass}>
            {t('common_termsOfService')}
          </a>
          <a href={helpUrl} onClick={(e) => handleLinkClick(e, helpUrl)} className={linkClass}>
            {t('general_help')}
          </a>
        </div>
        <p className="mt-3 text-center text-[14px] text-gray-300 dark:text-gray-600">
          &copy; {new Date().getFullYear()} xPrivo
        </p>
      </div>

      {showAddBusiness && <AddBusinessModal onClose={() => setShowAddBusiness(false)} />}
    </>
  );
}
