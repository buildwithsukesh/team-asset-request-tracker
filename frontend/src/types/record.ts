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
