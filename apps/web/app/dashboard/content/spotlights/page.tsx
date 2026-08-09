import SpotlightsPanel from '../../views/admin/admin-tabs/site-content/SpotlightsPanel';

export default function SpotlightsContentPage() {
    return (
        <div className="text-ink">
            <div className="mb-6">
                <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Spotlights</h1>
                <p className="text-ink-muted mt-1 text-sm">
                    The homepage patron and personality-of-the-week features.
                </p>
            </div>
            <SpotlightsPanel />
        </div>
    );
}
