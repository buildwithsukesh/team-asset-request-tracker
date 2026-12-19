
import { useState } from "react";

import Header from "./components/Header";
import RecordTable from "./components/RecordTable";
import RecordDetail from "./components/RecordDetail";
import RecordForm from "./components/RecordForm";
import RecordFilters from "./components/RecordFilters";
import Pagination from "./components/Pagination";

import { mockRecords } from "./data/mockRecords";

import type {
    TrackerRecord,
    StatusFilter,
    CategoryFilter,
    SortOption
} from "./types/record";

type View = "list" | "create" | "detail";

function App() {

    const [view, setView] =
        useState<View>("list");

    const [selectedRecord, setSelectedRecord] =
        useState<TrackerRecord | null>(null);

    const [search, setSearch] = useState("");

    const [status, setStatus] =
        useState<StatusFilter>("all");

    const [category, setCategory] =
        useState<CategoryFilter>("all");

    const [sort, setSort] =
        useState<SortOption>("updated_desc");

    const [page, setPage] = useState(1);

    const pageSize = 10;

    function handleNewRecord() {
        setView("create");
    }

    function handleSelectRecord(record: TrackerRecord) {
        setSelectedRecord(record);
        setView("detail");
    }

    function handleBack() {
        setSelectedRecord(null);
        setView("list");
    }

    const filteredRecords = mockRecords.filter(record => {
        const matchesSearch = record.title
            .toLowerCase()
            .includes(search.trim().toLowerCase());

        const matchesStatus =
            status === "all" || record.status === status;

        const matchesCategory =
            category === "all" ||
            record.category === category;

        return matchesSearch &&
               matchesStatus &&
               matchesCategory;
    });

    const sortedRecords = [...filteredRecords].sort((a, b) => {
        switch (sort) {
            case "title_asc":
                return a.title.localeCompare(b.title);

            case "title_desc":
                return b.title.localeCompare(a.title);

            case "created_asc":
                return Date.parse(a.created_at) -
                       Date.parse(b.created_at);

            case "created_desc":
                return Date.parse(b.created_at) -
                       Date.parse(a.created_at);

            case "updated_asc":
                return Date.parse(a.updated_at) -
                       Date.parse(b.updated_at);

            case "updated_desc":
                return Date.parse(b.updated_at) -
                       Date.parse(a.updated_at);
        }
    });

    const total = sortedRecords.length;

    const startIndex = (page - 1) * pageSize;

    const paginatedRecords = sortedRecords.slice(
        startIndex,
        page * pageSize
    );

    return (
        <main>

            {view === "list" && (
                <>
                    <Header
                        title="Records"
                        subtitle="Team Asset & Request Tracker"
                    />

                    <button
                        type="button"
                        onClick={handleNewRecord}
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

                    {total === 0 && (
                        <p>No records match your filters.</p>
                    )}

                    <RecordTable
                        records={paginatedRecords}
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

            {view === "create" && (
                <RecordForm onCancel={handleBack} />
            )}

            {view === "detail" && selectedRecord && (
                <RecordDetail
                    record={selectedRecord}
                    onBack={handleBack}
                />
            )}

        </main>
    );
}

export default App;
