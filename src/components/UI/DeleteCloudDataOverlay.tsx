import React, { useState } from 'react';
import { X, AlertTriangle, Trash2, Loader2 } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { Portal } from './Portal';
import { deleteAllCloudData } from '../../utils/cloudSync';

interface DeleteCloudDataOverlayProps {
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteCloudDataOverlay({ onClose, onDeleted }: DeleteCloudDataOverlayProps) {
  const { t } = useTranslation();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState('');

  const handleDelete = async () => {
    setIsDeleting(true);
    setError('');
    try {
      await deleteAllCloudData();
      onDeleted();
      onClose();
    } catch (err) {
      setError(t('cloud_delete_failed'));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Portal>
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[10010] flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-gray-100 dark:border-neutral-800"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-6">
            <div className="flex items-center justify-center mb-4">
              <div className="w-14 h-14 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                <AlertTriangle size={28} className="text-red-600 dark:text-red-400" />
              </div>
            </div>

            <h2 className="text-xl font-bold text-gray-900 dark:text-white text-center mb-3">
              {t('cloud_delete_title')}
            </h2>

            <p className="text-sm text-gray-600 dark:text-gray-400 text-center leading-relaxed mb-6">
              {t('cloud_delete_message')}
            </p>

            {error && (
              <p className="text-xs text-red-600 dark:text-red-400 text-center mb-4">{error}</p>
            )}

            <div className="flex gap-3">
              <button
                onClick={onClose}
                disabled={isDeleting}
                className="flex-1 py-3 px-4 border border-gray-200 dark:border-neutral-700 text-gray-700 dark:text-gray-300 font-medium rounded-xl hover:bg-gray-50 dark:hover:bg-neutral-800 transition-colors"
              >
                {t('cancel')}
              </button>
              <button
                onClick={handleDelete}
                disabled={isDeleting}
                className="flex-1 py-3 px-4 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                {isDeleting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Trash2 size={16} />
                )}
                {t('cloud_delete_confirm')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
}
