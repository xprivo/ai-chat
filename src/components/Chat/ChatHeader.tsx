import React, { useState, useEffect } from 'react';
import { Settings, Trash2, FileText, Menu, SmilePlus, Code, Copy, Check } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { useAISettings } from '../../hooks/useLocalStorage';
import { Chat, Workspace, Expert } from '../../types';
import { ChatSettings } from './ChatSettings';
import { FileManager } from './FileManager';
import { Modal } from '../UI/Modal';
import { Button } from '../UI/Button';
import { ExpertsOverlay } from '../Experts/ExpertsOverlay';
import { ExpertEditModal } from '../Experts/ExpertEditModal';
import { ExpertLimitOverlay } from '../UI/ExpertLimitOverlay';
import { useTeamExperts } from '../../utils/teamShare';

import { getTonePreference, getToneNotificationRead } from '../../utils/toneStorage';

interface ChatHeaderProps {
  chat: Chat;
  fileCount: number;
  files: Record<string, string>;
  images: Record<string, string>;
  onUpdateChatTitle: (title: string) => void;
  onUpdateTemperature: (temperature: number) => void;
  onUpdateSystemPrompt: (systemPrompt: string) => void;
  onDeleteChat: () => void;
  onMentionFile: (fileName: string) => void;
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
  workspaces: Workspace[];
  experts: Expert[];
  onUpdateExperts: (experts: Expert[]) => void;
  onDeleteExpert: (expertId: string) => void;
  onUpdateChat: (chat: Chat) => void;
}

export function ChatHeader({
  chat,
  fileCount,
  files,
  images,
  onUpdateChatTitle,
  onUpdateTemperature,
  onUpdateSystemPrompt,
  onDeleteChat,
  onMentionFile,
  onToggleSidebar,
  isSidebarOpen,
  workspaces,
  experts,
  onUpdateExperts,
  onDeleteExpert,
  onUpdateChat
}: ChatHeaderProps) {
  const { t } = useTranslation();
  const [showSettings, setShowSettings] = useState(false);
  const [showFiles, setShowFiles] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showExpertsOverlay, setShowExpertsOverlay] = useState(false);
  const [showExpertEdit, setShowExpertEdit] = useState(false);
  const [editingExpert, setEditingExpert] = useState<Expert | null>(null);
  const [isCreatingExpert, setIsCreatingExpert] = useState(false);
  const [showExpertLimitOverlay, setShowExpertLimitOverlay] = useState(false);
  const [selectedToneId, setSelectedToneId] = useState<string | null>(null);
  const [toneNotificationRead, setToneNotificationRead] = useState(true);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const { aiSettings } = useAISettings();

  const currentModelEndpoint = aiSettings.endpoints.find(ep => ep.models.includes(aiSettings.selectedModel));
  const isApiModel = currentModelEndpoint?.url === 'https://api.xprivo.com/v1/chat/completions';

  const handleUpdateExtraBody = (extraBody: string) => {
    const updatedChat = { ...chat, extraBody, updatedAt: new Date() };
    onUpdateChat(updatedChat);
  };

const [codeTab, setCodeTab] = useState<'curl' | 'python'>('curl');
  const [copiedCode, setCopiedCode] = useState(false);

  const getExportPayload = () => {
    const msgs: any[] = [];
    if (chat.systemPrompt) {
        msgs.push({ role: 'system', content: chat.systemPrompt });
    }
    chat.messages.forEach(m => {
        if (m.role === 'user') {
            const hasDirectImages = m.images && m.images.length > 0;
            const mentions = m.content.match(/@(\w+)/g) || [];
            const mentionedImageNames = mentions.map(mn => mn.slice(1)).filter(name => !!images[`${chat.id}_image_${name}`]);
            const hasImages = hasDirectImages || mentionedImageNames.length > 0;

            if (hasImages || m.audio) {
                const content: any[] = [{ type: 'text', text: m.content }];
                if (hasDirectImages) {
                    (m.images || []).forEach(() => {
                        content.push({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,iVBORw0...example...CB0C8AAAAASUVORK5CYII=' } });
                    });
                }
                mentionedImageNames.forEach(() => {
                    content.push({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,iVBORw0...example...CB0C8AAAAASUVORK5CYII=' } });
                });
                if (m.audio) {
                    content.push({ type: 'input_audio', input_audio: { data: '<base64-audio-data>', format: m.audio.format } });
                }
                msgs.push({ role: m.role, content });
            } else {
                msgs.push({ role: m.role, content: m.content });
            }
        } else {
            msgs.push({ role: m.role, content: m.content });
        }
    });

    const payload: any = {
      stream: chat.jsonOutput ? false : (chat.stream ?? true),
      temperature: chat.temperature ?? 0.6,
    };
    if (chat.maxTokens && chat.maxTokens > 0) payload.max_tokens = chat.maxTokens;

    if (chat.jsonOutput) {
      if (chat.jsonSchema && chat.jsonSchema.trim()) {
        try {
          payload.response_format = { type: 'json_schema', json_schema: { name: 'custom_schema', strict: true, schema: JSON.parse(chat.jsonSchema) } };
        } catch (e) {
          payload.response_format = { type: 'json_object' };
        }
      } else {
        payload.response_format = { type: 'json_object' };
      }
    }

    let eb: any = {};
    try { eb = JSON.parse(chat.extraBody || '{}'); } catch(e){}
    const exportExtraBody: any = {};
    if (eb.web_search) exportExtraBody.web_search = eb.web_search;
    if (eb.include_citation) exportExtraBody.include_citation = eb.include_citation;
    if (eb.url_context) exportExtraBody.url_context = eb.url_context;
    if (eb.pii_fields) exportExtraBody.pii_fields = eb.pii_fields;
    if (eb.output_full_redacted_text) exportExtraBody.output_full_redacted_text = eb.output_full_redacted_text;
    if (Object.keys(exportExtraBody).length > 0) payload.extra_body = exportExtraBody;
    if (eb.reasoning_effort && eb.reasoning_effort !== 'off') payload.reasoning_effort = eb.reasoning_effort;

    payload.model = aiSettings.selectedModel;
    payload.messages = msgs;
    return payload;
  };

  const getCurlSnippet = () => {
    const payload = getExportPayload();
    return `curl -H "Authorization: ${currentModelEndpoint?.authorization || 'Bearer <token>'}" \\\n-H "Content-Type: application/json" \\\n-d '${JSON.stringify(payload, null, 2)}' \\\n-X POST ${currentModelEndpoint?.url || 'https://api.xprivo.com/v1/chat/completions'}`;
  };

  const getPythonSnippet = () => {
    const payload = getExportPayload();
    return `import requests, json\n\nurl = "${currentModelEndpoint?.url || 'https://api.xprivo.com/v1/chat/completions'}"\nheaders = {\n    "Authorization": "${currentModelEndpoint?.authorization || 'Bearer <token>'}",\n    "Content-Type": "application/json"\n}\ndata = ${JSON.stringify(payload, null, 4)}\n\nresponse = requests.post(url, headers=headers, json=data, stream=${payload.stream ? 'True' : 'False'})\nif data.get("stream"):\n    for line in response.iter_lines():\n        if line:\n            print(line.decode("utf-8"))\nelse:\n    print(response.json())`;
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(codeTab === 'curl' ? getCurlSnippet() : getPythonSnippet());
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  useEffect(() => {
    const loadToneState = async () => {
      const toneId = await getTonePreference();
      setSelectedToneId(toneId);
      const read = await getToneNotificationRead();
      setToneNotificationRead(read);
    };
    loadToneState();

    const handleNotificationRead = () => setToneNotificationRead(true);

    window.addEventListener('tonePreferenceChanged', loadToneState);
    window.addEventListener('toneNotificationRead', handleNotificationRead);
    return () => {
      window.removeEventListener('tonePreferenceChanged', loadToneState);
      window.removeEventListener('toneNotificationRead', handleNotificationRead);
    };
  }, []);

  const showToneNotification = !!(selectedToneId && selectedToneId !== 'standard' && !toneNotificationRead);
  
  const handleDeleteConfirm = () => {
    onDeleteChat();
    setShowDeleteConfirm(false);
  };

  const isWorkspaceChat = !!chat.workspaceId;
  const teamExperts = useTeamExperts();
  const selectedExpert = chat.expertId ? (experts.find(e => e.id === chat.expertId) || teamExperts.find(e => e.id === chat.expertId)) : null;
  const hasExpert = !!chat.expertId && (!chat.expertId.startsWith('tm:') || !!selectedExpert);

  const handleExpertButtonClick = () => {
    setShowExpertsOverlay(true);
  };

  const handleSelectExpert = (expertId: string) => {
    const updatedChat = { ...chat, expertId, updatedAt: new Date() };
    onUpdateChat(updatedChat);
    setShowExpertsOverlay(false);
  };

  const handleDeselectExpert = () => {
    const updatedChat = { ...chat, expertId: undefined, updatedAt: new Date() };
    onUpdateChat(updatedChat);
    setShowExpertsOverlay(false);
  };

  const handleEditExpert = (expert: Expert) => {
    setEditingExpert(expert);
    setIsCreatingExpert(false);
    setShowExpertEdit(true);
  };

  const handleCreateExpert = () => {
    if (experts.length >= 40) {
      setShowExpertLimitOverlay(true);
      return;
    }
    setEditingExpert(null);
    setIsCreatingExpert(true);
    setShowExpertEdit(true);
  };

  const handleSaveExpert = (expert: Expert) => {
    const updatedExperts = experts.map(e => e.id === expert.id ? expert : e);
    onUpdateExperts(updatedExperts);
    setShowExpertEdit(false);
  };

  const handleCreateExpertSave = (data: Omit<Expert, 'id' | 'createdAt'>) => {
    const newExpert: Expert = {
      ...data,
      id: `expert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date()
    };
    const updatedExperts = [...experts, newExpert];
    onUpdateExperts(updatedExperts);
    setShowExpertEdit(false);
  };

  return (
    <>
      <div className="flex items-center justify-between p-3 sm:p-4 border-b border-gray-200 dark:border-gray-700 flex-shrink-0" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 5px)' }}>
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
          {!isSidebarOpen && onToggleSidebar && (
            <button
              onClick={onToggleSidebar}
              className="relative lg:hidden p-2 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors flex-shrink-0"
              aria-label="Toggle menu"
            >
              <Menu size={20} />
              
              {showToneNotification && (
                <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center w-4 h-4 text-xs font-semibold text-white bg-red-500 rounded-full">
                  1
                </span>
              )}
            </button>
          )}

          <h1 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white truncate pr-2 flex-1 min-w-0 max-w-full overflow-hidden">
            {chat.title}
          </h1>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
          {fileCount > 0 && (
            <button
              onClick={() => setShowFiles(true)}
              className="relative p-1.5 sm:p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              title={t('viewFiles')}
            >
              <FileText size={18} className="sm:w-5 sm:h-5" />
              <span className="absolute -top-0.5 -right-0.5 sm:-top-1 sm:-right-1 bg-red-500 text-white text-xs rounded-full w-4 h-4 sm:w-5 sm:h-5 flex items-center justify-center text-xs">
                {fileCount}
              </span>
            </button>
          )}

          {!isWorkspaceChat && (
            isApiModel ? (
              <button onClick={() => setShowCodeModal(true)} className="p-1.5 sm:p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" title="Export Code">
                 <Code size={18} className="sm:w-5 sm:h-5" />
              </button>
            ) : (
              <button
                onClick={handleExpertButtonClick}
                className="relative p-1.5 sm:p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                title="Expert"
              >
                <SmilePlus size={18} className="sm:w-5 sm:h-5" />
                {hasExpert && (
                  <span className="absolute -top-0.5 -right-0.5 sm:-top-1 sm:-right-1 bg-red-500 text-white text-xs rounded-full w-4 h-4 sm:w-5 sm:h-5 flex items-center justify-center text-xs">
                    1
                  </span>
                )}
              </button>
            )
          )}

          <button
            onClick={() => setShowSettings(true)}
            className="p-1.5 sm:p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            title={t('settings')}
          >
            <Settings size={18} className="sm:w-5 sm:h-5" />
          </button>

          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="p-1.5 sm:p-2 text-red-500 hover:text-red-700 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
            title={t('deleteChat')}
          >
            <Trash2 size={18} className="sm:w-5 sm:h-5" />
          </button>
        </div>
      </div>
<Modal
            isOpen={showSettings}
            onClose={() => setShowSettings(false)}
            title={t('chatSettings')}
          >
            <ChatSettings
              chat={chat}
              temperature={chat.temperature ?? 0.2}
              onUpdateChatTitle={onUpdateChatTitle}
              onUpdateTemperature={onUpdateTemperature}
              onUpdateSystemPrompt={onUpdateSystemPrompt}
              onUpdateExtraBody={handleUpdateExtraBody}
              onUpdateChat={onUpdateChat}
              onClose={() => setShowSettings(false)}
            />
          </Modal>

          <Modal isOpen={showCodeModal} onClose={() => setShowCodeModal(false)} title="Export Code">
            <div className="mt-4 border border-gray-200 dark:border-gray-800 rounded-lg overflow-hidden bg-[#1e1e1e]">
              <div className="flex items-center justify-between bg-[#2d2d2d] px-3 py-2 border-b border-[#404040]">
                <div className="flex items-center gap-1">
                  <button onClick={() => setCodeTab('curl')} className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${codeTab === 'curl' ? 'bg-[#404040] text-white' : 'text-gray-400 hover:text-gray-200'}`}>cURL</button>
                  <button onClick={() => setCodeTab('python')} className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${codeTab === 'python' ? 'bg-[#404040] text-white' : 'text-gray-400 hover:text-gray-200'}`}>Python</button>
                </div>
                <button onClick={handleCopyCode} className="p-1.5 text-gray-400 hover:text-white transition-colors" title="Copy Code">
                  {copiedCode ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                </button>
              </div>
              <div className="p-4 overflow-x-auto max-h-96">
                <pre className="text-[11px] font-mono leading-relaxed text-[#d4d4d4] m-0 whitespace-pre-wrap">
                  <code>{codeTab === 'curl' ? getCurlSnippet() : getPythonSnippet()}</code>
                </pre>
              </div>
            </div>
          </Modal>

      <Modal
        isOpen={showFiles}
        onClose={() => setShowFiles(false)}
        title={t('filesInChat')}
      >
        <div className="p-4 sm:p-6">
          <FileManager
            files={files}
            images={images}
            onMentionFile={onMentionFile}
            onClose={() => setShowFiles(false)}
          />
        </div>
      </Modal>

      <Modal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        title={t('deleteChat')}
      >
        <div className="space-y-4 p-4 sm:p-6">
          <p className="text-gray-700 dark:text-gray-300">
            {t('reallyDeleteCurrentChat')}
          </p>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setShowDeleteConfirm(false)}>
              {t('no')}
            </Button>
            <Button variant="primary" onClick={handleDeleteConfirm} className="bg-red-600 hover:bg-red-700">
              {t('yes')}
            </Button>
          </div>
        </div>
      </Modal>

      <ExpertsOverlay
        isOpen={showExpertsOverlay}
        onClose={() => setShowExpertsOverlay(false)}
        experts={experts}
        selectedExpertId={chat.expertId}
        onSelectExpert={handleSelectExpert}
        onDeselectExpert={handleDeselectExpert}
        onEditExpert={handleEditExpert}
        onCreateExpert={handleCreateExpert}
        teamExperts={teamExperts}
      />

      <ExpertEditModal
        isOpen={showExpertEdit}
        onClose={() => setShowExpertEdit(false)}
        expert={editingExpert}
        onSave={handleSaveExpert}
        onCreate={handleCreateExpertSave}
        onDelete={onDeleteExpert}
        isCreating={isCreatingExpert}
      />

      <ExpertLimitOverlay
        isOpen={showExpertLimitOverlay}
        onClose={() => setShowExpertLimitOverlay(false)}
      />
    </>
  );
}
