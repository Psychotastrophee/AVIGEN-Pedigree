import type { ToolEvent } from './tools.js';

/** One event in the NDJSON stream the chat widget reads. */
export type StreamEvent =
  | ToolEvent
  | { type: 'text'; text: string }
  | { type: 'done' }
  | { type: 'error'; message: string };

/** Everything a provider needs to answer one visitor turn. */
export type ChatContext = {
  /** The visible conversation, starting and ending with the visitor. */
  visible: Array<{ role: 'user' | 'assistant'; content: string }>;
  viewer: Express.Request['authUser'];
  send: (event: StreamEvent) => void;
  signal: AbortSignal;
};

export const MAX_TOOL_ROUNDS = 8;

export const NOTES = {
  separator: '\n\n',
  tooLong: '\n\n(I had to stop there — ask me to continue.)',
  toolCutOff: '\n\n(That answer ran too long. Please ask a narrower question.)',
  tooManyRounds:
    '\n\nI looked up a lot of records but couldn’t finish. Could you narrow the question?',
  refused: 'Sorry, I can’t help with that.',
};

/**
 * Streams text to the widget, putting a paragraph break between the text of
 * separate model rounds (before and after a tool lookup).
 */
export function textWriter(send: ChatContext['send']) {
  let wroteText = false;
  let startedRound = false;
  return {
    newRound() {
      startedRound = false;
    },
    write(delta: string) {
      if (!delta) return;
      if (!startedRound && wroteText) send({ type: 'text', text: NOTES.separator });
      startedRound = true;
      wroteText = true;
      send({ type: 'text', text: delta });
    },
    get wroteText() {
      return wroteText;
    },
    get startedRound() {
      return startedRound;
    },
  };
}

/** An error whose message is safe and useful to show visitors. */
export class AssistantError extends Error {}
