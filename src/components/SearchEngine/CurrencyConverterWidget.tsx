import React, { useState, useEffect, useCallback, useRef } from 'react';
import { TrendingUp, TrendingDown, ArrowLeftRight, RefreshCw } from 'lucide-react';
import { SuggestionItem } from './SearchSuggestions';
import { useTranslation } from '../../hooks/useTranslation';

interface CurrencyConverterWidgetProps {
  item: SuggestionItem;
  initialAmount?: number | null;
  initialFromCurrency?: string | null;
}

function isPositiveChange(val?: string | null): boolean | null {
  if (!val) return null;
  const n = parseFloat(val.replace(/[^0-9.\-]/g, ''));
  if (isNaN(n)) return null;
  return n >= 0;
}

function adjustSign(val: string | null | undefined, pos: boolean, flipped: boolean): string | null {
  if (!val) return null;
  const effectivePos = flipped ? !pos : pos;
  const stripped = val.replace(/^[+-]\s*/, '');
  return `${effectivePos ? '+' : '-'}${stripped}`;
}

interface ChangeDisplay {
  pct: string | null;
  pts: string | null;
  isPos: boolean | null;
}

function getAdjustedChangeDual(
  pct?: string | null,
  pts?: string | null,
  flipped?: boolean
): ChangeDisplay {
  const primary = pct || pts;
  if (!primary) return { pct: null, pts: null, isPos: null };
  const pos = isPositiveChange(primary);
  if (pos === null) return { pct: null, pts: null, isPos: null };
  const f = flipped ?? false;
  return {
    pct: adjustSign(pct, pos, f),
    pts: adjustSign(pts, pos, f),
    isPos: f ? !pos : pos,
  };
}

function parsePrice(val?: string): number | null {
  if (!val) return null;
  const cleaned = val.replace(/,(?=\d{3})/g, '').replace(/[^0-9.\-]/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

function formatAmount(num: number, decimals?: number): string {
  if (!isFinite(num)) return '—';
  const abs = Math.abs(num);
  let d = decimals;
  if (d === undefined) {
    if (abs >= 1000) d = 2;
    else if (abs >= 1) d = 4;
    else if (abs >= 0.01) d = 6;
    else d = 8;
  }
  return num.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

function parsePairNames(displayName: string): { from: string; to: string } | null {
  const m = displayName.match(/^([A-Z]{2,6})\s*[\/\-]\s*([A-Z]{2,6})/i);
  if (m) return { from: m[1].toUpperCase(), to: m[2].toUpperCase() };
  return null;
}

function getCryptoOrCurrencySymbol(ticker: string): string {
  const map: Record<string, string> = {
    USD: '$', EUR: '€', GBP: '£', JPY: '¥', CNY: '¥', CHF: 'Fr', CAD: 'CA$', AUD: 'A$',
    NZD: 'NZ$', HKD: 'HK$', SGD: 'S$', NOK: 'kr', SEK: 'kr', DKK: 'kr',
    PLN: 'zł', CZK: 'Kč', HUF: 'Ft', RON: 'lei', BGN: 'лв', HRK: 'kn',
    RUB: '₽', INR: '₹', BRL: 'R$', MXN: 'MX$', KRW: '₩', ZAR: 'R',
    BTC: '₿', ETH: 'Ξ',
  };
  return map[ticker] || ticker;
}

function TickerLogo({ term, assetType }: { term: string; assetType?: string }) {
  const [failed, setFailed] = useState(false);
  const imgUrl = assetType === 'crypto'
    ? `https://quickassets.xprivo.com/cryptos/50/${encodeURIComponent(term)}.png`
    : `https://quickassets.xprivo.com/stocks/50/${encodeURIComponent(term)}.png`;

  if (failed || assetType === 'currency') {
    return (
      <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-xs font-bold text-blue-700 dark:text-blue-300 flex-shrink-0">
        {term.slice(0, 3)}
      </div>
    );
  }

  return (
    <img
      src={imgUrl}
      alt={term}
      className="w-9 h-9 rounded-xl object-cover bg-white dark:bg-gray-700 flex-shrink-0 border border-gray-100 dark:border-gray-700"
      onError={() => setFailed(true)}
    />
  );
}

export function CurrencyConverterWidget({ item, initialAmount, initialFromCurrency }: CurrencyConverterWidgetProps) {
  const { t } = useTranslation();

  const isCrypto = item.asset_type === 'crypto';
  const isCurrency = item.asset_type === 'currency';

  const pair = parsePairNames(item.display_name);
  const fromTicker = isCrypto ? item.term : (pair?.from || item.term);
  const toTicker = isCurrency && pair ? pair.to : (isCrypto ? 'USD' : 'USD');

  const rate = parsePrice(item.price);

  const needsFlip = initialFromCurrency
    ? initialFromCurrency.toUpperCase() === toTicker && initialFromCurrency.toUpperCase() !== fromTicker
    : false;

  const [fromAmount, setFromAmount] = useState(() =>
    initialAmount != null ? String(initialAmount) : '1'
  );
  const [toAmount, setToAmount] = useState('');
  const [flipped, setFlipped] = useState(needsFlip);
  const fromInputRef = useRef<HTMLInputElement>(null);

  const effectiveRate = flipped ? (rate && rate !== 0 ? 1 / rate : null) : rate;
  const displayFrom = flipped ? toTicker : fromTicker;
  const displayTo = flipped ? fromTicker : toTicker;

  const convert = useCallback((amountStr: string, r: number | null) => {
    const normalized = amountStr.replace(/,(?=\d{3})/g, '').replace(',', '.');
    const n = parseFloat(normalized);
    if (!r || isNaN(n)) return '';
    return formatAmount(n * r);
  }, []);

  useEffect(() => {
    setToAmount(convert(fromAmount, effectiveRate));
  }, [fromAmount, effectiveRate, convert]);

  useEffect(() => {
    if (initialAmount != null) {
      setFromAmount(String(initialAmount));
    }
  }, [initialAmount]);

  const handleFromChange = (val: string) => {
    const cleaned = val.replace(/[^0-9.,]/g, '');
    setFromAmount(cleaned);
    setToAmount(convert(cleaned, effectiveRate));
  };

  const handleToChange = (val: string) => {
    const cleaned = val.replace(/[^0-9.,]/g, '');
    setToAmount(cleaned);
    const normalized = cleaned.replace(/,(?=\d{3})/g, '').replace(',', '.');
    const n = parseFloat(normalized);
    if (!effectiveRate || isNaN(n)) { setFromAmount(''); return; }
    setFromAmount(formatAmount(n / effectiveRate));
  };

  const handleFlip = () => {
    const rawTo = toAmount.replace(/,/g, '');
    setFlipped(f => !f);
    setFromAmount(rawTo || '1');
  };

  const change24h = getAdjustedChangeDual(item.change_24h_pct ?? item.change_24h, item.change_24h_pts, flipped);
  const change7d = getAdjustedChangeDual(item.change_7d_pct ?? item.change_7d, item.change_7d_pts, flipped);
  const pos24h = change24h.isPos;
  const pos7d = change7d.isPos;

  const fromSymbol = getCryptoOrCurrencySymbol(displayFrom);
  const toSymbol = getCryptoOrCurrencySymbol(displayTo);

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm mt-4 mb-2">
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-center gap-2.5 mb-3">
          <TickerLogo term={fromTicker} assetType={item.asset_type} />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-2 flex-wrap">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white leading-tight">
                {item.display_name.replace(/\s*\([^)]+\)\s*$/, '').trim()}
              </h3>
              <span className="text-xs text-gray-400 dark:text-gray-500 font-mono">{item.term}</span>
            </div>
            <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
              {isCrypto ? t('currencyconv_cryptocurrency') : t('currencyconv_forex')}
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            <div className="text-xl font-bold text-gray-900 dark:text-white">{item.price}</div>
            
            {pos24h !== null && (change24h.pct || change24h.pts) && (
              <div className={`flex items-center gap-1 text-xs font-semibold justify-end mt-0.5 ${pos24h ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                {pos24h ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                {change24h.pct}
                {change24h.pct && change24h.pts && <span className="opacity-50 mx-0.5 font-normal">/</span>}
                {change24h.pts && <span className="font-normal opacity-70">{change24h.pts}</span>}
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-gray-100 dark:border-gray-700 pt-3">
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 dark:text-gray-500 font-medium select-none">
                  {fromSymbol !== displayFrom ? fromSymbol : ''}
                </span>
                <input
                  ref={fromInputRef}
                  type="text"
                  inputMode="decimal"
                  value={fromAmount}
                  onChange={e => handleFromChange(e.target.value)}
                  className={`w-full bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 rounded-xl py-2.5 text-right pr-3 text-base font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all ${fromSymbol !== displayFrom ? 'pl-7' : 'pl-3'}`}
                  placeholder="0"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500 dark:text-gray-400 pointer-events-none hidden">
                  {displayFrom}
                </span>
              </div>
              <div className="text-center text-xs text-gray-400 dark:text-gray-500 mt-1 font-medium">{displayFrom}</div>
            </div>

            <button
              onClick={handleFlip}
              className="flex-shrink-0 w-9 h-9 min-w-[2.25rem] min-h-[2.25rem] flex items-center justify-center rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors border border-blue-100 dark:border-blue-800/40"
              title={t('currencyconv_swap_title')}
            >
              <ArrowLeftRight size={15} />
            </button>

            <div className="flex-1 min-w-0">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 dark:text-gray-500 font-medium select-none">
                  {toSymbol !== displayTo ? toSymbol : ''}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={toAmount}
                  onChange={e => handleToChange(e.target.value)}
                  className={`w-full bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 rounded-xl py-2.5 text-right pr-3 text-base font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all ${toSymbol !== displayTo ? 'pl-7' : 'pl-3'}`}
                  placeholder="0"
                />
              </div>
              <div className="text-center text-xs text-gray-400 dark:text-gray-500 mt-1 font-medium">{displayTo}</div>
            </div>
          </div>

          {rate && (
            <div className="mt-2.5 text-center text-xs text-gray-400 dark:text-gray-500">
              1 {displayFrom} = {formatAmount(flipped ? (1 / rate) : rate)} {displayTo}
            </div>
          )}
        </div>

        {(pos24h !== null || pos7d !== null) && (
          <div className="grid grid-cols-2 gap-2 mt-3">
            {pos24h !== null && (change24h.pct || change24h.pts) && (
              <div className={`flex items-center gap-1.5 px-3 py-2 rounded-xl ${pos24h ? 'bg-emerald-50 dark:bg-emerald-900/20' : 'bg-red-50 dark:bg-red-900/20'}`}>
                {pos24h
                  ? <TrendingUp size={13} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                  : <TrendingDown size={13} className="text-red-500 dark:text-red-400 flex-shrink-0" />
                }
                <div>
                  {change24h.pct && (
                    <div className={`text-xs font-semibold leading-tight ${pos24h ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                      {change24h.pct}
                    </div>
                  )}
                  {change24h.pts && (
                    <div className={`text-[10px] leading-tight ${pos24h ? 'text-emerald-600/70 dark:text-emerald-500/70' : 'text-red-500/70 dark:text-red-400/70'}`}>
                      {change24h.pts} {t('currencyconv_pts')}
                    </div>
                  )}
                  <div className="text-[10px] text-gray-400 dark:text-gray-500 leading-none mt-0.5">{t('currencyconv_24h')}</div>
                </div>
              </div>
            )}

            {item.asset_type !== 'currency' && pos7d !== null && (change7d.pct || change7d.pts) && (
              <div className={`flex items-center gap-1.5 px-3 py-2 rounded-xl ${pos7d ? 'bg-emerald-50 dark:bg-emerald-900/20' : 'bg-red-50 dark:bg-red-900/20'}`}>
                {pos7d
                  ? <TrendingUp size={13} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                  : <TrendingDown size={13} className="text-red-500 dark:text-red-400 flex-shrink-0" />
                }
                <div>
                  {change7d.pct && (
                    <div className={`text-xs font-semibold leading-tight ${pos7d ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                      {change7d.pct}
                    </div>
                  )}
                  {change7d.pts && (
                    <div className={`text-[10px] leading-tight ${pos7d ? 'text-emerald-600/70 dark:text-emerald-500/70' : 'text-red-500/70 dark:text-red-400/70'}`}>
                      {change7d.pts} {t('currencyconv_pts')}
                    </div>
                  )}
                  <div className="text-[10px] text-gray-400 dark:text-gray-500 leading-none mt-0.5">{t('currencyconv_7d')}</div>
                </div>
              </div>
            )}
          </div>
        )}

        {item.mcap && item.mcap !== 'N/A' && (
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
            <span className="text-xs text-gray-400 dark:text-gray-500">{t('currencyconv_market_cap')}</span>
            <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{item.mcap}</span>
          </div>
        )}
      </div>
    </div>
  );
}