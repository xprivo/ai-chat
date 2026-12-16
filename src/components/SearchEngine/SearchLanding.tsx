import React, { useState } from 'react';
import { EyeOff, Ban, Shield, ChevronDown, Globe, Github, HelpCircle, ShieldCheck, Info, Building2, BookCheck, Code } from 'lucide-react';
import { AddBusinessModal } from './AddBusinessModal';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from '../../hooks/useTranslation';
import { SETUP_CONFIG } from '../../config/setup';

interface SearchLandingProps {
  infoRef: React.RefObject<HTMLDivElement>;
  onScrollToInfo: () => void;
}

export function SearchLanding({ infoRef, onScrollToInfo }: SearchLandingProps) {
  const { t, language } = useTranslation();
  const [showAddBusiness, setShowAddBusiness] = useState(false);

  const isNative = Capacitor.isNativePlatform();

  const handleLinkClick = async (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    e.preventDefault();
    if (isNative) {
      await Browser.open({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const missionUrl = language === 'en' ? 'https://www.xprivo.com/mission' : `https://www.xprivo.com/mission/${language}`;
  const apiDocsUrl = language === 'fr' ? 'https://api.xprivo.com/fr/docs/' : language === 'de' ? 'https://api.xprivo.com/de/docs/' : 'https://api.xprivo.com/docs/';
  const githubUrl = 'https://github.com/xprivo/ai-chat';
  const advertiseUrl = 'https://www.xprivo.com/advertise';
  const redditUrl = "https://www.xprivo.com/mobileapp/redditlink";
  const enterpriseUrl = language === 'fr' ? 'https://www.xprivo.com/teams/fr' : language === 'de' ? 'https://www.xprivo.com/teams/de' : 'https://www.xprivo.com/teams';
  const blogUrl = language === 'fr' ? 'https://www.xprivo.com/blog/fr/' : language === 'de' ? 'https://www.xprivo.com/blog/de/' : 'https://www.xprivo.com/blog/';
  const privacyPolicyUrl = SETUP_CONFIG.privacyPolicyUrl;
  const termsOfServiceUrl = SETUP_CONFIG.termsOfServiceUrl;
  const aboutUrl = language === 'es' ? 'https://www.xprivo.com/about/es' : language === 'fr' ? 'https://www.xprivo.com/about/fr' : language === 'de' ? 'https://www.xprivo.com/about/de' : 'https://www.xprivo.com/about';
  const faqUrl = language === "en" ? "https://www.xprivo.com/mission/#faq" : `https://www.xprivo.com/mission/${language}#faq`;
  const privacySimpleUrl = language === 'es' ? 'https://www.xprivo.com/data/es' : language === 'fr' ? 'https://www.xprivo.com/data/fr' : language === 'de' ? 'https://www.xprivo.com/data/de' : 'https://www.xprivo.com/data';
  const feedbackUrl = language === 'es' ? 'https://www.xprivo.com/feedback/es' : language === 'fr' ? 'https://www.xprivo.com/feedback/fr' : language === 'de' ? 'https://www.xprivo.com/feedback/de' : 'https://www.xprivo.com/feedback';
  const impressumUrl = SETUP_CONFIG.imprintUrl;
  const helpUrl = 'https://www.xprivo.com/tutorials/xprivo-search';
  const handleShowPro = (e: React.MouseEvent) => {
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('showProOverlay'));
  };

  return (
    <>
      <div className="flex-1 flex flex-col items-center justify-end pb-[12vh] mt-16">
        <button
          onClick={onScrollToInfo}
          className="flex flex-col items-center gap-1.5 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
        >
          <span className="text-xs font-medium tracking-wide uppercase">{t('search_read_more')}</span>
          <ChevronDown size={20} />
        </button>
      </div>

      <div ref={infoRef} className="max-w-[1000px] mx-auto px-6 sm:px-8 pt-24 pb-24 space-y-28">
        <section className="flex flex-col md:flex-row items-center gap-10 md:gap-16">
          <div className="flex-1 order-1">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-4 tracking-tight">
              {t('search_section_privacy_title')}
            </h2>
            <p className="text-gray-600 dark:text-gray-400 leading-relaxed text-sm sm:text-base mb-8">
              {t('search_section_privacy_text')}
            </p>
            <div className="flex flex-wrap gap-3">
              <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700/50">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center">
                  <EyeOff className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('search_no_tracking')}</span>
              </div>
              <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700/50">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center">
                  <Ban className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('search_no_logging')}</span>
              </div>
              <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700/50">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center">
                  <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('search_no_ads')}</span>
              </div>
            </div>
          </div>
          <div className="flex-shrink-0 order-2 w-full max-w-[350px] h-auto aspect-square sm:w-52 sm:h-52 md:w-[350px] md:h-[350px]">
            <img
              src="/assets/appassets/xprivo-cat-shield-min.png"
              alt="Privacy Shield"
              className="w-full h-full object-contain drop-shadow-lg"
            />
          </div>
        </section>

        <section className="flex flex-col md:flex-row items-center gap-10 md:gap-16">
          <div className="flex-shrink-0 order-2 md:order-1 w-full max-w-[350px] h-auto aspect-square sm:w-52 sm:h-52 md:w-[350px] md:h-[350px]">
            <img
              src="/assets/appassets/xprivo-eu-vault-min.png"
              alt="European Vault"
              className="w-full h-full object-contain drop-shadow-lg"
            />
          </div>
          <div className="flex-1 order-1 md:order-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-4 tracking-tight">
              {t('search_section_european_title')}
            </h2>
            <p className="text-gray-600 dark:text-gray-400 leading-relaxed text-sm sm:text-base">
              {t('search_section_european_text')}
            </p>
          </div>
        </section>

        <section className="flex flex-col md:flex-row items-center gap-10 md:gap-16">
          <div className="flex-1 order-1">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-4 tracking-tight">
              {t('search_section_independent_title')}
            </h2>
            <p className="text-gray-600 dark:text-gray-400 leading-relaxed text-sm sm:text-base">
              {t('search_section_independent_text')}
            </p>
          </div>
          <div className="flex-shrink-0 order-2 w-full max-w-[350px] h-auto aspect-square sm:w-52 sm:h-52 md:w-[350px] md:h-[350px]">
            <img
              src="/assets/appassets/xprivo-mask-min.png"
              alt="Privacy Mask"
              className="w-full h-full object-contain drop-shadow-lg"
            />
          </div>
        </section>

        <section className="flex flex-col md:flex-row items-center gap-10 md:gap-16">
          <div className="flex-shrink-0 order-2 md:order-1 w-full max-w-[350px] h-auto aspect-square sm:w-52 sm:h-52 md:w-[350px] md:h-[350px]">
            <img
              src="/assets/appassets/xprivo-renewable-energy-eco-friendly.png"
              alt="Eco Friendly AI and Search"
              className="w-full h-full object-contain drop-shadow-lg"
            />
          </div>
          <div className="flex-1 order-1 md:order-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-4 tracking-tight">
             {t('searchlanding_sustainable_title')}
            </h2>
            <p className="text-gray-600 dark:text-gray-400 leading-relaxed text-sm sm:text-base">
              {t('searchlanding_sustainable_desc')}
            </p>
          </div>
        </section>

        <section className="flex flex-col justify-center items-center w-full pt-8 space-y-8">

          <button
            onClick={handleShowPro}
            className="group relative flex items-center gap-3 px-6 py-3.5 rounded-2xl bg-gray-900 dark:bg-gray-100 hover:bg-gray-800 dark:hover:bg-white text-white dark:text-gray-900 font-semibold text-sm transition-all duration-200 shadow-md hover:shadow-lg"
          >
            <div className="flex items-center gap-2.5">
              <Shield className="w-4 h-4 text-emerald-400 dark:text-emerald-600 flex-shrink-0" />
              <span>{t('search_pro_cta')}</span>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white/15 dark:bg-black/10 tracking-wider ml-1">PRO</span>
          </button>

          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 w-full sm:w-auto px-4">
            <a
              href={aboutUrl}
                  onClick={(e) => handleLinkClick(e, aboutUrl)}
              className="flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl bg-gray-900 hover:bg-gray-800 dark:bg-gray-100 dark:hover:bg-white text-white dark:text-gray-900 font-medium text-sm transition-all duration-200 shadow-sm hover:shadow"
            >
              <Info className="w-4 h-4" />
              <span>{t('general_about')}</span>
            </a>
            
            <a 
             href={privacySimpleUrl}
                  onClick={(e) => handleLinkClick(e, privacySimpleUrl)}
              className="flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl bg-gray-900 hover:bg-gray-800 dark:bg-gray-100 dark:hover:bg-white text-white dark:text-gray-900 font-medium text-sm transition-all duration-200 shadow-sm hover:shadow"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{t('general_privacy')}</span>
            </a>

            <a 
             href={helpUrl}
                  onClick={(e) => handleLinkClick(e, helpUrl)}
              className="flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl bg-gray-900 hover:bg-gray-800 dark:bg-gray-100 dark:hover:bg-white text-white dark:text-gray-900 font-medium text-sm transition-all duration-200 shadow-sm hover:shadow"
            >
              <BookCheck className="w-4 h-4" />
              <span>{t('general_help')}</span>
            </a>

            <a 
              href={faqUrl}
                  onClick={(e) => handleLinkClick(e, faqUrl)}
              className="flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/80 text-gray-700 dark:text-gray-300 font-medium text-sm transition-all duration-200 shadow-sm hover:shadow"
            >
              <HelpCircle className="w-4 h-4" />
              <span>{t('settings_faq')}</span>
            </a>
          </div>

        </section>
 
        
      </div>

      <footer className="max-w-[1000px] mx-auto px-6 sm:px-8 pb-10 pt-4"> 
        <div className="border-t border-gray-200 dark:border-gray-700/50 pt-8">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-8">
            <div className="flex items-center gap-2">

              <img src="/assets/logo/xprivo-search-black-icon.png" alt="xPrivo Search" className="w-6 h-6 rounded-lg block dark:hidden" /> 
  
              <img src="/assets/logo/xprivo-search-white-icon.png" alt="xPrivo Search" className="w-6 h-6 rounded-lg hidden dark:block" /> 
            
             <span className="text-[16px] font-garet font-normal text-gray-900 dark:text-white tracking-tight">
  xPrivo <span className="font-normal text-[14px]">Search</span>
</span>
              
            </div>

            <div className="flex flex-wrap gap-x-8 gap-y-4 text-sm">
              <div className="flex flex-col gap-2.5">
                <a
                  href={missionUrl}
                  onClick={(e) => handleLinkClick(e, missionUrl)}
                  className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  {t('footer_ourMission')}
                </a>
                <button
                  onClick={handleShowPro}
                  className="text-left text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  xPrivo PRO
                </button>
                
                <a
                  href={apiDocsUrl}
                  onClick={(e) => handleLinkClick(e, apiDocsUrl)}
                  className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  <Code size={13} /> API
                </a>
                
                <a
                  href={advertiseUrl}
                  onClick={(e) => handleLinkClick(e, advertiseUrl)}
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  {t('search_footer_advertise')}
                </a>
                <a
                  href={blogUrl}
                  onClick={(e) => handleLinkClick(e, blogUrl)}
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  {t('blog')}
                </a>
                <a
                  href={helpUrl}
                  onClick={(e) => handleLinkClick(e, helpUrl)}
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  {t('general_help')}
                </a>
              </div>

              <div className="flex flex-col gap-2.5">
                 <a
                  href={aboutUrl}
                  onClick={(e) => handleLinkClick(e, aboutUrl)}
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  {t('general_about')} 
                </a>
                <a
                  href={feedbackUrl}
                  onClick={(e) => handleLinkClick(e, feedbackUrl)}
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  {t('searchlanding_feedback')}
                </a>
                <a
                  href={privacySimpleUrl}
                  onClick={(e) => handleLinkClick(e, privacySimpleUrl)}
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  {t('general_privacy')}
                </a>
                {language === 'de' && (
                  <a
                    href={impressumUrl}
                    onClick={(e) => handleLinkClick(e, impressumUrl)}
                    className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                  >
                    {t('footer_imprint')}
                  </a>
                )}
                <a
                  href={termsOfServiceUrl}
                  onClick={(e) => handleLinkClick(e, termsOfServiceUrl)}
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  {t('common_termsOfService')}
                </a>
                <a
                  href={privacyPolicyUrl}
                  onClick={(e) => handleLinkClick(e, privacyPolicyUrl)}
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  {t('common_privacyPolicy')}
                </a>
              </div>

              <div className="flex flex-col gap-2.5">
                <a
                  href={githubUrl}
                  onClick={(e) => handleLinkClick(e, githubUrl)}
                  className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  <Github size={13} />
                  {t('footer_openSource')}
                </a>
                 <a 
                          href={redditUrl} 
                          onClick={(e) => handleLinkClick(e, redditUrl)} 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          aria-label="xPrivo Reddit"
                   className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                        >
                          <svg 
                            width="16" 
                            height="16" 
                            viewBox="0 0 24 24" 
                            fill="currentColor" 
                            aria-label="Reddit logo"
                          >
                            <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z" />
                          </svg>
                    {t('footer_community_reddit')}
                        </a>
                <button
                  onClick={() => setShowAddBusiness(true)}
                  className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  <Building2 size={13} />
                   {t('footer_add_business')} 
                </button>

                <a
                  href={enterpriseUrl}
                  onClick={(e) => handleLinkClick(e, enterpriseUrl)}
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  {t('for_enterprise')} <small>Teams</small>
                </a>
                
              </div>
            </div>
          </div>

          <div className="mt-8 text-[13px] text-gray-400 dark:text-gray-500">
            &copy; {new Date().getFullYear()} xPrivo
          </div>
        </div>
      </footer>

      {showAddBusiness && <AddBusinessModal onClose={() => setShowAddBusiness(false)} />}
    </>
  );
} 