import './globals.css';
import type { Metadata, Viewport } from 'next';
import {AuthProvider} from "@/context/AuthContext";
import { BrandingProvider } from '@/context/BrandingContext';
import { Toaster } from 'sonner';
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister';
import { config } from '@fortawesome/fontawesome-svg-core';
import '@fortawesome/fontawesome-svg-core/styles.css';
import { getBranding, brandingCssVariables } from '@/lib/branding';
import { appShellFonts, resolveFonts } from '@/lib/fonts';
import { ThemeProvider } from '@/context/ThemeContext';
import { themeScript } from '@/lib/theme';

config.autoAddCss = false;

// The browser-chrome colour follows the dashboard chrome the association
// configured, so an installed PWA matches its own palette rather than the
// original navy.
export async function generateViewport(): Promise<Viewport> {
    const brand = await getBranding();
    return { themeColor: brand.colors.dashboard };
}

// Every identity string comes from this association's branding, so a new
// deployment only has to fill in the settings page — no code change and no
// rebuild. Falls back to the packaged defaults when the backend is down.
export async function generateMetadata(): Promise<Metadata> {
    const brand = await getBranding();
    const title = brand.tagline ? `${brand.name} — ${brand.tagline}` : brand.name;

    return {
        metadataBase: new URL(brand.siteUrl),
        title: {
            default: title,
            template: `%s | ${brand.name}`,
        },
        description: brand.description,
        applicationName: brand.name,
        openGraph: {
            type: 'website',
            siteName: brand.name,
            title,
            description: brand.description,
            url: '/',
            locale: 'en_GH',
            images: [{ url: brand.ogImageUrl, alt: `${brand.name} logo` }],
        },
        twitter: {
            card: 'summary',
            title,
            description: brand.description,
            images: [brand.ogImageUrl],
        },
        robots: {
            index: true,
            follow: true,
        },
        icons: {
            icon: brand.faviconUrl,
            apple: brand.logoUrl,
        },
        // Generated from branding by app/manifest.ts, which Next serves here.
        manifest: '/manifest.webmanifest',
        appleWebApp: {
            capable: true,
            title: brand.name,
            statusBarStyle: 'default',
        },
        other: {
            // Matches the dynamic themeColor in generateViewport().
            'msapplication-TileColor': brand.colors.dashboard,
        },
    };
}

// Origins the page talks to on first load beyond its own: the API (session
// probe + client data fetches) and Google's image CDN (gallery/spotlight
// photos redirect there). React hoists these <link>s into <head>.
// Local dev sets a relative URL (/api, same-origin proxy) — no preconnect
// needed there, and new URL() would throw on it.
const apiUrl = process.env.NEXT_PUBLIC_BACKEND_API_URL;
const API_ORIGIN = apiUrl && URL.canParse(apiUrl) ? new URL(apiUrl).origin : null;

export default async function RootLayout({
                                       children,
                                   }: {
    children: React.ReactNode;
}) {
    const brand = await getBranding();
    // Resolved here rather than in PublicShell so that --font-display-active
    // and --font-body-active exist on every page — /pay, /verify and the auth
    // pages render the editorial type outside the public shell.
    const fonts = resolveFonts(brand.fonts.display, brand.fonts.body);

    return (
        // suppressHydrationWarning is required, not cosmetic: the theme script
        // below adds `class="dark"` to this element before React hydrates, so
        // the server markup and the live DOM necessarily disagree here. It
        // suppresses that comparison for this element's own attributes only —
        // children are still checked normally.
        <html lang="en" suppressHydrationWarning>
        {/* An explicit <head> because two of these cannot be auto-hoisted:
            React can place a <link> on its own, but a synchronous inline
            <script> has ordering semantics it cannot infer, and a <style>
            would need a precedence/href pair to be deduplicated. Left as
            children of <html> they are invalid HTML and break hydration. */}
        <head>
            {API_ORIGIN && <link rel="preconnect" href={API_ORIGIN} crossOrigin="use-credentials" />}
            <link rel="preconnect" href="https://lh3.googleusercontent.com" />
            {/* This association's palette. Both design systems already resolve
                through custom properties, so overriding them here rebrands the
                whole app without touching a component. Values are hex-validated
                server-side before they reach this tag. */}
            <style dangerouslySetInnerHTML={{ __html: brandingCssVariables(brand) }} />
            {/* Runs before first paint so a dark viewer never sees a white
                flash. Must stay inline and synchronous — see themeScript.
                Ordered after the palette so the class it sets is applied
                against variables that already exist. */}
            <script dangerouslySetInnerHTML={{ __html: themeScript(brand.theme) }} />
        </head>
        <body
            className={`${appShellFonts.className} ${fonts.className} flex min-h-screen flex-col bg-panel`}
            style={fonts.style}
        >
        {/* Wrap everything inside the body with the AuthProvider */}
        <BrandingProvider branding={brand}>
        <ThemeProvider associationDefault={brand.theme}>
        <AuthProvider>
        {/*<Header />*/}
        <main className="flex-grow">
            {children}
        </main>
        </AuthProvider>
        </ThemeProvider>
        </BrandingProvider>
        <Toaster richColors position="top-right" />
        <ServiceWorkerRegister />
        </body>
        </html>
    );
}
