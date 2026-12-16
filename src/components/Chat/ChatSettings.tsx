import React, { useState, useEffect } from 'react';
import { Download, Check, ChevronDown, ChevronUp, FileText, Brain, Loader2, ArrowBigUpDash } from 'lucide-react';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { useMemory, updateMemoryFromChat } from '../../utils/memory';
import { useTranslation } from '../../hooks/useTranslation';
import { useWorkspaces, useFiles } from '../../hooks/useLocalStorage';
import { exportSingleChat } from '../../utils/chatBackup';
import { chatToMarkdown } from '../../utils/chatToMarkdown';
import { CustomTemplateOverlay } from '../UI/CustomTemplateOverlay';
import { Input } from '../UI/Input';
import { Button } from '../UI/Button';
import { Chat } from '../../types';
import { Textarea } from '../UI/Textarea';

interface ChatSettingsProps {
  chat: Chat;
  temperature: number;
  onUpdateChatTitle: (title: string) => void;
  onUpdateTemperature: (temperature: number) => void;
  onUpdateSystemPrompt: (systemPrompt: string) => void;
  onUpdateExtraBody: (extraBody: string) => void;
  onUpdateChat?: (chat: Chat) => void;
  onClose: () => void;
}

export function ChatSettings({
  chat,
  temperature,
  onUpdateChatTitle,
  onUpdateTemperature,
  onUpdateSystemPrompt,
  onUpdateExtraBody,
  onUpdateChat,
  onClose
}: ChatSettingsProps) {
  const { t } = useTranslation();
  const { workspaces } = useWorkspaces();
  const { files } = useFiles();
  const [title, setTitle] = useState(chat.title);
  const [temp, setTemp] = useState(temperature);
  const [systemPrompt, setSystemPrompt] = useState(chat.systemPrompt || '');
  const [memoryData] = useMemory();
  const [memoryHasPro, setMemoryHasPro] = useState(false);
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [memoryMsg, setMemoryMsg] = useState('');
  useEffect(() => { capacitorStorage.getItem('pro_key').then(k => setMemoryHasPro(!!k)).catch(() => {}); }, []);
  const createMemory = async () => {
    setMemoryBusy(true); setMemoryMsg('');
    const res = await updateMemoryFromChat({ chat, isPrivate: !!chat.lastModelPrivate, hasPro: memoryHasPro, manual: true });
    if (res && 'added' in res) {
      setMemoryMsg(res.added > 0 ? t('memory_created', { n: res.added }) : t('memory_nothing_new'));
      if (res.memoryUserCount !== undefined && onUpdateChat) onUpdateChat({ ...chat, memoryUserCount: res.memoryUserCount });
    } else if (res === null) setMemoryMsg(t('memory_nothing_new'));
    else setMemoryMsg(t('memory_failed'));
    setMemoryBusy(false);
  };
  const [extraBody, setExtraBody] = useState(chat.extraBody || '');
  const [maxTokens, setMaxTokens] = useState(chat.maxTokens ?? 0);
  const [stream, setStream] = useState(chat.stream ?? true);
  const [jsonOutput, setJsonOutput] = useState(chat.jsonOutput ?? false);
  const [jsonSchema, setJsonSchema] = useState(chat.jsonSchema ?? '');
  
  const [showSuccess, setShowSuccess] = useState(false);
  const [showChatContext, setShowChatContext] = useState(false);
  const [chatDocContent, setChatDocContent] = useState<string | null>(null);

  useEffect(() => {
    setTitle(chat.title);
    setTemp(temperature);
    setSystemPrompt(chat.systemPrompt || '');
    setExtraBody(chat.extraBody || '');
    setMaxTokens(chat.maxTokens ?? 0);
    setStream(chat.stream ?? true);
    setJsonOutput(chat.jsonOutput ?? false);
    setJsonSchema(chat.jsonSchema ?? '');
  }, [
    chat.title, 
    temperature, 
    chat.systemPrompt, 
    chat.extraBody, 
    chat.maxTokens, 
    chat.stream, 
    chat.jsonOutput, 
    chat.jsonSchema
  ]);

  const handleDownloadChat = async () => {
    try {
      await exportSingleChat(chat, workspaces, files);
    } catch (error) {
      console.error('Error downloading chat:', error);
    }
  };

  const hasMessages = chat.messages.length > 0;

 const handleSave = () => {
    let updated = { ...chat };
    let hasChanges = false;
    let titleChanged = false;

    if (title.trim() !== chat.title) {
      updated.title = title.trim();
      hasChanges = true;
      titleChanged = true;
    }
    
    if (temp !== temperature) {
      updated.temperature = temp;
      hasChanges = true;
    }

    if (systemPrompt.trim() !== (chat.systemPrompt || '')) {
      updated.systemPrompt = systemPrompt.trim();
      hasChanges = true;
    }

    if (extraBody.trim() !== (chat.extraBody || '')) {
      updated.extraBody = extraBody.trim();
      hasChanges = true;
    }

    if (maxTokens !== (chat.maxTokens ?? 0)) {
      updated.maxTokens = maxTokens;
      hasChanges = true;
    }

    const finalStream = jsonOutput ? false : stream;
    if (finalStream !== (chat.stream ?? true)) {
      updated.stream = finalStream;
      hasChanges = true;
    }

    if (jsonOutput !== (chat.jsonOutput ?? false)) {
      updated.jsonOutput = jsonOutput;
      hasChanges = true;
    }

    if (jsonSchema !== (chat.jsonSchema ?? '')) {
      updated.jsonSchema = jsonSchema;
      hasChanges = true;
    }

    if (hasChanges) {
      if (onUpdateChat) {
         updated.updatedAt = new Date();
         onUpdateChat(updated);
      } else {
         if (title.trim() !== chat.title) onUpdateChatTitle(title.trim());
         if (temp !== temperature) onUpdateTemperature(temp);
         if (systemPrompt.trim() !== (chat.systemPrompt || '')) onUpdateSystemPrompt(systemPrompt.trim());
         if (extraBody.trim() !== (chat.extraBody || '')) onUpdateExtraBody(extraBody.trim());
      }
    }
    
    setShowSuccess(true);
    setTimeout(() => {
      setShowSuccess(false);
      onClose();
    }, 1500);
  };

  const handleCancel = () => {
    setTitle(chat.title);
    setTemp(temperature);
    setSystemPrompt(chat.systemPrompt || '');
    onClose();
  };

return (
    <div className="flex flex-col w-full overflow-hidden h-[600px] max-h-[calc(100dvh-10rem)] sm:max-h-[calc(100dvh-12rem)]">
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 custom-scrollbar"> 
        <div className="space-y-6">
          
          <div className="pb-4 border-b border-gray-200 dark:border-gray-700">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('exportChat')}
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={handleDownloadChat}
                disabled={!hasMessages}
                variant="outline"
                className="inline-flex items-center px-4 py-2"
              >
                <Download size={16} className="mr-2" />
                {t('downloadChat')}
              </Button>
              <Button
                onClick={() => setChatDocContent(chatToMarkdown(chat, {
                  user: t('chatpdf_role_user'),
                  assistant: t('chatpdf_role_assistant'),
                  attached: t('chatpdf_attached'),
                }))}
                disabled={!hasMessages}
                variant="outline"
                className="inline-flex items-center px-4 py-2"
              >
                <Download size={16} className="mr-2" />
                {t('download_pdf_word')}
              </Button>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {hasMessages ? t('exportChatDescription') : t('addMessagesToEnableExport')}
            </p>
          </div>

          {chat.compressedContext?.trim() && (
            <div className="pb-4 border-b border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={() => setShowChatContext(v => !v)}
                aria-expanded={showChatContext}
                className="w-full flex items-center justify-between gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <span className="inline-flex items-center gap-2"><FileText size={16} />{t('chatContext_button')}</span>
                {showChatContext ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {showChatContext && (
                <div className="mt-2">
                  <div className="max-h-64 overflow-y-auto custom-scrollbar p-3 rounded-lg bg-gray-50 dark:bg-gray-700 text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap break-words select-text">
                    {chat.compressedContext}
                  </div>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('chatContext_description')}</p>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              {t('chatTitle')}
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('enterChatTitle')}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              {t('temperature')}
            </label>
            <input
              type="number"
              min="0"
              max="2"
              step="0.1"
              value={temp}
              onChange={(e) => setTemp(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t('temperatureDescription')}
            </p>
          </div>

          <div className="pb-4">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              {t('systemPrompt')}
            </label>
            <Textarea
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder={t('enterSystemPrompt')}
              rows={4}
              className="resize-none min-h-[100px]"
            />
            <div className="mt-2 p-2 bg-gray-50 dark:bg-gray-700 rounded-md text-xs text-gray-600 dark:text-gray-400">
              {t('systemPromptInfo')}
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-3">
            <div className="flex items-start gap-3">
              <Brain size={18} className="mt-0.5 text-gray-500 dark:text-gray-400 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                  {t('memory_create_btn')}
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-black text-white dark:bg-white dark:text-black"><ArrowBigUpDash size={10} />PRO</span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{memoryHasPro && memoryData.enabled ? t('memory_create_desc') : t(memoryHasPro ? 'memory_enable_first' : 'memory_pro_only_title')}</p>
                {memoryMsg && <p className="text-xs mt-1 text-green-600 dark:text-green-400">{memoryMsg}</p>}
              </div>
              <button
                type="button"
                onClick={createMemory}
                disabled={memoryBusy || !memoryHasPro || !memoryData.enabled}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
              >
                {memoryBusy && <Loader2 size={14} className="animate-spin" />}
                {t('memory_title')}
              </button>
            </div>
          </div>

         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t('chatsettings_max_tokens')}</label>
              <input
                type="number"
                min="0"
                value={maxTokens}
                onChange={(e) => setMaxTokens(parseInt(e.target.value) || 0)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex flex-col gap-2 pt-6">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={stream} disabled={jsonOutput} onChange={e => setStream(e.target.checked)} className="rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('chatsettings_stream_response')}</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={jsonOutput} onChange={e => { setJsonOutput(e.target.checked); if(e.target.checked) setStream(false); }} className="rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('chatsettings_json_output')}</span>
              </label>
            </div>
          </div>

          {jsonOutput && (
            <div className="pb-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t('chatsettings_json_schema')}</label>
              <Textarea
                value={jsonSchema}
                onChange={(e) => setJsonSchema(e.target.value)}
                placeholder='{"type": "object", "properties": {"name": {"type": "string"}}}'
                rows={3}
                className="resize-none min-h-[80px] font-mono text-sm"
              />
            </div>
          )}

          <div className="pb-4">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
             {t('chatsettings_extra_body')}
            </label>
            <Textarea
              value={extraBody}
              onChange={(e) => setExtraBody(e.target.value)}
              placeholder='{"web_search": "medium", "include_citation": true}'
              rows={4}
              className="resize-none min-h-[100px] font-mono text-sm"
            />
          </div>
          
        </div>
      </div>

      <div className="flex-none p-4 sm:p-6 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        <div className="flex items-center justify-end gap-3">
           {showSuccess && (
            <div className="flex items-center gap-2 text-green-600 dark:text-green-400 mr-auto">
              <Check size={16} />
              <span className="text-sm font-medium">{t('successfullySaved')}</span>
            </div>
          )}
          <Button variant="outline" onClick={handleCancel}>
            {t('cancel')}
          </Button>
          <Button onClick={handleSave}>
            {t('save')}
          </Button>
        </div>
      </div>
      
      <CustomTemplateOverlay
        isOpen={chatDocContent !== null}
        content={chatDocContent || ''}
        onClose={() => setChatDocContent(null)}
      />
    </div>
  );
}