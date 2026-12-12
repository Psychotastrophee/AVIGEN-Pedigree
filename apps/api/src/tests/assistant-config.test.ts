import { afterEach, describe, expect, it, vi } from 'vitest';
import { assistantConfig, DEFAULT_ANTHROPIC_MODEL } from '../assistant/config.js';

const KEYS = [
  'AI_PROVIDER',
  'AI_API_KEY',
  'AI_MODEL',
  'AI_BASE_URL',
  'AI_FALLBACK_MODELS',
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'ASSISTANT_ENABLED',
];
function withEnv(values: Record<string, string>) {
  for (const k of KEYS) vi.stubEnv(k, values[k] ?? '');
  return assistantConfig();
}
vi.spyOn(console, 'warn').mockImplementation(() => {});
afterEach(() => vi.unstubAllEnvs());

describe('assistant provider settings', () => {
  it('is off with nothing configured', () => {
    expect(withEnv({})).toBeNull();
  });

  it('keeps the original Claude setups working', () => {
    expect(withEnv({ ANTHROPIC_API_KEY: 'k' })).toEqual({
      kind: 'anthropic',
      model: DEFAULT_ANTHROPIC_MODEL,
    });
    expect(withEnv({ ASSISTANT_ENABLED: 'true' })?.kind).toBe('anthropic');
    expect(
      withEnv({ AI_PROVIDER: 'anthropic', AI_API_KEY: 'k', AI_MODEL: 'claude-haiku-5-5' }),
    ).toEqual({ kind: 'anthropic', model: 'claude-haiku-5-5' });
  });

  it('uses the preset address for known providers', () => {
    expect(withEnv({ AI_PROVIDER: 'Groq', AI_API_KEY: 'k', AI_MODEL: 'm' })).toEqual({
      kind: 'openai-compatible',
      provider: 'groq',
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: 'k',
      model: 'm',
      fallbackModels: [],
    });
  });

  it('reads backup models, ignoring blanks and the main model', () => {
    expect(
      withEnv({
        AI_PROVIDER: 'gemini',
        AI_API_KEY: 'k',
        AI_MODEL: 'main',
        AI_FALLBACK_MODELS: ' backup-1, ,main,backup-2 ',
      }),
    ).toMatchObject({ model: 'main', fallbackModels: ['backup-1', 'backup-2'] });
  });

  it('accepts any OpenAI-compatible address and local models without a key', () => {
    expect(
      withEnv({ AI_PROVIDER: 'custom', AI_BASE_URL: 'https://llm.example/v1/', AI_MODEL: 'm' }),
    ).toMatchObject({ baseUrl: 'https://llm.example/v1', apiKey: undefined });
    expect(withEnv({ AI_PROVIDER: 'ollama', AI_MODEL: 'm' })?.kind).toBe('openai-compatible');
  });

  it('stays off when a required setting is missing', () => {
    expect(withEnv({ AI_PROVIDER: 'openai', AI_MODEL: 'm' })).toBeNull();
    expect(withEnv({ AI_PROVIDER: 'gemini', AI_API_KEY: 'k' })).toBeNull();
    expect(withEnv({ AI_PROVIDER: 'custom', AI_MODEL: 'm' })).toBeNull();
  });

  it('can always be switched off', () => {
    expect(withEnv({ ASSISTANT_ENABLED: 'false', ANTHROPIC_API_KEY: 'k' })).toBeNull();
    expect(
      withEnv({
        ASSISTANT_ENABLED: 'false',
        AI_PROVIDER: 'openai',
        AI_API_KEY: 'k',
        AI_MODEL: 'm',
      }),
    ).toBeNull();
  });
});
