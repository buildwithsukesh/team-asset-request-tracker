export type Category = "hardware" | "software" | "access" | "other";

export type Status =
    | "new"
    | "in_review"
    | "approved"
    | "fulfilled"
    | "rejected";

export interface TrackerRecord {
    readonly id: number; 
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
    "id" |
    "-id" |
    "created_at" |
    "-created_at" |
    "title" |
    "-title";


export interface RecordInput {
    title: string;
    description?: string;
    owner: string;
    category: Category;
}

export interface RecordFormData {
    title: string;
    description: string;
    owner: string;
    category: Category | "";
}

export interface FormErrors {
    title?: string;
    description?: string;
    owner?: string;
    category ?: string;

}

export interface RecordQuery {
    q: string;
    status: StatusFilter;
    category: CategoryFilter;
    sort: SortOption;
    limit: number;
    offset: number;
}

export interface RecordListResponse {
    records: TrackerRecord[];
    total: number;
}
