import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';
import { Capacitor } from '@capacitor/core';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { Bot, Pencil as Edit2, RotateCcw, AlertCircle, Copy, Check, Info, Split, File as FileEdit, Download, Mic, X, Leaf, ChevronDown, ChevronUp } from 'lucide-react';
import { Message, ImageReference, FileReference, AudioReference } from '../../types';
import { FileChip } from './FileChip';
import { ImageChip } from './ImageChip';
import { MessageImageThumbs } from './ImageThumbs';
import { MessageFileChips, DocsUsedChips } from './FileChips';
import { DOC_CONTEXT_ENABLED } from '../../utils/docContext';
import { Button } from '../UI/Button';
import { useCo2Stats } from '../../hooks/useCo2Stats';
import { useSmallModelInfo } from '../../hooks/useSmallModelInfo';
import { useTranslation } from '../../hooks/useTranslation';
import { useReadingScale } from '../../hooks/useLocalStorage';
import { EditResponseOverlay } from '../UI/EditResponseOverlay';
import { CustomTemplateOverlay } from '../UI/CustomTemplateOverlay';
import { downloadFile } from '../../utils/documentDownload';
import { stripThought, expandBlankLines } from '../../utils/docExport/markdownBlocks';
import { SETUP_CONFIG } from '../../config/setup';
import { ThinkingBlock } from './ThinkingBlock';;
import { CitationChip } from './CitationChip';
import { SourcesBar } from './CitationChip';
import { DeepResearchTimeline } from './MessageList';

interface MessageBubbleProps {
  message: Message;
  availableImages: Record<string, ImageReference>;
  availableFiles?: Record<string, FileReference>;
  onEdit: (messageId: string, newContent: string, audio?: AudioReference | null) => void;
  onRetry: (messageId: string) => void;
  onSplit?: (messageId: string) => void;
  isStreaming?: boolean;
  isEditAudioSupported?: boolean;
  hasProKey?: boolean;
}

const LATEX_CMD = /\\(?:sum|prod|int|oint|iint|iiint|lim|sup|inf|frac|tfrac|dfrac|sqrt|infty|alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|varpi|rho|varrho|sigma|varsigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|forall|exists|nexists|nabla|partial|cdot|times|div|pm|mp|leq|geq|neq|approx|equiv|sim|simeq|cong|propto|subset|supset|subseteq|supseteq|in|notin|cup|cap|wedge|vee|neg|rightarrow|leftarrow|Rightarrow|Leftarrow|leftrightarrow|Leftrightarrow|to|gets|mapsto|ldots|cdots|vdots|ddots|hat|bar|vec|dot|tilde|widehat|widetilde|overline|underline|overbrace|underbrace|mathbb|mathbf|mathrm|mathit|mathcal|text|binom|pmatrix|bmatrix|vmatrix|matrix|begin|end|left|right|langle|rangle|lceil|rceil|lfloor|rfloor|ln|log|exp|sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|max|min|gcd|det|ker|dim|deg|mod|bmod|pmod)\b/;

type Segment = { type: 'code' | 'display' | 'inline' | 'text'; content: string };

function tokenize(input: string): Segment[] {
  const segments: Segment[] = [];
  let i = 0;
  let textStart = 0;

  const flushText = (end: number) => {
    if (end > textStart) segments.push({ type: 'text', content: input.slice(textStart, end) });
  };

  while (i < input.length) {
    if (input[i] === '`' && input[i + 1] === '`' && input[i + 2] === '`') {
      flushText(i);
      const closeIdx = input.indexOf('```', i + 3);
      if (closeIdx !== -1) {
        const end = closeIdx + 3;
        segments.push({ type: 'code', content: input.slice(i, end) });
        i = end;
        textStart = i;
      } else {
        i++;
      }
      continue;
    }

    if (input[i] === '`') {
      flushText(i);
      const closeIdx = input.indexOf('`', i + 1);
      if (closeIdx !== -1) {
        const end = closeIdx + 1;
        segments.push({ type: 'code', content: input.slice(i, end) });
        i = end;
        textStart = i;
      } else {
        i++;
      }
      continue;
    }

    if (input[i] === '$' && input[i + 1] === '$') {
      flushText(i);
      i += 2;
      const start = i;
      let found = false;
      while (i < input.length - 1) {
        if (input[i] === '$' && input[i + 1] === '$') {
          const mathContent = input.slice(start, i).trim();
          segments.push({ type: 'display', content: mathContent });
          i += 2;
          textStart = i;
          found = true;
          break;
        }
        i++;
      }
      if (!found) {
        const mathContent = input.slice(start).trim();
        segments.push({ type: 'display', content: mathContent });
        i = input.length;
        textStart = i;
      }
      continue;
    }

    if (input[i] === '$') {
      const j = i + 1;
      let closeJ = -1;
      let k = j;
      while (k < input.length) {
        if (input[k] === '\n') break;
        if (input[k] === '$' && input[k - 1] !== '\\') { closeJ = k; break; }
        k++;
      }
      if (closeJ !== -1 && closeJ > j) {
        const mathContent = input.slice(j, closeJ).trim();
        const looksLikeMath = mathContent.length > 0 && (
          LATEX_CMD.test(mathContent) ||
          /[_^{}\\]/.test(mathContent) ||
          /[A-Za-z][0-9]/.test(mathContent)
        );
        if (looksLikeMath) {
          flushText(i);
          segments.push({ type: 'inline', content: mathContent });
          i = closeJ + 1;
          textStart = i;
          continue;
        }
      }
      i++;
      continue;
    }

    if (input[i] === '\\' && input.slice(i, i + 7) === '\\begin{') {
      const envMatch = input.slice(i).match(/^\\begin\{([^}]+)\}/);
      if (envMatch) {
        const env = envMatch[1];
        const closeTag = `\\end{${env}}`;
        const closeIdx = input.indexOf(closeTag, i + envMatch[0].length);
        if (closeIdx !== -1) {
          flushText(i);
          const envContent = input.slice(i, closeIdx + closeTag.length);
          segments.push({ type: 'display', content: envContent });
          i = closeIdx + closeTag.length;
          textStart = i;
          continue;
        }
      }
    }

    i++;
  }

  flushText(input.length);
  return segments;
}

function unescapeDisplayBackslashes(s: string): string {
  return s.replace(/\\\\([a-zA-Z({[\^_])/g, '\\$1');
}

function normalizeDelimitersInText(text: string): string {
  let result = text;
  result = result.replace(/\\\\\[\s*([\s\S]*?)\s*\\\\\]/g, (_, inner) =>
    `\n$$\n${unescapeDisplayBackslashes(inner.trim())}\n$$\n`
  );
  result = result.replace(/\\\[\s*([\s\S]*?)\s*\\\]/g, (_, inner) =>
    `\n$$\n${inner.trim()}\n$$\n`
  );
  result = result.replace(/\\\\\(\s*([\s\S]*?)\s*\\\\\)/g, (_, inner) =>
    `$${unescapeDisplayBackslashes(inner.trim())}$`
  );
  result = result.replace(/\\\(\s*([\s\S]*?)\s*\\\)/g, (_, inner) =>
    `$${inner.trim()}$`
  );
  return result;
}

function processPlainSegment(text: string): string {
  return text.replace(/^(.+)$/gm, (line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (!LATEX_CMD.test(trimmed)) return line;
    if (/^\$\$[\s\S]*\$\$$/.test(trimmed)) return line;
    if (/^\$[^$].*[^$]\$$/.test(trimmed)) return line;

    const outsideInline = trimmed.replace(/\$[^$\n]+\$/g, '');
    const hasNonMathWords = /[A-Za-zÀ-ÖØ-öø-ÿ]{4,}/.test(
      outsideInline.replace(LATEX_CMD, '').replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, ' ').trim()
    );

    if (hasNonMathWords) {
      return line.replace(
        /(?<!\$)((?:[A-Za-z][A-Za-z0-9]*|[0-9]+)(?:[_^]\{[^}]*\}|[_^][A-Za-z0-9])+(?:\s*[+\-*/=]\s*(?:[A-Za-z0-9][A-Za-z0-9_^{}]*))*)(?!\$)/g,
        (expr) => `$${expr.trim()}$`
      );
    }

    const mathContent = trimmed
      .replace(/^\$\$\s*/, '').replace(/\s*\$\$$/, '')
      .replace(/\$([^$]+)\$/g, '$1')
      .replace(/^\$/, '').replace(/\$$/, '')
      .trim();
    return `$$${mathContent}$$`;
  });
}

function normalizeMathDelimiters(text: string): string {

  const escaped = text.replace(/\\\$/g, '\x00DOLLAR\x00');

  const preNorm = normalizeDelimitersInText(escaped);

  const tokens = tokenize(preNorm);
  const parts: string[] = [];

  for (const tok of tokens) {
    if (tok.type === 'code') {
      parts.push(tok.content);
    } else if (tok.type === 'display') {
      parts.push(`\n$$\n${tok.content}\n$$\n`);
    } else if (tok.type === 'inline') {
      parts.push(`$${tok.content}$`);
    } else {
      parts.push(processPlainSegment(tok.content));
    }
  }

  return parts.join('').replace(/\x00DOLLAR\x00/g, '\\$');
}

function preprocessMath(content: string): string {
  return normalizeMathDelimiters(content);
}

function parseThinkingContent(content: string, isStreaming: boolean): { thinking: string | null; mainContent: string } {
  if (!content.startsWith('<thought>')) {
    return { thinking: null, mainContent: content };
  }

  const endTagIndex = content.indexOf('</thought>');

  if (endTagIndex !== -1) {
    const thinking = content.slice(9, endTagIndex).trim();
    const mainContent = content.slice(endTagIndex + 10).trim();
    return { thinking, mainContent };
  }

  if (isStreaming) {
    const thinking = content.slice(9).trim();
    return { thinking, mainContent: '' };
  }

  return { thinking: null, mainContent: content };
}

const CodeBlock = ({ node, inline, className, children, messageRole, ...props }: any) => {
  const { t } = useTranslation();
  const [isCopied, setIsCopied] = useState(false);

  if (inline) {
    return (
      <code className={`px-1.5 py-0.5 rounded text-sm min-[500px]:text-base font-mono break-words hyphens-auto ${
        messageRole === 'user' ? 'bg-gray-700 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
      }`}>{children}</code>
    );
  }

  const handleCopy = () => {
    try {
      let textToCopy = '';

      if (node && node.children && node.children.length > 0 && node.children[0].value) {
        textToCopy = node.children[0].value;
      } 
      else if (Array.isArray(children)) {
        textToCopy = children.join('');
      } 
      else if (typeof children === 'string') {
        textToCopy = children;
      }

      navigator.clipboard.writeText(textToCopy.replace(/\n$/, ''));
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  return (
    <div className="relative my-4 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 pt-10">
      <div className="absolute right-2 top-2 z-20">
        <button
  onClick={handleCopy}
  type="button"
  className="exclude-from-copy flex items-center gap-1.5 px-2 py-1 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-md text-xs shadow-sm border border-gray-300 dark:border-gray-600 cursor-pointer pointer-events-auto"
>
  {isCopied ? <Check size={14} /> : <Copy size={14} />}
  <span className="hidden sm:inline">{isCopied ? t('copied') : t('copy')}</span>
</button>
      </div>
      <div className="overflow-x-auto rounded-b-lg">
        <pre className="p-4 pt-1 m-0 text-sm text-gray-900 dark:text-gray-100 whitespace-pre">
          <code className={`font-mono ${className || ''}`} {...props}>
            {children}
          </code>
        </pre>
      </div>
    </div>
  );
};

const EMPTY_CITATION_SOURCES: any[] = [];

export function MessageBubble({ message, availableImages, availableFiles, onEdit, onRetry, onSplit, isStreaming = false, isEditAudioSupported = false, hasProKey = false }: MessageBubbleProps) {
  const { t } = useTranslation();
  const { readingScale } = useReadingScale();
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [isCopied, setIsCopied] = useState(false);
  const [showEditResponseOverlay, setShowEditResponseOverlay] = useState(false);
  const [showCo2Info, setShowCo2Info] = useState(false);
  const [showSmallModelInfo, setShowSmallModelInfo] = useState(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [showCustomTemplateOverlay, setShowCustomTemplateOverlay] = useState(false);
  const [assistantIconUrl, setAssistantIconUrl] = useState<string | null>(() =>
    Capacitor.isNativePlatform() ? null : localStorage.getItem('assistantIcon')
  );

  const [editIsRecording, setEditIsRecording] = useState(false);
  const [editRecordingSeconds, setEditRecordingSeconds] = useState(0);
  const [editSelectedAudio, setEditSelectedAudio] = useState<{data: string, format: string, durationSecs: number} | null>(null);
  const editMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const editAudioChunksRef = useRef<Blob[]>([]);
  const editRecordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const editRecordingSecondsRef = useRef(0);
  const MAX_EDIT_RECORDING_SECS = 90;
  const { totalCo2Saved, co2StatsEnabled, addCo2Saved, setCo2StatsVisible } = useCo2Stats();
  const { smallModelInfoEnabled } = useSmallModelInfo();

  const citationSources = message.citationSources ?? EMPTY_CITATION_SOURCES;

  const contentRef = useRef<HTMLDivElement>(null);

  function injectCitationTags(text: string): string {
    if (!citationSources.length) return text;
    const validIndices = new Set(citationSources.map(s => s.index));

    return text.replace(
      /(?:\[\s*\d+(?:\s*,\s*\d+)*\s*\])(?:\s*(?:\[\s*\d+(?:\s*,\s*\d+)*\s*\]))*/g,
      (match) => {
        const nums: number[] = [];
        let m: RegExpExecArray | null;
        const re = /\d+/g;
        while ((m = re.exec(match)) !== null) nums.push(parseInt(m[0], 10));
        const valid = nums.filter(n => validIndices.has(n));
        if (!valid.length) return match;
        return `<cite data-refs="${valid.join(',')}">${match}</cite>`;
      }
    );
  }

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    capacitorStorage.getItem('assistantIcon').then(val => {
      setAssistantIconUrl(val);
    });

    const handler = () => {
      capacitorStorage.getItem('assistantIcon').then(val => {
        setAssistantIconUrl(val);
      });
    };
    window.addEventListener('assistantIconUpdated', handler);
    return () => window.removeEventListener('assistantIconUpdated', handler);
  }, []);
  
  const downloadMenuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  const handleSaveEdit = () => {
    const audioPayload: AudioReference | null = editSelectedAudio
      ? { id: Date.now().toString(), name: 'Voice Recording', type: 'audio', content: editSelectedAudio.data, format: editSelectedAudio.format }
      : null;
    onEdit(message.id, editContent.trim(), audioPayload);
    setIsEditing(false);
    setEditSelectedAudio(null);
  };

  const stopEditRecordingTimer = () => {
    if (editRecordingTimerRef.current) {
      clearInterval(editRecordingTimerRef.current);
      editRecordingTimerRef.current = null;
    }
  };

  const handleCancelEdit = () => {
    if (editIsRecording) {
      editMediaRecorderRef.current?.stop();
      stopEditRecordingTimer();
      setEditIsRecording(false);
    }
    setEditSelectedAudio(null);
    setEditRecordingSeconds(0);
    editRecordingSecondsRef.current = 0;
    setEditContent(message.content);
    setIsEditing(false);
  };

  const toggleEditRecording = async () => {
    if (editIsRecording) {
      editMediaRecorderRef.current?.stop();
      stopEditRecordingTimer();
      setEditIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
      const supportedType = preferredTypes.find(t => {
        try { return MediaRecorder.isTypeSupported(t); } catch { return false; }
      }) || '';
      editMediaRecorderRef.current = new MediaRecorder(stream, supportedType ? { mimeType: supportedType } : undefined);
      editAudioChunksRef.current = [];
      editMediaRecorderRef.current.ondataavailable = e => {
        if (e.data && e.data.size > 0) editAudioChunksRef.current.push(e.data);
      };
      editMediaRecorderRef.current.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const durationSecs = editRecordingSecondsRef.current;
        stopEditRecordingTimer();
        setEditRecordingSeconds(0);
        editRecordingSecondsRef.current = 0;
        const rawMime = editMediaRecorderRef.current?.mimeType || supportedType || 'audio/webm';
        const rawBlob = new Blob(editAudioChunksRef.current, { type: rawMime });
        editAudioChunksRef.current = [];
        const finalFormat = rawMime.includes('mp4') ? 'mp4' : rawMime.includes('ogg') ? 'ogg' : 'webm';
        const reader = new FileReader();
        reader.readAsDataURL(rawBlob);
        reader.onloadend = () => {
          const b64 = reader.result as string;
          setEditSelectedAudio({ data: b64.split(',')[1], format: finalFormat, durationSecs });
        };
      };
      editMediaRecorderRef.current.start(250);
      setEditIsRecording(true);
      setEditRecordingSeconds(0);
      editRecordingSecondsRef.current = 0;
      editRecordingTimerRef.current = setInterval(() => {
        editRecordingSecondsRef.current += 1;
        setEditRecordingSeconds(editRecordingSecondsRef.current);
        if (editRecordingSecondsRef.current >= MAX_EDIT_RECORDING_SECS) {
          editMediaRecorderRef.current?.stop();
          stopEditRecordingTimer();
          setEditIsRecording(false);
        }
      }, 1000);
    } catch (e) {
      console.error('Edit audio recording error', e);
      if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios') {
        console.error("iOS microphone error: ensure NSMicrophoneUsageDescription is set in ios/App/App/Info.plist");
      }
    }
  };

  useEffect(() => {
    return () => {
      if (editRecordingTimerRef.current) clearInterval(editRecordingTimerRef.current);
      editMediaRecorderRef.current?.stream?.getTracks().forEach(t => t.stop());
    };
  }, []);

  const handleCopy = async () => {
  try {
    let textToCopy = message.content;
    
    if (contentRef.current) {
      const excludeElements = contentRef.current.querySelectorAll('.exclude-from-copy');
      const originalStyles: string[] = [];
      
      excludeElements.forEach((el, i) => {
        originalStyles[i] = (el as HTMLElement).style.display;
        (el as HTMLElement).style.display = 'none';
      });

      textToCopy = contentRef.current.innerText;

      excludeElements.forEach((el, i) => {
        (el as HTMLElement).style.display = originalStyles[i];
      });
    }

    await navigator.clipboard.writeText(textToCopy.trim());
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  } catch (err) {
    console.error('Failed to copy text:', err);
  }
};

  const handleSaveEditedResponse = (newContent: string) => {
    onEdit(message.id, newContent);
  };

  const handleDownloadMarkdown = async () => {
    setShowDownloadMenu(false);
    try {
      await downloadFile(stripThought(message.content), `response_${Date.now()}.md`, 'text/markdown');
    } catch (error) {
      console.error('Markdown download error:', error);
    }
  };

  const handleCustomTemplate = () => {
    setShowDownloadMenu(false);
    setShowCustomTemplateOverlay(true);
  };

  const toggleDownloadMenu = () => {
    if (!showDownloadMenu && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const menuWidth = 190; 
      const padding = 12;

      let left = rect.right + window.scrollX;
      let translateX = '-100%';

      if (rect.right - menuWidth < padding) {
        left = rect.left + window.scrollX;
        translateX = '0%';
      } else if (rect.right > viewportWidth - padding) {
        left = viewportWidth - padding + window.scrollX;
        translateX = '-100%';
      }

      const menuHeight = 130; 
      let top = rect.top + window.scrollY;
      let translateY = '-110%';

      if (rect.top < menuHeight + padding) {
        top = rect.bottom + window.scrollY;
        translateY = '10%';
      }

      setMenuStyle({
        position: 'absolute',
        top: `${top}px`,
        left: `${left}px`,
        transform: `translate(${translateX}, ${translateY})`,
      });
    }
    setShowDownloadMenu(!showDownloadMenu);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const isTriggerClick = triggerRef.current?.contains(event.target as Node);
      const isMenuClick = downloadMenuRef.current?.contains(event.target as Node);
      
      if (!isTriggerClick && !isMenuClick) {
        setShowDownloadMenu(false);
      }
    };

    if (showDownloadMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('scroll', () => setShowDownloadMenu(false), { passive: true });
      window.addEventListener('resize', () => setShowDownloadMenu(false));
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', () => setShowDownloadMenu(false));
      window.removeEventListener('resize', () => setShowDownloadMenu(false));
    };
  }, [showDownloadMenu]);

  const getMentionedImages = () => {
    const mentions = message.content.match(/@(\w+)/g);
    if (!mentions) return [];
    
    return mentions
      .map(mention => mention.slice(1))
      .filter(name => availableImages[name])
      .map(name => availableImages[name]);
  };

  const mentionedImages = getMentionedImages();

  const { thinking, mainContent } = useMemo(() => {
    if (message.role !== 'assistant') {
      return { thinking: null, mainContent: message.content };
    }
    const parsed = parseThinkingContent(message.content, isStreaming);
    return {
      thinking: parsed.thinking,
      mainContent: parsed.mainContent
        ? (message.userEdited ? expandBlankLines(preprocessMath(parsed.mainContent)) : preprocessMath(parsed.mainContent))
        : parsed.mainContent,
    };
  }, [message.content, message.role, message.userEdited, isStreaming]);

  const getAssistantIcon = () => {
    if (assistantIconUrl) {
      return (
        <img
          src={assistantIconUrl}
          alt="Assistant"
          className="w-full h-full object-cover rounded-full"
          onError={(e) => {
            capacitorStorage.removeItem('assistantIcon');
            setAssistantIconUrl(null);
            e.currentTarget.style.display = 'none';
          }}
        />
      );
    }
    return <Bot size={16} />;
  };

 const markdownComponents = useMemo(() => ({
    center: ({ children }: any) => (<div className="text-center my-2">{children}</div>),
    cite: ({ node, children, ...props }: any) => {
      const refs = (props['data-refs'] as string || '').split(',').map(Number).filter(Boolean);
      if (!refs.length || !citationSources.length) return <>{children}</>;
      return <CitationChip indices={refs} sources={citationSources} />;
    },
    table: ({ children }: any) => (
      <div className="overflow-x-auto my-4 rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 bg-white dark:bg-gray-800">{children}</table>
      </div>
    ),
    thead: ({ children }: any) => (<thead className="bg-gray-50 dark:bg-gray-700">{children}</thead>),
    th: ({ children }: any) => (<th className="px-4 py-3 min-w-[200px] text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap">{children}</th>),
    td: ({ children }: any) => (<td className="px-4 py-3 min-w-[200px] text-sm text-gray-900 dark:text-gray-100 break-words hyphens-auto">{children}</td>),
    tr: ({ children }: any) => (<tr className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">{children}</tr>),
    pre: ({ children }: any) => {
      const child: any = React.Children.toArray(children)[0];
      if (child && child.props) {
        return <CodeBlock {...child.props} inline={false} messageRole={message.role} />;
      }
      return <>{children}</>;
    },
    code: (props: any) => <CodeBlock {...props} inline={true} messageRole={message.role} />,
    h1: ({ children }: any) => (<h1 className="text-lg min-[500px]:text-xl font-bold mt-4 mb-3 break-words hyphens-auto">{children}</h1>),
    h2: ({ children }: any) => (<h2 className="text-base min-[500px]:text-lg font-semibold mt-3 mb-2 break-words hyphens-auto">{children}</h2>),
    h3: ({ children }: any) => (<h3 className="text-sm min-[500px]:text-base font-semibold mt-3 mb-2 break-words hyphens-auto">{children}</h3>),
    p: ({ children }: any) => (<p className="text-sm min-[500px]:text-base mb-2 break-words hyphens-auto leading-relaxed whitespace-pre-wrap">{children}</p>),
    ul: ({ children }: any) => (<ul className="text-sm min-[500px]:text-base list-disc ml-4 mb-2 space-y-1">{children}</ul>),
    ol: ({ children }: any) => (<ol className="text-sm min-[500px]:text-base list-decimal list-inside ml-4 mb-2 space-y-1">{children}</ol>),
    li: ({ children }: any) => (<li className="text-sm min-[500px]:text-base break-words hyphens-auto">{children}</li>),
    blockquote: ({ children }: any) => (<blockquote className="text-sm min-[500px]:text-base border-l-4 border-gray-300 dark:border-gray-600 pl-4 my-4 italic text-gray-700 dark:text-gray-300 break-words hyphens-auto">{children}</blockquote>),
    a: ({ href, children }: any) => (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-blue-600 dark:text-blue-400 hover:underline break-words"
        onClick={(e) => {
          if (href && Capacitor.isNativePlatform()) {
            e.preventDefault();
            window.dispatchEvent(new CustomEvent('openInBrowser', {
              detail: { url: href, title: '', description: '', favicon: '' },
            }));
          }
        }}
      >
        {children}
      </a>
    ),
    strong: ({ children }: any) => (<strong className="font-semibold">{children}</strong>),
    em: ({ children }: any) => (<em className="italic">{children}</em>),
  }), [message.role, citationSources]);

  return (
    <div className="w-full max-w-[100vw] min-w-0 overflow-visible mt-8" style={{ maxWidth: '100vw' }}>
      <div className={`flex items-start gap-3 ${message.role === 'assistant' ? 'flex-col lg:flex-row' : ''}`}>

        {message.role === 'assistant' && (
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center flex-shrink-0 bg-gray-600 text-white">
            {getAssistantIcon()}
          </div>
        )}

        <div className={`flex-1 min-w-0 max-w-full ${message.role === 'user' ? 'ml-auto' : ''}`} style={{ maxWidth: '100%' }}>
          {message.role === 'user' && !isEditing && (() => {
            const thumbs = [...(message.images ?? []), ...mentionedImages.filter(m => !(message.images ?? []).some(i => i.name === m.name))];
            return thumbs.length > 0 ? <MessageImageThumbs images={thumbs} /> : null;
          })()}

          {message.role === 'user' && !isEditing && DOC_CONTEXT_ENABLED && availableFiles && (() => {
            const names = [...new Set([...message.content.matchAll(/@(\w+)/g)].map(m => m[1]))].filter(n => availableFiles[n]);
            return names.length > 0 ? <MessageFileChips names={names} files={availableFiles} /> : null;
          })()}

          <div className={`p-2 sm:p-3 w-full max-w-full overflow-hidden select-text ${
            message.role === 'user'
              ? 'bg-[#efefef] dark:bg-[#212121] text-gray-900 dark:text-white rounded-2xl max-w-[85%] ml-auto'
              : message.isError  
              ? 'bg-red-100 dark:bg-red-900/20 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800 rounded-xl'
              : 'text-gray-900 dark:text-white'
          }`} 
          style={{ 
            maxWidth: message.role === 'user' ? '85%' : '100%', 
            userSelect: 'text', 
            WebkitUserSelect: 'text' 
          }}>
            {isEditing ? (
              <div className="space-y-2">
                {editSelectedAudio && (
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs rounded-full w-max">
                      <Mic size={14} />
                      <span className="font-medium">{t('messagebubble_voice_recording')}</span>
                      <span className="opacity-70">{Math.floor(editSelectedAudio.durationSecs / 60)}:{String(editSelectedAudio.durationSecs % 60).padStart(2, '0')}</span>
                      <button type="button" onClick={() => setEditSelectedAudio(null)} className="ml-1 hover:opacity-70 transition-opacity flex-shrink-0"><X size={14} /></button>
                    </div>
                  </div>
                )}
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="w-full p-3 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white resize-none text-sm"
                  rows={4}
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center">
                    {SETUP_CONFIG.audio_input ? (
                      <button
                        type="button"
                        onClick={toggleEditRecording}
                        className={`flex items-center rounded-full transition-all duration-200 ${
                          editIsRecording
                            ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-3 py-1.5 gap-1.5'
                            : 'w-9 h-9 justify-center text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-700 dark:text-gray-400'
                        }`}
                      >
                        <Mic size={18} className={`flex-shrink-0 ${editIsRecording ? 'animate-pulse' : ''}`} />
                        {editIsRecording && (
                          <span className="text-xs font-semibold tabular-nums whitespace-nowrap">
                            {Math.floor(editRecordingSeconds / 60)}:{String(editRecordingSeconds % 60).padStart(2, '0')}
                            <span className="text-red-400 dark:text-red-500 font-normal"> / 1:30</span>
                          </span>
                        )}
                      </button>
                    ) : (
                      isEditAudioSupported && (
                        hasProKey ? (
                          <button
                            type="button"
                            onClick={toggleEditRecording}
                            className={`flex items-center rounded-full transition-all duration-200 ${
                              editIsRecording
                                ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-3 py-1.5 gap-1.5'
                                : 'w-9 h-9 justify-center text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-700 dark:text-gray-400'
                            }`}
                          >
                            <Mic size={18} className={`flex-shrink-0 ${editIsRecording ? 'animate-pulse' : ''}`} />
                            {editIsRecording && (
                              <span className="text-xs font-semibold tabular-nums whitespace-nowrap">
                                {Math.floor(editRecordingSeconds / 60)}:{String(editRecordingSeconds % 60).padStart(2, '0')}
                                <span className="text-red-400 dark:text-red-500 font-normal"> / 1:30</span>
                              </span>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => window.dispatchEvent(new CustomEvent('showProOverlay'))}
                            className="relative w-9 h-9 flex items-center justify-center rounded-full text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-700 transition-colors"
                            title={t('messagebubble_audio_req_pro')}
                          >
                            <Mic size={18} className="flex-shrink-0" />
                            <span className="absolute -top-1 -right-1 text-[8px] font-bold bg-amber-500 text-white rounded-full px-1 py-0.5 leading-none">PRO</span>
                          </button>
                        )
                      )
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={handleSaveEdit}>
                      {t('save')}
                    </Button>
                    <Button size="sm" variant="outline" onClick={handleCancelEdit}>
                      {t('cancel')}
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className={`prose prose-sm min-[500px]:prose-base max-w-full dark:prose-invert overflow-hidden select-text${readingScale !== 1 ? ' reading-content' : ''}`} style={readingScale !== 1 ? { '--reading-scale': readingScale, maxWidth: '100%', userSelect: 'text', WebkitUserSelect: 'text' } as React.CSSProperties : { maxWidth: '100%', userSelect: 'text', WebkitUserSelect: 'text' } as React.CSSProperties}>
                {message.role === 'assistant' && message.deepSearchSteps && message.deepSearchSteps.length > 0 && (
                  <DeepResearchTimeline steps={message.deepSearchSteps} isStreaming={isStreaming} defaultCollapsed={!isStreaming} />
                )}
                {thinking && message.role === 'assistant' && (
                  <ThinkingBlock content={thinking} isStreaming={isStreaming && !mainContent} />
                )}
                {message.role === 'user' && message.isAudioMessage && (
                  <div className="flex items-center gap-2 select-text" style={{ userSelect: 'text', WebkitUserSelect: 'text' }}>
                    <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-full text-sm">
                      <Mic size={14} />
                     <span className="text-xs font-medium">{t('messagebubble_voice_message')}</span>
                    </div>
                    {message.content && <span className="text-sm text-gray-900 dark:text-white">{message.content}</span>}
                  </div>
                )}
                {(!message.isAudioMessage || message.role === 'assistant') && mainContent && (
  <div ref={contentRef} className="w-full">
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[rehypeRaw, [rehypeKatex, { throwOnError: false, strict: false, errorColor: 'inherit' }]]}
      style={{ maxWidth: '100%', width: '100%' }}
      components={markdownComponents}
    >
      {citationSources.length > 0 ? injectCitationTags(mainContent) : mainContent}
    </ReactMarkdown>
  </div>
)}
                {message.role === 'assistant' && !isStreaming && citationSources.length > 0 && (
                  <SourcesBar sources={citationSources} />
                )}
              </div>
            )}
          </div>

          {message.role === 'assistant' && !message.isError && message.docsUsed && message.docsUsed.length > 0 && <DocsUsedChips uses={message.docsUsed} />}

          <div className={`flex flex-wrap gap-2 mt-3 max-w-full ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {message.role === 'user' && !isEditing && (
              <button onClick={() => setIsEditing(true)} className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 flex items-center gap-1 px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 min-h-[32px]">
                <Edit2 size={15} />
                <span className="hidden sm:inline">{t('edit')}</span>
              </button>
            )}

            {message.role === 'assistant' && !message.isError && message.co2Saved && message.co2Saved > 0 && co2StatsEnabled && (
  <>
    <button
      onClick={() => setShowCo2Info(!showCo2Info)}
      className="text-xs text-green-600 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300 flex items-center gap-1 px-2 py-1 rounded hover:bg-green-50 dark:hover:bg-green-900/20 min-h-[32px] transition-colors"
      title={t('co2_saved_this_request')}
    >
      <Leaf size={15} className="text-green-500" />
      <span className="hidden sm:inline">{message.co2Saved >= 1000 ? (message.co2Saved / 1000).toFixed(2) : message.co2Saved.toFixed(3)} {message.co2Saved >= 1000 ? 'kg' : 'g'} CO₂</span>
      {showCo2Info ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
    </button>
    
    {showCo2Info && (
      <div className="w-full order-last mt-1 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/50 rounded-lg p-3">
        <p className="text-xs text-green-800 dark:text-green-300 font-medium">
          {message.co2Saved >= 1000 ? (message.co2Saved / 1000).toFixed(2) : message.co2Saved.toFixed(3)} {message.co2Saved >= 1000 ? 'kg' : 'g'} CO₂: {t('co2_saved_description')}
        </p>
        <p className="text-xs text-green-600 dark:text-green-400 mt-2 leading-relaxed">
          {t('co2_saved_notice')}
        </p>
      </div>
    )}
  </>
)}

           {message.role === 'assistant' && !message.isError && message.smallModel && smallModelInfoEnabled && (
              <>
                <button
                  onClick={() => setShowSmallModelInfo(!showSmallModelInfo)}
                  className="text-xs text-green-600 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300 flex items-center gap-1 px-2 py-1 rounded hover:bg-green-50 dark:hover:bg-green-900/20 min-h-[32px] transition-colors"
                  title={t('messagebubble_ai_efficiency_info')}
                >
                  <Leaf size={15} className="text-green-500" />
                  <span className="hidden sm:inline">{t('messagebubble_ai_efficiency_info')}</span>
                  {showSmallModelInfo ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
                {showSmallModelInfo && (
                  <div className="w-full order-last mt-1 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/50 rounded-lg p-3">
                    <p className="text-xs text-green-800 dark:text-green-300 leading-relaxed">
                      {t('messagebubble_ai_efficiency_desc_1')}
                    </p>
                    <p className="text-xs text-green-600 dark:text-green-400 mt-2 leading-relaxed">
                      {t('messagebubble_ai_efficiency_desc_2')}
                    </p>
                  </div>
                )}
              </>
            )}

            {message.role === 'assistant' && !message.isError && (
              <>
                <button onClick={handleCopy} className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 flex items-center gap-1 px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 min-h-[32px]">
                  {isCopied ? <Check size={15} /> : <Copy size={15} />}
                  <span className="hidden sm:inline">{isCopied ? t('copied') : t('copy')}</span>
                </button>
                {onSplit && (
                  <button onClick={() => onSplit(message.id)} className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 flex items-center gap-1 px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 min-h-[32px]">
                    <Split size={15} />
                    <span className="hidden sm:inline">{t('split_button')}</span>
                  </button>
                )}
                <button onClick={() => setShowEditResponseOverlay(true)} className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 flex items-center gap-1 px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 min-h-[32px]">
                  <FileEdit size={15} />
                  <span className="hidden sm:inline">{t('edit_response')}</span>
                </button>

                <div className="relative" ref={triggerRef}>
                  <button
                    onClick={toggleDownloadMenu}
                    className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 flex items-center gap-1 px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 min-h-[32px]"
                  >
                    <Download size={15} />
                    <span className="hidden sm:inline">{t('messagebubble_download')}</span>
                  </button>

                  {showDownloadMenu && createPortal(
                    <div 
                      ref={downloadMenuRef}
                      style={menuStyle}
                      className="fixed z-[9999] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl py-1 min-w-[180px]"
                    >
                      <button onClick={handleCustomTemplate} className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">{t('download_pdf_word')}</button>
                      <button onClick={handleDownloadMarkdown} className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">{t('messagebubble_download_markdown')}</button>
                    </div>,
                    document.body
                  )}
                </div>
              </>
            )}

            {message.isError && (
              <div className="flex items-center gap-2 px-2 py-1 rounded bg-red-50 dark:bg-red-900/20 min-h-[32px]">
                <AlertCircle size={16} className="text-red-500" />
                <button onClick={() => onRetry(message.id)} className="text-xs text-red-600 dark:text-red-400 hover:underline flex items-center gap-1">
                  <RotateCcw size={12} />
                  <span className="hidden sm:inline">{t('retry')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <EditResponseOverlay
        isOpen={showEditResponseOverlay}
        content={message.content}
        onClose={() => setShowEditResponseOverlay(false)}
        onSave={handleSaveEditedResponse}
      />

      <CustomTemplateOverlay
        isOpen={showCustomTemplateOverlay}
        content={message.userEdited ? expandBlankLines(message.content) : message.content}
        onClose={() => setShowCustomTemplateOverlay(false)}
      />
    </div>
  );
}