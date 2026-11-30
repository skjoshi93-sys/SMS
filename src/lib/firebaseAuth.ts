/// <reference types="vite/client" />
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  browserPopupRedirectResolver,
  signOut,
  onAuthStateChanged,
  Auth,
  User,
} from 'firebase/auth';
import { firebaseAuth, resolvedFirebaseConfig } from '../firebase';

const fileFirebaseConfig = (resolvedFirebaseConfig || {}) as Record<string, any>;
const envObj = (import.meta as any).env || {};
const firebaseConfig = {
  apiKey: fileFirebaseConfig.apiKey || envObj.VITE_FIREBASE_API_KEY || '',
  authDomain: fileFirebaseConfig.authDomain || envObj.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: fileFirebaseConfig.projectId || envObj.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: fileFirebaseConfig.storageBucket || envObj.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: fileFirebaseConfig.messagingSenderId || envObj.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: fileFirebaseConfig.appId || envObj.VITE_FIREBASE_APP_ID || '',
  measurementId: fileFirebaseConfig.measurementId || envObj.VITE_FIREBASE_MEASUREMENT_ID || '',
  oAuthClientId: fileFirebaseConfig.oAuthClientId || envObj.VITE_GOOGLE_CLIENT_ID || '',
};

export const auth: Auth | null = firebaseConfig.apiKey ? firebaseAuth : null;

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

function createGoogleProvider(options?: { prompt?: string; loginHint?: string }): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  GOOGLE_DRIVE_SCOPES.forEach((scope) => provider.addScope(scope));
  const customParams: Record<string, string> = {};
  if (options?.loginHint) {
    customParams.login_hint = options.loginHint;
  }
  if (options?.prompt !== undefined) {
    if (options.prompt) {
      customParams.prompt = options.prompt;
    }
  } else if (!options?.loginHint) {
    customParams.prompt = 'select_account';
  }
  if (Object.keys(customParams).length > 0) {
    provider.setCustomParameters(customParams);
  }
  return provider;
}

// In-memory access token cache (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let isExplicitSignOut = false;
let hasSeenFirebaseUser = false;
let activeAuthMethod: 'gis' | 'firebase' | null = null;
let cachedAccessToken: string | null = null;
const inMemoryTokenByEmail = new Map<string, string>();
let gisLoadPromise: Promise<boolean> | null = null;
const inFlightSilentRefreshByEmail = new Map<string, Promise<GoogleUserResult>>();
const silentRefreshCooldownByEmail = new Map<string, number>();

export interface GoogleUserResult {
  success: boolean;
  method?: 'gis' | 'firebase';
  errorCode?: string;
  user?: {
    uid: string;
    displayName: string;
    email: string;
    photoURL?: string;
  };
  accessToken?: string;
  expiresIn?: number;
  errorMessage?: string;
}

export interface GoogleLoginOptions {
  prompt?: '' | 'none' | 'select_account' | 'consent';
  loginHint?: string;
}

export function isEmbeddedInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isGisReady(): boolean {
  if (typeof window === 'undefined') return false;
  const g = (window as any).google;
  return Boolean(g?.accounts?.oauth2?.initTokenClient && (firebaseConfig as any).oAuthClientId);
}

export function preloadGoogleIdentityServices(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if (isGisReady()) {
    return Promise.resolve(true);
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<boolean>((resolve) => {
    const existingScript = document.querySelector('script[src*="accounts.google.com/gsi/client"]') as HTMLScriptElement | null;
    if (existingScript) {
      if (isGisReady()) {
        resolve(true);
        return;
      }
      const timer = window.setTimeout(() => resolve(isGisReady()), 4000);
      existingScript.addEventListener('load', () => {
        window.clearTimeout(timer);
        resolve(isGisReady());
      });
      existingScript.addEventListener('error', () => {
        window.clearTimeout(timer);
        resolve(false);
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    const timer = window.setTimeout(() => resolve(isGisReady()), 5000);
    script.onload = () => {
      window.clearTimeout(timer);
      resolve(isGisReady());
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

async function fetchGoogleUserProfile(accessToken: string): Promise<{
  id?: string;
  email?: string;
  name?: string;
  picture?: string;
}> {
  const infoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!infoRes.ok) {
    throw new Error(`Failed to fetch Google user profile (HTTP ${infoRes.status}).`);
  }
  return infoRes.json();
}

export function cacheInMemoryAuthToken(email: string, token: string, method: 'gis' | 'firebase' = 'gis'): void {
  if (!token) return;
  activeAuthMethod = method;
  cachedAccessToken = token;
  if (email) {
    inMemoryTokenByEmail.set(email.toLowerCase(), token);
  }
}

export function initAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  preloadGoogleIdentityServices().catch(() => {});

  if (!auth) {
    return () => {};
  }

  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      hasSeenFirebaseUser = true;
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      }
      // Never treat missing in-memory token on page load as a sign-out failure;
      // the persistent session restorer will silently refresh or standby.
      return;
    }

    // Only clear in-memory Drive tokens if the user explicitly signed out of Firebase Auth
    // or a previously active Firebase Auth session actually ended (and we're not using GIS).
    if (isExplicitSignOut || (hasSeenFirebaseUser && activeAuthMethod === 'firebase' && !isSigningIn)) {
      hasSeenFirebaseUser = false;
      isExplicitSignOut = false;
      cachedAccessToken = null;
      inMemoryTokenByEmail.clear();
      activeAuthMethod = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
}

function executeGisTokenRequest(options: {
  prompt: '' | 'none' | 'select_account' | 'consent';
  loginHint?: string;
  timeoutMs?: number;
}): Promise<GoogleUserResult> {
  const clientId = (firebaseConfig as any).oAuthClientId;
  if (!clientId) {
    return Promise.resolve({
      success: false,
      method: 'gis',
      errorCode: 'missing_client_id',
      errorMessage: 'Google OAuth Client ID is not configured.',
    });
  }

  return new Promise<GoogleUserResult>((resolve) => {
    let settled = false;
    let timeoutTimer: number | null = null;
    const finish = (res: GoogleUserResult) => {
      if (settled) return;
      settled = true;
      if (timeoutTimer !== null) {
        window.clearTimeout(timeoutTimer);
      }
      if (options.prompt !== 'none') {
        isSigningIn = false;
      }
      resolve(res);
    };

    try {
      if (options.prompt !== 'none') {
        isSigningIn = true;
      }
      if (options.timeoutMs && options.timeoutMs > 0) {
        timeoutTimer = window.setTimeout(() => {
          finish({
            success: false,
            method: 'gis',
            errorCode: 'timeout',
            errorMessage: 'Silent token refresh timed out.',
          });
        }, options.timeoutMs);
      }

      const oauth2 = (window as any).google.accounts.oauth2;
      const clientConfig: Record<string, any> = {
        client_id: clientId,
        scope: GOOGLE_DRIVE_SCOPES.join(' '),
        include_granted_scopes: true,
        callback: async (tokenResponse: any) => {
          if (!tokenResponse || tokenResponse.error || !tokenResponse.access_token) {
            const errCode = tokenResponse?.error || 'token_error';
            const friendlyErr =
              errCode === 'access_denied'
                ? 'Google blocked access for this account (access_denied). If the app is in Testing mode, add this email under Test users in Google Cloud OAuth Audience.'
                : tokenResponse?.error_description || 'Google authorization was canceled or denied.';
            finish({
              success: false,
              method: 'gis',
              errorCode: errCode,
              errorMessage: friendlyErr,
            });
            return;
          }

          const token = String(tokenResponse.access_token);
          const expiresIn = Number(tokenResponse.expires_in) || 3600;
          try {
            let profile: { id?: string; email?: string; name?: string; picture?: string } = {};
            try {
              profile = await fetchGoogleUserProfile(token);
            } catch (profileErr) {
              if (!options.loginHint) {
                throw profileErr;
              }
            }

            const finalEmail = profile.email || options.loginHint || 'user@gdrive.internal';
            const displayName = profile.name || finalEmail.split('@')[0] || 'Google Account User';

            activeAuthMethod = 'gis';
            cachedAccessToken = token;
            inMemoryTokenByEmail.set(finalEmail.toLowerCase(), token);

            // Best-effort sync with Firebase Auth session in background (non-blocking)
            if (auth) {
              try {
                const cred = GoogleAuthProvider.credential(null, token);
                signInWithCredential(auth, cred).catch(() => {});
              } catch {
                // Non-critical if Firebase Auth credential sync fails
              }
            }

            finish({
              success: true,
              method: 'gis',
              user: {
                uid: profile.id || `gis_${finalEmail}`,
                displayName,
                email: finalEmail,
                photoURL: profile.picture,
              },
              accessToken: token,
              expiresIn,
            });
          } catch (profileErr: any) {
            finish({
              success: false,
              method: 'gis',
              errorCode: 'profile_fetch_failed',
              errorMessage: profileErr?.message || 'Signed in, but could not load Google account details.',
            });
          }
        },
        error_callback: (err: any) => {
          const errType = err?.type || 'popup_error';
          if (errType === 'popup_failed_to_open') {
            finish({
              success: false,
              method: 'gis',
              errorCode: 'popup_blocked',
              errorMessage: 'Sign-in popup was blocked by your browser. Please allow popups for this site or open the app in a new tab.',
            });
          } else if (errType === 'popup_closed') {
            finish({
              success: false,
              method: 'gis',
              errorCode: 'popup_closed',
              errorMessage: 'Sign-in popup was closed before completing Google login. Please complete sign-in inside the popup.',
            });
          } else {
            finish({
              success: false,
              method: 'gis',
              errorCode: errType,
              errorMessage: err?.message || 'Google sign-in could not be completed.',
            });
          }
        },
      };

      if (options.loginHint) {
        clientConfig.hint = options.loginHint;
      }
      clientConfig.prompt = options.prompt;

      const tokenClient = oauth2.initTokenClient(clientConfig);
      const overrideConfig: Record<string, any> = { prompt: options.prompt };
      if (options.loginHint) {
        overrideConfig.hint = options.loginHint;
      }
      tokenClient.requestAccessToken(overrideConfig);
    } catch (err: any) {
      finish({
        success: false,
        method: 'gis',
        errorCode: 'gis_init_error',
        errorMessage: err?.message || 'Failed to launch Google Sign-In popup.',
      });
    }
  });
}

export async function loginWithGoogleGis(options?: GoogleLoginOptions): Promise<GoogleUserResult> {
  const clientId = (firebaseConfig as any).oAuthClientId;
  if (!clientId) {
    return {
      success: false,
      method: 'gis',
      errorCode: 'missing_client_id',
      errorMessage: 'Google OAuth Client ID is not configured.',
    };
  }

  if (!isGisReady()) {
    const loaded = await preloadGoogleIdentityServices();
    if (!loaded) {
      return {
        success: false,
        method: 'gis',
        errorCode: 'gis_unavailable',
        errorMessage: 'Google Sign-In library could not be loaded. Check your network connection or try Firebase Popup.',
      };
    }
  }

  const resolvedPrompt: '' | 'none' | 'select_account' | 'consent' =
    options?.prompt !== undefined
      ? options.prompt
      : options?.loginHint
        ? ''
        : 'select_account';

  return executeGisTokenRequest({
    prompt: resolvedPrompt,
    loginHint: options?.loginHint,
  });
}

let lastUserGestureTimestamp = 0;
if (typeof window !== 'undefined') {
  const recordUserGesture = () => {
    lastUserGestureTimestamp = Date.now();
  };
  window.addEventListener('pointerdown', recordUserGesture, { capture: true, passive: true });
  window.addEventListener('keydown', recordUserGesture, { capture: true, passive: true });
}

export function isUserGestureActive(): boolean {
  if (typeof navigator === 'undefined') return false;
  if ('userActivation' in navigator) {
    return Boolean((navigator as any).userActivation?.isActive);
  }
  return Date.now() - lastUserGestureTimestamp < 3000;
}

export function silentRefreshGoogleToken(email: string): Promise<GoogleUserResult> {
  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    return Promise.resolve({
      success: false,
      method: 'gis',
      errorCode: 'missing_email',
      errorMessage: 'Account email is required for token refresh.',
    });
  }

  // GIS tokenClient.requestAccessToken() invokes window.open(display=popup),
  // so it must only be triggered when a browser user gesture is active.
  if (!isUserGestureActive()) {
    return Promise.resolve({
      success: false,
      method: 'gis',
      errorCode: 'no_user_gesture',
      errorMessage: 'Browser requires a user click to refresh Google Drive access.',
    });
  }

  const existingPromise = inFlightSilentRefreshByEmail.get(normalizedEmail);
  if (existingPromise) {
    return existingPromise;
  }

  const clientId = (firebaseConfig as any).oAuthClientId;
  if (!clientId) {
    return Promise.resolve({
      success: false,
      method: 'gis',
      errorCode: 'missing_client_id',
      errorMessage: 'Google OAuth Client ID is not configured.',
    });
  }

  // IMPORTANT: When GIS is already loaded (preloaded at startup), invoke executeGisTokenRequest
  // synchronously inside the active click gesture without awaiting first, so popups are never blocked.
  const promise = (isGisReady()
    ? executeGisTokenRequest({
        prompt: 'none',
        loginHint: email,
        timeoutMs: 10000,
      })
    : preloadGoogleIdentityServices().then((loaded) => {
        if (!loaded) {
          return {
            success: false,
            method: 'gis' as const,
            errorCode: 'gis_unavailable',
            errorMessage: 'Google Sign-In library not ready yet.',
          };
        }
        return executeGisTokenRequest({
          prompt: 'none',
          loginHint: email,
          timeoutMs: 10000,
        });
      })
  )
    .then((res) => {
      if (!res.success) {
        silentRefreshCooldownByEmail.set(normalizedEmail, Date.now());
      } else {
        silentRefreshCooldownByEmail.delete(normalizedEmail);
      }
      return res;
    })
    .finally(() => {
      inFlightSilentRefreshByEmail.delete(normalizedEmail);
    });

  inFlightSilentRefreshByEmail.set(normalizedEmail, promise);
  return promise;
}

export function clearSilentRefreshCooldown(email?: string): void {
  if (email) {
    silentRefreshCooldownByEmail.delete(email.trim().toLowerCase());
  } else {
    silentRefreshCooldownByEmail.clear();
  }
}

export function isSilentRefreshOnCooldown(email: string, cooldownMs: number = 3 * 60 * 1000): boolean {
  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!normalizedEmail) return false;
  const lastFailedAt = silentRefreshCooldownByEmail.get(normalizedEmail);
  return Boolean(lastFailedAt && Date.now() - lastFailedAt < cooldownMs);
}

export async function silentBackgroundGoogleToken(
  email: string,
  options?: { force?: boolean }
): Promise<GoogleUserResult> {
  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    return {
      success: false,
      method: 'gis',
      errorCode: 'missing_email',
      errorMessage: 'Account email is required for silent session renewal.',
    };
  }

  // Return already cached in-memory token unless a forced refresh is requested.
  if (!options?.force) {
    const cached = inMemoryTokenByEmail.get(normalizedEmail);
    if (cached) {
      return {
        success: true,
        method: 'gis',
        accessToken: cached,
        expiresIn: 3600,
      };
    }
  }

  // Avoid repeatedly attempting silent refresh if the previous attempt failed recently.
  if (!options?.force && isSilentRefreshOnCooldown(normalizedEmail, 3 * 60 * 1000)) {
    return {
      success: false,
      method: 'gis',
      errorCode: 'cooldown_active',
      errorMessage: 'Silent refresh cooldown active.',
    };
  }

  const existingPromise = inFlightSilentRefreshByEmail.get(normalizedEmail);
  if (existingPromise) {
    return existingPromise;
  }

  const clientId = (firebaseConfig as any).oAuthClientId;
  if (!clientId) {
    return {
      success: false,
      method: 'gis',
      errorCode: 'missing_client_id',
      errorMessage: 'Google OAuth Client ID is not configured.',
    };
  }

  const promise = (async (): Promise<GoogleUserResult> => {
    if (!isGisReady()) {
      const loaded = await preloadGoogleIdentityServices();
      if (!loaded) {
        silentRefreshCooldownByEmail.set(normalizedEmail, Date.now());
        return {
          success: false,
          method: 'gis',
          errorCode: 'gis_unavailable',
          errorMessage: 'Google Sign-In library not ready yet.',
        };
      }
    }

    const res = await executeGisTokenRequest({
      prompt: 'none',
      loginHint: email,
      timeoutMs: 8000,
    });

    if (!res.success) {
      silentRefreshCooldownByEmail.set(normalizedEmail, Date.now());
    } else {
      silentRefreshCooldownByEmail.delete(normalizedEmail);
    }

    return res;
  })().finally(() => {
    inFlightSilentRefreshByEmail.delete(normalizedEmail);
  });

  inFlightSilentRefreshByEmail.set(normalizedEmail, promise);
  return promise;
}

export async function loginWithFirebasePopup(options?: GoogleLoginOptions): Promise<GoogleUserResult> {
  try {
    isSigningIn = true;
    const provider = createGoogleProvider({
      prompt: options?.prompt !== undefined ? options.prompt : options?.loginHint ? '' : 'select_account',
      loginHint: options?.loginHint,
    });
    if (!auth) {
      return {
        success: false,
        method: 'firebase',
        errorCode: 'firebase_not_configured',
        errorMessage: 'Google Drive Backup OAuth is not configured. Set VITE_GOOGLE_CLIENT_ID (or VITE_FIREBASE_* variables) in environment.',
      };
    }
    const result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken;
    const user = result.user;

    if (!token) {
      return {
        success: false,
        method: 'firebase',
        errorCode: 'missing_access_token',
        errorMessage: 'Failed to obtain Google Drive access token from sign-in.',
      };
    }

    let resolvedEmail = user.email || '';
    let resolvedName = user.displayName || '';
    let resolvedPhoto = user.photoURL || undefined;

    if (!resolvedEmail) {
      try {
        const info = await fetchGoogleUserProfile(token);
        resolvedEmail = info.email || '';
        resolvedName = resolvedName || info.name || '';
        resolvedPhoto = resolvedPhoto || info.picture || undefined;
      } catch {
        // Fallback to Firebase user object fields
      }
    }

    const finalEmail = resolvedEmail || options?.loginHint || 'user@gdrive.internal';
    hasSeenFirebaseUser = true;
    activeAuthMethod = 'firebase';
    cachedAccessToken = token;
    inMemoryTokenByEmail.set(finalEmail.toLowerCase(), token);

    return {
      success: true,
      method: 'firebase',
      user: {
        uid: user.uid,
        displayName: resolvedName || finalEmail.split('@')[0] || 'Google Account User',
        email: finalEmail,
        photoURL: resolvedPhoto,
      },
      accessToken: token,
      expiresIn: 3600,
    };
  } catch (err: any) {
    console.warn('Google Auth popup notice:', err);
    const code = err?.code || '';
    let friendlyMessage = err?.message || 'Google account sign-in popup blocked or closed.';

    if (code === 'auth/popup-closed-by-user') {
      friendlyMessage = isEmbeddedInIframe()
        ? 'Popup sign-in was closed or blocked from communicating inside the preview frame (auth/popup-closed-by-user). Use "Try Direct Google Sign-In" or "Open in New Tab".'
        : 'Sign-in popup was closed before login completed (auth/popup-closed-by-user). Please keep the popup open until sign-in finishes.';
    } else if (code === 'auth/popup-blocked') {
      friendlyMessage = 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
    } else if (code === 'auth/cancelled-popup-request') {
      friendlyMessage = 'Previous sign-in request was superseded. Please click Sign in with Google again.';
    } else if (code === 'auth/unauthorized-domain') {
      friendlyMessage = 'This preview domain is not allowlisted for Firebase popup sign-in. Try "Direct Google Sign-In" instead.';
    }

    return {
      success: false,
      method: 'firebase',
      errorCode: code || 'firebase_popup_error',
      errorMessage: friendlyMessage,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function loginWithGoogleAccount(
  preferredMethod: 'auto' | 'gis' | 'firebase' = 'auto',
  options?: GoogleLoginOptions
): Promise<GoogleUserResult> {
  if (preferredMethod === 'gis') {
    return loginWithGoogleGis(options);
  }
  if (preferredMethod === 'firebase') {
    return loginWithFirebasePopup(options);
  }

  // If reconnecting a known account or running inside an embedded iframe, prefer GIS
  // because GIS supports login hint + prompt:'' (skipping account picker) and avoids
  // third-party storage partitioning issues in iframes.
  if ((options?.loginHint || isEmbeddedInIframe()) && (firebaseConfig as any).oAuthClientId) {
    if (isGisReady()) {
      return loginWithGoogleGis(options);
    }
    const loaded = await preloadGoogleIdentityServices();
    if (loaded) {
      return loginWithGoogleGis(options);
    }
  }

  // In a top-level browser tab for fresh sign-in, use the standard Firebase Auth popup flow.
  return loginWithFirebasePopup(options);
}

export async function reconnectGoogleAccount(
  email: string,
  preferredMethod: 'auto' | 'gis' | 'firebase' = 'auto'
): Promise<GoogleUserResult> {
  return loginWithGoogleAccount(preferredMethod, {
    loginHint: email,
    prompt: '',
  });
}

export async function getAccessToken(email?: string): Promise<string | null> {
  if (email) {
    return inMemoryTokenByEmail.get(email.toLowerCase()) || null;
  }
  return cachedAccessToken;
}

export async function revokeGoogleToken(accessToken?: string | null): Promise<void> {
  if (!accessToken || typeof window === 'undefined') return;
  try {
    const oauth2 = (window as any).google?.accounts?.oauth2;
    if (oauth2?.revoke) {
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        const timer = window.setTimeout(finish, 1500);
        try {
          oauth2.revoke(accessToken, () => {
            window.clearTimeout(timer);
            finish();
          });
        } catch {
          window.clearTimeout(timer);
          finish();
        }
      });
      return;
    }
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(accessToken)}`, {
      method: 'POST',
      headers: { 'Content-type': 'application/x-www-form-urlencoded' },
    }).catch(() => {});
  } catch {
    // Ignore revoke errors on cleanup
  }
}

export async function logoutGoogleAccount(accessToken?: string | null, email?: string): Promise<void> {
  try {
    isExplicitSignOut = true;
    const normalizedEmail = (email || '').trim().toLowerCase();
    const tokenToRevoke =
      accessToken ||
      (normalizedEmail ? inMemoryTokenByEmail.get(normalizedEmail) : cachedAccessToken) ||
      null;

    if (normalizedEmail) {
      inMemoryTokenByEmail.delete(normalizedEmail);
      silentRefreshCooldownByEmail.delete(normalizedEmail);
      if (cachedAccessToken && cachedAccessToken === tokenToRevoke) {
        cachedAccessToken = null;
      }
    } else {
      activeAuthMethod = null;
      cachedAccessToken = null;
      inMemoryTokenByEmail.clear();
      silentRefreshCooldownByEmail.clear();
    }

    if (tokenToRevoke) {
      await revokeGoogleToken(tokenToRevoke);
    }

    if (auth && (!normalizedEmail || inMemoryTokenByEmail.size === 0)) {
      activeAuthMethod = null;
      await signOut(auth);
    }
  } catch (err) {
    console.warn('Logout error:', err);
  } finally {
    isExplicitSignOut = false;
  }
}

export function subscribeToAuthChanges(callback: (user: User | null) => void) {
  if (!auth) {
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}
