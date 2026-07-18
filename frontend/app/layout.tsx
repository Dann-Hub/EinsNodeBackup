import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import {AuthProvider} from "@/context/AuthContext";
import { Toaster } from 'sonner';
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister';
import { config } from '@fortawesome/fontawesome-svg-core';
import '@fortawesome/fontawesome-svg-core/styles.css';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/site';
const inter = Inter({ subsets: ['latin'] });
const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-space-grotesk' });

config.autoAddCss = false;

export const viewport: Viewport = {
    themeColor: '#0e1729',
};

export const metadata: Metadata = {
    metadataBase: new URL(SITE_URL),
    title: {
        default: SITE_TITLE,
        template: `%s | ${SITE_NAME}`,
    },
    description: SITE_DESCRIPTION,
    applicationName: SITE_NAME,
    keywords: [
        'GESA',
        'GESA-UENR',
        'Ghana Engineering Students Association',
        'UENR',
        'University of Energy and Natural Resources',
        'Sunyani',
        'engineering students',
    ],
    openGraph: {
        type: 'website',
        siteName: SITE_NAME,
        title: SITE_TITLE,
        description: SITE_DESCRIPTION,
        url: '/',
        locale: 'en_GH',
        images: [
            {
                url: '/logo.png',
                width: 567,
                height: 567,
                alt: 'GESA-UENR logo',
            },
        ],
    },
    twitter: {
        card: 'summary',
        title: SITE_TITLE,
        description: SITE_DESCRIPTION,
        images: ['/logo.png'],
    },
    robots: {
        index: true,
        follow: true,
    },
    icons: {
        icon: [
            { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
            { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
            { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
        ],
        apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
    manifest: '/site.webmanifest',
    appleWebApp: {
        capable: true,
        title: 'GESA',
        statusBarStyle: 'default',
    },
    other: {
        'msapplication-TileImage': '/mstile-150x150.png',
        'msapplication-TileColor': '#0e1729',
    },
};

// Origins the page talks to on first load beyond its own: the API (session
// probe + client data fetches) and Google's image CDN (gallery/spotlight
// photos redirect there). React hoists these <link>s into <head>.
// Local dev sets a relative URL (/api, same-origin proxy) — no preconnect
// needed there, and new URL() would throw on it.
const apiUrl = process.env.NEXT_PUBLIC_BACKEND_API_URL;
const API_ORIGIN = apiUrl && URL.canParse(apiUrl) ? new URL(apiUrl).origin : null;

export default function RootLayout({
                                       children,
                                   }: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en">
        {API_ORIGIN && <link rel="preconnect" href={API_ORIGIN} crossOrigin="use-credentials" />}
        <link rel="preconnect" href="https://lh3.googleusercontent.com" />
        <body className={`${inter.className} ${spaceGrotesk.variable} flex min-h-screen flex-col bg-gray-50`}>
        {/* Wrap everything inside the body with the AuthProvider */}
        <AuthProvider>
        {/*<Header />*/}
        <main className="flex-grow">
            {children}
        </main>
        </AuthProvider>
        <Toaster richColors position="top-right" />
        <ServiceWorkerRegister />
        </body>
        </html>
    );
}