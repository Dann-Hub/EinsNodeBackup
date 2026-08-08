'use client';

/**
 * The programme/department picklist for member forms.
 *
 * This used to be a hardcoded list of one university's engineering degrees.
 * It is association-specific vocabulary, so it now lives in the database
 * (`Programme`) and is managed from Settings → Programmes. The shape is
 * unchanged so the member forms consume it the same way.
 *
 * An association that doesn't classify members by programme simply leaves the
 * list empty — `useProgrammes()` reports that as `isConfigured: false`, and
 * the forms fall back to a free-text field rather than an empty dropdown.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

export interface ProgrammeOption {
  programme: string;
  department: string;
}

interface ProgrammeRow {
  id: string;
  name: string;
  department: string | null;
  sortOrder: number;
  isActive: boolean;
}

const API_URL = process.env.NEXT_PUBLIC_BACKEND_API_URL;

// Module-level cache: the member list, the debtors list and the registration
// form all mount this hook, and the picklist changes about once a year. One
// in-flight request is shared; the resolved value is reused for the session.
let cache: ProgrammeOption[] | null = null;
let inFlight: Promise<ProgrammeOption[]> | null = null;

async function fetchProgrammes(includeInactive: boolean): Promise<ProgrammeOption[]> {
  const query = includeInactive ? '?includeInactive=true' : '';
  const res = await fetch(`${API_URL}/programmes${query}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`Failed to load programmes (${res.status})`);

  const rows = (await res.json()) as ProgrammeRow[];
  return rows.map((row) => ({
    programme: row.name,
    department: row.department ?? '',
  }));
}

function load(includeInactive: boolean): Promise<ProgrammeOption[]> {
  // Admin screens asking for retired programmes get a fresh read rather than
  // the shared cache, which holds the active-only list the forms use.
  if (includeInactive) return fetchProgrammes(true);
  if (cache) return Promise.resolve(cache);
  inFlight ??= fetchProgrammes(false)
    .then((list) => {
      cache = list;
      return list;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** Drops the cache so the next mount refetches — call after editing the list. */
export function invalidateProgrammes(): void {
  cache = null;
  inFlight = null;
}

export function useProgrammes({ includeInactive = false } = {}) {
  const [programmes, setProgrammes] = useState<ProgrammeOption[]>(cache ?? []);
  const [isLoading, setIsLoading] = useState(!cache);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    // Every setState below runs in a promise continuation, never synchronously
    // in the effect body — a sync one would cascade an extra render on each
    // mount (react-hooks/set-state-in-effect). `isLoading` starts true when
    // the cache is cold, so there is nothing to set up front.
    load(includeInactive)
      .then((list) => {
        if (!cancelled) {
          setProgrammes(list);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load programmes');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [includeInactive, reloadToken]);

  // Bumping the token re-runs the effect. Safe to call from an event handler.
  const reload = useCallback(() => setReloadToken((t) => t + 1), []);

  const departments = useMemo(
    () => Array.from(new Set(programmes.map((p) => p.department).filter(Boolean))),
    [programmes],
  );

  const departmentForProgramme = useCallback(
    (programme: string): string =>
      programmes.find((p) => p.programme === programme)?.department ?? '',
    [programmes],
  );

  return {
    programmes,
    departments,
    departmentForProgramme,
    isLoading,
    error,
    /**
     * False when this association has no programmes configured — the forms
     * use it to offer a free-text field instead of an empty dropdown.
     */
    isConfigured: !isLoading && programmes.length > 0,
    reload,
  };
}
