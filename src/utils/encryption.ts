const PBKDF2_ITERATIONS = 600000;
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const KEY_LENGTH = 256;

const HEADER_LENGTH = SALT_LENGTH + IV_LENGTH;

let cachedKey: CryptoKey | null = null;
let cachedSalt: Uint8Array | null = null;

export async function deriveAndCacheKey(password: string): Promise<CryptoKey> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  const key = await deriveKeyFromPassword(password, salt);
  cachedKey = key;
  cachedSalt = salt;
  return key;
}

export async function deriveKeyForDecryption(password: string, salt: Uint8Array): Promise<CryptoKey> {
  return deriveKeyFromPassword(password, salt);
}

export function getCachedKey(): CryptoKey | null {
  return cachedKey;
}

export function getCachedSalt(): Uint8Array | null {
  return cachedSalt;
}

export function setCachedKey(key: CryptoKey, salt: Uint8Array): void {
  cachedKey = key;
  cachedSalt = salt;
}

export function clearCachedKey(): void {
  cachedKey = null;
  cachedSalt = null;
}

async function deriveKeyFromPassword(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: KEY_LENGTH },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBinary(plaintext: string, key: CryptoKey, salt: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );
  const result = new Uint8Array(HEADER_LENGTH + ciphertext.byteLength);
  result.set(salt, 0);
  result.set(iv, SALT_LENGTH);
  result.set(new Uint8Array(ciphertext), HEADER_LENGTH);
  return result;
}

export async function decryptBinary(data: Uint8Array, key: CryptoKey): Promise<string> {
  const iv = data.slice(SALT_LENGTH, HEADER_LENGTH);
  const ciphertext = data.slice(HEADER_LENGTH);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  );
  return new TextDecoder().decode(decrypted);
}

export async function encryptRawBytes(data: Uint8Array, key: CryptoKey, salt: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    data
  );
  const result = new Uint8Array(HEADER_LENGTH + ciphertext.byteLength);
  result.set(salt, 0);
  result.set(iv, SALT_LENGTH);
  result.set(new Uint8Array(ciphertext), HEADER_LENGTH);
  return result;
}

export async function decryptRawBytes(data: Uint8Array, key: CryptoKey): Promise<Uint8Array> {
  const iv = data.slice(SALT_LENGTH, HEADER_LENGTH);
  const ciphertext = data.slice(HEADER_LENGTH);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  );
  return new Uint8Array(decrypted);
}

export function extractSaltFromEnvelope(data: Uint8Array): Uint8Array {
  return data.slice(0, SALT_LENGTH);
}

export async function initialEncrypt(plaintext: string, password: string): Promise<{ encrypted: Uint8Array; key: CryptoKey; salt: Uint8Array }> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  const key = await deriveKeyFromPassword(password, salt);
  const encrypted = await encryptBinary(plaintext, key, salt);
  return { encrypted, key, salt };
}

export async function initialDecrypt(data: Uint8Array, password: string): Promise<{ plaintext: string; key: CryptoKey; salt: Uint8Array }> {
  const salt = extractSaltFromEnvelope(data);
  const key = await deriveKeyFromPassword(password, salt);
  const plaintext = await decryptBinary(data, key);
  return { plaintext, key, salt };
}

export function generateSecurePassword(length = 24): string {
  const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lower = 'abcdefghijklmnopqrstuvwxyz';
  const digits = '0123456789';
  const symbols = '!@#$%^&*()-_=+[]{}|;:,.<>?';
  const all = upper + lower + digits + symbols;

  const password: string[] = [];
  const randomValues = crypto.getRandomValues(new Uint32Array(length));

  password.push(upper[randomValues[0] % upper.length]);
  password.push(lower[randomValues[1] % lower.length]);
  password.push(digits[randomValues[2] % digits.length]);
  password.push(symbols[randomValues[3] % symbols.length]);

  for (let i = 4; i < length; i++) {
    password.push(all[randomValues[i] % all.length]);
  }

  for (let i = password.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [password[i], password[j]] = [password[j], password[i]];
  }

  return password.join('');
}

export function evaluatePasswordStrength(password: string): { score: number; label: string; color: string } {
  let score = 0;

  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (password.length >= 16) score++;
  if (password.length >= 20) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  if (password.length >= 12 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 3) return { score, label: 'weak', color: 'red' };
  if (score <= 5) return { score, label: 'fair', color: 'orange' };
  if (score <= 7) return { score, label: 'good', color: 'yellow' };
  return { score, label: 'strong', color: 'green' };
}

export function isPasswordStrong(password: string): boolean {
  const { label } = evaluatePasswordStrength(password);
  return label === 'strong' || label === 'good';
}
