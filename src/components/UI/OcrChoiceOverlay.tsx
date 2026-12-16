import React, { useEffect, useRef, useState } from 'react';
import { X, FileText, ScanText, ShieldCheck, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { Portal } from './Portal';
import { useTranslation } from '../../hooks/useTranslation';
import { OCR_CHOICE_EVENT, setOcrHostMounted } from '../../utils/ocrChoice';
import type { OcrChoiceRequest } from '../../utils/ocrChoice';
import { OcrFlowError, getOcrConfig } from '../../utils/pdfOcr';
import type { OcrAnalysis, OcrConfig, OcrRunResult } from '../../utils/pdfOcr';

type Step = 'choose' | 'analyzing' | 'confirm' | 'running' | 'done' | 'error';
type Scope = 'recommended' | 'all';

export function OcrChoiceHost() {
  const [queue, setQueue] = useState<OcrChoiceRequest[]>([]);

  useEffect(() => {
    setOcrHostMounted(true);
    const onRequest = (e: Event) => {
      const detail = (e as CustomEvent<OcrChoiceRequest>).detail;
      if (detail) setQueue((q) => [...q, detail]);
    };
    window.addEventListener(OCR_CHOICE_EVENT, onRequest);
    return () => { window.removeEventListener(OCR_CHOICE_EVENT, onRequest); setOcrHostMounted(false); };
  }, []);

  const current = queue[0];
  if (!current) return null;
  return (
    <OcrChoiceOverlay
      key={current.fileName + queue.length}
      request={current}
      onDone={(outcome) => { current.resolve(outcome); setQueue((q) => q.slice(1)); }}
    />
  );
}

function OcrChoiceOverlay({ request, onDone }: { request: OcrChoiceRequest; onDone: (o: Parameters<OcrChoiceRequest['resolve']>[0]) => void }) {
  const { t } = useTranslation();
  const { flow, fileName } = request;
  const [cfg, setCfg] = useState<OcrConfig>(request.cfg);
  const [step, setStep] = useState<Step>('choose');
  const [scanProgress, setScanProgress] = useState({ done: 0, total: 0 });
  const [analysis, setAnalysis] = useState<OcrAnalysis | null>(null);
  const [scope, setScope] = useState<Scope>('recommended');
  const [runProgress, setRunProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<OcrRunResult | null>(null);
  const [errorCode, setErrorCode] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const finished = useRef(false);

  const finish = (outcome: Parameters<OcrChoiceRequest['resolve']>[0]) => {
    if (finished.current) return;
    finished.current = true;
    onDone(outcome);
  };

  useEffect(() => () => { abortRef.current?.abort(); }, []);

  const pagesFor = (s: Scope, an: OcrAnalysis): number[] => {
    if (s === 'recommended') return an.recommended;
    return Array.from({ length: Math.min(an.total, cfg.maxPages) }, (_, i) => i + 1);
  };
  const creditsFor = (pages: number) => pages * cfg.creditsPerPage;

  const startAnalysis = async () => {
    setStep('analyzing');
    setScanProgress({ done: 0, total: 0 });
    try {
      const fresh = await getOcrConfig(true);
      if (fresh) {
        if (!fresh.eligible) { setErrorCode(fresh.reason || 'ocr_disabled'); setStep('error'); return; }
        setCfg(fresh);
      }
      const an = await flow.analyze((done, total) => setScanProgress({ done, total }));
      setAnalysis(an);
      setScope(an.recommended.length > 0 ? 'recommended' : 'all');
      setStep('confirm');
    } catch (e) {
      console.warn('[ocr] analysis failed', e);
      setErrorCode('failed');
      setStep('error');
    }
  };

  const startOcr = async () => {
    if (!analysis) return;
    const pages = pagesFor(scope, analysis);
    if (pages.length === 0) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRunProgress({ done: 0, total: pages.length });
    setStep('running');
    try {
      const res = await flow.run(pages, (done, total) => setRunProgress({ done, total }), ctrl.signal);
      if (res.ocrPages.length === 0 && res.fatal) { setErrorCode(res.fatal); setStep('error'); return; }
      setResult(res);
      if (res.failedPages.length === 0) {
        finish({ kind: 'ocr', text: res.text, ocrPages: res.ocrPages.length });
      } else {
        setStep('done');
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') { finish({ kind: 'regular' }); return; }
      setErrorCode(e instanceof OcrFlowError ? e.code : 'failed');
      if (e instanceof OcrFlowError && typeof e.creditsRemaining === 'number') setCfg((c) => ({ ...c, creditsRemaining: e.creditsRemaining as number }));
      setStep('error');
    }
  };

  const closeX = () => {
    if (step === 'running') abortRef.current?.abort();
    else finish({ kind: 'cancel' });
  };

  const errorText = (code: string): string => {
    if (code === 'show_limit_reached_pro') return t('ocr_error_credits');
    if (code === 'ocr_daily_limit') return t('ocr_error_daily');
    if (code === 'ocr_team_only' || code === 'ocr_disabled' || code === 'ocr_unavailable' || code === 'show_upgrade_pro') return t('ocr_error_unavailable');
    if (code === 'ocr_too_many_pages') return t('ocr_max_pages_note', { n: cfg.maxPages });
    return t('ocr_error_generic');
  };

  const btnPrimary = 'px-5 py-3 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed';
  const btnSecondary = 'px-5 py-3 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 font-semibold rounded-xl transition-colors';

  const pagesNow = analysis ? pagesFor(scope, analysis) : [];
  const creditsNow = creditsFor(pagesNow.length);
  const enough = cfg.creditsRemaining >= creditsNow;
  const pct = runProgress.total > 0 ? Math.round((runProgress.done / runProgress.total) * 100) : 0;

  return (
    <Portal>
      <div className="fixed inset-0 z-[10010] flex items-center justify-center p-4" style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
        <div className="absolute inset-0 bg-black bg-opacity-50 backdrop-blur-sm" onClick={step === 'running' ? undefined : closeX} />
        <div className="relative max-w-[560px] max-h-full overflow-y-auto bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700" onClick={(e) => e.stopPropagation()}>
          <button onClick={closeX} className="absolute top-4 right-4 z-20 p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 bg-white/80 dark:bg-gray-800/80 rounded-full" aria-label={t('modal_close')}>
            <X size={20} />
          </button>

          <div className="p-6">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white pr-10">{t('ocr_title')}</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 mb-5 truncate" title={fileName}>{fileName}</p>

            {step === 'choose' && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button onClick={() => finish({ kind: 'regular' })} className="text-left p-4 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors">
                    <FileText className="w-6 h-6 text-gray-600 dark:text-gray-300 mb-2" />
                    <div className="font-semibold text-gray-900 dark:text-white">{t('ocr_regular_title')}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('ocr_regular_text')}</div>
                  </button>
                  <button onClick={startAnalysis} className="text-left p-4 rounded-xl border-2 border-blue-500 dark:border-blue-400 bg-blue-50/60 dark:bg-blue-900/20 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors">
                    <ScanText className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
                    <div className="font-semibold text-gray-900 dark:text-white">{t('ocr_ocr_title')}</div>
                    <div className="text-xs text-gray-600 dark:text-gray-300 mt-1">{t('ocr_ocr_text')}</div>
                    <div className="text-xs font-semibold text-blue-700 dark:text-blue-300 mt-2">{t('ocr_price_per_page', { n: cfg.creditsPerPage })}</div>
                  </button>
                </div>
                <div className="mt-4 flex gap-3 p-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/60">
                  <ShieldCheck className="w-5 h-5 text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-green-900 dark:text-green-200 leading-relaxed"><span className="font-semibold">{t('ocr_badge_e2ee')}.</span> {t('ocr_privacy')}</p>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">{t('ocr_price_hint')}</p>
              </>
            )}

            {step === 'analyzing' && (
              <div className="py-8 text-center">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-400 mx-auto mb-3" />
                <p className="text-sm text-gray-700 dark:text-gray-300">
                  {scanProgress.total > 0 ? t('ocr_analyzing_progress', { done: scanProgress.done, total: scanProgress.total }) : t('ocr_analyzing')}
                </p>
              </div>
            )}

            {step === 'confirm' && analysis && (
              <>
                <p className="text-sm text-gray-800 dark:text-gray-200 mb-4">
                  {analysis.recommendedTotal > 0
                    ? t('ocr_pages_need', { n: analysis.recommendedTotal, total: analysis.total })
                    : t('ocr_pages_none')}
                </p>

                <div className="space-y-2 mb-4">
                  {analysis.recommended.length > 0 && (
                    <label className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer ${scope === 'recommended' ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-900/20' : 'border-gray-200 dark:border-gray-700'}`}>
                      <input type="radio" name="ocr-scope" checked={scope === 'recommended'} onChange={() => setScope('recommended')} />
                      <span className="text-sm text-gray-900 dark:text-white">{t('ocr_opt_recommended', { n: creditsFor(analysis.recommended.length) })}</span>
                    </label>
                  )}
                  <label className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer ${scope === 'all' ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-900/20' : 'border-gray-200 dark:border-gray-700'}`}>
                    <input type="radio" name="ocr-scope" checked={scope === 'all'} onChange={() => setScope('all')} />
                    <span className="text-sm text-gray-900 dark:text-white">{t('ocr_opt_all', { n: creditsFor(Math.min(analysis.total, cfg.maxPages)) })}</span>
                  </label>
                </div>

                {(analysis.total > cfg.maxPages || analysis.recommendedTotal > cfg.maxPages) && (
                  <p className="text-xs text-amber-700 dark:text-amber-400 mb-2">{t('ocr_max_pages_note', { n: cfg.maxPages })}</p>
                )}
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{t('ocr_balance', { n: cfg.creditsRemaining })}</p>
                {!enough && <p className="text-xs text-red-600 dark:text-red-400 mb-2">{t('ocr_not_enough')}</p>}
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-5">{t('ocr_refund_note')}</p>

                <div className="flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
                  <button onClick={() => finish({ kind: 'regular' })} className={btnSecondary}>{t('ocr_btn_regular')}</button>
                  <button onClick={startOcr} disabled={!enough || pagesNow.length === 0} className={btnPrimary}>{t('ocr_btn_start', { n: creditsNow })}</button>
                </div>
              </>
            )}

            {step === 'running' && (
              <div className="py-4">
                <div className="flex items-center gap-3 mb-3">
                  <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
                  <p className="text-sm text-gray-800 dark:text-gray-200">{t('ocr_running')} <span className="text-gray-500 dark:text-gray-400">{t('ocr_running_progress', { done: runProgress.done, total: runProgress.total })}</span></p>
                </div>
                <div className="h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                  <div className="h-full bg-blue-600 dark:bg-blue-400 transition-all" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">{t('ocr_refund_note')}</p>
                <div className="mt-5 flex justify-end">
                  <button onClick={closeX} className={btnSecondary}>{t('ocr_btn_stop')}</button>
                </div>
              </div>
            )}

            {step === 'done' && result && (
              <div className="py-2">
                <div className="flex items-start gap-3 mb-5">
                  <CheckCircle2 className="w-6 h-6 text-green-600 dark:text-green-400 shrink-0" />
                  <div>
                    <p className="font-semibold text-gray-900 dark:text-white">{t('ocr_done_title')}</p>
                    <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">{t('ocr_done_text', { n: result.failedPages.length })}</p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button onClick={() => finish({ kind: 'ocr', text: result.text, ocrPages: result.ocrPages.length })} className={btnPrimary}>{t('ocr_btn_continue')}</button>
                </div>
              </div>
            )}

            {step === 'error' && (
              <div className="py-2">
                <div className="flex items-start gap-3 mb-5">
                  <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0" />
                  <p className="text-sm text-gray-800 dark:text-gray-200">{errorText(errorCode)}</p>
                </div>
                <div className="flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
                  <button onClick={() => finish({ kind: 'cancel' })} className={btnSecondary}>{t('modal_close')}</button>
                  <button onClick={() => finish({ kind: 'regular' })} className={btnPrimary}>{t('ocr_btn_regular')}</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}
