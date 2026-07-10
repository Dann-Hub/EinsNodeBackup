'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { logger } from '@/utils/logger';

interface User {
    id: string;
    name?: string;
    email: string;
    role: string;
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

    // On initial load, check if the secure cookie is valid by pinging the backend
    useEffect(() => {
        const checkSession = async () => {
            try {
                const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/me`, {
                    credentials: 'include',
                });

                if (response.ok) {
                    const userData = await response.json();

                    // FIX: If the backend returns 'sub' instead of 'id' (from the JWT payload), map it safely!
                    const normalizedUser = {
                        ...userData,
                        id: userData.id || userData.sub,
                    };

                    setUser(normalizedUser);
                } else {
                    // FIX: If the response is 401 (no valid cookie), explicitly clear the user
                    setUser(null);
                }
            } catch {
                logger.error("Session check failed");
                setUser(null);
            } finally {
                setIsLoading(false);
            }
        };

        checkSession();
    }, []);

    // Login only saves the user data to state (the backend handles the cookie)
    const login = (userData: User | LoginPayload) => {
        // TypeScript safely checks if 'user' is a property of the incoming object
        const normalizedUser = 'user' in userData ? userData.user : userData;

        setUser(normalizedUser);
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