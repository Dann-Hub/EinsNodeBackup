'use client';

/**
 * Per-user light/dark switch.
 *
 * Flips between light and dark and remembers the choice on this device,
 * overriding the association default. "Follow system" is reachable from the
 * Appearance settings rather than cluttering a single-press control — the
 * common case is "I want it dark now", not "I want to re-delegate to my OS".
 */

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';

export default function ThemeToggle({ className = '' }: { className?: string }) {
  const { resolved, toggle } = useTheme();
  const goingDark = resolved === 'light';

  return (
    <button
      type="button"
      onClick={toggle}
      title={goingDark ? 'Switch to dark' : 'Switch to light'}
      aria-label={goingDark ? 'Switch to dark theme' : 'Switch to light theme'}
      className={`flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-panel-alt hover:text-ink ${className}`}
    >
      {goingDark ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  );
}
