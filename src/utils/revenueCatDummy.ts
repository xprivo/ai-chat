import { Capacitor } from '@capacitor/core';

let configurationPromise: Promise<void> | null = null;

export async function configureRevenueCat(apiKey: string, appUserID?: string): Promise<void> {
  configurationPromise = Promise.resolve();
  return configurationPromise;
}

async function ensureConfigured(): Promise<void> {
  return;
}

export function isConfigured(): boolean {
  return true;
}

export async function getOfferings(): Promise<any | null> {
  return null;
}

export async function getProProductPrice(): Promise<string | null> {
  return '$9.99';
}

export async function loginUserAnonym(appUserID: string): Promise<boolean> {
  return false;
}

export async function purchaseProSubscription(): Promise<{ success: boolean; customerInfo?: any; error?: any }> {
  return { 
    success: true,
    customerInfo: { mockData: true }
  };
}


export async function restorePurchases(): Promise<{ success: boolean; customerInfo?: any; error?: any }> {
  return {
    success: true,
    customerInfo: { mockData: true }
  };
}

export async function getCustomerInfo(): Promise<any | null> {
  return {
    originalAppUserId: 'mock-user-id',
    entitlements: { active: {} }
  };
}

export async function getAppUserID(): Promise<string | null> {
  return 'mock-user-id';
}

export async function checkProSubscriptionStatus(): Promise<boolean> {
  return false;
}