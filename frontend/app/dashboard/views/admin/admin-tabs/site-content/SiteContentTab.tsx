'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { hasPermission, isAdmin } from '@/utils/permissions';
import OpportunitiesPanel from './OpportunitiesPanel';
import SpotlightsPanel from './SpotlightsPanel';
import GalleryPanel from './GalleryPanel';
import HeroImagesPanel from './HeroImagesPanel';
import BlogPanel from './BlogPanel';

type PanelId = 'opportunities' | 'spotlights' | 'gallery' | 'hero' | 'blog';

export default function SiteContentTab() {
    const { user } = useAuth();

    const panels: { id: PanelId; label: string; visible: boolean }[] = [
        { id: 'opportunities', label: 'Opportunities', visible: hasPermission(user, 'opportunities.manage') },
        { id: 'spotlights', label: 'Spotlights', visible: hasPermission(user, 'spotlights.manage') },
        { id: 'gallery', label: 'Gallery', visible: hasPermission(user, 'gallery.manage') },
        // Hero uploads are admin-only on the backend (@Roles(ADMIN))
        { id: 'hero', label: 'Hero Carousel', visible: isAdmin(user) },
        // Rich-text bulletins/blog posts authored in the GESA Editor
        { id: 'blog', label: 'Blog', visible: hasPermission(user, 'blog.manage') },
    ];
    const visiblePanels = panels.filter((p) => p.visible);
    const [active, setActive] = useState<PanelId>(visiblePanels[0]?.id ?? 'opportunities');

    // Deep-link support (?panel=gallery) — used by the Google Drive consent
    // flow to land the admin back on the panel they started from.
    useEffect(() => {
        const timer = setTimeout(() => {
            const requested = new URLSearchParams(window.location.search).get('panel') as PanelId | null;
            if (requested && panels.some((p) => p.id === requested && p.visible)) {
                setActive(requested);
            }
        }, 0);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    return (
        <div className="text-ink">
            <div className="mb-6">
                <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Site Content</h1>
                <p className="text-ink-muted mt-1 text-sm">
                    What visitors see on the public website — opportunities, homepage spotlights, the photo
                    gallery, and the hero carousel.
                </p>
            </div>

            {/* PANEL SWITCHER */}
            <div className="flex flex-wrap gap-1 border-b border-line mb-6">
                {visiblePanels.map((panel) => (
                    <button
                        key={panel.id}
                        onClick={() => setActive(panel.id)}
                        className={`px-4 py-2.5 text-sm font-bold rounded-t-md transition-colors border-b-2 -mb-px ${
                            active === panel.id
                                ? 'border-navy-950 text-ink'
                                : 'border-transparent text-ink-faint hover:text-ink-muted'
                        }`}
                    >
                        {panel.label}
                    </button>
                ))}
            </div>

            {active === 'opportunities' && <OpportunitiesPanel />}
            {active === 'spotlights' && <SpotlightsPanel />}
            {active === 'gallery' && <GalleryPanel />}
            {active === 'hero' && <HeroImagesPanel />}
            {active === 'blog' && <BlogPanel />}
        </div>
    );
}
