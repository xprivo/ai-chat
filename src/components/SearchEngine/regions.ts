export interface Region {
  code: string;
  labelKey: string;
  flag: string;
  market: string;
  shoppingSite: string;
}

export const REGIONS: Region[] = [
  { code: 'LU', labelKey: 'region_LU', flag: '\u{1F1F1}\u{1F1FA}', market: 'fr-LU', shoppingSite: 'amazon.de' },
  { code: 'FR', labelKey: 'region_FR', flag: '\u{1F1EB}\u{1F1F7}', market: 'fr-FR', shoppingSite: 'amazon.fr' },
  { code: 'GB', labelKey: 'region_GB', flag: '\u{1F1EC}\u{1F1E7}', market: 'en-GB', shoppingSite: 'amazon.co.uk' },
  { code: 'DE', labelKey: 'region_DE', flag: '\u{1F1E9}\u{1F1EA}', market: 'de-DE', shoppingSite: 'idealo.de' },
  { code: 'IT', labelKey: 'region_IT', flag: '\u{1F1EE}\u{1F1F9}', market: 'it-IT', shoppingSite: 'amazon.it' },
  { code: 'AU', labelKey: 'region_AU', flag: '\u{1F1E6}\u{1F1FA}', market: 'en-AU', shoppingSite: 'amazon.com.au' },
  { code: 'US', labelKey: 'region_US', flag: '\u{1F1FA}\u{1F1F8}', market: 'en-US', shoppingSite: 'amazon.com' },
  { code: 'ES', labelKey: 'region_ES', flag: '\u{1F1EA}\u{1F1F8}', market: 'es-ES', shoppingSite: 'amazon.es' },
  { code: 'ES-CA', labelKey: 'region_ES_CA', flag: '\u{1F1EA}\u{1F1F8}', market: 'ca-ES', shoppingSite: 'amazon.es' },
  { code: 'CZ', labelKey: 'region_CZ', flag: '\u{1F1E8}\u{1F1FF}', market: 'cs-CZ', shoppingSite: 'amazon.de' },
  { code: 'RO', labelKey: 'region_RO', flag: '\u{1F1F7}\u{1F1F4}', market: 'ro-RO', shoppingSite: 'amazon.de' },
  { code: 'GR', labelKey: 'region_GR', flag: '\u{1F1EC}\u{1F1F7}', market: 'el-GR', shoppingSite: 'amazon.de' },
  { code: 'CN', labelKey: 'region_CN', flag: '\u{1F1E8}\u{1F1F3}', market: 'zh-CN', shoppingSite: 'amazon.cn' },
  { code: 'NZ', labelKey: 'region_NZ', flag: '\u{1F1F3}\u{1F1FF}', market: 'en-NZ', shoppingSite: 'amazon.com.au' },
  { code: 'TH', labelKey: 'region_TH', flag: '\u{1F1F9}\u{1F1ED}', market: 'th-TH', shoppingSite: 'amazon.com' },
  { code: 'KR', labelKey: 'region_KR', flag: '\u{1F1F0}\u{1F1F7}', market: 'ko-KR', shoppingSite: 'amazon.com' },
  { code: 'SE', labelKey: 'region_SE', flag: '\u{1F1F8}\u{1F1EA}', market: 'sv-SE', shoppingSite: 'amazon.se' },
  { code: 'NO', labelKey: 'region_NO', flag: '\u{1F1F3}\u{1F1F4}', market: 'nb-NO', shoppingSite: 'amazon.de' },
  { code: 'DK', labelKey: 'region_DK', flag: '\u{1F1E9}\u{1F1F0}', market: 'da-DK', shoppingSite: 'amazon.de' },
  { code: 'HU', labelKey: 'region_HU', flag: '\u{1F1ED}\u{1F1FA}', market: 'hu-HU', shoppingSite: 'amazon.de' },
  { code: 'EE', labelKey: 'region_EE', flag: '\u{1F1EA}\u{1F1EA}', market: 'et-EE', shoppingSite: 'amazon.de' },
  { code: 'CA', labelKey: 'region_CA', flag: '\u{1F1E8}\u{1F1E6}', market: 'en-CA', shoppingSite: 'amazon.ca' },
  { code: 'CA-FR', labelKey: 'region_CA_FR', flag: '\u{1F1E8}\u{1F1E6}', market: 'fr-CA', shoppingSite: 'amazon.ca' },
  { code: 'MY', labelKey: 'region_MY', flag: '\u{1F1F2}\u{1F1FE}', market: 'en-MY', shoppingSite: 'amazon.com' },
  { code: 'BG', labelKey: 'region_BG', flag: '\u{1F1E7}\u{1F1EC}', market: 'bg-BG', shoppingSite: 'amazon.de' },
  { code: 'FI', labelKey: 'region_FI', flag: '\u{1F1EB}\u{1F1EE}', market: 'fi-FI', shoppingSite: 'amazon.de' },
  { code: 'PL', labelKey: 'region_PL', flag: '\u{1F1F5}\u{1F1F1}', market: 'pl-PL', shoppingSite: 'amazon.pl' },
  { code: 'NL', labelKey: 'region_NL', flag: '\u{1F1F3}\u{1F1F1}', market: 'nl-NL', shoppingSite: 'amazon.nl' },
  { code: 'PT', labelKey: 'region_PT', flag: '\u{1F1F5}\u{1F1F9}', market: 'pt-PT', shoppingSite: 'amazon.es' },
  { code: 'CH', labelKey: 'region_CH', flag: '\u{1F1E8}\u{1F1ED}', market: 'de-CH', shoppingSite: 'digitec.ch' },
  { code: 'CH-FR', labelKey: 'region_CH_FR', flag: '\u{1F1E8}\u{1F1ED}', market: 'fr-CH', shoppingSite: 'digitec.ch' },
  { code: 'CH-IT', labelKey: 'region_CH_IT', flag: '\u{1F1E8}\u{1F1ED}', market: 'it-CH', shoppingSite: 'digitec.ch' },
  { code: 'AT', labelKey: 'region_AT', flag: '\u{1F1E6}\u{1F1F9}', market: 'de-AT', shoppingSite: 'amazon.de' },
  { code: 'BE-FR', labelKey: 'region_BE_FR', flag: '\u{1F1E7}\u{1F1EA}', market: 'fr-BE', shoppingSite: 'amazon.fr' },
  { code: 'BE-NL', labelKey: 'region_BE_NL', flag: '\u{1F1E7}\u{1F1EA}', market: 'nl-BE', shoppingSite: 'amazon.nl' },
  { code: 'IE', labelKey: 'region_IE', flag: '\u{1F1EE}\u{1F1EA}', market: 'en-IE', shoppingSite: 'amazon.co.uk' },
  { code: 'JP', labelKey: 'region_JP', flag: '\u{1F1EF}\u{1F1F5}', market: 'ja-JP', shoppingSite: 'amazon.co.jp' },
];

export function getDefaultMarket(userLang: string): string {
  if (userLang === 'fr') return 'fr-FR';
  if (userLang === 'de') return 'de-DE';
  if (userLang === 'es') return 'es-ES';
  if (userLang === 'it') return 'it-IT';
  if (userLang === 'nl') return 'nl-NL';
  if (userLang === 'pl') return 'pl-PL';
  if (userLang === 'pt') return 'pt-PT';
  if (userLang === 'da') return 'da-DK';
  if (userLang === 'sv') return 'sv-SE';
  if (userLang === 'bg') return 'bg-BG';
  if (userLang === 'el') return 'el-GR';
  if (userLang === 'cs') return 'cs-CZ';
  return 'en-US';
}
