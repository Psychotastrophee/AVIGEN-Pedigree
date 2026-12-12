import { API, ApiError } from './api';

export type AssistantEvent =
  | { type: 'text'; text: string }
  | { type: 'tool'; name: string; label: string }
  | { type: 'request'; id: string; birdName: string; duplicate: boolean }
  | { type: 'done' }
  | { type: 'error'; message: string };

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

/**
 * Turns the visible chat into the alternating user/assistant history the API
 * expects: empty or failed replies are dropped and back-to-back visitor
 * messages are merged.
 */
export function toHistory(turns: ChatTurn[]): ChatTurn[] {
  const out: ChatTurn[] = [];
  for (const turn of turns) {
    const content = turn.content.trim();
    if (!content) continue;
    const last = out[out.length - 1];
    if (last && last.role === turn.role) last.content += `\n\n${content}`;
    else out.push({ role: turn.role, content });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out.slice(-30);
}

/** Streams one assistant reply, calling `onEvent` for each newline-delimited JSON event. */
export async function streamChat(
  history: ChatTurn[],
  onEvent: (event: AssistantEvent) => void,
  signal: AbortSignal,
) {
  let res: Response;
  try {
    res = await fetch(`${API}/api/assistant/chat`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history }),
      signal,
    });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new ApiError(0, 'Cannot reach the assistant. Check your connection and try again.');
  }
  if (!res.ok || !res.body) {
    const json = await res.json().catch(() => ({}));
    throw new ApiError(res.status, json.error || 'The assistant could not answer right now.');
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        onEvent(JSON.parse(line) as AssistantEvent);
      } catch {
        // Ignore a malformed line rather than abandoning the whole reply.
      }
    }
    if (done) break;
  }
}
