import GalleryPanel from '../../views/admin/admin-tabs/site-content/GalleryPanel';

export default function GalleryContentPage() {
    return (
        <div className="text-ink">
            <div className="mb-6">
                <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Gallery</h1>
                <p className="text-ink-muted mt-1 text-sm">
                    Photo collections on the public gallery — device uploads, Drive folders, and Photos imports.
                </p>
            </div>
            <GalleryPanel />
        </div>
    );
}
