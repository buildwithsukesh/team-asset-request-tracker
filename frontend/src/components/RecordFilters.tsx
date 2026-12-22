import type {
    StatusFilter,
    CategoryFilter,
    SortOption
} from "../types/record";

function isStatusFilter(value: string): value is StatusFilter {
    return (
        value === "all" ||
        value === "new" ||
        value === "in_review" ||
        value === "approved" ||
        value === "fulfilled" ||
        value === "rejected"
    );
}

function isCategoryFilter(value: string): value is CategoryFilter {
    return (
        value === "all" ||
        value === "hardware" ||
        value === "software" ||
        value === "access" ||
        value === "other"
    );
}

function isSortOption(value: string): value is SortOption {
    return (
        value === "title_asc" ||
        value === "title_desc" ||
        value === "created_asc" ||
        value === "created_desc" ||
        value === "updated_asc" ||
        value === "updated_desc"
    );
}

interface RecordFiltersProps {
    search: string;
    status: StatusFilter;
    category: CategoryFilter;
    sort: SortOption;

    onSearchChange: (value: string) => void;
    onStatusChange: (value: StatusFilter) => void;
    onCategoryChange: (value: CategoryFilter) => void;
    onSortChange: (value: SortOption) => void;
}

function RecordFilters({
    search,
    status,
    category,
    sort,
    onSearchChange,
    onStatusChange,
    onCategoryChange,
    onSortChange
}: RecordFiltersProps) {

    return (
        <section className="record-filters" aria-label="Record filters">
            <div className="filter-field">
                <label htmlFor="search">Search</label>
                <input
                    id="search"
                    type="search"
                    value={search}
                    onChange={event => onSearchChange(event.currentTarget.value)}
                />
            </div>

            <div className="filter-field">
                <label htmlFor="status">Status</label>
                <select
                    id="status"
                    value={status}
                    onChange={event => {
                        const value = event.currentTarget.value;
                        if (isStatusFilter(value)) {
                            onStatusChange(value);
                        }
                    }}
                >
                    <option value="all">All</option>
                    <option value="new">New</option>
                    <option value="in_review">In review</option>
                    <option value="approved">Approved</option>
                    <option value="fulfilled">Fulfilled</option>
                    <option value="rejected">Rejected</option>
                </select>
            </div>

            <div className="filter-field">
                <label htmlFor="category">Category</label>
                <select
                    id="category"
                    value={category}
                    onChange={event => {
                        const value = event.currentTarget.value;
                        if (isCategoryFilter(value)) {
                            onCategoryChange(value);
                        }
                    }}
                >
                    <option value="all">All</option>
                    <option value="hardware">Hardware</option>
                    <option value="software">Software</option>
                    <option value="access">Access</option>
                    <option value="other">Other</option>
                </select>
            </div>

            <div className="filter-field">
                <label htmlFor="sort">Sort</label>
                <select
                    id="sort"
                    value={sort}
                    onChange={event => {
                        const value = event.currentTarget.value;
                        if (isSortOption(value)) {
                            onSortChange(value);
                        }
                    }}
                >
                    <option value="title_asc">Title A-Z</option>
                    <option value="title_desc">Title Z-A</option>
                    <option value="created_asc">Oldest created</option>
                    <option value="created_desc">Newest created</option>
                    <option value="updated_asc">Oldest updated</option>
                    <option value="updated_desc">Newest updated</option>
                </select>
            </div>
        </section>
    );
}

export default RecordFilters;
