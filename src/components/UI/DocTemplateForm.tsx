import React, { useEffect, useRef, useState } from 'react';
import { Upload, Trash2 } from 'lucide-react';
import { Textarea } from './Textarea';
import { useTranslation } from '../../hooks/useTranslation';
import {
  DEFAULT_TEMPLATE_FONT_SIZE,
  MIN_TEMPLATE_FONT_SIZE,
  MAX_TEMPLATE_FONT_SIZE,
} from '../../utils/documentDownload';
import { DocTemplateData, prepareLogo } from '../../utils/docTemplate';

interface DocTemplateFormProps {
  value: DocTemplateData;
  onChange: (next: DocTemplateData) => void;
}

const clampSize = (n: number) =>
  Math.min(MAX_TEMPLATE_FONT_SIZE, Math.max(MIN_TEMPLATE_FONT_SIZE, Math.round(n * 2) / 2));

export function DocTemplateForm({ value, onChange }: DocTemplateFormProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [sizeInput, setSizeInput] = useState(String(value.fontSize));

  useEffect(() => {
    const typed = parseFloat(sizeInput.replace(',', '.'));
    if (!isFinite(typed) || clampSize(typed) !== value.fontSize) setSizeInput(String(value.fontSize));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.fontSize]);

  const set = <K extends keyof DocTemplateData>(key: K, v: DocTemplateData[K]) => onChange({ ...value, [key]: v });

  const loadLogo = async (file: File | undefined | null) => {
    if (!file) return;
    const logo = await prepareLogo(file);
    if (!logo) {
      setLogoError(true);
      return;
    }
    setLogoError(false);
    set('logo', logo);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    loadLogo(files.find((f) => f.type.startsWith('image/')) || files[0]);
  };
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    if (!isDragging) setIsDragging(true);
  };
  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
  };

  const commitSize = (raw: string) => {
    const n = parseFloat(raw.replace(',', '.'));
    const next = isFinite(n) ? clampSize(n) : DEFAULT_TEMPLATE_FONT_SIZE;
    setSizeInput(String(next));
    if (next !== value.fontSize) set('fontSize', next);
  };

  const radio = (id: DocTemplateData['template'], title: string, desc: string) => (
    <label
      key={id}
      className="flex items-start gap-3 p-3 border border-gray-200 dark:border-gray-700 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
    >
      <input
        type="radio"
        name="doc-template-layout"
        value={id}
        checked={value.template === id}
        onChange={() => set('template', id)}
        className="mt-1"
      />
      <div>
        <div className="font-medium text-gray-900 dark:text-white">{title}</div>
        <div className="text-sm text-gray-600 dark:text-gray-400">{desc}</div>
      </div>
    </label>
  );

  const field = 'w-full p-2 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white';
  const label = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">{t('template_section_layout')}</h3>
        <div className="space-y-2">
          {radio('simple', t('template_layout_simple'), t('template_layout_simple_desc'))}
          {radio('header', t('template_layout_header'), t('template_layout_header_desc'))}
          {radio('footer', t('template_layout_footer'), t('template_layout_footer_desc'))}
        </div>

        {(value.template === 'header' || value.template === 'footer') && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className={label}>{t('template_label_sender')}</label>
                <Textarea
                  value={value.senderInfo}
                  onChange={(e) => set('senderInfo', e.target.value)}
                  rows={3}
                  className={field}
                  placeholder={t('template_placeholder_address')}
                />
              </div>
              <div>
                <label className={label}>{t('template_label_recipient')}</label>
                <Textarea
                  value={value.recipientInfo}
                  onChange={(e) => set('recipientInfo', e.target.value)}
                  rows={3}
                  className={field}
                  placeholder={t('template_placeholder_address')}
                />
              </div>
            </div>

            {value.template === 'footer' && (
              <div>
                <label className={label}>{t('template_label_footer')}</label>
                <Textarea
                  value={value.footerInfo}
                  onChange={(e) => set('footerInfo', e.target.value)}
                  rows={2}
                  className={field}
                  placeholder={t('template_placeholder_footer_details')}
                />
              </div>
            )}
          </div>
        )}

        <div className="mt-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={value.showPageNumbers}
              onChange={(e) => set('showPageNumbers', e.target.checked)}
              className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 dark:focus:ring-blue-600 dark:ring-offset-gray-800 focus:ring-2 dark:bg-gray-700 dark:border-gray-600"
            />
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('template_checkbox_page_numbers')}</span>
          </label>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">{t('template_section_identity')}</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{t('template_identity_desc')}</p>

        <div
          role="button"
          tabIndex={0}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragEnter={onDragOver}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          className={`relative border-2 border-dashed rounded-lg p-6 transition-colors cursor-pointer ${
            isDragging
              ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
              : 'border-gray-300 dark:border-gray-600 hover:border-blue-500 dark:hover:border-blue-400'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png, image/jpeg"
            onChange={(e) => {
              loadLogo(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />

          {isDragging ? (
            <div className="flex flex-col items-center justify-center text-blue-600 dark:text-blue-400 pointer-events-none">
              <Upload size={32} className="mb-2" />
              <span className="text-sm font-medium">{t('template_drop_logo_active')}</span>
            </div>
          ) : !value.logo ? (
            <div className="flex flex-col items-center justify-center text-gray-500 dark:text-gray-400 pointer-events-none">
              <Upload size={32} className="mb-2" />
              <span className="text-sm text-center">{t('template_drop_logo')}</span>
              <span className="text-xs mt-1 opacity-80">PNG, JPG</span>
            </div>
          ) : (
            <div className="flex justify-center items-center pointer-events-none">
              <img src={value.logo} alt="Logo preview" className="max-h-20 object-contain" />
            </div>
          )}

          {value.logo && !isDragging && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                set('logo', null);
              }}
              title={t('template_logo_remove')}
              aria-label={t('template_logo_remove')}
              className="absolute top-2 right-2 w-8 h-8 flex items-center justify-center rounded-full bg-white/90 dark:bg-gray-800/90 text-gray-600 dark:text-gray-300 hover:text-red-600 shadow"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>

        {logoError && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{t('template_logo_invalid')}</p>}

        {value.logo && (
          <div className="mt-3">
            <label className={label}>{t('template_label_logo_position')}</label>
            <select
              value={value.position}
              onChange={(e) => set('position', e.target.value as DocTemplateData['position'])}
              className={field}
            >
              <option value="top-left">{t('template_pos_top_left')}</option>
              <option value="top-right">{t('template_pos_top_right')}</option>
              <option value="top-center">{t('template_pos_center')}</option>
            </select>
          </div>
        )}
      </div>

      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">{t('template_section_typography')}</h3>
        <select
          value={value.font}
          onChange={(e) => set('font', e.target.value as DocTemplateData['font'])}
          className={field}
        >
          <option value="helvetica">{t('template_font_helvetica')}</option>
          <option value="times">{t('template_font_times')}</option>
          <option value="courier">{t('template_font_courier')}</option>
        </select>

        <div className="mt-3">
          <label htmlFor="doc-template-font-size" className={label}>
            {t('template_label_font_size')}
          </label>
          <input
            id="doc-template-font-size"
            type="number"
            inputMode="decimal"
            min={MIN_TEMPLATE_FONT_SIZE}
            max={MAX_TEMPLATE_FONT_SIZE}
            step={0.5}
            value={sizeInput}
            onChange={(e) => {
              setSizeInput(e.target.value);
              const n = parseFloat(e.target.value.replace(',', '.'));
              if (isFinite(n) && n >= MIN_TEMPLATE_FONT_SIZE && n <= MAX_TEMPLATE_FONT_SIZE) set('fontSize', clampSize(n));
            }}
            onBlur={(e) => commitSize(e.target.value)}
            className="w-28 p-2 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white"
          />
          <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">
            {MIN_TEMPLATE_FONT_SIZE}–{MAX_TEMPLATE_FONT_SIZE} pt
          </span>
        </div>
      </div>
    </div>
  );
}
