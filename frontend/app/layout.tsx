import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import {AuthProvider} from "@/context/AuthContext";
import { BrandingProvider } from '@/context/BrandingContext';
import { Toaster } from 'sonner';
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister';
import { config } from '@fortawesome/fontawesome-svg-core';
import '@fortawesome/fontawesome-svg-core/styles.css';
import { getBranding, brandingCssVariables } from '@/lib/branding';
const inter = Inter({ subsets: ['latin'] });
const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-space-grotesk' });

config.autoAddCss = false;

export const viewport: Viewport = {
    themeColor: '#0e1729',
};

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
        manifest: '/site.webmanifest',
        appleWebApp: {
            capable: true,
            title: brand.name,
            statusBarStyle: 'default',
        },
        other: {
            'msapplication-TileColor': '#0e1729',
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

    return (
        <html lang="en">
        {API_ORIGIN && <link rel="preconnect" href={API_ORIGIN} crossOrigin="use-credentials" />}
        <link rel="preconnect" href="https://lh3.googleusercontent.com" />
        {/* This association's palette. Both design systems already resolve
            through custom properties, so overriding them here rebrands the
            whole app without touching a component. Values are hex-validated
            server-side before they reach this tag. */}
        <style dangerouslySetInnerHTML={{ __html: brandingCssVariables(brand) }} />
        <body className={`${inter.className} ${spaceGrotesk.variable} flex min-h-screen flex-col bg-gray-50`}>
        {/* Wrap everything inside the body with the AuthProvider */}
        <BrandingProvider branding={brand}>
        <AuthProvider>
        {/*<Header />*/}
        <main className="flex-grow">
            {children}
        </main>
        </AuthProvider>
        </BrandingProvider>
        <Toaster richColors position="top-right" />
        <ServiceWorkerRegister />
        </body>
        </html>
    );
}
