// Configuration file for setup users to customize default values
// Edit these values to customize the application for your deployment

export const SETUP_CONFIG = {
  // App branding
  appName: 'xPrivo',

  appVersion: '5.0.0',

  softwareVersion: 5,

  // FOSS / F-Droid mode: when true and running on native Android, the app behaves like
  // an F-Droid distribution without Google Play billing
  isFoss: false,

  // Branding - Icon in the Menu
  menu_icon: '/assets/logo/xprivo-app.png',
  
  // Default AI provider settings
  defaultProvider: {
    name: 'xPrivo (mistral / glm / deepseek)',
    url: 'https://www.xprivo.com/v2/chat/completions',
    authorization: 'Bearer API_KEY_XPRIVO',
    model: 'xprivo',
    enableWebSearch: false, 
    enableSafeWebSearch: true // Safe web search enabled by default
  },
  
  E2EE_BETA: false,

  pro_switcher: 'banner' as 'off' | 'banner' | 'on',
  pro_switcher_website: "https://www.example.com",

  // Web Search Configuration
  webSearch: {
    endpoint: 'https://www.xprivo.com/v1/web/search', // The URL for your web search API
    country: '',
    add_lang: true // ads the current client language
    // Optional: If you have a static authorization token for web search, define it here.
    // Example: authorization: 'Bearer your_static_web_search_token',
    // If left undefined, the system will fall back to the dynamic authorization logic.
    // authorization: 'Bearer ...',
  },

  webSearchUsage: 'auto' as 'on' | 'off' | 'auto',

  // API Request Configuration
  // Control which parameters are sent to your AI endpoint
  apiRequestConfig: {
    // Temperature controls randomness (0.0 = focused, 2.0 = creative)
    // Set to false to not include temperature in requests - default true => to reflect the temperature in the chat setting
    add_temperature: true,

    // Set stream to true if want streaming back - false if no stream and null if do not want to include in request
    stream: true,
    
    // Request type field (provider-specific)
    // Set to false to never include request_type
    add_request_type: true,
    
    // Maximum tokens in the response
    // Leave empty (null) to not set a include it / no limit, or specify a number (e.g., 4096)
    max_tokens: null,
    
    // Maximum completion tokens (for some providers like OpenAI)
    // Leave empty (null) to use provider defaults
    max_completion_tokens: null,
    
    // Top-p nucleus sampling (0.0 to 1.0)
    // Controls diversity via nucleus sampling
    // Leave empty (null) to not include
    top_p: null,
    
    // Presence penalty (-2.0 to 2.0)
    // Positive values penalize new tokens based on whether they appear in the text so far
    // Leave empty (null) to not include
    presence_penalty: null,
    
    // Frequency penalty (-2.0 to 2.0)
    // Positive values penalize new tokens based on their frequency in the text so far
    // Leave empty (null) to not include
    frequency_penalty: null,

    version: 2
  },
  
  // CSRF Protection - if using accounts
  csrf: {
    enabled: false,
    tokenEndpoint: 'https://www.example.com/session/csrf-token'
  },
  
  // Legal links
  privacyPolicyUrl: 'https://www.example.com',
  termsOfServiceUrl: 'https://www.example.com',
  imprintUrl: 'https://www.example.com',
  aboutUrl: 'https://www.xprivo.com/links/about-xprivo',

  invitation: 'off',

  search_auto_suggest: false,

  enterprise_button: true,

  add_ads_token: true,
  add_chat_language: true,
  
  // Consent banner settings
  consentBanner: {
    enabled: true
  },

  get_pro_models: false, // Should be false unless you show special PRO models

  show_api: true,       // API button in sidebar
  isEcoHosted: true,    // if running on eco friendly 100% renewable energy infrastructure
  
  show_search_engine: true,  //search engine button in sidebar - false for local deployment
  show_browser: false,        //mobile browser - false for local deployment

  show_protection_badge: true,  // Not serving over a privacy-first provider? Probably set the following to false
  show_made_europe: true,       // Not serving from EU set to false

  acceptConsentBanner: false, //important to make this true if you use non-functional cookies

  showWelcomePersonalisation: '' as 'expert' | 'tone' | '',

  infobox_addition: false,
  infobox_hide_forever: false,
  
  // Sponsored content settings
  get_sponsored_content: false,

  chatinputModelVisibleText: 'model' as '' | 'model' | 'model_word', 

  audio_input: false, //set to true to enable audio input for any model

  api_crypto_pay: false,
  pro_cryptopay: false,

  image_compression_size: 5, // treshold MB at which larger images will be compressed in the chat
  
  // Cloud Sync & Self-Hosting defaults (E2EE)
  cloudSync: {
    defaultEndpoint: 'https://www.xprivo.com/auth/cloudsync',
    defaultKey: '' // Set this to a valid strong "userid" key if you want to overwrite the defaultEndpoint with your own self-hosted endpoint. Every key represents a "user" in the s3 storage and every user will have a master password that needs to be created during the initial sync!
  }
};