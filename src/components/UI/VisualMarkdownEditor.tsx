import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  Link as LinkIcon,
  Unlink,
  List,
  ListOrdered,
  Quote,
  AlignCenter,
  Undo2,
  Redo2,
  ChevronDown,
  Check,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { editorHtmlToMarkdown, markdownToEditorHtml, normalizeHref } from '../../utils/editorMarkdown';

interface VisualMarkdownEditorProps {
  initialMarkdown: string;
  onChange: (markdown: string) => void;
}

type BlockKind = 'h1' | 'h2' | 'h3' | 'p';

interface ActiveState {
  bold: boolean;
  italic: boolean;
  strike: boolean;
  code: boolean;
  link: boolean;
  ul: boolean;
  ol: boolean;
  quote: boolean;
  center: boolean;
  block: BlockKind;
}

const INITIAL_ACTIVE: ActiveState = {
  bold: false,
  italic: false,
  strike: false,
  code: false,
  link: false,
  ul: false,
  ol: false,
  quote: false,
  center: false,
  block: 'p',
};

const EDITOR_CSS = `
.xp-ve { outline: none; line-height: 1.65; font-size: 15px; color: #111827; word-break: break-word; }
.xp-ve > :first-child { margin-top: 0; }
.xp-ve h1 { font-size: 1.7em; font-weight: 800; line-height: 1.25; margin: .7em 0 .35em; }
.xp-ve h2 { font-size: 1.35em; font-weight: 800; line-height: 1.3; margin: .65em 0 .3em; }
.xp-ve h3 { font-size: 1.15em; font-weight: 700; line-height: 1.35; margin: .6em 0 .25em; }
.xp-ve h4, .xp-ve h5, .xp-ve h6 { font-size: 1em; font-weight: 700; margin: .5em 0 .2em; }
.xp-ve p { margin: .45em 0; }
.xp-ve strong, .xp-ve b { font-weight: 800; }
.xp-ve em, .xp-ve i { font-style: italic; }
.xp-ve s, .xp-ve strike, .xp-ve del { text-decoration: line-through; }
.xp-ve ul { list-style: disc; padding-left: 1.6em; margin: .45em 0; }
.xp-ve ol { list-style: decimal; padding-left: 1.6em; margin: .45em 0; }
.xp-ve ul ul { list-style: circle; }
.xp-ve li { margin: .15em 0; }
.xp-ve blockquote { border-left: 3px solid #9ca3af; padding: .1em 0 .1em .9em; margin: .6em 0; color: #4b5563; }
.xp-ve pre { background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 8px; padding: .75em .9em; margin: .6em 0; white-space: pre-wrap; overflow-x: auto; font-size: 13px; line-height: 1.5; }
.xp-ve pre, .xp-ve code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.xp-ve code { background: #eef0f3; border-radius: 4px; padding: .1em .35em; font-size: .88em; }
.xp-ve pre code { background: none; padding: 0; font-size: inherit; }
.xp-ve table { border-collapse: collapse; margin: .7em 0; width: 100%; }
.xp-ve th, .xp-ve td { border: 1px solid #d1d5db; padding: .4em .65em; vertical-align: top; min-width: 3em; }
.xp-ve th { background: #f3f4f6; font-weight: 800; text-align: left; }
.xp-ve a { color: #2563eb; text-decoration: underline; }
.xp-ve hr { border: 0; border-top: 1px solid #d1d5db; margin: 1em 0; }
.xp-ve .xp-thought { margin: .6em 0; padding: .35em .7em; font-size: 12px; border-radius: 8px; border: 1px dashed #9ca3af; color: #6b7280; background: #f9fafb; user-select: none; }
.dark .xp-ve { color: #f3f4f6; }
.dark .xp-ve blockquote { border-left-color: #6b7280; color: #d1d5db; }
.dark .xp-ve pre { background: #1f2937; border-color: #374151; }
.dark .xp-ve code { background: #374151; }
.dark .xp-ve pre code { background: none; }
.dark .xp-ve th, .dark .xp-ve td { border-color: #4b5563; }
.dark .xp-ve th { background: #374151; }
.dark .xp-ve a { color: #60a5fa; }
.dark .xp-ve hr { border-top-color: #4b5563; }
.dark .xp-ve .xp-thought { background: #111827; border-color: #4b5563; color: #9ca3af; }
`;

function exec(cmd: string, value?: string): boolean {
  try {
    return document.execCommand(cmd, false, value);
  } catch {
    return false;
  }
}

function query(cmd: string): boolean {
  try {
    return document.queryCommandState(cmd);
  } catch {
    return false;
  }
}

const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const keepSelection = (e: React.MouseEvent) => e.preventDefault();

const toolClass = (on: boolean) =>
  `w-8 h-8 flex items-center justify-center rounded-md transition-colors ${
    on
      ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300'
      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
  }`;

function Tool({
  label,
  on,
  onClick,
  children,
}: {
  label: string;
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      onMouseDown={keepSelection}
      onClick={onClick}
      className={toolClass(on)}
    >
      {children}
    </button>
  );
}

export function VisualMarkdownEditor({ initialMarkdown, onChange }: VisualMarkdownEditorProps) {
  const { t } = useTranslation();
  const editorRef = useRef<HTMLDivElement>(null);
  const thoughtsRef = useRef<string[]>([]);
  const savedRange = useRef<Range | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [active, setActive] = useState<ActiveState>(INITIAL_ACTIVE);
  const [menuOpen, setMenuOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState(false);

  useLayoutEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    thoughtsRef.current = [];
    el.innerHTML = markdownToEditorHtml(initialMarkdown, thoughtsRef.current, t('fmt_thought_chip'));
    exec('defaultParagraphSeparator', 'p');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const thoughtLabel = t('fmt_thought_chip');
  useEffect(() => {
    editorRef.current?.querySelectorAll('.xp-thought').forEach((el) => (el.textContent = thoughtLabel));
  }, [thoughtLabel]);

  const emit = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    onChangeRef.current(editorHtmlToMarkdown(el, thoughtsRef.current));
  }, []);

  const inEditor = (node: Node | null): boolean => !!node && !!editorRef.current && editorRef.current.contains(node);

  const closest = (node: Node | null, selector: string): HTMLElement | null => {
    let n: Node | null = node;
    while (n && n !== editorRef.current) {
      if (n.nodeType === 1 && (n as HTMLElement).matches(selector)) return n as HTMLElement;
      n = n.parentNode;
    }
    return null;
  };

  const refreshState = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !inEditor(sel.anchorNode)) return;
    savedRange.current = sel.getRangeAt(0).cloneRange();
    const a = sel.anchorNode;
    const headingEl = closest(a, 'h1,h2,h3');
    const block: BlockKind = headingEl ? (headingEl.tagName.toLowerCase() as BlockKind) : 'p';
    const blockEl = closest(a, 'p,div,h1,h2,h3,h4,h5,h6,li');
    const centered =
      !!blockEl && (blockEl.style?.textAlign === 'center' || blockEl.getAttribute('align') === 'center');
    setActive({
      bold: query('bold'),
      italic: query('italic'),
      strike: query('strikeThrough'),
      code: !!closest(a, 'code'),
      link: !!closest(a, 'a'),
      ul: !!closest(a, 'ul'),
      ol: !!closest(a, 'ol'),
      quote: !!closest(a, 'blockquote'),
      center: centered,
      block,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.addEventListener('selectionchange', refreshState);
    return () => document.removeEventListener('selectionchange', refreshState);
  }, [refreshState]);

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const r = savedRange.current;
    if (r && inEditor(r.commonAncestorContainer)) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
  };

  const run = (fn: () => void) => {
    restoreSelection();
    fn();
    emit();
    refreshState();
  };

  const setBlock = (kind: BlockKind) => {
    setMenuOpen(false);
    run(() => {
      exec('formatBlock', `<${kind}>`);
    });
  };

  const toggleCode = () =>
    run(() => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      const codeEl = closest(sel.anchorNode, 'code');
      if (codeEl && !closest(codeEl, 'pre')) {
        const range = document.createRange();
        range.selectNode(codeEl);
        sel.removeAllRanges();
        sel.addRange(range);
        exec('insertHTML', escHtml(codeEl.textContent || ''));
        return;
      }
      if (sel.isCollapsed) return;
      exec('insertHTML', `<code>${escHtml(sel.toString())}</code>`);
    });

  const toggleQuote = () =>
    run(() => {
      if (active.quote) exec('outdent');
      else exec('formatBlock', '<blockquote>');
    });

  const toggleCenter = () =>
    run(() => {
      exec(active.center ? 'justifyLeft' : 'justifyCenter');
    });

  const openLink = () => {
    restoreSelection();
    const sel = window.getSelection();
    const a = sel ? closest(sel.anchorNode, 'a') : null;
    setLinkUrl(a?.getAttribute('href') || '');
    setLinkError(false);
    setLinkOpen(true);
  };

  const applyLink = () => {
    const href = normalizeHref(linkUrl);
    if (!href) {
      setLinkError(true);
      return;
    }
    setLinkOpen(false);
    run(() => {
      const sel = window.getSelection();
      if (sel && sel.isCollapsed && !closest(sel.anchorNode, 'a')) {
        exec('insertHTML', `<a href="${href.replace(/"/g, '&quot;')}">${escHtml(linkUrl.trim())}</a>`);
      } else {
        exec('createLink', href);
      }
    });
  };

  const removeLink = () => {
    setLinkOpen(false);
    run(() => {
      exec('unlink');
    });
  };

  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    if (text) {
      exec('insertText', text);
      emit();
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const text = e.dataTransfer.getData('text/plain');
    if (text) {
      exec('insertText', text);
      emit();
    }
  };

  const blockLabel: Record<BlockKind, string> = {
    h1: t('fmt_style_title'),
    h2: t('fmt_style_heading'),
    h3: t('fmt_style_subheading'),
    p: t('fmt_style_text'),
  };

  const keep = (e: React.MouseEvent) => e.preventDefault();
  const sep = <div className="w-px h-5 mx-1 bg-gray-300 dark:bg-gray-600 flex-shrink-0" />;

  return (
    <div className="flex flex-col min-h-0">
      <style>{EDITOR_CSS}</style>

      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 mb-3 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
        <div className="relative">
          <button
            type="button"
            onMouseDown={keep}
            onClick={() => setMenuOpen((o) => !o)}
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            className="h-8 min-w-[130px] flex items-center justify-between gap-2 px-2 rounded-md text-sm text-gray-800 dark:text-gray-100 hover:bg-gray-200 dark:hover:bg-gray-700"
          >
            <span className="truncate">{blockLabel[active.block]}</span>
            <ChevronDown size={14} />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onMouseDown={keep} onClick={() => setMenuOpen(false)} />
              <div
                role="listbox"
                className="absolute left-0 top-full mt-1 z-20 w-max min-w-[15rem] max-w-[calc(100vw-3rem)] py-2 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800"
              >
                {(
                  [
                    ['h1', 'text-xl font-extrabold'],
                    ['h2', 'text-lg font-extrabold'],
                    ['h3', 'text-base font-bold'],
                    ['p', 'text-base'],
                  ] as [BlockKind, string][]
                ).map(([k, cls]) => (
                  <button
                    key={k}
                    type="button"
                    role="option"
                    aria-selected={active.block === k}
                    onMouseDown={keep}
                    onClick={() => setBlock(k)}
                    className="w-full flex items-center gap-2 pl-3 pr-5 py-1.5 text-left text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700"
                  >
                    <span className="w-4 flex-shrink-0">{active.block === k && <Check size={14} />}</span>
                    <span className={`${cls} whitespace-nowrap leading-tight`}>{blockLabel[k]}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {sep}
        <Tool label={t('fmt_bold')} on={active.bold} onClick={() => run(() => exec('bold'))}>
          <Bold size={16} />
        </Tool>
        <Tool label={t('fmt_italic')} on={active.italic} onClick={() => run(() => exec('italic'))}>
          <Italic size={16} />
        </Tool>
        <Tool label={t('fmt_strike')} on={active.strike} onClick={() => run(() => exec('strikeThrough'))}>
          <Strikethrough size={16} />
        </Tool>
        <Tool label={t('fmt_code')} on={active.code} onClick={toggleCode}>
          <Code size={16} />
        </Tool>
        <Tool label={t('fmt_link')} on={active.link || linkOpen} onClick={openLink}>
          <LinkIcon size={16} />
        </Tool>
        {sep}
        <Tool label={t('fmt_bullets')} on={active.ul} onClick={() => run(() => exec('insertUnorderedList'))}>
          <List size={16} />
        </Tool>
        <Tool label={t('fmt_numbers')} on={active.ol} onClick={() => run(() => exec('insertOrderedList'))}>
          <ListOrdered size={16} />
        </Tool>
        <Tool label={t('fmt_quote')} on={active.quote} onClick={toggleQuote}>
          <Quote size={16} />
        </Tool>
        <Tool label={t('fmt_center')} on={active.center} onClick={toggleCenter}>
          <AlignCenter size={16} />
        </Tool>
        {sep}
        <Tool label={t('fmt_undo')} on={false} onClick={() => run(() => exec('undo'))}>
          <Undo2 size={16} />
        </Tool>
        <Tool label={t('fmt_redo')} on={false} onClick={() => run(() => exec('redo'))}>
          <Redo2 size={16} />
        </Tool>
      </div>

      {linkOpen && (
        <div className="flex items-center gap-2 mb-3">
          <input
            autoFocus
            type="url"
            inputMode="url"
            value={linkUrl}
            onChange={(e) => {
              setLinkUrl(e.target.value);
              setLinkError(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              } else if (e.key === 'Escape') {
                setLinkOpen(false);
                restoreSelection();
              }
            }}
            placeholder={t('fmt_link_placeholder')}
            className={`flex-1 min-w-0 px-3 py-1.5 text-sm rounded-lg border bg-white dark:bg-gray-800 text-gray-900 dark:text-white ${
              linkError ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'
            }`}
          />
          <button
            type="button"
            onClick={applyLink}
            className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
          >
            {t('fmt_link_apply')}
          </button>
          {active.link && (
            <button
              type="button"
              onClick={removeLink}
              title={t('fmt_link_remove')}
              aria-label={t('fmt_link_remove')}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
            >
              <Unlink size={16} />
            </button>
          )}
        </div>
      )}

      <div
        className="overflow-y-auto rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 p-4 min-h-[340px] max-h-[52vh] cursor-text"
        onClick={(e) => {
          if (e.target === e.currentTarget) editorRef.current?.focus();
        }}
      >
        <div
          ref={editorRef}
          className="xp-ve"
          contentEditable
          suppressContentEditableWarning
          spellCheck
          role="textbox"
          aria-multiline="true"
          onInput={emit}
          onPaste={onPaste}
          onDrop={onDrop}
          onBlur={refreshState}
        />
      </div>
    </div>
  );
}
