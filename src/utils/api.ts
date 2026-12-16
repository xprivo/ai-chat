import { CSRFManager } from './csrf';
import { SETUP_CONFIG } from '../config/setup';
import { capacitorStorage } from './capacitorStorage';
import { xpFetch, xpFetchSoft } from './xpE2eeClient';
import { fetchTransportConfig } from './proModels';
import { sendPrivateChatMessage, setPrivateFallbackAuthorization, PrivateModelInfo, PrivateWebResult } from './privatemodeClient';

interface ChatAPIRequest {
 messages: any[];
 model: string;
 request_type?: string;
 endpoint: string;
 authorization: string;
 temperature?: number;
 max_tokens?: number;
 max_completion_tokens?: number;
 stream?: boolean;
 response_format?: any;
 top_p?: number;
 presence_penalty?: number;
 frequency_penalty?: number;
 ads_token?: string;
 chat_language?: string;
 use_web?: 'on' | 'off';
 user_location?: { country: string; country_name: string; city: string };
 reasoning_effort?: string;
 extra_body?: any;
 xp?: boolean;
 private?: { finalModelName: string; reasoning: string; sysPrompt?: string; urlContext?: string[]; attachedDocs?: string[]; recall?: PrivateRecall; web?: { decision: PrivateModelInfo; lang: string; mode: 'auto' | 'normal' | 'deep'; location?: string } };
}
 
interface SponsoredAd {
 id: string;
 sponsored_title: string;
 sponsored_desc_1: string;
 sponsored_desc_2: string;
 sponsored_notice: 'sponsored' | 'partner' | 'offer' | 'promoted';
 save_text: string;
 url: string;
 visible_url: string;
 image: string;
 svg: string;
 advertiser_name: string;
}

type TranslationFunction = (key: string) => string;


function estimatePrivateProtectedKb(messages: any[]): number {
 const b64Bytes = (b64: string) => (b64.replace(/=+$/, '').length * 3) / 4;
 const textBytes = (t: string) => new TextEncoder().encode(t).length;
 let bytes = 0;
 for (const m of Array.isArray(messages) ? messages : []) {
  const c = m?.content;
  if (typeof c === 'string') { bytes += textBytes(c); continue; }
  if (!Array.isArray(c)) continue;
  for (const part of c) {
   if (part?.type === 'text' && typeof part.text === 'string') bytes += textBytes(part.text);
   else if (part?.type === 'image_url') {
    const url: string = part.image_url?.url ?? '';
    if (url.startsWith('data:image/')) bytes += b64Bytes(url.slice(url.indexOf(',') + 1));
   } else if (part?.type === 'input_audio' && typeof part.input_audio?.data === 'string') bytes += b64Bytes(part.input_audio.data);
  }
 }
 return Math.round((bytes / 1024) * 100) / 100;
}

export async function sendChatMessage(
 request: ChatAPIRequest,
 onMessage: (chunk: string) => void,
 onAdstoken: (adstoken: string) => void,
 onSponsoredContentTitle: (adstitle: string) => void,
 onSponsoredContent: (ads: SponsoredAd[]) => void,
 onError: (error: string, detail?: string) => void,
 onComplete: () => void,
 signal?: AbortSignal,
 t?: TranslationFunction,
 onSearchingWeb?: () => void,
 onSearchResults?: (results: any[]) => void,
  onThoughtSignature?: (signature: string) => void,
  onSttTranscript?: (transcript: string) => void,
  onDeepSearchStep?: (stepData: any) => void,
  onCo2Saved?: (co2Saved: number) => void,
  onProtectedData?: (protectedDataKb: number) => void,
  onSmallModel?: (smallModel: boolean) => void
): Promise<void> {
 if (request.private) {
  const overlays: Record<string, [string, string, string, boolean, string]> = {
   show_upgrade_pro: ['errorOverlay_proModel_title', 'This is a PRO model', 'errorOverlay_proModel_text', false, 'zap'],
   show_not_pro_anymore: ['errorOverlay_proExpired_title', 'Pro Expired', 'errorOverlay_proExpired_text', false, 'warning'],
   show_limit_pro_model_reached: ['errorOverlay_proModelLimit_title', 'PRO model limit reached', 'errorOverlay_proModelLimit_text', false, 'warning'],
   wrong_key: ['errorOverlay_wrongKey_title', 'Invalid Key', 'errorOverlay_wrongKey_text', false, 'warning'],
   show_limit_reached_pro: ['errorOverlay_proLimitReached_title', 'Limit Reached', 'errorOverlay_proLimitReached_text', false, 'warning'],
   show_daily_free_limit_reached: ['errorOverlay_freeLimitReached_title', 'Free Limit Reached', 'errorOverlay_freeLimitReached_text', true, 'warning'],
   rate_limited: ['errorOverlay_proRateLimit_title', 'Please slow down a little', 'errorOverlay_proRateLimit_text', false, 'warning'],
   show_high_demand: ['errorOverlay_highDemand_title', 'High demand right now', 'errorOverlay_highDemand_text', true, 'zap'],
   unavailable: ['errorOverlay_errorlimit_title', 'Try again in a few minutes', 'errorOverlay_errorlimit_text', false, 'warning'],
  };
  setPrivateFallbackAuthorization(request.authorization);
  const protectedKb = estimatePrivateProtectedKb(request.messages);
  return sendPrivateChatMessage(
   {
    messages: request.messages,
    model: request.private.finalModelName,
    reasoning: request.private.reasoning,
    temperature: request.temperature,
    max_tokens: SETUP_CONFIG.apiRequestConfig.max_tokens ?? request.max_tokens,
    web: request.private.web,
    sysPrompt: request.private.sysPrompt,
    urlContext: request.private.urlContext,
    attachedDocs: request.private.attachedDocs,
    recall: request.private.recall,
   },
   {
    onMessage,
    onError,
    onComplete: () => { if (protectedKb > 0) onProtectedData?.(protectedKb); onComplete(); },
    onUsage: (u) => console.info('[pm] usage', u),
    onSearchResults: onSearchResults ? (results: PrivateWebResult[]) => onSearchResults(results) : undefined,
    onKnownError: (code) => {
     const o = overlays[code];
     if (!o) return false;
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t(o[0]) : o[1], text: t ? t(o[2]) : o[0], showProButton: o[3], icon: o[4] } }));
     return true;
    },
   },
   signal
  );
 }

 try {
  const getAIAuthorizationHeader = async (authorization: string, endpointUrl: string): Promise<string> => {
   const proKey = await capacitorStorage.getItem('pro_key');
   if (proKey) {
    try {
     const url = new URL(endpointUrl);
     if (url.hostname.startsWith('www.xprivo.com')) {
      return `Bearer ${proKey}`;
     }
    } catch (error) {
     console.error('Error parsing endpoint URL');
    }
   }
   return authorization;
  };

  const csrfManager = CSRFManager.getInstance();
  const csrfHeaders = await csrfManager.getCSRFHeaders();
  const authorizationHeader = await getAIAuthorizationHeader(request.authorization, request.endpoint);

  const fetchInit = {
   method: 'POST',
   headers: {
    'Content-Type': 'application/json',
    'Authorization': authorizationHeader,
    ...csrfHeaders,
    ...(request.ads_token && { 'X-Ads-Token': request.ads_token }),
    ...(request.chat_language && { 'X-Lang-Chat': request.chat_language }),
    ...(request.use_web !== undefined && { 'X-Use-Web': request.use_web }),
    ...(SETUP_CONFIG.apiRequestConfig.version !== null &&
      { 'X-Api-Version': String(SETUP_CONFIG.apiRequestConfig.version) })
   },
   body: JSON.stringify({
    messages: request.messages,
    model: request.model,
    ...(request.reasoning_effort && { reasoning_effort: request.reasoning_effort }),
    ...(SETUP_CONFIG.apiRequestConfig.add_temperature &&
    request.temperature !== undefined &&
    { temperature: request.temperature }),

    ...(SETUP_CONFIG.apiRequestConfig.add_request_type &&
    request.request_type &&
    { request_type: request.request_type }),
    ...(SETUP_CONFIG.apiRequestConfig.max_tokens !== undefined &&
      SETUP_CONFIG.apiRequestConfig.max_tokens !== null &&
      { max_tokens: SETUP_CONFIG.apiRequestConfig.max_tokens }),
    ...(SETUP_CONFIG.apiRequestConfig.max_completion_tokens !== undefined &&
      SETUP_CONFIG.apiRequestConfig.max_completion_tokens !== null &&
      { max_completion_tokens: SETUP_CONFIG.apiRequestConfig.max_completion_tokens }),
    ...(SETUP_CONFIG.apiRequestConfig.top_p !== undefined &&
      SETUP_CONFIG.apiRequestConfig.top_p !== null &&
      { top_p: SETUP_CONFIG.apiRequestConfig.top_p }),
    ...(SETUP_CONFIG.apiRequestConfig.presence_penalty !== undefined &&
      SETUP_CONFIG.apiRequestConfig.presence_penalty !== null &&
      { presence_penalty: SETUP_CONFIG.apiRequestConfig.presence_penalty }),
    ...(SETUP_CONFIG.apiRequestConfig.frequency_penalty !== undefined &&
      SETUP_CONFIG.apiRequestConfig.frequency_penalty !== null &&
      { frequency_penalty: SETUP_CONFIG.apiRequestConfig.frequency_penalty }),
    ...(request.stream !== undefined ? { stream: request.stream } :
      (SETUP_CONFIG.apiRequestConfig.stream !== undefined &&
      SETUP_CONFIG.apiRequestConfig.stream !== null &&
      { stream: SETUP_CONFIG.apiRequestConfig.stream })),
    ...(request.response_format && { response_format: request.response_format }),
    ...(request.user_location && /^https:\/\/(www|api)\.xprivo\.com\//.test(request.endpoint) && { user_location: request.user_location }),
    ...(request.extra_body && Object.keys(request.extra_body).length > 0
      ? { extra_body: request.extra_body }
      : {})
   }),
   signal: signal 
  };
  const xpInit = fetchInit as { headers: Record<string, string>; body: string; signal?: AbortSignal };
  let response: Response;
  if (request.xp) {
   response = await xpFetch(request.endpoint, xpInit);
  } else if (request.endpoint === 'https://www.xprivo.com/v2/chat/completions') {
   const transport = await fetchTransportConfig();
   response = !transport.encryptAll
    ? await fetch(request.endpoint, fetchInit)
    : transport.failmode === 'block'
     ? await xpFetch(request.endpoint, xpInit)
     : await xpFetchSoft(request.endpoint, xpInit);
  } else {
   response = await fetch(request.endpoint, fetchInit);
  }

if (!response.ok) {
   let errorText = '';
   let errorData: any = null;
   let errorDetail: string | undefined;

   try {
    errorText = await response.text();
    errorData = JSON.parse(errorText);
   } catch (e) {
   }

   if (response.status === 400 && errorData) {
    const errorMsg = errorData.error?.message || errorData.message;

    if (errorMsg === 'team_web_search_disabled' || errorMsg === 'team_deep_search_disabled') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_adminRestricted_title') : 'Access Restricted', text: t ? t(errorMsg === 'team_deep_search_disabled' ? 'team_deep_blocked' : 'team_web_blocked') : 'Your team admin restricted this.', showProButton: false, icon: 'protected' } }));
     onComplete(); return;
    }
    if (errorMsg === 'show_high_demand' || errorMsg === 'show_high_demand_images') {
     const img = errorMsg === 'show_high_demand_images';
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t(img ? 'errorOverlay_highDemandImages_title' : 'errorOverlay_highDemand_title') : 'High demand right now', text: t ? t(img ? 'errorOverlay_highDemandImages_text' : 'errorOverlay_highDemand_text') : 'Upgrade to PRO/Teams to continue right away, or try again in a few minutes.', showProButton: true, icon: 'zap' } }));
     onComplete(); return;
    }
    if (errorMsg === 'rate_limited') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proRateLimit_title') : 'Please slow down a little', text: t ? t('errorOverlay_proRateLimit_text') : 'You are sending requests very quickly. Please wait a moment and try again.', showProButton: false, icon: 'warning' } }));
     onComplete(); return;
    }
    if (errorMsg === 'free_document_too_long') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('free_limit_doc_title') : 'Document too long, upgrade to PRO', text: t ? t('free_limit_doc_text') : 'Upgrade to PRO to analyse longer documents.', showProButton: true, icon: 'zap', proButtonStyle: 'pro' } }));
     onComplete(); return;
    }
    if (errorMsg === 'free_message_too_long' || errorMsg === 'free_context_too_long') {
     const isMsg = errorMsg === 'free_message_too_long';
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t(isMsg ? 'free_limit_message_title' : 'free_limit_context_title') : (isMsg ? 'Message too long, upgrade to PRO' : 'Context limit reached'), text: t ? t(isMsg ? 'free_limit_message_text' : 'free_limit_context_text') : 'Upgrade to PRO to continue.', showProButton: true, icon: 'zap' } }));
     onComplete(); return;
    }
    if (errorMsg === 'not_eu_sovereign_model' || errorMsg === 'team_e2ee_required') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_adminRestricted_title') : 'Access Restricted', text: t ? t('errorOverlay_adminRestricted_text') : 'Your team admin restricted access to this model.', showProButton: false, icon: 'protected' } }));
     onComplete(); return;
    }
    if (errorMsg === 'wrong_key') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_wrongKey_title') : 'Invalid Key', text: t ? t('errorOverlay_wrongKey_text') : 'The provided key is invalid.', showProButton: false, icon: 'warning' } }));
     onComplete(); return;
    }
    if (errorMsg === 'show_not_pro_anymore') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proExpired_title') : 'Pro Expired', text: t ? t('errorOverlay_proExpired_text') : 'Your Pro subscription has expired.', showProButton: false, icon: 'warning' } }));
     onComplete(); return;
    }
    if (errorMsg === 'show_limit_pro_model_reached') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proModelLimit_title') : 'PRO model limit reached', text: t ? t('errorOverlay_proModelLimit_text') : 'You have used up all your PRO model requests. Use a model that is not marked with PRO to continue.', showProButton: false, icon: 'warning' } }));
     onComplete(); return;
    }
    if (errorMsg === 'show_upgrade_pro') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proModel_title') : 'This is a PRO model', text: t ? t('errorOverlay_proModel_text') : 'Upgrade to PRO to use this model and unlock higher limits and no ads.', showProButton: false, icon: 'zap' } }));
     onComplete(); return;
    }
    if (errorMsg === 'only_for_pro_users') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proModelNormal_title') : 'Exclusive for PRO/Teams members', text: t ? t('errorOverlay_proModelNormal_text') : 'Upgrade to PRO/Teams to use this model. It consumes standard requests without affecting your PRO limit.', showProButton: false, icon: 'upgrade' } }));
     onComplete(); return;
    }
    if (errorMsg === 'show_limit_reached_pro') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proLimitReached_title') : 'Limit Reached', text: t ? t('errorOverlay_proLimitReached_text') : 'You have reached your Pro usage limit.', showProButton: false, icon: 'warning' } }));
     onComplete(); return;
    }
    if (errorMsg === 'limit_max_images') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_tooManyImages_title') : 'Too Many Images', text: t ? t('errorOverlay_tooManyImages_text') : 'You have exceeded the maximum number of images.', showProButton: false, icon: 'warning' } }));
     onComplete(); return;
    }
    if (errorMsg === 'limit_max_imagesize' || errorMsg === 'limit_max_total_imagesize') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_imagesTooLarge_title') : 'Images Too Large', text: t ? t('errorOverlay_imagesTooLarge_text') : 'The images are too large.', showProButton: false, icon: 'warning' } }));
     onComplete(); return;
    }
    if (errorMsg === 'show_daily_free_limit_reached') {
     window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_freeLimitReached_title') : 'Free Limit Reached', text: t ? t('errorOverlay_freeLimitReached_text') : 'You have reached your daily free usage limit.', showProButton: true, icon: 'warning' } }));
     onComplete(); return;
    }
    if (errorMsg === 'show_premium_suggestion') {
     window.dispatchEvent(new CustomEvent('showPremiumOverlay', { detail: { type: 'premium_suggestion' } }));
     onComplete(); return;
    }
    if (errorMsg === 'show_limit_reached') {
     window.dispatchEvent(new CustomEvent('showPremiumOverlay', { detail: { type: 'limit_reached' } }));
     onComplete(); return;
    }
   }

   if (errorData?.error?.message) {
       errorDetail = errorData.error.message;
   } else if (errorData?.message) {
       errorDetail = errorData.message;
   } else if (typeof errorData?.error === 'string') {
       errorDetail = errorData.error;
   } else if (errorText) {
       errorDetail = errorText.length > 500 ? errorText.substring(0, 500) + '...' : errorText;
   }

   throw new Error(`HTTP error! status: ${response.status}${errorDetail ? `|||${errorDetail}` : ''}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
   const data = await response.json();
   if (data.choices && data.choices[0] && data.choices[0].message) {
    const msg = data.choices[0].message;
    const content = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
    if (msg.reasoning_content) {
     onMessage(`<thought>\n${msg.reasoning_content}\n</thought>\n${content}`);
    } else {
     onMessage(content);
    }
   }
   if (data.stt_transcript !== undefined) {
    onSttTranscript?.(data.stt_transcript);
   }
   if (data.web_search && data.sources) {
    if (onSearchResults) onSearchResults(data.sources);
   }
   onComplete();
   return;
  }

  const reader = response.body?.getReader();
  if (!reader) {
   throw new Error('No response body');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  let hasStartedReasoning = false;
  let hasEndedReasoning = false;

  while (true) {
   if (signal?.aborted) { 
    if (hasStartedReasoning && !hasEndedReasoning) {
        hasEndedReasoning = true;
        onMessage("\n</thought>\n");
    }
    onComplete(); 
    return; 
   } 

   const { done, value } = await reader.read();
    
   if (done) break;
    
   buffer += decoder.decode(value, { stream: true });
   const lines = buffer.split('\n');
   buffer = lines.pop() || '';

   for (const line of lines) {
    if (line.startsWith('data: ')) {
     const data = line.slice(6);
     
     if (data === '[DONE]') {
      if (hasStartedReasoning && !hasEndedReasoning) {
          hasEndedReasoning = true;
          onMessage("\n</thought>\n");
      }
      onComplete();
      return;
     }
     
     try {
      const parsed = JSON.parse(data);

      if (parsed.error && parsed.error.message) {
       const errorMsg = parsed.error.message;
       const sseErrorCodes: Record<string, () => void> = {
        'show_high_demand': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_highDemand_title') : 'High demand right now', text: t ? t('errorOverlay_highDemand_text') : 'Upgrade to PRO/Teams to continue right away, or try again in a few minutes.', showProButton: true, icon: 'zap' } })),
        'show_high_demand_images': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_highDemandImages_title') : 'Image uploads in high demand', text: t ? t('errorOverlay_highDemandImages_text') : 'Upgrade to PRO/Teams to continue right away, or try again in a few minutes.', showProButton: true, icon: 'zap' } })),
        'rate_limited': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proRateLimit_title') : 'Please slow down a little', text: t ? t('errorOverlay_proRateLimit_text') : 'You are sending requests very quickly. Please wait a moment and try again.', showProButton: false, icon: 'warning' } })),
        'free_message_too_long': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('free_limit_message_title') : 'Message too long, upgrade to PRO', text: t ? t('free_limit_message_text') : 'Upgrade to PRO to add significantly more text.', showProButton: true, icon: 'zap' } })),
        'free_document_too_long': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('free_limit_doc_title') : 'Document too long, upgrade to PRO', text: t ? t('free_limit_doc_text') : 'Upgrade to PRO to analyse longer documents.', showProButton: true, icon: 'zap', proButtonStyle: 'pro' } })),
        'free_context_too_long': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('free_limit_context_title') : 'Context limit reached', text: t ? t('free_limit_context_text') : 'Upgrade to PRO to continue chatting without limits.', showProButton: true, icon: 'zap' } })),
        'team_web_search_disabled': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_adminRestricted_title') : 'Access Restricted', text: t ? t('team_web_blocked') : 'Your team admin restricted this.', showProButton: false, icon: 'protected' } })),
        'team_deep_search_disabled': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_adminRestricted_title') : 'Access Restricted', text: t ? t('team_deep_blocked') : 'Your team admin restricted this.', showProButton: false, icon: 'protected' } })),
        'team_e2ee_required': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_adminRestricted_title') : 'Access Restricted', text: t ? t('errorOverlay_adminRestricted_text') : 'Your team admin restricted access to this model.', showProButton: false, icon: 'protected' } })),
        'not_eu_sovereign_model': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_adminRestricted_title') : 'Access Restricted', text: t ? t('errorOverlay_adminRestricted_text') : 'Your team admin restricted access to this model.', showProButton: false, icon: 'protected' } })),
        'wrong_key': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t('errorOverlay_wrongKey_title'), text: t('errorOverlay_wrongKey_text'), showProButton: false, icon: 'warning' } })),
        'show_not_pro_anymore': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proExpired_title') : 'Pro Expired', text: t('errorOverlay_proExpired_text'), showProButton: false, icon: 'warning' } })),
        'show_limit_pro_model_reached': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proModelLimit_title') : 'PRO model limit reached', text: t ? t('errorOverlay_proModelLimit_text') : 'You have used up all your PRO model requests.', showProButton: false, icon: 'warning' } })),
        'show_upgrade_pro': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proModel_title') : 'This is a PRO model', text: t ? t('errorOverlay_proModel_text') : 'Upgrade to PRO to use this model.', showProButton: false, icon: 'zap' } })),
         'only_for_pro_users': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proModelNormal_title') : 'Exclusive for PRO/Teams members', text: t ? t('errorOverlay_proModelNormal_text') : 'Upgrade to PRO/Teams to use this model. It consumes standard requests without affecting your PRO limit.', showProButton: false, icon: 'upgrade' } })),
        'show_limit_reached_pro': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_proLimitReached_title') : 'Limit Reached', text: t ? t('errorOverlay_proLimitReached_text') : 'You have reached your Pro usage limit.', showProButton: false, icon: 'warning' } })),
        'limit_max_images': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_tooManyImages_title') : 'Too Many Images', text: t ? t('errorOverlay_tooManyImages_text') : 'You have exceeded the maximum number of images.', showProButton: false, icon: 'warning' } })),
        'limit_max_imagesize': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_imagesTooLarge_title') : 'Images Too Large', text: t ? t('errorOverlay_imagesTooLarge_text') : 'The images are too large.', showProButton: false, icon: 'warning' } })),
        'limit_max_total_imagesize': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_imagesTooLarge_title') : 'Images Too Large', text: t ? t('errorOverlay_imagesTooLarge_text') : 'The images are too large.', showProButton: false, icon: 'warning' } })),
        'show_daily_free_limit_reached': () => window.dispatchEvent(new CustomEvent('showErrorOverlay', { detail: { title: t ? t('errorOverlay_freeLimitReached_title') : 'Free Limit Reached', text: t ? t('errorOverlay_freeLimitReached_text') : 'You have reached your daily free usage limit.', showProButton: true, icon: 'warning' } })),
        'show_premium_suggestion': () => window.dispatchEvent(new CustomEvent('showPremiumOverlay', { detail: { type: 'premium_suggestion' } })),
        'show_limit_reached': () => window.dispatchEvent(new CustomEvent('showPremiumOverlay', { detail: { type: 'limit_reached' } })),
       };
       if (sseErrorCodes[errorMsg]) {
        sseErrorCodes[errorMsg]();
        onComplete();
       } else {
        throw new Error(`HTTP error! status: 400|||${errorMsg}`);
       }
       return;
      }

      if (parsed.searching_web === true) {
       onSearchingWeb?.();
       continue;
      }

      if (parsed.web_unavailable !== undefined) {
       window.dispatchEvent(new CustomEvent('webSearchUnavailable', { detail: parsed.web_unavailable }));
       continue;
      }

      if (parsed.thought_signature) {
       onThoughtSignature?.(parsed.thought_signature);
       continue;
      }

     if (parsed.stt_transcript !== undefined) {
       onSttTranscript?.(parsed.stt_transcript);
       continue;
      }

      if (parsed.deep_search_step !== undefined) {
        onDeepSearchStep?.(parsed.deep_search_step);
        continue;
      }

      if (parsed.new_results !== undefined) {
       onSearchResults?.(parsed.new_results);
       continue;
      }

      if (parsed.sources !== undefined) {
       onSearchResults?.(parsed.sources);
       continue;
      }
 
      if (parsed.choices && parsed.choices[0] && parsed.choices[0].delta) {
       const delta = parsed.choices[0].delta;
       let chunkStr = "";

       if (delta.reasoning_content) {
        if (!hasStartedReasoning) {
         hasStartedReasoning = true;
         chunkStr += "<thought>\n";
        }
        chunkStr += delta.reasoning_content;
       }

       if (delta.content !== undefined && delta.content !== null) {
        if (hasStartedReasoning && !hasEndedReasoning) {
         hasEndedReasoning = true;
         chunkStr += "\n</thought>\n";
        }
        chunkStr += delta.content;
       }

       if (chunkStr !== "") {
        onMessage(chunkStr);
       }
      }

      if (parsed.choices && parsed.choices[0] && parsed.choices[0].delta && parsed.choices[0].delta.sponsored_content) {
       onSponsoredContentTitle(parsed?.choices?.[0]?.delta?.sponsored_content_title ?? '');
       onSponsoredContent(parsed?.choices?.[0]?.delta?.sponsored_content ?? []);
       onAdstoken(parsed?.choices?.[0]?.delta?.ads_token ?? '');
      }

      if (parsed.choices && parsed.choices[0] && parsed.choices[0].delta && parsed.choices[0].delta.suggested_premium_content) {
       window.dispatchEvent(new CustomEvent('showSuggestedPremium', {
        detail: { content: parsed.choices[0].delta.suggested_premium_content }
       }));
      }

      if (parsed.usage && typeof parsed.usage.co2_saved === 'number' && parsed.usage.co2_saved > 0) {
       onCo2Saved?.(parsed.usage.co2_saved);
      }

      if (parsed.usage && typeof parsed.usage.protected_data === 'number' && parsed.usage.protected_data > 0) {
       onProtectedData?.(parsed.usage.protected_data);
      }

      const smallModelValue = parsed.usage?.small_model;
      if (smallModelValue === true || smallModelValue === 1 || (typeof smallModelValue === 'number' && smallModelValue > 0)) {
       onSmallModel?.(true);
      }
     } catch (e) {
     }
    }
   }
  }
   
  if (hasStartedReasoning && !hasEndedReasoning) {
    hasEndedReasoning = true;
    onMessage("\n</thought>\n");
  }

  onComplete();
  } catch (error) {
  if (error instanceof DOMException && error.name === 'AbortError') {
   onComplete();
   return;
  }

  const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';

  if (errorMessage === 'Failed to fetch') {
   window.dispatchEvent(new CustomEvent('showErrorOverlay', {
     detail: {
      title: t ? t('errorOverlay_errorlimit_title') : 'Try again in a few minutes',
      text: t ? t('errorOverlay_errorlimit_text') : 'An error occured. Try again in a few minutes or in 1 hour.',
      showProButton: false,
      icon: 'warning'
     }
    }));
   onComplete();
   return;
  }
  const sepIdx = errorMessage.indexOf('|||');
  if (sepIdx !== -1) {
   onError(errorMessage.substring(0, sepIdx), errorMessage.substring(sepIdx + 3));
  } else {
   onError(errorMessage, undefined);
  }
 }
}