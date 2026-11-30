/**
 * Retrieves the effective Gemini API key from process.env.GEMINI_API_KEY.
 * Strips surrounding quotes/whitespace and ignores placeholder values.
 */
export function getEffectiveGeminiApiKey(): string {
  const raw = process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.trim() : '';
  const cleaned = raw.replace(/^['"]|['"]$/g, '').trim();
  if (!cleaned) return '';

  const lower = cleaned.toLowerCase();
  if (
    lower === 'undefined' ||
    lower === 'null' ||
    lower === 'my_gemini_api_key' ||
    lower === 'your_api_key' ||
    lower === 'your_gemini_api_key'
  ) {
    return '';
  }

  return cleaned;
}

/**
 * Safely masks an API key or token for logging and UI display
 */
export function maskSecret(secret?: string | null): string {
  if (!secret || typeof secret !== 'string') return 'Not Configured';
  const trimmed = secret.trim();
  if (trimmed.length <= 8) return '********';
  return `${trimmed.substring(0, 6)}...${trimmed.substring(trimmed.length - 4)}`;
}
