import PublicShell from '@/components/PublicShell';
import LeaderPhoto from '@/components/LeaderPhoto';
import { T } from '@/lib/public-theme';
import { getSpotlights } from '@/lib/public-api';
import { patron as mockPatron } from '@/lib/mock-content';

import { getBranding } from '@/lib/branding';
import type { Metadata } from 'next';

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();
  return {
    title: "Patron's Message",
    description: `A message from the patron of ${brand.fullName || brand.name}.`,
    alternates: { canonical: '/patrons-message' },
  };
}

export default async function PatronsMessagePage() {
  // Live patron spotlight with the full message; mock fallback while the
  // backend is unreachable or no message has been entered yet.
  const { patron: apiPatron } = await getSpotlights();
  const patron =
    apiPatron && (apiPatron.messageParagraphs?.length ?? 0) > 0 ? apiPatron : mockPatron;
  const paragraphs = patron.messageParagraphs ?? patron.paragraphs;

  return (
    <PublicShell>
      <section className="border-b" style={{ borderColor: T.line }}>
        <div className="g-pad g-section g-split mx-auto grid max-w-[1180px] grid-cols-[300px_1fr] items-start gap-14 px-10 py-[84px]">
          <div className="g-split-photo w-full lg:sticky lg:top-24">
            <LeaderPhoto
              photoUrl={patron.photoUrl}
              name={patron.name}
              frameClass="aspect-[15/19] rounded-[14px] shadow-[0_20px_40px_-24px_rgba(40,20,10,0.35)]"
              sizes="(max-width: 860px) calc(100vw - 44px), 300px"
            />
            <div className="mt-5">
              <div className="f-serif text-[22px] font-semibold leading-[1.2]" style={{ color: T.ink }}>
                {patron.name}
                {patron.nameSuffix && <span style={{ color: T.goldText }}> {patron.nameSuffix}</span>}
              </div>
              <div className="mt-1 text-[14.5px] font-bold" style={{ color: T.maroon }}>
                {patron.title}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-[22px] flex items-center gap-3">
              <span style={{ color: T.gold, fontSize: 15 }}>★</span>
              <span
                className="text-[12.5px] font-bold uppercase tracking-[0.14em]"
                style={{ color: T.goldText }}
              >
                Patron&#39;s message
              </span>
              <span style={{ color: T.gold, fontSize: 15 }}>★</span>
            </div>
            <h1
              className="f-serif m-0 mb-[22px] text-[42px] font-semibold leading-[1.14] tracking-[-0.015em] max-[860px]:text-[30px]"
              style={{ color: T.ink }}
            >
              A word from our patron
            </h1>
            <div className="mb-8 h-[3px] w-14" style={{ background: T.gold }} />
            {paragraphs.map((p) => (
              <p key={p} className="mb-5 max-w-[46em] text-[17px] leading-[1.8]" style={{ color: T.body }}>
                {p}
              </p>
            ))}
            <div className="mt-9 border-t pt-6" style={{ borderColor: T.lineSoft }}>
              <div className="f-serif text-[19px] font-semibold" style={{ color: T.ink }}>
                {patron.name}
              </div>
              <div className="mt-[2px] text-[13.5px]" style={{ color: T.faint }}>
                {patron.title}
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
