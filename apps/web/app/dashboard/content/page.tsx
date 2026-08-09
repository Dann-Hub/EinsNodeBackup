import { redirect } from 'next/navigation';

// Site Content split into per-section sidebar pages. This route survives only
// to keep old links working — notably the Google Drive consent flow's
// ?panel=gallery return URL.
export default async function SiteContentPage({
    searchParams,
}: {
    searchParams: Promise<{ panel?: string }>;
}) {
    const { panel } = await searchParams;
    const known = ['opportunities', 'spotlights', 'gallery', 'hero'];
    redirect(`/dashboard/content/${known.includes(panel ?? '') ? panel : 'opportunities'}`);
}
