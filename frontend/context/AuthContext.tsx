'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';

interface User {
    id: string;
    name: string;
    email: string;
    role: string;
}

interface AuthContextType {
    user: User | null;
    login: (userData: User) => void;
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
                    // THIS IS CRUCIAL: It tells the browser to send the HttpOnly cookie!
                    credentials: 'include',
                });

                if (response.ok) {
                    const userData = await response.json();
                    setUser(userData);
                }
            } catch (error) {
                console.error("Session check failed");
            } finally {
                setIsLoading(false);
            }
        };

        checkSession();
    }, []);

    // Login now only saves the user data to state (the backend handles the cookie)
    const login = (userData: User) => {
        setUser(userData);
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
            console.error("Logout failed", err);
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