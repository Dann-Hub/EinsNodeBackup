import './globals.css';
import type { Metadata } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import Footer from '@/components/Footer';
import {AuthProvider} from "@/context/AuthContext";
import { Toaster } from 'sonner';
import { config } from '@fortawesome/fontawesome-svg-core';
import '@fortawesome/fontawesome-svg-core/styles.css';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/site';
const inter = Inter({ subsets: ['latin'] });
const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-space-grotesk' });

config.autoAddCss = false;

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
                url: '/logo.jpg',
                width: 583,
                height: 692,
                alt: 'GESA-UENR logo',
            },
        ],
    },
    twitter: {
        card: 'summary',
        title: SITE_TITLE,
        description: SITE_DESCRIPTION,
        images: ['/logo.jpg'],
    },
    robots: {
        index: true,
        follow: true,
    },
};

export default function RootLayout({
                                       children,
                                   }: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en">
        {/* The flex layout ensures the Header is at the top,
        the main content expands to fill the middle,
        and the Footer is locked to the bottom.
      */}
        <body className={`${inter.className} ${spaceGrotesk.variable} flex min-h-screen flex-col bg-gray-50`}>
        {/* Wrap everything inside the body with the AuthProvider */}
        <AuthProvider>
        {/*<Header />*/}
        <main className="flex-grow">
            {children}
        </main>
        <Footer />
        </AuthProvider>
        <Toaster richColors position="top-right" />
        </body>
        </html>
    );
}