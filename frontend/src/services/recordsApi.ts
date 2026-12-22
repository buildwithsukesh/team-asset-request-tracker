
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

function isRecordListResponse(
    value: unknown
): value is RecordListResponse {

    return (
        typeof value === "object" &&
        value !== null &&

        "records" in value &&
        Array.isArray(value.records) &&
        value.records.every(isTrackerRecord) &&

        "total" in value &&
        typeof value.total === "number" &&
        Number.isInteger(value.total) &&
        value.total >= value.records.length
    );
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
        page: String(query.page),
        pageSize: String(query.pageSize)
    });

    const url =
        `${API_URL.replace(/\/$/, "")}/records?${params}`;

    const response = await mockFetch(url);

    if (!response.ok) {
        throw await parseApiError(response);
    }

    const data: unknown = await response.json();

    if (!isRecordListResponse(data)) {
        throw new Error("Invalid API response");
    }

    return data;
}


function extractFieldErrors(
    body: unknown
): FormErrors {

    const errors: FormErrors = {};

    if (
        typeof body !== "object" ||
        body === null ||
        !("errors" in body)
    ) {
        return errors;
    }

    const raw = body.errors;

    if (
        typeof raw !== "object" ||
        raw === null
    ) {
        return errors;
    }

    const fields = [
        "title",
        "description",
        "owner",
        "category"
    ] as const;

    for (const field of fields) {

        if (field in raw) {

            const value = Reflect.get(raw, field);

            if (typeof value === "string") {
                errors[field] = value;
            }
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
        "message" in body &&
        typeof body.message === "string"
    ) {
        message = body.message;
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
    return requestRecord(`/records/${id}/move`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ status })
    });
}
