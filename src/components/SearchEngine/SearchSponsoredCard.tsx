import React from 'react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { useTranslation } from '../../hooks/useTranslation';

interface SponsoredAd {
  id: string;
  sponsored_title: string;
  sponsored_desc_1: string;
  sponsored_desc_2: string;
  sponsored_notice: string;
  save_text: string;
  url: string;
  visible_url: string;
  image: string;
  svg: string;
  advertiser_name: string;
}

interface SearchSponsoredCardProps {
  ad: SponsoredAd;
}

export function SearchSponsoredCard({ ad }: SearchSponsoredCardProps) {
  const { t } = useTranslation();

  const handleClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (Capacitor.isNativePlatform()) {
      window.dispatchEvent(
        new CustomEvent('openInBrowser', {
          detail: {
            url: ad.url,
            title: ad.sponsored_title,
            description: ad.sponsored_desc_1,
            favicon: ad.image || '',
          },
        })
      );
    } else {
      window.open(ad.url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="py-3 border-b border-gray-100 dark:border-gray-800">
      <a
        href={ad.url}
        onClick={handleClick}
        className="block group"
      >
        <div className="flex items-center gap-2.5 mb-1">
          {ad.image ? (
            <div className="flex-shrink-0 w-7 h-7 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center overflow-hidden shadow-sm">
              <img src={ad.image} alt="" className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="flex-shrink-0 w-7 h-7 rounded-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center shadow-sm">
              <span className="text-[10px] text-gray-500 dark:text-gray-400">{t('search_ad_label')}</span>
            </div>
          )}
          <div className="min-w-0">
            {ad.visible_url ? (
              <>
                <p className="text-sm text-gray-900 dark:text-gray-200 truncate leading-tight">
                  {ad.visible_url}
                </p>
                <p className="text-xs font-bold text-gray-500 dark:text-gray-500 truncate leading-tight">
                  {t('search_ad_label')}
                </p>
              </>
            ) : (
              <p className="text-sm font-bold text-gray-900 dark:text-gray-200 truncate leading-tight">
                {t('search_ad_label')}
              </p>
            )}
          </div>
        </div>

        <h3 className="text-lg leading-snug font-normal text-blue-700 dark:text-blue-400 group-hover:underline mb-1">
          {ad.sponsored_title}
        </h3>

        <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
          {ad.sponsored_desc_1}
          {ad.sponsored_desc_2 && <> | {ad.sponsored_desc_2}</>}
        </p>
      </a>
    </div>
  );
}