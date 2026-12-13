import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  NavLink,
  Link,
  useNavigate,
  useLocation,
  useNavigationType,
  useOutlet,
} from 'react-router-dom';
import { AnimatePresence, motion, type Variants } from 'motion/react';
import {
  Menu,
  X,
  LogOut,
  Settings,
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
import { EASE } from '../lib/motion';
import BrandIdentity from './BrandIdentity';
import Assistant from './assistant/Assistant';
import ThemeToggle from './ThemeToggle';
import AccountMenu from './AccountMenu';
import UserAvatar from './UserAvatar';

/**
 * Pages move forward (up and in) when following a link, and backward (down and
 * in) with the Back button, so the direction of travel is always readable.
 * `custom` is +1 for forward and -1 for back.
 */
const PAGE: Variants = {
  initial: (dir: number) => ({ opacity: 0, y: dir * 36, scale: 0.985 }),
  enter: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.5, ease: EASE } },
  exit: (dir: number) => ({
    opacity: 0,
    y: dir * -20,
    scale: 0.985,
    transition: { duration: 0.24, ease: [0.4, 0, 1, 1] },
  }),
};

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
  const location = useLocation();
  const { pathname } = location;
  // Close the mobile menu whenever the route changes.
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setOpen(false);
  }
  // A bird's Overview and Pedigree tabs are one page: they animate as tabs, not routes.
  const pageKey = pathname.replace(/\/pedigree$/, '');
  const navigation = useNavigationType();
  const outlet = useOutlet();
  const direction = navigation === 'POP' ? -1 : 1;

  // Remember how far down each visited page was scrolled, so Back returns
  // the visitor to the spot (and the card) they left from.
  const scrollMemory = useRef(new Map<string, number>());
  const current = useRef({ key: location.key, pop: navigation === 'POP' });
  useLayoutEffect(() => {
    current.current = { key: location.key, pop: navigation === 'POP' };
  }, [location.key, navigation]);
  useEffect(() => {
    window.history.scrollRestoration = 'manual';
  }, []);
  // Runs once the old page has faded out, just before the new one comes in.
  const placeNewPage = () => {
    const saved = current.current.pop ? scrollMemory.current.get(current.current.key) : undefined;
    window.scrollTo({ top: saved ?? 0 });
  };

  // Condense the header into a floating pill once the page has scrolled.
  const [scrolled, setScrolled] = useState(() => window.scrollY > 12);
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
      scrollMemory.current.set(current.current.key, window.scrollY);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
      <header className={`site-header${scrolled ? ' is-scrolled' : ''}`}>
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
            <ThemeToggle />
            {user ? (
              <>
                <Link to="/dashboard" className="plain-button header-aviary">
                  <LayoutGrid size={17} /> My aviary
                </Link>
                <AccountMenu user={user} onSignOut={logout} />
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
                <div className="mobile-nav-user">
                  <UserAvatar user={user} size={36} />
                  <div>
                    <strong>{user.name}</strong>
                    <small>{user.email}</small>
                  </div>
                </div>
                <Link to="/dashboard">
                  <LayoutGrid size={17} /> My aviary
                </Link>
                <Link to="/account">
                  <Settings size={17} /> Profile settings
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
            <ThemeToggle labelled />
          </nav>
        )}
      </header>
      <main className="main-content">
        <AnimatePresence
          mode="wait"
          initial={false}
          custom={direction}
          onExitComplete={placeNewPage}
        >
          <motion.div
            key={pageKey}
            custom={direction}
            variants={PAGE}
            initial="initial"
            animate="enter"
            exit="exit"
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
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
            <Link to="/credits">Photo credits</Link>
            <Link to="/privacy">Privacy</Link>
          </nav>
          <small>© {new Date().getFullYear()} AVIGEN</small>
        </div>
      </footer>
      <Assistant />
    </div>
  );
}
