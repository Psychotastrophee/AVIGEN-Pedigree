import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bird,
  CalendarDays,
  Camera,
  Download,
  FolderOpen,
  GitFork,
  Globe,
  KeyRound,
  LogOut,
  MapPin,
  Monitor,
  Send,
  ShieldCheck,
  Trash2,
  UserRound,
  Warehouse,
} from 'lucide-react';
import { API, ApiError, del, get, patch, post, request, type AuthUser } from '../lib/api';
import {
  describeDevice,
  timeAgo,
  uploadAvatar,
  type AccountSession,
  type AccountStats,
  type ProfileInput,
} from '../lib/account';
import { useCurrentUser } from '../lib/useCurrentUser';
import { useTabDirection } from '../lib/motion';
import { Loading, SectionHeader } from '../components/Common';
import TabIndicator from '../components/TabIndicator';
import UserAvatar from '../components/UserAvatar';
import AvatarEditor from '../components/AvatarEditor';

const TABS = [
  ['profile', 'Profile'],
  ['security', 'Password & devices'],
  ['account', 'Email & data'],
] as const;
type Tab = (typeof TABS)[number][0];
const TAB_ORDER: string[] = TABS.map(([key]) => key);

type Notice = { kind: 'ok' | 'error'; text: string } | null;
const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <div
      role={notice.kind === 'error' ? 'alert' : 'status'}
      className={`alert ${notice.kind === 'error' ? 'alert-error' : 'alert-ok'}`}
    >
      {notice.text}
    </div>
  );
}

const memberSince = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

export default function Account() {
  const { data: me, isLoading } = useCurrentUser();
  const user = me?.user;
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab') ?? '';
  const tab: Tab = TAB_ORDER.includes(requested) ? (requested as Tab) : 'profile';
  const direction = useTabDirection(TAB_ORDER.indexOf(tab));

  if (isLoading) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: '/account' }} />;

  return (
    <div className="page account-page">
      <SectionHeader
        eyebrow="Your account"
        title="Profile settings"
        description="Your photo and details, your password and signed-in devices, and your data."
      />
      <ProfileHero user={user} />
      <div className="dashboard-tabs" role="tablist" aria-label="Profile settings">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? 'active' : ''}
            onClick={() => setParams(key === 'profile' ? {} : { tab: key }, { replace: true })}
          >
            {label}
          </button>
        ))}
        <TabIndicator activeKey={tab} />
      </div>
      <div
        key={tab}
        className="tab-panel"
        role="tabpanel"
        data-direction={direction > 0 ? 'forward' : direction < 0 ? 'back' : undefined}
      >
        {tab === 'profile' && <ProfileForm user={user} />}
        {tab === 'security' && (
          <>
            <PasswordForm />
            <Devices />
          </>
        )}
        {tab === 'account' && (
          <>
            <EmailForm user={user} />
            <ExportData />
            <DeleteAccount user={user} />
          </>
        )}
      </div>
    </div>
  );
}

/** Photo, name and a summary of the account, with the photo controls. */
function ProfileHero({ user }: { user: AuthUser }) {
  const cache = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const { data } = useQuery({
    queryKey: ['account'],
    queryFn: () => get<{ user: AuthUser; stats: AccountStats }>('/account'),
  });
  const stats = data?.stats;

  const updated = (next: AuthUser) => {
    cache.setQueryData(['me'], { user: next });
    cache.invalidateQueries({ queryKey: ['account'] });
  };

  async function save(photo: Blob) {
    setBusy(true);
    setError('');
    try {
      const { user: next } = await uploadAvatar(photo);
      updated(next);
      setFile(null);
      setNotice({ kind: 'ok', text: 'Your new photo is saved.' });
    } catch (err) {
      setError(errorText(err, 'The photo could not be saved.'));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setNotice(null);
    try {
      const { user: next } = await del<{ user: AuthUser }>('/account/avatar');
      updated(next);
      setNotice({ kind: 'ok', text: 'Your photo was removed.' });
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'The photo could not be removed.') });
    }
  }

  return (
    <section className="profile-hero">
      <div className="profile-hero-photo">
        <UserAvatar user={user} size={112} />
        <button
          type="button"
          className="profile-photo-button"
          onClick={() => picker.current?.click()}
          aria-label={user.avatarUrl ? 'Change profile photo' : 'Add a profile photo'}
          title={user.avatarUrl ? 'Change photo' : 'Add photo'}
        >
          <Camera size={17} />
        </button>
        <input
          ref={picker}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            e.target.value = '';
            if (!chosen) return;
            if (chosen.size > 15 * 1024 * 1024) {
              setNotice({ kind: 'error', text: 'Choose a picture smaller than 15 MB.' });
              return;
            }
            setError('');
            setNotice(null);
            setFile(chosen);
          }}
        />
      </div>
      <div className="profile-hero-text">
        <h2>
          {user.name}
          {user.role === 'ADMIN' && (
            <span className="profile-role">
              <ShieldCheck size={14} /> Administrator
            </span>
          )}
        </h2>
        <p className="muted">{user.email}</p>
        <ul className="profile-facts">
          {user.loftName && (
            <li>
              <Warehouse size={15} /> {user.loftName}
            </li>
          )}
          {user.location && (
            <li>
              <MapPin size={15} /> {user.location}
            </li>
          )}
          <li>
            <CalendarDays size={15} /> Member since {memberSince(user.createdAt)}
          </li>
        </ul>
        <div className="profile-photo-actions">
          <button
            type="button"
            className="button button-outline button-sm"
            onClick={() => picker.current?.click()}
          >
            <Camera size={15} /> {user.avatarUrl ? 'Change photo' : 'Add photo'}
          </button>
          {user.avatarUrl && (
            <button type="button" className="button button-ghost button-sm" onClick={remove}>
              <Trash2 size={15} /> Remove
            </button>
          )}
        </div>
        <NoticeLine notice={notice} />
      </div>
      {stats && (
        <dl className="profile-stats">
          <Link to="/dashboard">
            <Bird size={18} />
            <dt>Birds</dt>
            <dd>{stats.birds}</dd>
            <small>
              {stats.published} published · {stats.pending} in review
            </small>
          </Link>
          <Link to="/dashboard?tab=breeding">
            <GitFork size={18} />
            <dt>Breeding pairs</dt>
            <dd>{stats.pairs}</dd>
          </Link>
          <Link to="/dashboard?tab=collections">
            <FolderOpen size={18} />
            <dt>Collections</dt>
            <dd>{stats.collections}</dd>
          </Link>
          <Link to="/dashboard?tab=requests">
            <Send size={18} />
            <dt>Bird requests</dt>
            <dd>{stats.requests}</dd>
          </Link>
        </dl>
      )}
      <AvatarEditor
        file={file}
        busy={busy}
        error={error}
        onCancel={() => !busy && setFile(null)}
        onSave={save}
      />
    </section>
  );
}

function ProfileForm({ user }: { user: AuthUser }) {
  const cache = useQueryClient();
  const initial: ProfileInput = {
    name: user.name,
    loftName: user.loftName ?? '',
    location: user.location ?? '',
    website: user.website ?? '',
    bio: user.bio ?? '',
  };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const dirty = (Object.keys(initial) as (keyof ProfileInput)[]).some(
    (k) => form[k].trim() !== initial[k].trim(),
  );
  const set = (key: keyof ProfileInput) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setNotice(null);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const { user: next } = await patch<{ user: AuthUser }>('/account/profile', form);
      cache.setQueryData(['me'], { user: next });
      cache.invalidateQueries({ queryKey: ['account'] });
      setForm({
        name: next.name,
        loftName: next.loftName ?? '',
        location: next.location ?? '',
        website: next.website ?? '',
        bio: next.bio ?? '',
      });
      setNotice({ kind: 'ok', text: 'Your profile is saved.' });
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'Your profile could not be saved.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="settings-card stack-form" onSubmit={submit}>
      <div className="settings-card-head">
        <UserRound size={20} />
        <div>
          <h2>Public details</h2>
          <p className="muted">
            Shown on your account and to administrators reviewing your records.
          </p>
        </div>
      </div>
      <div className="form-grid">
        <label>
          Display name
          <input
            required
            minLength={2}
            maxLength={90}
            autoComplete="name"
            value={form.name}
            onChange={(e) => set('name')(e.target.value)}
          />
        </label>
        <label>
          Loft name <span className="optional">(optional)</span>
          <input
            maxLength={120}
            placeholder="e.g. Hillside Lofts"
            value={form.loftName}
            onChange={(e) => set('loftName')(e.target.value)}
          />
        </label>
        <label>
          Location <span className="optional">(optional)</span>
          <input
            maxLength={120}
            autoComplete="address-level2"
            placeholder="City, country"
            value={form.location}
            onChange={(e) => set('location')(e.target.value)}
          />
        </label>
        <label>
          Website <span className="optional">(optional)</span>
          <span className="input-with-icon">
            <Globe size={16} aria-hidden="true" />
            <input
              maxLength={200}
              inputMode="url"
              autoComplete="url"
              placeholder="example.com"
              value={form.website}
              onChange={(e) => set('website')(e.target.value)}
            />
          </span>
        </label>
      </div>
      <label>
        About you <span className="optional">(optional)</span>
        <textarea
          rows={4}
          maxLength={600}
          placeholder="Your loft, the lines you keep, what you race…"
          value={form.bio}
          onChange={(e) => set('bio')(e.target.value)}
        />
        <span className="field-count">{form.bio.length} / 600</span>
      </label>
      <NoticeLine notice={notice} />
      <div className="form-actions">
        {dirty && (
          <button
            type="button"
            className="button button-ghost"
            onClick={() => {
              setForm(initial);
              setNotice(null);
            }}
          >
            Discard changes
          </button>
        )}
        <button className="button button-dark" disabled={!dirty || busy}>
          {busy ? 'Saving…' : 'Save profile'}
        </button>
      </div>
    </form>
  );
}

/** A rough guide only; the server's rule is "at least 15 characters, not a known breached password". */
function strength(password: string) {
  let score = 0;
  if (password.length >= 15) score++;
  if (password.length >= 20) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  return Math.min(4, score);
}
const STRENGTH = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'];

function PasswordForm() {
  const cache = useQueryClient();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const score = next.length < 15 ? 0 : strength(next);
  const mismatch = confirm.length > 0 && confirm !== next;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== confirm) return setNotice({ kind: 'error', text: 'The new passwords differ.' });
    setBusy(true);
    setNotice(null);
    try {
      await patch('/account/password', { currentPassword: current, newPassword: next });
      setCurrent('');
      setNext('');
      setConfirm('');
      cache.invalidateQueries({ queryKey: ['account-sessions'] });
      setNotice({
        kind: 'ok',
        text: 'Password changed. Your other devices have been signed out.',
      });
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'The password could not be changed.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="settings-card stack-form" onSubmit={submit}>
      <div className="settings-card-head">
        <KeyRound size={20} />
        <div>
          <h2>Change password</h2>
          <p className="muted">Changing it signs you out everywhere except this device.</p>
        </div>
      </div>
      {/* Lets password managers attach the new password to the right account. */}
      <input type="text" autoComplete="username" hidden readOnly value="" />
      <label>
        Current password
        <input
          type="password"
          required
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </label>
      <div className="form-grid">
        <label>
          New password
          <input
            type="password"
            required
            minLength={15}
            maxLength={160}
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            aria-describedby="password-strength"
          />
          <span className="password-meter" data-score={score} id="password-strength">
            <span className="password-meter-bar" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            {next ? STRENGTH[score] : 'At least 15 characters'}
          </span>
        </label>
        <label>
          Repeat new password
          <input
            type="password"
            required
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={mismatch}
          />
          {mismatch && <span className="field-error">The passwords differ.</span>}
        </label>
      </div>
      <NoticeLine notice={notice} />
      <div className="form-actions">
        <button
          className="button button-dark"
          disabled={busy || !current || next.length < 10 || mismatch}
        >
          {busy ? 'Changing…' : 'Change password'}
        </button>
      </div>
    </form>
  );
}

function Devices() {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [notice, setNotice] = useState<Notice>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['account-sessions'],
    queryFn: () => get<{ items: AccountSession[] }>('/account/sessions'),
  });
  const items = data?.items ?? [];
  const others = items.filter((s) => !s.current).length;

  async function signOut(session: AccountSession) {
    setNotice(null);
    try {
      await del(`/account/sessions/${session.id}`);
      if (session.current) {
        cache.clear();
        cache.setQueryData(['me'], { user: null });
        navigate('/login');
        return;
      }
      await cache.invalidateQueries({ queryKey: ['account-sessions'] });
      setNotice({ kind: 'ok', text: `${describeDevice(session.userAgent)} was signed out.` });
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'That device could not be signed out.') });
    }
  }

  async function signOutOthers() {
    setNotice(null);
    try {
      const { count } = await post<{ count: number }>('/account/sessions/sign-out-others', {});
      await cache.invalidateQueries({ queryKey: ['account-sessions'] });
      setNotice({
        kind: 'ok',
        text: `Signed out ${count} other ${count === 1 ? 'device' : 'devices'}.`,
      });
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'The devices could not be signed out.') });
    }
  }

  return (
    <section className="settings-card">
      <div className="settings-card-head">
        <Monitor size={20} />
        <div>
          <h2>Signed-in devices</h2>
          <p className="muted">
            Each browser stays signed in for 7 days. Sign out any you don’t recognise.
          </p>
        </div>
        {others > 0 && (
          <button type="button" className="button button-outline button-sm" onClick={signOutOthers}>
            <LogOut size={15} /> Sign out all others
          </button>
        )}
      </div>
      {isLoading ? (
        <Loading label="Loading devices…" />
      ) : (
        <ul className="device-list">
          {items.map((s) => (
            <li key={s.id} className={s.current ? 'is-current' : ''}>
              <Monitor size={18} aria-hidden="true" />
              <div>
                <strong>
                  {describeDevice(s.userAgent)}
                  {s.current && <span className="device-badge">This device</span>}
                </strong>
                <small>
                  {s.current ? 'Active now' : `Last active ${timeAgo(s.lastSeenAt)}`} · signed in{' '}
                  {new Date(s.createdAt).toLocaleDateString()}
                </small>
              </div>
              <button
                type="button"
                className="button button-ghost button-sm"
                onClick={() => signOut(s)}
              >
                Sign out
              </button>
            </li>
          ))}
        </ul>
      )}
      <NoticeLine notice={notice} />
    </section>
  );
}

function EmailForm({ user }: { user: AuthUser }) {
  const cache = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const { user: next } = await patch<{ user: AuthUser }>('/account/email', { email, password });
      cache.setQueryData(['me'], { user: next });
      setEmail('');
      setPassword('');
      setNotice({ kind: 'ok', text: `Your sign-in email is now ${next.email}.` });
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'The email could not be changed.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="settings-card stack-form" onSubmit={submit}>
      <div className="settings-card-head">
        <Send size={20} />
        <div>
          <h2>Sign-in email</h2>
          <p className="muted">
            Currently <strong>{user.email}</strong>. You’ll use the new address to sign in.
          </p>
        </div>
      </div>
      <div className="form-grid">
        <label>
          New email address
          <input
            type="email"
            required
            maxLength={180}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Current password
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
      </div>
      <NoticeLine notice={notice} />
      <div className="form-actions">
        <button className="button button-dark" disabled={busy || !email || !password}>
          {busy ? 'Saving…' : 'Change email'}
        </button>
      </div>
    </form>
  );
}

function ExportData() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function download() {
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch(`${API}/api/account/export`, { credentials: 'include' });
      if (!response.ok) throw new ApiError(response.status, 'The export could not be prepared.');
      const blob = await response.blob();
      const name =
        /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ??
        'avigen-account.json';
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement('a'), { href: url, download: name });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice({ kind: 'ok', text: `Downloaded ${name}.` });
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'The export could not be prepared.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-card">
      <div className="settings-card-head">
        <Download size={20} />
        <div>
          <h2>Download your data</h2>
          <p className="muted">
            One JSON file with your profile, birds, collections, breeding pairs, saved calculations
            and bird requests.
          </p>
        </div>
        <button
          type="button"
          className="button button-outline button-sm"
          onClick={download}
          disabled={busy}
        >
          <Download size={15} /> {busy ? 'Preparing…' : 'Download'}
        </button>
      </div>
      <NoticeLine notice={notice} />
    </section>
  );
}

function DeleteAccount({ user }: { user: AuthUser }) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await request('/account', { method: 'DELETE', body: JSON.stringify({ password, confirm }) });
      cache.clear();
      cache.setQueryData(['me'], { user: null });
      navigate('/', { replace: true });
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'The account could not be deleted.') });
      setBusy(false);
    }
  }

  return (
    <section className="settings-card settings-danger">
      <div className="settings-card-head">
        <Trash2 size={20} />
        <div>
          <h2>Delete account</h2>
          <p className="muted">
            Removes your profile, photo, private birds, collections, pairs and saved calculations.
            Birds already published in the directory stay there without your name.
          </p>
        </div>
        {!open && (
          <button
            type="button"
            className="button button-danger button-sm"
            onClick={() => setOpen(true)}
          >
            Delete account…
          </button>
        )}
      </div>
      {open && (
        <form className="stack-form" onSubmit={submit}>
          {user.role === 'ADMIN' && (
            <p className="subtle-note">
              <ShieldCheck size={16} /> If you’re the only administrator, appoint another one first.
            </p>
          )}
          <div className="form-grid">
            <label>
              Current password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label>
              Type DELETE to confirm
              <input
                required
                autoComplete="off"
                spellCheck={false}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
          </div>
          <NoticeLine notice={notice} />
          <div className="form-actions">
            <button
              type="button"
              className="button button-ghost"
              onClick={() => {
                setOpen(false);
                setPassword('');
                setConfirm('');
                setNotice(null);
              }}
            >
              Keep my account
            </button>
            <button
              className="button button-danger"
              disabled={busy || !password || confirm !== 'DELETE'}
            >
              {busy ? 'Deleting…' : 'Delete my account for good'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
