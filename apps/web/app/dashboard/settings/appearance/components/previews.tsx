'use client';

/**
 * The five surfaces the appearance designer can preview.
 *
 * Every one of these is a *mock*, deliberately: rendering the real pages would
 * mean fetching live content and re-running their data paths inside a settings
 * screen. What matters here is whether a palette works, so each mock uses the
 * same tokens the real surface does — `T` for the public site, the navy/amber
 * variables for the dashboard, the receipt's letterhead fields, the email
 * template's layout — and reads the draft through the CSS variables the
 * wrapper scopes around them.
 *
 * That is why nothing below hardcodes a colour from the draft: they inherit it,
 * exactly as production does, so a token the real page uses but a mock forgets
 * shows up as an obvious mismatch rather than a silently wrong preview.
 */

import { T } from '@/lib/public-theme';
import type { Branding } from '@/lib/branding.shared';

const serif = { fontFamily: 'var(--font-display-active), Georgia, serif' };
const sans = { fontFamily: 'var(--font-body-active), system-ui, sans-serif' };

function Frame({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-6">
      <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-faint">
        {label}
      </div>
      <div className="overflow-hidden rounded-xl border border-line shadow-sm">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ public */

export function PublicSitePreview({ brand }: { brand: Branding }) {
  return (
    <div style={{ ...sans, background: T.bg }}>
      <Frame label="Navigation">
        <div
          className="flex items-center justify-between px-5 py-3"
          style={{ background: T.bg, borderBottom: `1px solid ${T.line}` }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="grid h-8 w-8 place-items-center rounded-full text-[11px] font-bold text-white"
              style={{ background: T.maroon }}
            >
              {brand.name.slice(0, 2).toUpperCase()}
            </span>
            <span className="text-[15px] font-extrabold" style={{ color: T.inkStrong }}>
              {brand.name}
            </span>
          </div>
          <div className="flex items-center gap-4 text-[12.5px]">
            <span style={{ color: T.maroon, fontWeight: 600 }}>Home</span>
            <span style={{ color: '#4A433B' }}>Events</span>
            <span style={{ color: '#4A433B' }}>Gallery</span>
            <span
              className="rounded-lg px-3 py-1.5 text-[12px] font-semibold text-white"
              style={{ background: T.maroon }}
            >
              Members Portal
            </span>
          </div>
        </div>
      </Frame>

      <Frame label="Hero">
        <div className="px-7 py-9" style={{ background: T.bg }}>
          <p
            className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em]"
            style={{ color: T.maroon }}
          >
            {brand.fullName || brand.name}
          </p>
          <h1
            className="mb-3 text-[34px] font-semibold leading-[1.08] tracking-[-0.015em]"
            style={{ ...serif, color: T.ink }}
          >
            Membership, organized
          </h1>
          <p className="mb-5 max-w-[34em] text-[14px] leading-[1.6]" style={{ color: T.bodySoft }}>
            Dues, events and receipts in one place — the display face here is your
            heading font, this paragraph your body font.
          </p>
          <div className="flex gap-2.5">
            <span
              className="rounded-lg px-4 py-2 text-[13px] font-semibold text-white"
              style={{ background: T.maroon }}
            >
              Pay your dues
            </span>
            <span
              className="rounded-lg px-4 py-2 text-[13px] font-semibold"
              style={{ background: T.goldCta, color: T.goldCtaText }}
            >
              Join us
            </span>
          </div>
        </div>
      </Frame>

      <Frame label="Tinted section &amp; card">
        <div className="px-7 py-7" style={{ background: T.tint }}>
          <h2 className="mb-4 text-[20px] font-semibold" style={{ ...serif, color: T.ink }}>
            Upcoming events
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {[
              { d: 'MAR 21', t: 'Annual General Meeting', v: 'Main Campus' },
              { d: 'APR 08', t: 'Career Fair', v: 'Main Auditorium' },
            ].map((e) => (
              <div
                key={e.t}
                className="rounded-xl p-4"
                style={{ background: T.card, border: `1px solid ${T.line}` }}
              >
                <span
                  className="rounded px-2 py-0.5 text-[10px] font-bold"
                  style={{ background: T.goldBadgeBg, color: T.goldText }}
                >
                  {e.d}
                </span>
                <div className="mt-2 text-[14px] font-semibold" style={{ color: T.inkCard }}>
                  {e.t}
                </div>
                <div className="mt-1 text-[12px]" style={{ color: T.faint }}>
                  {e.v}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Frame>

      <Frame label="Footer">
        <div className="px-7 py-6" style={{ background: T.maroonDeep, color: '#fff' }}>
          <div className="text-[15px] font-semibold" style={{ ...serif }}>
            {brand.name}
          </div>
          <div className="mt-1.5 text-[12px]" style={{ color: 'rgba(255,255,255,0.72)' }}>
            {brand.institution || 'Your institution'}
          </div>
          <div className="mt-3 text-[12px]" style={{ color: T.gold }}>
            {brand.email || 'contact@example.org'}
          </div>
        </div>
      </Frame>
    </div>
  );
}

/* --------------------------------------------------------------- dashboard */

export function DashboardPreview() {
  return (
    <Frame label="Admin shell">
      {/* bg-navy-950 / text-amber-accent resolve through the same variables the
          real sidebar uses, so these two rows are a genuine check of the
          dashboard colours rather than a restatement of them. */}
      <div className="flex h-[320px]" style={sans}>
        <div className="flex w-44 flex-col gap-1 bg-navy-950 p-3">
          <div className="mb-3 flex items-center gap-2">
            <span className="h-6 w-6 rounded-full bg-white/90" />
            <span className="text-[13px] font-bold text-ink-inverse">Portal</span>
          </div>
          {['Dashboard', 'Members', 'Payment', 'Events'].map((item, i) => (
            <div
              key={item}
              className={`rounded-md px-2.5 py-1.5 text-[12.5px] ${
                i === 0
                  ? 'bg-white/10 font-semibold text-amber-accent'
                  : 'text-ink-inverse-muted'
              }`}
            >
              {item}
            </div>
          ))}
        </div>
        <div className="flex-1 bg-panel">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[13px] font-semibold text-ink">Members</span>
            <span className="rounded-md bg-navy-950 px-3 py-1.5 text-[11.5px] font-semibold text-ink-inverse">
              Add member
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3 p-4">
            {[
              ['Total members', '1,284'],
              ['Paid this year', '912'],
              ['Outstanding', '372'],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-line bg-panel-alt p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">
                  {label}
                </div>
                <div className="mt-1 text-[20px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ----------------------------------------------------------------- receipt */

export function ReceiptPreview({ brand }: { brand: Branding }) {
  return (
    <Frame label="Receipt letterhead">
      {/* Mirrors what payments.service.ts writes into the PDF: logo, full name,
          then address / phone / email / website, each omitted when unset. */}
      <div className="bg-[var(--brand-card)] px-8 py-7" style={sans}>
        <div className="flex items-start justify-between border-b-2 pb-4" style={{ borderColor: T.maroon }}>
          <div className="flex items-start gap-3">
            <span
              className="grid h-12 w-12 place-items-center rounded text-[13px] font-bold text-white"
              style={{ background: T.maroon }}
            >
              {brand.name.slice(0, 2).toUpperCase()}
            </span>
            <div>
              <div className="text-[16px] font-bold" style={{ ...serif, color: T.ink }}>
                {brand.fullName || brand.name}
              </div>
              <div className="mt-0.5 text-[11px] leading-[1.5]" style={{ color: T.faint }}>
                {brand.address || 'Address not set'}
                {brand.phone ? ` · ${brand.phone}` : ''}
                <br />
                {brand.email || 'email not set'}
                {brand.siteUrl ? ` · ${brand.siteUrl.replace(/^https?:\/\//, '')}` : ''}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: T.goldText }}>
              Official receipt
            </div>
            <div className="mt-0.5 font-mono text-[12px] font-bold" style={{ color: T.ink }}>
              RCT-2026-04812
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-y-2 text-[12px]">
          {[
            ['Member', 'Ama Serwaa Boateng'],
            ['Identifier', 'TESTMEM01'],
            ['Payment for', 'Annual Dues 2025/2026'],
            ['Date', '8 August 2026'],
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <span style={{ color: T.faint }}>{k}</span>
              <span className="text-right font-medium" style={{ color: T.ink }}>
                {v}
              </span>
            </div>
          ))}
        </div>

        <div
          className="mt-5 flex items-center justify-between rounded-lg px-4 py-3"
          style={{ background: T.tint }}
        >
          <span className="text-[12px] font-semibold" style={{ color: T.body }}>
            Amount paid
          </span>
          <span className="text-[19px] font-bold" style={{ color: T.maroon }}>
            GH¢ 150.00
          </span>
        </div>
      </div>
    </Frame>
  );
}

/* ------------------------------------------------------------------- email */

export function EmailPreview({ brand }: { brand: Branding }) {
  return (
    <Frame label="Password reset email">
      {/* Matches backend/src/mail/templates.ts: logo + name header, primary
          button, footer naming the association and linking the site. */}
      <div className="bg-[#F3F4F6] p-6">
        <div className="mx-auto max-w-[520px] rounded-lg bg-[var(--brand-card)] p-6" style={sans}>
          <div className="mb-5">
            <span
              className="grid h-11 w-11 place-items-center rounded-lg text-[13px] font-bold text-white"
              style={{ background: T.maroon }}
            >
              {brand.name.slice(0, 2).toUpperCase()}
            </span>
            <div className="mt-2.5 text-[16px] font-semibold" style={{ color: T.maroon }}>
              {brand.name}
            </div>
          </div>
          <p className="text-[13.5px] leading-[1.6] text-[#22303C]">Hello Ama,</p>
          <p className="mt-2 text-[13.5px] leading-[1.6] text-[#22303C]">
            We received a request to reset your {brand.name} password. The link below is
            valid for 1 hour.
          </p>
          <div className="my-5">
            <span
              className="inline-block rounded-lg px-5 py-2.5 text-[13.5px] font-semibold text-white"
              style={{ background: T.maroon }}
            >
              Reset your password
            </span>
          </div>
          <p className="text-[13.5px] leading-[1.6] text-[#22303C]">
            If you didn&apos;t request this, you can safely ignore this email.
          </p>
          <hr className="my-5 border-0 border-t border-[#E5E7EB]" />
          <div className="text-[11.5px] text-[#6B7280]">
            Sent by {brand.name}.{' '}
            <span style={{ color: T.maroon }}>
              {brand.siteUrl.replace(/^https?:\/\//, '')}
            </span>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* -------------------------------------------------------------- components */

export function ComponentsPreview() {
  return (
    <div style={sans}>
      <Frame label="Buttons">
        <div className="flex flex-wrap items-center gap-2.5 bg-[var(--brand-card)] p-5">
          <span
            className="rounded-lg px-4 py-2 text-[13px] font-semibold text-white"
            style={{ background: T.maroon }}
          >
            Primary
          </span>
          <span
            className="rounded-lg px-4 py-2 text-[13px] font-semibold"
            style={{ background: T.goldCta, color: T.goldCtaText }}
          >
            Accent
          </span>
          <span
            className="rounded-lg px-4 py-2 text-[13px] font-semibold"
            style={{ border: `1px solid ${T.lineStrong}`, color: T.body }}
          >
            Secondary
          </span>
          <span className="text-[13px] font-semibold underline" style={{ color: T.maroon }}>
            Link
          </span>
          <span
            className="rounded-lg px-4 py-2 text-[13px] font-semibold text-white opacity-50"
            style={{ background: T.maroon }}
          >
            Disabled
          </span>
        </div>
      </Frame>

      <Frame label="Form">
        <div className="space-y-3 bg-[var(--brand-card)] p-5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: T.body }}>
              Full name
            </label>
            <div
              className="rounded-lg px-3 py-2 text-[13px]"
              style={{ border: `1px solid ${T.lineStrong}`, color: T.faint }}
            >
              Ama Serwaa Boateng
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: T.body }}>
              Focused field
            </label>
            <div
              className="rounded-lg px-3 py-2 text-[13px]"
              style={{
                border: `1px solid ${T.maroon}`,
                boxShadow: `0 0 0 3px ${T.goldBadgeBg}`,
                color: T.ink,
              }}
            >
              ama@example.org
            </div>
          </div>
        </div>
      </Frame>

      <Frame label="Badges &amp; status">
        <div className="flex flex-wrap gap-2 bg-[var(--brand-card)] p-5">
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-bold"
            style={{ background: T.goldBadgeBg, color: T.goldText }}
          >
            Accent
          </span>
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-bold"
            style={{ background: T.graduateBg, color: T.graduateText }}
          >
            Paid
          </span>
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-bold"
            style={{ background: T.grantBg, color: T.grantText }}
          >
            Outstanding
          </span>
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-bold"
            style={{ background: T.internshipBg, color: T.internshipText }}
          >
            Pending
          </span>
        </div>
      </Frame>

      <Frame label="Typography scale">
        <div className="bg-[var(--brand-card)] p-5">
          <div className="text-[30px] font-semibold leading-tight" style={{ ...serif, color: T.ink }}>
            Display heading
          </div>
          <div className="mt-1 text-[19px] font-semibold" style={{ ...serif, color: T.inkCard }}>
            Section heading
          </div>
          <p className="mt-2 text-[13.5px] leading-[1.65]" style={{ color: T.body }}>
            Body copy in the configured body face. The quick brown fox jumps over the
            lazy dog — 0123456789.
          </p>
          <p className="mt-1.5 text-[12px]" style={{ color: T.muted }}>
            Muted secondary text.
          </p>
          <p className="mt-1.5 text-[11px]" style={{ color: T.fainter }}>
            Faint metadata, dates and captions.
          </p>
        </div>
      </Frame>

      <Frame label="Table">
        <div className="bg-[var(--brand-card)]">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr style={{ background: T.tint }}>
                {['Member', 'Bill', 'Status'].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-2 text-left text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: T.faint }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                ['Ama Boateng', 'Dues 2025/26', 'Paid'],
                ['Kofi Mensah', 'Dues 2025/26', 'Partial'],
              ].map((row) => (
                <tr key={row[0]} style={{ borderTop: `1px solid ${T.lineSoft}` }}>
                  {row.map((cell, i) => (
                    <td
                      key={cell}
                      className="px-4 py-2.5"
                      style={{ color: i === 0 ? T.inkCard : T.body }}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Frame>
    </div>
  );
}
