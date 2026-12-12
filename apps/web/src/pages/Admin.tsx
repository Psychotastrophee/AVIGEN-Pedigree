import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck,
  Users,
  Bird,
  ClipboardCheck,
  FileClock,
  Plus,
  Check,
  X,
  FileEdit,
  Archive,
  ArrowLeft,
  Inbox,
} from 'lucide-react';
import { useCurrentUser } from '../lib/useCurrentUser';
import { useTabDirection } from '../lib/motion';
import TabIndicator from '../components/TabIndicator';
import { sexText } from '../lib/format';
import BirdForm from '../components/BirdForm';
import GenotypeEditor from '../components/GenotypeEditor';
import RequestsAdmin from '../components/RequestsAdmin';
import UserAvatar from '../components/UserAvatar';
import { Loading, ErrorBlock, SectionHeader, Status, Empty } from '../components/Common';
import {
  get,
  post,
  patch,
  del as requestDelete,
  type BirdDetail,
  type BirdSummary,
  type Paginated,
} from '../lib/api';
type Pending = BirdSummary & { owner?: { name: string; email: string } | null };
type Stats = {
  birds: number;
  publicBirds: number;
  pending: number;
  users: number;
  collections: number;
  simulations: number;
  openRequests: number;
};
type UserRow = {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
  createdAt: string;
  avatarUrl: string | null;
  loftName: string | null;
  _count: { birds: number; collections: number };
};
type RuleRow = {
  id: string;
  ruleKey: string;
  title: string;
  enabled: boolean;
  description: string;
  sourceUrl: string;
};
type AuditRow = {
  id: string;
  createdAt: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  actor?: { name: string; email: string } | null;
};
const TAB_ORDER = ['queue', 'requests', 'users', 'rules', 'audit'];

export default function Admin() {
  const { data: me, isLoading } = useCurrentUser();
  const isAdmin = me?.user?.role === 'ADMIN';
  const cache = useQueryClient();
  const [tab, setTab] = useState('queue'),
    [status, setStatus] = useState('PENDING'),
    [q, setQ] = useState(''),
    [editing, setEditing] = useState<string | null>(null),
    [editingGenes, setEditingGenes] = useState<string | null>(null),
    [creating, setCreating] = useState(false),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [reviewNote, setReviewNote] = useState<Record<string, string>>({}),
    [raceEvent, setRaceEvent] = useState(''),
    [raceDistance, setRaceDistance] = useState(''),
    [racePosition, setRacePosition] = useState(''),
    [raceEntrants, setRaceEntrants] = useState(''),
    [sourceFile, setSourceFile] = useState(''),
    [sourcePage, setSourcePage] = useState('');
  const tabDirection = useTabDirection(TAB_ORDER.indexOf(tab));
  const { data: stats } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: () => get<Stats>('/admin/stats'),
    enabled: isAdmin,
  });
  const { data: birds, error } = useQuery({
    queryKey: ['admin-birds', status, q],
    queryFn: () =>
      get<Paginated<Pending>>(`/admin/birds?status=${status}&q=${encodeURIComponent(q)}`),
    enabled: isAdmin && tab === 'queue',
  });
  const { data: users } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => get<{ items: UserRow[] }>('/admin/users'),
    enabled: isAdmin && tab === 'users',
  });
  const { data: rules } = useQuery({
    queryKey: ['admin-rules'],
    queryFn: () => get<{ items: RuleRow[] }>('/admin/genetics/rules'),
    enabled: isAdmin && tab === 'rules',
  });
  const { data: audit } = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () => get<{ items: AuditRow[] }>('/admin/audit'),
    enabled: isAdmin && tab === 'audit',
  });
  const { data: edited } = useQuery({
    queryKey: ['bird', editing],
    queryFn: () => get<BirdDetail>(`/birds/${editing}`),
    enabled: isAdmin && !!editing,
  });
  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setMessage('');
    try {
      await fn();
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['admin-birds'] }),
        cache.invalidateQueries({ queryKey: ['admin-stats'] }),
        cache.invalidateQueries({ queryKey: ['admin-users'] }),
        cache.invalidateQueries({ queryKey: ['admin-audit'] }),
        cache.invalidateQueries({ queryKey: ['admin-rules'] }),
        cache.invalidateQueries({ queryKey: ['birds'] }),
      ]);
      setMessage('Done. The change has been recorded in the audit log.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Operation failed.');
    } finally {
      setBusy(false);
    }
  }
  if (isLoading) return <Loading />;
  // AdminGate already checks this; kept so the page is safe on its own too.
  if (!isAdmin) return <Navigate to={me?.user ? '/dashboard' : '/staff/sign-in'} replace />;
  return (
    <div className="page admin-page">
      <Link className="back-link" to="/dashboard">
        <ArrowLeft size={15} /> Back to aviary
      </Link>
      <SectionHeader
        eyebrow="Staff area"
        title="Administration"
        description="Review breeder submissions, maintain the verified archive and manage staff access."
      />
      <div className="dashboard-stats admin-stats">
        <div>
          <Bird />
          <strong>{stats?.birds ?? '—'}</strong>
          <span>Total records</span>
        </div>
        <div>
          <ShieldCheck />
          <strong>{stats?.publicBirds ?? '—'}</strong>
          <span>Published birds</span>
        </div>
        <div>
          <ClipboardCheck />
          <strong>{stats?.pending ?? '—'}</strong>
          <span>Pending reviews</span>
        </div>
        <div>
          <Inbox />
          <strong>{stats?.openRequests ?? '—'}</strong>
          <span>Open bird requests</span>
        </div>
        <div>
          <Users />
          <strong>{stats?.users ?? '—'}</strong>
          <span>Accounts</span>
        </div>
      </div>
      <div className="dashboard-tabs">
        {[
          ['queue', 'Bird records'],
          ['requests', 'Requests'],
          ['users', 'Users & roles'],
          ['rules', 'Genetic rules'],
          ['audit', 'Audit log'],
        ].map(([key, label]) => (
          <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
        <TabIndicator activeKey={tab} />
      </div>
      {message && (
        <div className="alert alert-info" role="status">
          {message}
        </div>
      )}
      <div
        key={tab}
        className="tab-panel"
        data-direction={tabDirection > 0 ? 'forward' : tabDirection < 0 ? 'back' : undefined}
      >
        {tab === 'queue' && (
          <>
            <div className="dashboard-section-heading">
              <h2>Bird management</h2>
              <button
                className="button button-dark button-sm"
                onClick={() => {
                  setCreating((v) => !v);
                  setEditing(null);
                }}
              >
                <Plus size={16} /> Add verified bird
              </button>
            </div>
            {creating && (
              <div className="editor-panel">
                <BirdForm
                  onCancel={() => setCreating(false)}
                  onDone={() => {
                    setCreating(false);
                    cache.invalidateQueries({ queryKey: ['admin-birds'] });
                    cache.invalidateQueries({ queryKey: ['admin-stats'] });
                  }}
                />
              </div>
            )}
            {editingGenes && (
              <div className="editor-panel">
                <GenotypeEditor birdId={editingGenes} onClose={() => setEditingGenes(null)} />
              </div>
            )}
            {editing && edited && (
              <div className="editor-panel">
                <BirdForm
                  existing={edited}
                  onCancel={() => setEditing(null)}
                  onDone={() => {
                    setEditing(null);
                    cache.invalidateQueries({ queryKey: ['admin-birds'] });
                  }}
                />
                <div className="admin-aux-editor">
                  <h3>Race results</h3>
                  {edited.raceResults?.map((r) => (
                    <div key={r.id} className="race-admin-row">
                      <span>
                        {r.eventName} · {r.position || '—'} / {r.totalEntrants || '—'}
                      </span>
                      <button
                        className="icon-button"
                        title="Delete race result"
                        onClick={() =>
                          act(async () => {
                            await requestDelete(`/admin/race-results/${r.id}`);
                            await cache.invalidateQueries({ queryKey: ['bird', editing] });
                          })
                        }
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ))}
                  <form
                    className="inline-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      act(async () => {
                        await post(`/admin/birds/${editing}/race-results`, {
                          eventName: raceEvent,
                          distanceKm: raceDistance ? Number(raceDistance) : null,
                          position: racePosition ? Number(racePosition) : null,
                          totalEntrants: raceEntrants ? Number(raceEntrants) : null,
                        });
                        await cache.invalidateQueries({ queryKey: ['bird', editing] });
                        setRaceEvent('');
                      });
                    }}
                  >
                    <input
                      required
                      placeholder="Event name"
                      value={raceEvent}
                      onChange={(e) => setRaceEvent(e.target.value)}
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="km"
                      value={raceDistance}
                      onChange={(e) => setRaceDistance(e.target.value)}
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Position"
                      value={racePosition}
                      onChange={(e) => setRacePosition(e.target.value)}
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Entrants"
                      value={raceEntrants}
                      onChange={(e) => setRaceEntrants(e.target.value)}
                    />
                    <button className="button button-dark button-sm">Add result</button>
                  </form>
                  <h3>Source citation</h3>
                  <form
                    className="inline-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      act(async () => {
                        await post(`/admin/birds/${editing}/sources`, {
                          fileName: sourceFile,
                          page: Number(sourcePage),
                          verified: false,
                        });
                        await cache.invalidateQueries({ queryKey: ['bird', editing] });
                        setSourceFile('');
                        setSourcePage('');
                      });
                    }}
                  >
                    <input
                      placeholder="Source filename"
                      required
                      value={sourceFile}
                      onChange={(e) => setSourceFile(e.target.value)}
                    />
                    <input
                      type="number"
                      min="1"
                      required
                      placeholder="Page"
                      value={sourcePage}
                      onChange={(e) => setSourcePage(e.target.value)}
                    />
                    <button className="button button-outline button-sm">Link source</button>
                  </form>
                </div>
              </div>
            )}
            <div className="admin-filter-bar">
              <label>
                Status
                <select value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="PENDING">Pending</option>
                  <option value="VERIFIED">Verified</option>
                  <option value="DRAFT">Draft</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="">All</option>
                </select>
              </label>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by name or ring number"
              />
            </div>
            {error && <ErrorBlock error={error} />}
            <div className="admin-record-list">
              {birds?.items.map((b) => (
                <div className="admin-record" key={b.id}>
                  <div className="admin-record-top">
                    <div>
                      <strong>{b.name}</strong>
                      <p>
                        {b.ringNumber} · {sexText(b.sex)} · {b.color || 'Colour not recorded'}
                      </p>
                      <span className="muted small">
                        Submitted by: {b.owner?.name || 'System / unowned'}
                      </span>
                    </div>
                    <Status status={b.verificationStatus} />
                  </div>
                  {b.verificationStatus === 'PENDING' && (
                    <textarea
                      rows={2}
                      placeholder="Review note or reason for rejection (optional)…"
                      value={reviewNote[b.id] || ''}
                      onChange={(e) => setReviewNote((v) => ({ ...v, [b.id]: e.target.value }))}
                    />
                  )}
                  <div className="admin-row-actions">
                    <Link className="button button-outline button-sm" to={`/birds/${b.id}`}>
                      <FileEdit size={15} /> View
                    </Link>
                    <button
                      className="button button-outline button-sm"
                      onClick={() => {
                        setEditingGenes(b.id);
                        setEditing(null);
                        window.scrollTo({ top: 210, behavior: 'smooth' });
                      }}
                    >
                      Genotype
                    </button>
                    <button
                      className="button button-outline button-sm"
                      onClick={() => {
                        setEditing(b.id);
                        setCreating(false);
                        window.scrollTo({ top: 210, behavior: 'smooth' });
                      }}
                    >
                      <FileEdit size={15} /> Edit
                    </button>
                    {b.verificationStatus === 'PENDING' && (
                      <>
                        <button
                          disabled={busy}
                          className="button button-dark button-sm"
                          onClick={() =>
                            act(() =>
                              post(`/admin/birds/${b.id}/review`, {
                                decision: 'APPROVE',
                                note: reviewNote[b.id],
                              }),
                            )
                          }
                        >
                          <Check size={15} /> Approve
                        </button>
                        <button
                          disabled={busy}
                          className="button button-outline button-sm"
                          onClick={() =>
                            act(() =>
                              post(`/admin/birds/${b.id}/review`, {
                                decision: 'REJECT',
                                note: reviewNote[b.id],
                              }),
                            )
                          }
                        >
                          <X size={15} /> Reject
                        </button>
                      </>
                    )}
                    {b.verificationStatus === 'VERIFIED' && (
                      <button
                        className="button button-outline button-sm"
                        onClick={() => {
                          if (
                            window.confirm(
                              'Archive this public record? Existing pedigree links will be kept.',
                            )
                          )
                            act(() => post(`/admin/birds/${b.id}/archive`, {}));
                        }}
                      >
                        <Archive size={15} /> Archive
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {birds?.items.length === 0 && <Empty title="No matching records" />}
            {birds && birds.total > birds.pageSize && (
              <p className="muted small">
                Showing first {birds.pageSize} of {birds.total}; refine the search to locate other
                records.
              </p>
            )}
          </>
        )}
        {tab === 'requests' && <RequestsAdmin />}
        {tab === 'users' && (
          <>
            <div className="dashboard-section-heading">
              <h2>Account permissions</h2>
              <span className="muted">Changing a role signs that user out of every session.</span>
            </div>
            <div className="users-table-wrap">
              <table className="users-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Email</th>
                    <th>Birds</th>
                    <th>Role</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users?.items.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <span className="admin-user-cell">
                          <UserAvatar user={u} size={30} />
                          <span>
                            {u.name}
                            {u.loftName && <small>{u.loftName}</small>}
                          </span>
                        </span>
                      </td>
                      <td>{u.email}</td>
                      <td>{u._count.birds}</td>
                      <td>{u.role}</td>
                      <td>
                        {u.id !== me?.user?.id && (
                          <button
                            className="button button-outline button-sm"
                            onClick={() => {
                              const next = u.role === 'USER' ? 'ADMIN' : 'USER';
                              if (window.confirm(`Change ${u.email} role to ${next}?`))
                                act(() => patch(`/admin/users/${u.id}/role`, { role: next }));
                            }}
                          >
                            {u.role === 'USER' ? 'Promote' : 'Demote'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {tab === 'rules' && (
          <>
            <div className="dashboard-section-heading">
              <h2>Reviewed inheritance rules</h2>
              <span className="muted small">
                Only implemented, source-backed calculations can be enabled.
              </span>
            </div>
            <div className="admin-record-list">
              {rules?.items.map((r) => (
                <div className="admin-record" key={r.id}>
                  <div className="admin-record-top">
                    <div>
                      <strong>{r.title}</strong>
                      <p>{r.description}</p>
                      <a
                        className="guide-reference"
                        href={r.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Scientific reference
                      </a>
                    </div>
                    <Status status={r.enabled ? 'VERIFIED' : 'DRAFT'} />
                  </div>
                  <button
                    className="button button-outline button-sm"
                    onClick={() =>
                      act(() => patch(`/admin/genetics/rules/${r.id}`, { enabled: !r.enabled }))
                    }
                  >
                    {r.enabled ? 'Disable rule' : 'Enable rule'}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        {tab === 'audit' && (
          <>
            <div className="dashboard-section-heading">
              <h2>Recent audit events</h2>
              <FileClock />
            </div>
            <div className="audit-list">
              {audit?.items.map((a) => (
                <div key={a.id}>
                  <span>{new Date(a.createdAt).toLocaleString()}</span>
                  <strong>{a.action}</strong>
                  <span>
                    {a.entityType} {a.entityId || ''}
                  </span>
                  <span>{a.actor?.name || 'System'}</span>
                </div>
              ))}
            </div>
            {!audit?.items.length && <Empty title="No audit entries yet" />}
          </>
        )}
      </div>
    </div>
  );
}
