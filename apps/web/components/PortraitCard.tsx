import LeaderPhoto from '@/components/LeaderPhoto';

const maroon = 'oklch(32% 0.13 20)';

// Shared executive/leader treatment: rounded 4:5 portrait, gold accent
// tick, serif name, small-caps role. Used on the homepage leadership grid
// and the /executives page.
export default function PortraitCard({
  name,
  role,
  photoUrl,
}: {
  name: string;
  role: string;
  photoUrl: string | null;
}) {
  return (
    <div>
      <LeaderPhoto
        photoUrl={photoUrl}
        name={name}
        frameClass="mb-4 aspect-[4/5] rounded-[12px]"
        sizes="(max-width: 860px) 50vw, 25vw"
      />
      <div className="mb-[7px] h-[3px] w-7 rounded-full" style={{ background: 'oklch(72% 0.13 85)' }} />
      <div className="font-[family-name:var(--font-display-active)] text-[19px] font-medium leading-[1.3] text-[oklch(18%_0.01_80)]">
        {name}
      </div>
      <div className="mt-[4px] text-[11.5px] font-semibold uppercase tracking-[0.1em]" style={{ color: maroon }}>
        {role}
      </div>
    </div>
  );
}
