
import { mockRecords } from "../data/mockRecords";
import {
    canTransition,
    getAllowedTransitions
} from "../utils/workflow";

import type {
    TrackerRecord,
    RecordQuery,
    RecordListResponse,
    RecordInput,
    FormErrors,
    Status
} from "../types/record";

import { validateRecordForm } from "../utils/validation";

interface ApiErrorDetail {
    field: string;
    issue: string;
}

function errorResponse(
    status: number,
    code: string,
    message: string,
    details: ApiErrorDetail[] = []
): Response {
    return Response.json(
        { error: { code, message, details } },
        { status }
    );
}

function validationErrorResponse(errors: FormErrors): Response {
    const details: ApiErrorDetail[] = [];

    for (const field of ["title", "description", "owner", "category"] as const) {
        const message = errors[field];

        if (message) {
            const issue = message.includes("required")
                ? "required"
                : message.includes("at least")
                    ? "too_short"
                    : message.includes("must not exceed")
                        ? "too_long"
                        : "invalid_value";
            details.push({ field, issue });
        }
    }

    return errorResponse(
        422,
        "validation_error",
        "Request validation failed.",
        details
    );
}

function mockSaveErrorResponse(): Response | null {
    const errorMode = import.meta.env.VITE_MOCK_SAVE_ERROR;

    if (errorMode === "422") {
        return errorResponse(
            422,
            "validation_error",
            "Request validation failed.",
            [{ field: "title", issue: "too_short" }]
        );
    }

    if (errorMode === "500") {
        return errorResponse(
            500,
            "internal_error",
            "Mock 500 save failure."
        );
    }

    return null;
}

let database: TrackerRecord[] =
    mockRecords.map(record => ({ ...record }));

export function listRecords(
    query: RecordQuery
): RecordListResponse {

    const filtered = database.filter(record => {

        const searchTerm = query.q.trim().toLowerCase();
        const matchesSearch =
            record.title.toLowerCase().includes(searchTerm) ||
            record.description.toLowerCase().includes(searchTerm);

        const matchesStatus =
            query.status === "all" ||
            record.status === query.status;

        const matchesCategory =
            query.category === "all" ||
            record.category === query.category;

        return matchesSearch &&
            matchesStatus &&
            matchesCategory;
    });

    const sorted = [...filtered].sort((first, second) => {

        switch (query.sort) {

            case "id":
                return first.id - second.id;

            case "-id":
                return second.id - first.id;

            case "title":
                return first.title.localeCompare(second.title);

            case "-title":
                return second.title.localeCompare(first.title);

            case "created_at":
                return Date.parse(first.created_at) -
                    Date.parse(second.created_at);

            case "-created_at":
                return Date.parse(second.created_at) -
                    Date.parse(first.created_at);
        }
    });

    const total = sorted.length;

    const end = query.offset + query.limit;

    return {
        records: sorted.slice(query.offset, end)
            .map(record => ({ ...record })),
        total
    };
}

export function getRecordById(
    id: number
): TrackerRecord | undefined {

    const record = database.find(record => record.id === id);

    return record ? { ...record } : undefined;
}

function isRecordInput(
    value: unknown
): value is RecordInput {

    if (typeof value !== "object" || value === null) {
        return false;
    }

    return (
        "title" in value &&
        typeof value.title === "string" &&

        (!("description" in value) || typeof value.description === "string") &&

        "owner" in value &&
        typeof value.owner === "string" &&

        "category" in value &&
        (
            value.category === "hardware" ||
            value.category === "software" ||
            value.category === "access" ||
            value.category === "other"
        )
    );
}

function isStatus(value: unknown): value is Status {
    return (
        value === "new" ||
        value === "in_review" ||
        value === "approved" ||
        value === "fulfilled" ||
        value === "rejected"
    );
}

function delay(
    milliseconds: number,
    signal?: AbortSignal | null
): Promise<void> {

    return new Promise<void>((resolve, reject) => {

        if (signal?.aborted) {

            reject(
                new DOMException(
                    "Request cancelled",
                    "AbortError"
                )
            );

            return;
        }

        const timer = setTimeout(() => {

            signal?.removeEventListener(
                "abort",
                handleAbort
            );

            resolve();

        }, milliseconds);

        function handleAbort() {

            clearTimeout(timer);

            signal?.removeEventListener(
                "abort",
                handleAbort
            );

            reject(
                new DOMException(
                    "Request cancelled",
                    "AbortError"
                )
            );
        }

        signal?.addEventListener(
            "abort",
            handleAbort,
            { once: true }
        );
    });
}

export async function mockFetch(
    url: string,
    options: RequestInit = {}
): Promise<Response> {


    await delay(500, options.signal);

    const base = new URL(
        import.meta.env.VITE_API_URL,
        window.location.origin
    );

    const request = new URL(
        url,
        window.location.origin
    );

    const method =
        (options.method ?? "GET").toUpperCase();

    const recordsPath =
        `${base.pathname.replace(/\/$/, "")}/records`;

    if (request.origin !== base.origin) {
        return errorResponse(404, "not_found", "Path not found.");
    }


    // 1. GET /records — Retrieve records

    if (
        method === "GET" &&
        request.pathname === recordsPath
    ) {

        const params = request.searchParams;

        const q = params.get("q") ?? "";

        const status =
            params.get("status") ?? "all";

        const category =
            params.get("category") ?? "all";

        const sort =
            params.get("sort") ?? "-id";

        const limit =
            Number(params.get("limit") ?? "20");

        const offset =
            Number(params.get("offset") ?? "0");

        if (
            status !== "all" &&
            status !== "new" &&
            status !== "in_review" &&
            status !== "approved" &&
            status !== "fulfilled" &&
            status !== "rejected"
        ) {
            return errorResponse(422, "validation_error", "Invalid status.");
        }

        if (
            category !== "all" &&
            category !== "hardware" &&
            category !== "software" &&
            category !== "access" &&
            category !== "other"
        ) {
            return errorResponse(422, "validation_error", "Invalid category.");
        }

        if (
            sort !== "id" &&
            sort !== "-id" &&
            sort !== "created_at" &&
            sort !== "-created_at" &&
            sort !== "title" &&
            sort !== "-title"
        ) {
            return errorResponse(422, "validation_error", "Invalid sort.");
        }

        if (
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 100 ||
            !Number.isInteger(offset) ||
            offset < 0
        ) {
            return errorResponse(422, "validation_error", "Invalid pagination.");
        }

        const result = listRecords({
            q,
            status,
            category,
            sort,
            limit,
            offset
        });

        return Response.json({
            items: result.records,
            total: result.total,
            limit,
            offset
        }, {
            status: 200
        });
    }


    // 2. POST /records — Create record

    if (
        method === "POST" &&
        request.pathname === recordsPath
    ) {

        let body: unknown;

        try {
            body = JSON.parse(
                String(options.body ?? "")
            );
        } catch {
            return errorResponse(400, "invalid_json", "Request body is not valid JSON.");
        }

        if (
            !isRecordInput(body) ||
            Object.keys(body).some(key =>
                !["title", "description", "owner", "category"]
                    .includes(key)
            )
        ) {
            return errorResponse(422, "validation_error", "Invalid record data.");
        }

        const errors = validateRecordForm({
            title: body.title,
            description: body.description ?? "",
            owner: body.owner,
            category: body.category
        });

        if (Object.keys(errors).length > 0) {
            return validationErrorResponse(errors);
        }

        const mockError = mockSaveErrorResponse();
        if (mockError) {
            return mockError;
        }

        const newRecord = insertRecord({
            title: body.title.trim(),
            description: body.description?.trim() ?? "",
            owner: body.owner.trim(),
            category: body.category
        });

        return Response.json(newRecord, {
            status: 201
        });
    }

    const movePathPrefix = `${recordsPath}/`;

    if (
        request.pathname.startsWith(movePathPrefix) &&
        request.pathname.endsWith("/transition")
    ) {
        if (method !== "POST") {
            return errorResponse(405, "method_not_allowed", "Method not allowed.");
        }

        const idText = request.pathname.slice(
            movePathPrefix.length,
            -"/transition".length
        );

        if (!/^[1-9]\d*$/.test(idText)) {
            return errorResponse(422, "validation_error", "Invalid record ID.");
        }

        const id = Number(idText);

        if (!Number.isSafeInteger(id)) {
            return errorResponse(422, "validation_error", "Invalid record ID.");
        }

        const record = getRecordById(id);

        if (!record) {
            return errorResponse(404, "not_found", "Record not found.");
        }

        let body: unknown;

        try {
            body = JSON.parse(String(options.body ?? ""));
        } catch {
            return errorResponse(400, "invalid_json", "Request body is not valid JSON.");
        }

        if (
            typeof body !== "object" ||
            body === null ||
            Array.isArray(body) ||
            !("status" in body) ||
            Object.keys(body).length !== 1 ||
            !isStatus(body.status)
        ) {
            return errorResponse(
                422,
                "validation_error",
                "Invalid status request.",
                [{ field: "status", issue: "Status is not valid." }]
            );
        }

        if (!canTransition(record.status, body.status)) {
            return moveRecord(id, body.status);
        }

        if (import.meta.env.VITE_MOCK_MOVE_CONFLICT === "true") {
            const externalStatus =
                getAllowedTransitions(record.status)
                    .find(status => status !== body.status) ?? body.status;
            const externalMove = moveRecord(id, externalStatus);

            if (!externalMove.ok) {
                return externalMove;
            }

            return errorResponse(
                409,
                "illegal_transition",
                "That change is no longer allowed.",
                [{ field: "status", issue: "That change is no longer allowed." }]
            );
        }

        return moveRecord(id, body.status);
    }


    // 3. Identify individual record URLs

    if (
        request.pathname.startsWith(
            `${recordsPath}/`
        )
    ) {

        const idText = request.pathname.slice(
            recordsPath.length + 1
        );

        if (idText.includes("/")) {
            return errorResponse(404, "not_found", "Path not found.");
        }

        if (!/^[1-9]\d*$/.test(idText)) {
            return errorResponse(422, "validation_error", "Invalid record ID.");
        }

        const id = Number(idText);

        if (!Number.isSafeInteger(id)) {
            return errorResponse(422, "validation_error", "Invalid record ID.");
        }

        const record = getRecordById(id);

        if (!record) {
            return errorResponse(404, "not_found", "Record not found.");
        }


        // 4. GET /records/:id

        if (method === "GET") {
            return Response.json(record, {
                status: 200
            });
        }


        // 5. PATCH /records/:id

        if (method === "PATCH") {

            let body: unknown;

            try {
                body = JSON.parse(
                    String(options.body ?? "")
                );
            } catch {
                return errorResponse(400, "invalid_json", "Request body is not valid JSON.");
            }

            if (
                typeof body !== "object" ||
                body === null ||
                Array.isArray(body)
            ) {
                return errorResponse(422, "validation_error", "Invalid record data.");
            }

            const allowedFields = [
                "title",
                "description",
                "owner",
                "category"
            ];

            if (
                Object.keys(body).some(
                    key => !allowedFields.includes(key)
                )
            ) {
                return errorResponse(422, "validation_error", "Invalid field.");
            }

            if (Object.keys(body).length === 0) {
                return errorResponse(422, "validation_error", "Patch must include at least one field.");
            }

            const merged = {
                title: record.title,
                description: record.description,
                owner: record.owner,
                category: record.category,
                ...body
            };

            if (!isRecordInput(merged)) {
                return errorResponse(422, "validation_error", "Invalid record data.");
            }

            const errors = validateRecordForm(merged);

            if (Object.keys(errors).length > 0) {
                return validationErrorResponse(errors);
            }

            const mockError = mockSaveErrorResponse();
            if (mockError) {
                return mockError;
            }

            const changes: Partial<RecordInput> = {};

            if ("title" in body) {
                changes.title = merged.title.trim();
            }

            if ("description" in body) {
                changes.description =
                    merged.description.trim();
            }

            if ("owner" in body) {
                changes.owner = merged.owner.trim();
            }

            if ("category" in body) {
                changes.category = merged.category;
            }

            const updated = Object.keys(changes).length > 0
                ? updateRecord(id, changes)
                : record;

            return Response.json(updated, {
                status: 200
            });
        }

        return errorResponse(405, "method_not_allowed", "Method not allowed.");
    }

    return errorResponse(404, "not_found", "Path not found.");
}

export function insertRecord(
    data: RecordInput
): TrackerRecord {

    const now = new Date().toISOString();

    const highestId = database.reduce(
        (highest, record) =>
            Math.max(highest, record.id),
        0
    );

    const newRecord: TrackerRecord = {
        ...data,
        description: data.description?.trim() ?? "",
        id: highestId + 1,
        status: "new",
        created_at: now,
        updated_at: now
    };

    database = [...database, newRecord];

    return { ...newRecord };
}

export function updateRecord(
    id: number,
    data: Partial<RecordInput>
): TrackerRecord {

    const existing = database.find(
        record => record.id === id
    );

    if (!existing) {
        throw new Error("Record not found");
    }

    const updated: TrackerRecord = {
        ...existing,
        ...data,
        updated_at: new Date().toISOString()
    };

    database = database.map(record =>
        record.id === id ? updated : record
    );

    return { ...updated };
}

function moveRecord(
    id: number,
    nextStatus: Status
): Response {

    const record = database.find(
        record => record.id === id
    );

    if (!record) {
        return errorResponse(404, "not_found", "Record not found.");
    }

    if (!canTransition(record.status, nextStatus)) {
        return errorResponse(
            409,
            "illegal_transition",
            "That change is no longer allowed.",
            [{ field: "status", issue: "That change is no longer allowed." }]
        );
    }

    const updated: TrackerRecord = {
        ...record,
        status: nextStatus,
        updated_at: new Date().toISOString()
    };

    database = database.map(record =>
        record.id === id ? updated : record
    );

    return Response.json(updated, {
        status: 200
    });
}
