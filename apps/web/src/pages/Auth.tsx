import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { LockKeyhole, ArrowRight, Bird, ShieldCheck } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { post, type AuthUser } from '../lib/api';
import { PasswordInput } from '../components/PasswordInput';
export default function Auth({ kind }: { kind: 'login' | 'register' | 'staff' }) {
  const isStaff = kind === 'staff',
    register = kind === 'register';
  const [name, setName] = useState(''),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const cache = useQueryClient(),
    nav = useNavigate(),
    loc = useLocation();
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const path = isStaff ? '/auth/staff-login' : register ? '/auth/register' : '/auth/login';
      const result = await post<{ user: AuthUser }>(path, { name, email, password });
      cache.clear();
      cache.setQueryData(['me'], result);
      nav(isStaff ? '/admin' : (loc.state as { from?: string } | null)?.from || '/dashboard', {
        replace: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-layout">
      <div className="auth-intro">
        <div className="eyebrow">{isStaff ? 'RESTRICTED ACCESS' : 'JOIN THE AVIGEN NETWORK'}</div>
        <h1>
          {isStaff
            ? 'Authorized personnel only.'
            : register
              ? 'YOUR LOFT. YOUR LEGACY.'
              : 'WELCOME BACK TO AVIGEN.'}
        </h1>
        <p>
          {isStaff
            ? 'Staff access is not listed in public navigation. All protected actions are role-checked on the server.'
            : 'Record every bird, organise your lineage and breed with clarity.'}
        </p>
        <div className="auth-illustration">
          <Bird size={124} strokeWidth={1} />
          <div className="auth-rings r1" />
          <div className="auth-rings r2" />
        </div>
      </div>
      <div className="auth-card">
        <div className="auth-card-icon">{isStaff ? <ShieldCheck /> : <LockKeyhole />}</div>
        <h2>
          {register
            ? 'Create your breeder account'
            : isStaff
              ? 'Staff sign in'
              : 'Sign in to your aviary'}
        </h2>
        <p>
          {register
            ? 'Your personal bird inventory remains private until you choose to submit records.'
            : isStaff
              ? 'This portal is reserved for appointed administrators.'
              : 'Access your collections, pairings and saved calculations.'}
        </p>
        <form onSubmit={submit} className="stack-form">
          {register && (
            <label>
              Display name
              <input
                autoComplete="name"
                required
                minLength={2}
                maxLength={90}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          )}
          <label>
            Email address
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Password
            <PasswordInput
              autoComplete={register ? 'new-password' : 'current-password'}
              minLength={register ? 15 : 1}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <div role="alert" className="alert alert-error">
              {error}
            </div>
          )}
          <button className="button button-dark full-width" disabled={busy}>
            {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}{' '}
            <ArrowRight size={16} />
          </button>
          {register && (
            <p className="muted small auth-privacy-note">
              We keep your aviary private and never sell your data. See the{' '}
              <Link to="/privacy">privacy notice</Link> for how we handle it.
            </p>
          )}
        </form>
        {!isStaff && (
          <div className="auth-switch">
            {register ? (
              <>
                Already have an account? <Link to="/login">Sign in</Link>
              </>
            ) : (
              <>
                New to AVIGEN? <Link to="/register">Create your free account</Link>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
