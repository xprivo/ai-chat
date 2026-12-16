import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Portal } from './Portal';
import { Button } from './Button';
import { useTranslation } from '../../hooks/useTranslation';
import { renderCustomPdfPreview } from '../../utils/documentDownload';

type TemplateOptions = Parameters<typeof renderCustomPdfPreview>[0];

interface TemplatePreviewOverlayProps {
  isOpen: boolean;
  options: TemplateOptions;
  onClose: () => void;
}

export function TemplatePreviewOverlay({ isOpen, options, onClose }: TemplatePreviewOverlayProps) {
  const { t } = useTranslation();
  const [pages, setPages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setPages([]);
    setFailed(false);
    setLoading(true);

    (async () => {
      try {
        const bytes = await renderCustomPdfPreview(options);
        const pdfjsLib: any = await import('pdfjs-dist');
        const worker: any = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
        pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
        const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssWidth = Math.min(window.innerWidth - 48, 720);
        const out: string[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (cssWidth / base.width) * dpr });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const ctx = canvas.getContext('2d')!;
          await page.render({ canvasContext: ctx, viewport }).promise;
          out.push(canvas.toDataURL('image/png'));
          if (cancelled) return;
        }
        if (!cancelled) setPages(out);
      } catch (e) {
        console.error('Template preview failed', e);
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[10004] flex items-center justify-center p-4"
        style={{
          paddingTop: 'max(1rem, env(safe-area-inset-top))',
          paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        }}
      >
        <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
        <div
          className="relative w-[820px] max-w-full max-h-[92vh] flex flex-col bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-800"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex-shrink-0 flex items-center justify-between gap-3 p-4 border-b border-gray-200 dark:border-gray-800">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">{t('template_preview_title')}</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t('template_preview_note')}</p>
            </div>
            <button
              onClick={onClose}
              aria-label={t('template_preview_close')}
              className="shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
            >
              <X size={24} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto bg-gray-200 dark:bg-gray-950 p-4 sm:p-6">
            {loading && (
              <div className="py-24 text-center text-sm text-gray-600 dark:text-gray-400">
                {t('template_preview_loading')}
              </div>
            )}
            {failed && (
              <div className="py-24 text-center text-sm text-red-600 dark:text-red-400">
                {t('template_preview_error')}
              </div>
            )}
            <div className="flex flex-col items-center gap-5">
              {pages.map((src, i) => (
                <img
                  key={i}
                  src={src}
                  alt={`${i + 1} / ${pages.length}`}
                  className="w-full max-w-[720px] bg-white shadow-lg"
                  draggable={false}
                />
              ))}
            </div>
          </div>

          <div className="flex-shrink-0 p-4 border-t border-gray-200 dark:border-gray-800 flex justify-end">
            <Button variant="outline" onClick={onClose}>
              {t('template_preview_close')}
            </Button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
