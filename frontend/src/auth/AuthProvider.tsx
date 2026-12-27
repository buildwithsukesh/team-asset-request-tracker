import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { clearAccessToken, getAccessToken, storeAccessToken } from "../services/apiClient";
import { getCurrentUser, login as loginRequest } from "../services/authApi";
import { AuthContext } from "./authContext";

import type { AuthUser, LoginInput } from "../types/auth";

interface AuthProviderProps {
    children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;

        async function restoreSession() {
            if (!getAccessToken()) {
                setLoading(false);
                return;
            }
            try {
                const currentUser = await getCurrentUser();
                if (active) {
                    setUser(currentUser);
                }
            } catch {
                clearAccessToken();
                if (active) {
                    setUser(null);
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        function expireSession() {
            setUser(null);
        }

        window.addEventListener("tracker:session-expired", expireSession);
        void restoreSession();

        return () => {
            active = false;
            window.removeEventListener("tracker:session-expired", expireSession);
        };
    }, []);

    async function login(input: LoginInput): Promise<void> {
        const tokenResponse = await loginRequest(input);
        storeAccessToken(tokenResponse.access_token);
        try {
            setUser(await getCurrentUser());
        } catch (error: unknown) {
            clearAccessToken();
            throw error;
        }
    }

    function logout(): void {
        clearAccessToken();
        setUser(null);
    }

    return (
        <AuthContext.Provider value={{ user, loading, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
}
