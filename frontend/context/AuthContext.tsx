'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { logger } from '@/utils/logger';

interface User {
    id: string;
    name?: string;
    userName?: string | null;
    email: string;
    role: string;
    // Effective permissions/current position titles resolved by the backend
    // (GET /auth/me) — admins and patrons come back with the full catalog.
    permissions?: string[];
    positions?: string[];
}

interface LoginPayload {
    user: User;
    access_token?: string;
}

interface AuthContextType {
    user: User | null;
    login: (userData: User | LoginPayload) => void; // Allow both formats
    logout: () => void;
    isAuthenticated: boolean;
    isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const router = useRouter();

    // Pings GET /auth/me — the source of truth for identity AND effective
    // permissions (resolved from the DB, so an ended executive term drops
    // off on the next check).
    const fetchMe = async (): Promise<User | null> => {
        const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/me`, {
            credentials: 'include',
        });

        if (!response.ok) return null;

        // Anonymous callers get 200 with an empty body (see backend
        // auth.controller getProfile) — that's "not logged in", not an error.
        const text = await response.text();
        if (!text) return null;
        const userData = JSON.parse(text);
        if (!userData?.id && !userData?.sub) return null;

        // FIX: If the backend returns 'sub' instead of 'id' (from the JWT payload), map it safely!
        return {
            ...userData,
            id: userData.id || userData.sub,
        };
    };

    // On initial load, check if the secure cookie is valid by pinging the backend
    useEffect(() => {
        const checkSession = async () => {
            try {
                setUser(await fetchMe());
            } catch (err) {
                logger.error("Session check failed", err);
                setUser(null);
            } finally {
                setIsLoading(false);
            }
        };

        checkSession();
    }, []);

    // Login saves the user data to state (the backend handles the cookie),
    // then refreshes from /auth/me — the login response carries identity
    // only, not the effective permissions the dashboard shell needs.
    const login = (userData: User | LoginPayload) => {
        // TypeScript safely checks if 'user' is a property of the incoming object
        const normalizedUser = 'user' in userData ? userData.user : userData;

        setUser(normalizedUser);
        fetchMe()
            .then((me) => { if (me) setUser(me); })
            .catch(() => logger.error("Post-login permission refresh failed"));
        router.push('/dashboard');
    };

    // Logout pings the backend to destroy the cookie, then clears state
    const logout = async () => {
        try {
            await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/logout`, {
                method: 'POST',
                credentials: 'include',
            });
        } catch (err) {
            logger.error("Logout failed", err);
        } finally {
            setUser(null);
            router.push('/login');
        }
    };

    return (
        <AuthContext.Provider value={{
            user,
            login,
            logout,
            isAuthenticated: !!user,
            isLoading
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}