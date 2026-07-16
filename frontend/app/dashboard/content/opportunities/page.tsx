import OpportunitiesPanel from '../../views/admin/admin-tabs/site-content/OpportunitiesPanel';

export default function OpportunitiesContentPage() {
    return (
        <div className="text-ink">
            <div className="mb-6">
                <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Opportunities</h1>
                <p className="text-ink-muted mt-1 text-sm">
                    Scholarships, internships, graduate programmes, and grants shown on the public site.
                </p>
            </div>
            <OpportunitiesPanel />
        </div>
    );
}
