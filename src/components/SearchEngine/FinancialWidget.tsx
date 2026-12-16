import React, { useState } from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { SuggestionItem } from './SearchSuggestions';
import { useTranslation } from '../../hooks/useTranslation';

function alreadyHasSign(val?: string): boolean {
  if (!val) return false;
  const trimmed = val.trimStart();
  return trimmed.startsWith('+') || trimmed.startsWith('-');
}

interface FinancialWidgetProps {
  item: SuggestionItem;
}

function isPositiveChange(val?: string): boolean | null {
  if (!val) return null;
  const n = parseFloat(val.replace(/[^0-9.\-]/g, ''));
  if (isNaN(n)) return null;
  return n >= 0;
}

function parsePrice(val?: string): number | null {
  if (!val) return null;
  const cleaned = val.replace(/,(?=\d{3})/g, '').replace(/[^0-9.\-]/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

function TickerLogo({ term, displayName, assetType }: { term: string; displayName: string; assetType?: string }) {
  const [failed, setFailed] = useState(false);
  const imgUrl = assetType === 'crypto'
    ? `https://quickassets.xprivo.com/cryptos/50/${encodeURIComponent(term)}.png`
    : `https://quickassets.xprivo.com/stocks/50/${encodeURIComponent(term)}.png`;

  if (failed) {
    return (
      <div className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-sm font-bold text-gray-500 dark:text-gray-400 flex-shrink-0">
        {term.slice(0, 2)}
      </div>
    );
  }

  return (
    <img
      src={imgUrl}
      alt={displayName}
      className="w-10 h-10 rounded-xl object-cover bg-white dark:bg-gray-700 flex-shrink-0 border border-gray-100 dark:border-gray-700"
      onError={() => setFailed(true)}
    />
  );
}

interface ChangeEntry {
  pct?: string | null;
  pts?: string | null;
  label: string;
}

function ChangeCell({ entry }: { entry: ChangeEntry }) {
  const { t } = useTranslation();
  const { pct, pts, label } = entry;
  const primary = pct || pts;
  if (!primary) return null;
  const pos = isPositiveChange(primary);
  if (pos === null) return null;

  const pctDisplay = pct ? ((!alreadyHasSign(pct) && pos) ? '+' : '') + pct : null;
  const ptsDisplay = pts ? ((!alreadyHasSign(pts) && pos) ? '+' : '') + pts : null;

  return (
    <div className={`flex items-center gap-1.5 px-3 py-2 rounded-xl ${
      pos ? 'bg-emerald-50 dark:bg-emerald-900/20' : 'bg-red-50 dark:bg-red-900/20'
    }`}>
      {pos
        ? <TrendingUp size={14} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
        : <TrendingDown size={14} className="text-red-500 dark:text-red-400 flex-shrink-0" />
      }
      <div className="min-w-0">
        {pctDisplay && (
          <div className={`text-xs font-semibold leading-tight ${
            pos ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
          }`}>
            {pctDisplay}
          </div>
        )}
        {ptsDisplay && (
          <div className={`text-[10px] leading-tight ${
            pos ? 'text-emerald-600/70 dark:text-emerald-500/70' : 'text-red-500/70 dark:text-red-400/70'
          }`}>
            {ptsDisplay} {t('financial_pts')}
          </div>
        )}
        <div className="text-[10px] text-gray-400 dark:text-gray-500 leading-none mt-0.5">{label}</div>
      </div>
    </div>
  );
}

function ChangeGrid({ item }: { item: SuggestionItem }) {
  const { t } = useTranslation();
  
  const entries: ChangeEntry[] = [
    {
      label: t('financial_24h'),
      pct: item.change_24h_pct ?? (item.change_24h?.includes('%') ? item.change_24h : null),
      pts: item.change_24h_pts ?? (!item.change_24h?.includes('%') ? item.change_24h : null),
    },
    {
      label: t('financial_7d'),
      pct: item.change_7d_pct ?? (item.change_7d?.includes('%') ? item.change_7d : null),
      pts: item.change_7d_pts ?? (!item.change_7d?.includes('%') ? item.change_7d : null),
    },
  ].filter(e => e.pct || e.pts);

  if (entries.length === 0) return null;

  return (
    <div className={`grid gap-2 ${entries.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
      {entries.map((e, i) => <ChangeCell key={i} entry={e} />)}
    </div>
  );
}

function getInversePairName(name: string): string | null {
  const slashMatch = name.match(/^([A-Z]{2,6})\s*[\/\-]\s*([A-Z]{2,6})$/i);
  if (slashMatch) return `${slashMatch[2]}/${slashMatch[1]}`;
  return null;
}

function formatInversePrice(priceVal: number): string {
  if (priceVal === 0) return '0';
  const inv = 1 / priceVal;
  if (inv >= 100) return inv.toFixed(4);
  if (inv >= 1) return inv.toFixed(6);
  return inv.toFixed(8);
}

export function FinancialWidget({ item }: FinancialWidgetProps) {
  const { t } = useTranslation();
  const isCurrency = item.asset_type === 'currency';
  const isCrypto = item.asset_type === 'crypto';
  const showLogo = !isCurrency;

  const tickerName = item.display_name.replace(/\s*\([^)]+\)\s*$/, '').trim();
  const tickerSymbol = item.term;

  let assetTypeLabel = t('financial_stock');
  if (isCurrency) assetTypeLabel = t('financial_forex');
  else if (isCrypto) assetTypeLabel = t('financial_crypto');

  const priceNum = parsePrice(item.price);
  const inversePairName = isCurrency ? getInversePairName(tickerName) : null;
  const inversePrice = priceNum && priceNum !== 0 ? formatInversePrice(priceNum) : null;

  const pos24h = isPositiveChange(item.change_24h_pct ?? item.change_24h);

  return (
    <div className="space-y-3">
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 pt-4 pb-3">
          <div className="flex items-start gap-3 mb-3">
            {showLogo && (
              <TickerLogo term={tickerSymbol} displayName={tickerName} assetType={item.asset_type} />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white leading-tight">
                  {tickerName}
                </h3>
                <span className="text-xs text-gray-400 dark:text-gray-500 font-mono">{tickerSymbol}</span>
              </div>
              <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                {assetTypeLabel}
              </div>
            </div>
          </div>

          <div className="text-2xl font-bold text-gray-900 dark:text-white mb-3">
            {item.price}
          </div>

          <ChangeGrid item={item} />

          {item.mcap && item.mcap !== 'N/A' && (
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
              <span className="text-xs text-gray-400 dark:text-gray-500">{t('financial_market_cap')}</span>
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{item.mcap}</span>
            </div>
          )}
        </div>
      </div>

      {isCurrency && inversePairName && inversePrice && (
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-4 pt-4 pb-3">
            <div className="flex-1 min-w-0 mb-3">
              <div className="flex items-baseline gap-2 flex-wrap">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white leading-tight">
                  {inversePairName}
                </h3>
              </div>
              <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{t('financial_forex')}</div>
            </div>

            <div className="text-2xl font-bold text-gray-900 dark:text-white mb-3">
              {inversePrice}
            </div>

            {(item.change_24h || item.change_24h_pct) && pos24h !== null && (
              <div className="grid grid-cols-1 gap-2">
                <ChangeCell entry={{
                  label: t('financial_24h_inv'),
                  pct: item.change_24h_pct ? (pos24h ? '-' : '+') + item.change_24h_pct.replace(/^[+-]/, '') : null,
                  pts: item.change_24h_pts ? (pos24h ? '-' : '+') + item.change_24h_pts.replace(/^[+-]/, '') : null,
                }} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}