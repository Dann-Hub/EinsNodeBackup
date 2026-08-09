'use client';

/**
 * Settings → Appearance: the full-screen brand designer.
 *
 * A control rail on the left, a live preview on the right — the shape shadcn's
 * /create uses, for the same reason: colour and type decisions are made by
 * looking at the result, not by reading hex codes in a form. The identity
 * fields (name, logo, URLs) stay on Association Info, where a plain form is
 * the better control.
 *
 * The draft lives here and is applied to the preview by scoping the very same
 * `--brand-*` variables the root layout writes, but onto the preview wrapper
 * instead of `:root`. Nothing is global until Save, so an admin can try a
 * palette without repainting the dashboard they are standing in.
 */

import * as React from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ClipboardPaste,
  Copy,
  Loader2,
  Moon,
  RotateCcw,
  Save,
  Shuffle,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  DEFAULT_BRANDING,
  THEME_CHOICES,
  brandingCssVarStyle,
  isThemeChoice,
  type Branding,
  type ThemeChoice,
} from '@/lib/branding.shared';
import { allFontVariableClasses, BODY_FONTS, DISPLAY_FONTS } from '@/lib/fonts';
import { COLOR_KEYS, matchPalette, PALETTES, type BrandColors } from '@/lib/palettes';
import { decodePreset, encodePreset } from '@/lib/presets';
import {
  ColorPicker,
  ChoicePicker,
  FontPicker,
  PalettePicker,
  PresetPicker,
  RadiusPicker,
  RailRow,
  Swatch,
} from './components/rail';
import {
  ComponentsPreview,
  DashboardPreview,
  EmailPreview,
  PublicSitePreview,
  ReceiptPreview,
} from './components/previews';

const API = process.env.NEXT_PUBLIC_BACKEND_API_URL;

const COLOR_LABELS: Record<keyof BrandColors, string> = {
  primary: 'Primary',
  primaryDark: 'Primary — hover',
  accent: 'Accent',
  accentText: 'Accent on light',
  surface: 'Page background',
  surfaceTint: 'Tinted section',
  line: 'Hairlines',
  ink: 'Headings',
  body: 'Body text',
  dashboard: 'Dashboard chrome',
  dashboardAccent: 'Dashboard accent',
};

const SURFACES = [
  { id: 'public', label: 'Public site' },
  { id: 'components', label: 'Components' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'receipt', label: 'Receipt' },
  { id: 'email', label: 'Email' },
] as const;

type SurfaceId = (typeof SURFACES)[number]['id'];

// Mirrors the `options` on brand.radius in the backend catalog — the API
// rejects anything outside this list.
const RADIUS_OPTIONS = ['0rem', '0.25rem', '0.5rem', '0.75rem', '1rem'] as const;

const THEME_LABELS: Record<ThemeChoice, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'Follow system',
};

export default function AppearancePage() {
  const [saved, setSaved] = React.useState<Branding | null>(null);
  const [draft, setDraft] = React.useState<Branding | null>(null);
  const [surface, setSurface] = React.useState<SurfaceId>('public');
  // The preview's own theme, independent of what the admin is working in —
  // you should be able to check dark without switching your whole session.
  const [previewDark, setPreviewDark] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    // Shaped like lib/branding.ts's getBranding(), but client-side: that
    // module is server-only, and this screen needs to re-read after saving.
    fetch(`${API}/branding`, { credentials: 'include' })
      .then((res) => {
        if (!res.ok) throw new Error('Request failed');
        return res.json() as Promise<Record<string, string>>;
      })
      .then((raw) => {
        if (cancelled) return;
        const resolved = fromCatalog(raw);
        setSaved(resolved);
        setDraft(resolved);
        setLoadError(null);
      })
      .catch(() => {
        if (!cancelled) setLoadError('Could not load the current branding.');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const palette = draft ? matchPalette(draft.colors) : null;
  const dirty = !!draft && !!saved && JSON.stringify(draft) !== JSON.stringify(saved);

  const setColor = (key: keyof BrandColors, hex: string) =>
    setDraft((d) => (d ? { ...d, colors: { ...d.colors, [key]: hex } } : d));

  const setFont = (role: 'display' | 'body', font: string) =>
    setDraft((d) => (d ? { ...d, fonts: { ...d.fonts, [role]: font } } : d));

  const shuffle = () => {
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
    setDraft((d) =>
      d
        ? {
            ...d,
            colors: pick(PALETTES).colors,
            fonts: {
              display: pick(Object.keys(DISPLAY_FONTS)),
              body: pick(Object.keys(BODY_FONTS)),
            },
            radius: pick(RADIUS_OPTIONS),
          }
        : d,
    );
  };

  const copyPreset = async () => {
    try {
      await navigator.clipboard.writeText(
        encodePreset({ colors: draft!.colors, fonts: draft!.fonts, radius: draft!.radius }),
      );
      toast.success('Preset code copied. Paste it into another deployment to reuse this look.');
    } catch {
      toast.error('Could not reach the clipboard.');
    }
  };

  const pastePreset = async () => {
    let code = '';
    try {
      code = await navigator.clipboard.readText();
    } catch {
      toast.error('Could not read the clipboard. Check the browser permission.');
      return;
    }

    const payload = decodePreset(code);
    if (!payload) {
      toast.error('That clipboard content is not a preset code.');
      return;
    }
    // Fonts come from outside the app, so they are checked against what is
    // actually bundled rather than trusted — an unknown family would render
    // as the fallback and silently lose the look.
    if (!(payload.fonts.display in DISPLAY_FONTS) || !(payload.fonts.body in BODY_FONTS)) {
      toast.error('That preset uses a font this deployment does not bundle.');
      return;
    }

    setDraft((d) => (d ? { ...d, ...payload } : d));
    toast.success('Preset applied. Nothing is saved until you press Save.');
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const values: Record<string, string> = {
        ...Object.fromEntries(
          COLOR_KEYS.map((k) => [`brand.color.${k}`, draft.colors[k]]),
        ),
        'brand.font.display': draft.fonts.display,
        'brand.font.body': draft.fonts.body,
        'brand.radius': draft.radius,
        'brand.theme': draft.theme,
      };

      const res = await fetch(`${API}/branding`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? 'Save failed');
      }

      setSaved(fromCatalog((await res.json()) as Record<string, string>));
      toast.success('Appearance saved. The public site picks it up within a minute.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <div className="grid h-full place-items-center p-8 text-center">
        <div>
          <p className="text-sm text-red-600">{loadError}</p>
          <Link href="/dashboard/settings/association-info" className="mt-3 inline-block text-sm underline">
            Back to Association Info
          </Link>
        </div>
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-ink-faint">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading appearance…
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-panel-alt">
      <header className="flex flex-none items-center justify-between gap-4 border-b border-line bg-panel px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/settings/association-info"
            className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] text-ink-faint hover:bg-panel-alt"
          >
            <ArrowLeft className="h-4 w-4" />
            Settings
          </Link>
          <span className="text-[13px] font-semibold text-ink">Appearance</span>
        </div>
        <div className="flex items-center gap-2">
          {dirty && <span className="text-[11.5px] text-ink-faint">Unsaved changes</span>}
          <button
            onClick={() => setDraft(saved)}
            disabled={!dirty || saving}
            className="rounded-md border border-line px-3 py-1.5 text-[12.5px] font-medium disabled:opacity-40"
          >
            Discard
          </button>
          <button
            onClick={() => void save()}
            disabled={!dirty || saving}
            className="flex items-center gap-1.5 rounded-md bg-navy-950 px-3.5 py-1.5 text-[12.5px] font-semibold text-ink-inverse disabled:opacity-40"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-4 p-4">
        {/* ------------------------------------------------------- rail */}
        <aside className="flex w-56 flex-none flex-col overflow-hidden rounded-2xl bg-navy-950 shadow-lg">
          <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
            <RailRow
              label="Preset"
              value="Start from a look"
              affordance={<Sparkles className="h-3.5 w-3.5 text-white/50" />}
            >
              <PresetPicker
                onSelect={(preset) =>
                  setDraft({
                    ...draft,
                    colors: { ...preset.colors },
                    fonts: { ...preset.fonts },
                    radius: preset.radius,
                  })
                }
              />
            </RailRow>

            <div className="my-1.5 border-t border-white/10" />

            <RailRow
              label="Palette"
              value={palette?.name ?? 'Custom'}
              affordance={<Swatch color={draft.colors.primary} />}
            >
              <PalettePicker
                current={palette}
                onSelect={(p) => setDraft({ ...draft, colors: { ...p.colors } })}
              />
            </RailRow>

            <div className="my-1.5 border-t border-white/10" />

            {COLOR_KEYS.map((key) => (
              <RailRow
                key={key}
                label={COLOR_LABELS[key]}
                value={draft.colors[key]}
                affordance={<Swatch color={draft.colors[key]} />}
              >
                <ColorPicker
                  value={draft.colors[key]}
                  onChange={(hex) => setColor(key, hex)}
                />
              </RailRow>
            ))}

            <div className="my-1.5 border-t border-white/10" />

            <RailRow
              label="Heading font"
              value={draft.fonts.display}
              affordance={<span className="text-[13px] text-white/70">Aa</span>}
            >
              <FontPicker
                options={Object.keys(DISPLAY_FONTS)}
                value={draft.fonts.display}
                onChange={(f) => setFont('display', f)}
              />
            </RailRow>
            <RailRow
              label="Body font"
              value={draft.fonts.body}
              affordance={<span className="text-[13px] text-white/70">Aa</span>}
            >
              <FontPicker
                options={Object.keys(BODY_FONTS)}
                value={draft.fonts.body}
                onChange={(f) => setFont('body', f)}
              />
            </RailRow>

            <div className="my-1.5 border-t border-white/10" />

            <RailRow
              label="Corner radius"
              value={draft.radius === '0rem' ? 'Square' : draft.radius}
              affordance={
                <span
                  className="h-3.5 w-3.5 border-2 border-white/50"
                  style={{ borderRadius: draft.radius }}
                />
              }
            >
              <RadiusPicker
                options={RADIUS_OPTIONS}
                value={draft.radius}
                onChange={(r) => setDraft({ ...draft, radius: r })}
              />
            </RailRow>

            <RailRow
              label="Default theme"
              value={THEME_LABELS[draft.theme]}
              affordance={
                draft.theme === 'dark' ? (
                  <Moon className="h-3.5 w-3.5 text-white/60" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-white/60" />
                )
              }
            >
              <ChoicePicker
                options={THEME_CHOICES.map((c) => ({ value: c, label: THEME_LABELS[c] }))}
                value={draft.theme}
                onChange={(v) => setDraft({ ...draft, theme: v as ThemeChoice })}
                footnote="Members can override this for themselves from the topbar."
              />
            </RailRow>
          </div>

          <div className="flex-none space-y-1.5 border-t border-white/10 p-2">
            <div className="flex gap-1.5">
              <button
                onClick={() => void copyPreset()}
                title="Copy this look as a shareable code"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/10 py-2 text-[12px] font-medium text-white hover:bg-white/15"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
              <button
                onClick={() => void pastePreset()}
                title="Apply a preset code from the clipboard"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/10 py-2 text-[12px] font-medium text-white hover:bg-white/15"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                Paste
              </button>
            </div>
            <button
              onClick={shuffle}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/10 py-2 text-[12.5px] font-medium text-white hover:bg-white/15"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Shuffle
            </button>
            <button
              onClick={() =>
                setDraft({
                  ...draft,
                  colors: { ...DEFAULT_BRANDING.colors },
                  fonts: { ...DEFAULT_BRANDING.fonts },
                  radius: DEFAULT_BRANDING.radius,
                  theme: DEFAULT_BRANDING.theme,
                })
              }
              className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[12.5px] font-medium text-white/60 hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to defaults
            </button>
          </div>
        </aside>

        {/* ---------------------------------------------------- preview */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-panel">
          <div className="flex flex-none gap-1 border-b border-line px-3 py-2">
            {SURFACES.map((s) => (
              <button
                key={s.id}
                onClick={() => setSurface(s.id)}
                className={`rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                  surface === s.id
                    ? 'bg-navy-950 text-ink-inverse'
                    : 'text-ink-faint hover:bg-panel-alt'
                }`}
              >
                {s.label}
              </button>
            ))}
            <button
              onClick={() => setPreviewDark((v) => !v)}
              title={previewDark ? 'Preview in light' : 'Preview in dark'}
              className="ml-auto flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium text-ink-faint hover:bg-panel-alt"
            >
              {previewDark ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              {previewDark ? 'Dark' : 'Light'}
            </button>
          </div>

          {/*
            The draft's variables land here, not on :root, so the surrounding
            dashboard keeps the saved palette while the preview shows the
            unsaved one. Every font family's class is applied too, because the
            preview must render whichever pair is being tried — see
            allFontVariableClasses.
          */}
          <div
            /* `dark` on the wrapper itself, not an ancestor: globals.css's .dark
               block redefines the tokens on whatever element carries the class,
               and the configured --*-config values arrive here as inline style.
               Both land on this one element, so the derivation uses this
               draft's values regardless of the theme the admin is working in. */
            className={`min-h-0 flex-1 overflow-y-auto p-5 ${allFontVariableClasses} ${
              previewDark ? 'dark' : ''
            }`}
            style={{
              ...brandingCssVarStyle(draft),
              ['--font-display-active' as string]: `var(${fontVar(DISPLAY_FONTS, draft.fonts.display)})`,
              ['--font-body-active' as string]: `var(${fontVar(BODY_FONTS, draft.fonts.body)})`,
            }}
          >
            <div className="mx-auto max-w-3xl">
              {surface === 'public' && <PublicSitePreview brand={draft} />}
              {surface === 'components' && <ComponentsPreview />}
              {surface === 'dashboard' && <DashboardPreview />}
              {surface === 'receipt' && <ReceiptPreview brand={draft} />}
              {surface === 'email' && <EmailPreview brand={draft} />}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

/** Resolves a catalog response into the Branding shape, field by field. */
function fromCatalog(raw: Record<string, string>): Branding {
  const d = DEFAULT_BRANDING;
  const pick = (key: string, fallback: string) =>
    typeof raw[key] === 'string' && raw[key].trim() ? raw[key] : fallback;

  return {
    ...d,
    name: pick('brand.name', d.name),
    fullName: pick('brand.fullName', d.fullName),
    institution: pick('brand.institution', d.institution),
    logoUrl: pick('brand.logoUrl', d.logoUrl),
    siteUrl: pick('brand.siteUrl', d.siteUrl),
    email: pick('brand.email', d.email),
    phone: pick('brand.phone', d.phone),
    address: pick('brand.address', d.address),
    colors: Object.fromEntries(
      COLOR_KEYS.map((k) => [k, pick(`brand.color.${k}`, d.colors[k])]),
    ) as BrandColors,
    fonts: {
      display: pick('brand.font.display', d.fonts.display),
      body: pick('brand.font.body', d.fonts.body),
    },
    radius: pick('brand.radius', d.radius),
    theme: (() => {
      const value = pick('brand.theme', d.theme);
      return isThemeChoice(value) ? value : d.theme;
    })(),
  };
}

function fontVar(map: Record<string, { cssVar: string }>, name: string): string {
  return map[name]?.cssVar ?? Object.values(map)[0].cssVar;
}
