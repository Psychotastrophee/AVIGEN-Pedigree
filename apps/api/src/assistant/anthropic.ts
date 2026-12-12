import Anthropic from '@anthropic-ai/sdk';
import { ASSISTANT_SYSTEM_PROMPT, visitorContext } from './prompt.js';
import { runTool, toolDefinitions } from './tools.js';
import { MAX_TOOL_ROUNDS, NOTES, textWriter, type ChatContext } from './chat.js';

// Models that accept server-side fallbacks for declined requests.
const FALLBACK_MODELS = new Set([
  'claude-fable-5-2',
  'claude-fable-5-1',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
]);
// Older models that reject the effort setting.
const NO_EFFORT = /^claude-(3|haiku-4|sonnet-4-5|opus-4-[0-5]\b)/;

let client: Anthropic | null = null;
// ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN / an `ant auth login` profile are read by the SDK;
// AI_API_KEY is the provider-neutral name for the same key.
const getClient = () =>
  (client ??=
    !process.env.ANTHROPIC_API_KEY && process.env.AI_API_KEY
      ? new Anthropic({ apiKey: process.env.AI_API_KEY })
      : new Anthropic());

export function anthropicErrorMessage(err: unknown) {
  if (
    err instanceof Anthropic.AuthenticationError ||
    err instanceof Anthropic.PermissionDeniedError
  )
    return 'The assistant’s API credentials were rejected. An administrator needs to update them.';
  if (err instanceof Anthropic.NotFoundError)
    return 'The assistant’s model is not available. An administrator needs to check AI_MODEL.';
  if (err instanceof Anthropic.RateLimitError)
    return 'The assistant is busy right now. Please try again in a minute.';
  if (err instanceof Anthropic.APIConnectionError)
    return 'The assistant could not reach its service. Please try again.';
  if (err instanceof Anthropic.APIError && err.status === 529)
    return 'The assistant is overloaded right now. Please try again shortly.';
  return null;
}

/** Claude via the Messages API: a streaming tool loop over the AVIGEN tools. */
export async function runAnthropic(ctx: ChatContext, model: string) {
  const { viewer, send, signal } = ctx;
  const messages: Anthropic.Beta.BetaMessageParam[] = ctx.visible.map((m) => ({
    role: m.role,
    content: m.content,
  }));
  const out = textWriter(send);
  let parseRetries = 0;

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    if (signal.aborted) return;
    out.newRound();
    const stream = getClient().beta.messages.stream(
      {
        model,
        max_tokens: 64000,
        ...(NO_EFFORT.test(model) ? {} : { output_config: { effort: 'medium' as const } }),
        // On a policy decline the API retries the request on a suitable fallback model.
        ...(FALLBACK_MODELS.has(model)
          ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
          : {}),
        cache_control: { type: 'ephemeral' },
        system: [
          { type: 'text', text: ASSISTANT_SYSTEM_PROMPT },
          { type: 'text', text: visitorContext(viewer) },
        ],
        tools: toolDefinitions,
        messages,
      },
      { signal },
    );
    stream.on('text', (delta) => out.write(delta));

    let message: Anthropic.Beta.BetaMessage;
    try {
      message = await stream.finalMessage();
      parseRetries = 0;
    } catch (err) {
      // A tool input that could not be parsed, or a dropped connection, is retried; API errors are not.
      if (err instanceof Anthropic.APIError || signal.aborted || parseRetries++ >= 2) throw err;
      round--;
      continue;
    }

    if (message.stop_reason === 'refusal') {
      if (!out.startedRound) out.write(NOTES.refused);
      return;
    }
    if (message.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: message.content });
      continue;
    }
    const calls = message.content.filter(
      (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use',
    );
    if (calls.length === 0) {
      if (message.stop_reason === 'max_tokens') send({ type: 'text', text: NOTES.tooLong });
      return;
    }
    // A tool call cut off at the token limit can look complete; never run it.
    if (message.stop_reason === 'max_tokens') {
      send({ type: 'text', text: NOTES.toolCutOff });
      return;
    }
    if (round === MAX_TOOL_ROUNDS) {
      send({ type: 'text', text: NOTES.tooManyRounds });
      return;
    }
    messages.push({ role: 'assistant', content: message.content });
    const results = await Promise.all(
      calls.map(async (call) => {
        const result = await runTool(call.name, call.input, viewer, send);
        return {
          type: 'tool_result' as const,
          tool_use_id: call.id,
          content: result.content,
          ...(result.isError ? { is_error: true } : {}),
        };
      }),
    );
    messages.push({ role: 'user', content: results });
  }
}
