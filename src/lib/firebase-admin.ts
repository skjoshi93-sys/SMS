/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

let resolvedAdminAuth: Auth | null = null;

try {
  const projectId = (
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCLOUD_PROJECT ||
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ''
  ).trim();

  if (projectId) {
    if (!getApps().length) {
      initializeApp({ projectId });
    }
    resolvedAdminAuth = getAuth();
  }
} catch (err) {
  console.warn('[AUTH] Firebase Admin initialization skipped (using Portal Auth):', err);
  resolvedAdminAuth = null;
}

export const adminAuth: Auth | null = resolvedAdminAuth;
