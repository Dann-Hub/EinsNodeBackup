'use client';

import { useMemo, useState } from 'react';
import LeaderPhoto from '@/components/LeaderPhoto';
import { T } from '@/lib/public-theme';
import { sortByPositionOrder } from '@/lib/position-order';
import type { ArchivedExecutive } from '@/lib/mock-content';

// /executives body: editorial intro with a sticky year-picker card, plus the
// executive card grid for the selected academic session.
export default function ExecutivesBrowser({
  years,
  executivesByYear,
}: {
  years: string[];
  executivesByYear: Record<string, ArchivedExecutive[]>;
}) {
  const [activeYear, setActiveYear] = useState(years[0]);
  const [open, setOpen] = useState(false);
  // Rosters arrive in whatever order the API returned them; show them by
  // seniority instead.
  const executives = useMemo(
    () => sortByPositionOrder(executivesByYear[activeYear] ?? [], (e) => e.role),
    [executivesByYear, activeYear],
  );

  return (
    <>
      {/* INTRO */}
      <section className="border-b" style={{ borderColor: T.line }}>
        <div className="g-pad g-section g-grid2 mx-auto grid max-w-[1180px] grid-cols-[1fr_360px] items-start gap-16 px-10 py-[84px]">
          <div>
            <div className="mb-[22px] flex items-center gap-3">
              <span style={{ color: T.gold, fontSize: 15 }}>★</span>
              <span
                className="text-[12.5px] font-bold uppercase tracking-[0.14em]"
                style={{ color: T.goldText }}
              >
                Meet our executives
              </span>
              <span style={{ color: T.gold, fontSize: 15 }}>★</span>
            </div>
            <h1
              className="f-serif m-0 mb-[22px] text-[46px] font-semibold leading-[1.12] tracking-[-0.015em] max-[860px]:text-[32px]"
              style={{ color: T.ink }}
            >
              Behind every success is a team of committed leaders steering our mission forward.
            </h1>
            <div className="mb-[26px] h-[3px] w-14" style={{ background: T.gold }} />
            <p className="m-0 max-w-[44em] text-[17px] leading-[1.75]" style={{ color: T.body }}>
              As a student-led association dedicated to nurturing growth and excellence, we create
              an environment where every member can develop their skills, deepen their knowledge,
              and unlock their full potential. On behalf of the Executive Body, we extend our
              warmest welcome — privileged to support and guide you throughout your academic
              journey and beyond. Your success remains our highest priority. Together, we build,
              we learn, and we rise.
            </p>
          </div>

          {/* YEAR PICKER */}
          <div
            className="rounded-[16px] border p-[30px] lg:sticky lg:top-24"
            style={{ background: T.tint, borderColor: T.line }}
          >
            <div
              className="mb-4 text-[11.5px] font-bold uppercase tracking-[0.12em]"
              style={{ color: T.goldText }}
            >
              Viewing session
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-3 rounded-[10px] border-none px-5 py-[14px] text-base font-bold"
                style={{ background: T.goldCta, color: T.goldCtaText }}
              >
                <span>{activeYear} Executives</span>
                <span
                  className="text-[13px] transition-transform duration-200"
                  style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
                >
                  ▼
                </span>
              </button>
              {open && (
                <div
                  className="absolute left-0 right-0 top-[calc(100%+8px)] z-20 overflow-hidden rounded-[10px] border bg-[var(--brand-card)] shadow-[0_20px_44px_-26px_rgba(40,20,10,0.4)]"
                  style={{ borderColor: T.line }}
                >
                  {years.map((year) => (
                    <button
                      key={year}
                      type="button"
                      onClick={() => {
                        setActiveYear(year);
                        setOpen(false);
                      }}
                      className="block w-full border-none px-5 py-[13px] text-left text-[15px] font-semibold hover:bg-[#F7F3EA]"
                      style={{
                        background: year === activeYear ? '#F7F3EA' : '#fff',
                        color: T.inkCard,
                        borderBottom: '1px solid #F0EBE1',
                      }}
                    >
                      {year} Executives
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="m-0 mt-5 text-[13.5px] leading-[1.6]" style={{ color: T.faint }}>
              Browse the executive body by academic session.
            </p>
          </div>
        </div>
      </section>

      {/* GRID */}
      <section className="border-b" style={{ background: T.tint, borderColor: T.line }}>
        <div className="g-pad g-section mx-auto max-w-[1180px] px-10 py-20">
          <div className="g-grid3 grid grid-cols-3 gap-7">
            {executives.map((executive) => (
              <div
                key={`${activeYear}-${executive.role}-${executive.name}`}
                className="overflow-hidden rounded-[16px] border bg-[var(--brand-card)] transition-[box-shadow,transform] duration-200 hover:-translate-y-1 hover:shadow-[0_24px_48px_-28px_rgba(40,20,10,0.45)]"
                style={{ borderColor: T.line }}
              >
                <LeaderPhoto
                  photoUrl={executive.photoUrl}
                  name={executive.name}
                  frameClass="h-[320px]"
                  sizes="(max-width: 860px) 100vw, 370px"
                />
                <div className="px-6 pb-6 pt-[22px]">
                  <div
                    className="mb-2 text-[11.5px] font-bold uppercase tracking-[0.1em]"
                    style={{ color: T.goldText }}
                  >
                    {executive.role}
                  </div>
                  <div
                    className="f-serif mb-4 text-[23px] font-semibold leading-[1.2]"
                    style={{ color: T.ink }}
                  >
                    {executive.name}
                  </div>
                  <div
                    className="flex items-center justify-between gap-[14px] border-t pt-4"
                    style={{ borderColor: T.lineSoft }}
                  >
                    <span className="text-[13px]" style={{ color: T.faint }}>
                      {executive.program ?? 'School of Engineering'}
                    </span>
                    <div className="flex gap-2">
                      {(
                        [
                          { label: 'in', url: executive.linkedinUrl },
                          { label: 'X', url: executive.xUrl },
                        ] as const
                      )
                        .filter((s) => s.url)
                        .map((s) => (
                          <a
                            key={s.label}
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold transition-colors hover:bg-[#6E1423] hover:text-white"
                            style={{ borderColor: '#E5DFD3', color: T.maroon }}
                          >
                            {s.label}
                          </a>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {executives.length === 0 && (
            <p className="text-[15px]" style={{ color: T.faint }}>
              No records for this session yet.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
