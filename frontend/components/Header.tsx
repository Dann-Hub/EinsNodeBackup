import Link from 'next/link';

export default function Header() {
    return (
        <header className="bg-slate-900 text-white shadow-md">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex h-16 items-center justify-between">

                    {/* Brand Area */}
                    <div className="flex-shrink-0 flex items-center gap-2">
                        <div className="h-8 w-8 rounded bg-blue-600 flex items-center justify-center font-bold text-white">
                            E
                        </div>
                        <Link href="/frontend/public" className="text-xl font-bold tracking-tight text-slate-100 hover:text-white transition-colors">
                            EinsNode
                        </Link>
                    </div>

                    {/* Desktop Navigation */}
                    <nav className="hidden md:block">
                        <ul className="flex space-x-8">
                            <li>
                                <Link href="/dashboard" className="text-sm font-medium text-slate-300 hover:text-white transition-colors">
                                    Dashboard
                                </Link>
                            </li>
                            <li>
                                <Link href="/directory" className="text-sm font-medium text-slate-300 hover:text-white transition-colors">
                                    Directory
                                </Link>
                            </li>
                            <li>
                                <Link href="/settings" className="text-sm font-medium text-slate-300 hover:text-white transition-colors">
                                    Settings
                                </Link>
                            </li>
                        </ul>
                    </nav>

                    {/* User Profile / Action Area */}
                    <div className="flex items-center space-x-4">
            <span className="hidden text-sm font-medium text-slate-400 sm:block">
              Admin Portal
            </span>
                        <div className="h-6 w-px bg-slate-700 hidden sm:block"></div>
                        <button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-900">
                            Sign Out
                        </button>
                    </div>

                </div>
            </div>
        </header>
    );
}