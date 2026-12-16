import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { ConfirmOverlay } from './ConfirmOverlay';
import { XP_FALLBACK_EVENT, setXpFallbackHostMounted } from '../../utils/xpFallbackConsent';
import type { XpFallbackRequest } from '../../utils/xpFallbackConsent';

export function XpFallbackHost() {
  const { t } = useTranslation();
  const [req, setReq] = useState<XpFallbackRequest | null>(null);

  useEffect(() => {
    setXpFallbackHostMounted(true);
    const onAsk = (e: Event) => setReq((e as CustomEvent<XpFallbackRequest>).detail);
    window.addEventListener(XP_FALLBACK_EVENT, onAsk);
    return () => { window.removeEventListener(XP_FALLBACK_EVENT, onAsk); setXpFallbackHostMounted(false); };
  }, []);

  if (!req) return null;
  const answer = (allowed: boolean) => { req.resolve(allowed); setReq(null); };
  return (
    <ConfirmOverlay
      title={t('xp_fallback_title')}
      message={t('xp_fallback_message')}
      confirmLabel={t('xp_fallback_confirm')}
      icon={<Lock size={28} className="text-blue-600 dark:text-[#d9a420]" />}
      onConfirm={() => answer(true)}
      onCancel={() => answer(false)}
    />
  );
}
