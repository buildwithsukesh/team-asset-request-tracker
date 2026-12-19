export type Category = "hardware" | "software" | "access" | "other";

export type Status =
    | "new"
    | "in_review"
    | "approved"
    | "fulfilled"
    | "rejected";

export interface TrackerRecord {
    readonly id: string;
    title: string;
    description: string;
    owner: string;
    category: Category;
    status: Status;
    readonly created_at: string;
    readonly updated_at: string;
}

export type StatusFilter = Status | "all";

export type CategoryFilter = Category | "all";

export type SortOption =
    "title_asc" |
    "title_desc" |
    "created_asc" |
    "created_desc" |
    "updated_asc" |
    "updated_desc";
