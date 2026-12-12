import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { route, HttpError } from '../lib/http.js';
import { assistantConfig } from '../assistant/config.js';
import { AssistantError, type StreamEvent } from '../assistant/chat.js';
import { anthropicErrorMessage, runAnthropic } from '../assistant/anthropic.js';
import { runOpenAICompatible } from '../assistant/openaiCompatible.js';

const router = Router();

/** True when an AI provider is configured (see assistant/config.ts). */
export const assistantEnabled = () => assistantConfig() !== null;

// Visible conversation only: the browser keeps the text of each turn and sends it back.
const chatInput = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(4000),
      }),
    )
    .min(1)
    .max(30)
    .refine((m) => m[0].role === 'user' && m[m.length - 1].role === 'user', {
      message: 'The conversation must start and end with a visitor message.',
    })
    .refine((m) => m.every((x, i) => i === 0 || x.role !== m[i - 1].role), {
      message: 'Messages must alternate between visitor and assistant.',
    })
    .refine((m) => m.reduce((n, x) => n + x.content.length, 0) <= 40000, {
      message: 'The conversation is too long. Start a new chat.',
    }),
});

const chatLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'You are sending messages very quickly. Please wait a few minutes.' },
});

/**
 * A site-wide ceiling on assistant messages per day (UTC), so nobody can run
 * up the AI bill or burn the provider's quota for everyone. Per-visitor limits
 * alone don't stop many addresses working together. ASSISTANT_DAILY_LIMIT
 * overrides the default; 0 means no ceiling.
 */
const usage = { day: '', count: 0 };
export function takeDailySlot() {
  const configured = Number(process.env.ASSISTANT_DAILY_LIMIT ?? 500);
  const limit = Number.isFinite(configured) && configured >= 0 ? configured : 500;
  const today = new Date().toISOString().slice(0, 10);
  if (usage.day !== today) Object.assign(usage, { day: today, count: 0 });
  if (limit > 0 && usage.count >= limit) return false;
  usage.count += 1;
  return true;
}

router.get('/status', (_req, res) => res.json({ enabled: assistantEnabled() }));

function friendlyError(err: unknown) {
  if (err instanceof AssistantError) return err.message;
  return anthropicErrorMessage(err) ?? 'Something went wrong while answering. Please try again.';
}

router.post(
  '/chat',
  chatLimit,
  route(async (req, res) => {
    const config = assistantConfig();
    if (!config) throw new HttpError(503, 'The assistant is not set up on this server yet.');
    const { messages: visible } = chatInput.parse(req.body);
    const viewer = req.authUser;
    if (!takeDailySlot())
      throw new HttpError(
        429,
        'The assistant has answered as many questions as it can today. Please try again tomorrow.',
      );

    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    const send = (e: StreamEvent) => {
      if (!res.writableEnded) res.write(`${JSON.stringify(e)}\n`);
    };

    const abort = new AbortController();
    res.on('close', () => abort.abort());

    try {
      const ctx = { visible, viewer, send, signal: abort.signal };
      if (config.kind === 'anthropic') await runAnthropic(ctx, config.model);
      else await runOpenAICompatible(ctx, config);
      if (abort.signal.aborted) return;
      send({ type: 'done' });
    } catch (err) {
      if (abort.signal.aborted) return;
      console.error('[assistant]', err);
      send({ type: 'error', message: friendlyError(err) });
    } finally {
      res.end();
    }
  }),
);

export default router;
