'use client';

import { useAuth } from '@/context/AuthContext';
import Navbar from '@/components/Navbar';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function DuesPage() {
    const { user, isLoading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!isLoading && !user) {
            router.push('/login');
        }
    }, [isLoading, user, router]);

    if (isLoading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-panel-alt">
                <div className="text-ink-muted font-medium">Loading...</div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-panel-alt">
            <Navbar />
            <main className="max-w-7xl mx-auto px-4 py-8">
                <h1 className="text-3xl font-bold text-ink mb-4">Dues Payment</h1>
                <p className="text-ink-muted">Dues payment feature coming soon.</p>
            </main>
        </div>
    );
}
