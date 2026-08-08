'use client';

/**
 * Settings → Programmes.
 *
 * The programme/department picklist offered on the registration form and the
 * admin member forms. This is association-specific vocabulary, so it is data
 * rather than a constant in the code.
 *
 * The whole table saves at once (PUT /programmes) instead of row by row: an
 * admin typically adds several rows and reorders them in one sitting, and a
 * per-row save would leave the list half-applied if one name collided.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowDown,
  ArrowUp,
  GraduationCap,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { invalidateProgrammes } from '@/utils/programmes';

const API = process.env.NEXT_PUBLIC_BACKEND_API_URL;

interface Row {
  name: string;
  department: string;
  isActive: boolean;
}

interface ProgrammeResponse {
  name: string;
  department: string | null;
  isActive: boolean;
}

const toRows = (data: ProgrammeResponse[]): Row[] =>
  data.map((p) => ({
    name: p.name,
    department: p.department ?? '',
    isActive: p.isActive,
  }));

const sameList = (a: Row[], b: Row[]) => JSON.stringify(a) === JSON.stringify(b);

export default function ProgrammesSettingsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [initial, setInitial] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // includeInactive: retired programmes have to be visible here, or an
      // admin could never re-enable one.
      const res = await fetch(`${API}/programmes?includeInactive=true`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Request failed');

      const list = toRows((await res.json()) as ProgrammeResponse[]);
      setRows(list);
      setInitial(list);
      setLoadError(null);
    } catch {
      setLoadError('Could not load the programme list.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const dirty = useMemo(() => !sameList(rows, initial), [rows, initial]);

  // Surfaced before saving because the server rejects the whole submission on
  // a duplicate — better to point at the offending row than fail the save.
  const duplicates = useMemo(() => {
    const seen = new Set<string>();
    const dupes = new Set<string>();
    for (const row of rows) {
      const key = row.name.trim().toLowerCase();
      if (!key) continue;
      if (seen.has(key)) dupes.add(key);
      seen.add(key);
    }
    return dupes;
  }, [rows]);

  const patch = (index: number, changes: Partial<Row>) =>
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...changes } : row)));

  const move = (index: number, delta: number) =>
    setRows((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const save = async () => {
    const cleaned = rows
      .map((row) => ({
        name: row.name.trim(),
        department: row.department.trim(),
        isActive: row.isActive,
      }))
      .filter((row) => row.name);

    if (duplicates.size) {
      toast.error('Two rows share a programme name — names must be unique.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${API}/programmes`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // Row order is the sort order — what the admin sees is what members get.
          programmes: cleaned.map((row, index) => ({ ...row, sortOrder: index })),
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? 'Save failed');
      }

      const list = toRows((await res.json()) as ProgrammeResponse[]);
      setRows(list);
      setInitial(list);
      // The member forms cache the picklist for the session; drop it so they
      // pick up the edit without a reload.
      invalidateProgrammes();
      toast.success('Programme list saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the programme list.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-8 text-sm text-ink-faint">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading programmes…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="p-8">
        <p className="text-sm text-red-600">{loadError}</p>
        <button
          onClick={() => void load()}
          className="mt-3 rounded-md border border-line px-3 py-1.5 text-sm"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl p-6">
      <header className="mb-6 flex items-start gap-3">
        <span className="mt-0.5 rounded-lg bg-panel-alt p-2">
          <GraduationCap className="h-5 w-5 text-ink-faint" />
        </span>
        <div>
          <h1 className="text-lg font-semibold text-ink">Programmes</h1>
          <p className="mt-1 text-sm text-ink-faint">
            The programmes members can pick when registering, and the department each belongs
            to. Order here is the order they appear in. Leave the list empty if your
            association doesn&apos;t group members this way — the forms switch to a free-text
            field.
          </p>
        </div>
      </header>

      <div className="overflow-hidden rounded-lg border border-line">
        <table className="w-full text-sm">
          <thead className="bg-panel-alt text-[10px] uppercase tracking-wider text-ink-faint">
            <tr>
              <th className="px-3 py-2 text-left font-bold">Programme</th>
              <th className="px-3 py-2 text-left font-bold">Department</th>
              <th className="px-3 py-2 text-left font-bold">Active</th>
              <th className="px-3 py-2 text-right font-bold">Order</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const isDupe =
                !!row.name.trim() && duplicates.has(row.name.trim().toLowerCase());
              return (
                <tr key={index} className="border-t border-line">
                  <td className="px-3 py-2">
                    <input
                      value={row.name}
                      onChange={(e) => patch(index, { name: e.target.value })}
                      placeholder="e.g. BSc Civil Engineering"
                      className={`w-full rounded-md border bg-panel p-2 outline-none focus:border-navy-900 ${
                        isDupe ? 'border-red-500' : 'border-line'
                      }`}
                    />
                    {isDupe && (
                      <span className="mt-1 block text-xs text-red-600">
                        Duplicate name
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      value={row.department}
                      onChange={(e) => patch(index, { department: e.target.value })}
                      placeholder="Optional"
                      className="w-full rounded-md border border-line bg-panel p-2 outline-none focus:border-navy-900"
                    />
                  </td>
                  <td className="px-3 py-2">
                    {/* Retiring beats deleting: members already holding the
                        programme keep it, but nobody new can pick it. */}
                    <input
                      type="checkbox"
                      checked={row.isActive}
                      onChange={(e) => patch(index, { isActive: e.target.checked })}
                      className="h-4 w-4 accent-navy-900"
                      aria-label={`${row.name || 'Row'} active`}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => move(index, -1)}
                        disabled={index === 0}
                        aria-label="Move up"
                        className="rounded p-1 text-ink-faint hover:bg-panel-alt disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => move(index, 1)}
                        disabled={index === rows.length - 1}
                        aria-label="Move down"
                        className="rounded p-1 text-ink-faint hover:bg-panel-alt disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
                        aria-label="Remove"
                        className="rounded p-1 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-sm text-ink-faint">
                  No programmes configured. Member forms will accept free text.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          onClick={() =>
            setRows((prev) => [...prev, { name: '', department: '', isActive: true }])
          }
          className="flex items-center gap-1.5 rounded-md border border-line px-3 py-2 text-sm font-medium hover:bg-panel-alt"
        >
          <Plus className="h-4 w-4" />
          Add programme
        </button>

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setRows(initial)}
            disabled={!dirty || saving}
            className="flex items-center gap-1.5 rounded-md border border-line px-3 py-2 text-sm font-medium disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" />
            Discard changes
          </button>
          <button
            onClick={() => void save()}
            disabled={!dirty || saving || duplicates.size > 0}
            className="flex items-center gap-1.5 rounded-md bg-navy-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save list
          </button>
        </div>
      </div>
    </div>
  );
}
