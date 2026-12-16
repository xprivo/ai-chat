export interface AudioReference {
  id: string;
  name: string;
  type: 'audio';
  content: string;
  format: string;
}

export interface CitationSource {
  index: number;
  title: string;
  link: string;
  snippet: string;
  favicon: string;
}

export interface DeepSearchStep {
  step: number;
  query: string;
  results: any[];
}

export interface DocUse {
  name: string;
  total: number | null;
  included: number | null;
  status: 'full' | 'partial';
  recalled: boolean;
  unit: 'page' | 'sheet' | 'part';
  mode?: 'map' | 'condensed';
  pages?: string;
}

export interface Message {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: Date;
  files?: FileReference[];
  images?: ImageReference[];
  audio?: AudioReference;
  isAudioMessage?: boolean;
  isError?: boolean;
  searchResults?: SearchResults;
  thoughtSignature?: string;
  citationSources?: CitationSource[];
  deepSearchSteps?: DeepSearchStep[];
  co2Saved?: number;
  smallModel?: boolean;
  userEdited?: boolean;
  docsUsed?: DocUse[];
  model?: string;
  privateMode?: boolean;
  contextLimit?: boolean;
  contextLimitModel?: string;
}

export interface SearchResults {
  success: boolean;
  content: string;
  serp: SearchResult[];
}

export interface SearchResult {
  position: number;
  title: string;
  link: string;
  redirect_link: string;
  favicon: string;
  favicon_url?: string;
  snippet: string;
  snippet_highlighted_words: string[];
  source: string;
}

export interface FileReference {
  id: string;
  name: string;
  type: 'pdf' | 'csv' | 'excel' | 'doc';
  content: string;
}

export interface ImageReference {
  id: string;
  name: string;
  type: 'image';
  content: string;
  mimeType: string;
}

export interface Chat {
  id: string;
  title: string;
  messages: Message[];
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
  jsonOutput?: boolean;
  jsonSchema?: string;
  extraBody?: string;
  workspaceId?: string;
  expertId?: string;
  lastModel?: string;
  lastModelPrivate?: boolean;
  usedPrivateMode?: boolean;
  compressedContext?: string;
  compressedContextUpToId?: string;
  memoryUserCount?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Workspace {
  id: string;
  name: string;
  instructions?: string;
  expertId?: string;
  createdAt: Date;
  isPinned?: boolean;
}

export interface Expert {
  id: string;
  name: string;
  description: string;
  instructions: string;
  icon: string;
  createdAt: Date;
  teamShares?: string[];
  teamRev?: number;
}

export interface TeamExpert {
  id: string;
  ownerId: string;
  ref: string;
  groups: string[];
  name: string;
  description: string;
  instructions: string;
  icon: string;
  by: string;
  sharedAt: number;
}

export type Language = 'en' | 'fr' | 'de' | 'es' | 'it' | 'nl' | 'pl' | 'da' | 'pt' | 'bg' | 'el' | 'sv' | 'cs' | 'hr' | 'sl' | 'hi';
export type TranslationKey = string;
export type Theme = 'light' | 'dark' | 'system';

export interface ModelMetadata {
  name?: string;
  ispremium: boolean;
  logo_url: string;
  reasoning: boolean;
  audio?: boolean;
  transcribeOnly?: boolean;
  capabilities?: {
    vision?: boolean;
    audio?: boolean;
  };
  is_private_mode?: boolean;
  final_model_name?: string;
  provider?: 'xp_e2ee' | 'private_mode';
  xp_transport?: 'v2';
  fallback?: { provider?: string; final_model_name: string; default_reason?: string; reasoning_levels?: string[]; sys_prompt?: string };
  model_type?: string;
  default_reason?: string;
  reasoning_levels?: string[];
  can_use_web?: boolean;
  uses_pro_model?: boolean;
  accepts_images?: boolean;
  search_styles?: { auto?: 'short' | 'long'; normal?: 'short' | 'long'; deep?: 'short' | 'long' };
}

export interface AIEndpoint {
  id: string;
  name: string;
  url: string;
  authorization: string;
  models: string[];
  enableWebSearch?: boolean;
  enableSafeWebSearch?: boolean;
  modelMetadata?: Record<string, ModelMetadata>;
}

export interface AISettings {
  endpoints: AIEndpoint[];
  selectedModel: string;
  extraModels?: Record<string, ModelMetadata>;
}

export interface APIMessage {
  role: 'user' | 'assistant' | 'system';
  content: string | Array<{
    type: 'text' | 'image_url';
    text?: string;
    image_url?: {
      url: string;
    };
  }>;
}

export interface ChatAPIRequest {
  messages: APIMessage[];
  extra_body?: any;
}