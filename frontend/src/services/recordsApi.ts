
import { mockFetch } from "./mockApi";
import { ApiError } from "./apiError";

import type {
    TrackerRecord,
    RecordQuery,
    RecordListResponse,
    RecordInput,
    FormErrors,
    Status
} from "../types/record";

const API_URL = import.meta.env.VITE_API_URL;

function isFormField(value: string): value is keyof FormErrors {
    return (
        value === "title" ||
        value === "description" ||
        value === "owner" ||
        value === "category"
    );
}

function validationMessage(field: keyof FormErrors, issue: string): string {
    if (issue === "required") {
        return field === "category"
            ? "Please select a category."
            : `${field[0].toUpperCase()}${field.slice(1)} is required.`;
    }

    if (issue === "too_short" && field === "title") {
        return "Title must be at least 3 characters.";
    }

    if (issue === "too_long") {
        if (field === "title") {
            return "Title must not exceed 120 characters.";
        }
        if (field === "description") {
            return "Description must not exceed 2000 characters.";
        }
        if (field === "owner") {
            return "Owner must not exceed 80 characters.";
        }
    }

    if (issue === "invalid_value" && field === "category") {
        return "Please select a valid category.";
    }

    return issue;
}

interface ApiRecordListResponse {
    items: TrackerRecord[];
    total: number;
    limit: number;
    offset: number;
}

function isTrackerRecord(
    value: unknown
): value is TrackerRecord {

    if (typeof value !== "object" || value === null) {
        return false;
    }

    return (
        "id" in value &&
        typeof value.id === "number" &&
        Number.isInteger(value.id) &&
        value.id > 0 &&

        "title" in value &&
        typeof value.title === "string" &&

        "description" in value &&
        typeof value.description === "string" &&

        "owner" in value &&
        typeof value.owner === "string" &&

        "category" in value &&
        (
            value.category === "hardware" ||
            value.category === "software" ||
            value.category === "access" ||
            value.category === "other"
        ) &&

        "status" in value &&
        (
            value.status === "new" ||
            value.status === "in_review" ||
            value.status === "approved" ||
            value.status === "fulfilled" ||
            value.status === "rejected"
        ) &&

        "created_at" in value &&
        typeof value.created_at === "string" &&
        Number.isFinite(Date.parse(value.created_at)) &&

        "updated_at" in value &&
        typeof value.updated_at === "string" &&
        Number.isFinite(Date.parse(value.updated_at))
    );
}

function isApiRecordListResponse(
    value: unknown
): value is ApiRecordListResponse {
    if (
        typeof value !== "object" ||
        value === null ||
        !("items" in value) ||
        !Array.isArray(value.items) ||
        !("total" in value) ||
        typeof value.total !== "number" ||
        !Number.isInteger(value.total) ||
        !("limit" in value) ||
        typeof value.limit !== "number" ||
        !Number.isInteger(value.limit) ||
        value.limit < 1 ||
        value.limit > 100 ||
        !("offset" in value) ||
        typeof value.offset !== "number" ||
        !Number.isInteger(value.offset) ||
        value.offset < 0
    ) {
        return false;
    }

    const items: unknown[] = value.items;

    return value.total >= items.length && items.every(isTrackerRecord);
}

export async function getRecords(
    query: RecordQuery
): Promise<RecordListResponse> {

    if (typeof API_URL !== "string" || !API_URL) {
        throw new Error("VITE_API_URL is missing");
    }

    const params = new URLSearchParams({
        q: query.q,
        status: query.status,
        category: query.category,
        sort: query.sort,
        limit: String(query.limit),
        offset: String(query.offset)
    });

    const url =
        `${API_URL.replace(/\/$/, "")}/records?${params}`;

    const response = await mockFetch(url);

    if (!response.ok) {
        throw await parseApiError(response);
    }

    const data: unknown = await response.json();

    if (!isApiRecordListResponse(data)) {
        throw new Error("Invalid API response");
    }

    return {
        records: data.items,
        total: data.total
    };
}


function extractFieldErrors(
    body: unknown
): FormErrors {

    const errors: FormErrors = {};

    if (
        typeof body !== "object" ||
        body === null ||
        !("error" in body) ||
        typeof body.error !== "object" ||
        body.error === null ||
        !("details" in body.error) ||
        !Array.isArray(body.error.details)
    ) {
        return errors;
    }

    const details: unknown[] = body.error.details;

    for (const detail of details) {
        if (typeof detail !== "object" || detail === null) {
            continue;
        }

        if (
            "field" in detail &&
            typeof detail.field === "string" &&
            isFormField(detail.field) &&
            "issue" in detail &&
            typeof detail.issue === "string"
        ) {
            errors[detail.field] = validationMessage(detail.field, detail.issue);
        }
    }

    return errors;
}

async function parseApiError(
    response: Response
): Promise<ApiError> {
    let body: unknown;

    try {
        body = await response.json();
    } catch {
        body = undefined;
    }

    let message = `Request failed: ${response.status}`;

    if (
        typeof body === "object" &&
        body !== null &&
        "error" in body &&
        typeof body.error === "object" &&
        body.error !== null &&
        "message" in body.error &&
        typeof body.error.message === "string"
    ) {
        message = body.error.message;
    }

    return new ApiError(
        message,
        response.status,
        extractFieldErrors(body)
    );
}

async function requestRecord(
    path: string,
    options: RequestInit = {}
): Promise<TrackerRecord> {

    if (
        typeof API_URL !== "string" ||
        !API_URL
    ) {
        throw new Error("VITE_API_URL is missing");
    }

    const url =
        `${API_URL.replace(/\/$/, "")}${path}`;

    const response = await mockFetch(
        url,
        options
    );

    if (!response.ok) {
        throw await parseApiError(response);
    }

    const data: unknown = await response.json();

    if (!isTrackerRecord(data)) {
        throw new Error("Invalid API response");
    }

    return data;
}

export async function getRecord(
    id: number
): Promise<TrackerRecord> {

    return requestRecord(
        `/records/${id}`
    );
}

export async function createRecord(
    data: RecordInput
): Promise<TrackerRecord> {

    return requestRecord("/records", {

        method: "POST",

        headers: {
            "Content-Type": "application/json"
        },

        body: JSON.stringify(data)
    });
}

export async function updateRecord(
    id: number,
    changes: Partial<RecordInput>
): Promise<TrackerRecord> {

    return requestRecord(
        `/records/${id}`,
        {
            method: "PATCH",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(changes)
        }
    );
}

export async function moveRecord(
    id: number,
    status: Status
): Promise<TrackerRecord> {
    return requestRecord(`/records/${id}/transition`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ status })
    });
}
