export type UserRole = "requester" | "reviewer" | "admin";

export interface AuthUser {
    id: number;
    username: string;
    role: UserRole;
}

export interface LoginInput {
    username: string;
    password: string;
}

export interface TokenResponse {
    access_token: string;
    token_type: "bearer";
    expires_in: 900;
}
