import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useMatch } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUp,
  CheckCircle2,
  MessageSquarePlus,
  RotateCcw,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { get, type BirdDetail } from '../../lib/api';
import { streamChat, toHistory, type AssistantEvent } from '../../lib/assistant';
import { useCurrentUser } from '../../lib/useCurrentUser';
import RequestBirdDialog from '../RequestBirdDialog';
import Markdown from './Markdown';
import './assistant.css';

type Message = {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  activity?: string;
  requests?: Array<{ id: string; birdName: string; duplicate: boolean }>;
  error?: string;
};

const STORAGE_KEY = 'avigen-assistant-chat';

// Motion presets: a soft spring for things that arrive, a quick ease for things that leave.
const SPRING = { type: 'spring', stiffness: 380, damping: 30, mass: 0.8 } as const;
const PANEL = {
  hidden: { opacity: 0, scale: 0.55, y: 40, filter: 'blur(6px)' },
  shown: {
    opacity: 1,
    scale: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { ...SPRING, staggerChildren: 0.06, delayChildren: 0.08 },
  },
  gone: {
    opacity: 0,
    scale: 0.6,
    y: 30,
    filter: 'blur(4px)',
    transition: { duration: 0.2, ease: [0.4, 0, 1, 1] },
  },
} as const;
const SECTION = {
  hidden: { opacity: 0, y: 10 },
  shown: { opacity: 1, y: 0, transition: SPRING },
} as const;
const PROMPTS = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.05, delayChildren: 0.15 } },
} as const;
const PROMPT = {
  hidden: { opacity: 0, x: -12 },
  shown: { opacity: 1, x: 0, transition: SPRING },
} as const;
const GENERAL_PROMPTS = [
  'How do I read a pedigree chart?',
  'Which birds come from Belgium?',
  'What does the inbreeding coefficient mean?',
  'What will a dilute hen and a carrier cock produce?',
];

function loadChat(): Message[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]') as Message[];
    // A reply that was still streaming when the page closed is incomplete: drop its activity.
    return Array.isArray(saved) ? saved.map((m) => ({ ...m, activity: undefined })) : [];
  } catch {
    return [];
  }
}

export default function Assistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>(loadChat);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const cache = useQueryClient();
  const { data: me } = useCurrentUser();
  const user = me?.user;
  const { data: status } = useQuery({
    queryKey: ['assistant-status'],
    queryFn: () => get<{ enabled: boolean }>('/assistant/status'),
    staleTime: 5 * 60_000,
  });
  const enabled = status?.enabled ?? false;

  // On a bird's page, offer to explain that bird.
  const birdMatch = useMatch('/birds/:id/*');
  const birdId = birdMatch?.params.id;
  const { data: bird } = useQuery({
    queryKey: ['bird', birdId],
    queryFn: () => get<BirdDetail>(`/birds/${birdId}`),
    enabled: !!birdId && open,
  });

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
  }, [messages]);

  const countRef = useRef(messages.length);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const added = messages.length !== countRef.current;
    countRef.current = messages.length;
    list.scrollTo({ top: list.scrollHeight, behavior: added ? 'smooth' : 'auto' });
  }, [messages, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Escape closes the panel when focus is inside it.
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && panelRef.current?.contains(document.activeElement) && !requesting)
        setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, requesting]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const update = (id: number, change: (m: Message) => Message) =>
    setMessages((all) => all.map((m) => (m.id === id ? change(m) : m)));

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const now = Date.now();
    const userMessage: Message = { id: now, role: 'user', content };
    const reply: Message = { id: now + 1, role: 'assistant', content: '', activity: 'Thinking' };
    const history = toHistory([...messages, userMessage]);
    setMessages((all) => [...all, userMessage, reply]);
    setDraft('');
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await streamChat(
        history,
        (event: AssistantEvent) => {
          if (event.type === 'text')
            update(reply.id, (m) => ({
              ...m,
              content: m.content + event.text,
              activity: undefined,
            }));
          else if (event.type === 'tool')
            update(reply.id, (m) => ({ ...m, activity: event.label }));
          else if (event.type === 'request') {
            update(reply.id, (m) => ({ ...m, requests: [...(m.requests ?? []), event] }));
            cache.invalidateQueries({ queryKey: ['my-requests'] });
          } else if (event.type === 'error')
            update(reply.id, (m) => ({ ...m, error: event.message, activity: undefined }));
        },
        controller.signal,
      );
    } catch (err) {
      if (!controller.signal.aborted)
        update(reply.id, (m) => ({
          ...m,
          error: err instanceof Error ? err.message : 'The assistant could not answer.',
        }));
    } finally {
      update(reply.id, (m) => ({ ...m, activity: undefined }));
      setBusy(false);
      abortRef.current = null;
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(draft);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(draft);
    }
  }

  function reset() {
    abortRef.current?.abort();
    setMessages([]);
    setDraft('');
  }

  const prompts = bird
    ? [`Tell me about ${bird.name} (record ${bird.id}).`, ...GENERAL_PROMPTS.slice(0, 3)]
    : user
      ? ['Which of my birds still need review?', ...GENERAL_PROMPTS.slice(0, 3)]
      : GENERAL_PROMPTS;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            ref={panelRef}
            id="assistant-panel"
            className="assistant-panel"
            role="dialog"
            aria-label="AVIGEN assistant"
            variants={PANEL}
            initial="hidden"
            animate="shown"
            exit="gone"
          >
            <motion.header className="assistant-head" variants={SECTION}>
              <motion.span
                className="assistant-mark"
                aria-hidden="true"
                initial={{ rotate: -90, scale: 0.4 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ ...SPRING, delay: 0.12 }}
              >
                <Sparkles size={16} />
              </motion.span>
              <div>
                <strong>AVIGEN assistant</strong>
                <span>Ask about any bird in the directory</span>
              </div>
              <AnimatePresence>
                {messages.length > 0 && (
                  <motion.button
                    type="button"
                    className="icon-button"
                    onClick={reset}
                    aria-label="Start a new chat"
                    title="New chat"
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.5 }}
                    whileTap={{ rotate: -180 }}
                  >
                    <RotateCcw size={16} />
                  </motion.button>
                )}
              </AnimatePresence>
              <button
                type="button"
                className="icon-button"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
              >
                <X size={18} />
              </button>
            </motion.header>

            <motion.div
              className="assistant-log"
              ref={listRef}
              aria-live="polite"
              variants={SECTION}
            >
              {!enabled && status && (
                <motion.div className="assistant-offline" variants={SECTION}>
                  <strong>The assistant isn’t switched on yet</strong>
                  <p>
                    An administrator needs to connect it to Claude before it can answer questions.
                    In the meantime you can browse the <Link to="/birds">directory</Link> or ask the
                    team to add a missing bird.
                  </p>
                  <button
                    type="button"
                    className="button button-dark button-sm"
                    onClick={() => setRequesting(true)}
                  >
                    <MessageSquarePlus size={15} /> Request a bird
                  </button>
                </motion.div>
              )}
              {enabled && messages.length === 0 && (
                <motion.div
                  className="assistant-welcome"
                  variants={SECTION}
                  initial="hidden"
                  animate="shown"
                >
                  <p>
                    Hi{user ? ` ${user.name.split(' ')[0]}` : ''}! I can look up birds, trace their
                    ancestry, explain pairing odds and help you find your way around AVIGEN. If a
                    bird isn’t here, I can ask the team to add it.
                  </p>
                  <motion.div className="assistant-prompts" variants={PROMPTS}>
                    {prompts.map((p) => (
                      <motion.button
                        key={p}
                        type="button"
                        onClick={() => send(p)}
                        variants={PROMPT}
                        whileHover={{ x: 4 }}
                        whileTap={{ scale: 0.97 }}
                      >
                        {p}
                      </motion.button>
                    ))}
                  </motion.div>
                </motion.div>
              )}
              <AnimatePresence initial={false}>
                {messages.map((m, i) => (
                  <motion.div
                    key={m.id}
                    className={`assistant-msg assistant-msg-${m.role}`}
                    layout="position"
                    initial={{ opacity: 0, y: 14, scale: 0.94, x: m.role === 'user' ? 18 : -18 }}
                    animate={{ opacity: 1, y: 0, scale: 1, x: 0 }}
                    exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
                    transition={SPRING}
                    style={{ originX: m.role === 'user' ? 1 : 0, originY: 1 }}
                  >
                    {m.role === 'user' ? (
                      <p>{m.content}</p>
                    ) : (
                      <>
                        {m.content && (
                          <div
                            className={`assistant-md${
                              busy && i === messages.length - 1 && !m.activity
                                ? ' is-streaming'
                                : ''
                            }`}
                          >
                            <Markdown
                              text={m.content}
                              onNavigate={() => {
                                if (window.matchMedia('(max-width: 640px)').matches) setOpen(false);
                              }}
                            />
                          </div>
                        )}
                        <AnimatePresence mode="wait">
                          {m.activity && (
                            <motion.div
                              key={m.activity}
                              className="assistant-activity"
                              role="status"
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -6 }}
                              transition={{ duration: 0.18 }}
                            >
                              <span className="assistant-dots" aria-hidden="true">
                                <i />
                                <i />
                                <i />
                              </span>
                              <span className="assistant-activity-text">{m.activity}…</span>
                            </motion.div>
                          )}
                        </AnimatePresence>
                        {m.requests?.map((r) => (
                          <motion.div
                            className="assistant-request"
                            key={r.id}
                            initial={{ opacity: 0, scale: 0.85, y: 8 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                          >
                            <motion.span
                              className="assistant-request-icon"
                              initial={{ scale: 0, rotate: -45 }}
                              animate={{ scale: 1, rotate: 0 }}
                              transition={{
                                type: 'spring',
                                stiffness: 500,
                                damping: 14,
                                delay: 0.12,
                              }}
                            >
                              <CheckCircle2 size={16} aria-hidden="true" />
                            </motion.span>
                            <span>
                              {r.duplicate ? 'Already requested' : 'Request sent'}:{' '}
                              <b>{r.birdName}</b>
                              {user && (
                                <>
                                  {' · '}
                                  <Link to="/dashboard?tab=requests">Track it</Link>
                                </>
                              )}
                            </span>
                          </motion.div>
                        ))}
                        {m.error && (
                          <motion.div
                            className="assistant-error"
                            role="alert"
                            initial={{ opacity: 0, x: 0 }}
                            animate={{ opacity: 1, x: [0, -6, 6, -4, 4, 0] }}
                            transition={{ duration: 0.45 }}
                          >
                            {m.error}
                          </motion.div>
                        )}
                      </>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>

            <motion.form className="assistant-input" onSubmit={onSubmit} variants={SECTION}>
              <textarea
                ref={inputRef}
                rows={1}
                value={draft}
                maxLength={4000}
                disabled={!enabled}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={
                  enabled ? 'Ask about a bird, a pairing or the site…' : 'Assistant unavailable'
                }
                aria-label="Message the assistant"
              />
              <AnimatePresence mode="popLayout" initial={false}>
                {busy ? (
                  <motion.button
                    key="stop"
                    type="button"
                    className="assistant-send"
                    onClick={() => abortRef.current?.abort()}
                    aria-label="Stop answering"
                    title="Stop"
                    initial={{ scale: 0.4, rotate: -90, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    exit={{ scale: 0.4, rotate: 90, opacity: 0 }}
                    transition={SPRING}
                  >
                    <Square size={14} fill="currentColor" />
                  </motion.button>
                ) : (
                  <motion.button
                    key="send"
                    type="submit"
                    className="assistant-send"
                    disabled={!enabled || !draft.trim()}
                    aria-label="Send message"
                    initial={{ scale: 0.4, y: 10, opacity: 0 }}
                    animate={{ scale: 1, y: 0, opacity: 1 }}
                    exit={{ scale: 0.6, y: -16, opacity: 0 }}
                    whileTap={{ scale: 0.88 }}
                    transition={SPRING}
                  >
                    <ArrowUp size={18} />
                  </motion.button>
                )}
              </AnimatePresence>
            </motion.form>
            <motion.p className="assistant-foot" variants={SECTION}>
              Answers come from AVIGEN’s records and can still be wrong — check the bird’s page
              before you rely on them.
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        className={`assistant-launcher${open ? ' is-open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="assistant-panel"
        aria-label={open ? 'Close assistant' : 'Open the AVIGEN assistant'}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.92 }}
        transition={SPRING}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={open ? 'close' : 'open'}
            className="assistant-launcher-icon"
            initial={{ rotate: open ? -90 : 90, scale: 0.3, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: open ? 90 : -90, scale: 0.3, opacity: 0 }}
            transition={SPRING}
          >
            {open ? <X size={22} /> : <Sparkles size={22} />}
          </motion.span>
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {!open && (
            <motion.span
              key="label"
              className="assistant-launcher-label"
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={{ opacity: 0, width: 0 }}
              transition={SPRING}
            >
              Ask AVIGEN
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      <RequestBirdDialog open={requesting} onClose={() => setRequesting(false)} />
    </>
  );
}
