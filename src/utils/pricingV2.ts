type PricingContext = 'chat' | 'se' | 'pro';

const pricingUrls: Record<PricingContext, string> = {
  chat: 'https://www.xprivo.com/auth/pricing?chat=1',
  se: 'https://www.xprivo.com/auth/pricing?se=1',
  pro: 'https://www.xprivo.com/auth/pricing',
};

const cachedPricing = new Map<PricingContext, Record<string, unknown>>();
const pendingPricing = new Map<PricingContext, Promise<Record<string, unknown> | null>>();

export function getPricingV2(context: PricingContext): Promise<Record<string, unknown> | null> {
  const cached = cachedPricing.get(context);
  if (cached) return Promise.resolve(cached);

  const pending = pendingPricing.get(context);
  if (pending) return pending;

  const request = fetch(pricingUrls[context])
    .then(async (response) => {
      if (!response.ok) return null;
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
      const pricing = data as Record<string, unknown>;
      cachedPricing.set(context, pricing);
      return pricing;
    })
    .catch(() => null)
    .finally(() => {
      pendingPricing.delete(context);
    });

  pendingPricing.set(context, request);
  return request;
}
