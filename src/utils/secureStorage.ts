import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import localforage from 'localforage';

const isNative = Capacitor.isNativePlatform();

const MASTER_KEY_STORE = 'cloud_master_key';
const LEGACY_KEY = 'cloud_master_password';
const MASTER_PW_INDICATOR = 'cloud_pw_active';
const SPLIT_PART1_KEY = '__xp_kp1';
const SPLIT_PART2_KEY = '__xp_kp2';

const keyStore = localforage.createInstance({
  name: 'xPrivo_SecureKeys',
  storeName: 'crypto_keys',
});

function xorBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const result = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) {
    result[i] = a[i] ^ b[i];
  }
  return result;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

export const secureStorage = {
  async saveMasterPassword(password: string, keepSignedIn: boolean): Promise<void> {
    if (isNative) {
      await Preferences.set({ key: MASTER_KEY_STORE, value: password });
      await Preferences.remove({ key: LEGACY_KEY });
      return;
    }

    if (keepSignedIn) {
      await keyStore.setItem(MASTER_PW_INDICATOR, password);
      sessionStorage.removeItem(SPLIT_PART1_KEY);
      try { window.name = window.name.replace(/\|__xp_kp2=[^|]*/g, ''); } catch {}
    } else {
      await keyStore.removeItem(MASTER_PW_INDICATOR);
      const encoder = new TextEncoder();
      const pwBytes = encoder.encode(password);
      const padded = new Uint8Array(256);
      padded.set(pwBytes);
      padded[255] = pwBytes.length;
      const randomPart = crypto.getRandomValues(new Uint8Array(256));
      const part2 = xorBytes(padded, randomPart);
      sessionStorage.setItem(SPLIT_PART1_KEY, bytesToHex(randomPart));
      const existing = window.name.replace(/\|__xp_kp2=[^|]*/g, '');
      window.name = existing + `|${SPLIT_PART2_KEY}=${bytesToHex(part2)}`;
    }
  },

  async getMasterPassword(): Promise<string | null> {
    if (isNative) {
      const { value } = await Preferences.get({ key: MASTER_KEY_STORE });
      if (value) return value;
      const legacy = await Preferences.get({ key: LEGACY_KEY });
      return legacy.value || null;
    }

    const stored = await keyStore.getItem<string>(MASTER_PW_INDICATOR);
    if (stored) return stored;

    const part1Hex = sessionStorage.getItem(SPLIT_PART1_KEY);
    if (!part1Hex) return null;
    const match = window.name.match(/\|__xp_kp2=([a-f0-9]+)/);
    if (!match) return null;
    try {
      const part1 = hexToBytes(part1Hex);
      const part2 = hexToBytes(match[1]);
      const padded = xorBytes(part1, part2);
      const len = padded[255];
      if (len === 0 || len > 254) return null;
      const decoder = new TextDecoder();
      return decoder.decode(padded.slice(0, len));
    } catch {
      return null;
    }
  },

  async removeMasterPassword(): Promise<void> {
    if (isNative) {
      await Preferences.remove({ key: MASTER_KEY_STORE });
      await Preferences.remove({ key: LEGACY_KEY });
      return;
    }

    await keyStore.removeItem(MASTER_PW_INDICATOR);
    sessionStorage.removeItem(SPLIT_PART1_KEY);
    try {
      window.name = window.name.replace(/\|__xp_kp2=[^|]*/g, '');
    } catch {}
  },

  async hasMasterPassword(): Promise<boolean> {
    const pw = await this.getMasterPassword();
    return pw !== null;
  },
};
