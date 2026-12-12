import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme';

/** Switches between light and dark. `labelled` shows the text too (used in the mobile menu). */
export default function ThemeToggle({ labelled = false }: { labelled?: boolean }) {
  const { theme, toggle } = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = `Switch to ${next} mode`;
  return (
    <button
      type="button"
      className={labelled ? 'theme-toggle-row' : 'icon-button theme-toggle'}
      onClick={(e) => {
        // Keyboard clicks report 0,0, so fall back to the button's centre.
        const box = e.currentTarget.getBoundingClientRect();
        const pointer = e.clientX || e.clientY;
        toggle({
          x: pointer ? e.clientX : box.left + box.width / 2,
          y: pointer ? e.clientY : box.top + box.height / 2,
        });
      }}
      aria-label={labelled ? undefined : label}
      title={labelled ? undefined : label}
    >
      <span className="theme-icon" key={theme} aria-hidden="true">
        {theme === 'dark' ? <Sun size={labelled ? 17 : 18} /> : <Moon size={labelled ? 17 : 18} />}
      </span>
      {labelled && <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
    </button>
  );
}
