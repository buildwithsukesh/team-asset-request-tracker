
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
    Status
} from "../types/record";

import { validateRecordForm } from "../utils/validation";

function mockSaveErrorResponse(): Response | null {
    const errorMode = import.meta.env.VITE_MOCK_SAVE_ERROR;

    if (errorMode === "422") {
        return Response.json(
            { errors: { title: "Mock 422 save failure." } },
            { status: 422 }
        );
    }

    if (errorMode === "500") {
        return Response.json(
            { message: "Mock 500 save failure." },
            { status: 500 }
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

        const matchesSearch = record.title
            .toLowerCase()
            .includes(query.q.trim().toLowerCase());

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

            case "title_asc":
                return first.title.localeCompare(second.title);

            case "title_desc":
                return second.title.localeCompare(first.title);

            case "created_asc":
                return Date.parse(first.created_at) -
                    Date.parse(second.created_at);

            case "created_desc":
                return Date.parse(second.created_at) -
                    Date.parse(first.created_at);

            case "updated_asc":
                return Date.parse(first.updated_at) -
                    Date.parse(second.updated_at);

            case "updated_desc":
                return Date.parse(second.updated_at) -
                    Date.parse(first.updated_at);
        }
    });

    const total = sorted.length;

    const start = (query.page - 1) * query.pageSize;

    const end = start + query.pageSize;

    return {
        records: sorted.slice(start, end)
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

export async function mockFetch(
    url: string,
    options: RequestInit = {}
): Promise<Response> {

    // Simulate network delay

    await new Promise<void>(resolve => {
        setTimeout(resolve, 500);
    });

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
        return Response.json(
            { message: "Not found" },
            { status: 404 }
        );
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
            params.get("sort") ?? "updated_desc";

        const page =
            Number(params.get("page") ?? "1");

        const pageSize =
            Number(params.get("pageSize") ?? "10");

        if (
            status !== "all" &&
            status !== "new" &&
            status !== "in_review" &&
            status !== "approved" &&
            status !== "fulfilled" &&
            status !== "rejected"
        ) {
            return Response.json(
                { message: "Invalid status" },
                { status: 422 }
            );
        }

        if (
            category !== "all" &&
            category !== "hardware" &&
            category !== "software" &&
            category !== "access" &&
            category !== "other"
        ) {
            return Response.json(
                { message: "Invalid category" },
                { status: 422 }
            );
        }

        if (
            sort !== "title_asc" &&
            sort !== "title_desc" &&
            sort !== "created_asc" &&
            sort !== "created_desc" &&
            sort !== "updated_asc" &&
            sort !== "updated_desc"
        ) {
            return Response.json(
                { message: "Invalid sort" },
                { status: 422 }
            );
        }

        if (
            !Number.isInteger(page) ||
            page < 1 ||
            !Number.isInteger(pageSize) ||
            pageSize < 1
        ) {
            return Response.json(
                { message: "Invalid pagination" },
                { status: 422 }
            );
        }

        const result = listRecords({
            q,
            status,
            category,
            sort,
            page,
            pageSize
        });

        return Response.json(result, {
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
            return Response.json(
                { message: "Invalid JSON" },
                { status: 422 }
            );
        }

        if (
            !isRecordInput(body) ||
            Object.keys(body).some(key =>
                !["title", "description", "owner", "category"]
                    .includes(key)
            )
        ) {
            return Response.json(
                { message: "Invalid record data" },
                { status: 422 }
            );
        }

        const errors = validateRecordForm(body);

        if (Object.keys(errors).length > 0) {
            return Response.json(
                { errors },
                { status: 422 }
            );
        }

        const mockError = mockSaveErrorResponse();

        if (mockError) {
            return mockError;
        }

        const newRecord = insertRecord({
            title: body.title.trim(),
            description: body.description.trim(),
            owner: body.owner.trim(),
            category: body.category
        });

        return Response.json(newRecord, {
            status: 201
        });
    }

    const movePathPrefix = `${recordsPath}/`;

    if (
        method === "POST" &&
        request.pathname.startsWith(movePathPrefix) &&
        request.pathname.endsWith("/move")
    ) {
        const idText = request.pathname.slice(
            movePathPrefix.length,
            -"/move".length
        );

        if (!/^[1-9]\d*$/.test(idText)) {
            return Response.json(
                { message: "Invalid record ID" },
                { status: 422 }
            );
        }

        const id = Number(idText);

        if (!Number.isSafeInteger(id)) {
            return Response.json(
                { message: "Invalid record ID" },
                { status: 422 }
            );
        }

        const record = getRecordById(id);

        if (!record) {
            return Response.json(
                { message: "Record not found" },
                { status: 404 }
            );
        }

        let body: unknown;

        try {
            body = JSON.parse(String(options.body ?? ""));
        } catch {
            return Response.json(
                { message: "Invalid JSON" },
                { status: 422 }
            );
        }

        if (
            typeof body !== "object" ||
            body === null ||
            Array.isArray(body) ||
            !("status" in body) ||
            Object.keys(body).length !== 1 ||
            !isStatus(body.status)
        ) {
            return Response.json(
                { message: "Invalid status request" },
                { status: 422 }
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

            return Response.json(
                { message: "That change is no longer allowed." },
                { status: 409 }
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

        if (!/^[1-9]\d*$/.test(idText)) {
            return Response.json(
                { message: "Not found" },
                { status: 404 }
            );
        }

        const id = Number(idText);

        if (!Number.isSafeInteger(id)) {
            return Response.json(
                { message: "Not found" },
                { status: 404 }
            );
        }

        const record = getRecordById(id);

        if (!record) {
            return Response.json(
                { message: "Record not found" },
                { status: 404 }
            );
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
                return Response.json(
                    { message: "Invalid JSON" },
                    { status: 422 }
                );
            }

            if (
                typeof body !== "object" ||
                body === null ||
                Array.isArray(body)
            ) {
                return Response.json(
                    { message: "Invalid record data" },
                    { status: 422 }
                );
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
                return Response.json(
                    { message: "Invalid field" },
                    { status: 422 }
                );
            }

            const merged = {
                title: record.title,
                description: record.description,
                owner: record.owner,
                category: record.category,
                ...body
            };

            if (!isRecordInput(merged)) {
                return Response.json(
                    { message: "Invalid record data" },
                    { status: 422 }
                );
            }

            const errors = validateRecordForm(merged);

            if (Object.keys(errors).length > 0) {
                return Response.json(
                    { errors },
                    { status: 422 }
                );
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

        return Response.json(
            { message: "Method not allowed" },
            { status: 405 }
        );
    }

    return Response.json(
        { message: "Not found" },
        { status: 404 }
    );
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
        return Response.json(
            { message: "Record not found" },
            { status: 404 }
        );
    }

    if (!canTransition(record.status, nextStatus)) {
        return Response.json(
            { message: "That change is no longer allowed." },
            { status: 409 }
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
