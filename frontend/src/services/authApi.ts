import { ApiError, InvalidResponseError } from "./apiError";
import { apiFetch } from "./apiClient";

import type { AuthUser, LoginInput, TokenResponse } from "../types/auth";

const API_URL = import.meta.env.VITE_API_URL;

function isAuthUser(value: unknown): value is AuthUser {
    return typeof value === "object" && value !== null &&
        "id" in value && typeof value.id === "number" &&
        "username" in value && typeof value.username === "string" &&
        "role" in value &&
        (value.role === "requester" || value.role === "reviewer" || value.role === "admin");
}

function isTokenResponse(value: unknown): value is TokenResponse {
    return typeof value === "object" && value !== null &&
        "access_token" in value && typeof value.access_token === "string" &&
        "token_type" in value && value.token_type === "bearer" &&
        "expires_in" in value && value.expires_in === 900;
}

async function readBody(response: Response): Promise<unknown> {
    try {
        return await response.json();
    } catch {
        throw new InvalidResponseError("The server returned malformed JSON.");
    }
}

async function parseError(response: Response): Promise<ApiError> {
    let message = `Request failed: ${response.status}`;
    try {
        const body: unknown = await response.json();
        if (typeof body === "object" && body !== null &&
            "error" in body && typeof body.error === "object" && body.error !== null &&
            "message" in body.error && typeof body.error.message === "string") {
            message = body.error.message;
        }
    } catch {
        // Keep the generic HTTP status message when the server body is not JSON.
    }
    return new ApiError(message, response.status);
}

function apiUrl(path: string): string {
    if (!API_URL) {
        throw new Error("VITE_API_URL is missing");
    }
    return `${API_URL.replace(/\/$/, "")}${path}`;
}

export async function login(input: LoginInput): Promise<TokenResponse> {
    const response = await apiFetch(apiUrl("/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input)
    }, false);
    if (!response.ok) {
        throw await parseError(response);
    }
    const data = await readBody(response);
    if (!isTokenResponse(data)) {
        throw new InvalidResponseError("The server returned invalid login data.");
    }
    return data;
}

export async function getCurrentUser(): Promise<AuthUser> {
    const response = await apiFetch(apiUrl("/auth/me"));
    if (!response.ok) {
        throw await parseError(response);
    }
    const data = await readBody(response);
    if (!isAuthUser(data)) {
        throw new InvalidResponseError("The server returned invalid account data.");
    }
    return data;
}
