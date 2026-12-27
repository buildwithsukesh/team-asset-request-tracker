import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "./AuthProvider";
import { useAuth } from "./useAuth";
import LoginPage from "../pages/LoginPage";
import type { getCurrentUser, login } from "../services/authApi";

type Login = typeof login;
type GetCurrentUser = typeof getCurrentUser;

const mocks = vi.hoisted(() => ({
    login: vi.fn<Login>(),
    getCurrentUser: vi.fn<GetCurrentUser>(),
    getAccessToken: vi.fn<() => string | null>(),
    storeAccessToken: vi.fn<(token: string) => void>(),
    clearAccessToken: vi.fn<() => void>()
}));

vi.mock("../services/authApi", () => ({
    login: mocks.login,
    getCurrentUser: mocks.getCurrentUser
}));

vi.mock("../services/apiClient", () => ({
    getAccessToken: mocks.getAccessToken,
    storeAccessToken: mocks.storeAccessToken,
    clearAccessToken: mocks.clearAccessToken
}));

function SessionStatus() {
    const { user, logout } = useAuth();
    return user
        ? <div><p>Signed in: {user.username}</p><button onClick={logout}>Sign out</button></div>
        : <LoginPage />;
}

describe("authentication session", () => {
    beforeEach(() => {
        mocks.login.mockReset();
        mocks.getCurrentUser.mockReset();
        mocks.getAccessToken.mockReset().mockReturnValue(null);
        mocks.storeAccessToken.mockReset();
        mocks.clearAccessToken.mockReset();
    });

    it("signs in, stores the token for the session, and signs out", async () => {
        mocks.login.mockResolvedValue({
            access_token: "test-token",
            token_type: "bearer",
            expires_in: 900
        });
        mocks.getCurrentUser.mockResolvedValue({
            id: 7,
            username: "day8_user",
            role: "requester"
        });

        render(<AuthProvider><SessionStatus /></AuthProvider>);
        await screen.findByRole("heading", { name: "Sign in" });
        fireEvent.change(screen.getByLabelText("Username"), { target: { value: "day8_user" } });
        fireEvent.change(screen.getByLabelText("Password"), { target: { value: "fictional-test-password" } });
        fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

        expect(await screen.findByText("Signed in: day8_user")).toBeInTheDocument();
        expect(mocks.login).toHaveBeenCalledWith({ username: "day8_user", password: "fictional-test-password" });
        expect(mocks.storeAccessToken).toHaveBeenCalledWith("test-token");
        expect(mocks.getCurrentUser).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
        expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
        expect(mocks.clearAccessToken).toHaveBeenCalledTimes(1);
    });

    it("returns to sign in when an authenticated request reports 401", async () => {
        mocks.getAccessToken.mockReturnValue("expired-test-token");
        mocks.getCurrentUser.mockRejectedValue(new Error("unauthorized"));

        render(<AuthProvider><SessionStatus /></AuthProvider>);
        expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
        await waitFor(() => expect(mocks.clearAccessToken).toHaveBeenCalled());
    });
});
