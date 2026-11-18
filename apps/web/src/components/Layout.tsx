import { useState } from 'react';
import BrandIdentity from './BrandIdentity';
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import {
  Menu,
  X,
  ArrowUpRight,
  LogOut,
  UserCircle,
  ShieldCheck,
  Bird,
  GitFork,
  FlaskConical,
  BookOpen,
  LayoutGrid,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { get, post, type AuthUser } from '../lib/api';
export const useCurrentUser = () =>
  useQuery({
    queryKey: ['me'],
    queryFn: () => get<{ user: AuthUser | null }>('/auth/me'),
    staleTime: 60_000,
    retry: 0,
  });
const links = [
  { to: '/birds', label: 'Bird Directory', icon: Bird },
  { to: '/simulator', label: 'Genetic Simulator', icon: FlaskConical },
  { to: '/genetics', label: 'Genetics Guide', icon: BookOpen },
];
export default function Layout() {
  const [open, setOpen] = useState(false);
  const { data } = useCurrentUser();
  const user = data?.user;
  const nav = useNavigate();
  const query = useQueryClient();
  async function logout() {
    try {
      await post('/auth/logout', {});
    } finally {
      query.clear();
      query.setQueryData(['me'], { user: null });
      nav('/');
    }
  }
  return (
    <div className="site-body">
      <div className="site-shell">
        <header className="site-header">
          <BrandIdentity onClick={() => setOpen(false)} />
          <nav className="desktop-nav" aria-label="Main navigation">
            {links.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => (isActive ? 'nav-active' : '')}
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="header-actions">
            {user ? (
              <>
                <Link to="/dashboard" className="plain-button">
                  <UserCircle size={16} /> My Aviary
                </Link>
                {user.role === 'ADMIN' && (
                  <Link to="/admin" className="plain-button">
                    <ShieldCheck size={16} /> Admin
                  </Link>
                )}
                <button
                  onClick={logout}
                  className="icon-button"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut size={18} />
                </button>
              </>
            ) : (
              <Link to="/login" className="plain-button">
                Log in
              </Link>
            )}
            <Link to="/simulator" className="button button-dark button-sm">
              Pairing tool <ArrowUpRight size={15} />
            </Link>
          </div>
          <button
            className="mobile-menu icon-button"
            aria-label="Toggle menu"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </header>
        {open && (
          <div className="mobile-nav">
            {links.map(({ to, label, icon: Icon }) => (
              <Link to={to} key={to} onClick={() => setOpen(false)}>
                <Icon size={16} />
                {label}
              </Link>
            ))}
            {user ? (
              <Link to="/dashboard" onClick={() => setOpen(false)}>
                <LayoutGrid size={16} />
                My dashboard
              </Link>
            ) : (
              <Link to="/login" onClick={() => setOpen(false)}>
                Sign in / register
              </Link>
            )}
          </div>
        )}
        <main className="main-content">
          <Outlet />
        </main>
        <footer className="site-footer">
          <div>
            <BrandIdentity compact />
            <p>Explore pedigrees. Breed with evidence.</p>
          </div>
          <div className="footer-links">
            <Link to="/birds">
              <Bird size={14} /> Bird index
            </Link>
            <Link to="/genetics">
              <GitFork size={14} /> Inheritance
            </Link>
            <Link to="/simulator">
              <FlaskConical size={14} /> Pairings
            </Link>
          </div>
          <small>© 2026 AVIGEN · Pigeon-first genetics · Source-aware pedigree records</small>
        </footer>
      </div>
    </div>
  );
}
