
import { useEffect, useRef, useState } from "react";

import {
    useNavigate,
    useParams,
    useLocation
} from "react-router";

import RecordForm from "../components/RecordForm";
import { useAuth } from "../auth/useAuth";

import {
    getRecord,
    updateRecord
} from "../services/recordsApi";

import {
    ApiError,
    InvalidResponseError
} from "../services/apiError";
import type { LoadError } from "../services/apiError";

import type {
    RecordInput,
    TrackerRecord
} from "../types/record";

interface EditRecordContentProps {
    recordId: number;
}

const invalidIdError: LoadError = {
    kind: "invalid-id",
    message: "Invalid record ID."
};

function EditRecordPage() {

    const { user } = useAuth();

    const location = useLocation();

    const { id } = useParams();

    const recordId = Number(id);

    const navigate = useNavigate();

    if (user?.role === "reviewer") {
        return <section><h1>Edit record</h1><p role="alert">You are not allowed to edit records.</p></section>;
    }

    const validId =
        id !== undefined &&
        /^\d+$/.test(id) &&
        Number.isSafeInteger(recordId) &&
        recordId > 0;

    // Validate the URL record ID
    if (!validId) {

        return (
            <section>

                <h1>Edit record</h1>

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
        <EditRecordContent
            key={recordId}
            recordId={recordId}
        />
    );
}

function EditRecordContent({
    recordId
}: EditRecordContentProps) {

    const navigate = useNavigate();

    const location = useLocation();

    const [record, setRecord] =
        useState<TrackerRecord | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [loadError, setLoadError] =
        useState<LoadError | null>(null);

    // Lesson 8: Retry trigger
    const [retryCount, setRetryCount] =
        useState(0);

    const active = useRef(false);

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

    async function handleUpdate(
        data: RecordInput
    ): Promise<void> {

        if (!record) {
            return;
        }

        const changes: Partial<RecordInput> = {};

        if (data.title !== record.title) {

            changes.title = data.title;
        }

        if (
            data.description !==
            record.description
        ) {

            changes.description = data.description;
        }

        if (data.category !== record.category) {

            changes.category = data.category;
        }

        const hasChanges =
            Object.keys(changes).length > 0;

        if (hasChanges) {

            await updateRecord(
                recordId,
                changes
            );
        }

        if (!active.current) {
            return;
        }

        const nextParams =
            new URLSearchParams(location.search);

        nextParams.delete("page");

        navigate(
            {
                pathname: `/records/${recordId}`,
                search: nextParams.toString()
            },
            {
                state: {
                    message: hasChanges
                        ? "Record updated"
                        : "No changes to save"
                },
                replace: true
            }
        );
    }

    function handleCancel() {

        navigate({
            pathname: `/records/${recordId}`,
            search: location.search
        });
    }

    function handleRetry() {

        setLoadError(null);

        setLoading(true);

        setRetryCount(previous => previous + 1);
    }

    if (loading) {

        return (
            <section>

                <h1>Edit record</h1>

                <p role="status">
                    Loading record
                </p>

            </section>
        );
    }

    // Error state
    if (loadError || !record) {

        return (
            <section>

                <h1>Edit record</h1>

                <p role="alert">
                    {loadError?.message ?? "Record not found."}
                </p>

                {loadError &&
                    (loadError.kind === "timeout" || loadError.kind === "request") && (
                    <button
                        type="button"
                        onClick={handleRetry}
                    >
                        Retry
                    </button>
                    )}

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
        <RecordForm
            key={record.id}
            record={record}
            onSubmit={handleUpdate}
            onCancel={handleCancel}
        />
    );
}

export default EditRecordPage;
