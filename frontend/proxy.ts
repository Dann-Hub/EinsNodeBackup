import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtDecode } from "jwt-decode";

// 1. Define exactly what the NestJS backend put into the token
interface EinsNodeJwtPayload {
    userId: string;
    email: string;
    role: string;
    iat?: number; // Issued at timestamp
    exp?: number; // Expiration timestamp
}

export function proxy(request: NextRequest) {
    const token = request.cookies.get('access_token')?.value;
    const { pathname } = request.nextUrl;

    // Example: Protecting an Executive-only route
    if (pathname.startsWith('/dashboard/admin')) {
        if (!token) return NextResponse.redirect(new URL('/login', request.url));

        try {
            // 2. Safely type the decoded token without using 'any'
            const decoded = jwtDecode<EinsNodeJwtPayload>(token);

            if (decoded.role !== 'EXECUTIVE') {
                // Bounce standard members back to the main dashboard
                return NextResponse.redirect(new URL('/dashboard', request.url));
            }
        }   catch {
        // If the token is completely malformed or invalid
        return NextResponse.redirect(new URL('/login', request.url));
    }
    }

    // ... your other standard routing logic ...

    return NextResponse.next();
}

export const config = {
    matcher: [
        '/dashboard/:path*',
        '/settings/:path*',
        '/login',
        '/register',
    ],
};