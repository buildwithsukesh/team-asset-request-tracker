import type { ReactNode } from "react";

import { AuthContext } from "../auth/authContext";

export function withAuthRole(children: ReactNode, role: "requester" | "reviewer" | "admin" = "requester") {
    const auth = {
    user: { id: 1, username: "test_user", role },
    loading: false,
    login: async () => undefined,
    logout: () => undefined
    };
    return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function withRequesterAuth(children: ReactNode) {
    return withAuthRole(children);
}
