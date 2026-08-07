'use client';

import { createContext, useContext } from 'react';
import type { Branding } from '@/lib/branding';
import { DEFAULT_BRANDING } from '@/lib/branding.shared';

// Server components read branding directly with getBranding(). Client
// components can't — this carries the value the root layout already resolved
// down to them, so there's no second fetch and no flash of the wrong name.
const BrandingContext = createContext<Branding>(DEFAULT_BRANDING);

export function BrandingProvider({
  branding,
  children,
}: {
  branding: Branding;
  children: React.ReactNode;
}) {
  return (
    <BrandingContext.Provider value={branding}>
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding(): Branding {
  return useContext(BrandingContext);
}
