
export const XP_FALLBACK_EVENT = 'xp-fallback-consent';
let hosts = 0;
let remembered: boolean | null = null;

export interface XpFallbackRequest { resolve: (allowed: boolean) => void }

export function setXpFallbackHostMounted(mounted: boolean): void { hosts = Math.max(0, hosts + (mounted ? 1 : -1)); }

export function askXpFallbackConsent(): Promise<boolean> {
  if (remembered !== null) return Promise.resolve(remembered);
  return new Promise((resolve) => {
    if (hosts <= 0) { resolve(false); return; }
    window.dispatchEvent(new CustomEvent<XpFallbackRequest>(XP_FALLBACK_EVENT, {
      detail: { resolve: (allowed) => { remembered = allowed; resolve(allowed); } },
    }));
  });
}
