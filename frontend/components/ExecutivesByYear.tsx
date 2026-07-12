'use client';

import { useMemo, useState } from 'react';
import PortraitCard from '@/components/PortraitCard';
import type { ArchivedExecutive } from '@/lib/public-content';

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
            <PortraitCard
              key={`${year}-${person.role}-${person.name}`}
              name={person.name}
              role={person.role}
              photoUrl={person.photoUrl}
            />
          ))}
        </div>
      ) : (
        <p className="text-[14.5px] text-[oklch(48%_0.01_80)]">No executive records for this year yet.</p>
      )}
    </div>
  );
}
