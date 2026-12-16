import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { useElapsedSeconds } from '../../hooks/useElapsedSeconds';
import {
  SEARCH_STATUS_ROTATING_ENABLED,
  SEARCH_STATUS_FIRST_PHRASE_MS,
  SEARCH_STATUS_ROTATE_MS,
  SEARCH_STATUS_TIMER_FROM_SECONDS,
  searchStatusPhrases,
  imageLookPhrases,
  searchDecidePhrases,
  SEARCH_STATUS_DECIDE_MS,
} from '../../translations/searchStatusPhrases';

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const stripDots = (s: string) => s.replace(/[.…]+\s*$/, '');

interface SearchStatusTextProps {
  keywords?: string;
  imageCount?: number;
  deciding?: boolean;
  getStartedAt?: () => number;
}

export function SearchStatusText({ keywords, imageCount = 0, deciding = false, getStartedAt }: SearchStatusTextProps) {
  const { t, language, isLoaded } = useTranslation();
  const seconds = useElapsedSeconds(SEARCH_STATUS_ROTATING_ENABLED, getStartedAt);
  const [phraseIndex, setPhraseIndex] = useState(0);

  const phrases = useMemo(
    () => shuffled(searchStatusPhrases[language] ?? searchStatusPhrases.en),
    [language]
  );

  const decidePhrases = deciding && imageCount === 0 ? (searchDecidePhrases[language] ?? searchDecidePhrases.en ?? []) : [];

  useEffect(() => {
    if (!SEARCH_STATUS_ROTATING_ENABLED) return;
    const delayAfter = (i: number) => decidePhrases.length > 0
      ? (i < decidePhrases.length ? SEARCH_STATUS_DECIDE_MS : SEARCH_STATUS_ROTATE_MS)
      : (i === 0 ? SEARCH_STATUS_FIRST_PHRASE_MS : SEARCH_STATUS_ROTATE_MS);
    let timer: ReturnType<typeof setTimeout>;
    let i = 0;
    const next = () => {
      timer = setTimeout(() => { i += 1; setPhraseIndex(i); next(); }, delayAfter(i));
    };
    next();
    return () => clearTimeout(timer);
  }, [decidePhrases.length]);

  if (!isLoaded) return <>&nbsp;</>;

  if (!SEARCH_STATUS_ROTATING_ENABLED) {
    return keywords
      ? <>{t('lookingUp')} <span className="font-semibold">{keywords}</span></>
      : <>{t('searchRelevantInfo')}</>;
  }

  const timer = seconds >= SEARCH_STATUS_TIMER_FROM_SECONDS
    ? <span className="ml-1.5 opacity-70 tabular-nums">· {seconds}s</span>
    : null;

  if (keywords) {
    return <>{t('lookingUp')} <span className="font-semibold">{keywords}</span>{timer}</>;
  }

  let text: string;
  const steps = imageCount > 0 ? imageLookPhrases(language, imageCount) : undefined;
  if (steps && steps.length > 0) {
    const tail = Math.min(3, steps.length);
    text = phraseIndex < steps.length ? steps[phraseIndex] : steps[steps.length - tail + ((phraseIndex - steps.length) % tail)];
  } else if (decidePhrases.length > 0) {
    const d = decidePhrases.length;
    text = phraseIndex < d ? decidePhrases[phraseIndex]
      : phraseIndex === d ? stripDots(t('searchRelevantInfo'))
      : phrases[(phraseIndex - d - 1) % phrases.length];
  } else {
    text = phraseIndex === 0
      ? stripDots(t('searchRelevantInfo'))
      : phrases[(phraseIndex - 1) % phrases.length];
  }

  return (
    <>
      <span key={phraseIndex} className="search-status-fade">{text}...</span>
      {timer}
    </>
  );
}
