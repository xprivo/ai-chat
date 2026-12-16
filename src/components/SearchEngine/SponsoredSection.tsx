import React, { useState, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { useTranslation } from '../../hooks/useTranslation';

export interface SponsoredSectionAd {
  id?: string;
  target_url: string;
  visible_url?: string;
  favicon?: string;
  image_url: string;
  sponsored_title?: string;
  advertiser_name?: string;
  spons?: boolean;
}

interface SponsoredSectionProps {
  ads: SponsoredSectionAd[];
  source: 'searchengine' | 'chat';
  maxAds?: number;
}

export function SponsoredSection({ ads, source, maxAds = 3 }: SponsoredSectionProps) {
  const { t } = useTranslation();
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());

  useEffect(() => {
    setFailedImages(new Set());
  }, [ads]);

  if (!ads || ads.length === 0) return null;

  const isMobile = Capacitor.isNativePlatform();

  const handleAdClick = async (e: React.MouseEvent, url: string) => {
    e.preventDefault();
    if (isMobile) {
      await Browser.open({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleImageError = (src: string) => {
    setFailedImages(prev => new Set(prev).add(src));
  };

  const visibleAds = ads.slice(0, maxAds);

  if (visibleAds.length === 0) return null;

  return (
    <div className="mt-4 max-w-2xl mx-auto px-4">
      <div className="flex flex-wrap items-center justify-center gap-3">
        {visibleAds.map((ad, index) => {
          const imageFailed = failedImages.has(ad.image_url);
          
          const rawName = ad.advertiser_name || ad.sponsored_title || ad.visible_url || '';
          const displayName = rawName.length > 23 ? `${rawName.substring(0, 23)}...` : rawName;

          return (
          <a
            key={`${ad.id || 'ad'}-${index}`}
            href={ad.target_url}
            onClick={(e) => handleAdClick(e, ad.target_url)}
            className="group flex flex-col items-center gap-1.5 no-underline"
            rel="noopener noreferrer"
          >
            <div className="w-12 h-12 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center transition-all group-hover:shadow-md group-hover:border-gray-300 dark:group-hover:border-gray-600">
              {ad.image_url && !imageFailed ? (
                <img
                  src={ad.image_url}
                  alt={ad.advertiser_name || ad.sponsored_title || ''}
                  className="w-full h-full object-contain p-1"
                  loading="lazy"
                  onError={() => handleImageError(ad.image_url)}
                />
              ) : (
                <span className="text-[18px] font-bold text-gray-400 dark:text-gray-500 select-none">
                  {(ad.advertiser_name || ad.sponsored_title || ad.visible_url || '?').charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <span className="text-[14px] font-light text-gray-600 dark:text-white group-hover:text-gray-900 dark:group-hover:text-gray-200 transition-colors text-center whitespace-nowrap">
              {displayName}
            </span>
          </a>
          );
        })}
      </div>
      <p className="text-center text-[11px] text-gray-400 dark:text-gray-500 mt-2.5">
        {t('sponsoredsection_footer_text')}
      </p>
    </div>
  );
}