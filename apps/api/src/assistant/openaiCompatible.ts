import { ASSISTANT_SYSTEM_PROMPT, visitorContext } from './prompt.js';
import { runTool, toolDefinitions } from './tools.js';
import { AssistantError, MAX_TOOL_ROUNDS, NOTES, textWriter, type ChatContext } from './chat.js';

/**
 * Any service that speaks the OpenAI Chat Completions format (OpenAI, Gemini,
 * Groq, Mistral, DeepSeek, OpenRouter, Together, Ollama, LM Studio, ...).
 * Same tools and rules as the Claude path; only the wire format differs.
 */
type ToolCall = {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
  // Vendor data that must be sent back unchanged with the call, such as
  // Gemini 3's thought signature (extra_content.google.thought_signature).
  extra_content?: unknown;
};
type Message =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

type Delta = {
  content?: string | null;
  tool_calls?: Array<{
    index?: number;
    id?: string;
    function?: { name?: string; arguments?: string };
    extra_content?: unknown;
  }>;
};
type Chunk = {
  choices?: Array<{ delta?: Delta; finish_reason?: string | null }>;
  error?: { message?: string };
};

const tools = toolDefinitions.map((t) => ({
  type: 'function' as const,
  function: { name: t.name, description: t.description, parameters: t.input_schema },
}));

export type OpenAICompatibleSettings = {
  provider: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
  fallbackModels?: string[];
};

/** Turns an HTTP failure from the service into a message visitors can read. */
function httpError(status: number, body: string, settings: OpenAICompatibleSettings) {
  console.error(
    `[assistant] ${settings.provider} returned ${status}: ${body.replace(/\s+/g, ' ').slice(0, 800)}`,
  );
  const text = body.toLowerCase();
  if (status === 429 && isDailyQuota(body))
    return new AssistantError(
      settings.fallbackModels?.length
        ? 'The assistant has used up today’s allowance from its AI service on every configured model. It will work again later today.'
        : 'The assistant has used up today’s free allowance from its AI service. It will work again later today. (Administrators: add AI_FALLBACK_MODELS, choose another AI_MODEL, or enable billing with the provider.)',
    );
  if (status === 401 || status === 403)
    return new AssistantError(
      'The assistant’s API key was rejected. An administrator needs to update AI_API_KEY.',
    );
  if (status === 404 || text.includes('model_not_found') || text.includes('does not exist'))
    return new AssistantError(
      'The assistant’s model was not found. An administrator needs to check AI_MODEL.',
    );
  if (status === 429)
    return new AssistantError('The assistant is busy right now. Please try again in a minute.');
  if (text.includes('tool') && (text.includes('support') || text.includes('not available')))
    return new AssistantError(
      'The configured model cannot look up records (it has no tool support). An administrator needs to choose another AI_MODEL.',
    );
  if (status >= 500)
    return new AssistantError('The assistant’s service is having problems. Please try again.');
  return new AssistantError('Something went wrong while answering. Please try again.');
}

/** Seconds to wait before retrying a 429, if the service asks for a short wait (≤ 12 s). */
function retryDelay(response: Response, body: string) {
  const header = Number(response.headers.get('retry-after'));
  const hinted = Number(
    /"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(body)?.[1] ??
      /retry in (\d+(?:\.\d+)?)s/i.exec(body)?.[1],
  );
  const seconds = Number.isFinite(header) && header > 0 ? header : hinted;
  return Number.isFinite(seconds) && seconds > 0 && seconds <= 12 ? seconds : null;
}

/** A "per day" quota error, as opposed to a short per-minute limit. */
const isDailyQuota = (body: string) => /per ?day|PerDay|daily/i.test(body);

/** "Please retry in 10h58m49s" → seconds, or null. */
function retryAfterSeconds(body: string) {
  const m = /retry in ((?:\d+h)?(?:\d+m)?(?:\d+(?:\.\d+)?s)?)/i.exec(body)?.[1];
  if (!m) return null;
  const part = (unit: string) => Number(new RegExp(`(\\d+(?:\\.\\d+)?)${unit}`).exec(m)?.[1] ?? 0);
  const total = part('h') * 3600 + part('m') * 60 + part('s');
  return total > 0 ? total : null;
}

/**
 * Models whose quota has run out, and until when. Kept for the life of the
 * server so later questions go straight to a model that still has allowance.
 */
const exhausted = new Map<string, number>();
function available(models: string[]) {
  const now = Date.now();
  return models.filter((m) => (exhausted.get(m) ?? 0) <= now);
}

const sleep = (seconds: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    const timer = setTimeout(done, seconds * 1000);
    signal.addEventListener('abort', () => (clearTimeout(timer), done()), { once: true });
  });

/** Reads a server-sent-events body and yields each JSON `data:` payload. */
async function* sse(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let end: number;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, end).trim();
      buffer = buffer.slice(end + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      try {
        yield JSON.parse(data) as Chunk;
      } catch {
        // Keep-alive comments and partial vendor extras are skipped.
      }
    }
  }
}

export async function runOpenAICompatible(ctx: ChatContext, settings: OpenAICompatibleSettings) {
  const { viewer, send, signal } = ctx;
  const messages: Message[] = [
    { role: 'system', content: `${ASSISTANT_SYSTEM_PROMPT}\n\n${visitorContext(viewer)}` },
    ...ctx.visible.map((m) => ({ role: m.role, content: m.content })),
  ];
  const out = textWriter(send);

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    if (signal.aborted) return;
    out.newRound();

    let response: Response;
    for (let attempt = 0; ; attempt++) {
      const models = available([settings.model, ...(settings.fallbackModels ?? [])]);
      // Every model is out of allowance: say so without calling the service again.
      if (models.length === 0)
        throw httpError(429, 'quota exhausted per day (remembered)', settings);
      const model = models[0];
      try {
        response = await fetch(`${settings.baseUrl}/chat/completions`, {
          method: 'POST',
          signal,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
            ...(settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {}),
          },
          body: JSON.stringify({
            model,
            messages,
            tools,
            tool_choice: 'auto',
            stream: true,
          }),
        });
      } catch (err) {
        if (signal.aborted) return;
        console.error(`[assistant] could not reach ${settings.baseUrl}`, err);
        throw new AssistantError('The assistant could not reach its service. Please try again.');
      }
      if (response.ok && response.body) break;
      const body = await response.text().catch(() => '');
      if (response.status === 429) {
        // Free tiers allow only a few requests a minute. When the service says to
        // retry shortly, wait once rather than failing the visitor's question.
        const wait = attempt === 0 ? retryDelay(response, body) : null;
        if (wait !== null) {
          await sleep(wait, signal);
          if (signal.aborted) return;
          continue;
        }
        // Otherwise this model is out of allowance for a while: set it aside
        // and try the next configured model, if there is one.
        const seconds = retryAfterSeconds(body) ?? (isDailyQuota(body) ? 3600 : 60);
        exhausted.set(model, Date.now() + seconds * 1000);
        console.warn(
          `[assistant] ${model} is out of quota for ${Math.round(seconds / 60)} min${models.length > 1 ? `; switching to ${models[1]}` : ''}.`,
        );
        if (models.length > 1 && attempt < 6) continue;
      }
      throw httpError(response.status, body, settings);
    }

    let text = '';
    let finish: string | null = null;
    const calls = new Map<number, ToolCall>();
    for await (const chunk of sse(response.body)) {
      if (chunk.error) throw httpError(500, JSON.stringify(chunk.error), settings);
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      const delta = choice.delta ?? {};
      if (delta.content) {
        text += delta.content;
        out.write(delta.content);
      }
      for (const [n, part] of (delta.tool_calls ?? []).entries()) {
        const index = part.index ?? n;
        const call = calls.get(index) ?? {
          id: part.id ?? `call_${round}_${index}`,
          type: 'function' as const,
          function: { name: '', arguments: '' },
        };
        if (part.id) call.id = part.id;
        if (part.function?.name) call.function.name += part.function.name;
        if (part.function?.arguments) call.function.arguments += part.function.arguments;
        if (part.extra_content) call.extra_content = part.extra_content;
        calls.set(index, call);
      }
      if (choice.finish_reason) finish = choice.finish_reason;
    }
    if (signal.aborted) return;

    const toolCalls = [...calls.values()].filter((c) => c.function.name);
    if (toolCalls.length === 0) {
      // Some services add the reason, e.g. Gemini's "content_filter: PROHIBITED_CONTENT".
      if (finish?.startsWith('content_filter') && !out.startedRound) out.write(NOTES.refused);
      else if (finish === 'length') send({ type: 'text', text: NOTES.tooLong });
      return;
    }
    // Arguments cut off at the length limit can look complete; never run them.
    if (finish === 'length') {
      send({ type: 'text', text: NOTES.toolCutOff });
      return;
    }
    if (round === MAX_TOOL_ROUNDS) {
      send({ type: 'text', text: NOTES.tooManyRounds });
      return;
    }

    messages.push({ role: 'assistant', content: text || null, tool_calls: toolCalls });
    for (const call of toolCalls) {
      let input: unknown;
      let content: string;
      try {
        input = call.function.arguments ? JSON.parse(call.function.arguments) : {};
        content = (await runTool(call.function.name, input, viewer, send)).content;
      } catch {
        content = JSON.stringify({ INVALID_JSON: 'The tool arguments were not valid JSON.' });
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content });
    }
  }
}
