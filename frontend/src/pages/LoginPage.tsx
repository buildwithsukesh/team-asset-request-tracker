import { useState } from "react";
import type { FormEvent } from "react";

import { useAuth } from "../auth/useAuth";
import Header from "../components/Header";

function LoginPage() {
    const { login } = useAuth();
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setSaving(true);
        try {
            await login({ username, password });
        } catch {
            setError("Sign in failed. Check your username and password.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className="login-panel">
            <Header title="Sign in" subtitle="Team Asset & Request Tracker" />
            <form onSubmit={handleSubmit}>
                <div className="form-field">
                    <label htmlFor="login-username">Username</label>
                    <input
                        id="login-username"
                        name="username"
                        autoComplete="username"
                        required
                        value={username}
                        disabled={saving}
                        onChange={event => setUsername(event.target.value)}
                    />
                </div>
                <div className="form-field">
                    <label htmlFor="login-password">Password</label>
                    <input
                        id="login-password"
                        name="password"
                        type="password"
                        autoComplete="current-password"
                        required
                        value={password}
                        disabled={saving}
                        onChange={event => setPassword(event.target.value)}
                    />
                </div>
                {error && <p role="alert">{error}</p>}
                <button type="submit" disabled={saving}>
                    {saving ? "Signing in..." : "Sign in"}
                </button>
            </form>
        </section>
    );
}

export default LoginPage;
