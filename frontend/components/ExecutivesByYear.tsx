'use client';

import { useMemo, useState } from 'react';
import LeaderPhoto from '@/components/LeaderPhoto';
import type { ArchivedExecutive } from '@/lib/public-content';

const maroon = 'oklch(32% 0.13 20)';

export default function ExecutivesByYear({
  currentYearLabel,
  currentExecutives,
  archive,
}: {
  currentYearLabel: string;
  currentExecutives: ArchivedExecutive[];
  archive: Record<string, ArchivedExecutive[]>;
}) {
  const years = useMemo(
    () => [currentYearLabel, ...Object.keys(archive)],
    [currentYearLabel, archive],
  );
  const [year, setYear] = useState(currentYearLabel);

  const executives = year === currentYearLabel ? currentExecutives : archive[year] ?? [];

  return (
    <div className="g-pad px-16 pb-20">
      <div className="mb-8 flex items-center gap-3">
        <label htmlFor="exec-year" className="text-[13.5px] text-[oklch(48%_0.01_80)]">
          Academic year
        </label>
        <select
          id="exec-year"
          value={year}
          onChange={(e) => setYear(e.target.value)}
          className="rounded-[7px] border border-[oklch(80%_0.01_80)] bg-white px-4 py-[10px] text-[13.5px] font-semibold text-[oklch(20%_0.01_80)]"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y} executives
            </option>
          ))}
        </select>
      </div>
      {executives.length > 0 ? (
        <div className="g-grid3 grid grid-cols-3 gap-6">
          {executives.map((person) => (
            <div
              key={`${year}-${person.role}-${person.name}`}
              className="overflow-hidden rounded-[10px] border border-[oklch(90%_0.01_80)] bg-white"
            >
              <LeaderPhoto
                photoUrl={person.photoUrl}
                name={person.name}
                frameClass="aspect-[4/5]"
                sizes="(max-width: 860px) 100vw, 33vw"
              />
              <div className="px-6 py-5">
                <div className="text-[12px] font-semibold uppercase tracking-[0.08em]" style={{ color: maroon }}>
                  {person.role}
                </div>
                <div className="mt-[5px] font-[family-name:var(--font-newsreader)] text-[20px] font-medium text-[oklch(18%_0.01_80)]">
                  {person.name}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[14.5px] text-[oklch(48%_0.01_80)]">No executive records for this year yet.</p>
      )}
    </div>
  );
}
