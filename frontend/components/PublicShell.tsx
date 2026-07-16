import { Public_Sans, Spectral } from 'next/font/google';
import GesaNav from '@/components/GesaNav';
import SiteFooter from '@/components/SiteFooter';
import { T } from '@/lib/public-theme';

const spectral = Spectral({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-spectral',
});

const publicSans = Public_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-public-sans',
});

// Shared chrome for every public page: nav, footer, the Spectral/Public Sans
// pairing, and the responsive overrides for the g-* layout classes.
export default function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`${spectral.variable} ${publicSans.variable} flex min-h-screen flex-col`}
      style={{
        background: T.bg,
        color: T.inkStrong,
        fontFamily: 'var(--font-public-sans), system-ui, sans-serif',
      }}
    >
      <GesaNav />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <style>{`
        .f-serif { font-family: var(--font-spectral), Georgia, serif; }
        ::selection { background: ${T.maroon}; color: #fff; }
        @media (max-width: 860px) {
          .g-pad { padding-left: 22px !important; padding-right: 22px !important; }
          .g-section { padding-top: 40px !important; padding-bottom: 40px !important; }
          .g-nav-links { display: none !important; }
          .g-nav-toggle { display: flex !important; }
          .g-nav-portal { display: none !important; }
          .g-h2 { font-size: 24px !important; }
          /* Hero: photo becomes full-bleed with the text overlaid on the
             bottom gradient (mobile design), instead of the split grid. */
          .g-hero { grid-template-columns: 1fr !important; min-height: 0 !important; position: relative; }
          .g-hero-img { min-height: 400px !important; }
          .g-hero-text {
            position: absolute; inset: 0; z-index: 2; justify-content: flex-end;
            padding: 0 22px 26px !important;
            background: linear-gradient(to top, rgba(20,10,12,0.82), rgba(20,10,12,0.25) 55%, transparent 80%);
            pointer-events: none;
          }
          .g-hero-text a { pointer-events: auto; }
          .g-hero-eyebrow { color: ${T.goldLight} !important; margin-bottom: 12px !important; }
          .g-h1 { font-size: 34px !important; color: #fff !important; margin-bottom: 14px !important; }
          .g-hero-sub { display: none !important; }
          .g-cta-gold-m { background: ${T.goldCta} !important; border-color: transparent !important; color: ${T.goldCtaText} !important; }
          .g-cta-ghost-m { background: rgba(255,255,255,0.12) !important; border-color: rgba(255,255,255,0.4) !important; color: #fff !important; }
          .g-grid3 { grid-template-columns: 1fr !important; }
          .g-grid2 { grid-template-columns: 1fr !important; }
          .g-split { grid-template-columns: 1fr !important; gap: 20px !important; }
          .g-split-photo { width: 100% !important; }
          .g-leaders { grid-template-columns: 1fr 1fr !important; gap: 16px !important; }
          .g-gallery { grid-template-columns: 1fr 1fr !important; }
          /* Horizontal scroll rows (events, gallery strips on the homepage). */
          .g-scroll-m { display: flex !important; overflow-x: auto; padding-bottom: 6px; }
          .g-scroll-m > * { flex: none; width: 250px; }
          .g-portal { flex-direction: column !important; align-items: flex-start !important; padding: 30px 24px !important; }
          .g-newsletter { flex-direction: column !important; align-items: stretch !important; }
          .g-newsletter-form { width: 100%; flex-direction: column !important; }
          .g-newsletter-form input { width: 100% !important; }
          .g-footer-grid { grid-template-columns: 1fr !important; gap: 32px !important; }
          .g-footer { flex-direction: column !important; align-items: flex-start !important; }
        }
      `}</style>
    </div>
  );
}
