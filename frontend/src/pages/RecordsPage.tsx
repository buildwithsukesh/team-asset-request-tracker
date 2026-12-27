
import { useEffect, useState } from "react";

import {
    useNavigate,
    useSearchParams
} from "react-router";

import Header from "../components/Header";
import { useAuth } from "../auth/useAuth";
import Pagination from "../components/Pagination";
import RecordFilters from "../components/RecordFilters";
import RecordTable from "../components/RecordTable";

import { getRecords } from "../services/recordsApi";
import { InvalidResponseError } from "../services/apiError";

import type {
    CategoryFilter,
    SortOption,
    StatusFilter,
    TrackerRecord
} from "../types/record";

const validStatuses: StatusFilter[] = [
    "all",
    "new",
    "in_review",
    "approved",
    "fulfilled",
    "rejected"
];

const validCategories: CategoryFilter[] = [
    "all",
    "hardware",
    "software",
    "access",
    "other"
];

const validSortOptions: SortOption[] = [
    "id",
    "-id",
    "created_at",
    "-created_at",
    "title",
    "-title"
];

function readOption<T extends string>(
    value: string | null,
    options: readonly T[],
    fallback: T
): T {
    return options.find(
        option => option === value
    ) ?? fallback;
}

function RecordsPage() {

    const navigate = useNavigate();
    const { user } = useAuth();

    const [searchParams, setSearchParams] =
        useSearchParams();

    const search = searchParams.get("q") ?? "";

    // Lesson 7: Debounced API search value
    const [debouncedSearch, setDebouncedSearch] =
        useState(search);

    const status = readOption(
        searchParams.get("status"),
        validStatuses,
        "all"
    );

    const category = readOption(
        searchParams.get("category"),
        validCategories,
        "all"
    );

    const sort = readOption(
        searchParams.get("sort"),
        validSortOptions,
        "-id"
    );

    const pageSize = 10;

    const rawPage = searchParams.get("page");

    const parsedPage = Number(rawPage);

    const page =
        rawPage !== null &&
            /^\d+$/.test(rawPage) &&
            Number.isSafeInteger(parsedPage) &&
            parsedPage > 0 &&
            Number.isSafeInteger(
                (parsedPage - 1) * pageSize
            )
            ? parsedPage
            : 1;

    const [records, setRecords] =
        useState<TrackerRecord[]>([]);

    const [total, setTotal] = useState(0);

    const [loading, setLoading] = useState(true);

    const [loadError, setLoadError] = useState("");

    const [retryCount, setRetryCount] =
        useState(0);


    const isSearching =
        search !== debouncedSearch;

    const isBusy =
        loading || isSearching;

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            setDebouncedSearch(search);
        }, 300);

        return () => clearTimeout(timeoutId);
    }, [search]);

    useEffect(() => {
        if (loading || loadError) {
            return;
        }

        const lastPage = Math.max(1, Math.ceil(total / pageSize));
        if (page <= lastPage) {
            return;
        }

        const nextParams = new URLSearchParams(searchParams);
        if (lastPage === 1) {
            nextParams.delete("page");
        } else {
            nextParams.set("page", String(lastPage));
        }
        setSearchParams(nextParams, { replace: true });
    }, [loading, loadError, total, page, pageSize, searchParams, setSearchParams]);

    function updateFilter(
        key: string,
        value: string,
        defaultValue: string
    ) {

        const nextParams =
            new URLSearchParams(searchParams);

        if (value === defaultValue) {
            nextParams.delete(key);
        } else {
            nextParams.set(key, value);
        }

        nextParams.delete("page");

        setSearchParams(nextParams, {
            replace: key === "q"
        });
    }

    function updatePage(nextPage: number) {

        if (
            !Number.isSafeInteger(nextPage) ||
            nextPage < 1 ||
            !Number.isSafeInteger(
                (nextPage - 1) * pageSize
            )
        ) {
            return;
        }

        const nextParams =
            new URLSearchParams(searchParams);

        if (nextPage === 1) {

            nextParams.delete("page");

        } else {

            nextParams.set(
                "page",
                String(nextPage)
            );
        }

        setSearchParams(nextParams);
    }

    // Lesson 7: Debounce search for 300ms

    useEffect(() => {

        if (search !== debouncedSearch) {
            return;
        }

        let ignore = false;

        const controller = new AbortController();

        let timedOut = false;

        const timeoutId = setTimeout(() => {

            timedOut = true;

            controller.abort();

        }, 5000);

        async function loadRecords() {

            setLoading(true);
            setLoadError("");

            try {

                const result = await getRecords(
                    {
                        q: debouncedSearch,
                        status,
                        category,
                        sort,
                        limit: pageSize,
                        offset: (page - 1) * pageSize
                    },
                    controller.signal
                );

                if (!ignore) {

                    setRecords(result.records);
                    setTotal(result.total);
                }

            } catch (error: unknown) {

                if (ignore) {
                    return;
                }

                if (
                    controller.signal.aborted &&
                    !timedOut
                ) {
                    return;
                }

                setRecords([]);
                setTotal(0);

                setLoadError(
                    timedOut
                        ? "Request timed out. Please try again."
                        : error instanceof InvalidResponseError
                            ? error.message
                            : "Could not load records."
                );

            } finally {

                clearTimeout(timeoutId);

                if (!ignore) {

                    setLoading(false);
                }
            }
        }

        void loadRecords();

        return () => {

            ignore = true;

            clearTimeout(timeoutId);

            controller.abort();
        };

    }, [
        search,
        debouncedSearch,
        status,
        category,
        sort,
        page,
        pageSize,
        retryCount
    ]);


    function handleRetry() {

        setLoadError("");

        setLoading(true);

        setRetryCount(previous => previous + 1);
    }

    function handleNewRecord() {

        navigate({
            pathname: "/records/new",
            search: searchParams.toString()
        });
    }

    function handleSelectRecord(
        record: TrackerRecord
    ) {

        navigate({
            pathname: `/records/${record.id}`,
            search: searchParams.toString()
        });
    }

    return (
        <>

            <Header
                title="Records"
                subtitle="Team Asset & Request Tracker"
            />

            {user?.role === "requester" && (
                <button
                    type="button"
                    onClick={handleNewRecord}
                    disabled={isBusy || Boolean(loadError)}
                >
                    New record
                </button>
            )}

            <RecordFilters
                search={search}
                status={status}
                category={category}
                sort={sort}

                onSearchChange={value =>
                    updateFilter("q", value, "")
                }

                onStatusChange={value =>
                    updateFilter(
                        "status",
                        value,
                        "all"
                    )
                }

                onCategoryChange={value =>
                    updateFilter(
                        "category",
                        value,
                        "all"
                    )
                }

                onSortChange={value =>
                    updateFilter(
                        "sort",
                        value,
                        "-id"
                    )
                }
            />

            <section aria-label="Record results" aria-busy={isBusy}>
            {isBusy && (
                <p role="status">
                    {isSearching
                        ? "Searching records..."
                        : "Loading records"}
                </p>
            )}

            {!isBusy && loadError && (
                <section>

                    <p role="alert">
                        {loadError}
                    </p>

                    <button
                        type="button"
                        onClick={handleRetry}
                    >
                        Retry
                    </button>

                </section>
            )}

            {!isBusy && !loadError && (
                <>

                    {total === 0 && (
                        <p>
                            No records match your filters.
                        </p>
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
                            updatePage(page - 1)
                        }

                        onNext={() =>
                            updatePage(page + 1)
                        }
                    />

                </>
            )}
            </section>

        </>
    );
}

export default RecordsPage;
