import { useEffect, useState } from 'react';

export function useElapsedSeconds(enabled: boolean, getStartedAt?: () => number): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const mountedAt = Date.now();
    const tick = () => setSeconds(Math.max(0, Math.floor((Date.now() - (getStartedAt ? getStartedAt() : mountedAt)) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [enabled, getStartedAt]);
  return seconds;
}
