/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';

const envObj = ((import.meta as any).env || {}) as Record<string, any>;

export const resolvedFirebaseConfig = {
  apiKey: envObj.VITE_FIREBASE_API_KEY || '',
  authDomain: envObj.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: envObj.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: envObj.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: envObj.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: envObj.VITE_FIREBASE_APP_ID || '',
  measurementId: envObj.VITE_FIREBASE_MEASUREMENT_ID || '',
  oAuthClientId: envObj.VITE_GOOGLE_CLIENT_ID || '',
};

const hasValidConfig = Boolean(resolvedFirebaseConfig.apiKey && resolvedFirebaseConfig.projectId);

export const firebaseApp: FirebaseApp | null = hasValidConfig
  ? getApps().length === 0
    ? initializeApp(resolvedFirebaseConfig)
    : getApp()
  : null;

// Retained only as optional Google Drive Backup fallback when VITE_FIREBASE_* env vars are set.
// Database sync runs permanently via Portal Auth + Cloud SQL + IndexedDB offline cache.
export const firebaseAuth: Auth | null = firebaseApp ? getAuth(firebaseApp) : null;
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAPPED_ADMIN_EMAIL = 'skjoshi93@gmail.com';
