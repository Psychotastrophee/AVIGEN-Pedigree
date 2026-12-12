import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { get } from '../lib/api';
import type { BirdRequest } from '../lib/requests';
import { Empty, ErrorBlock, Loading } from './Common';
import RequestBirdDialog from './RequestBirdDialog';
import RequestStatusPill from './RequestStatusPill';

/** The signed-in breeder's requests for birds that are not in the directory yet. */
export default function MyRequests() {
  const [open, setOpen] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ['my-requests'],
    queryFn: () => get<{ items: BirdRequest[] }>('/requests/mine'),
  });
  return (
    <>
      <div className="dashboard-section-heading">
        <h2>Bird requests</h2>
        <button className="button button-dark button-sm" onClick={() => setOpen(true)}>
          <Plus size={16} /> Request a bird
        </button>
      </div>
      <p className="muted small">
        Ask the team to add a bird that isn’t in the directory yet. You can also ask the AVIGEN
        assistant to send a request for you.
      </p>
      {isLoading ? (
        <Loading />
      ) : error ? (
        <ErrorBlock error={error} />
      ) : data?.items.length ? (
        <div className="admin-record-list">
          {data.items.map((r) => (
            <div className="admin-record" key={r.id}>
              <div className="admin-record-top">
                <div>
                  <strong>{r.birdName}</strong>
                  <p>
                    {r.ringNumber ? `Ring ${r.ringNumber} · ` : ''}
                    Requested {new Date(r.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <RequestStatusPill status={r.status} />
              </div>
              {r.details && <p className="request-details">{r.details}</p>}
              {r.adminNote && (
                <p className="request-note">
                  <b>Note from the team:</b> {r.adminNote}
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="No requests yet"
          description="When you ask for a missing bird, you can follow its progress here."
        />
      )}
      <RequestBirdDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
