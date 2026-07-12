// Heading block shared by the public subpages (/events, /gallery, …).
export default function PageHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="g-pad px-16 pb-4 pt-16">
      <p
        className="mb-[14px] text-[12.5px] font-semibold uppercase tracking-[0.14em]"
        style={{ color: 'oklch(32% 0.13 20)' }}
      >
        GESA-UENR
      </p>
      <h1 className="mb-[14px] font-[family-name:var(--font-newsreader)] text-[38px] font-medium leading-[1.2] text-[oklch(18%_0.01_80)]">
        {title}
      </h1>
      <p className="max-w-[560px] text-[15px] leading-[1.7] text-[oklch(40%_0.01_80)]">{subtitle}</p>
    </div>
  );
}
