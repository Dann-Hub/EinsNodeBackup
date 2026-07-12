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
        <div className="g-cards4 grid grid-cols-4 gap-x-6 gap-y-12">
          {executives.map((person) => (
            <div key={`${year}-${person.role}-${person.name}`}>
              <LeaderPhoto
                photoUrl={person.photoUrl}
                name={person.name}
                frameClass="mb-4 aspect-[4/5] rounded-[12px]"
                sizes="(max-width: 860px) 50vw, 25vw"
              />
              <div
                className="mb-[7px] h-[3px] w-7 rounded-full"
                style={{ background: 'oklch(72% 0.13 85)' }}
              />
              <div className="font-[family-name:var(--font-newsreader)] text-[19px] font-medium leading-[1.3] text-[oklch(18%_0.01_80)]">
                {person.name}
              </div>
              <div
                className="mt-[4px] text-[11.5px] font-semibold uppercase tracking-[0.1em]"
                style={{ color: maroon }}
              >
                {person.role}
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
