import { useState, useEffect, useCallback } from 'react';
import { storage } from '../utils/storage';
import { syncEcoStats, getEcoStatsCloudData, applyEcoStatsCloudData, isCloudSyncActive } from '../utils/cloudSync';

export function useProtectedData() {
  const [totalProtectedData, setTotalProtectedData] = useState(0);
  const [protectedDataEnabled, setProtectedDataEnabled] = useState(true);
  const [protectedDataCloudSync, setProtectedDataCloudSync] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const total = await storage.settings.get('totalProtectedData');
        if (total) setTotalProtectedData(parseFloat(total) || 0);

        const enabled = await storage.settings.get('protectedDataEnabled');
        setProtectedDataEnabled(enabled !== 'false');

        const cloudSync = await storage.settings.get('protectedDataCloudSync');
        setProtectedDataCloudSync(cloudSync === 'true');
      } catch {
      }
    })();

    const handler = () => {
      (async () => {
        const total = await storage.settings.get('totalProtectedData');
        if (total) setTotalProtectedData(parseFloat(total) || 0);
        const enabled = await storage.settings.get('protectedDataEnabled');
        setProtectedDataEnabled(enabled !== 'false');
        const cloudSync = await storage.settings.get('protectedDataCloudSync');
        setProtectedDataCloudSync(cloudSync === 'true');
      })();
    };
    window.addEventListener('protectedDataChanged', handler);
    return () => window.removeEventListener('protectedDataChanged', handler);
  }, []);

  const addProtectedData = useCallback(async (kb: number) => {
    if (kb <= 0) return;
    setTotalProtectedData(prev => {
      const next = prev + kb;
      storage.settings.set('totalProtectedData', String(next));

      if (protectedDataCloudSync) {
        const ecoData = getEcoStatsCloudData();
        ecoData.totalProtectedData = next;
        ecoData.protectedDataCloudSync = true;
        applyEcoStatsCloudData(ecoData);
        syncEcoStats();
      }

      window.dispatchEvent(new CustomEvent('protectedDataChanged'));
      return next;
    });
  }, [protectedDataCloudSync]);

  const setProtectedDataVisible = useCallback(async (enabled: boolean) => {
    setProtectedDataEnabled(enabled);
    await storage.settings.set('protectedDataEnabled', enabled ? 'true' : 'false');

    const ecoData = getEcoStatsCloudData();
    ecoData.protectedDataEnabled = enabled;
    applyEcoStatsCloudData(ecoData);
    if (await isCloudSyncActive()) syncEcoStats();

    window.dispatchEvent(new CustomEvent('protectedDataChanged'));
  }, []);

  const setProtectedDataCloudSyncEnabled = useCallback(async (enabled: boolean) => {
    setProtectedDataCloudSync(enabled);
    await storage.settings.set('protectedDataCloudSync', enabled ? 'true' : 'false');

    const ecoData = getEcoStatsCloudData();
    ecoData.protectedDataCloudSync = enabled;

    if (enabled) {
      const localTotal = await storage.settings.get('totalProtectedData');
      ecoData.totalProtectedData = parseFloat(localTotal || '0') || 0;
      applyEcoStatsCloudData(ecoData);
      if (await isCloudSyncActive()) syncEcoStats();
    } else {
      ecoData.totalProtectedData = 0;
      applyEcoStatsCloudData(ecoData);
      if (await isCloudSyncActive()) syncEcoStats();
    }

    window.dispatchEvent(new CustomEvent('protectedDataChanged'));
  }, []);

  return { totalProtectedData, protectedDataEnabled, protectedDataCloudSync, addProtectedData, setProtectedDataVisible, setProtectedDataCloudSyncEnabled };
}
