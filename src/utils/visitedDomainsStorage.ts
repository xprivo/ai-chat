import { capacitorStorage } from './capacitorStorage';

export interface VisitedDomain {
  domain: string;
  visitCount: number;
}

const VISITED_DOMAINS_KEY = 'browser_visited_domains';
const MAX_VISITS = 100;
const MAX_STORED_DOMAINS = 500;

function extractDomain(url: string): string | null {
  try {
    const hostname = new URL(url).hostname;
    return hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

export async function getVisitedDomains(): Promise<VisitedDomain[]> {
  const raw = await capacitorStorage.getItem(VISITED_DOMAINS_KEY);
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

export async function trackVisitedDomain(url: string): Promise<VisitedDomain[]> {
  const domain = extractDomain(url);
  if (!domain) return getVisitedDomains();

  const domains = await getVisitedDomains();
  const idx = domains.findIndex(d => d.domain === domain);

  if (idx >= 0) {
    domains[idx].visitCount = Math.min(domains[idx].visitCount + 1, MAX_VISITS);
  } else {
    domains.push({ domain, visitCount: 1 });
  }

  if (domains.length > MAX_STORED_DOMAINS) {
    domains.sort((a, b) => b.visitCount - a.visitCount);
    domains.splice(MAX_STORED_DOMAINS);
  }

  await capacitorStorage.setItem(VISITED_DOMAINS_KEY, JSON.stringify(domains));
  return domains;
}

export async function deleteAllVisitedDomains(): Promise<void> {
  await capacitorStorage.setItem(VISITED_DOMAINS_KEY, JSON.stringify([]));
}

export function sortVisitedDomains(domains: VisitedDomain[]): VisitedDomain[] {
  return [...domains].sort((a, b) => {
    if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
    return a.domain.localeCompare(b.domain);
  });
}
