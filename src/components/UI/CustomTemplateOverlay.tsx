import React, { useState, useEffect } from 'react';
import { X, Check } from 'lucide-react';
import { Button } from './Button';
import { Portal } from './Portal';
import { generateCustomPDF, generateCustomWord } from '../../utils/documentDownload';
import { useTranslation } from '../../hooks/useTranslation';
import {
  DEFAULT_DOC_TEMPLATE,
  DocTemplateData,
  DocTemplateSource,
  getDocTemplate,
  saveDocTemplate,
} from '../../utils/docTemplate';
import { DocTemplateForm } from './DocTemplateForm';
import { TemplatePreviewOverlay } from './TemplatePreviewOverlay';

interface CustomTemplateOverlayProps {
  isOpen: boolean;
  content: string;
  onClose: () => void;
}

export function CustomTemplateOverlay({ isOpen, content, onClose }: CustomTemplateOverlayProps) {
  const [tpl, setTpl] = useState<DocTemplateData>(DEFAULT_DOC_TEMPLATE);
  const [loadedFrom, setLoadedFrom] = useState<DocTemplateSource | null>(null);
  const [saved, setSaved] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [previewOptions, setPreviewOptions] = useState<any>(null);
  const { t } = useTranslation();

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setTpl(DEFAULT_DOC_TEMPLATE);
    setLoadedFrom(null);
    setSaved(false);
    setPreviewOptions(null);
    getDocTemplate().then((r) => {
      if (cancelled || !r) return;
      setTpl(r.data);
      setLoadedFrom(r.source);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const update = (next: DocTemplateData) => {
    setTpl(next);
    setSaved(false);
  };

  const buildOptions = () => ({ ...tpl, response: content });

  const handleDownload = async (type: 'pdf' | 'word') => {
    setIsLoading(true);
    try {
      const options = buildOptions();
      if (type === 'pdf') {
        await generateCustomPDF(options);
      } else {
        await generateCustomWord(options);
      }
      onClose();
    } catch (error) {
      console.error('Download error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveAsDefault = async () => {
    await saveDocTemplate(tpl, 'own');
    setLoadedFrom('own');
    setSaved(true);
  };

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[10003] flex items-center justify-center p-4 transition-all duration-300"
        style={{
          paddingTop: 'max(1rem, env(safe-area-inset-top))',
          paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        }}
      >
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose}></div>

        <div
          className="relative max-h-[85vh] w-[1000px] max-w-full flex flex-col bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-800"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex-shrink-0 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">{t('template_title')}</h2>
              <button
                onClick={onClose}
                className="shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              >
                <X size={24} />
              </button>
            </div>
            {loadedFrom && (
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                {loadedFrom === 'team' ? t('doctpl_loaded_team') : t('doctpl_loaded_own')}
              </p>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            <DocTemplateForm value={tpl} onChange={update} />
          </div>

          <div className="flex-shrink-0 p-6 border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
            <div className="flex items-center justify-between gap-3 mb-3 min-h-[24px]">
              <button
                type="button"
                onClick={saveAsDefault}
                className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
              >
                {t('doctpl_save_default')}
              </button>
              {saved && (
                <span className="inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                  <Check size={14} /> {t('doctpl_saved')}
                </span>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                variant="outline"
                onClick={() => setPreviewOptions(buildOptions())}
                disabled={isLoading}
                className="flex-1"
              >
                {t('template_btn_preview')}
              </Button>
              <Button
                onClick={() => handleDownload('pdf')}
                disabled={isLoading}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white"
              >
                {isLoading ? t('template_status_generating') : t('template_btn_save_pdf')}
              </Button>
              <Button
                onClick={() => handleDownload('word')}
                disabled={isLoading}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
              >
                {isLoading ? t('template_status_generating') : t('template_btn_save_word')}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <TemplatePreviewOverlay
        isOpen={!!previewOptions}
        options={previewOptions || buildOptions()}
        onClose={() => setPreviewOptions(null)}
      />
    </Portal>
  );
}
