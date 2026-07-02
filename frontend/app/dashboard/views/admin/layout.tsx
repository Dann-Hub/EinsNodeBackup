import GlobalSocketListener from '@/components/GlobalSocketListener';

export default function DashboardLayout({
                                            children,
                                        }: {
    children: React.ReactNode;
}) {
    return (
        <div className="min-h-screen bg-slate-50">
            {/* Your Navbar / Sidebar components would go here */}

            {/* Mount the invisible listener exactly once */}
            <GlobalSocketListener />

            <main className="flex-1">
                {children}
            </main>
        </div>
    );
}