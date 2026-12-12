import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Send, X } from 'lucide-react';
import { post } from '../lib/api';
import { useCurrentUser } from '../lib/useCurrentUser';
import type { BirdRequest } from '../lib/requests';

/**
 * A modal form for asking the team to add a bird that is not in the directory.
 * Uses the native <dialog> element, which traps focus and closes on Escape.
 */
export default function RequestBirdDialog({
  open,
  initialName = '',
  onClose,
}: {
  open: boolean;
  initialName?: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { data } = useCurrentUser();
  const user = data?.user;
  const cache = useQueryClient();
  const [form, setForm] = useState({
    birdName: initialName,
    ringNumber: '',
    details: '',
    contactName: '',
    contactEmail: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<(BirdRequest & { duplicate: boolean }) | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Start fresh each time the dialog opens, carrying over the name being searched for.
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  if (open && openedFor !== initialName) {
    setOpenedFor(initialName);
    setForm({
      birdName: initialName,
      ringNumber: '',
      details: '',
      contactName: '',
      contactEmail: '',
    });
    setError('');
    setSent(null);
  }
  if (!open && openedFor !== null) setOpenedFor(null);

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await post<BirdRequest & { duplicate: boolean }>('/requests', form);
      setSent(result);
      cache.invalidateQueries({ queryKey: ['my-requests'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The request could not be sent.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className="request-dialog"
      aria-labelledby="request-dialog-title"
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop (the dialog element itself) closes it.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="request-dialog-body">
        <div className="request-dialog-head">
          <div>
            <div className="eyebrow">Request a bird</div>
            <h2 id="request-dialog-title">Can’t find a bird?</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {sent ? (
          <div className="request-dialog-done" role="status">
            <CheckCircle2 size={36} aria-hidden="true" />
            <strong>
              {sent.duplicate ? 'You’ve already asked for this bird' : 'Request sent'}
            </strong>
            <p>
              Our team will look for a reliable pedigree for <b>{sent.birdName}</b> and add it to
              the directory once it has been checked.
              {user ? (
                <>
                  {' '}
                  You can follow its progress on{' '}
                  <Link to="/dashboard?tab=requests">your dashboard</Link>.
                </>
              ) : (
                ' We’ll email you when there’s news.'
              )}
            </p>
            <button type="button" className="button button-dark" onClick={onClose}>
              Done
            </button>
          </div>
        ) : (
          <form className="stack-form" onSubmit={submit}>
            <p className="muted">
              Tell us which bird you’re looking for. An administrator will check the request and add
              the bird once its pedigree can be verified.
            </p>
            <label>
              <span>Bird name</span>
              <input
                required
                minLength={2}
                maxLength={120}
                value={form.birdName}
                onChange={(e) => set('birdName')(e.target.value)}
                placeholder="e.g. Golden Prince"
              />
            </label>
            <label>
              <span>
                Ring number <span className="optional">(optional)</span>
              </span>
              <input
                maxLength={100}
                value={form.ringNumber}
                onChange={(e) => set('ringNumber')(e.target.value)}
                placeholder="e.g. BE 16-3107401"
              />
            </label>
            <label>
              <span>
                Anything else that helps <span className="optional">(optional)</span>
              </span>
              <textarea
                rows={3}
                maxLength={2000}
                value={form.details}
                onChange={(e) => set('details')(e.target.value)}
                placeholder="Loft or breeder, country, parents, where you saw it…"
              />
            </label>
            {!user && (
              <div className="form-grid">
                <label>
                  <span>
                    Your name <span className="optional">(optional)</span>
                  </span>
                  <input
                    maxLength={120}
                    autoComplete="name"
                    value={form.contactName}
                    onChange={(e) => set('contactName')(e.target.value)}
                  />
                </label>
                <label>
                  <span>Email for updates</span>
                  <input
                    required
                    type="email"
                    maxLength={180}
                    autoComplete="email"
                    value={form.contactEmail}
                    onChange={(e) => set('contactEmail')(e.target.value)}
                  />
                </label>
              </div>
            )}
            {error && (
              <div role="alert" className="alert alert-error">
                {error}
              </div>
            )}
            <div className="form-actions">
              <button type="button" className="button button-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="button button-dark" disabled={busy}>
                <Send size={16} /> {busy ? 'Sending…' : 'Send request'}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
