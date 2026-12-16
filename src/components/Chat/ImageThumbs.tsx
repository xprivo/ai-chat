import React, { useEffect, useState } from 'react';
import { ImageReference } from '../../types';
import { AtSign } from 'lucide-react';
import { Modal } from '../UI/Modal';
import { Button } from '../UI/Button';
import { useTranslation } from '../../hooks/useTranslation';
import { IMAGE_SCAN_SECONDS } from '../../translations/searchStatusPhrases';

export function MessageImageThumbs({ images }: { images: ImageReference[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<ImageReference | null>(null);
  if (!images.length) return null;
  return (
    <>
      <div className="flex flex-wrap gap-2 justify-start mb-2">
        {images.map((img) => (
          <button
            key={img.id || img.name}
            type="button"
            onClick={() => setOpen(img)}
            title={img.name}
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border border-gray-300 dark:border-gray-600 bg-white dark:bg-[#212121] shadow-sm hover:shadow-md hover:scale-[1.03] active:scale-100 transition flex-shrink-0"
          >
            <img src={img.content} alt={img.name} className="w-full h-full object-cover" />
          </button>
        ))}
      </div>
      <Modal isOpen={!!open} onClose={() => setOpen(null)} title={open?.name || ''}>
        <div className="p-4 sm:p-6 flex justify-center">
          <img src={open?.content} alt={open?.name} className="max-w-full max-h-96 rounded-lg" />
        </div>
        {open && /^\w+$/.test(open.name) && (
          <div className="px-4 pb-4 sm:px-6 sm:pb-6 flex justify-center">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                (window as any).addMentionToInput?.(open.name);
                setOpen(null);
              }}
              className="flex items-center justify-center gap-2"
            >
              <AtSign size={14} />
              <span>{t('mentionImage')}</span>
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}

export function ScanImageThumbs({ images, scan = true, className = 'mb-2' }: { images: ImageReference[]; scan?: boolean; className?: string }) {
  const [scanning, setScanning] = useState(scan);
  const hadScan = React.useRef(scan);
  if (scan) hadScan.current = true;
  useEffect(() => {
    if (!scan) { setScanning(false); return; }
    setScanning(true);
    const id = setTimeout(() => setScanning(false), IMAGE_SCAN_SECONDS * 1000);
    return () => clearTimeout(id);
  }, [scan]);
  if (!images.length) return null;
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {images.slice(0, 4).map((img) => (
        <div key={img.id || img.name} className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-lg overflow-hidden border border-gray-300 dark:border-gray-600 flex-shrink-0">
          <img src={img.content} alt="" className="w-full h-full object-cover" />
          {hadScan.current && <div className={`img-scan-layer ${scanning ? '' : 'img-scan-off'}`} />}
        </div>
      ))}
    </div>
  );
}
