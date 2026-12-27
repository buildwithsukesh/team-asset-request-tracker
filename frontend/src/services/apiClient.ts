const TOKEN_KEY = "tracker_access_token";

export function getAccessToken(): string | null {
    return window.sessionStorage.getItem(TOKEN_KEY);
}

export function storeAccessToken(token: string): void {
    window.sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearAccessToken(): void {
    window.sessionStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(
    url: string,
    options: RequestInit = {},
    requiresAuthentication = true
): Promise<Response> {
    const headers = new Headers(options.headers);
    const token = requiresAuthentication ? getAccessToken() : null;

    if (token) {
        headers.set("Authorization", `Bearer ${token}`);
    }

    const response = await fetch(url, { ...options, headers });

    if (requiresAuthentication && response.status === 401) {
        clearAccessToken();
        window.dispatchEvent(new Event("tracker:session-expired"));
    }

    return response;
}
