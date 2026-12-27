import { afterEach, describe, expect, it, vi } from "vitest";

import { apiFetch, clearAccessToken, getAccessToken, storeAccessToken } from "./apiClient";

afterEach(() => {
    clearAccessToken();
    vi.unstubAllGlobals();
});

describe("authenticated API requests", () => {
    it("adds the session bearer token to protected requests", async () => {
        const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
        vi.stubGlobal("fetch", fetchMock);
        storeAccessToken("fictional-access-token");

        await apiFetch("/records");

        const requestOptions = fetchMock.mock.calls[0]?.[1];
        expect(new Headers(requestOptions?.headers).get("Authorization")).toBe("Bearer fictional-access-token");
    });

    it("clears an expired session token and notifies the app", async () => {
        const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 401 }));
        vi.stubGlobal("fetch", fetchMock);
        storeAccessToken("fictional-expired-token");
        const sessionExpired = vi.fn();
        window.addEventListener("tracker:session-expired", sessionExpired);

        const response = await apiFetch("/records");

        expect(response.status).toBe(401);
        expect(getAccessToken()).toBeNull();
        expect(sessionExpired).toHaveBeenCalledTimes(1);
        window.removeEventListener("tracker:session-expired", sessionExpired);
    });
});
