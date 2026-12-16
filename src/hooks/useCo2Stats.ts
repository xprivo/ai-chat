import { useState, useEffect, useCallback } from 'react';
import { storage } from '../utils/storage';
import { syncEcoStats, getEcoStatsCloudData, applyEcoStatsCloudData, isCloudSyncActive } from '../utils/cloudSync';

export function useCo2Stats() {
  const [totalCo2Saved, setTotalCo2Saved] = useState(0);
  const [co2StatsEnabled, setCo2StatsEnabled] = useState(true);
  const [co2CloudSync, setCo2CloudSync] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const total = await storage.settings.get('totalCo2Saved');
        if (total) setTotalCo2Saved(parseFloat(total) || 0);

        const enabled = await storage.settings.get('co2StatsEnabled');
        setCo2StatsEnabled(enabled !== 'false');

        const cloudSync = await storage.settings.get('co2CloudSync');
        setCo2CloudSync(cloudSync === 'true');
      } catch {
      }
    })();

    const handler = () => {
      (async () => {
        const total = await storage.settings.get('totalCo2Saved');
        if (total) setTotalCo2Saved(parseFloat(total) || 0);
        const enabled = await storage.settings.get('co2StatsEnabled');
        setCo2StatsEnabled(enabled !== 'false');
        const cloudSync = await storage.settings.get('co2CloudSync');
        setCo2CloudSync(cloudSync === 'true');
      })();
    };
    window.addEventListener('co2StatsChanged', handler);
    return () => window.removeEventListener('co2StatsChanged', handler);
  }, []);

  const addCo2Saved = useCallback(async (grams: number) => {
    if (grams <= 0) return;
    setTotalCo2Saved(prev => {
      const next = prev + grams;
      storage.settings.set('totalCo2Saved', String(next));

      if (co2CloudSync) {
        const ecoData = getEcoStatsCloudData();
        ecoData.totalCo2Saved = next;
        ecoData.co2CloudSync = true;
        applyEcoStatsCloudData(ecoData);
        syncEcoStats();
      }

      window.dispatchEvent(new CustomEvent('co2StatsChanged'));
      return next;
    });
  }, [co2CloudSync]);

  const setCo2StatsVisible = useCallback(async (enabled: boolean) => {
    setCo2StatsEnabled(enabled);
    await storage.settings.set('co2StatsEnabled', enabled ? 'true' : 'false');

    const ecoData = getEcoStatsCloudData();
    ecoData.co2StatsEnabled = enabled;
    applyEcoStatsCloudData(ecoData);
    if (await isCloudSyncActive()) syncEcoStats();

    window.dispatchEvent(new CustomEvent('co2StatsChanged'));
  }, []);

  const setCo2CloudSyncEnabled = useCallback(async (enabled: boolean) => {
    setCo2CloudSync(enabled);
    await storage.settings.set('co2CloudSync', enabled ? 'true' : 'false');

    const ecoData = getEcoStatsCloudData();
    ecoData.co2CloudSync = enabled;

    if (enabled) {
      const localTotal = await storage.settings.get('totalCo2Saved');
      ecoData.totalCo2Saved = parseFloat(localTotal || '0') || 0;
      applyEcoStatsCloudData(ecoData);
      if (await isCloudSyncActive()) syncEcoStats();
    } else {
      ecoData.totalCo2Saved = 0;
      applyEcoStatsCloudData(ecoData);
      if (await isCloudSyncActive()) syncEcoStats();
    }

    window.dispatchEvent(new CustomEvent('co2StatsChanged'));
  }, []);

  const hasCo2Data = totalCo2Saved > 0;

  return { totalCo2Saved, hasCo2Data, co2StatsEnabled, co2CloudSync, addCo2Saved, setCo2StatsVisible, setCo2CloudSyncEnabled };
}
