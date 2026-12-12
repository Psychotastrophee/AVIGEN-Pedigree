/**
 * Which AI service answers the chat. Set in .env:
 *
 *   AI_PROVIDER  anthropic (Claude) or any OpenAI-compatible service:
 *                openai, gemini, groq, mistral, deepseek, openrouter, together,
 *                ollama, lmstudio, or custom (with AI_BASE_URL).
 *   AI_API_KEY   the key from that service (not needed for ollama / lmstudio).
 *   AI_MODEL     the model to use. Required for every provider except anthropic.
 *   AI_BASE_URL  optional; overrides the preset address, required for custom.
 *   AI_FALLBACK_MODELS  optional, comma-separated: models of the same service to
 *                switch to when AI_MODEL's quota runs out (free tiers have a
 *                separate daily allowance per model).
 *
 * Existing setups keep working: without AI_PROVIDER, ANTHROPIC_API_KEY,
 * ANTHROPIC_AUTH_TOKEN or ASSISTANT_ENABLED=true (after `ant auth login`) select
 * Claude. ASSISTANT_ENABLED=false always turns the assistant off.
 */
export type AssistantConfig =
  | { kind: 'anthropic'; model: string }
  | {
      kind: 'openai-compatible';
      provider: string;
      baseUrl: string;
      apiKey?: string;
      model: string;
      fallbackModels: string[];
    };

export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-5';

/** OpenAI-compatible endpoints of common providers. */
export const PROVIDER_URLS: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
  groq: 'https://api.groq.com/openai/v1',
  mistral: 'https://api.mistral.ai/v1',
  deepseek: 'https://api.deepseek.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  together: 'https://api.together.xyz/v1',
  ollama: 'http://localhost:11434/v1',
  lmstudio: 'http://localhost:1234/v1',
};
const LOCAL = new Set(['ollama', 'lmstudio']);

const env = (name: string) => process.env[name]?.trim() || undefined;

/** Explains a configuration mistake in the server log, once per message. */
const warned = new Set<string>();
function warn(message: string) {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(`[assistant] ${message}`);
}

/** The active configuration, or null when the assistant is off or not fully set up. */
export function assistantConfig(): AssistantConfig | null {
  if (env('ASSISTANT_ENABLED') === 'false') return null;
  const provider = env('AI_PROVIDER')?.toLowerCase();

  if (!provider || provider === 'anthropic' || provider === 'claude') {
    const hasClaude =
      !!env('ANTHROPIC_API_KEY') ||
      !!env('ANTHROPIC_AUTH_TOKEN') ||
      env('ASSISTANT_ENABLED') === 'true' ||
      // AI_PROVIDER=anthropic with AI_API_KEY is accepted too.
      (!!provider && !!env('AI_API_KEY'));
    if (!hasClaude) return null;
    return { kind: 'anthropic', model: env('AI_MODEL') ?? DEFAULT_ANTHROPIC_MODEL };
  }

  const baseUrl = (env('AI_BASE_URL') ?? PROVIDER_URLS[provider])?.replace(/\/+$/, '');
  if (!baseUrl) {
    warn(`AI_PROVIDER=${provider} needs AI_BASE_URL (the service's OpenAI-compatible address).`);
    return null;
  }
  const apiKey = env('AI_API_KEY');
  if (!apiKey && !LOCAL.has(provider) && provider !== 'custom') {
    warn(`AI_PROVIDER=${provider} needs AI_API_KEY.`);
    return null;
  }
  const model = env('AI_MODEL');
  if (!model) {
    warn(`AI_PROVIDER=${provider} needs AI_MODEL (a model name from that service).`);
    return null;
  }
  const fallbackModels = (env('AI_FALLBACK_MODELS') ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter((m) => m && m !== model);
  return { kind: 'openai-compatible', provider, baseUrl, apiKey, model, fallbackModels };
}
