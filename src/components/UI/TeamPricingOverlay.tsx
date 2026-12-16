import React, { useState, useEffect } from 'react';
import { X, UsersRound, Minus, Plus, Loader2, ArrowLeft, Gift, KeyRound, Scaling, Mail } from 'lucide-react';
import { Portal } from './Portal';
import { useTranslation } from '../../hooks/useTranslation';

interface TeamPlan {
  id: string;
  name: string;
  price_per_seat: number;
  requests: number;
  pro_requests: number;
  deep_requests: number;
  api_credits: number;
  currency: string;
}

interface TeamPricingOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onBack: () => void;
}

export function TeamPricingOverlay({ isOpen, onClose, onBack }: TeamPricingOverlayProps) {
  const { t } = useTranslation();
  const [plans, setPlans] = useState<TeamPlan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<string>('team');
  const [seats, setSeats] = useState(1);
  const [email, setEmail] = useState('');
  const [teamName, setTeamName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [showCustomInput, setShowCustomInput] = useState(false);
  const [showNeedCustomInfo, setShowNeedCustomInfo] = useState(false);
  const [customCodeInput, setCustomCodeInput] = useState('');
  const [appliedCustomCode, setAppliedCustomCode] = useState('');

  const fetchPlans = (code?: string) => {
    setIsLoading(true);
    setError('');
    
    const url = code 
      ? `https://www.xprivo.com/auth/pro-team-plan?code=${encodeURIComponent(code)}`
      : 'https://www.xprivo.com/auth/pro-team-plan';

    fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load plans');
        return res.json();
      })
      .then((data) => {
        const loadedPlans: TeamPlan[] = data.plans || [];
        setPlans(loadedPlans);
        if (loadedPlans.length > 0) {
          setSelectedPlan(loadedPlans[0].id);
        }
        if (code) {
          setAppliedCustomCode(code);
          setShowCustomInput(false);
        }
      })
      .catch(() => {
        if (code) {
         setError(t('teampricing_error_invalid_code'));
          setAppliedCustomCode('');
          setShowCustomInput(false);
          fetchPlans(); 
        } else {
          setPlans([
            { id: 'team', name: 'Team', price_per_seat: 29, requests: 2500, pro_requests: 200, deep_requests: 50, api_credits: 5, currency: 'EUR' },
            { id: 'team_plus', name: 'Team+', price_per_seat: 75, requests: 6000, pro_requests: 600, deep_requests: 150, api_credits: 15, currency: 'EUR' },
          ]);
          setSelectedPlan('team');
        }
      })
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    if (!isOpen) return;
    setAppliedCustomCode('');
    setShowCustomInput(false);
    setShowNeedCustomInfo(false);
    setCustomCodeInput('');
    fetchPlans();
  }, [isOpen]);

  if (!isOpen) return null;

  const activePlan = plans.find(p => p.id === selectedPlan) || plans[0];
  const totalPrice = activePlan ? (activePlan.price_per_seat * seats) : 0;

  const handleSeatsChange = (delta: number) => {
    setSeats(prev => Math.max(1, Math.min(1000, prev + delta)));
  };

  const applyCustomCode = () => {
    if (!customCodeInput.trim()) return;
    fetchPlans(customCodeInput.trim());
  };

  const cancelCustomCode = () => {
    setAppliedCustomCode('');
    setCustomCodeInput('');
    setShowCustomInput(false);
    fetchPlans();
  };

  const handlePurchase = () => {
    if (!email.trim()) {
      setError(t('teampricing_error_email'));
      return;
    }
    if (!teamName.trim()) {
      setError(t('teampricing_error_teamname'));
      return;
    }
    setError('');

    const payload = JSON.stringify({
      email: email.trim(),
      seats,
      plan: selectedPlan,
      team_name: teamName.trim(),
      custom_code: appliedCustomCode
    });
    
    const encoded = btoa(
      new TextEncoder()
        .encode(payload)
        .reduce((acc, byte) => acc + String.fromCharCode(byte), '')
    );
    const checkoutUrl = `https://www.xprivo.com/auth/pro-init-team?data=${encodeURIComponent(encoded)}`;
    
    window.open(checkoutUrl, '_blank', 'noopener,noreferrer');
  };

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

          <div className="relative flex-shrink-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-5 text-white border-b border-white/5">
            <div className="flex items-center gap-3">
              <button onClick={onBack} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors">
                <ArrowLeft size={18} />
              </button>
              <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-teal-700 rounded-xl flex items-center justify-center shadow-lg flex-shrink-0">
                <UsersRound className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold tracking-tight">{t('teampricing_title')}</h2>
                <p className="text-gray-300 text-xs font-medium mt-0.5">{t('teampricing_subtitle')}</p>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 sm:p-6">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
              </div>
            ) : (
              <>
                <div className={`grid gap-3 mb-4 ${plans.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {plans.map((plan) => (
                    <button
                      key={plan.id}
                      onClick={() => setSelectedPlan(plan.id)}
                      className={`relative p-4 rounded-xl border-2 transition-all duration-200 text-left ${
                        selectedPlan === plan.id
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-900/20 shadow-md'
                          : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      <div className="font-bold text-gray-900 dark:text-white text-sm mb-1">{plan.name}</div>
                      <div className="text-xl font-extrabold text-gray-900 dark:text-white">
                        {plan.price_per_seat}<span className="text-sm font-medium text-gray-500 dark:text-gray-400">{plan.currency === 'EUR' ? '\u20AC' : plan.currency}</span>
                      </div>
                     <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('teampricing_per_seat_month')}</div>
                      <div className="mt-3 space-y-1">
                        <div className="text-xs text-gray-600 dark:text-gray-400">{plan.requests.toLocaleString()} {t('teampricing_requests_per_user')}</div>
                        <div className="text-xs text-gray-600 dark:text-gray-400">{plan.pro_requests.toLocaleString()} {t('teampricing_pro_requests_per_user')}</div>
                        <div className="text-xs text-gray-600 dark:text-gray-400">{plan.deep_requests.toLocaleString()} {t('teampricing_deep_searches_per_user')}</div>
                      </div>
                      {selectedPlan === plan.id && (
                        <div className="absolute top-2 right-2 w-5 h-5 bg-teal-600 rounded-full flex items-center justify-center">
                          <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        </div>
                      )}
                    </button>
                  ))}
                </div>

                {!appliedCustomCode && !showCustomInput && !showNeedCustomInfo && (
                    <div className="flex flex-col sm:flex-row items-center gap-4 mb-6">
                        <button 
                            onClick={() => setShowCustomInput(true)}
                            className="w-full sm:w-auto px-4 py-2.5 bg-gray-50 hover:bg-gray-100 dark:bg-gray-800/50 dark:hover:bg-gray-800 text-gray-900 dark:text-white text-sm font-semibold rounded-xl border border-gray-200 dark:border-gray-700 transition-colors flex items-center justify-center gap-2 shadow-sm"
                        >
                            <KeyRound size={16} className="text-gray-500 dark:text-gray-400" />
                            {t('teampricing_redeem_custom_plan')}
                        </button>
                        <button 
                            onClick={() => setShowNeedCustomInfo(true)}
                            className="w-full sm:w-auto text-sm text-teal-600 dark:text-teal-400 font-medium hover:underline text-center"
                        >
                            {t('teampricing_need_custom_plan')}
                        </button>
                    </div>
                )}

                {!appliedCustomCode && showCustomInput && (
                    <div className="flex flex-col sm:flex-row gap-2 mb-6">
                        <div className="relative flex-1">
                            <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <input 
                                type="text"
                                value={customCodeInput}
                                onChange={(e) => setCustomCodeInput(e.target.value)}
                                placeholder={t('teampricing_enter_custom_code')}
                                className="w-full pl-9 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-teal-500"
                            />
                        </div>
                        <div className="flex gap-2">
                            <button 
                                onClick={applyCustomCode} 
                                disabled={!customCodeInput.trim()}
                                className="flex-1 sm:flex-none px-4 py-2 bg-gray-900 hover:bg-gray-800 dark:bg-gray-700 dark:hover:bg-gray-600 text-white rounded-lg text-sm font-bold disabled:opacity-50 transition-colors"
                            >
                                {t('api_redeem_button')}
                            </button>
                            <button 
                                onClick={() => {
                                    setShowCustomInput(false);
                                    setCustomCodeInput('');
                                }} 
                                className="px-3 py-2 text-gray-500 dark:text-gray-400 text-sm hover:text-gray-700 dark:hover:text-gray-200"
                            >
                                {t('cancel')}
                            </button>
                        </div>
                    </div>
                )}
{!appliedCustomCode && showNeedCustomInfo && (
                    <div className="mb-6 p-4 sm:p-5 bg-gradient-to-br from-teal-50 to-emerald-50 dark:from-teal-900/10 dark:to-emerald-900/10 border border-teal-100 dark:border-teal-800/50 rounded-xl shadow-sm">
                        <h4 className="text-sm font-bold text-teal-900 dark:text-teal-300 mb-2 flex items-center gap-2">
                            <Scaling className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                            {t('teampricing_tailored_enterprise')}
                        </h4>
                        <p className="text-xs text-teal-800 dark:text-teal-400/90 leading-relaxed mb-4">
                            {t('teampricing_enterprise_desc')}
                        </p>
                        <div className="flex gap-2">
                            <a 
                                href="mailto:teams@xprivo.com"
                                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-bold transition-colors flex items-center gap-2 shadow-sm"
                            >
                                <Mail size={16} />
                                teams@xprivo.com
                            </a>
                            <button 
                                onClick={() => setShowNeedCustomInfo(false)}
                                className="px-3 py-2 text-teal-700 dark:text-teal-400 text-sm font-medium hover:text-teal-800 dark:hover:text-teal-300 hover:underline"
                            >
                                {t('cancel')}
                            </button>
                        </div>
                    </div>
                )}

               {appliedCustomCode && (
                     <div className="flex items-center justify-between bg-teal-50 dark:bg-teal-900/20 px-4 py-3 rounded-lg mb-6 border border-teal-100 dark:border-teal-800/50 shadow-sm">
                         <span className="text-sm font-medium text-teal-800 dark:text-teal-300 flex items-center gap-2">
                             <KeyRound className="w-4 h-4" />
                             {t('teampricing_custom_plan_active')}
                         </span>
                         <button 
                             onClick={cancelCustomCode} 
                             className="text-sm font-bold text-teal-600 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 hover:underline"
                         >
                             {t('cancel')}
                         </button>
                     </div>
                )}

                {activePlan && activePlan.api_credits > 0.1 && (
                  <div className="relative mb-6 mt-3 group">
                    <div className="absolute -top-2.5 right-3 z-20 px-2 py-0.5 bg-red-600 shadow-[0_2px_4px_rgba(220,38,38,0.4)] border border-red-400/50 text-white text-[10px] font-bold uppercase tracking-wider rounded-full whitespace-nowrap leading-tight">
                      {t('teampricing_limited_time')}
                    </div>

                    <div className="relative overflow-hidden p-3 rounded-lg bg-gradient-to-br from-gray-900 via-gray-800 to-black border border-amber-500/40 shadow-[0_0_15px_rgba(245,158,11,0.15)]">
                      <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl group-hover:bg-amber-500/20 transition-all duration-500"></div>
                      <div className="absolute inset-0 opacity-0 group-hover:opacity-10 bg-gradient-to-r from-transparent via-white to-transparent -skew-x-12 translate-x-[-150%] transition-transform duration-1000 ease-in-out"></div>
                      
                      <div className="relative z-10 flex items-start gap-3">
                        <div className="w-8 h-8 bg-gradient-to-br from-amber-400 to-amber-600 rounded-lg flex items-center justify-center flex-shrink-0 shadow-sm p-[1px]">
                          <div className="w-full h-full rounded-[7px] bg-gray-900 flex items-center justify-center">
                            <Gift className="w-4 h-4 text-amber-400" />
                          </div>
                        </div>
                        <div>
                          <div className="font-medium text-amber-400 text-sm hyphens-none">
                            +{activePlan.api_credits}{activePlan.currency === 'EUR' ? '€' : '$'} {t('teampricing_api_credits_free')}
                          </div>
                          <div className="text-xs text-gray-300 hyphens-none mt-0.5">
                            {t('teampricing_welcome_credits')} <span className="text-amber-200/90">{t('teampricing_api_never_expire')}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-4 mb-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      {t('teampricing_number_of_seats')}
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => handleSeatsChange(-1)}
                        disabled={seats <= 1}
                        className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        <Minus size={16} />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={seats}
                        onChange={(e) => {
                          const v = parseInt(e.target.value) || 1;
                          setSeats(Math.max(1, Math.min(1000, v)));
                        }}
                        className="w-20 text-center px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white font-bold text-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                      <button
                        onClick={() => handleSeatsChange(1)}
                        disabled={seats >= 1000}
                        className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        <Plus size={16} />
                      </button>
                      <span className="text-sm text-gray-500 dark:text-gray-400">{t('teampricing_seats_max')}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                     {t('teampricing_business_email')}
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t('teampricing_email_placeholder')}
                      className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm"
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('teampricing_email_hint')}</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      {t('teampricing_team_company_name')}
                    </label>
                    <input
                      type="text"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder={t('teampricing_team_name_placeholder')}
                      className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm"
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('teampricing_team_hint')}</p>
                  </div>
                </div>

                {error && (
                  <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                    <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
                  </div>
                )}
              </>
            )}
          </div>

          {!isLoading && activePlan && (
            <div className="flex-shrink-0 p-4 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border-t border-gray-200 dark:border-gray-800">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <span className="text-2xl font-extrabold text-gray-900 dark:text-white">{totalPrice.toFixed(2)}{activePlan.currency === 'EUR' ? '\u20AC' : activePlan.currency}</span>
                  <span className="text-sm text-gray-500 dark:text-gray-400 ml-1">/{t('per_month')}</span>
                </div>
                <span className="text-xs text-gray-500 dark:text-gray-400">{t('teampricing_excl_vat')}</span>
              </div>
              <button
                onClick={handlePurchase}
                className="w-full bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white font-bold py-3.5 px-6 rounded-xl transition-all duration-200 transform hover:scale-[1.02] shadow-md hover:shadow-lg text-sm sm:text-base"
              >
                {t('teampricing_purchase_button')}
              </button>
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}