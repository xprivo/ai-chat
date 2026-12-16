import { ContextLimitNotice } from './ContextLimitNotice';
import { SaveChatsHint } from './SaveChatsHint';
import React, { useState } from 'react';
import { Bot, X, ChevronDown, ChevronUp, Globe, Search, Zap } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { Message, ImageReference, FileReference, SearchResults, AudioReference } from '../../types';
import { ScanFileChips } from './FileChips';
import { DOC_CONTEXT_ENABLED } from '../../utils/docContext';
import { MessageBubble } from './MessageBubble';
import { ThinkingMessage } from './ThinkingMessage';
import { SearchResultsDisplay } from './SearchResultsDisplay';
import { SearchStatusText } from './SearchStatusText';
import { ThinkingStatusText } from './ThinkingStatusText';
import { ScanImageThumbs } from './ImageThumbs';
import { getMessageImages } from '../../utils/messageImages';
import { SponsoredContent } from './SponsoredContent';
import { AssistantIcon } from '../Icons/AssistantIcon';

interface DeepSearchStep {
  step: number;
  query: string;
  results: any[];
}

function getStepLabel(query: string, t: any): string {
  if (query === 'web_search') return t ? t('messagelist_doing_web_search') : 'Doing web search';
  if (query === 'simple_search') return t ? t('messagelist_searching_web') : 'Searching the web';
  return query;
}

function getStrategyLabel(query: string, t: any): string {
  if (query === 'searching_web') return t ? t('messagelist_searching_web_strategy') : 'Searching the web';
  if (query === 'planning_search_strategy') return t ? t('messagelist_planning_strategy') : 'Planning search strategy...';
  if (query === 'formulating_search_parameters') return t ? t('messagelist_formulating_params') : 'Formulating search parameters...';
  return query; 
}

interface DeepSearchStep {
  step: number;
  query: string;
  results: any[];
}

interface DeepResearchTimelineProps {
  steps: DeepSearchStep[];
  isStreaming?: boolean;
  defaultCollapsed?: boolean;
}

function DeepResearchTimeline({ steps, isStreaming = false, defaultCollapsed = false }: DeepResearchTimelineProps) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const wasStreaming = React.useRef(isStreaming);
  React.useEffect(() => {
    if (wasStreaming.current && !isStreaming) setCollapsed(true);
    wasStreaming.current = isStreaming;
  }, [isStreaming]);

  const strategyStep = steps.find(s => s.step === 0);
  const searchSteps = steps.filter(s => s.step > 0);
  const totalResults = searchSteps.reduce((sum, s) => sum + (s.results?.length || 0), 0);
  const isSimpleSearch = steps.some(s => s.query === 'simple_search');
  const defaultBoxTitle = isSimpleSearch ? t('messagelist_web_search') : t('messagelist_deep_research');
  const boxTitle = isSimpleSearch 
    ? (t ? t('messagelist_web_search_title') : defaultBoxTitle) 
    : (t ? t('messagelist_deep_research_title') : defaultBoxTitle);

  return (
    <div className="mt-4 mb-2">
      <div
        className="group relative rounded-2xl border border-gray-200/80 dark:border-gray-700/60 overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, rgba(248,250,252,0.95) 0%, rgba(241,245,249,0.95) 100%)',
        }}
      >
        <div className="dark:hidden absolute inset-0 rounded-2xl pointer-events-none"
          style={{ background: 'linear-gradient(135deg, rgba(248,250,252,0.95) 0%, rgba(241,245,249,0.95) 100%)' }}
        />
        <div className="hidden dark:block absolute inset-0 rounded-2xl pointer-events-none"
          style={{ background: 'linear-gradient(135deg, rgba(17,24,39,0.95) 0%, rgba(15,23,42,0.95) 100%)' }}
        />

        <button
          onClick={() => setCollapsed(c => !c)}
          className="relative w-full flex items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
        >
          <div className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-500/10 dark:bg-blue-400/10 flex-shrink-0">
            {isStreaming && !collapsed ? (
              <svg className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400 animate-spin" xmlns="[http://www.w3.org/2000/svg](http://www.w3.org/2000/svg)" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <Search className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 tracking-wide">
              {boxTitle}
            </span>
            {!isStreaming && (
             <span className="ml-2 text-xs text-gray-400 dark:text-gray-500 font-normal">
                {searchSteps.length} {searchSteps.length !== 1 ? t('messagelist_searches_plural') : t('messagelist_searches_singular')}
                {totalResults > 0 && ` · ${totalResults} ${totalResults !== 1 ? t('messagelist_results_plural') : t('messagelist_results_singular')}`}
              </span>
            )}
            {isStreaming && (
              <span className="ml-2 inline-flex items-center gap-0.5">
                <span className="w-1 h-1 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1 h-1 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: '100ms' }} />
                <span className="w-1 h-1 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: '200ms' }} />
              </span>
            )}
          </div>

          <div className="flex-shrink-0 text-gray-400 dark:text-gray-500 transition-transform duration-200">
            {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </div>
        </button>

        {!collapsed && (
          <div className="relative px-4 pb-4">
            <div className="absolute left-[1.85rem] top-0 bottom-4 w-px bg-gradient-to-b from-blue-200 dark:from-blue-800/50 via-gray-200 dark:via-gray-700/50 to-transparent" />

            <div className="space-y-3 relative">
              {strategyStep && (
                <div className="flex items-start gap-3">
                  <div className="relative z-10 flex-shrink-0 w-5 h-5 mt-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 border border-blue-200 dark:border-blue-700/60 flex items-center justify-center">
                    <Zap size={10} className="text-blue-500 dark:text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0 pt-0.5">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-0.5 uppercase tracking-wider">
                      {t ? t('messagelist_strategy') : 'Strategy'}
                    </p>
                    <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">
                      {getStrategyLabel(strategyStep.query, t)}
                    </p>
                  </div>
                </div>
              )}

              {searchSteps.map((step, idx) => (
                <div key={step.step} className="flex items-start gap-3">
                  <div className="relative z-10 flex-shrink-0 w-5 h-5 mt-0.5 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 flex items-center justify-center shadow-sm">
                    <Globe size={10} className="text-gray-500 dark:text-gray-400" />
                  </div>
                  <div className="flex-1 min-w-0 pt-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs text-gray-800 dark:text-gray-200 font-medium leading-relaxed">
                        {getStepLabel(step.query, t)}
                      </span>
                      {step.results?.length > 0 && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800/50">
                          {step.results.length} {t ? t('messagelist_found') : 'found'}
                        </span>
                      )}
                      {isStreaming && idx === searchSteps.length - 1 && step.results?.length === 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <span className="w-1 h-1 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                          <span className="w-1 h-1 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '100ms' }} />
                          <span className="w-1 h-1 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '200ms' }} />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {isStreaming && searchSteps.length === 0 && !strategyStep && (
                <div className="flex items-start gap-3">
                  <div className="relative z-10 flex-shrink-0 w-5 h-5 mt-0.5 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 flex items-center justify-center">
                    <Globe size={10} className="text-gray-400 dark:text-gray-500" />
                  </div>
                  <div className="flex-1 min-w-0 pt-0.5 flex items-center gap-1">
                   <span className="text-xs text-gray-500 dark:text-gray-400">
                      {t ? t('messagelist_searching') : 'Searching'}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      <span className="w-1 h-1 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-1 h-1 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '100ms' }} />
                      <span className="w-1 h-1 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '200ms' }} />
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export { DeepResearchTimeline };
const EMPTY_FILES: Record<string, FileReference> = {};
const EMPTY_NAMES: string[] = [];

interface MessageListProps {
  messages: Message[];
  availableImages: Record<string, ImageReference>;
  availableFiles?: Record<string, FileReference>;
  recalledDocs?: string[];
  recallDocCandidates?: string[];
  isRecallingImages?: boolean;
  searchDeciding?: boolean;
  recallImages?: ImageReference[];
  streamingSponsoredContentTitle?: string;
  streamingSponsoredContent: any[];
  showSuggestedPremium: boolean;
  onDismissSuggestedPremium: () => void;
  onShowPremiumOverlay: () => void;
  onEditMessage: (messageId: string, newContent: string, audio?: AudioReference | null) => void;
  onRetryMessage: (messageId: string) => void;
  onSplitMessage?: (messageId: string) => void;
  isLoading: boolean;
  streamingMessage: string;
  streamingMessageId?: string | null;
  searchKeywords: string;
  searchResults: SearchResults | null;
  isSearching: boolean;
  isAssemblingResults: boolean;
  streamingSearchSteps?: DeepSearchStep[];
  messagesEndRef: React.RefObject<HTMLDivElement>;
  isEditAudioSupported?: boolean;
  hasProKey?: boolean;
  canCompressContext?: boolean;
  isCompressingContext?: boolean;
  compressContextFailed?: boolean;
  onCompressContext?: () => void;
  showSaveHint?: boolean;
  onDismissSaveHint?: () => void;
  onUpgradeFromSaveHint?: () => void;
}

export function MessageList({
  messages,
  availableImages,
  availableFiles = EMPTY_FILES,
  recalledDocs = EMPTY_NAMES,
  recallDocCandidates = EMPTY_NAMES,
  isRecallingImages = false,
  searchDeciding = false,
  recallImages = [],
  streamingSponsoredContentTitle = '',
  streamingSponsoredContent,
  showSuggestedPremium,
  onDismissSuggestedPremium,
  onShowPremiumOverlay,
  onEditMessage,
  onRetryMessage,
  onSplitMessage,
  isLoading,
  streamingMessage,
  streamingMessageId,
  searchKeywords,
  searchResults,
  isSearching,
  isAssemblingResults,
  streamingSearchSteps = [],
  messagesEndRef,
  isEditAudioSupported = false,
  hasProKey = false,
  canCompressContext = false,
  isCompressingContext = false,
  compressContextFailed = false,
  onCompressContext,
  showSaveHint = false,
  onDismissSaveHint,
  onUpgradeFromSaveHint,
}: MessageListProps) {
  const { t } = useTranslation();

  const lastUserImages = React.useMemo(() => {
    const own = getMessageImages([...messages].reverse().find(m => m.role === 'user'), availableImages);
    if (isRecallingImages) return [];
    const seen = new Set(own.map(i => i.name));
    return [...own, ...recallImages.filter(i => !seen.has(i.name))];
  }, [messages, availableImages, isRecallingImages, recallImages]);
  const lastUserFileNames = React.useMemo(() => {
    if (!DOC_CONTEXT_ENABLED) return [] as string[];
    const lastUser = [...messages].reverse().find(m => m.role === 'user');
    const own = [...new Set([...(lastUser?.content || '').matchAll(/@(\w+)/g)].map(m => m[1]))].filter(n => availableFiles[n]);
    return [...own, ...recalledDocs.filter(n => availableFiles[n] && !own.includes(n))];
  }, [messages, availableFiles, recalledDocs]);
  const filesOnlyRecalled = lastUserFileNames.length > 0 && lastUserFileNames.every(n => recalledDocs.includes(n));
  const loadStartRef = React.useRef<number>(Date.now());
  const wasLoadingRef = React.useRef(false);
  if (isLoading && !wasLoadingRef.current) loadStartRef.current = Date.now();
  wasLoadingRef.current = isLoading;
  const getLoadStartedAt = React.useCallback(() => loadStartRef.current, []);

  return (
     <div className="p-2 sm:p-3 w-full max-w-[700px] mx-auto">
      {messages.map((message, idx) => {
        const nextMsg = message.role === 'user' ? messages[idx + 1] : null;
        const followingCitations = nextMsg?.role === 'assistant' ? (nextMsg.citationSources ?? undefined) : undefined;
        if (message.contextLimit) {
          return (
            <div key={message.id}>
              <ContextLimitNotice
                isActive={idx === messages.length - 1}
                canCompress={canCompressContext && !!onCompressContext}
                isCompressing={isCompressingContext}
                compressFailed={compressContextFailed}
                onCompress={() => onCompressContext?.()}
              />
            </div>
          );
        }
        return (
        <div key={message.id}>
          <MessageBubble
            message={message}
            availableImages={availableImages}
            availableFiles={availableFiles}
            onEdit={onEditMessage}
            onRetry={onRetryMessage}
            onSplit={onSplitMessage}
            isStreaming={!!streamingMessageId && message.id === streamingMessageId}
            isEditAudioSupported={isEditAudioSupported}
            hasProKey={hasProKey}
          />
          {message.searchResults && message.role === 'user' && (
            <div className="mt-2">
              <SearchResultsDisplay
                searchResults={message.searchResults}
                citationSources={followingCitations}
                assistantContent={nextMsg?.content}
              />
            </div>
          )}
        </div>
        );
      })}
      
      {streamingSponsoredContent.length > 0 && (
        <div className="mt-4">
          <div className="mb-3">
            { streamingSponsoredContentTitle === 'ads' && (
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400 text-center">
                {t('sponsored_content_title')}
              </p>
            )}
          </div>
          <SponsoredContent ads={streamingSponsoredContent} t={t} />
          <div className="flex justify-center mt-4">
            <button
              onClick={() => window.dispatchEvent(new CustomEvent('showProOverlay'))}
              className="group relative inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold text-gray-700 dark:text-gray-200 bg-white dark:bg-neutral-800 border border-gray-200 dark:border-neutral-600 shadow-sm hover:shadow-md hover:border-gray-300 dark:hover:border-neutral-500 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all duration-200"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-amber-500 group-hover:scale-110 transition-transform duration-200"
              >
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              {t('search_remove_ads')}
            </button>
          </div>
        </div>
      )}
      
      {showSuggestedPremium && messages.length > 0 && messages[messages.length - 1].role === 'assistant' && (
        <div className="w-full px-4">
          <div className="mx-auto max-w-[500px]">
            <div className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 border border-blue-200 dark:border-blue-700 rounded-lg p-4 relative">
              <button className="absolute top-2 right-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
              </button>
              <div className="pr-6">
                <p className="text-sm text-gray-700 dark:text-gray-300 mb-3 leading-relaxed">
                    <b>{t('plus_promo_title')}</b> {t('plus_promo_description')}
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                    <a
                      href="https://www.xprivo.com/plus/learn-more"
                      className="flex-1 px-4 py-2 text-sm bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors text-center"
                    >
                      {t('common_learnMore')}
                    </a>
                    <a
                      href="https://www.xprivo.com/plus/register"
                      className="flex-1 px-4 py-2 text-sm bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-semibold rounded-lg transition-all duration-200 transform hover:scale-[1.02] shadow-md hover:shadow-lg text-center"
                    >
                      {t('common_signUpFree')}
                    </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {streamingSearchSteps.length > 0 && !streamingMessage && (
        <DeepResearchTimeline steps={streamingSearchSteps} isStreaming={true} />
      )}

      {isSearching && !isRecallingImages && (
        <div>
          <div className="block sm:hidden mb-2">
            <div className="flex justify-start">
              <div className="w-7 h-7 rounded-full flex items-center justify-center bg-gray-600 text-white">
                <AssistantIcon size={14} />
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="hidden sm:flex w-8 h-8 rounded-full items-center justify-center flex-shrink-0 bg-gray-600 text-white">
              <AssistantIcon size={16} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="inline-flex items-center gap-2 p-3 sm:p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/50">
                {lastUserImages.length > 0 && <ScanImageThumbs images={lastUserImages} scan={!searchKeywords} className="mr-1" />}
                {lastUserFileNames.length > 0 && <ScanFileChips names={lastUserFileNames} files={availableFiles} scan={!searchKeywords} className="mr-1" />}
                <svg className="w-4 h-4 text-blue-500 dark:text-blue-400 flex-shrink-0 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span className="text-sm text-blue-700 dark:text-blue-300 font-medium">
                  <SearchStatusText keywords={searchKeywords} imageCount={lastUserImages.length} deciding={searchDeciding} getStartedAt={getLoadStartedAt} />
                </span>
                <span className="flex items-center gap-0.5 ml-1">
                  <span className="w-1 h-1 rounded-full bg-blue-500 dark:bg-blue-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1 h-1 rounded-full bg-blue-500 dark:bg-blue-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-1 h-1 rounded-full bg-blue-500 dark:bg-blue-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {isAssemblingResults && (
        <div>
          <div className="block sm:hidden mb-2">
            <div className="flex justify-start">
              <div className="w-7 h-7 rounded-full flex items-center justify-center bg-gray-600 text-white">
                <AssistantIcon size={14} />
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="hidden sm:flex w-8 h-8 rounded-full items-center justify-center flex-shrink-0 bg-gray-600 text-white">
              <AssistantIcon size={16} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="inline-flex items-center gap-2 p-3 sm:p-4 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-100 dark:border-teal-900/50">
                <svg className="w-4 h-4 text-teal-500 dark:text-teal-400 flex-shrink-0 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span className="text-sm text-teal-700 dark:text-teal-300 font-medium">
                  {t('search_assembling_results')}
                </span>
                <span className="flex items-center gap-0.5 ml-1">
                  <span className="w-1 h-1 rounded-full bg-teal-500 dark:bg-teal-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1 h-1 rounded-full bg-teal-500 dark:bg-teal-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-1 h-1 rounded-full bg-teal-500 dark:bg-teal-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {isLoading && !streamingMessage && (!isSearching || isRecallingImages) && !isAssemblingResults && (
        <div>
          <div className="block sm:hidden mb-2">
            <div className="flex justify-start">
              <div className="w-7 h-7 rounded-full flex items-center justify-center bg-gray-600 text-white">
                <AssistantIcon size={14} />
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="hidden sm:flex w-8 h-8 rounded-full items-center justify-center flex-shrink-0 bg-gray-600 text-white">
              <AssistantIcon size={16} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="inline-block p-3 sm:p-4 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 dark:via-gray-600/20 to-transparent animate-shimmer"></div>
                <div className="relative z-10 break-words">
                  {lastUserImages.length > 0 && <ScanImageThumbs images={lastUserImages} />}
                  {isRecallingImages && recallDocCandidates.length > 0 && <ScanFileChips names={recallDocCandidates} files={availableFiles} scan={false} />}
                  {lastUserFileNames.length > 0 && !isRecallingImages && <ScanFileChips names={lastUserFileNames} files={availableFiles} />}
                  <ThinkingStatusText key={isRecallingImages ? 'recall' : 'think'} mode={isRecallingImages ? 'recall' : undefined} recallFiles={recallDocCandidates.length > 0} imageCount={lastUserImages.length} fileCount={isRecallingImages ? 0 : lastUserFileNames.length} filesRecalled={filesOnlyRecalled} getStartedAt={getLoadStartedAt} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {showSaveHint && !isLoading && !streamingMessage && messages.length > 0 && messages[messages.length - 1].role === 'assistant' && !messages[messages.length - 1].contextLimit && (
        <SaveChatsHint onClose={() => onDismissSaveHint?.()} onUpgrade={() => onUpgradeFromSaveHint?.()} />
      )}
      <div ref={messagesEndRef} className="h-1" />
    </div>
  );
}