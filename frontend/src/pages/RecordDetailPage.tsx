
import { useEffect, useRef, useState } from "react";

import {
    useParams,
    useNavigate,
    useLocation
} from "react-router";

import RecordDetail from "../components/RecordDetail";
import { useAuth } from "../auth/useAuth";

import {
    getRecord,
    moveRecord
} from "../services/recordsApi";

import {
    ApiError,
    InvalidResponseError
} from "../services/apiError";
import type { LoadError } from "../services/apiError";

import type {
    TrackerRecord,
    Status
} from "../types/record";

interface RecordDetailContentProps {
    recordId: number;
}

const invalidIdError: LoadError = {
    kind: "invalid-id",
    message: "Invalid record ID."
};

function RecordDetailPage() {

    const { id } = useParams();

    const location = useLocation();

    const recordId = Number(id);

    const navigate = useNavigate();

    const validId =
        id !== undefined &&
        /^\d+$/.test(id) &&
        Number.isSafeInteger(recordId) &&
        recordId > 0;

    if (!validId) {

        return (
            <section>
                <h1>Record details</h1>

                <p role="alert">{invalidIdError.message}</p>

                <button
                    type="button"
                    onClick={() => navigate({
                        pathname: "/records",
                        search: location.search
                    })}
                >
                    Back to records
                </button>
            </section>
        );
    }

    return (
        <RecordDetailContent
            key={recordId}
            recordId={recordId}
        />
    );
}

function RecordDetailContent({
    recordId
}: RecordDetailContentProps) {

    const { user } = useAuth();

    const navigate = useNavigate();

    const location = useLocation();

    const [record, setRecord] =
        useState<TrackerRecord | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [loadError, setLoadError] =
        useState<LoadError | null>(null);

    const [workflowError, setWorkflowError] =
        useState("");

    const [updatingStatus, setUpdatingStatus] =
        useState(false);

    const [retryCount, setRetryCount] =
        useState(0);

    const [message, setMessage] = useState(() => {

        const state: unknown = location.state;

        if (
            typeof state === "object" &&
            state !== null &&
            "message" in state &&
            typeof state.message === "string"
        ) {
            return state.message;
        }

        return "";
    });

    const moveRequestInProgress = useRef(false);

    const active = useRef(false);

    useEffect(() => {

        if (location.state != null) {

            navigate(
                location.pathname +
                location.search +
                location.hash,
                {
                    replace: true,
                    state: null
                }
            );
        }

    }, [
        location.state,
        location.pathname,
        location.search,
        location.hash,
        navigate
    ]);

    useEffect(() => {

        let ignore = false;
        let timedOut = false;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, 5000);

        active.current = true;

        async function loadRecord() {

            setLoading(true);
            setLoadError(null);
            setRecord(null);

            try {

                const data = await getRecord(
                    recordId,
                    controller.signal
                );

                if (!ignore) {
                    setRecord(data);
                }

            } catch (error: unknown) {

                if (ignore) {
                    return;
                }

                if (
                    error instanceof Error &&
                    error.name === "AbortError"
                ) {
                    if (timedOut) {
                        setLoadError({
                            kind: "timeout",
                            message: "Request timed out. Please try again."
                        });
                    }

                    return;
                }

                if (
                    error instanceof ApiError &&
                    error.status === 404
                ) {
                    setLoadError({
                        kind: "not-found",
                        message: "Record not found."
                    });
                } else {
                    setLoadError({
                        kind: "request",
                        message: error instanceof InvalidResponseError
                            ? error.message
                            : "Could not load the record."
                    });
                }

            } finally {

                clearTimeout(timeoutId);

                if (!ignore) {
                    setLoading(false);
                }
            }
        }

        void loadRecord();

        return () => {
            ignore = true;
            clearTimeout(timeoutId);
            controller.abort();
            active.current = false;
        };

    }, [recordId, retryCount]);

    async function handleMove(
        nextStatus: Status
    ): Promise<void> {

        if (
            moveRequestInProgress.current ||
            !record
        ) {
            return;
        }

        moveRequestInProgress.current = true;

        setUpdatingStatus(true);
        setWorkflowError("");
        setMessage("");

        try {

            const updatedRecord = await moveRecord(
                recordId,
                nextStatus
            );

            if (active.current) {

                setRecord(updatedRecord);
                setMessage("Status updated");
            }

        } catch (error: unknown) {

            if (!active.current) {
                return;
            }

            if (
                error instanceof ApiError &&
                error.status === 409
            ) {

                setWorkflowError(
                    "That change is no longer allowed."
                );

                try {

                    const latestRecord =
                        await getRecord(recordId);

                    if (active.current) {
                        setRecord(latestRecord);
                    }

                } catch {

                    if (active.current) {

                        setWorkflowError(
                            "That change is no longer allowed. " +
                            "Could not refresh the record."
                        );
                    }
                }

            } else {

                setWorkflowError(
                    "Could not update status. Please try again."
                );
            }

        } finally {

            moveRequestInProgress.current = false;

            if (active.current) {
                setUpdatingStatus(false);
            }
        }
    }

    function handleRetry() {

        setLoadError(null);

        setLoading(true);

        setRetryCount(previous => previous + 1);
    }



    function handleBack() {

        navigate({
            pathname: "/records",
            search: location.search
        });
    }

    function handleEdit() {

        navigate({
            pathname: `/records/${recordId}/edit`,
            search: location.search
        });
    }
    return (
        <>
            {message && (
                <p role="status">
                    {message}
                </p>
            )}

            {loading && (
                <section>

                    <h1>Record details</h1>

                    <p role="status">
                        Loading record
                    </p>

                </section>
            )}

            {!loading && loadError && (
                <section>

                    <h1>Record details</h1>

                    <p role="alert">{loadError.message}</p>

                    {(loadError.kind === "timeout" || loadError.kind === "request") && (
                        <button
                            type="button"
                            onClick={handleRetry}
                        >
                            Retry
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={handleBack}
                    >
                        Back to records
                    </button>

                </section>
            )}

            {!loading &&
                !loadError &&
                record && (

                    <RecordDetail
                        record={record}
                        onBack={handleBack}
                        onMove={handleMove}
                        onEdit={handleEdit}
                        isUpdating={updatingStatus}
                        workflowError={workflowError}
                        role={user?.role ?? "requester"}
                    />

                )}

        </>
    );
}

export default RecordDetailPage;
