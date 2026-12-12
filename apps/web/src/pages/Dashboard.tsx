import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Bird,
  FolderOpen,
  GitFork,
  FlaskConical,
  Dna,
  Send,
  ImagePlus,
  Trash2,
  ChevronDown,
  Eye,
  NotebookPen,
  Settings,
} from 'lucide-react';
import { useCurrentUser } from '../lib/useCurrentUser';
import { useTabDirection } from '../lib/motion';
import TabIndicator from '../components/TabIndicator';
import { BirdCard, Empty, ErrorBlock, Loading, SectionHeader, Status } from '../components/Common';
import BirdForm from '../components/BirdForm';
import GenotypeEditor from '../components/GenotypeEditor';
import MyRequests from '../components/MyRequests';
import UserAvatar from '../components/UserAvatar';
import { get, post, del, request, type BirdDetail, type BirdSummary } from '../lib/api';
type Collection = {
  id: string;
  name: string;
  description?: string;
  birds: { bird: BirdSummary }[];
};
type Pair = {
  id: string;
  name?: string;
  sire: { id: string; name: string; ringNumber: string };
  dam: { id: string; name: string; ringNumber: string };
  clutches: { id: string; eggs: number; hatched: number; status: string }[];
};
type Simulation = {
  id: string;
  ruleKey: string;
  sireGenotype: string;
  damGenotype: string;
  createdAt: string;
};
const RULE_TITLES: Record<string, string> = {
  'recessive-red': 'Recessive red',
  dilute: 'Z-linked dilute',
};

const TAB_ORDER = ['birds', 'collections', 'breeding', 'simulations', 'requests'];

export default function Dashboard() {
  const { data: me, isLoading } = useCurrentUser();
  const user = me?.user;
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(() => {
      const requested = searchParams.get('tab') ?? '';
      return TAB_ORDER.includes(requested) ? requested : 'birds';
    }),
    [adding, setAdding] = useState(false),
    [editing, setEditing] = useState<string | null>(null),
    [editingGenes, setEditingGenes] = useState<string | null>(null),
    [collectionName, setCollectionName] = useState(''),
    [collectionDesc, setCollectionDesc] = useState(''),
    [pairName, setPairName] = useState(''),
    [sire, setSire] = useState(''),
    [dam, setDam] = useState(''),
    [message, setMessage] = useState(''),
    [working, setWorking] = useState(false),
    [clutchEggs, setClutchEggs] = useState<Record<string, string>>({}),
    [files, setFiles] = useState<Record<string, FileList | null>>({});
  const cache = useQueryClient();
  const tabDirection = useTabDirection(TAB_ORDER.indexOf(tab));
  const { data: birds, error: birdsError } = useQuery({
    queryKey: ['mine'],
    queryFn: () => get<{ items: BirdSummary[] }>('/birds/mine'),
    enabled: !!user,
  });
  const { data: collections } = useQuery({
    queryKey: ['collections'],
    queryFn: () => get<{ items: Collection[] }>('/collections'),
    enabled: !!user,
  });
  const { data: pairs } = useQuery({
    queryKey: ['pairs'],
    queryFn: () => get<{ items: Pair[] }>('/breeding/pairs'),
    enabled: !!user,
  });
  const { data: sims } = useQuery({
    queryKey: ['simulations'],
    queryFn: () => get<{ items: Simulation[] }>('/genetics/mine'),
    enabled: !!user,
  });
  const { data: edited } = useQuery({
    queryKey: ['bird', editing],
    queryFn: () => get<BirdDetail>(`/birds/${editing}`),
    enabled: !!editing,
  });
  async function act(fn: () => Promise<unknown>, keys: string[][]) {
    setWorking(true);
    setMessage('');
    try {
      await fn();
      await Promise.all(keys.map((queryKey) => cache.invalidateQueries({ queryKey })));
      setMessage('Changes saved successfully.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setWorking(false);
    }
  }
  if (isLoading) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: '/dashboard' }} />;
  const my = birds?.items || [];
  const selectable = my;
  return (
    <div className="page">
      <SectionHeader
        eyebrow={`Signed in as ${user.name}`}
        title="My aviary"
        description="Your private breeding notebook, photo collection and lineage library."
      />
      <Link to="/account" className="dashboard-profile">
        <UserAvatar user={user} size={48} />
        <span>
          <strong>{user.name}</strong>
          <small>
            {[user.loftName, user.location].filter(Boolean).join(' · ') ||
              'Add your loft name, location and a photo'}
          </small>
        </span>
        <span className="dashboard-profile-edit">
          <Settings size={15} /> Profile settings
        </span>
      </Link>
      <div className="dashboard-stats">
        <div>
          <Bird size={21} />
          <strong>{my.length}</strong>
          <span>My birds</span>
        </div>
        <div>
          <FolderOpen size={21} />
          <strong>{collections?.items.length || 0}</strong>
          <span>Collections</span>
        </div>
        <div>
          <GitFork size={21} />
          <strong>{pairs?.items.length || 0}</strong>
          <span>Breeding pairs</span>
        </div>
        <div>
          <FlaskConical size={21} />
          <strong>{sims?.items.length || 0}</strong>
          <span>Saved calculations</span>
        </div>
      </div>
      <div className="dashboard-tabs">
        {[
          ['birds', 'My birds'],
          ['collections', 'Collections'],
          ['breeding', 'Breeding'],
          ['simulations', 'Simulations'],
          ['requests', 'Requests'],
        ].map(([key, label]) => (
          <button
            className={tab === key ? 'active' : ''}
            key={key}
            onClick={() => {
              setTab(key);
              setAdding(false);
              setEditing(null);
              setMessage('');
            }}
          >
            {label}
          </button>
        ))}
        <TabIndicator activeKey={tab} />
      </div>
      {message && (
        <div
          role="status"
          className={`alert ${message.includes('saved') ? 'alert-ok' : 'alert-info'}`}
        >
          {message}
        </div>
      )}
      <div
        key={tab}
        className="tab-panel"
        data-direction={tabDirection > 0 ? 'forward' : tabDirection < 0 ? 'back' : undefined}
      >
        {tab === 'birds' && (
          <>
            <div className="dashboard-section-heading">
              <h2>My bird inventory</h2>
              <button
                className="button button-dark button-sm"
                onClick={() => {
                  setAdding(!adding);
                  setEditing(null);
                }}
              >
                <Plus size={16} /> Add bird
              </button>
            </div>
            {adding && (
              <div className="editor-panel">
                <BirdForm
                  onDone={() => {
                    setAdding(false);
                    cache.invalidateQueries({ queryKey: ['mine'] });
                  }}
                  onCancel={() => setAdding(false)}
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
                  onDone={() => {
                    setEditing(null);
                    cache.invalidateQueries({ queryKey: ['mine'] });
                  }}
                  onCancel={() => setEditing(null)}
                />
              </div>
            )}
            {birdsError && <ErrorBlock error={birdsError} />}
            {my.length ? (
              <div className="dashboard-bird-list">
                {my.map((b) => (
                  <div className="inventory-row" key={b.id}>
                    <BirdCard bird={b} />
                    <div className="inventory-actions">
                      <Status status={b.verificationStatus} />
                      {b.verificationStatus !== 'VERIFIED' && (
                        <button
                          className="button button-outline button-sm"
                          onClick={() => {
                            setEditing(b.id);
                            setAdding(false);
                            window.scrollTo({ top: 180, behavior: 'smooth' });
                          }}
                        >
                          <NotebookPen size={15} /> Edit
                        </button>
                      )}
                      {b.verificationStatus !== 'VERIFIED' && (
                        <button
                          className="button button-outline button-sm"
                          onClick={() => {
                            setEditingGenes(b.id);
                            setAdding(false);
                            setEditing(null);
                            window.scrollTo({ top: 180, behavior: 'smooth' });
                          }}
                        >
                          <Dna size={15} /> Genetics
                        </button>
                      )}
                      {b.verificationStatus !== 'VERIFIED' && (
                        <button
                          className="icon-button"
                          title="Remove unpublished bird"
                          onClick={() => {
                            if (
                              window.confirm(
                                'Delete this unpublished bird? Records used by a family tree or breeding pair cannot be deleted.',
                              )
                            )
                              act(() => del(`/birds/${b.id}`), [['mine']]);
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                      {b.verificationStatus !== 'VERIFIED' &&
                        b.verificationStatus !== 'PENDING' && (
                          <button
                            disabled={working}
                            className="button button-dark button-sm"
                            onClick={() => act(() => post(`/birds/${b.id}/submit`, {}), [['mine']])}
                          >
                            <Send size={14} /> Submit for review
                          </button>
                        )}
                      <label className="file-icon" title="Add image">
                        <ImagePlus size={17} />
                        <input
                          aria-label={`Photo for ${b.name}`}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          multiple
                          onChange={(e) => setFiles((f) => ({ ...f, [b.id]: e.target.files }))}
                        />
                      </label>
                      {!!files[b.id]?.length && (
                        <button
                          className="button button-outline button-sm"
                          disabled={working}
                          onClick={() =>
                            act(async () => {
                              const fd = new FormData();
                              Array.from(files[b.id] || []).forEach((f) => fd.append('images', f));
                              await request(`/media/birds/${b.id}`, { method: 'POST', body: fd });
                              setFiles((v) => ({ ...v, [b.id]: null }));
                            }, [['mine']])
                          }
                        >
                          Upload
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              !adding && (
                <Empty
                  title="Your aviary is empty"
                  description="Add your first bird to begin its private pedigree record."
                />
              )
            )}
          </>
        )}
        {tab === 'collections' && (
          <>
            <div className="dashboard-section-heading">
              <h2>Collections</h2>
              <span className="muted">Group birds by loft, lineage or project</span>
            </div>
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  () => post('/collections', { name: collectionName, description: collectionDesc }),
                  [['collections']],
                ).then(() => {
                  setCollectionName('');
                  setCollectionDesc('');
                });
              }}
            >
              <input
                required
                minLength={2}
                placeholder="Collection name"
                value={collectionName}
                onChange={(e) => setCollectionName(e.target.value)}
              />
              <input
                placeholder="Description (optional)"
                value={collectionDesc}
                onChange={(e) => setCollectionDesc(e.target.value)}
              />
              <button className="button button-dark button-sm">
                <Plus size={15} /> Create
              </button>
            </form>
            <div className="collections-grid">
              {collections?.items.map((c) => (
                <div className="collection-card" key={c.id}>
                  <div className="collection-top">
                    <FolderOpen />
                    <button
                      title="Delete collection"
                      className="icon-button"
                      onClick={() => {
                        if (window.confirm('Delete this collection? The birds in it will be kept.'))
                          act(() => del(`/collections/${c.id}`), [['collections']]);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <h3>{c.name}</h3>
                  <p>{c.description || 'No description provided'}</p>
                  <span className="muted small">{c.birds.length} birds</span>
                  <div className="collection-birds">
                    {c.birds.map(({ bird }) => (
                      <div key={bird.id}>
                        <Link to={`/birds/${bird.id}`}>{bird.name}</Link>
                        <button
                          title="Remove from collection"
                          onClick={() =>
                            act(
                              () => del(`/collections/${c.id}/birds/${bird.id}`),
                              [['collections']],
                            )
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <label className="compact-label">
                    Add to collection <ChevronDown size={13} />
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value)
                          act(
                            () => post(`/collections/${c.id}/birds`, { birdId: e.target.value }),
                            [['collections']],
                          );
                      }}
                    >
                      <option value="">Select my bird…</option>
                      {selectable
                        .filter((b) => !c.birds.some((x) => x.bird.id === b.id))
                        .map((b) => (
                          <option value={b.id} key={b.id}>
                            {b.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              ))}
            </div>
            {!collections?.items.length && <Empty title="No collections yet" />}
          </>
        )}
        {tab === 'breeding' && (
          <>
            <div className="dashboard-section-heading">
              <h2>Breeding pairs & clutches</h2>
            </div>
            <form
              className="breeding-form stack-form"
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  () => post('/breeding/pairs', { name: pairName, sireId: sire, damId: dam }),
                  [['pairs']],
                ).then(() => {
                  setPairName('');
                  setSire('');
                  setDam('');
                });
              }}
            >
              <div className="form-grid">
                <label>
                  Pair name
                  <input
                    placeholder="e.g. 2027 foundation pairing"
                    value={pairName}
                    onChange={(e) => setPairName(e.target.value)}
                  />
                </label>
                <label>
                  Sire (male)
                  <select required value={sire} onChange={(e) => setSire(e.target.value)}>
                    <option value="">Choose male</option>
                    {my
                      .filter((b) => b.sex === 'MALE')
                      .map((b) => (
                        <option value={b.id} key={b.id}>
                          {b.name} · {b.ringNumber}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Dam (female)
                  <select required value={dam} onChange={(e) => setDam(e.target.value)}>
                    <option value="">Choose female</option>
                    {my
                      .filter((b) => b.sex === 'FEMALE')
                      .map((b) => (
                        <option value={b.id} key={b.id}>
                          {b.name} · {b.ringNumber}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              <button className="button button-dark button-sm">
                <Plus size={15} /> Create breeding pair
              </button>
            </form>
            <div className="pair-list">
              {pairs?.items.map((p) => (
                <div className="pair-card" key={p.id}>
                  <div className="pair-heading">
                    <strong>{p.name || 'Unnamed pairing'}</strong>
                    <span className="muted">
                      {p.sire.name} ♂ × {p.dam.name} ♀
                    </span>
                  </div>
                  <h4>Clutch history</h4>
                  {p.clutches.map((c) => (
                    <div className="clutch-row" key={c.id}>
                      Clutch · {c.eggs} eggs · {c.hatched} hatched · {c.status}
                    </div>
                  ))}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      act(
                        () =>
                          post(`/breeding/pairs/${p.id}/clutches`, {
                            eggs: Number(clutchEggs[p.id] || 0),
                            hatched: 0,
                          }),
                        [['pairs']],
                      ).then(() => setClutchEggs((v) => ({ ...v, [p.id]: '' })));
                    }}
                    className="inline-form"
                  >
                    <input
                      type="number"
                      aria-label="Eggs in new clutch"
                      min="0"
                      max="100"
                      placeholder="Eggs"
                      required
                      value={clutchEggs[p.id] || ''}
                      onChange={(e) => setClutchEggs((v) => ({ ...v, [p.id]: e.target.value }))}
                    />
                    <button className="button button-outline button-sm">Record clutch</button>
                  </form>
                </div>
              ))}
            </div>
            {!pairs?.items.length && (
              <Empty
                title="No breeding pairs yet"
                description="Add at least one male and one female bird to create a pair."
              />
            )}
          </>
        )}
        {tab === 'simulations' && (
          <>
            <div className="dashboard-section-heading">
              <h2>Saved simulations</h2>
              <Link className="button button-dark button-sm" to="/simulator">
                <FlaskConical size={15} /> New simulation
              </Link>
            </div>
            <div className="saved-sims">
              {sims?.items.map((s) => (
                <div className="saved-sim" key={s.id}>
                  <FlaskConical size={19} />
                  <div>
                    <strong>{RULE_TITLES[s.ruleKey] ?? s.ruleKey}</strong>
                    <p>
                      {s.sireGenotype} ♂ × {s.damGenotype} ♀
                    </p>
                  </div>
                  <span>{new Date(s.createdAt).toLocaleDateString()}</span>
                  <Link to="/simulator">
                    <Eye size={16} />
                  </Link>
                </div>
              ))}
            </div>
            {!sims?.items.length && <Empty title="No saved simulations" />}
          </>
        )}
        {tab === 'requests' && <MyRequests />}
      </div>
    </div>
  );
}
