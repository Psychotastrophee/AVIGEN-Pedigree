import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  LogOut,
  UserCircle,
  ShieldCheck,
  Bird,
  FlaskConical,
  BookOpen,
  LayoutGrid,
  LogIn,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { post } from '../lib/api';
import { useCurrentUser } from '../lib/useCurrentUser';
import BrandIdentity from './BrandIdentity';

const links = [
  { to: '/birds', label: 'Bird directory', icon: Bird },
  { to: '/simulator', label: 'Pairing lab', icon: FlaskConical },
  { to: '/genetics', label: 'Genetics guide', icon: BookOpen },
];

export default function Layout() {
  const [open, setOpen] = useState(false);
  const { data } = useCurrentUser();
  const user = data?.user;
  const nav = useNavigate();
  const query = useQueryClient();
  const { pathname } = useLocation();
  // Close the mobile menu whenever the route changes.
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setOpen(false);
  }
  // A bird's Overview and Pedigree tabs are one page: they animate as tabs, not routes.
  const pageKey = pathname.replace(/\/pedigree$/, '');
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pageKey]);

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
      <header className="site-header">
        <div className="site-header-inner">
          <BrandIdentity />
          <nav className="desktop-nav" aria-label="Main">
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
                  <UserCircle size={17} /> My aviary
                </Link>
                {user.role === 'ADMIN' && (
                  <Link to="/admin" className="plain-button">
                    <ShieldCheck size={17} /> Admin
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
              <>
                <Link to="/login" className="plain-button">
                  Log in
                </Link>
                <Link to="/register" className="button button-dark button-sm">
                  Create account
                </Link>
              </>
            )}
          </div>
          <button
            className="mobile-menu icon-button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
        {open && (
          <nav className="mobile-nav" id="mobile-nav" aria-label="Main">
            {links.map(({ to, label, icon: Icon }) => (
              <Link to={to} key={to}>
                <Icon size={17} />
                {label}
              </Link>
            ))}
            {user ? (
              <>
                <Link to="/dashboard">
                  <LayoutGrid size={17} /> My aviary
                </Link>
                {user.role === 'ADMIN' && (
                  <Link to="/admin">
                    <ShieldCheck size={17} /> Admin
                  </Link>
                )}
                <button type="button" onClick={logout}>
                  <LogOut size={17} /> Sign out
                </button>
              </>
            ) : (
              <Link to="/login">
                <LogIn size={17} /> Log in or create an account
              </Link>
            )}
          </nav>
        )}
      </header>
      <main className="main-content">
        <div key={pageKey} className="page-transition">
          <Outlet />
        </div>
      </main>
      <footer className="site-footer">
        <div className="site-footer-inner">
          <div>
            <BrandIdentity compact />
            <p>Verified pigeon pedigrees and evidence-based breeding genetics.</p>
          </div>
          <nav className="footer-links" aria-label="Footer">
            {links.map(({ to, label }) => (
              <Link key={to} to={to}>
                {label}
              </Link>
            ))}
          </nav>
          <small>© {new Date().getFullYear()} AVIGEN</small>
        </div>
      </footer>
    </div>
  );
}
