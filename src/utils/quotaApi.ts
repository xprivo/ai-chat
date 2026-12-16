export interface QuotaInfo {
  requests_remaining: number;
  pro_requests_remaining: number;
  deep_requests: number;
  expires: number;
  status: 'renews' | 'ends';
  expired: boolean;
  team_role?: 'admin' | 'member' | 'none';
  is_team_member?: boolean;
  has_api_voucher?: boolean;
  api_voucher_code?: string;
  api_voucher_amount?: number;
  plan_tier?: 'pro' | 'ultra';
}

export interface QuotaUpgradeInfo {
  requests: number;
  pro_requests: number;
  deep_requests: number;
  price: string;
  checkout_url: string;
}

export async function fetchQuotaUpgradeInfo(proKey: string): Promise<QuotaUpgradeInfo | null> {
  try {
    const response = await fetch('https://www.xprivo.com/auth/quota-upgrade', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ pro_key: proKey })
    });

    if (!response.ok) {
      throw new Error('Failed to fetch quota upgrade info');
    }

    return await response.json();
  } catch (error) {
    console.error('Error fetching quota upgrade info');
    return null;
  }
}

export async function fetchQuotaInfo(proKey: string): Promise<QuotaInfo | null> {
  try {
    const response = await fetch('https://www.xprivo.com/auth/quota', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ pro_key: proKey })
    });

    if (!response.ok) {
      throw new Error('Failed to fetch quota info');
    }

    const data = await response.json();
    return {
      requests_remaining: data.requests_remaining,
      pro_requests_remaining: data.pro_requests_remaining,
      deep_requests: data.deep_requests,
      expires: data.expires,
      status: data.status,
      expired: data.expired,
      team_role: data.team_role,
      is_team_member: data.is_team_member,
      has_api_voucher: data.has_api_voucher,
      api_voucher_code: data.api_voucher_code,
      api_voucher_amount: data.api_voucher_amount,
      plan_tier: data.plan_tier === 'ultra' ? 'ultra' : 'pro'
    };
  } catch (error) {
    console.error('Error fetching quota info');
    return null;
  }
}