
export default function DashboardLayout({
                                            children,
                                        }: {
    children: React.ReactNode;
}) {
    return (
        <div className="min-h-screen bg-slate-50">
            {/* Your Navbar / Sidebar components would go here */}

            <main className="flex-1">
                {children}
            </main>
        </div>
    );
}