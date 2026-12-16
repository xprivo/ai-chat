import React, { useState, useCallback } from 'react';
import {
  MapPin, Phone, Globe, Clock, ChevronDown, ChevronUp,
  CheckCircle, ExternalLink, Navigation, Utensils, ShoppingCart,
  Coffee, Dumbbell, Building2, Landmark, GraduationCap, TreePine,
  Car, Fuel, Film, Music2, Plane, Bike, Cross, Scissors,
  Pill, Shield, Wifi, Banknote, FlameKindling, Briefcase,
  IceCream, Croissant, ChefHat, Store, Beer, Baby, X, CalendarCheck, Pencil,
  Star, MessageSquare, ChevronRight, BadgeCheck, Copy, Check,
  MoreHorizontal, AlertTriangle
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Portal } from '../UI/Portal';
import { PlaceSuggestModal } from './PlaceSuggestModal';
import { useTranslation } from '../../hooks/useTranslation';

export interface PlaceData {
  id: string;
  name: string;
  street_number: string;
  postal_code: string;
  city: string;
  country_code: string;
  formattedAddress: string;
  latitude: number | null;
  longitude: number | null;
  geo_photo: string | null;
  gallery_photo: string | null;
  serp_og_image: string | null;
  type_internal: string;
  type_internal_sub: string | null;
  website: string;
  reservation_website: string;
  phone: string;
  regularOpeningHours: Record<string, unknown> | null;
  opening_hours_updated_regularly: number;
  nearby_venues: Array<{ name: string }>;
  businessStatus: string;
  rating_internal: number | null;
  rating_count_internal: number | null;
  allow_new_reviews: number | null;
  allow_new_suggestions: number | null;
}

interface Review {
  id: number;
  rating: number;
  reviewer_name: string | null;
  is_anonymous: boolean;
  review_text: string | null;
  pro_user: boolean;
  created_at_ms: number;
}

type SortMode = 'relevance' | 'recent' | 'highest' | 'lowest';

interface PlaceWidgetProps {
  data: PlaceData;
  onVenueSearch?: (query: string) => void;
}

const DAYS_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

const REVIEW_API = 'https://www.xprivo.com/auth/place-review';

function sanitizeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^(javascript|data|vbscript):/i.test(trimmed)) {
    return null;
  }
  return trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
}

function getCurrentDayKey(): string {
  const d = new Date().getDay();
  return ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][d];
}

function parseHoursFromTypesense(regularOpeningHours: Record<string, unknown> | null): Record<string, string[]> | null {
  if (!regularOpeningHours) return null;
  const periods = regularOpeningHours['periods'] as Array<{
    open?: { day?: number; hour?: number; minute?: number };
    close?: { day?: number; hour?: number; minute?: number };
  }> | undefined;
  if (!periods || !Array.isArray(periods) || periods.length === 0) return null;

  const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const result: Record<string, string[]> = {};

  for (const period of periods) {
    const openDay = period.open?.day;
    const closeDay = period.close?.day;
    if (openDay === undefined) continue;
    const dayName = dayNames[openDay];
    if (!dayName) continue;

    const openH = String(period.open?.hour ?? 0).padStart(2, '0');
    const openM = String(period.open?.minute ?? 0).padStart(2, '0');

    let timeStr = `${openH}:${openM}`;
    if (closeDay !== undefined && period.close) {
      const closeH = String(period.close.hour ?? 0).padStart(2, '0');
      const closeM = String(period.close.minute ?? 0).padStart(2, '0');
      timeStr += ` – ${closeH}:${closeM}`;
    }

    if (!result[dayName]) result[dayName] = [];
    result[dayName].push(timeStr);
  }

  return Object.keys(result).length > 0 ? result : null;
}

function getTypeIcon(type: string, sub: string | null) {
  const t = type || '';
  const s = sub || '';
  if (t === 'restaurant' || t.includes('restaurant')) {
    if (s === 'pizza' || s === 'italian') return <Utensils size={14} />;
    if (s === 'fast_food') return <Store size={14} />;
    if (s === 'vegan' || s === 'vegetarian') return <TreePine size={14} />;
    return <Utensils size={14} />;
  }
  if (t === 'cafe') return <Coffee size={14} />;
  if (t === 'bar' || t === 'pub' || t === 'bar_and_grill') return <Beer size={14} />;
  if (t === 'night_club') return <Music2 size={14} />;
  if (t === 'supermarket' || t === 'grocery_store') return <ShoppingCart size={14} />;
  if (t === 'bakery' || t === 'creperie') return <Croissant size={14} />;
  if (t === 'donut_shop' || t === 'chocolate_shop' || t === 'chocolate_factory') return <ChefHat size={14} />;
  if (t === 'ice_cream_shop') return <IceCream size={14} />;
  if (t === 'food_truck') return <ChefHat size={14} />;
  if (t === 'gym') return <Dumbbell size={14} />;
  if (t === 'airport') return <Plane size={14} />;
  if (t === 'car_dealer' || t === 'car_rental') return <Car size={14} />;
  if (t === 'gas_station') return <Fuel size={14} />;
  if (t === 'movie_theater') return <Film size={14} />;
  if (t === 'tourist_attraction' || t === 'wildlife_park' || t === 'adventure_sports_center') return <Bike size={14} />;
  if (t === 'city_park' || t === 'garden') return <TreePine size={14} />;
  if (t === 'indoor_playground') return <Baby size={14} />;
  if (t === 'bank') return <Banknote size={14} />;
  if (t === 'hospital' || t === 'dental_clinic' || t === 'doctor' || t === 'dentist') return <Cross size={14} />;
  if (t === 'pharmacy') return <Pill size={14} />;
  if (t === 'spa' || t === 'wellness_center') return <Wifi size={14} />;
  if (t === 'beauty_salon' || t === 'hair_salon' || t === 'hair_care' || t === 'barber_shop') return <Scissors size={14} />;
  if (t === 'school' || t === 'primary_school' || t === 'secondary_school' || t === 'university' || t === 'research_institute') return <GraduationCap size={14} />;
  if (t === 'police' || t === 'courthouse' || t === 'embassy') return <Shield size={14} />;
  if (t === 'fire_station') return <FlameKindling size={14} />;
  if (t === 'government_office') return <Landmark size={14} />;
  if (t === 'electronics_store') return <Wifi size={14} />;
  if (t === 'insurance_agency' || t === 'consultant') return <Briefcase size={14} />;
  if (t === 'telecommunications_service_provider') return <Wifi size={14} />;
  return <Building2 size={14} />;
}

function formatTypeLabel(t: (key: string) => string, type: string, sub: string | null): string {
  if (!type) return '';

  const getLabel = (rawType: string) => {
    const key = `place_type_${rawType}`;
    const translated = t(key);
    if (translated && translated !== key) {
      return translated;
    }
    return rawType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  };

  const label = getLabel(type);
  if (sub) {
    return `${label} · ${getLabel(sub)}`;
  }
  return label;
}

function roundHalf(val: number): number {
  return Math.round(val * 2) / 2;
}

function StarDisplay({ rating, size = 14 }: { rating: number; size?: number }) {
  const rounded = roundHalf(Math.min(5, Math.max(0, rating)));
  return (
    <span className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(i => {
        const diff = rounded - (i - 1);
        let fill: 'full' | 'half' | 'empty' = 'empty';
        if (diff >= 1) fill = 'full';
        else if (diff >= 0.5) fill = 'half';
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }}>
            <Star
              size={size}
              className="absolute inset-0 text-gray-200 dark:text-gray-600"
              fill="currentColor"
              strokeWidth={0}
            />
            {fill !== 'empty' && (
              <span
                className="absolute inset-0 overflow-hidden text-yellow-400"
                style={{ width: fill === 'half' ? '50%' : '100%' }}
              >
                <Star size={size} className="max-w-none" fill="currentColor" strokeWidth={0} />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

function InteractiveStars({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hovered, setHovered] = useState(0);
  const display = hovered || value;
  return (
    <span className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map(i => (
        <button
          key={i}
          type="button"
          onMouseEnter={() => setHovered(i)}
          onMouseLeave={() => setHovered(0)}
          onClick={() => onChange(i)}
          className="transition-transform hover:scale-110"
        >
          <Star
            size={26}
            className={display >= i ? 'text-yellow-400' : 'text-gray-300 dark:text-gray-600'}
            fill="currentColor"
            strokeWidth={0}
          />
        </button>
      ))}
    </span>
  );
}

function timeAgo(ms: number): string {
  const now = new Date();
  const date = new Date(ms);

  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dateMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  const diffTime = todayMidnight.getTime() - dateMidnight.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  const locale = (typeof navigator !== 'undefined' && navigator.language) ? navigator.language : 'en-US';

  let absoluteDateStr = '';
  try {
    absoluteDateStr = new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  } catch (e) {
    absoluteDateStr = date.toLocaleDateString();
  }

  try {
    let relativeStr = '';
    if (diffDays === 0) {
      relativeStr = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, 'day');
    } else if (diffDays === 1) {
      relativeStr = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-1, 'day');
    } else if (diffDays <= 7) {
      relativeStr = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-diffDays, 'day');
    } else {
      return absoluteDateStr;
    }

    relativeStr = relativeStr.charAt(0).toUpperCase() + relativeStr.slice(1);
    return `${relativeStr} (${absoluteDateStr})`;
  } catch (e) {
    if (diffDays === 0) return `Today (${absoluteDateStr})`;
    if (diffDays === 1) return `Yesterday (${absoluteDateStr})`;
    if (diffDays <= 7) return `${diffDays} days ago (${absoluteDateStr})`;
    return absoluteDateStr;
  }
}

function sortReviews(reviews: Review[], mode: SortMode): Review[] {
  const copy = [...reviews];
  if (mode === 'relevance') {
    return copy.sort((a, b) => {
      const aScore = (a.pro_user ? 2 : 0) + (a.review_text ? 1 : 0);
      const bScore = (b.pro_user ? 2 : 0) + (b.review_text ? 1 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return b.created_at_ms - a.created_at_ms;
    });
  }
  if (mode === 'recent') return copy.sort((a, b) => b.created_at_ms - a.created_at_ms);
  if (mode === 'highest') return copy.sort((a, b) => b.rating - a.rating || b.created_at_ms - a.created_at_ms);
  if (mode === 'lowest') return copy.sort((a, b) => a.rating - b.rating || b.created_at_ms - a.created_at_ms);
  return copy;
}

interface ReviewsModalProps {
  placeId: string;
  placeName: string;
  placeType: string;
  displayRating: number;
  displayCount: number;
  onClose: () => void;
}

function ReviewsModal({ placeId, placeName, displayRating, displayCount, onClose }: ReviewsModalProps) {
  const { t } = useTranslation();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [reviewUnavailable, setUnavailable] = useState(false);
  const [reviewsDisabled, setReviewsDisabled] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('relevance');
  const [showMore, setShowMore] = useState(false);
  const [showWriteForm, setShowWriteForm] = useState(false);

  const [activeMenuId, setActiveMenuId] = useState<number | null>(null);

  const [wRating, setWRating] = useState(0);
  const [wName, setWName] = useState('');
  const [wAnon, setWAnon] = useState(false);
  const [wText, setWText] = useState('');
  const [wSubmitting, setWSubmitting] = useState(false);
  const [wDone, setWDone] = useState(false);
  const [wError, setWError] = useState('');

  const [reported, setReported] = useState<Set<number>>(new Set());
  const [reportingReviewId, setReportingReviewId] = useState<number | null>(null);
  const [reportSent, setReportSent] = useState(false);

  const loadReviews = useCallback(async () => {
    if (loading || loaded) return;
    setLoading(true);
    try {
      const res = await fetch(`${REVIEW_API}?action=get&place_id=${encodeURIComponent(placeId)}`);
      const json = await res.json();
      
      if (json.reviews_disabled) {
        setReviewsDisabled(true);
      } else if (json.unavailable) {
        setUnavailable(true);
      } else {
        setReviews(json.reviews || []);
      }
    } catch {
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [placeId, loading, loaded]);

  React.useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const sorted = sortReviews(reviews, sortMode);
  const visible = showMore ? sorted.slice(0, 20) : sorted.slice(0, 5);

  const submitReview = async () => {
    if (wRating === 0) { setWError(t('placewidget_err_select_rating')); return; }
    if (!wAnon && !wName.trim()) { setWError(t('placewidget_err_enter_name')); return; }
    setWError('');
    setWSubmitting(true);
    try {
      const res = await fetch(REVIEW_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add',
          place_id: placeId,
          rating: wRating,
          is_anonymous: wAnon,
          reviewer_name: wAnon ? '' : wName.trim(),
          review_text: wText.trim(),
        }),
      });
      const json = await res.json();
      if (json.error) {
        setWError(json.error === 'invalid_name_content' ? t('placewidget_err_invalid_name') : t('placewidget_err_generic'));
      } else {
        setWDone(true);
      }
    } catch {
      setWError(t('placewidget_err_network'));
    } finally {
      setWSubmitting(false);
    }
  };

  const initiateReport = (reviewId: number) => {
    if (reported.has(reviewId)) return;
    setReportingReviewId(reviewId);
  };

  const confirmReport = async () => {
    if (!reportingReviewId) return;
    const currentId = reportingReviewId;
    setReportingReviewId(null);
    setReported(prev => new Set(prev).add(currentId));

    try {
      await fetch(REVIEW_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'report', review_id: currentId }),
      });
      setReportSent(true);
    } catch {
      setReportSent(true); 
    }
  };

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)', paddingBottom: '16px' }}
        onClick={onClose}
      >
        <div
          className="relative max-w-[800px] bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-h-[90vh] flex flex-col"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white text-sm leading-tight">{placeName}</h3>
              {displayCount > 0 && displayRating > 0 && !reviewsDisabled && (
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-sm font-bold text-gray-800 dark:text-gray-200">{displayRating.toFixed(1)}</span>
                  <StarDisplay rating={displayRating} size={13} />
                  <span className="text-xs text-gray-400 dark:text-gray-500">{t('placewidget_reviews_count', { count: displayCount.toLocaleString() })}</span>
                </div>
              )}
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            >
              <X size={16} />
            </button>
          </div>

          <div className="overflow-y-auto flex-1 px-4 pb-6 relative">
            
           {activeMenuId !== null && (
              <div className="absolute inset-0 z-[100] flex items-center justify-center bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm rounded-2xl">
                <div className="bg-white dark:bg-gray-800 p-5 rounded-xl shadow-2xl border border-gray-100 dark:border-gray-700 w-[calc(100%-40px)] max-w-sm">
                  <div className="flex justify-end mb-3 -mt-1 -mr-1">
                    <button
                      onClick={() => setActiveMenuId(null)}
                      className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-500 dark:text-gray-400 transition-colors"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <button
                    onClick={() => {
                      const id = activeMenuId;
                      setActiveMenuId(null);
                      initiateReport(id);
                    }}
                    className={`w-full flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-xl text-base font-medium transition-colors border ${
                      reported.has(activeMenuId) 
                        ? 'border-red-200 bg-red-50 text-red-600 dark:border-red-900/30 dark:bg-red-900/20 dark:text-red-400' 
                        : 'border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-900 dark:border-gray-700 dark:bg-gray-700/50 dark:hover:bg-gray-600 dark:text-white'
                    }`}
                  >
                    <AlertTriangle size={18} /> 
                    <span>{t('placewidget_report_label')}</span>
                  </button>
                </div>
              </div>
            )}

            {reportingReviewId !== null && (
              <div className="absolute inset-0 z-[100] flex items-center justify-center bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm rounded-2xl">
                <div className="bg-white dark:bg-gray-800 p-5 rounded-xl shadow-2xl border border-gray-100 dark:border-gray-700 w-[calc(100%-40px)] max-w-sm text-center">
                  <h4 className="text-base font-semibold text-gray-900 dark:text-white mb-2">{t('placewidget_report_comment')}</h4>
                  <p className="text-sm text-gray-600 dark:text-gray-300 mb-5">{t('placewidget_report_confirm')}</p>
                  <div className="flex justify-center gap-3">
                    <button
                      onClick={() => setReportingReviewId(null)}
                      className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 rounded-lg transition-colors"
                    >
                      {t('placewidget_no')}
                    </button>
                    <button
                      onClick={confirmReport}
                      className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                    >
                      {t('placewidget_yes')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {reportSent && (
              <div className="absolute inset-0 z-[100] flex items-center justify-center bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm rounded-2xl">
                <div className="bg-white dark:bg-gray-800 p-5 rounded-xl shadow-2xl border border-gray-100 dark:border-gray-700 w-[calc(100%-40px)] max-w-sm text-center"> 
                  <CheckCircle size={36} className="mx-auto text-emerald-500 mb-3" />
                  <h4 className="text-base font-semibold text-gray-900 dark:text-white mb-4">{t('placewidget_report_sent')}</h4>
                  <button
                    onClick={() => setReportSent(false)}
                    className="w-full px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                  >
                    {t('placewidget_close')}
                  </button>
                </div>
              </div>
            )}

            {!showWriteForm && !wDone && !reviewUnavailable && !reviewsDisabled && (
              <button
                onClick={() => setShowWriteForm(true)}
                className="w-full mt-3 py-2.5 rounded-xl border-2 border-dashed border-gray-200 dark:border-gray-700 text-sm text-gray-500 dark:text-gray-400 hover:border-blue-300 dark:hover:border-blue-700 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center justify-center gap-2 pl-3 pr-3"
              >
                <Star size={15} />
                {t('placewidget_write_review')}
              </button>
            )}

            {showWriteForm && !wDone && !reviewsDisabled && (
              <div className="mt-3 p-4 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-200 dark:border-gray-700">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{t('placewidget_your_review')}</p>
                  <button onClick={() => setShowWriteForm(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                    <X size={14} />
                  </button>
                </div>

                <div className="mb-3 flex items-center gap-3">
                  <InteractiveStars value={wRating} onChange={setWRating} />
                  {wRating > 0 && (
                    <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">{wRating}.0</span>
                  )}
                </div>

                <div className="mb-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="anon-check"
                    checked={wAnon}
                    onChange={e => setWAnon(e.target.checked)}
                    className="rounded"
                  />
                  <label htmlFor="anon-check" className="text-xs text-gray-600 dark:text-gray-400 select-none cursor-pointer">
                    {t('placewidget_post_anonymously')}
                  </label>
                </div>

                {!wAnon && (
                  <input
                    type="text"
                    placeholder={t('placewidget_your_name')}
                    maxLength={20}
                    value={wName}
                    onChange={e => setWName(e.target.value)}
                    className="w-full mb-2 px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-200 placeholder-gray-400 focus:outline-none focus:border-blue-400"
                  />
                )}

                <textarea
                  placeholder={t('placewidget_share_experience')}
                  maxLength={500}
                  rows={3}
                  value={wText}
                  onChange={e => setWText(e.target.value)}
                  className="w-full mb-1 px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-200 placeholder-gray-400 focus:outline-none focus:border-blue-400 resize-none"
                />
                <p className="text-[10px] text-gray-400 dark:text-gray-500 mb-3 text-right">{wText.length}/500</p>

                {wError && (
                  <p className="text-xs text-red-500 mb-2">{wError}</p>
                )}

                <button
                  onClick={submitReview}
                  disabled={wSubmitting}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {wSubmitting ? t('placewidget_submitting') : t('placewidget_submit_review')}
                </button>

                <p className="text-[10px] text-gray-400 dark:text-gray-500 text-center mt-2">
                  {t('placewidget_review_in_process')}
                </p>
              </div>
            )}

            {wDone && !reviewsDisabled && (
              <div className="mt-3 p-4 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl border border-emerald-200 dark:border-emerald-700 text-center">
                <CheckCircle size={20} className="mx-auto text-emerald-500 mb-1" />
                <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">{t('placewidget_thank_you')}</p>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">{t('placewidget_review_in_process')}</p>
              </div>
            )}

            {!reviewsDisabled && reviews.length > 0 && (
              <div className="mt-4 flex items-center gap-1.5 flex-wrap">
                {(['relevance', 'recent', 'highest', 'lowest'] as SortMode[]).map(m => (
                  <button
                    key={m}
                    onClick={() => setSortMode(m)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                      sortMode === m
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
                    }`}
                  >
                    {t(`placewidget_sort_${m}`)}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className="mt-4 space-y-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className="animate-pulse">
                    <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-1/3 mb-2" />
                    <div className="h-3 bg-gray-100 dark:bg-gray-800 rounded w-full mb-1" />
                    <div className="h-3 bg-gray-100 dark:bg-gray-800 rounded w-2/3" />
                  </div>
                ))}
              </div>
            )}

            {!loading && reviewsDisabled && (
              <div className="mt-8 flex flex-col items-center justify-center text-center">
                <MessageSquare size={32} className="text-gray-300 dark:text-gray-600 mb-3" />
                <p className="text-sm font-medium text-gray-900 dark:text-white mb-1">{t('placewidget_no_reviews_available')}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{t('placewidget_reviews_disabled_msg')}</p>
              </div>
            )}

            {!loading && reviewUnavailable && !reviewsDisabled && (
              <p className="mt-4 text-xs text-gray-400 dark:text-gray-500 text-center">{t('placewidget_currently_unavailable')}</p>
            )}

            {!loading && loaded && !reviewUnavailable && !reviewsDisabled && reviews.length === 0 && (
              <p className="mt-4 text-xs text-gray-400 dark:text-gray-500 text-center">{t('placewidget_no_reviews_yet')}</p>
            )}

            {!loading && !reviewsDisabled && visible.map(r => (
              <div key={r.id} className="mt-4 pb-4 border-b border-gray-100 dark:border-gray-800 last:border-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                      {r.is_anonymous ? t('placewidget_anonymous_user') : (r.reviewer_name || t('placewidget_anonymous_user'))}
                    </span>
                    {r.pro_user && (
                      <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 text-[10px] font-semibold">
                        <BadgeCheck size={10} />
                        {t('placewidget_pro')}
                      </span>
                    )}
                    <StarDisplay rating={r.rating} size={12} />
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{r.rating}.0</span>
                  </div>
                  
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => setActiveMenuId(r.id)}
                      className="w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex-shrink-0 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 transition-colors"
                    >
                      <MoreHorizontal size={18} className="text-gray-900 dark:text-gray-100" />
                    </button>
                  </div>

                </div>
                {r.review_text && (
                  <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{r.review_text}</p>
                )}
                <span className="text-[11px] text-gray-400 dark:text-gray-500">{timeAgo(r.created_at_ms)}</span> 
              </div>
            ))}

            {!loading && !showMore && !reviewsDisabled && sorted.length > 5 && (
              <button
                onClick={() => setShowMore(true)}
                className="mt-3 w-full py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-1"
              >
                {t('placewidget_more')} <ChevronRight size={13} />
              </button>
            )}

            {showMore && !reviewsDisabled && (
              <p className="mt-2 text-[10px] text-gray-400 dark:text-gray-500 text-center">{t('placewidget_only_recent_shown')}</p>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}

export function PlaceWidget({ data, onVenueSearch }: PlaceWidgetProps) {
  const { t } = useTranslation();
  const [hoursOpen, setHoursOpen] = useState(false);
  const [geoFailed, setGeoFailed] = useState(false);
  const [galleryFailed, setGalleryFailed] = useState(false);
  const [serpOgFailed, setSerpOgFailed] = useState(false);
  const [imageModal, setImageModal] = useState<'map' | 'serp' | null>(null);
  const [showSuggestModal, setShowSuggestModal] = useState(false);
  const [showReviews, setShowReviews] = useState(false);

  const [isAddressCopied, setIsAddressCopied] = useState(false);

  const handleCopyAddress = async () => {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setIsAddressCopied(true);
      setTimeout(() => setIsAddressCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };
  
  const parsedHours = parseHoursFromTypesense(data.regularOpeningHours);
  const currentDay = getCurrentDayKey();

  const mapUrl = data.latitude && data.longitude
    ? `https://mapy.com/fnc/v1/showmap?center=${data.longitude},${data.latitude}&zoom=16&marker=true`
    : null;

  const hasType = !!data.type_internal;
  const typeIcon = hasType ? getTypeIcon(data.type_internal, data.type_internal_sub) : null;
  const typeLabel = hasType ? formatTypeLabel(t, data.type_internal, data.type_internal_sub) : '';

  const address = data.formattedAddress || [
    data.street_number,
    data.postal_code && data.city ? `${data.postal_code} ${data.city}` : data.city,
    data.country_code,
  ].filter(Boolean).join(', ');

  const safeWebsiteUrl = sanitizeUrl(data.website);
  const safeReservationUrl = sanitizeUrl(data.reservation_website);

  const openUrl = useCallback((url: string, title?: string) => {
    if (Capacitor.isNativePlatform()) {
      window.dispatchEvent(new CustomEvent('openInBrowser', {
        detail: { url, title: title || data.name },
      }));
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }, [data.name]);

  const hasInternalRating = (data.rating_count_internal || 0) > 0;
  const displayRating = data.rating_internal ?? 0;
  const displayCount = data.rating_count_internal ?? 0;
  const hasAnyRating = displayCount > 0 && displayRating > 0;
  const allowReview = data.allow_new_reviews ?? 0;
  const allowSuggestions = data.allow_new_suggestions ?? 0;

  return (
    <>
      <div className="mt-4 mb-2 bg-white dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700/60 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 pb-3">
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white leading-tight truncate">
                {data.name}
              </h2>
              {hasType && (
                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                  <span className="text-gray-400 dark:text-gray-500">{typeIcon}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400 capitalize">{typeLabel}</span>
                  {data.opening_hours_updated_regularly === 1 && (
                    <span className="flex items-center gap-0.5 ml-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle size={10} />
                      {t('placewidget_updated_recently')}
                    </span>
                  )}
                </div>
              )}

              {hasAnyRating && (
                <button
                  onClick={() => setShowReviews(true)}
                  className="flex items-center gap-2 mt-1.5 flex-wrap text-left hover:opacity-80 transition-opacity"
                >
                  <span className="text-sm font-bold text-gray-800 dark:text-gray-200">
                    {displayRating.toFixed(1)}
                  </span>
                  <StarDisplay rating={displayRating} size={13} />
                  <span className="text-xs text-gray-400 dark:text-gray-500 underline underline-offset-2">
                    {t('placewidget_reviews_count', { count: displayCount.toLocaleString() })}
                  </span>
                </button>
              )}
            </div>
            {mapUrl && (
              <button
                onClick={() => openUrl(mapUrl, t('placewidget_show_on_map'))}
                className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40 rounded-xl hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
              >
                <Navigation size={12} className="flex-shrink-0" />
                {t('placewidget_show_on_map')}
              </button>
            )}
          </div>
        </div>

        {data.geo_photo && !geoFailed && (
          <div className="relative mx-4 mb-3 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-700">
            <button
              onClick={() => setImageModal('map')}
              className="w-full block"
            >
              <img
                src={data.geo_photo}
                alt={t('placewidget_map_of', { name: data.name })}
                className="w-full h-36 object-cover hover:opacity-90 transition-opacity cursor-pointer"
                onError={() => setGeoFailed(true)}
              />
            </button>
            <div className="absolute bottom-1 right-2 text-[10px] text-white/70 leading-none pointer-events-none" style={{ textShadow: '0 0 3px rgba(0,0,0,0.6)' }}>
              <span>{t('placewidget_geoapify_attribution')}</span>
            </div>
          </div>
        )}

        {data.gallery_photo && !galleryFailed && (
          <div className="mx-4 mb-3 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-700">
            <img
              src={data.gallery_photo}
              alt={data.name}
              className="w-full h-28 object-cover"
              onError={() => setGalleryFailed(true)}
            />
          </div>
        )}

        {data.serp_og_image && !serpOgFailed && (
          <div className="mx-4 mb-3 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-700">
            <button
              onClick={() => setImageModal('serp')}
              className="w-full block"
            >
              <img
                src={data.serp_og_image}
                alt={data.name}
                className="w-full h-32 object-cover hover:opacity-90 transition-opacity cursor-pointer"
                onError={() => setSerpOgFailed(true)}
              />
            </button>
          </div>
        )}

        <div className="px-4 pb-3 space-y-2">
          {address && (
            <button
              onClick={handleCopyAddress}
              className="w-full flex items-start gap-2.5 text-sm group text-left hover:bg-gray-50 dark:hover:bg-gray-700/50 p-1.5 -ml-1.5 rounded-lg transition-colors"
              title={t('placewidget_copy_address', 'Copy address')} 
            >
              <MapPin size={14} className="text-gray-400 dark:text-gray-500 mt-0.5 flex-shrink-0" />
              <span className="text-gray-600 dark:text-gray-300 leading-snug flex-1 group-hover:text-gray-900 dark:group-hover:text-white transition-colors">
                {address}
              </span>
              <span className="flex-shrink-0 text-gray-400 group-hover:text-blue-500 dark:group-hover:text-blue-400 transition-colors mt-0.5">
                {isAddressCopied ? (
                  <Check size={16} className="text-emerald-500 dark:text-emerald-400 animate-in zoom-in duration-200" />
                ) : (
                  <Copy size={16} className="animate-in zoom-in duration-200" />
                )}
              </span>
            </button>
          )}

          {data.phone && !/^(javascript|data|vbscript):/i.test(data.phone) && (
            <div className="flex items-center gap-2.5 text-sm">
              <Phone size={14} className="text-gray-400 dark:text-gray-500 flex-shrink-0" />
              <a href={`tel:${data.phone}`} className="text-blue-600 dark:text-blue-400 hover:underline">
                {data.phone}
              </a>
            </div>
          )}

          {safeWebsiteUrl && (
            <div className="flex items-center gap-2.5 text-sm">
              <Globe size={14} className="text-gray-400 dark:text-gray-500 flex-shrink-0" />
              <button
                onClick={() => openUrl(safeWebsiteUrl, data.name)}
                className="text-blue-600 dark:text-blue-400 hover:underline truncate text-left"
              >
                {data.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
              </button>
            </div>
          )}

          {safeReservationUrl && (
            <div className="pt-1">
              <button
                onClick={() => openUrl(safeReservationUrl, data.name)}
                className="flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-700 hover:to-blue-600 rounded-xl shadow-sm shadow-blue-200 dark:shadow-blue-900/30 transition-all"
              >
                <CalendarCheck size={15} className="flex-shrink-0" />
                {t('placewidget_make_reservation')}
              </button>
            </div>
          )}

          {parsedHours && (
            <div>
              <button
                onClick={() => setHoursOpen(v => !v)}
                className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors py-0.5 w-full text-left"
              >
                <Clock size={14} className="text-gray-400 dark:text-gray-500 flex-shrink-0" />
                <span className="font-medium flex-1">{t('placewidget_opening_hours')}</span>
                {hoursOpen ? <ChevronUp size={14} className="text-gray-400 flex-shrink-0" /> : <ChevronDown size={14} className="text-gray-400 flex-shrink-0" />}
              </button>

              {hoursOpen && (
                <div className="mt-2 ml-6 space-y-1">
                  {DAYS_ORDER.map(day => {
                    const slots = parsedHours[day];
                    const isToday = day === currentDay;
                    const shortDayKey = `place_widget_${day.substring(0, 3)}`;
                    return (
                      <div
                        key={day}
                        className={`flex items-start gap-3 text-xs py-0.5 rounded-md ${isToday ? 'font-semibold text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}
                      >
                        <span className="w-8 flex-shrink-0">{t(shortDayKey)}</span>
                        <span className="flex-1">
                          {slots && slots.length > 0
                            ? slots.join(', ')
                            : <span className="text-gray-400 dark:text-gray-600">{t('placewidget_closed')}</span>
                          }
                        </span>
                        {isToday && <span className="text-blue-500 dark:text-blue-400 text-[10px] font-medium">{t('placewidget_today')}</span>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {data.nearby_venues && data.nearby_venues.length > 0 && (
            <div className="pt-2 border-t border-gray-100 dark:border-gray-700/60">
              <p className="text-[11px] text-gray-400 dark:text-gray-500 mb-1.5 font-medium uppercase tracking-wide">{t('placewidget_nearby')}</p>
              <div className="flex flex-wrap gap-1.5">
                {data.nearby_venues.map((v, i) => (
                  <button
                    key={i}
                    onClick={() => onVenueSearch?.(v.name)}
                    className="px-2.5 py-1 text-xs text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600/60 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-200 dark:hover:border-blue-700 transition-colors truncate max-w-[180px]"
                  >
                    {v.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {allowReview>0 && (
              <div className="pt-2 border-t border-gray-100 dark:border-gray-700/60">
                <button
                  onClick={() => setShowReviews(true)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600/60 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-200 dark:hover:border-blue-700 transition-colors"
                >
                  <MessageSquare size={14} className="flex-shrink-0" />
                  {t('placewidget_view_all_reviews')}
                </button>
              </div>
          )}

          {allowSuggestions>0 && (
            <div className="pt-1">
              <button
                onClick={() => setShowSuggestModal(true)}
                className="flex items-center gap-2 text-xs text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors py-1"
              >
                <Pencil size={11} className="flex-shrink-0" />
                {t('placewidget_suggest_changes')}
              </button>
            </div>
          )}
        </div>
      </div>

      {showSuggestModal && (
        <PlaceSuggestModal place={data} onClose={() => setShowSuggestModal(false)} />
      )}

      {showReviews && (
        <ReviewsModal
          placeId={data.id}
          placeName={data.name}
          placeType={data.type_internal}
          displayRating={displayRating}
          displayCount={displayCount}
          onClose={() => setShowReviews(false)}
        />
      )}

      {imageModal && (
        <Portal>
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm px-4"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)', paddingBottom: '16px' }}
          onClick={() => setImageModal(null)}
        >
          <div
            className="relative max-w-2xl w-[calc(100%-32px)] bg-white dark:bg-gray-900 rounded-2xl overflow-hidden shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <button
              onClick={() => setImageModal(null)}
              className="absolute top-3 right-3 z-10 w-8 h-8 min-w-[2rem] min-h-[2rem] bg-black/40 hover:bg-black/60 text-white rounded-full flex items-center justify-center transition-colors"
            >
              <X size={16} />
            </button>

            {imageModal === 'map' && data.geo_photo && (
              <>
                <img
                  src={data.geo_photo}
                  alt={t('placewidget_map_of', { name: data.name })}
                  className="w-full max-h-[55vh] object-contain bg-gray-100 dark:bg-gray-800"
                  onError={() => { setGeoFailed(true); setImageModal(null); }}
                />
                <div className="px-4 pt-3 pb-4">
                  {mapUrl && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-3 break-all">{mapUrl}</p>
                  )}
                  <div className="flex items-start gap-2 mb-3">
                    <MapPin size={14} className="text-gray-400 dark:text-gray-500 mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-gray-600 dark:text-gray-300 leading-snug">{address}</p>
                  </div>
                  {mapUrl && (
                    <button
                      onClick={() => openUrl(mapUrl, t('placewidget_show_on_map'))}
                      className="flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-xl transition-colors"
                    >
                      <Navigation size={14} className="flex-shrink-0" />
                      {t('placewidget_show_on_map')}
                    </button>
                  )}
                </div>
              </>
            )}

            {imageModal === 'serp' && data.serp_og_image && (
              <>
                <img
                  src={data.serp_og_image}
                  alt={data.name}
                  className="w-full max-h-[55vh] object-contain bg-gray-100 dark:bg-gray-800"
                  onError={() => { setSerpOgFailed(true); setImageModal(null); }}
                />
                {safeWebsiteUrl ? (
                  <button
                    onClick={() => openUrl(safeWebsiteUrl, data.name)}
                    className="block w-full text-left px-4 pt-3 pb-4 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors cursor-pointer group/link"
                  >
                    <p className="text-sm font-semibold text-gray-900 dark:text-white leading-snug group-hover/link:text-blue-700 dark:group-hover/link:text-blue-400 transition-colors">
                      {data.name}
                    </p>
                    {address && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed line-clamp-2">
                        {address}
                      </p>
                    )}
                    <div className="flex items-center gap-1.5 mt-2 text-xs font-medium text-blue-600 dark:text-blue-400">
                      <ExternalLink size={12} className="flex-shrink-0" />
                      <span>{data.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</span>
                    </div>
                  </button>
                ) : (
                  <div className="px-4 pt-3 pb-4">
                    <p className="text-sm font-semibold text-gray-900 dark:text-white leading-snug">
                      {data.name}
                    </p>
                    {address && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
                        {address}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        </Portal>
      )}
    </>
  );
}