
import { useEffect, useRef } from "react";
import {
    Routes,
    Route,
    Navigate
} from "react-router";
import { useLocation } from "react-router";

import { useAuth } from "./auth/useAuth";
import LoginPage from "./pages/LoginPage";
import RecordsPage from "./pages/RecordsPage";
import CreateRecordPage from "./pages/CreateRecordPage";
import RecordDetailPage from "./pages/RecordDetailPage";
import EditRecordPage from "./pages/EditRecordPage";
import NotFoundPage from "./pages/NotFoundPage";

import "./App.css";

function App() {
    const location = useLocation();
    const { user, loading, logout } = useAuth();
    const mainRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        mainRef.current?.focus();
    }, [location.pathname]);

    return (
        <main className="app-main" ref={mainRef} tabIndex={-1}>
            {loading ? (
                <p role="status">Checking your session...</p>
            ) : user === null ? (
                <LoginPage />
            ) : (
                <>
                    <div className="session-bar">
                        <span>Signed in as {user.username} ({user.role})</span>
                        <button type="button" onClick={logout}>Sign out</button>
                    </div>
            <Routes>

                    <Route
                    path="/"
                    element={
                        <Navigate
                            to="/records"
                            replace
                        />
                    }
                />

                    <Route
                    path="/records"
                    element={<RecordsPage />}
                />

                    <Route
                    path="/records/new"
                    element={<CreateRecordPage />}
                />

                    <Route
                    path="/records/:id"
                    element={<RecordDetailPage />}
                />

                    <Route
                    path="/records/:id/edit"
                    element={<EditRecordPage />}
                />

                <Route
                    path="*"
                    element={<NotFoundPage />}
                />

            </Routes>
                </>
            )}
        </main>
    );
}

export default App;
