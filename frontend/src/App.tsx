import { useEffect, useRef, useState } from "react";

import Header from "./components/Header";
import Pagination from "./components/Pagination";
import RecordDetail from "./components/RecordDetail";
import RecordFilters from "./components/RecordFilters";
import RecordForm from "./components/RecordForm";
import RecordTable from "./components/RecordTable";

import {
    getRecords,
    getRecord,
    createRecord,
    updateRecord,
    moveRecord
} from "./services/recordsApi";
import { ApiError } from "./services/apiError";

import type {
    CategoryFilter,
    RecordInput,
    SortOption,
    StatusFilter,
    TrackerRecord,
    Status

} from "./types/record";

import "./App.css";

type View = "list" | "create" | "detail" | "edit";

function App() {
    const [message, setMessage] = useState("");
    const [view, setView] = useState<View>("list");
    const [selectedRecord, setSelectedRecord] =
        useState<TrackerRecord | null>(null);

    const [detailLoading, setDetailLoading] =
        useState(false);

    const [detailError, setDetailError] =
        useState(""); const [records, setRecords] = useState<TrackerRecord[]>([]);
    const [workflowError, setWorkflowError] = useState("");
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const moveRequestInProgress = useRef(false);
    const [total, setTotal] = useState(0);
    const [revision, setRevision] = useState(0);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState<StatusFilter>("all");
    const [category, setCategory] = useState<CategoryFilter>("all");
    const [sort, setSort] = useState<SortOption>("-id");
    const [page, setPage] = useState(1);
    const pageSize = 10;

    useEffect(() => {
        let ignore = false;

        if (view !== "list") {
            return;
        }

        async function loadRecords() {
            setLoading(true);
            setLoadError("");

            try {
                const result = await getRecords({
                    q: search,
                    status,
                    category,
                    sort,
                    limit: pageSize,
                    offset: (page - 1) * pageSize
                });

                if (!ignore) {
                    setRecords(result.records);
                    setTotal(result.total);
                }
            } catch {
                if (!ignore) {
                    setLoadError("Could not load records.");
                }
            } finally {
                if (!ignore) {
                    setLoading(false);
                }
            }
        }

        void loadRecords();

        return () => {
            ignore = true;
        };
    }, [search, status, category, sort, page, pageSize, view, revision]);

    async function handleMove(nextStatus: Status): Promise<void> {
        if (moveRequestInProgress.current || !selectedRecord) {
            return;
        }

        moveRequestInProgress.current = true;
        const recordId = selectedRecord.id;
        setUpdatingStatus(true);
        setWorkflowError("");
        setMessage("");

        try {
            const updatedRecord = await moveRecord(recordId, nextStatus);
            setSelectedRecord(updatedRecord);
            setMessage("Status updated");
            setRevision(previous => previous + 1);
        } catch (error: unknown) {
            if (error instanceof ApiError && error.status === 409) {
                setWorkflowError("That change is no longer allowed.");

                try {
                    const latestRecord = await getRecord(recordId);
                    setSelectedRecord(latestRecord);
                } catch {
                    setWorkflowError("That change is no longer allowed.");
                }
            } else {
                setWorkflowError("Could not update status. Please try again.");
            }
        } finally {
            moveRequestInProgress.current = false;
            setUpdatingStatus(false);
        }
    }

    function handleNewRecord() {
        setMessage("");
        setWorkflowError("");
        setView("create");
    }
    async function handleSelectRecord(
        record: TrackerRecord
    ) {

        setMessage("");
        setDetailError("");
        setWorkflowError("");
        setSelectedRecord(null);
        setDetailLoading(true);
        setView("detail");

        try {

            const data = await getRecord(record.id);

            setSelectedRecord(data);

        } catch {

            setDetailError(
                "Could not load the record."
            );

        } finally {

            setDetailLoading(false);
        }
    }

    function handleBack() {

        setMessage("");
        setSelectedRecord(null);
        setDetailError("");
        setWorkflowError("");
        setView("list");
    }

    async function handleCreate(
        data: RecordInput
    ): Promise<void> {

        const newRecord = await createRecord(data);

        setSelectedRecord(newRecord);

        setMessage("Record created");

        setPage(1);

        setRevision(previous => previous + 1);

        setView("detail");
    }

    async function handleUpdate(
        data: RecordInput
    ): Promise<void> {

        if (!selectedRecord) {
            return;
        }

        const changes: Partial<RecordInput> = {};

        if (data.title !== selectedRecord.title) {
            changes.title = data.title;
        }

        if (
            data.description !==
            selectedRecord.description
        ) {
            changes.description = data.description;
        }

        if (data.owner !== selectedRecord.owner) {
            changes.owner = data.owner;
        }

        if (data.category !== selectedRecord.category) {
            changes.category = data.category;
        }

        if (Object.keys(changes).length > 0) {

            const updated = await updateRecord(
                selectedRecord.id,
                changes
            );

            setSelectedRecord(updated);
        }

        setMessage("Record updated");

        setPage(1);

        setRevision(previous => previous + 1);

        setView("detail");
    }
    return (
        <main className="app-main">
            {message && <p role="status">{message}</p>}

            {view === "list" && (
                <>
                    <Header
                        title="Records"
                        subtitle="Team Asset & Request Tracker"
                    />

                    <button
                        type="button"
                        onClick={handleNewRecord}
                        disabled={loading || Boolean(loadError)}
                    >
                        New record
                    </button>

                    <RecordFilters
                        search={search}
                        status={status}
                        category={category}
                        sort={sort}
                        onSearchChange={value => {
                            setSearch(value);
                            setPage(1);
                        }}
                        onStatusChange={value => {
                            setStatus(value);
                            setPage(1);
                        }}
                        onCategoryChange={value => {
                            setCategory(value);
                            setPage(1);
                        }}
                        onSortChange={value => {
                            setSort(value);
                            setPage(1);
                        }}
                    />

                    {loading && <p role="status">Loading records</p>}

                    {loadError && <p role="alert">{loadError}</p>}

                    {!loading && !loadError && (
                        <>
                            {total === 0 && (
                                <p>No records match your filters.</p>
                            )}

                            <RecordTable
                                records={records}
                                onSelect={handleSelectRecord}
                            />

                            <Pagination
                                page={page}
                                pageSize={pageSize}
                                total={total}
                                onPrevious={() =>
                                    setPage(previous => previous - 1)
                                }
                                onNext={() =>
                                    setPage(previous => previous + 1)
                                }
                            />
                        </>
                    )}
                </>
            )}

            {view === "create" && (
                <RecordForm
                    onSubmit={handleCreate}
                    onCancel={handleBack}
                />
            )}

            {view === "detail" && (
                <>
                    {detailLoading && (
                        <section>
                            <h1>Record details</h1>
                            <p role="status">
                                Loading record
                            </p>
                        </section>
                    )}

                    {!detailLoading && detailError && (
                        <section>
                            <h1>Record details</h1>

                            <p role="alert">
                                {detailError}
                            </p>

                            <button
                                type="button"
                                onClick={handleBack}
                            >
                                Back to records
                            </button>
                        </section>
                    )}

                    {!detailLoading &&
                        !detailError &&
                        selectedRecord && (
                            <RecordDetail
                                record={selectedRecord}
                                onBack={handleBack}
                                onMove={handleMove}
                                isUpdating={updatingStatus}
                                workflowError={workflowError}
                                onEdit={() => {
                                    setMessage("");
                                    setWorkflowError("");
                                    setView("edit");
                                }}
                            />
                        )}
                </>
            )}

            {view === "edit" && selectedRecord && (
                <RecordForm
                    key={selectedRecord.id}
                    record={selectedRecord}
                    onSubmit={handleUpdate}
                    onCancel={() => setView("detail")}
                />
            )}
        </main>
    );
}

export default App;
