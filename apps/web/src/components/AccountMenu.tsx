import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, LayoutGrid, LogOut, Settings, ShieldCheck } from 'lucide-react';
import type { AuthUser } from '../lib/api';
import { EASE } from '../lib/motion';
import UserAvatar from './UserAvatar';

/**
 * The signed-in person's menu in the header. The admin portal entry is only
 * rendered for administrators; the server checks the role again on every
 * admin request, so hiding it is for clarity, not security.
 */
export default function AccountMenu({
  user,
  onSignOut,
}: {
  user: AuthUser;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  // Close on route change, outside click and Escape.
  const [path, setPath] = useState(pathname);
  if (path !== pathname) {
    setPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      root.current?.querySelector<HTMLButtonElement>('.account-trigger')?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const isAdmin = user.role === 'ADMIN';
  return (
    <div className="account-menu" ref={root}>
      <button
        type="button"
        className="account-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.name}`}
        onClick={() => setOpen((o) => !o)}
      >
        <UserAvatar user={user} size={32} />
        <ChevronDown size={15} className="account-chevron" aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="account-dropdown"
            role="menu"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.22, ease: EASE } }}
            exit={{ opacity: 0, y: -6, scale: 0.97, transition: { duration: 0.14 } }}
          >
            <div className="account-dropdown-head">
              <UserAvatar user={user} size={42} />
              <div>
                <strong>{user.name}</strong>
                <small>{user.email}</small>
              </div>
            </div>
            <Link role="menuitem" to="/dashboard">
              <LayoutGrid size={16} /> My aviary
            </Link>
            <Link role="menuitem" to="/account">
              <Settings size={16} /> Profile settings
            </Link>
            {isAdmin && (
              <Link role="menuitem" to="/admin">
                <ShieldCheck size={16} /> Admin portal
              </Link>
            )}
            <button role="menuitem" type="button" onClick={onSignOut}>
              <LogOut size={16} /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
