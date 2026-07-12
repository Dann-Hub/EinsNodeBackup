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
        <div className="g-leaders grid max-w-[800px] grid-cols-3 gap-6">
          {executives.map((person) => (
            <div key={`${year}-${person.role}-${person.name}`} className="text-center">
              <LeaderPhoto photoUrl={person.photoUrl} name={person.name} />
              <div className="text-[12.5px] font-semibold" style={{ color: maroon }}>
                {person.role}
              </div>
              <div className="mt-[3px] text-sm font-semibold text-[oklch(20%_0.01_80)]">{person.name}</div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[14.5px] text-[oklch(48%_0.01_80)]">No executive records for this year yet.</p>
      )}
    </div>
  );
}
