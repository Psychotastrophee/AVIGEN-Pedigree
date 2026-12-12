import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Inbox, Search } from 'lucide-react';
import { get, patch, type Paginated } from '../lib/api';
import {
  REQUEST_STATUSES,
  requestStatusText,
  type AdminBirdRequest,
  type BirdRequestStatus,
} from '../lib/requests';
import { Empty, ErrorBlock, Loading } from './Common';
import RequestStatusPill from './RequestStatusPill';

/** Administrator queue of visitors' requests for birds that are missing from the directory. */
export default function RequestsAdmin() {
  const cache = useQueryClient();
  const [status, setStatus] = useState<BirdRequestStatus | ''>('OPEN');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-requests', status],
    queryFn: () => get<Paginated<AdminBirdRequest>>(`/admin/requests?status=${status}`),
  });

  async function update(r: AdminBirdRequest, next: BirdRequestStatus) {
    setBusy(r.id);
    setMessage('');
    try {
      const note = notes[r.id];
      await patch(`/admin/requests/${r.id}`, {
        status: next,
        ...(note !== undefined ? { adminNote: note } : {}),
      });
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['admin-requests'] }),
        cache.invalidateQueries({ queryKey: ['admin-stats'] }),
        cache.invalidateQueries({ queryKey: ['admin-audit'] }),
      ]);
      setMessage(`“${r.birdName}” marked as ${requestStatusText[next].toLowerCase()}.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'The request could not be updated.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="dashboard-section-heading">
        <h2>Bird requests</h2>
        <label className="compact-label">
          Show
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as BirdRequestStatus | '')}
          >
            <option value="">All requests</option>
            {REQUEST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {requestStatusText[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {message && (
        <div className="alert alert-info" role="status">
          {message}
        </div>
      )}
      {isLoading ? (
        <Loading />
      ) : error ? (
        <ErrorBlock error={error} />
      ) : data?.items.length ? (
        <div className="admin-record-list">
          {data.items.map((r) => {
            const contact = r.user?.email ?? r.contactEmail;
            return (
              <div className="admin-record" key={r.id}>
                <div className="admin-record-top">
                  <div>
                    <strong>{r.birdName}</strong>
                    <p>
                      {r.ringNumber ? `Ring ${r.ringNumber} · ` : ''}
                      {new Date(r.createdAt).toLocaleString()} ·{' '}
                      {r.source === 'ASSISTANT' ? (
                        <span className="request-source">
                          <Bot size={13} aria-hidden="true" /> via assistant
                        </span>
                      ) : (
                        'via request form'
                      )}
                    </p>
                    <p>
                      From {r.user?.name ?? r.contactName ?? 'a visitor'}
                      {contact && (
                        <>
                          {' · '}
                          <a href={`mailto:${contact}`}>{contact}</a>
                        </>
                      )}
                      {r.user ? ' (account)' : ''}
                    </p>
                  </div>
                  <RequestStatusPill status={r.status} />
                </div>
                {r.details && <p className="request-details">{r.details}</p>}
                <textarea
                  rows={2}
                  aria-label={`Note to the requester about ${r.birdName}`}
                  placeholder="Note shown to the requester (optional)"
                  value={notes[r.id] ?? r.adminNote ?? ''}
                  onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                />
                <div className="admin-actions">
                  <Link
                    className="button button-ghost button-sm"
                    to={`/birds?q=${encodeURIComponent(r.ringNumber || r.birdName)}`}
                  >
                    <Search size={15} /> Check directory
                  </Link>
                  {REQUEST_STATUSES.filter((s) => s !== r.status).map((s) => (
                    <button
                      key={s}
                      className={`button button-sm ${s === 'ADDED' ? 'button-dark' : 'button-outline'}`}
                      disabled={busy === r.id}
                      onClick={() => update(r, s)}
                    >
                      {s === 'OPEN' ? 'Reopen' : `Mark ${requestStatusText[s].toLowerCase()}`}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty
          title={
            status ? `No ${requestStatusText[status].toLowerCase()} requests` : 'No requests yet'
          }
          description="Requests from the directory and the assistant appear here."
        />
      )}
      {data && data.total > data.pageSize && (
        <p className="muted small">
          <Inbox size={14} aria-hidden="true" /> Showing the newest {data.pageSize} of {data.total}.
        </p>
      )}
    </>
  );
}
