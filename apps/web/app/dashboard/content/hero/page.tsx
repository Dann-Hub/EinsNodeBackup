import HeroImagesPanel from '../../views/admin/admin-tabs/site-content/HeroImagesPanel';

export default function HeroContentPage() {
    return (
        <div className="text-ink">
            <div className="mb-6">
                <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Hero Carousel</h1>
                <p className="text-ink-muted mt-1 text-sm">
                    The rotating photos at the top of the public homepage.
                </p>
            </div>
            <HeroImagesPanel />
        </div>
    );
}
