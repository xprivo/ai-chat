import { useCallback, useEffect, useState } from 'react';
import { storage } from '../utils/storage';

export function useSmallModelInfo() {
  const [hasSeenSmallModel, setHasSeenSmallModel] = useState(false);
  const [smallModelInfoEnabled, setSmallModelInfoEnabled] = useState(true);

  const load = useCallback(async () => {
    const seen = await storage.settings.get('hasSeenSmallModel');
    const enabled = await storage.settings.get('smallModelInfoEnabled');
    setHasSeenSmallModel(seen === 'true');
    setSmallModelInfoEnabled(enabled !== 'false');
  }, []);

  useEffect(() => {
    void load();
    const handler = () => {
      void storage.settings.set('hasSeenSmallModel', 'true').then(load);
    };
    window.addEventListener('smallModelDetected', handler);
    window.addEventListener('smallModelInfoChanged', handler);
    return () => {
      window.removeEventListener('smallModelDetected', handler);
      window.removeEventListener('smallModelInfoChanged', handler);
    };
  }, [load]);

  const setSmallModelInfoVisible = useCallback(async (enabled: boolean) => {
    setSmallModelInfoEnabled(enabled);
    await storage.settings.set('smallModelInfoEnabled', enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('smallModelInfoChanged'));
  }, []);

  return { hasSeenSmallModel, smallModelInfoEnabled, setSmallModelInfoVisible };
}
