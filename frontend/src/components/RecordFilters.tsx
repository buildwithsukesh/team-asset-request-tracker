import type {
    StatusFilter,
    CategoryFilter,
    SortOption
} from "../types/record";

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
        <section aria-label="Record filters">

            <label htmlFor="search">Search</label>
            <input
                id="search"
                type="text"
                value={search}
                onChange={event =>
                    onSearchChange(event.target.value)
                }
            />

            <label htmlFor="status">Status</label>
            <select
                id="status"
                value={status}
                onChange={event =>
                    onStatusChange(
                        event.target.value as StatusFilter
                    )
                }
            >
                <option value="all">All</option>
                <option value="new">New</option>
                <option value="in_review">In review</option>
                <option value="approved">Approved</option>
                <option value="fulfilled">Fulfilled</option>
                <option value="rejected">Rejected</option>
            </select>

            <label htmlFor="category">Category</label>
            <select
                id="category"
                value={category}
                onChange={event =>
                    onCategoryChange(
                        event.target.value as CategoryFilter
                    )
                }
            >
                <option value="all">All</option>
                <option value="hardware">Hardware</option>
                <option value="software">Software</option>
                <option value="access">Access</option>
                <option value="other">Other</option>
            </select>

            <label htmlFor="sort">Sort</label>
            <select
                id="sort"
                value={sort}
                onChange={event =>
                    onSortChange(
                        event.target.value as SortOption
                    )
                }
            >
                <option value="title_asc">Title A-Z</option>
                <option value="title_desc">Title Z-A</option>
                <option value="created_asc">Oldest created</option>
                <option value="created_desc">Newest created</option>
                <option value="updated_asc">Oldest updated</option>
                <option value="updated_desc">Newest updated</option>
            </select>

        </section>
    );
}

export default RecordFilters;