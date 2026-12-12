import { afterEach, describe, expect, it, vi } from 'vitest';
import { runOpenAICompatible } from '../assistant/openaiCompatible.js';
import type { StreamEvent } from '../assistant/chat.js';

// A stand-in for the AI service: answers per model, recording which models were asked.
function fakeService(answers: Record<string, () => Response>) {
  const asked: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      const model = JSON.parse(String(init.body)).model as string;
      asked.push(model);
      return answers[model]();
    }),
  );
  return asked;
}
const dailyQuota = () =>
  new Response(
    JSON.stringify([
      {
        error: {
          code: 429,
          message:
            'Quota exceeded for metric: generate_content_free_tier_requests. Generate content requests per day limit exceeded on Free Tier.\nPlease retry in 10h58m49.2s.',
        },
      },
    ]),
    { status: 429 },
  );
const streamed = (text: string) =>
  new Response(
    `data: ${JSON.stringify({ choices: [{ delta: { content: text }, index: 0 }] })}\n\n` +
      `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop', index: 0 }] })}\n\n` +
      'data: [DONE]\n\n',
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  );

async function ask(settings: Parameters<typeof runOpenAICompatible>[1]) {
  const events: StreamEvent[] = [];
  let error: unknown;
  try {
    await runOpenAICompatible(
      {
        visible: [{ role: 'user', content: 'Hello' }],
        viewer: undefined,
        send: (e) => events.push(e),
        signal: new AbortController().signal,
      },
      settings,
    );
  } catch (e) {
    error = e;
  }
  const text = events.map((e) => (e.type === 'text' ? e.text : '')).join('');
  return { text, error };
}

vi.spyOn(console, 'warn').mockImplementation(() => {});
vi.spyOn(console, 'error').mockImplementation(() => {});
afterEach(() => vi.unstubAllGlobals());

describe('assistant quota handling', () => {
  it('switches to a backup model when the main one has used its daily quota', async () => {
    const asked = fakeService({ main: dailyQuota, backup: () => streamed('Hi from backup') });
    const settings = {
      provider: 'gemini',
      baseUrl: 'https://ai.example/v1',
      apiKey: 'k',
      model: 'main',
      fallbackModels: ['backup'],
    };
    expect((await ask(settings)).text).toBe('Hi from backup');
    expect(asked).toEqual(['main', 'backup']);
    // The spent model is remembered, so the next question goes straight to the backup.
    expect((await ask(settings)).text).toBe('Hi from backup');
    expect(asked).toEqual(['main', 'backup', 'backup']);
  });

  it('explains a used-up daily allowance instead of saying "busy"', async () => {
    fakeService({ solo: dailyQuota });
    const { error } = await ask({
      provider: 'gemini',
      baseUrl: 'https://ai.example/v1',
      apiKey: 'k',
      model: 'solo',
    });
    expect(String((error as Error).message)).toMatch(/today’s free allowance/);
  });
});
