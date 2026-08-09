'use client';

/**
 * The designer's control rail.
 *
 * Modelled on shadcn's /create customizer: each row is label / current value /
 * affordance, and clicking it opens an anchored popover holding the actual
 * control. That keeps a dozen settings legible in a narrow column, which a
 * stacked form of eleven colour inputs and two selects is not.
 *
 * Rows are presentational — they own no state. The page holds the draft so
 * that preview, save and reset all read one source of truth.
 */

import * as React from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PALETTES, type Palette } from '@/lib/palettes';
import { PRESETS, type AppearancePreset } from '@/lib/presets';

export function RailRow({
  label,
  value,
  affordance,
  children,
  align = 'start',
}: {
  label: string;
  value: string;
  /** Swatch, "Aa" specimen, etc. Rendered at the row's right edge. */
  affordance?: React.ReactNode;
  /** Popover body. Omit to render a non-interactive row. */
  children?: React.ReactNode;
  align?: 'start' | 'center' | 'end';
}) {
  const row = (
    <div className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors hover:bg-white/10">
      {/* Label first and prominent, current value muted beneath it. shadcn's
          /create does the opposite — value emphasised, label as faint
          furniture — which reads well over its ten rows. This rail has
          sixteen, and at that length you are usually hunting for a control
          rather than reading state back, so the thing you scan by wins. */}
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-medium leading-none text-white">
          {label}
        </span>
        <span className="mt-1.5 block truncate text-[11px] leading-none text-white/55">
          {value}
        </span>
      </span>
      <span className="flex-none">{affordance ?? <ChevronRight className="h-3.5 w-3.5 text-white/40" />}</span>
    </div>
  );

  if (!children) return <div className="w-full">{row}</div>;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="w-full">
          {row}
        </button>
      </PopoverTrigger>
      <PopoverContent side="right" align={align} sideOffset={10} className="w-64 p-1.5">
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function Swatch({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <span
      className="inline-block rounded-full ring-1 ring-inset ring-black/20"
      style={{ background: color, width: size, height: size }}
    />
  );
}

/* ----------------------------------------------------------------- pickers */

export function PalettePicker({
  current,
  onSelect,
}: {
  current: Palette | null;
  onSelect: (palette: Palette) => void;
}) {
  return (
    <div className="max-h-80 space-y-0.5 overflow-y-auto">
      {PALETTES.map((palette) => (
        <button
          key={palette.id}
          type="button"
          onClick={() => onSelect(palette)}
          className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-panel-alt"
        >
          <span className="flex flex-none gap-0.5">
            <Swatch color={palette.colors.primary} />
            <Swatch color={palette.colors.accent} />
            <Swatch color={palette.colors.surfaceTint} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] font-medium text-ink">
              {palette.name}
            </span>
            <span className="block truncate text-[11px] text-ink-faint">
              {palette.description}
            </span>
          </span>
          {current?.id === palette.id && (
            <Check className="h-3.5 w-3.5 flex-none text-ink-faint" />
          )}
        </button>
      ))}
    </div>
  );
}

const HEX = /^#[0-9a-fA-F]{6}$/;

export function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (hex: string) => void;
}) {
  // Local draft so a half-typed "#1B4" doesn't blow away the live value on
  // every keystroke; the committed value only moves when the hex is complete.
  const [text, setText] = React.useState(value);

  // Re-sync when the value changes underneath an open popover — Shuffle or a
  // palette pick can do that. Adjusted during render rather than in an effect
  // (React's documented pattern) so it costs one re-render, not a cascade.
  const [lastValue, setLastValue] = React.useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
  }

  const commit = (next: string) => {
    setText(next);
    if (HEX.test(next.trim())) onChange(next.trim().toUpperCase());
  };

  return (
    <div className="space-y-2 p-1">
      <input
        type="color"
        value={HEX.test(value) ? value : '#000000'}
        onChange={(e) => commit(e.target.value)}
        className="h-24 w-full cursor-pointer rounded-md border border-line bg-transparent"
        aria-label="Colour"
      />
      <input
        value={text}
        onChange={(e) => commit(e.target.value)}
        spellCheck={false}
        className={`w-full rounded-md border bg-panel px-2 py-1.5 font-mono text-[12.5px] uppercase outline-none ${
          HEX.test(text.trim()) ? 'border-line' : 'border-red-500'
        }`}
        aria-label="Hex value"
      />
      {!HEX.test(text.trim()) && (
        <p className="px-0.5 text-[11px] text-red-600">
          Needs a 6-digit hex, e.g. #6E1423.
        </p>
      )}
    </div>
  );
}

export function PresetPicker({
  onSelect,
}: {
  onSelect: (preset: AppearancePreset) => void;
}) {
  return (
    <div className="max-h-80 space-y-0.5 overflow-y-auto">
      {PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          onClick={() => onSelect(preset)}
          className="flex w-full items-start gap-2.5 rounded-md px-2 py-2 text-left hover:bg-panel-alt"
        >
          <span className="mt-0.5 flex flex-none gap-0.5">
            <Swatch color={preset.colors.primary} />
            <Swatch color={preset.colors.accent} />
          </span>
          <span className="min-w-0 flex-1">
            <span
              className="block truncate text-[13px] font-medium text-ink"
              style={{ fontFamily: `'${preset.fonts.display}', serif` }}
            >
              {preset.name}
            </span>
            <span className="block text-[11px] leading-snug text-ink-faint">
              {preset.description}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function RadiusPicker({
  options,
  value,
  onChange,
}: {
  options: readonly string[];
  value: string;
  onChange: (radius: string) => void;
}) {
  return (
    <div className="space-y-0.5">
      {options.map((radius) => (
        <button
          key={radius}
          type="button"
          onClick={() => onChange(radius)}
          className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-panel-alt"
        >
          {/* The swatch *is* the value: a box drawn at that radius. */}
          <span
            className="h-6 w-6 flex-none border-2 border-ink-faint"
            style={{ borderRadius: radius }}
          />
          <span className="flex-1 text-[12.5px] text-ink">
            {radius === '0rem' ? 'Square' : radius}
          </span>
          {value === radius && <Check className="h-3.5 w-3.5 flex-none text-ink-faint" />}
        </button>
      ))}
    </div>
  );
}

/** Generic labelled-option list, for settings that are neither colour nor font. */
export function ChoicePicker({
  options,
  value,
  onChange,
  footnote,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  footnote?: string;
}) {
  return (
    <div className="space-y-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left hover:bg-panel-alt"
        >
          <span className="text-[12.5px] text-ink">{option.label}</span>
          {value === option.value && (
            <Check className="h-3.5 w-3.5 flex-none text-ink-faint" />
          )}
        </button>
      ))}
      {footnote && (
        <p className="border-t border-line px-2 pb-1 pt-2 text-[11px] leading-snug text-ink-faint">
          {footnote}
        </p>
      )}
    </div>
  );
}

export function FontPicker({
  options,
  value,
  onChange,
}: {
  options: readonly string[];
  value: string;
  onChange: (font: string) => void;
}) {
  return (
    <div className="space-y-0.5">
      {options.map((font) => (
        <button
          key={font}
          type="button"
          onClick={() => onChange(font)}
          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left hover:bg-panel-alt"
        >
          {/* Specimen in the family itself — the point of choosing is seeing it. */}
          <span className="text-[14px] text-ink" style={{ fontFamily: `'${font}', serif` }}>
            {font}
          </span>
          {value === font && <Check className="h-3.5 w-3.5 flex-none text-ink-faint" />}
        </button>
      ))}
    </div>
  );
}
