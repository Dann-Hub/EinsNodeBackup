'use client';

/**
 * Light/dark resolution.
 *
 * Two inputs, in order of precedence:
 *   1. the user's own choice, kept in localStorage on their device
 *   2. the association default from the branding catalog (`brand.theme`)
 * and when either resolves to "system", the OS preference decides.
 *
 * The user's choice is per-device rather than per-account on purpose: it is a
 * viewing preference, not profile data, and storing it locally keeps it
 * working on the public site where nobody is signed in. It also means no
 * schema change and no write on every toggle.
 *
 * The class is applied by the inline script in the root layout *before* first
 * paint — see `themeScript`. This provider only keeps React in step with what
 * that script already did, and owns changes made afterwards.
 */

import * as React from 'react';
import { isThemeChoice, type ThemeChoice } from '@/lib/branding.shared';

export { THEME_STORAGE_KEY, themeScript } from '@/lib/theme';
import { THEME_STORAGE_KEY } from '@/lib/theme';

type Resolved = 'light' | 'dark';

interface ThemeState {
  /** What the user picked, or 'system' when they are following the default. */
  choice: ThemeChoice;
  /** What is actually on screen right now. */
  resolved: Resolved;
  setChoice: (choice: ThemeChoice) => void;
  /** Convenience for a two-state button: flips between light and dark. */
  toggle: () => void;
}

const ThemeContext = React.createContext<ThemeState>({
  choice: 'system',
  resolved: 'light',
  setChoice: () => undefined,
  toggle: () => undefined,
});

/* ---- external stores -------------------------------------------------------
   The user's choice lives in localStorage and the fallback lives in the OS —
   both are outside React. useSyncExternalStore is the primitive for exactly
   that: it renders `getServerSnapshot` on the server and during hydration,
   then swaps to the live value, so there is neither a hydration mismatch nor
   a setState-in-effect cascade. */

const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((l) => l());
}

function subscribeStored(onChange: () => void) {
  listeners.add(onChange);
  // `storage` fires in *other* tabs, keeping a second window in step.
  window.addEventListener('storage', onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

function storedSnapshot(): string {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

/** Empty on the server: nobody's device preference is known there. */
const storedServerSnapshot = () => '';

const MEDIA = '(prefers-color-scheme: dark)';

function subscribeSystem(onChange: () => void) {
  const media = window.matchMedia(MEDIA);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

const systemSnapshot = (): Resolved =>
  window.matchMedia(MEDIA).matches ? 'dark' : 'light';

const systemServerSnapshot = (): Resolved => 'light';

function apply(resolved: Resolved) {
  // Only the class. `color-scheme` is declared in globals.css against :root
  // and .dark, so nothing here writes a style attribute onto <html> — which
  // would otherwise differ between the server markup and the live DOM.
  document.documentElement.classList.toggle('dark', resolved === 'dark');
}

export function ThemeProvider({
  associationDefault,
  children,
}: {
  associationDefault: ThemeChoice;
  children: React.ReactNode;
}) {
  const stored = React.useSyncExternalStore(
    subscribeStored,
    storedSnapshot,
    storedServerSnapshot,
  );
  const system = React.useSyncExternalStore(
    subscribeSystem,
    systemSnapshot,
    systemServerSnapshot,
  );

  const choice: ThemeChoice = isThemeChoice(stored) ? stored : associationDefault;
  const resolved: Resolved = choice === 'system' ? system : choice;

  // Keeps the DOM in step with what was derived. The inline script already set
  // this correctly for first paint; this covers every change after.
  React.useEffect(() => apply(resolved), [resolved]);

  const setChoice = React.useCallback((next: ThemeChoice) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage unavailable (private mode). Nothing persists, but notifying
      // still re-reads — which returns '' — so the association default holds
      // rather than the UI lying about a choice that did not stick.
    }
    notify();
  }, []);

  const toggle = React.useCallback(
    () => setChoice(resolved === 'dark' ? 'light' : 'dark'),
    [resolved, setChoice],
  );

  const value = React.useMemo(
    () => ({ choice, resolved, setChoice, toggle }),
    [choice, resolved, setChoice, toggle],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeState {
  return React.useContext(ThemeContext);
}
