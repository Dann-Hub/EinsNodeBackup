/**
 * Theme bits shared between the server layout and the client provider.
 *
 * Deliberately not a `'use client'` module: the root layout is a server
 * component and has to call `themeScript()` to inline it, which it cannot do
 * across the client boundary. `context/ThemeContext.tsx` re-exports these so
 * client code has one import to reach for.
 */

import type { ThemeChoice } from './branding.shared';

export const THEME_STORAGE_KEY = 'einsnode-theme';

/**
 * The pre-paint script, stringified into the document head.
 *
 * It has to be inline and synchronous: anything deferred lets the browser
 * paint a light page first, and a white flash on every navigation into a dark
 * app is worse than not having dark mode at all. Wrapped in try/catch because
 * localStorage throws outright in some privacy modes, and a theme preference
 * must never be able to break the page.
 *
 * `associationDefault` is interpolated from the branding catalog, whose value
 * the API constrains to light/dark/system — but it is quoted defensively all
 * the same, since this string becomes executable script.
 */
export function themeScript(associationDefault: ThemeChoice): string {
  const fallback: ThemeChoice = ['light', 'dark', 'system'].includes(
    associationDefault,
  )
    ? associationDefault
    : 'light';

  return `(function(){try{
var s=localStorage.getItem('${THEME_STORAGE_KEY}');
var c=(s==='light'||s==='dark'||s==='system')?s:'${fallback}';
var d=c==='dark'||(c==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);
document.documentElement.classList.toggle('dark',d);
document.documentElement.style.colorScheme=d?'dark':'light';
}catch(e){}})();`;
}
