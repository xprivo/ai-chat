import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { Portal } from '../UI/Portal';
import { useTranslation } from '../../hooks/useTranslation';
import { StorageFile, getFileBlob, createObjectUrl, revokeObjectUrl } from '../../utils/userStorage';
import { getSharedFileBlob } from '../../utils/sharedStorage';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface FilePreviewOverlayProps {
  file: StorageFile;
  onClose: () => void;
  blobSource?: 'private' | 'shared';
}

function isWordFile(mimeType: string, name: string): boolean {
  const lower = name.toLowerCase();
  return mimeType.includes('wordprocessingml') || mimeType === 'application/msword' ||
    lower.endsWith('.docx') || lower.endsWith('.doc');
}

function isExcelFile(mimeType: string, name: string): boolean {
  const lower = name.toLowerCase();
  return mimeType.includes('spreadsheetml') || mimeType === 'application/vnd.ms-excel' ||
    lower.endsWith('.xlsx') || lower.endsWith('.xls');
}

function isTextFile(mimeType: string, name: string): boolean {
  const lower = name.toLowerCase();
  return mimeType.startsWith('text/') || mimeType === 'application/json' ||
    lower.endsWith('.txt') || lower.endsWith('.csv') || lower.endsWith('.json') || lower.endsWith('.md');
}

export function FilePreviewOverlay({ file, onClose, blobSource = 'private' }: FilePreviewOverlayProps) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [pdfPages, setPdfPages] = useState<string[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(1);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastPinchDist = useRef<number | null>(null);

  const handleZoomIn = useCallback(() => {
    setZoomLevel(prev => Math.min(prev + 0.25, 3));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomLevel(prev => Math.max(prev - 0.25, 0.5));
  }, []);

  const handleZoomReset = useCallback(() => {
    setZoomLevel(1);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || pdfPages.length === 0) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault(); 
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        lastPinchDist.current = Math.hypot(dx, dy);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && lastPinchDist.current !== null) {
        e.preventDefault(); 
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const delta = (dist - lastPinchDist.current) / 200; 
        lastPinchDist.current = dist;
        setZoomLevel(prev => Math.min(Math.max(prev + delta, 0.5), 3));
      }
    };

    const handleTouchEnd = () => {
      lastPinchDist.current = null;
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd);

    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
    };
  }, [pdfPages.length]);

  useEffect(() => {
    setZoomLevel(1); 
    loadPreview();
    return () => {
      if (imageUrl) revokeObjectUrl(imageUrl);
    };
  }, [file.id]);

  const loadPreview = async () => {
    setLoading(true);
    const buffer = blobSource === 'shared' ? await getSharedFileBlob(file.id) : await getFileBlob(file.id);
    if (!buffer) {
      setLoading(false);
      return;
    }

    if (file.type === 'image') {
      const url = createObjectUrl(buffer, file.mimeType);
      setImageUrl(url);
      setLoading(false);
    } else if (file.mimeType === 'application/pdf') {
      await loadPdf(buffer);
    } else if (isWordFile(file.mimeType, file.name)) {
      await loadWord(buffer);
    } else if (isExcelFile(file.mimeType, file.name)) {
      await loadExcel(buffer);
    } else if (isTextFile(file.mimeType, file.name)) {
      const decoder = new TextDecoder();
      setTextContent(decoder.decode(buffer));
      setLoading(false);
    } else {
     setTextContent(t('fileprev_not_available'));
      setLoading(false);
    }
  };

  const loadPdf = async (buffer: ArrayBuffer) => {
    try {
      const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
      setTotalPages(pdf.numPages);

      const pages: string[] = [];
      const devicePixelRatio = window.devicePixelRatio || 1;
      const maxWidth = Math.min(window.innerWidth - 80, 800);

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1 });
        const scale = (maxWidth / viewport.width) * devicePixelRatio;
        const scaledViewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = scaledViewport.width;
        canvas.height = scaledViewport.height;
        const ctx = canvas.getContext('2d')!;

        await page.render({ canvasContext: ctx, viewport: scaledViewport }).promise;
        pages.push(canvas.toDataURL('image/png'));
      }

      setPdfPages(pages);
      setLoading(false);
    } catch {
      setTextContent(t('fileprev_pdf_error'));
      setLoading(false);
    }
  };

  const loadWord = async (buffer: ArrayBuffer) => {
    try {
      const mammoth = await import('mammoth');
      const result = await mammoth.default.convertToHtml({ arrayBuffer: buffer });
      if (result.value && result.value.trim()) {
        setTextContent(result.value);
      } else {
        const textResult = await mammoth.default.extractRawText({ arrayBuffer: buffer });
        setTextContent(textResult.value || t('fileprev_doc_empty'));
      }
    } catch {
      setTextContent(t('fileprev_word_error'));
    }
    setLoading(false);
  };

  const loadExcel = async (buffer: ArrayBuffer) => {
    try {
      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.default.Workbook();
      await workbook.xlsx.load(buffer);

      let extractedText = '';
      workbook.worksheets.forEach((worksheet, index) => {
        let sheetText = '';
        worksheet.eachRow((row) => {
          const rowValues = row.values as any[];
          const cells = rowValues.slice(1).map(cell => {
            if (cell === null || cell === undefined) return '';
            if (typeof cell === 'object' && 'text' in cell) return cell.text;
            return String(cell);
          });
          sheetText += cells.join('\t') + '\n';
        });
        if (sheetText.trim()) {
          extractedText += `--- ${worksheet.name} ---\n${sheetText}\n`;
        }
      });

     setTextContent(extractedText.trim() || t('fileprev_sheet_empty'));
    } catch {
      setTextContent(t('fileprev_excel_error'));
    }
    setLoading(false);
  };

  const isHtmlContent = textContent && textContent.startsWith('<');

  return (
    <Portal>
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[10020] flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl max-w-4xl h-[90vh] overflow-hidden border border-gray-100 dark:border-neutral-800 flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-neutral-800 flex-shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">{file.name}</h3>
              {totalPages > 0 && (
                <span className="text-xs text-gray-500 dark:text-gray-400 flex-shrink-0">
                 ({totalPages} {totalPages === 1 ? t('fileprev_page') : t('fileprev_pages')})
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              {pdfPages.length > 0 && (
                <>
                  <button
                    onClick={handleZoomOut}
                    disabled={zoomLevel <= 0.5}
                    className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                    title="Zoom out"
                  >
                    <ZoomOut size={18} />
                  </button>
                  <button
                    onClick={handleZoomReset}
                    className="px-2 py-1 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded-lg transition-colors min-w-[3rem] text-center"
                    title="Reset zoom"
                  >
                    {Math.round(zoomLevel * 100)}%
                  </button>
                  <button
                    onClick={handleZoomIn}
                    disabled={zoomLevel >= 3}
                    className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                    title="Zoom in"
                  >
                    <ZoomIn size={18} />
                  </button>
                </>
              )}
              <button
                onClick={onClose}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          <div 
            ref={containerRef} 
            className="flex-1 overflow-auto p-4 relative"
            style={{ touchAction: 'pan-x pan-y' }}
          >
            {loading ? (
              <div className="flex flex-col items-center justify-center h-full">
                <Loader2 size={32} className="text-blue-600 dark:text-blue-400 animate-spin mb-3" />
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('fileprev_loading')}</p>
              </div>
            ) : imageUrl ? (
              <div className="w-full h-full flex justify-center items-center">
                <img
                  src={imageUrl}
                  alt={file.name}
                  className="max-w-full max-h-full object-contain rounded-lg"
                />
              </div>
            ) : pdfPages.length > 0 ? (
              <div
                className="flex flex-col gap-4 transition-[width,min-width] duration-200 ease-out"
                style={{
                  width: `${zoomLevel * 100}%`,
                  minWidth: `${zoomLevel * 100}%`,
                  margin: zoomLevel > 1 ? '0' : '0 auto' 
                }}
              >
                {pdfPages.map((pageUrl, i) => (
                  <img
                    key={i}
                    src={pageUrl}
                    alt={`Page ${i + 1}`}
                    className="w-full h-auto block rounded-lg shadow-sm border border-gray-200 dark:border-neutral-700"
                    style={{ maxWidth: 'none' }}
                    draggable={false}
                  />
                ))}
              </div>
            ) : textContent !== null && isHtmlContent ? (
              <div
                className="w-full prose prose-sm dark:prose-invert max-w-none bg-gray-50 dark:bg-neutral-800 p-5 rounded-xl"
                dangerouslySetInnerHTML={{ __html: textContent }}
              />
            ) : textContent !== null ? (
              <pre className="w-full text-sm text-gray-800 dark:text-gray-200 bg-gray-50 dark:bg-neutral-800 p-4 rounded-xl whitespace-pre-wrap font-mono leading-relaxed">
                {textContent}
              </pre>
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400 py-8 text-center h-full flex items-center justify-center">{t('fileprev_unable_to_preview')}</p>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}