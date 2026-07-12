import { Newsreader } from 'next/font/google';
import GesaNav from '@/components/GesaNav';
import SiteFooter from '@/components/SiteFooter';

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-newsreader',
});

// Shared chrome for every public page: nav, footer, serif display font, and
// the responsive overrides for the g-* layout classes.
export default function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${newsreader.variable} bg-white`}>
      <GesaNav />
      {children}
      <SiteFooter />
      <style>{`
        @media (max-width: 860px) {
          .g-pad { padding-left: 24px !important; padding-right: 24px !important; }
          .g-nav-links { display: none !important; }
          .g-nav-toggle { display: flex !important; }
          .g-hero { grid-template-columns: 1fr !important; }
          .g-hero-img { min-height: 220px !important; order: -1; }
          .g-hero-text { padding: 56px 24px !important; }
          .g-h1 { font-size: 32px !important; }
          .g-grid3 { grid-template-columns: 1fr !important; }
          .g-cards4 { grid-template-columns: 1fr 1fr !important; }
          .g-stats { grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)) !important; }
          .g-leaders { grid-template-columns: repeat(3, 1fr) !important; gap: 12px !important; }
          .g-split { grid-template-columns: 1fr !important; }
          .g-split-photo { max-width: 280px; }
          .g-gallery { grid-template-columns: 1fr 1fr !important; }
          .g-portal { flex-direction: column !important; align-items: flex-start !important; text-align: left; margin-left: 24px !important; margin-right: 24px !important; padding: 32px 24px !important; }
          .g-portal a { width: 100%; text-align: center; box-sizing: border-box; }
          .g-newsletter { flex-direction: column !important; align-items: flex-start !important; }
          .g-newsletter-form { width: 100%; }
          .g-newsletter-form input { flex: 1; width: auto !important; }
          .g-footer { flex-direction: column !important; align-items: flex-start !important; }
          .g-footer-grid { grid-template-columns: 1fr !important; gap: 32px !important; padding-top: 44px !important; padding-bottom: 44px !important; }
        }
      `}</style>
    </div>
  );
}
