import { GoogleGenAI } from '@google/genai';
import { getEffectiveGeminiApiKey } from './geminiApiKeyHelper';

/**
 * Shared server-side GoogleGenAI client factory.
 * Reads GEMINI_API_KEY exclusively from the server environment and sets the
 * standard aistudio-build User-Agent header on every request.
 */
export function createServerGeminiClient(apiKeyOverride?: string): GoogleGenAI {
  const apiKey = apiKeyOverride ?? getEffectiveGeminiApiKey();
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}
