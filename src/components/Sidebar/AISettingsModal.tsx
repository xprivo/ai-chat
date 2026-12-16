import React, { useState, useEffect, useRef } from 'react';
import { X, Plus, Trash2, RotateCcw, Check, ChevronDown, ChevronUp, Server, Key, Link, Cpu, Globe } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { useAISettings } from '../../hooks/useLocalStorage';
import { AIEndpoint, AISettings } from '../../types';
import { Button } from '../UI/Button';
import { Portal } from '../UI/Portal';

interface AISettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AISettingsModal({ isOpen, onClose }: AISettingsModalProps) {
  const { t } = useTranslation();
  const { aiSettings, saveAISettings } = useAISettings();
  const [localSettings, setLocalSettings] = useState<AISettings>(aiSettings);
  const [showSuccessMessage, setShowSuccessMessage] = useState(false);
  const [expandedEndpoints, setExpandedEndpoints] = useState<Set<string>>(new Set());
  const backdropRef = useRef<HTMLDivElement>(null);
  const mouseDownTargetRef = useRef<EventTarget | null>(null);

  useEffect(() => {
    if (isOpen) {
      setLocalSettings(aiSettings);
      if (aiSettings.endpoints.length > 0) {
        setExpandedEndpoints(new Set([aiSettings.endpoints[0].id]));
      }
    }
  }, [isOpen]);

  const handleBackdropMouseDown = (e: React.MouseEvent) => {
    mouseDownTargetRef.current = e.target;
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (mouseDownTargetRef.current === backdropRef.current && e.target === backdropRef.current) {
      onClose();
    }
    mouseDownTargetRef.current = null;
  };

  const handleSave = () => {
    saveAISettings(localSettings);
    setShowSuccessMessage(true);
    setTimeout(() => {
      setShowSuccessMessage(false);
      onClose();
    }, 1500);
  };

  const handleReset = () => {
    const defaultSettings: AISettings = {
      endpoints: [
        {
          id: 'default',
          name: 'xPrivo (mistral / glm / deepseek)',
          url: 'https://www.xprivo.com/v2/chat/completions',
          authorization: 'Bearer API_KEY_XPRIVO',
          models: ['xprivo'],
          enableWebSearch: false,
          enableSafeWebSearch: true
        }
      ],
      selectedModel: 'xprivo'
    };
    setLocalSettings(defaultSettings);
    setExpandedEndpoints(new Set(['default']));
  };

  const toggleEndpointExpanded = (id: string) => {
    setExpandedEndpoints(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const addEndpoint = () => {
    const newEndpoint: AIEndpoint = {
      id: Date.now().toString(),
      name: '',
      url: 'https://api.example.com/v1/chat/completions',
      authorization: 'Bearer your_api_key',
      models: ['']
    };
    setLocalSettings(prev => ({ ...prev, endpoints: [newEndpoint, ...prev.endpoints] }));
    setExpandedEndpoints(prev => new Set([newEndpoint.id, ...prev]));
  };

  const removeEndpoint = (endpointId: string) => {
    if (localSettings.endpoints.length <= 1) return;
    const removed = localSettings.endpoints.find(ep => ep.id === endpointId);
    const updatedEndpoints = localSettings.endpoints.filter(ep => ep.id !== endpointId);
    let newSelectedModel = localSettings.selectedModel;
    if (removed?.models.includes(localSettings.selectedModel)) {
      newSelectedModel = updatedEndpoints[0]?.models[0] || 'xprivo';
    }
    setLocalSettings(prev => ({ ...prev, endpoints: updatedEndpoints, selectedModel: newSelectedModel }));
  };

  const updateEndpoint = (endpointId: string, updates: Partial<AIEndpoint>) => {
    setLocalSettings(prev => ({
      ...prev,
      endpoints: prev.endpoints.map(ep => ep.id === endpointId ? { ...ep, ...updates } : ep)
    }));
  };

  const addModel = (endpointId: string) => {
    const endpoint = localSettings.endpoints.find(ep => ep.id === endpointId);
    if (!endpoint || endpoint.models.length >= 100) return;
    
    const newModelIndex = endpoint.models.length;
    updateEndpoint(endpointId, { models: [...endpoint.models, ''] });
    
    setTimeout(() => {
      const container = document.getElementById(`model-list-${endpointId}`);
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
      
      const newInput = document.getElementById(`model-input-${endpointId}-${newModelIndex}`);
      if (newInput) {
        newInput.focus();
      }
    }, 50);
  };

  const removeModel = (endpointId: string, modelIndex: number) => {
    const endpoint = localSettings.endpoints.find(ep => ep.id === endpointId);
    if (!endpoint || endpoint.models.length <= 1) return;
    const updatedModels = endpoint.models.filter((_, i) => i !== modelIndex);
    const removedModel = endpoint.models[modelIndex];
    let newSelectedModel = localSettings.selectedModel;
    if (removedModel === localSettings.selectedModel) {
      const allRemaining = localSettings.endpoints.flatMap(ep =>
        ep.id === endpointId ? updatedModels : ep.models
      );
      newSelectedModel = allRemaining[0] || 'xprivo';
    }
    updateEndpoint(endpointId, { models: updatedModels });
    setLocalSettings(prev => ({ ...prev, selectedModel: newSelectedModel }));
  };

  const updateModel = (endpointId: string, modelIndex: number, newModelName: string) => {
    const endpoint = localSettings.endpoints.find(ep => ep.id === endpointId);
    if (!endpoint) return;
    const oldModelName = endpoint.models[modelIndex];
    const updatedModels = endpoint.models.map((m, i) => i === modelIndex ? newModelName : m);
    let newSelectedModel = localSettings.selectedModel;
    if (oldModelName === localSettings.selectedModel) newSelectedModel = newModelName;
    updateEndpoint(endpointId, { models: updatedModels });
    setLocalSettings(prev => ({ ...prev, selectedModel: newSelectedModel }));
  };

  if (!isOpen) return null;

  return (
    <Portal>
      <div
        ref={backdropRef}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[10001] flex items-end sm:items-center justify-center"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
        onMouseDown={handleBackdropMouseDown}
        onClick={handleBackdropClick}
      >
        <div
          className="bg-white dark:bg-gray-900 w-full sm:w-[700px] sm:max-w-[92vw] flex flex-col rounded-t-2xl sm:rounded-2xl shadow-2xl border-0 sm:border border-gray-200/60 dark:border-gray-700/60"
          style={{ maxHeight: 'calc(100dvh - env(safe-area-inset-top) - 1rem)' }}
          onClick={e => e.stopPropagation()}
          onMouseDown={e => e.stopPropagation()}
        >
          <div className="flex-shrink-0 flex items-center justify-between px-5 pt-5 pb-4 border-b border-gray-100 dark:border-gray-800">
            <div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t('aiSettings')}</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('aiProvidersModels')}</p>
            </div>
            <button
              onClick={onClose}
              className="flex-shrink-0 w-8 h-8 min-w-[2rem] min-h-[2rem] aspect-square flex items-center justify-center rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              <X size={18} className="flex-shrink-0" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-0 px-5 py-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400 text-center sm:text-left">
                {localSettings.endpoints.length} {localSettings.endpoints.length === 1 ? t('sidebar_settings_provider') : t('sidebar_settings_providers')}
              </span>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  onClick={handleReset}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 bg-white dark:bg-transparent rounded-lg transition-colors border border-red-200 dark:border-red-800"
                >
                  <RotateCcw size={13} />
                  {t('reset')}
                </button>
                <button
                  onClick={addEndpoint}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 bg-white dark:bg-transparent rounded-lg transition-colors border border-blue-200 dark:border-blue-800"
                >
                  <Plus size={13} />
                  {t('addProvider')}
                </button>
              </div>
            </div>

            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {localSettings.endpoints.map((endpoint, endpointIndex) => {
                const isExpanded = expandedEndpoints.has(endpoint.id);
                const isDefault = endpoint.id === 'default';
                const modelCount = endpoint.models.filter(m => m.trim()).length;

                return (
                  <div key={endpoint.id}>
                    <div
                      className="flex items-center gap-3 px-5 py-3.5 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors select-none"
                      onClick={() => toggleEndpointExpanded(endpoint.id)}
                    >
                      <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0">
                        <Server size={15} className="text-blue-600 dark:text-blue-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                         {endpoint.name || `${t('sidebar_settings_provider_capitalized')} ${endpointIndex + 1}`}
                        </p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 truncate">
                          {endpoint.url || 'No URL set'} · {modelCount} model{modelCount !== 1 ? 's' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {!isDefault && localSettings.endpoints.length > 1 && (
                          <button
                            onClick={e => { e.stopPropagation(); removeEndpoint(endpoint.id); }}
                            className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                        {isExpanded ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-5 pb-5 space-y-4 bg-gray-50/30 dark:bg-gray-800/20">

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
                          <div>
                            <label className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
                              <Server size={12} />
                              {t('providerName')}
                            </label>
                            <input
                              type="text"
                              value={endpoint.name}
                              onChange={e => updateEndpoint(endpoint.id, { name: e.target.value })}
                              onMouseDown={e => e.stopPropagation()}
                              placeholder={t('providerName')}
                              className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-colors"
                            />
                          </div>
                          <div>
                            <label className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
                              <Link size={12} />
                              {t('endpointUrl')}
                            </label>
                            <input
                              type="text"
                              value={endpoint.url}
                              onChange={e => updateEndpoint(endpoint.id, { url: e.target.value })}
                              onMouseDown={e => e.stopPropagation()}
                              placeholder="https://api.example.com/v1/chat/completions"
                              className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-colors"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
                            <Key size={12} />
                            {t('authorization')}
                          </label>
                          <input
                            type="text"
                            value={endpoint.authorization}
                            onChange={e => updateEndpoint(endpoint.id, { authorization: e.target.value })}
                            onMouseDown={e => e.stopPropagation()}
                            placeholder="Bearer your_api_key"
                            className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-colors font-mono"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <label className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
                              <Cpu size={12} />
                              {t('models')} <span className="text-gray-400">({endpoint.models.length})</span>
                            </label>
                            <button
                              onClick={() => addModel(endpoint.id)}
                              disabled={endpoint.models.length >= 100}
                              className="flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                              <Plus size={12} />
                              {t('addModel')}
                            </button>
                          </div>
                          <div id={`model-list-${endpoint.id}`} className="space-y-1.5 max-h-48 overflow-y-auto pr-1 scroll-smooth">
                            {endpoint.models.map((model, modelIndex) => (
                             <div key={modelIndex} className="flex items-center gap-2">
                                <input
                                  id={`model-input-${endpoint.id}-${modelIndex}`}
                                  type="text"
                                  value={model}
                                  onChange={e => updateModel(endpoint.id, modelIndex, e.target.value)}
                                  onMouseDown={e => e.stopPropagation()}
                                  placeholder={t('selectModel')}
                                  className="flex-1 px-3 py-1.5 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-colors font-mono"
                                />
                                {endpoint.models.length > 1 && (
                                  <button
                                    onClick={() => removeModel(endpoint.id, modelIndex)}
                                    className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

<div className="pt-2">
  <button
    type="button"
    onClick={() => {
      const enabled = !endpoint.enableSafeWebSearch;
      updateEndpoint(endpoint.id, {
        enableSafeWebSearch: enabled,
        enableWebSearch: enabled ? false : (endpoint.enableWebSearch || false)
      });
    }}
    className="relative w-full bg-white dark:bg-neutral-800 rounded-xl p-3 pr-14 border border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-700/70 text-left transition-colors focus:outline-none"
  >
    <div className="text-sm font-medium text-gray-900 dark:text-white flex items-center gap-1.5">
      <Globe size={16} className={endpoint.enableSafeWebSearch ? 'text-blue-500' : 'text-gray-400'} />
      {t('enableSafeWebSearch')}
    </div>
    
    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
      {t('enableSafeWebSearchDescription')}
    </p>

    <span
      className={`absolute top-3 right-3 inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${
        endpoint.enableSafeWebSearch ? 'bg-blue-500' : 'bg-gray-300 dark:bg-neutral-600'
      }`}
      role="switch"
      aria-checked={endpoint.enableSafeWebSearch}
    >
      <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-200 ${endpoint.enableSafeWebSearch ? 'translate-x-5' : 'translate-x-0'}`} />
    </span>
  </button>
</div>

                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex-shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-0 px-5 pb-4 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <div className="min-h-[24px] flex justify-center sm:justify-start">
              {showSuccessMessage && (
                <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
                  <Check size={15} />
                  <span className="text-sm font-medium">{t('successfullySaved')}</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
              <button
                onClick={onClose}
                className="flex-1 sm:flex-none px-4 py-2.5 sm:py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 bg-gray-50 dark:bg-gray-800 sm:bg-transparent border border-gray-200 dark:border-gray-700 sm:border-transparent rounded-lg transition-colors text-center"
              >
                {t('cancel')}
              </button>
              <button
                onClick={handleSave}
                className="flex-1 sm:flex-none px-5 py-2.5 sm:py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-sm text-center"
              >
                {t('save')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
}
