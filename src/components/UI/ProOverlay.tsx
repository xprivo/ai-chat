import React, { useState, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';

import { X, Sparkles, Shield, Zap, Globe, Clock, Headphones as HeadphonesIcon, Loader2, Copy, Download, Key, CheckCircle, LogOut, Settings, User, TrendingUp, RefreshCwOff, ArrowBigUpDash, Eye, EyeOff, Crown, Search, ScanSearch, Cloud, Mic, Gift, Bitcoin, ShieldCheck, ChevronDown, ChevronUp, Maximize2 } from 'lucide-react';
import { Portal } from './Portal';
import { useTranslation } from '../../hooks/useTranslation';
import { KeyInputOverlay } from './KeyInputOverlay';
import { KeyGeneratedOverlay } from './KeyGeneratedOverlay';
import { AccountCreationOverlay } from './AccountCreationOverlay';
import { getProProductPrice, purchaseProSubscription, getAppUserID, checkProSubscriptionStatus, loginUserAnonym } from '../../utils/revenueCatDummy';
import { fetchQuotaInfo, QuotaInfo, fetchQuotaUpgradeInfo, QuotaUpgradeInfo } from '../../utils/quotaApi';
import { SETUP_CONFIG } from '../../config/setup';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { deactivateCloudSync } from '../../utils/cloudSync';
import { CloudSyncOverlay } from './CloudSyncOverlay';
import { getPricingV2 } from '../../utils/pricingV2';

interface ProOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  openLogin?: boolean;
  onSwitchToTeams?: () => void;
}

let cachedPrice: string | null = null;
let cachedDiscountedPrice: string | null = null;
let cachedWebReduction: number | null = null;
let cachedProRequests: string | null = null;
let cachedProRegularRequests: string | null = null;
let cachedProDeepsearchRequests: string | null = null;
let cachedProApiCredits: string | null = null;
let cachedAcceptCrypto = false;

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export function ProOverlay({ isOpen, onClose, openLogin, onSwitchToTeams }: ProOverlayProps) {
  const { t, language } = useTranslation();
  const [showKeyInput, setShowKeyInput] = useState(false);
  useEffect(() => {
    if (isOpen && openLogin) setShowKeyInput(true);
  }, [isOpen, openLogin]);
  const [showKeyGenerated, setShowKeyGenerated] = useState(false);
  const [showAccountCreation, setShowAccountCreation] = useState(false);
  const [showCloudSyncAfterActivation, setShowCloudSyncAfterActivation] = useState(false);
  const [generatedKey, setGeneratedKey] = useState('');
  const [isLoadingKey, setIsLoadingKey] = useState(false);
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [showRevealKey, setShowRevealKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState('');
  const [keyCopied, setKeyCopied] = useState(false);
  
  const [showApiVoucher, setShowApiVoucher] = useState(false);
  const [apiVoucherCopied, setApiVoucherCopied] = useState(false);
  
  const [subscriberId, setSubscriberId] = useState<string | null>(null);
  const [isProUser, setIsProUser] = useState(false);

  const [isMobile, setIsMobile] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
const [isFossAndroid, setIsFossAndroid] = useState(false);
  const [price, setPrice] = useState<string | null>(null);
  const [discountedPrice, setDiscountedPrice] = useState<string | null>(cachedDiscountedPrice);
  const [webReduction, setWebReduction] = useState<number>(cachedWebReduction || 0);
  const [webReductionDays, setWebReductionDays] = useState<number | null>(null);
  const [webReductionMonths, setWebReductionMonths] = useState<number>(0);
  const [proRequestsCount, setProRequestsCount] = useState<number>(Number(cachedProRequests) || 50);
  const [proRegularRequestsCount, setProRegularRequestsCount] = useState<number>(Number(cachedProRegularRequests) || 1500);
  const [proDeepsearchRequestsCount, setProDeepsearchRequestsCount] = useState<number>(Number(cachedProDeepsearchRequests) || 50);
  const [proApiCredits, setProApiCredits] = useState<number>(Number(cachedProApiCredits) || 0);
  const [acceptCrypto, setAcceptCrypto] = useState<boolean>(cachedAcceptCrypto);
  const [plansVisible, setPlansVisible] = useState<'both' | 'pro' | 'ultra'>('both');
  const [ultraInfo, setUltraInfo] = useState<{ price: string; discounted: string; regular: number; pro: number; deep: number; credits: number; ctxPct: number; reduction: number; days: number | null; months: number } | null>(null);
  const [upgradingPlan, setUpgradingPlan] = useState<'pro' | 'ultra' | null>(null);
  const [isWide, setIsWide] = useState<boolean>(() => typeof window === 'undefined' || !window.matchMedia ? true : window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setIsWide(mq.matches);
    on();
    mq.addEventListener ? mq.addEventListener('change', on) : mq.addListener(on);
    return () => { mq.removeEventListener ? mq.removeEventListener('change', on) : mq.removeListener(on); };
  }, []);
  const [expandedPlans, setExpandedPlans] = useState<{ pro: boolean; ultra: boolean }>({ pro: false, ultra: false });
  const [isLoadingPrice, setIsLoadingPrice] = useState(true);
  const [quotaInfo, setQuotaInfo] = useState<QuotaInfo | null>(null);
  const [isLoadingQuota, setIsLoadingQuota] = useState(false);
  const [isTopupLoading, setIsTopupLoading] = useState(false);
  const [topupInfo, setTopupInfo] = useState<QuotaUpgradeInfo | null>(null);

  const privacyPolicyUrl = SETUP_CONFIG.privacyPolicyUrl;
  const termsOfServiceUrl = SETUP_CONFIG.termsOfServiceUrl;
  
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      const platform = Capacitor.getPlatform();
      if (platform === 'ios') {
        setIsMobile(true);
      } else if (platform === 'android') {
        setIsAndroid(true);
        if (SETUP_CONFIG.isFoss) {
          setIsFossAndroid(true);
        } else {
          setIsMobile(true);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const fetchPriceAndRequests = async () => {
      if (cachedPrice) setPrice(cachedPrice);
      if (cachedProRequests) setProRequestsCount(Number(cachedProRequests));

      const apiFetchPromise = getPricingV2('pro');

      let storeFetchPromise = Promise.resolve(null);
      if (isMobile) {
        storeFetchPromise = getProProductPrice().catch((err) => {
          console.error('Error fetching App Store price:', err);
          return null;
        });
      }

      try {
        const [apiData, appStorePrice] = await Promise.all([apiFetchPromise, storeFetchPromise]);

        if (apiData) {
          const pv = apiData.plans_visible;
          if (pv === 'both' || pv === 'pro' || pv === 'ultra') setPlansVisible(pv);
          if (apiData.ultra_available === true && typeof apiData.ultra_full_price === 'string') {
            setUltraInfo({
              price: apiData.ultra_full_price as string,
              discounted: String(apiData.ultra_discounted_price || apiData.ultra_full_price),
              regular: Number(apiData.ultra_regular_requests) || 0,
              pro: Number(apiData.ultra_requests) || 0,
              deep: Number(apiData.ultra_deepsearch_requests) || 0,
              credits: Number(apiData.ultra_api_additional_credits) || 0,
              ctxPct: Number(apiData.ultra_context_bonus_percent) || 50,
              reduction: Number(apiData.ultra_web_reduction_percentage) || 0,
              days: typeof apiData.ultra_web_reduction_days_left === 'number' ? apiData.ultra_web_reduction_days_left : null,
              months: Number(apiData.ultra_web_reduction_months) || 0,
            });
          } else {
            setUltraInfo(null);
          }
        }

        if (apiData && typeof apiData.accept_crypto === 'boolean') {
          setAcceptCrypto(apiData.accept_crypto);
          cachedAcceptCrypto = apiData.accept_crypto;
        }

        if (isMobile) {
          if (appStorePrice) {
            setPrice(appStorePrice);
            cachedPrice = appStorePrice;
          } else if (!cachedPrice) {
            setPrice('8€');
          }

          if (apiData) {
            if (apiData.pro_requests) {
              setProRequestsCount(apiData.pro_requests);
              cachedProRequests = apiData.pro_requests;
            }
            if (apiData.pro_regular_requests) {
              setProRegularRequestsCount(apiData.pro_regular_requests);
              cachedProRegularRequests = apiData.pro_regular_requests;
            }
            if (apiData.pro_deepsearch_requests) {
              setProDeepsearchRequestsCount(apiData.pro_deepsearch_requests);
              cachedProDeepsearchRequests = apiData.pro_deepsearch_requests;
            }
            if (apiData.pro_api_additional_credits !== undefined) {
              setProApiCredits(Number(apiData.pro_api_additional_credits));
              cachedProApiCredits = apiData.pro_api_additional_credits;
            }
          }
        } else {
          if (apiData) {
            if (apiData.full_price) {
              setPrice(apiData.full_price);
              cachedPrice = apiData.full_price;
            }
            if (apiData.discounted_price) {
              setDiscountedPrice(apiData.discounted_price);
              cachedDiscountedPrice = apiData.discounted_price;
            }
            if (apiData.web_reduction_percentage !== undefined) {
              setWebReduction(Number(apiData.web_reduction_percentage));
              cachedWebReduction = Number(apiData.web_reduction_percentage);
            }
            setWebReductionDays(typeof apiData.web_reduction_days_left === 'number' ? apiData.web_reduction_days_left : null);
            setWebReductionMonths(Number(apiData.web_reduction_months) || 0);
            if (apiData.pro_requests) {
              setProRequestsCount(apiData.pro_requests);
              cachedProRequests = apiData.pro_requests;
            }
            if (apiData.pro_regular_requests) {
              setProRegularRequestsCount(apiData.pro_regular_requests);
              cachedProRegularRequests = apiData.pro_regular_requests;
            }
            if (apiData.pro_deepsearch_requests) {
              setProDeepsearchRequestsCount(apiData.pro_deepsearch_requests);
              cachedProDeepsearchRequests = apiData.pro_deepsearch_requests;
            }
            if (apiData.pro_api_additional_credits !== undefined) {
              setProApiCredits(Number(apiData.pro_api_additional_credits));
              cachedProApiCredits = apiData.pro_api_additional_credits;
            }
          } else if (!cachedPrice) {
            setPrice('8€');
          }
        }

      } catch (error) {
        console.error('Error in fetch sequence:', error);
        if (!cachedPrice) setPrice('8€');
      } finally {
        setIsLoadingPrice(false);
      }
    };

    fetchPriceAndRequests();
  }, [isOpen, isMobile]);

  React.useEffect(() => {
    const loadProStatus = async () => {
      const proKey = await capacitorStorage.getItem('pro_key');
      setIsProUser(!!proKey);
    };

    const handleProStatusChange = () => {
      loadProStatus();
    };

    window.addEventListener('accountStatusChanged', handleProStatusChange);
    window.addEventListener('storage', handleProStatusChange);
    loadProStatus();

    return () => {
      window.removeEventListener('accountStatusChanged', handleProStatusChange);
      window.removeEventListener('storage', handleProStatusChange);
    };
  }, []);

React.useEffect(() => {
    if (isOpen) {
      setShowRevealKey(false);
      setRevealedKey('');
      setKeyCopied(false);
      (async () => {
        const proKey = await capacitorStorage.getItem('pro_key');
        setIsProUser(!!proKey);
      })();
    }
  }, [isOpen]);

  React.useEffect(() => {
    const loadQuotaInfo = async () => {
      if (isOpen && isProUser) {
        const proKey = await capacitorStorage.getItem('pro_key');
        if (proKey) {
          setIsLoadingQuota(true);
          const quota = await fetchQuotaInfo(proKey);
          setQuotaInfo(quota);
          setIsLoadingQuota(false);
        }
      }
    };

    loadQuotaInfo();
  }, [isOpen, isProUser]);

  const handleLinkClick = async (event: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    event.preventDefault();
    if (isMobile || isFossAndroid) {
      await Browser.open({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleRevealKey = async () => {
    if (showRevealKey) {
      setShowRevealKey(false);
      setRevealedKey('');
      return;
    }
    const proKey = await capacitorStorage.getItem('pro_key');
    setRevealedKey(proKey || '');
    setShowRevealKey(true);
  };

  const handleCopyRevealedKey = async () => {
    try {
      await navigator.clipboard.writeText(revealedKey);
      setKeyCopied(true);
      setTimeout(() => setKeyCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy key:', error);
    }
  };

  const handleCopyApiVoucher = async () => {
    if (quotaInfo?.api_voucher_code) {
      try {
        await navigator.clipboard.writeText(quotaInfo.api_voucher_code);
        setApiVoucherCopied(true);
        setTimeout(() => setApiVoucherCopied(false), 2000);
      } catch (error) {
        console.error('Failed to copy API voucher:', error);
      }
    }
  };

  const handleLoadTopup = async () => {
    const proKey = await capacitorStorage.getItem('pro_key');
    if (!proKey) return;
    setIsTopupLoading(true);
    const data = await fetchQuotaUpgradeInfo(proKey);
    setTopupInfo(data);
    setIsTopupLoading(false);
  };
  
  const handleLogout = async () => {
    await deactivateCloudSync();

    await capacitorStorage.removeItem('pro_key');
    await capacitorStorage.removeItem('pro_subscription_type');
    localStorage.removeItem('pro_key');
    localStorage.removeItem('pro_subscription_type');
    document.cookie = 'pro_key=; path=/; max-age=0';

    await capacitorStorage.setItem('accountStatus', 'free');
    localStorage.setItem('accountStatus', 'free');
    window.dispatchEvent(new CustomEvent('accountStatusChanged', {
      detail: { isSignedUp: false }
    }));
    window.dispatchEvent(new Event('storage'));

    setIsProUser(false);
    setQuotaInfo(null);
    onClose();
  };

  const handleManageSubscription = async () => {
    const proKey = await capacitorStorage.getItem('pro_key');
    window.open(`https://www.xprivo.com/auth/manage?id=${proKey || ''}`, '_blank');
  };

  const handleTryNow = () => {
    localStorage.setItem('accountStatus', 'pro');
    window.dispatchEvent(new CustomEvent('accountStatusChanged', {
      detail: { isSignedUp: true }
    }));
    window.dispatchEvent(new Event('storage'));
    onClose();
  };

  const handleTryPlus = () => {
    window.dispatchEvent(new CustomEvent('showPremiumOverlay', {
      detail: { type: 'premium_suggestion' }
    }));
    onClose();
  };

  const handleUpgradeToPro = async (plan: 'pro' | 'ultra' = 'pro') => {
    setUpgradingPlan(plan);
    if (isMobile) {
      setIsUpgrading(true);
      try {
        const appUserID = await getAppUserID();

        if (!appUserID) {
          throw new Error('Failed to get user ID');
        }

        const loginSuccess = await loginUserAnonym(appUserID);

        if (!loginSuccess) {
          throw new Error('Failed to login with anonymous id');
        }

        const hasActiveSubscription = await checkProSubscriptionStatus();

        if (hasActiveSubscription) {
          setIsUpgrading(false);
          onClose();

          await delay(100);

          setIsLoadingKey(true);
          setGeneratedKey('');
          setShowKeyGenerated(true);

          await delay(2000);

          const checkSubscriberResponse = await fetch('https://www.xprivo.com/auth/checknewsubscriber', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ subscriber_id: appUserID })
          });

          if (!checkSubscriberResponse.ok) {
            throw new Error('Failed to retrieve account key');
          }

          const checkSubscriberData = await checkSubscriberResponse.json();
          const proKey = checkSubscriberData.pro_key;

          if (!proKey) {
            throw new Error('No pro key received');
          }

          setGeneratedKey(proKey);
          setIsLoadingKey(false);
          return;
        }

        const result = await purchaseProSubscription();

        if (result.success && result.customerInfo) {
          const entitlements = result.customerInfo.entitlements.active;

          if ('pro' in entitlements) {
            setIsUpgrading(false);
            onClose();

            await delay(100);

            setIsLoadingKey(true);
            setGeneratedKey('');
            setShowKeyGenerated(true);

            await delay(4000);

            if (!appUserID) {
              throw new Error('No subscriber ID available');
            }

            const fetchKey = async () => {
              let response;
              try {
                response = await fetch('https://www.xprivo.com/auth/checknewsubscriber', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json'
                  },
                  body: JSON.stringify({ subscriber_id: appUserID })
                });
              } catch (networkError: any) {
                // console.error('[Purchase] Network error name:', networkError.name); | V5
                throw new Error('Network error: Could not reach server');
              }

              if (!response.ok) {
                let errorBody = '';
                try {
                  errorBody = await response.text();
                  // console.error('[Purchase] Server error response body:', errorBody); | V5
                } catch (e) {
                  console.error('[Purchase] Could not read error response body');
                }
                throw new Error(`Server error (Status: ${response.status})`);
              }
              return response.json();
            };

            let checkSubscriberData;
            try {
              checkSubscriberData = await fetchKey();
            } catch (error: any) {
              console.warn(`[Purchase] First attempt failed (${error.message}). Waiting before retry.`);

              await delay(10000);

              // console.log('[Purchase] Retrying fetch...'); | V5

              checkSubscriberData = await fetchKey();
            }

            const proKey = checkSubscriberData.pro_key;

            if (!proKey) {
              throw new Error('No pro key received');
            }

            setGeneratedKey(proKey);
            setIsLoadingKey(false);
          } else {
            alert('Purchase was successful. If you are not upgraded to PRO, please contact us!');
          }
        } else if (result.error === 'User cancelled') {
          // console.log('User cancelled the purchase'); | V5
        } else {
        }
      } catch (error) {
        console.error('Purchase error:', error);
        setShowAccountCreation(false);
        setShowKeyGenerated(false);
        setIsLoadingKey(false);
        alert(t('purchase_error'));
      } finally {
        setIsUpgrading(false);
        setUpgradingPlan(null);
      }
    } else {
      setIsUpgrading(true);
      if (isFossAndroid) {
        await Browser.open({ url: 'https://www.xprivo.com/auth/pro-init' + (plan === 'ultra' ? '?plan=ultra' : '') });
        setIsUpgrading(false);
      } else {
        window.location.href = 'https://www.xprivo.com/auth/pro-init' + (plan === 'ultra' ? '?plan=ultra' : '');
      }
    }
  };

  const handleKeyInputSuccess = (key: string) => {
    document.cookie = `pro_key=${key}; path=/; max-age=${365 * 24 * 60 * 60}`;

    localStorage.setItem('accountStatus', 'pro');
    window.dispatchEvent(new CustomEvent('accountStatusChanged', {
      detail: { isSignedUp: true }
    }));
    window.dispatchEvent(new Event('storage'));

    setShowKeyInput(false);
    onClose();
    setShowCloudSyncAfterActivation(true);
  };

  const handleKeyGeneratedClose = async (proKey: string) => {
    await capacitorStorage.setItem('pro_key', proKey);
    await capacitorStorage.setItem('accountStatus', 'pro');
    const subType = isAndroid ? 'android_iap' : 'ios_iap';
    await capacitorStorage.setItem('pro_subscription_type', subType);
    localStorage.setItem('pro_key', proKey);
    localStorage.setItem('accountStatus', 'pro');
    localStorage.setItem('pro_subscription_type', subType);
    document.cookie = `pro_key=${proKey}; path=/; max-age=${365 * 24 * 60 * 60}`;

    window.dispatchEvent(new CustomEvent('accountStatusChanged', {
      detail: { isSignedUp: true }
    }));
    window.dispatchEvent(new Event('storage'));

    setIsProUser(true);
    setShowKeyGenerated(false);
    onClose();
    setShowCloudSyncAfterActivation(true);
  };

  return (
    <>
      {isOpen && isProUser && (
        <Portal>
      <div className="fixed inset-0 z-[10003] flex items-center justify-center p-4" style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))'
      }}>
        <div className="absolute inset-0 bg-gradient-to-br from-black/60 via-black/50 to-black/60 backdrop-blur-sm" onClick={onClose}></div>

        <div
          className="relative bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-[1000px] max-w-full max-h-[85vh] overflow-y-auto border border-gray-200 dark:border-gray-700"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={onClose}
            className="absolute top-4 right-4 z-20 w-10 h-10 flex items-center justify-center aspect-square flex-shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors bg-white/80 dark:bg-gray-800/80 rounded-full backdrop-blur-sm"
          >
            <X size={20} />
          </button>

          <div className="p-6 text-center">
            <div className="flex justify-center mb-5">
              <div className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-gradient-to-r from-gray-900 to-gray-800 dark:from-white dark:to-gray-200 rounded-full shadow-lg border border-gray-700/50 dark:border-white/20">
                <Crown className="w-4 h-4 text-yellow-400 dark:text-yellow-600" />
                <span className="text-xs font-bold tracking-widest uppercase text-white dark:text-gray-900 mt-0.5">
                  {quotaInfo?.plan_tier === 'ultra' ? 'PRO Ultra' : 'PRO'}</span>   
                 {quotaInfo?.is_team_member && (
                  <span className="text-xs font-bold tracking-widest uppercase text-white dark:text-gray-900 mt-0.5">
                    (Team)
                  </span>
                  )}
              </div>
            </div>

            {quotaInfo?.is_team_member ? (
              <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-6 hyphens-none">
                {quotaInfo.team_role === 'admin' ? t('pro_overlay_team_admin') : t('pro_overlay_team_member')}
              </h2>
            ) : (
              <>
                <p className="text-gray-600 dark:text-gray-400 text-sm mb-6 hyphens-none">
                  {t('pro_statusModal_description_v5')}
                </p>
              </>
            )}

            {isLoadingQuota ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-8">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex flex-col items-center justify-center py-6 px-3 bg-gray-50 dark:bg-gray-800/50 rounded-2xl animate-pulse">
                    <div className="w-6 h-6 bg-gray-200 dark:bg-gray-700 rounded-full mb-3"></div>
                    <div className="w-12 h-6 bg-gray-200 dark:bg-gray-700 rounded mb-2"></div>
                    <div className="w-16 h-3 bg-gray-200 dark:bg-gray-700 rounded"></div>
                  </div>
                ))}
              </div>
            ) : quotaInfo ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-8">
                <div className="flex flex-col items-center justify-center py-5 px-3 bg-white dark:bg-gray-800/80 rounded-2xl border border-gray-100 dark:border-gray-700/50 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.1)] dark:shadow-none hover:shadow-md transition-shadow relative overflow-hidden group">
                  <div className="absolute -top-6 -right-6 w-16 h-16 bg-blue-500/10 rounded-full blur-xl group-hover:bg-blue-500/20 transition-colors"></div>
                  <TrendingUp className="w-5 h-5 text-blue-500 mb-2.5" />
                  <div className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white">
                    {(quotaInfo.requests_remaining || 0).toLocaleString()}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest text-center mt-1.5">
                    {t('quota_requests_remaining')}
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center py-5 px-3 bg-white dark:bg-gray-800/80 rounded-2xl border border-gray-100 dark:border-gray-700/50 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.1)] dark:shadow-none hover:shadow-md transition-shadow relative overflow-hidden group">
                  <div className="absolute -top-6 -right-6 w-16 h-16 bg-amber-500/10 rounded-full blur-xl group-hover:bg-amber-500/20 transition-colors"></div>
                  <Zap className="w-5 h-5 text-amber-500 mb-2.5" />
                  <div className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white">
                    {(quotaInfo.pro_requests_remaining || 0).toLocaleString()}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest text-center mt-1.5">
                    {t('quota_pro_requests_remaining')}
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center py-5 px-3 bg-white dark:bg-gray-800/80 rounded-2xl border border-gray-100 dark:border-gray-700/50 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.1)] dark:shadow-none hover:shadow-md transition-shadow relative overflow-hidden group">
                  <div className="absolute -top-6 -right-6 w-16 h-16 bg-purple-500/10 rounded-full blur-xl group-hover:bg-purple-500/20 transition-colors"></div>
                  <ScanSearch className="w-5 h-5 text-purple-500 mb-2.5" />
                  <div className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white">
                    {(quotaInfo.deep_requests || 0).toLocaleString()}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest text-center mt-1.5 leading-tight">
                    {t('pro_overlay_remaining_deep_search')}
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center py-5 px-3 bg-white dark:bg-gray-800/80 rounded-2xl border border-gray-100 dark:border-gray-700/50 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.1)] dark:shadow-none hover:shadow-md transition-shadow relative overflow-hidden group">
                  <div className="absolute -top-6 -right-6 w-16 h-16 bg-teal-500/10 rounded-full blur-xl group-hover:bg-teal-500/20 transition-colors"></div>
                  <Clock className="w-5 h-5 text-teal-500 mb-2.5" />
                  <div className="text-base sm:text-lg font-black text-gray-900 dark:text-white mt-1">
                    {quotaInfo.expires ? new Date(quotaInfo.expires * 1000).toLocaleDateString('de-DE', {
                      day: '2-digit',
                      month: '2-digit',
                      year: '2-digit',
                    }) : '-'}
                  </div>
                 <div className="text-[10px] sm:text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest text-center mt-1.5 flex flex-col items-center gap-1.5">
  <span 
    className={
      quotaInfo.status === 'renews' 
        ? ""
        : "inline-flex items-center justify-center text-center px-2.5 py-1 leading-snug bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/50 rounded-md"
    }
  >
    {quotaInfo.status === 'renews' ? t('quota_renews') : t('quota_ends')}
  </span>
  {quotaInfo.expired && (
    <span className="text-red-500 flex items-center gap-1">
      <RefreshCwOff className="w-3 h-3 flex-shrink-0" />
      {t('quota_expired')}
    </span>
  )}
</div>
               </div>
              </div>
            ) : null}

            {quotaInfo && !quotaInfo.is_team_member && topupInfo && (
              <div className="mb-6">
                <div className="p-4 sm:p-5 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-700/50 max-w-md mx-auto relative overflow-hidden text-left">
                  <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-amber-500"></div>
                  <h4 className="font-bold text-gray-900 dark:text-white mb-4 text-center text-sm uppercase tracking-wider">{t('pro_overlay_topup_package')}</h4>
                  
                  <div className="space-y-2.5 mb-5">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-blue-500"/> {t('pro_overlay_standard_requests')}</span>
                      <span className="font-bold text-gray-900 dark:text-white">+{topupInfo.requests.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2"><Zap className="w-4 h-4 text-amber-500"/> {t('pro_overlay_pro_requests')}</span>
                      <span className="font-bold text-gray-900 dark:text-white">+{topupInfo.pro_requests.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2"><Search className="w-4 h-4 text-purple-500"/> {t('pro_overlay_deep_search')}</span>
                      <span className="font-bold text-gray-900 dark:text-white">+{topupInfo.deep_requests.toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="bg-amber-100/50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-400 text-[11px] p-3 rounded-xl mb-5 text-center font-medium leading-relaxed border border-amber-200/50 dark:border-amber-800/30">
                   {t('pro_overlay_topup_warning')}
                  </div>

                  <div className="flex items-center justify-between mt-2 pt-4 border-t border-gray-200 dark:border-gray-700/50">
                    <div className="flex flex-col">
                      <span className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">{t('pro_overlay_price_excl_vat')}</span>
                      <span className="text-xl font-black text-gray-900 dark:text-white">{topupInfo.price}</span>
                    </div>
                    <button
                      onClick={(e) => handleLinkClick(e as any, topupInfo.checkout_url)}
                      className="px-6 py-2.5 bg-gray-900 hover:bg-black dark:bg-white dark:hover:bg-gray-100 text-white dark:text-gray-900 text-sm font-bold rounded-xl transition-transform active:scale-95 shadow-lg"
                    >
                      {t('pro_overlay_checkout')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3">

             {quotaInfo && quotaInfo.has_api_voucher && (
                <div className="flex flex-col w-full mb-2">
                  <button
                    onClick={() => setShowApiVoucher(!showApiVoucher)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg transition-colors"
                  >
                    <Gift className="w-4 h-4 flex-shrink-0" />
                    <span className="hyphens-none">{t('pro_overlay_api_credits_btn', { amount: quotaInfo.api_voucher_amount })}</span>
                  </button>

                  {showApiVoucher && (
                    <div className="mt-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-lg p-3 border border-indigo-200 dark:border-indigo-800 animate-in fade-in slide-in-from-top-2 duration-200">
                      <p className="text-sm text-indigo-800 dark:text-indigo-300 mb-2 font-medium">
                       {t('pro_overlay_api_voucher_desc')}
                      </p>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 min-w-0 bg-white dark:bg-gray-900 border border-indigo-200 dark:border-indigo-700 rounded-lg px-3 py-2 font-mono text-xs text-gray-900 dark:text-white break-all">
                          {(quotaInfo as any).api_voucher_code}
                        </div>
                        <button
                          onClick={handleCopyApiVoucher}
                          className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 bg-indigo-100 dark:bg-indigo-800 hover:bg-indigo-200 dark:hover:bg-indigo-700 text-indigo-700 dark:text-indigo-300 rounded-lg transition-colors text-sm font-medium"
                        >
                          {apiVoucherCopied ? <CheckCircle className="w-4 h-4 flex-shrink-0 text-green-500" /> : <Copy className="w-4 h-4 flex-shrink-0" />}
                          <span className="hyphens-none">{apiVoucherCopied ? t('copied') : t('copy')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {quotaInfo && !quotaInfo.is_team_member && !topupInfo && (
                <div className="flex flex-col w-full">
                  <button
                    onClick={handleLoadTopup}
                    disabled={isTopupLoading || isMobile || SETUP_CONFIG.isFoss}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-75 disabled:cursor-not-allowed"
                  >
                    {isTopupLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
                    ) : (
                      <Zap className="w-4 h-4 flex-shrink-0" />
                    )}
                    <span className="hyphens-none">{t('pro_overlay_topup_btn')}{(isMobile || SETUP_CONFIG.isFoss) ? '*' : ''}</span>
                  </button>
                  {(isMobile || SETUP_CONFIG.isFoss) && (
                    <span className="text-[10px] text-gray-500 dark:text-gray-400 mt-1 font-medium text-center">
                      {t('pro_overlay_topup_mobile_note')}
                    </span>
                  )}
                </div>
              )}

              {quotaInfo?.team_role === 'member' ? (
                <div className="p-4 ml-4 mr-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800 rounded-lg">
                  <p className="text-sm text-blue-700 dark:text-blue-300 text-center font-medium hyphens-none">
                   {t('pro_overlay_team_managed')}
                  </p>
                </div>
              ) : isMobile ? (
                <div className="p-4 ml-4 mr-4 bg-gray-100 dark:bg-gray-800 rounded-lg">
                  <p className="text-sm text-gray-600 dark:text-gray-400 hyphens-none">
                    {t('subscription_management_text')}
                  </p>
                </div>
              ) : (
                <>
                  <button
                    onClick={handleManageSubscription}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors"
                  >
                    <Settings className="w-4 h-4 flex-shrink-0" />
                    <span className="hyphens-none">{t('pro_statusModal_manageButton')}</span>
                  </button>
                </>
              )}


              <button
                onClick={handleRevealKey}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 font-semibold rounded-lg transition-colors"
              >
                {showRevealKey ? <EyeOff className="w-4 h-4 flex-shrink-0" /> : <Eye className="w-4 h-4 flex-shrink-0" />}
                <span className="hyphens-none">{t('pro_statusModal_revealKeyButton')}</span>
              </button>

              {showRevealKey && revealedKey && (
                <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 border border-gray-200 dark:border-gray-700">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 font-mono text-xs text-gray-900 dark:text-white break-all">
                      {revealedKey}
                    </div>
                    <button
                      onClick={handleCopyRevealedKey}
                      className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-lg transition-colors text-sm font-medium"
                    >
                      {keyCopied ? <CheckCircle className="w-4 h-4 flex-shrink-0 text-green-500" /> : <Copy className="w-4 h-4 flex-shrink-0" />}
                      <span className="hyphens-none">{keyCopied ? t('copied_confirmation') : t('copy_key_action')}</span>
                    </button>
                  </div>
                </div>
              )}

              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 font-semibold rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4 flex-shrink-0" />
                <span className="hyphens-none">{t('pro_statusModal_logoutButton')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
      )}

      {isOpen && !isProUser && (() => {
        const isNative = Capacitor.isNativePlatform();
        const ultraAvailable = !isNative && !!ultraInfo && plansVisible !== 'pro';
        const proAvailable = isNative || plansVisible !== 'ultra' || !ultraAvailable;
        const plans: Array<'pro' | 'ultra'> = [];
        if (proAvailable) plans.push('pro');
        if (ultraAvailable) plans.push('ultra');
        const COLLAPSED_COUNT = 4;

        const featuresFor = (plan: 'pro' | 'ultra') => {
          const u = plan === 'ultra' && ultraInfo;
          const regular = u ? ultraInfo!.regular : proRegularRequestsCount;
          const proReq = u ? ultraInfo!.pro : proRequestsCount;
          const deep = u ? ultraInfo!.deep : proDeepsearchRequestsCount;
          return [
            { icon: ArrowBigUpDash, bg: 'bg-blue-600', title: t('upgrade_pro_feature1_title_dyn', { proRegularRequestsCount: regular }), desc: t('upgrade_pro_feature1_description') },
            { icon: Zap, bg: 'bg-blue-600', title: t('upgrade_pro_feature5_title', { proRequestsCount: proReq }), desc: t('upgrade_pro_feature5_description') },
            { icon: ScanSearch, bg: 'bg-purple-600', title: t('pro_overlay_deep_search_title'), desc: `${t('pro_overlay_deep_search_desc')} ${t('upgrade_pro_feature_deep_limit', { proDeepsearchRequestsCount: deep })}` },
            { icon: Cloud, bg: 'bg-teal-600', title: t('pro_overlay_secure_cloud_title'), desc: t('pro_overlay_secure_cloud_desc') },
            { icon: Shield, bg: 'bg-green-600', title: t('upgrade_pro_feature2_title'), desc: t('upgrade_pro_feature2_description') },
            { icon: X, bg: 'bg-blue-600', title: t('upgrade_pro_feature3_title'), desc: t('upgrade_pro_feature3_description') },
            { icon: Mic, bg: 'bg-rose-600', title: t('pro_overlay_audio_input_title'), desc: t('pro_overlay_audio_input_desc') },
            { icon: ShieldCheck, bg: 'bg-emerald-600', title: t('pro_overlay_zerotrust_title'), desc: t('pro_overlay_zerotrust_desc') },
          ];
        };

        const fmtWhen = (d: number) => { try { return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(d, 'day'); } catch { return String(d); } };
        const fmtMonths = (n: number) => { try { return new Intl.NumberFormat(language, { style: 'unit', unit: 'month', unitDisplay: 'long' }).format(n); } catch { return String(n); } };
        const renderReductionNote = (full: string | null, reduction: number, days: number | null, months: number) => {
          if (isMobile || reduction <= 0 || (days === null && months <= 0)) return null;
          return (
            <div className="mt-1.5 space-y-0.5">
              {days !== null && (
                <div className="text-xs hyphens-none">
                  <span className="font-semibold text-red-600 dark:text-red-400">{t('plan_offer_limited')}</span>
                  <span className="mx-1.5 text-gray-300 dark:text-gray-600">|</span>
                  <span className="text-gray-500 dark:text-gray-400">{t('plan_offer_ends', { when: fmtWhen(days) })}</span>
                </div>
              )}
              {months > 0 && (
                <div className="text-[11px] text-gray-400 dark:text-gray-500 hyphens-none">
                  {months === 1
                    ? t('plan_reduction_one_month', { price: full || '', perMonth: t('per_month') })
                    : t('plan_reduction_months', { duration: fmtMonths(months), price: full || '', perMonth: t('per_month') })}
                </div>
              )}
            </div>
          );
        };

        const renderPrice = (full: string | null, disc: string | null, reduction: number) => {
          if (isLoadingPrice) {
            return (
              <div className="flex items-baseline gap-1 h-14">
                <div className="h-10 w-24 bg-gray-200 dark:bg-gray-700 rounded animate-pulse"></div>
                <div className="h-6 w-16 bg-gray-200 dark:bg-gray-700 rounded animate-pulse"></div>
              </div>
            );
          }
          if (!isMobile && reduction > 0 && disc) {
            return (
              <div className="flex flex-col h-14 justify-center">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-lg font-bold text-gray-400 dark:text-gray-500 line-through decoration-red-500/70 decoration-2">{full}</span>
                  <span className="px-2 py-0.5 bg-gradient-to-r from-green-500 to-emerald-600 text-white text-[11px] font-black uppercase tracking-wider rounded-md">-{reduction}%</span>
                </div>
                <div className="flex items-baseline">
                  <span className="text-4xl font-extrabold tracking-tight text-gray-900 dark:text-white">{disc}</span>
                  <span className="ml-1.5 text-base font-semibold text-gray-500 dark:text-gray-400 hyphens-none">/{t('per_month')}*</span>
                </div>
              </div>
            );
          }
          return (
            <div className="flex items-baseline h-14">
              <span className="text-4xl font-extrabold tracking-tight text-gray-900 dark:text-white self-center">{full}</span>
              <span className="ml-1.5 text-base font-semibold text-gray-500 dark:text-gray-400 hyphens-none self-center">/{t('per_month')}{isMobile ? null : <small>*</small>}</span>
            </div>
          );
        };

        const renderPlan = (plan: 'pro' | 'ultra') => {
          const isUltra = plan === 'ultra';
          const feats = featuresFor(plan);
          const expanded = expandedPlans[plan];
          const compactStack = plans.length > 1 && !isWide;
          const shown = expanded ? feats : (compactStack ? [] : feats.slice(0, COLLAPSED_COUNT));
          const credits = isUltra ? (ultraInfo?.credits || 0) : proApiCredits;
          const busy = isUpgrading && upgradingPlan === plan;
          return (
            <div
              key={plan}
              className={`relative flex flex-col rounded-3xl p-5 sm:p-6 border ${isUltra
                ? 'border-amber-400/70 dark:border-amber-500/50 bg-gradient-to-b from-amber-50/70 to-white dark:from-amber-500/10 dark:to-gray-900 shadow-[0_8px_30px_-12px_rgba(245,158,11,0.35)]'
                : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900'}`}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${isUltra ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white' : 'bg-gray-900 dark:bg-white text-white dark:text-gray-900'}`}>
                  <Crown className={`w-3.5 h-3.5 ${isUltra ? 'text-white' : 'text-yellow-400 dark:text-yellow-600'}`} />
                  <span className="text-xs font-bold tracking-widest uppercase mt-0.5">{isUltra ? 'PRO Ultra' : 'PRO'}</span>
                </div>
              </div>

              <p className={`text-sm text-gray-600 dark:text-gray-400 hyphens-none mb-1 ${plans.length > 1 ? 'lg:min-h-[2.5rem]' : ''}`}>
                {t(isUltra ? 'plan_ultra_tagline' : 'plan_pro_tagline')}
              </p>

              {renderPrice(isUltra ? ultraInfo?.price ?? null : price, isUltra ? ultraInfo?.discounted ?? null : discountedPrice, isUltra ? (ultraInfo?.reduction || 0) : webReduction)}
              {!isLoadingPrice && renderReductionNote(isUltra ? ultraInfo?.price ?? null : price, isUltra ? (ultraInfo?.reduction || 0) : webReduction, isUltra ? (ultraInfo?.days ?? null) : webReductionDays, isUltra ? (ultraInfo?.months || 0) : webReductionMonths)}

              <button
                onClick={() => handleUpgradeToPro(plan)}
                disabled={isUpgrading}
                className={`group relative mt-4 mb-5 overflow-hidden rounded-xl shadow-md hover:shadow-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 dark:focus:ring-offset-gray-900`}
              >
                <div className={`absolute inset-0 ${isUltra ? 'bg-gradient-to-r from-amber-500 to-orange-600' : 'bg-gradient-to-r from-blue-600 to-blue-700 dark:from-[#d9a420] dark:to-[#bc890d]'}`}></div>
                <div className="relative w-full flex items-center justify-center gap-2 py-3 px-4 text-white font-bold">
                  {busy ? <Loader2 className="w-5 h-5 animate-spin flex-shrink-0" /> : <Sparkles className="w-5 h-5 text-white flex-shrink-0" />}
                  <span className="hyphens-none">{busy ? t('upgrade_pro_processing_button') : t(isUltra ? 'plan_get_ultra' : 'plan_get_pro')}</span>
                </div>
              </button>

              {isUltra && (
                <>
                  <div className="mb-3 flex items-start gap-3 p-3.5 rounded-2xl bg-gradient-to-br from-amber-100 to-orange-50 dark:from-amber-500/20 dark:to-orange-500/10 border border-amber-300/70 dark:border-amber-500/40">
                    <div className="w-9 h-9 bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm">
                      <Maximize2 className="w-4.5 h-4.5 text-white" />
                    </div>
                    <div>
                      <div className="font-bold text-amber-900 dark:text-amber-300 text-sm hyphens-none">{t('plan_ultra_context_title', { percent: ultraInfo?.ctxPct ?? 50 })}</div>
                      <div className="text-xs text-amber-900/80 dark:text-amber-200/80 hyphens-none mt-0.5">{t('plan_ultra_context_desc')}</div>
                    </div>
                  </div>
                </>
              )}

              {credits > 0.1 && (
                <div className="relative mb-4 mt-3 group">
                  <div className="absolute -top-2.5 right-3 z-20 px-2 py-0.5 bg-red-600 shadow-[0_2px_4px_rgba(220,38,38,0.4)] border border-red-400/50 text-white text-[10px] font-bold uppercase tracking-wider rounded-full whitespace-nowrap leading-tight">
                    {t('teampricing_limited_time')}
                  </div>
                  <div className="relative overflow-hidden p-3 rounded-lg bg-gradient-to-br from-amber-50 via-orange-50/50 to-amber-100/50 dark:from-gray-900 dark:via-gray-800 dark:to-black border border-amber-200 dark:border-amber-500/40 shadow-[0_0_15px_rgba(245,158,11,0.15)]">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl group-hover:bg-amber-500/20 transition-all duration-500"></div>
                    <div className="relative z-10 flex items-start gap-3">
                      <div className="w-8 h-8 bg-gradient-to-br from-amber-400 to-amber-600 rounded-lg flex items-center justify-center flex-shrink-0 shadow-sm p-[1px]">
                        <div className="w-full h-full rounded-[7px] bg-white dark:bg-gray-900 flex items-center justify-center">
                          <Gift className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        </div>
                      </div>
                      <div>
                        <div className="font-medium text-amber-700 dark:text-amber-400 text-sm hyphens-none">
                          {t('pro_overlay_api_credits_free_dyn', { amount: credits })}
                        </div>
                        <div className="text-xs text-gray-600 dark:text-gray-300 hyphens-none mt-0.5">
                          {t('pro_overlay_api_welcome_text')} <span className="text-amber-700 font-semibold dark:font-normal dark:text-amber-200/90">{t('pro_overlay_api_never_expire')}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2.5">
                {shown.map((f, idx) => {
                  const Icon = f.icon;
                  return (
                    <div key={idx} className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                      <div className={`w-8 h-8 ${f.bg} rounded-lg flex items-center justify-center flex-shrink-0`}>
                        <Icon className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <div className="font-medium text-gray-900 dark:text-white text-sm hyphens-none">{f.title}</div>
                        <div className="text-xs text-gray-600 dark:text-gray-400 hyphens-none">{f.desc}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={() => setExpandedPlans(prev => ({ ...prev, [plan]: !prev[plan] }))}
                className="mt-3 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white py-2"
              >
                {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                <span className="hyphens-none">{expanded ? t('plan_show_less') : t(compactStack ? 'plan_show_all' : 'plan_show_more')}</span>
              </button>
            </div>
          );
        };

        return (
        <Portal>
      <div
        className="fixed inset-0 z-[10003] bg-white dark:bg-gray-950 overflow-y-auto"
        style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <button
          onClick={onClose}
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
          className="fixed right-3 z-20 flex-shrink-0 w-10 h-10 min-w-[2.5rem] min-h-[2.5rem] p-0 aspect-square flex items-center justify-center text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 transition-colors bg-gray-100/80 dark:bg-gray-800/80 rounded-full backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="Close"
        >
          <X size={20} />
        </button>

        <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 pt-8 sm:pt-12 pb-32">
          <div className="text-center mb-8 sm:mb-10">
            <div className="w-14 h-14 mx-auto mb-4 bg-gray-900 dark:bg-black rounded-2xl flex items-center justify-center shadow-lg border border-gray-800 dark:border-white/10">
              <ArrowBigUpDash className="w-8 h-8 text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.5)]" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 dark:text-white hyphens-none">
              {t('upgrade_pro_title', { appName: 'xPrivo' })}
            </h2>
            {onSwitchToTeams && (
              <div className="mt-5 inline-flex items-center p-1 rounded-full bg-gray-100 dark:bg-gray-800/80 border border-gray-200/70 dark:border-gray-700/60" role="tablist">
                <span role="tab" aria-selected="true" className="px-5 py-1.5 text-sm font-semibold rounded-full bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm cursor-default select-none">
                  {t('pro_switch_personal')}
                </span>
                <button
                  role="tab"
                  aria-selected="false"
                  onClick={onSwitchToTeams}
                  className="px-5 py-1.5 text-sm font-semibold rounded-full text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {t('pro_switch_teams')}
                </button>
              </div>
            )}
          </div>

          <div className={`grid gap-4 sm:gap-6 items-start ${plans.length > 1 ? 'grid-cols-[minmax(0,580px)] lg:grid-cols-[repeat(2,minmax(0,580px))] justify-center' : 'grid-cols-1 max-w-md mx-auto'}`}>
            {plans.map(renderPlan)}
          </div>

          {SETUP_CONFIG.pro_cryptopay === true && acceptCrypto && !isMobile && !isFossAndroid && !Capacitor.isNativePlatform() && (
            <div className="mt-8 text-center">
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{t('crypto_anonymity_question')}</p>
              <button
                onClick={() => {
                  window.location.href = 'https://www.xprivo.com/auth/pro-init-crypto';
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-gray-900 hover:bg-black dark:bg-white dark:hover:bg-gray-100 text-white dark:text-gray-900 text-sm font-bold rounded-xl transition-all shadow-lg"
              >
                <Bitcoin size={16} className="flex-shrink-0" /> {t('crypto_pay_button')}
              </button>
            </div>
          )}

          {isMobile ? (
            <div className="max-w-md mx-auto mt-8 p-6 font-sans bg-gray-50 dark:bg-gray-900 rounded-lg">
              <h1 className="text-base font-bold text-center text-gray-900 dark:text-white hyphens-none">
                {t('subscription_details')}
              </h1>

              <div className="mt-8 space-y-8">
                <div>
                  <h2 className="font-medium text-sm font-semibold text-gray-800 dark:text-gray-200 hyphens-none">{t('subscription_monthly')}</h2>
                  <p className="mt-1 text-xs text-gray-600 dark:text-gray-400 hyphens-none">{t('subscription_monthly_text')}</p>
                </div>
                <div>
                  <h2 className="font-medium text-sm font-semibold text-gray-800 dark:text-gray-200 hyphens-none">{t('subscription_auto_extend')}</h2>
                  <p className="mt-1 text-xs text-gray-600 dark:text-gray-400 hyphens-none">{t('subscription_auto_extend_text')}</p>
                </div>
                <div>
                  <h2 className="font-medium text-sm font-semibold text-gray-800 dark:text-gray-200 hyphens-none">{t('subscription_cancellation')}</h2>
                  <p className="mt-1 text-xs text-gray-600 dark:text-gray-400 hyphens-none">{t('subscription_cancellation_text')}</p>
                </div>
              </div>

              <div className="mt-10 flex flex-wrap justify-between gap-x-4 gap-y-2">
                <a href={privacyPolicyUrl} onClick={(e) => handleLinkClick(e, privacyPolicyUrl)} target="_blank" rel="noopener noreferrer" className="text-sm text-green-600 dark:text-green-500 hover:underline hyphens-none">{t('common_privacyPolicy')}</a>
                <a href={termsOfServiceUrl} onClick={(e) => handleLinkClick(e, termsOfServiceUrl)} target="_blank" rel="noopener noreferrer" className="text-sm text-green-600 dark:text-green-500 hover:underline hyphens-none">{t('common_termsOfService')}</a>
              </div>

              <p className="mt-6 text-center text-xs text-gray-500 dark:text-gray-400 hyphens-none">{t('recurring_payment_notice')}</p>
            </div>
          ) : null}

          <small className="block mt-6 text-center">{isMobile ? null : <span className="hyphens-none">* {t('upgrade_no_tax')}</span>}</small>

          <div className="mt-6 flex justify-center">
            <button
              onClick={onClose}
              className="inline-flex items-center justify-center bg-transparent hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-400 font-semibold py-2.5 px-6 rounded-xl transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <span className="hyphens-none">{t('cancel')}</span>
            </button>
          </div>
        </div>
      <div
        className="fixed bottom-0 inset-x-0 z-20 border-t border-gray-200 dark:border-gray-800 bg-white/90 dark:bg-gray-950/90 backdrop-blur-md px-4 pt-3"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
          <div className="flex justify-center">
            <button
              onClick={() => setShowKeyInput(true)}
              className="inline-flex items-center justify-center gap-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-semibold py-3 px-6 rounded-xl transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {isMobile || isFossAndroid ? (
                <>
                  <User className="w-4 h-4 flex-shrink-0" />
                  <span className="hyphens-none">{t('login_AccountPRO')}</span>
                </>
              ) : (
                <>
                  <Key className="w-4 h-4 flex-shrink-0" />
                  <span className="hyphens-none">{t('upgrade_pro_useExistingKey_button')}</span>
                </>
              )}
            </button>
          </div>
      </div>
      </div>
    </Portal>
        );
      })()}

      <KeyInputOverlay
        isOpen={showKeyInput}
        onClose={() => setShowKeyInput(false)}
        onSuccess={handleKeyInputSuccess}
      />

      <KeyGeneratedOverlay
        isOpen={showKeyGenerated}
        onClose={handleKeyGeneratedClose}
        generatedKey={generatedKey}
        skipPayment={isMobile}
        isLoading={isLoadingKey}
        disableBackdropClose={isMobile}
      />

      <AccountCreationOverlay
        isOpen={showAccountCreation}
      />

      {showCloudSyncAfterActivation && (
        <CloudSyncOverlay
          onClose={() => setShowCloudSyncAfterActivation(false)}
          onActivated={() => setShowCloudSyncAfterActivation(false)}
          showSkip
        />
      )}
    </>
  );
}