import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { useElapsedSeconds } from '../../hooks/useElapsedSeconds';
import {
  SEARCH_STATUS_ROTATING_ENABLED,
  SEARCH_STATUS_FIRST_PHRASE_MS,
  SEARCH_STATUS_ROTATE_MS,
  SEARCH_STATUS_TIMER_FROM_SECONDS,
  imageLookPhrases,
  imageRecallPhrases,
  thinkingPhrases,
} from '../../translations/searchStatusPhrases';
import { attachmentRecallPhrases, docScanPhrases } from '../../translations/docStatusPhrases';

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface Props {
  imageCount?: number;
  fileCount?: number;
  filesRecalled?: boolean;
  getStartedAt?: () => number;
  mode?: 'recall';
  recallFiles?: boolean;
}

export function ThinkingStatusText({ imageCount = 0, fileCount = 0, filesRecalled = false, getStartedAt, mode, recallFiles = false }: Props) {
  const { t, language, isLoaded } = useTranslation();
  const [index, setIndex] = useState(0);
  const seconds = useElapsedSeconds(SEARCH_STATUS_ROTATING_ENABLED, getStartedAt);

  const phrases = useMemo(
    () => mode === 'recall'
      ? (recallFiles ? attachmentRecallPhrases(language) : imageRecallPhrases(language))
      : imageCount > 0
        ? imageLookPhrases(language, imageCount)
        : fileCount > 0
          ? docScanPhrases(language, fileCount, filesRecalled)
          : shuffled(thinkingPhrases[language] ?? thinkingPhrases.en ?? []),
    [language, imageCount, fileCount, filesRecalled, mode, recallFiles]
  );

  useEffect(() => {
    if (!SEARCH_STATUS_ROTATING_ENABLED) return;
    let rotate: ReturnType<typeof setInterval> | undefined;
    const first = setTimeout(() => {
      setIndex(1);
      rotate = setInterval(() => setIndex(i => i + 1), SEARCH_STATUS_ROTATE_MS);
    }, SEARCH_STATUS_FIRST_PHRASE_MS);
    return () => { clearTimeout(first); if (rotate) clearInterval(rotate); };
  }, []);

  if (!isLoaded) return <span className="font-medium">&nbsp;</span>;

  if (!SEARCH_STATUS_ROTATING_ENABLED || phrases.length === 0) {
    return <span className="font-medium">{t('thinks')}<span className="inline-block w-6 text-left">...</span></span>;
  }

  const tail = Math.min(3, phrases.length);
  const text = (imageCount > 0 || fileCount > 0 || mode === 'recall') && index >= phrases.length
    ? phrases[phrases.length - tail + ((index - phrases.length) % tail)]
    : phrases[index % phrases.length];

  return (
    <span className="font-medium">
      <span key={index} className="search-status-fade">{text}...</span>
      {seconds >= SEARCH_STATUS_TIMER_FROM_SECONDS && <span className="ml-1.5 opacity-70 tabular-nums">· {seconds}s</span>}
    </span>
  );
}
