import './globals.css';
import { Inter, Space_Grotesk } from 'next/font/google';
import Footer from '@/components/Footer';
import {AuthProvider} from "@/context/AuthContext";
import { Toaster } from 'sonner';
import { config } from '@fortawesome/fontawesome-svg-core';
import '@fortawesome/fontawesome-svg-core/styles.css';
const inter = Inter({ subsets: ['latin'] });
const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-space-grotesk' });

config.autoAddCss = false;

export const metadata = {
    title: 'EinsNode Portal',
    description: 'Student Management and Authentication Portal',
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