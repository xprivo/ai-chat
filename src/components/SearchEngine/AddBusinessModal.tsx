import React, { useState, useEffect } from 'react';
import { X, MapPin, Globe, Mail, ChevronRight, AlertCircle, CheckCircle2, Loader2, Zap, Clock, TrendingUp, Users, Star, CalendarCheck, Building2, Phone, Tag, CreditCard, ExternalLink, Image as ImageIcon, ShieldAlert } from 'lucide-react';
import { Portal } from '../UI/Portal';
import { useTranslation } from '../../hooks/useTranslation';
import {
  OpeningHoursEditor, OpeningHoursState, buildTypesenseHours, createEmptyHours
} from './OpeningHoursEditor';

const API_BASE = 'https://www.xprivo.com/auth/place-suggest';

interface AddBusinessModalProps {
  onClose: () => void;
}

type ProcessingOption = 'fast' | 'free';
type SubmitState = 'idle' | 'loading' | 'success_queue' | 'success_payment' | 'error';

const MAX_IMAGE_URL_LENGTH = 2048;

function isValidImageUrl(url: string): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return /\.(png|jpe?g)$/i.test(u.pathname);
  } catch {
    return false;
  }
}

function isNativeDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || navigator.vendor || (window as any).opera;
  return /Capacitor|Cordova|wv|MobileApp/i.test(ua) || 
         (/Android/.test(ua) && /Version\/[\d.]+/.test(ua)) || 
         (/iPhone|iPod|iPad/.test(ua) && !/Safari/.test(ua));
}

export function AddBusinessModal({ onClose }: AddBusinessModalProps) {
  const { t } = useTranslation();
  
  const [businessName, setBusinessName] = useState('');
  const [address, setAddress] = useState('');
  const [website, setWebsite] = useState('');
  const [reservationWebsite, setReservationWebsite] = useState('');
  const [phone, setPhone] = useState('');
  const [hours, setHours] = useState<OpeningHoursState>(createEmptyHours);
  const [businessType, setBusinessType] = useState('');
  const [email, setEmail] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [processingOption, setProcessingOption] = useState<ProcessingOption>('free');
  const [submitState, setSubmitState] = useState<SubmitState>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [productPrice, setProductPrice] = useState('29€');
  const [allowSuggest, setAllowSuggest] = useState(true);
  const [priorityDays, setPriorityDays] = useState(3);
  const [standardDays, setStandardDays] = useState(90);

  const isNative = isNativeDevice();

  const errorMap: Record<string, string> = {
    'business_address_required': t('add_business_err_req_address'),
    'email_required_for_fast': t('add_business_err_req_email'),
    'invalid': t('add_business_err_invalid_data'),
    'invalid_type': t('add_business_err_invalid_type'),
    'error_occured': t('add_business_err_server'),
    'failed': t('add_business_err_failed_save'),
    'suggestions_disabled': t('add_business_err_suggestions_disabled'),
  };

  useEffect(() => {
    fetch(`${API_BASE}?action=getprice`)
      .then(r => r.json())
      .then(d => { 
        if (d.price) setProductPrice(d.price); 
        if (typeof d.allow_suggest === 'boolean') setAllowSuggest(d.allow_suggest);
        if (d.priority_days) setPriorityDays(d.priority_days);
        if (d.standard_days) setStandardDays(d.standard_days);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitState('loading');

    const typesenseHours = buildTypesenseHours(hours);

    const payload: Record<string, unknown> = {
      action: 'new',
      business_name: businessName.trim(),
      address: address.trim(),
      website: website.trim(),
      reservation_website: reservationWebsite.trim(),
      phone: phone.trim(),
      opening_hours: typesenseHours,
      business_type: businessType.trim(),
      processing: processingOption,
    };
    if (email.trim()) payload.email = email.trim();
    const trimmedCover = coverImage.trim();
    if (trimmedCover && isValidImageUrl(trimmedCover)) payload.cover_image = trimmedCover;

    try {
      const response = await fetch(API_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok || data.error) {
        setSubmitState('error');
        const errKey = data.error || 'failed';
        setErrorMsg(errorMap[errKey] || t('add_business_err_generic'));
        return;
      }

      if (data.message === 'payment_required' && data.checkout_url) {
        setCheckoutUrl(data.checkout_url);
        setSubmitState('success_payment');
      } else {
        setSubmitState('success_queue');
      }
    } catch {
      setSubmitState('error');
      setErrorMsg(t('add_business_err_network'));
    }
  };

  const inputClass = "w-full px-4 py-3 text-sm bg-white dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 focus:border-transparent transition-all";
  const labelClass = "block text-sm font-medium text-gray-600 dark:text-gray-400 mb-2";

  const benefits = [
    { icon: <TrendingUp size={16} className="text-blue-500 flex-shrink-0" />, text: t('add_business_benefit_visibility') },
    { icon: <Users size={16} className="text-emerald-500 flex-shrink-0" />, text: t('add_business_benefit_reach') },
    { icon: <Star size={16} className="text-amber-500 flex-shrink-0" />, text: t('add_business_benefit_credibility') },
    { icon: <CalendarCheck size={16} className="text-blue-400 flex-shrink-0" />, text: t('add_business_benefit_reservations') },
  ];

  return (
    <Portal>
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)', paddingBottom: '16px' }} onClick={onClose}>
      <div
        className="relative max-w-[1000px] bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center flex-shrink-0 shadow-md">
              <Building2 size={18} className="text-white flex-shrink-0" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">{t('add_business_title')}</h2>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">{t('add_business_subtitle')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 min-w-[2.25rem] min-h-[2.25rem] aspect-square flex-shrink-0 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {!allowSuggest ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="w-16 h-16 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mb-5">
              <ShieldAlert size={32} className="text-gray-400 dark:text-gray-500 flex-shrink-0" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">{t('add_business_submissions_disabled_title')}</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed max-w-sm">
              {t('add_business_submissions_disabled_desc')}
            </p>
            <button onClick={onClose} className="mt-8 px-6 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-200 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 rounded-xl transition-colors">{t('add_business_btn_close')}</button>
          </div>
        ) : (
          <>
            {submitState === 'success_queue' && (
              <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
                <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/30 rounded-full flex items-center justify-center mb-5">
                  <CheckCircle2 size={32} className="text-blue-500 flex-shrink-0" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">{t('add_business_submission_received')}</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed max-w-sm">
                  {t('add_business_desc_queue', { standardDays })}
                </p>
                <button onClick={onClose} className="mt-7 px-6 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors">{t('add_business_btn_done')}</button>
              </div>
            )}

            {submitState === 'success_payment' && (
              <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
                <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-900/30 rounded-full flex items-center justify-center mb-5">
                  <CheckCircle2 size={32} className="text-emerald-500 flex-shrink-0" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">{t('add_business_submission_received')}</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed max-w-sm mb-7">
                  {t('add_business_desc_payment_p1')}<strong className="text-gray-700 dark:text-gray-300">{standardDays}</strong>{t('add_business_desc_payment_p2')}<strong className="text-gray-700 dark:text-gray-300">{priorityDays}</strong>{t('add_business_desc_payment_p3')}
                </p>
                <div className="w-full max-w-sm bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/40 rounded-xl px-5 py-4 mb-5 text-left">
                  <p className="text-sm font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-2 mb-1.5">
                    <Zap size={14} className="flex-shrink-0" /> {t('add_business_label_priority_processing', { price: productPrice })}*
                  </p>
                  <p className="text-xs text-amber-600 dark:text-amber-500 leading-relaxed">
                    {t('add_business_desc_priority_checkout', { priorityDays })}
                  </p>
                </div>
                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full max-w-sm px-5 py-3.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors mb-4"
                >
                  <CreditCard size={16} className="flex-shrink-0" />
                  {t('add_business_btn_pay_now', { price: productPrice })}*
                  <ExternalLink size={13} className="opacity-70 flex-shrink-0" />
                </a>
                <p className="text-sm text-gray-400 hover:text-gray-600">* {t('upgrade_no_tax')}</p>
                <button onClick={onClose} className="text-sm text-gray-700 hover:text-gray-700 dark:hover:text-gray-300 transition-colors">
                  {t('add_business_btn_skip_queue', { standardDays })}
                </button>
              </div>
            )}

            {(submitState === 'idle' || submitState === 'loading' || submitState === 'error') && (
              <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto">
                <div className="px-5 sm:px-6 pt-5 pb-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {benefits.map((b, i) => (
                      <div key={i} className="flex items-center gap-3 px-4 py-3 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-100 dark:border-gray-700/50">
                        <span className="flex-shrink-0">{b.icon}</span>
                        <span className="text-sm text-gray-600 dark:text-gray-300 leading-tight">{b.text}</span>
                      </div>
                    ))}
                  </div>
                </div> 

                <div className="px-5 sm:px-6 py-4 space-y-5">
                  <div>
                    <label className={labelClass}>
                      <span className="flex items-center gap-2">
                        <Tag size={14} className="flex-shrink-0" /> {t('add_business_label_name')} <span className="text-red-400">*</span>
                      </span>
                    </label>
                    <input type="text" value={businessName} onChange={e => setBusinessName(e.target.value)} placeholder={t('add_business_placeholder_name')} className={inputClass} required />
                  </div>

                  <div>
                    <label className={labelClass}>
                      <span className="flex items-center gap-2">
                        <MapPin size={14} className="flex-shrink-0" /> {t('add_business_label_address')} <span className="text-red-400">*</span>
                      </span>
                    </label>
                    <input type="text" value={address} onChange={e => setAddress(e.target.value)} placeholder={t('add_business_placeholder_address')} className={inputClass} required />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>{t('add_business_label_type')}</label>
                      <input type="text" value={businessType} onChange={e => setBusinessType(e.target.value)} placeholder={t('add_business_placeholder_type')} className={inputClass} />
                    </div>
                    <div>
                      <label className={labelClass}>
                        <span className="flex items-center gap-2">
                          <Phone size={14} className="flex-shrink-0" /> {t('add_business_label_phone')}
                        </span>
                      </label>
                      <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder={t('add_business_placeholder_phone')} className={inputClass} />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>
                      <span className="flex items-center gap-2">
                        <Globe size={14} className="flex-shrink-0" /> {t('add_business_label_website')}
                      </span>
                    </label>
                    <input type="url" value={website} onChange={e => setWebsite(e.target.value)} placeholder={t('add_business_placeholder_website')} className={inputClass} />
                  </div>

                  <div>
                    <label className={labelClass}>
                      <span className="flex items-center gap-2">
                        <CalendarCheck size={14} className="flex-shrink-0" /> {t('add_business_label_reservation')}
                      </span>
                    </label>
                    <input type="url" value={reservationWebsite} onChange={e => setReservationWebsite(e.target.value)} placeholder={t('add_business_placeholder_reservation')} className={inputClass} />
                    <p className="mt-1.5 text-xs text-gray-400 dark:text-gray-500">{t('add_business_desc_reservation')}</p>
                  </div>

                  <div>
                    <label className={labelClass}>
                      <span className="flex items-center gap-2">
                        <ImageIcon size={14} className="flex-shrink-0" /> {t('add_business_label_cover')}
                        <span className="text-gray-400 font-normal">{t('add_business_label_optional')}</span>
                      </span>
                    </label>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mb-2 leading-relaxed">
                      {t('add_business_desc_cover_p1')}<strong className="text-gray-500 dark:text-gray-400">.png</strong>{t('add_business_desc_cover_p2')}<strong className="text-gray-500 dark:text-gray-400">.jpg</strong>{t('add_business_desc_cover_p3')}<strong className="text-gray-500 dark:text-gray-400">.jpeg</strong>.
                    </p>
                    <input
                      type="url"
                      value={coverImage}
                      onChange={e => setCoverImage(e.target.value.slice(0, MAX_IMAGE_URL_LENGTH))}
                      placeholder={t('add_business_placeholder_cover')}
                      className={inputClass}
                      maxLength={MAX_IMAGE_URL_LENGTH}
                    />
                    {coverImage.trim() && (
                      isValidImageUrl(coverImage.trim()) ? (
                        <div className="mt-3 rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 h-32 w-full">
                          <img
                            src={coverImage.trim()}
                            alt={t('add_business_alt_cover_preview')}
                            className="w-full h-full object-cover"
                            onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                          />
                        </div>
                      ) : (
                        <div className="mt-2 flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
                          <AlertCircle size={13} className="flex-shrink-0" />
                          {t('add_business_err_invalid_img')}
                        </div>
                      )
                    )}
                  </div>

                  <div>
                    <p className={labelClass}>
                      <span className="flex items-center gap-2">
                        <Clock size={14} className="flex-shrink-0" /> {t('add_business_label_hours')}
                      </span>
                    </p>
                    <OpeningHoursEditor value={hours} onChange={setHours} />
                  </div>

                  <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-3">{t('add_business_label_processing')}</p>
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => { if (!isNative) setProcessingOption('fast'); }}
                        disabled={isNative}
                        className={`w-full flex items-start gap-4 px-4 py-4 rounded-xl border-2 text-left transition-all ${isNative ? 'opacity-70 cursor-not-allowed bg-gray-50 dark:bg-gray-800/40 border-gray-200 dark:border-gray-700' : processingOption === 'fast' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'}`}
                      >
                        <div className={`w-5 h-5 mt-0.5 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors ${processingOption === 'fast' && !isNative ? 'border-blue-500' : 'border-gray-300 dark:border-gray-600'}`}>
                          {processingOption === 'fast' && !isNative && <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <span className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2 flex-wrap">
                              <Zap size={14} className="text-amber-500 flex-shrink-0" />{t('add_business_label_priority_listing', { priorityDays })}
                            </span>
                            <span className="text-sm font-bold text-blue-600 dark:text-blue-400 flex-shrink-0">{productPrice}</span>
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5 leading-relaxed">
                            {isNative 
                              ? <span className="text-amber-600 dark:text-amber-500 font-medium">{t('add_business_desc_faster_review')}</span> 
                              : <>{t('add_business_desc_priority_listing', { priorityDays })}</>}
                          </p>
                          {!isNative && (
                            <div className="mt-2.5 flex items-center gap-2 px-2.5 py-1.5 bg-emerald-50 dark:bg-emerald-900/25 border border-emerald-200 dark:border-emerald-700/40 rounded-lg">
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-600 dark:text-emerald-400 flex-shrink-0">
                                <polyline points="20 12 20 22 4 22 4 12"></polyline>
                                <rect x="2" y="7" width="20" height="5"></rect>
                                <line x1="12" y1="22" x2="12" y2="7"></line>
                                <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"></path>
                                <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"></path>
                              </svg>
                              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{t('add_business_label_free_ad_credit')}</span>
                            </div>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setProcessingOption('free')}
                        className={`w-full flex items-start gap-4 px-4 py-4 rounded-xl border-2 text-left transition-all ${processingOption === 'free' || isNative ? 'border-gray-400 dark:border-gray-500 bg-gray-50 dark:bg-gray-800/60' : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'}`}
                      >
                        <div className={`w-5 h-5 mt-0.5 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors ${processingOption === 'free' || isNative ? 'border-gray-500 dark:border-gray-400' : 'border-gray-300 dark:border-gray-600'}`}>
                          {(processingOption === 'free' || isNative) && <div className="w-2.5 h-2.5 rounded-full bg-gray-500 dark:bg-gray-400" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <span className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2 flex-wrap">
                              <Clock size={14} className="text-gray-400 flex-shrink-0" />{t('add_business_label_standard_listing', { standardDays })}
                            </span>
                            <span className="text-sm font-bold text-gray-500 dark:text-gray-400 flex-shrink-0">{t('add_business_label_free')}</span>
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5 leading-relaxed">{t('add_business_desc_standard_listing', { standardDays })}</p>
                        </div>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>
                      <span className="flex items-center gap-2">
                        <Mail size={14} className="flex-shrink-0" /> {t('add_business_label_email')}
                        {processingOption === 'fast' ? <span className="text-red-400">*</span> : <span className="text-gray-400 font-normal">{t('add_business_label_optional')}</span>}
                      </span>
                    </label>
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={t('add_business_placeholder_email')} className={inputClass} required={processingOption === 'fast'} />
                    <p className="mt-1.5 text-xs text-gray-400 dark:text-gray-500 leading-relaxed">{t('add_business_desc_email')}</p>
                  </div>

                  {errorMsg && (
                    <div className="flex items-start gap-3 px-4 py-3 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800/40 rounded-xl text-sm text-red-600 dark:text-red-400">
                      <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />{errorMsg}
                    </div>
                  )}
                </div>

                <div className="px-5 sm:px-6 py-4 border-t border-gray-100 dark:border-gray-800 flex-shrink-0 bg-gray-50/60 dark:bg-gray-900">
                  {processingOption === 'fast' && !isNative && (
                    <div className="mb-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/40 rounded-xl px-4 py-3 space-y-2">
                      <div className="flex items-start gap-2.5">
                        <Zap size={15} className="text-amber-500 flex-shrink-0 mt-0.5" />
                        <p className="text-sm text-amber-700 dark:text-amber-400">{t('add_business_desc_fee_applies_p1')}<strong>{productPrice}</strong>{t('add_business_desc_fee_applies_p2')}{priorityDays}{t('add_business_desc_fee_applies_p3')}</p>
                      </div>
                      <div className="flex items-start gap-2.5 pt-2 border-t border-amber-100 dark:border-amber-800/30">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-500 flex-shrink-0 mt-0.5">
                          <polyline points="20 12 20 22 4 22 4 12"></polyline>
                          <rect x="2" y="7" width="20" height="5"></rect>
                          <line x1="12" y1="22" x2="12" y2="7"></line>
                          <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"></path>
                          <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"></path>
                        </svg>
                        <p className="text-sm text-emerald-700 dark:text-emerald-400">{t('add_business_desc_ad_credit_p1')}<strong>{t('add_business_desc_ad_credit_p2')}</strong>{t('add_business_desc_ad_credit_p3')}</p>
                      </div>
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={submitState === 'loading'}
                    className="flex items-center justify-center gap-2 w-full px-5 py-3.5 text-sm font-semibold text-white rounded-xl transition-colors disabled:opacity-60 disabled:cursor-not-allowed bg-blue-600 hover:bg-blue-700"
                  >
                    {submitState === 'loading'
                      ? <><Loader2 size={16} className="animate-spin flex-shrink-0" />{t('add_business_status_submitting')}</>
                      : processingOption === 'fast' && !isNative
                        ? <><Zap size={16} className="flex-shrink-0" />{t('add_business_btn_submit_priority', { price: productPrice })}</>
                        : <><ChevronRight size={16} className="flex-shrink-0" />{t('add_business_btn_submit_free')}</>
                    }
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
    </Portal>
  );
}