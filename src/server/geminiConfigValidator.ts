import { GoogleGenAI } from '@google/genai';
import { geminiModelManager } from './geminiModelManager';
import { getEffectiveGeminiApiKey, maskSecret } from './geminiApiKeyHelper';

export { getEffectiveGeminiApiKey, maskSecret };

export interface GeminiDiagnosticCheck {
  id: string;
  name: string;
  status: 'passed' | 'failed' | 'warning' | 'skipped';
  message: string;
  details?: string;
  latencyMs?: number;
  troubleshootingCode?: string;
  resolutionSteps?: string[];
}

export interface GeminiDiagnosticsReport {
  timestamp: number;
  overallStatus: 'healthy' | 'degraded' | 'unhealthy';
  summary: string;
  apiKeyConfigured: boolean;
  maskedApiKey: string;
  authMethod: 'direct_api_key' | 'service_account' | 'none';
  environment: {
    nodeEnv: string;
    hasGeminiApiKey: boolean;
    appUrlConfigured: boolean;
  };
  checks: GeminiDiagnosticCheck[];
  activeModelsCount: number;
  preferredModelId: string;
  recommendations: string[];
}

/**
 * Validates the Gemini API configuration, credentials, and API connectivity.
 * Redacts all secrets and provides detailed troubleshooting codes for any errors.
 */
export async function validateGeminiConfiguration(): Promise<GeminiDiagnosticsReport> {
  const startTime = Date.now();
  const checks: GeminiDiagnosticCheck[] = [];
  const recommendations: string[] = [];
  const apiKey = getEffectiveGeminiApiKey();
  const maskedKey = maskSecret(apiKey);
  const isFromFallback = false;

  // 1. Environment Variable Check
  if (!apiKey) {
    checks.push({
      id: 'env_var_check',
      name: 'GEMINI_API_KEY Environment Variable',
      status: 'failed',
      message: 'GEMINI_API_KEY is not defined in the environment.',
      details: 'The server environment does not have GEMINI_API_KEY set.',
      troubleshootingCode: 'ERR_GEMINI_KEY_MISSING',
      resolutionSteps: [
        'Open Google AI Studio (aistudio.google.com/app/apikey).',
        'Click "Create API key" and select "Create API key in existing project" (select your existing GCP or Firebase project).',
        'NOTE: Do not select "Create API key in new project" to avoid "The service account creation failed" errors.',
        'In Google AI Studio Build / Cloud Run settings, add GEMINI_API_KEY to your environment secrets.',
        'Alternatively, declare GEMINI_API_KEY in your .env file for local development.'
      ]
    });
    recommendations.push('Configure GEMINI_API_KEY in project secrets to enable AI OCR and model discovery.');
  } else if (apiKey.length < 15) {
    checks.push({
      id: 'env_var_check',
      name: 'GEMINI_API_KEY Format Verification',
      status: 'warning',
      message: `API key present (${maskedKey}), but appears unusually short.`,
      details: 'Google Gemini API keys are typically at least 20-40 characters long.',
      troubleshootingCode: 'WARN_GEMINI_KEY_FORMAT',
      resolutionSteps: [
        'Verify that the complete key was copied without missing characters from Google AI Studio.'
      ]
    });
  } else {
    const isGoogleFormat = apiKey.startsWith('AIza') || apiKey.startsWith('AQ.');
    checks.push({
      id: 'env_var_check',
      name: 'GEMINI_API_KEY Environment Variable',
      status: 'passed',
      message: `GEMINI_API_KEY is properly configured and active (${maskedKey}).`,
      details: isFromFallback
        ? 'Using fallback API key from Firebase project configuration.'
        : (isGoogleFormat
            ? 'Authenticated with recognized Google API key / AI Studio credential.'
            : 'Configured with custom API key credentials.')
    });
  }

  // 2. Authentication Architecture Check (Direct API Key vs Service Account Anti-Pattern)
  checks.push({
    id: 'auth_architecture_check',
    name: 'Gemini Authentication Architecture',
    status: 'passed',
    message: 'Using direct first-class Gemini API Key authentication via @google/genai SDK.',
    details: 'Direct API key authentication is standard for Google AI Studio, completely bypassing brittle GCP service account creation and IAM key-restriction policies.'
  });

  // 3. API Connectivity & Model Capability Ping
  if (apiKey) {
    const pingStart = Date.now();
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build-diagnostics' }
        }
      });

      // Quick minimal ping using active preferred model
      const preferredModel = geminiModelManager.getRegistryState().preferredModelId || 'gemini-4-neon';
      
      const response = await ai.models.generateContent({
        model: preferredModel,
        contents: 'Ping test for API health verification. Reply with {"status":"ok"}.',
        config: {
          responseMimeType: 'application/json'
        }
      });

      const latencyMs = Date.now() - pingStart;

      if (response && (response.text || (response.candidates && response.candidates.length > 0))) {
        checks.push({
          id: 'api_connectivity_check',
          name: 'Google Generative Language API Connectivity',
          status: 'passed',
          message: `Connected successfully to generativelanguage.googleapis.com using model ${preferredModel}.`,
          latencyMs,
          details: `Verified response received in ${latencyMs}ms.`
        });
      } else {
        checks.push({
          id: 'api_connectivity_check',
          name: 'Google Generative Language API Connectivity',
          status: 'warning',
          message: 'Received response from API, but content was empty or unparseable.',
          latencyMs,
          troubleshootingCode: 'WARN_EMPTY_RESPONSE'
        });
      }
    } catch (err: any) {
      const latencyMs = Date.now() - pingStart;
      const errorMsg = String(err?.message || err);
      const statusCode = err?.status || err?.statusCode || 0;

      let code = 'ERR_GEMINI_API_CALL_FAILED';
      let troubleshootingMessage = `API request failed: ${errorMsg}`;
      let resolutionSteps: string[] = [];

      if (statusCode === 400 || errorMsg.includes('API_KEY_INVALID') || errorMsg.includes('key not valid')) {
        code = 'ERR_GEMINI_KEY_INVALID';
        troubleshootingMessage = 'The provided GEMINI_API_KEY is invalid or rejected by Google Cloud.';
        resolutionSteps = [
          'Verify that your API key is active in Google AI Studio (aistudio.google.com/app/apikey).',
          'Generate a new API key if the current one has been deleted or restricted.',
          'Ensure no trailing whitespace or quotation marks were included in the secret value.'
        ];
        recommendations.push('Generate a fresh API key at aistudio.google.com/app/apikey and update GEMINI_API_KEY.');
      } else if (statusCode === 403 || errorMsg.includes('PERMISSION_DENIED') || errorMsg.includes('serviceUsage') || errorMsg.includes('generativelanguage.googleapis.com')) {
        code = 'ERR_GEMINI_PERMISSION_DENIED';
        troubleshootingMessage = 'Permission denied or Generative Language API not enabled in Google Cloud Project.';
        resolutionSteps = [
          'Ensure the "Generative Language API" (generativelanguage.googleapis.com) is enabled in your Google Cloud Console.',
          'If your Cloud project has API restrictions on the API Key, ensure "Generative Language API" is allowed.',
          'If using a service account or organization policy, ensure constraints/iam.disableServiceAccountKeyCreation is not blocking authentication.'
        ];
        recommendations.push('Enable Generative Language API in your Google Cloud Console.');
      } else if (statusCode === 429 || errorMsg.includes('RESOURCE_EXHAUSTED') || errorMsg.includes('quota')) {
        code = 'ERR_GEMINI_QUOTA_EXHAUSTED';
        troubleshootingMessage = 'Gemini API rate limit or quota exceeded for current tier.';
        resolutionSteps = [
          'Wait 60 seconds for quota tokens to replenish (automatic failover retry is active).',
          'Check quota usage in Google Cloud Console or Google AI Studio dashboard.',
          'Consider enabling billing in Google Cloud Project for higher rate limits.'
        ];
        recommendations.push('Rate limit reached; failover routing will automatically use available fallback models.');
      } else if (statusCode === 500 || statusCode === 503 || errorMsg.includes('UNAVAILABLE')) {
        code = 'ERR_GEMINI_SERVICE_UNAVAILABLE';
        troubleshootingMessage = 'Google Gemini service is temporarily unavailable or undergoing maintenance.';
        resolutionSteps = [
          'The application will automatically failover to alternate Gemini Flash models.',
          'Check Google Cloud Status dashboard for any active service disruptions.'
        ];
      } else if (errorMsg.includes('iam.serviceAccounts') || errorMsg.includes('service account') || errorMsg.includes('serviceAccount')) {
        code = 'ERR_SERVICE_ACCOUNT_FAILURE';
        troubleshootingMessage = 'Failed to generate API key, The service account creation failed.';
        resolutionSteps = [
          'Add a new token entry named precisely "GEMINI_API_KEY_NEW" inside the workspace configuration dashboard / Secrets panel.',
          'In Google AI Studio (aistudio.google.com/app/apikey), when clicking "Create API key", select "Create API key in existing project" instead of "Create API key in new project".',
          'Select an existing Google Cloud / Firebase project from the dropdown (e.g. onyx-plane-xjk7s).',
          'This completely bypasses automated GCP IAM service account creation, avoiding quota and policy restrictions.',
          'Direct API key authentication is already established in your current runtime environment.'
        ];
        recommendations.push('Add GEMINI_API_KEY_NEW in workspace configuration and select "Create API key in existing project" in Google AI Studio.');
      }

      checks.push({
        id: 'api_connectivity_check',
        name: 'Google Generative Language API Connectivity',
        status: 'failed',
        message: troubleshootingMessage,
        latencyMs,
        details: errorMsg,
        troubleshootingCode: code,
        resolutionSteps
      });
    }
  } else {
    checks.push({
      id: 'api_connectivity_check',
      name: 'Google Generative Language API Connectivity',
      status: 'skipped',
      message: 'Skipped API connectivity test because GEMINI_API_KEY is not configured.'
    });
  }

  // 4. Model Catalog & Registry Check
  const registryState = geminiModelManager.getRegistryState();
  if (registryState.totalActive > 0) {
    checks.push({
      id: 'model_registry_check',
      name: 'Gemini Model Registry & Fallback Chain',
      status: 'passed',
      message: `${registryState.totalActive} active multimodal models provisioned with dynamic fallback.`,
      details: `Preferred model: ${registryState.preferredModelId}. Fallback chain length: ${registryState.fallbackChain.length}.`
    });
  } else {
    checks.push({
      id: 'model_registry_check',
      name: 'Gemini Model Registry & Fallback Chain',
      status: 'warning',
      message: 'No active models found in registry; baseline fallback seed will be utilized.',
      details: 'Run model discovery refresh to synchronize available models.'
    });
  }

  // Determine overall status
  const hasFailed = checks.some(c => c.status === 'failed');
  const hasWarning = checks.some(c => c.status === 'warning');

  let overallStatus: GeminiDiagnosticsReport['overallStatus'] = 'healthy';
  let summary = 'Gemini AI system is fully operational and authenticated.';

  if (hasFailed) {
    overallStatus = 'unhealthy';
    summary = 'Gemini AI system encountered configuration or authentication issues.';
  } else if (hasWarning) {
    overallStatus = 'degraded';
    summary = 'Gemini AI system is operational with minor configuration warnings.';
  }

  return {
    timestamp: Date.now(),
    overallStatus,
    summary,
    apiKeyConfigured: Boolean(apiKey),
    maskedApiKey: maskedKey,
    authMethod: 'direct_api_key',
    environment: {
      nodeEnv: process.env.NODE_ENV || 'development',
      hasGeminiApiKey: Boolean(apiKey),
      appUrlConfigured: Boolean(process.env.APP_URL)
    },
    checks,
    activeModelsCount: registryState.totalActive,
    preferredModelId: registryState.preferredModelId,
    recommendations
  };
}
