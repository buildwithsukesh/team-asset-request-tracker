import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, InvalidResponseError } from "./apiError";
import { getRecord, getRecords } from "./recordsApi";
import type { RecordQuery } from "../types/record";
import { makeRecord } from "../test/fixtures";

const mockFetch = vi.hoisted(() =>
    vi.fn<(url: string, options?: RequestInit) => Promise<Response>>()
);

vi.mock("./apiClient", () => ({ apiFetch: mockFetch }));

const query: RecordQuery = {
    q: "",
    status: "all",
    category: "all",
    sort: "-id",
    limit: 10,
    offset: 0
};

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" }
    });
}

function recordWithoutOwner(): Record<string, unknown> {
    const record: Record<string, unknown> = { ...makeRecord() };
    delete record.owner;
    return record;
}

describe("recordsApi runtime validation", () => {
    beforeEach(() => {
        mockFetch.mockReset();
    });

    it("loads a valid record page and forwards the abort signal", async () => {
        const record = makeRecord();
        mockFetch.mockResolvedValue(jsonResponse({
            items: [record],
            total: 1,
            limit: 10,
            offset: 0
        }));
        const controller = new AbortController();

        await expect(getRecords(query, controller.signal)).resolves.toEqual({
            records: [record],
            total: 1
        });
        expect(mockFetch).toHaveBeenCalledWith(
            expect.stringContaining("/records?"),
            { signal: controller.signal }
        );
        const requestedUrl = new URL(String(mockFetch.mock.calls[0]?.[0]), "http://localhost");
        expect(requestedUrl.searchParams.has("status")).toBe(false);
        expect(requestedUrl.searchParams.has("category")).toBe(false);
    });

    it("includes concrete status and category filters in the API request", async () => {
        mockFetch.mockResolvedValue(jsonResponse({
            items: [],
            total: 0,
            limit: 10,
            offset: 0
        }));
        await getRecords({ ...query, status: "approved", category: "hardware" });

        const requestedUrl = new URL(String(mockFetch.mock.calls[0]?.[0]), "http://localhost");
        expect(requestedUrl.searchParams.get("status")).toBe("approved");
        expect(requestedUrl.searchParams.get("category")).toBe("hardware");
    });

    it("accepts a valid empty page beyond the final offset", async () => {
        mockFetch.mockResolvedValue(jsonResponse({
            items: [],
            total: 2,
            limit: 10,
            offset: 20
        }));

        await expect(getRecords({ ...query, offset: 20 })).resolves.toEqual({
            records: [],
            total: 2
        });
    });

    it.each([
        ["unsafe ID", makeRecord({ id: Number.MAX_SAFE_INTEGER + 1 })],
        ["nonpositive ID", makeRecord({ id: 0 })],
        ["invalid category", { ...makeRecord(), category: "printer" }],
        ["invalid status", { ...makeRecord(), status: "waiting" }],
        ["invalid UTC timestamp", { ...makeRecord(), created_at: "2026-12-01" }],
        ["impossible UTC date", { ...makeRecord(), created_at: "2026-02-30T09:00:00Z" }],
        ["missing required field", recordWithoutOwner()]
    ])("rejects a record with %s", async (_description, record) => {
        mockFetch.mockResolvedValue(jsonResponse({
            items: [record],
            total: 1,
            limit: 10,
            offset: 0
        }));

        await expect(getRecords(query)).rejects.toBeInstanceOf(InvalidResponseError);
    });

    it.each([
        { items: [], total: -1, limit: 10, offset: 0 },
        { items: [], total: Number.MAX_SAFE_INTEGER + 1, limit: 10, offset: 0 },
        { items: [], total: 0, limit: 0, offset: 0 },
        { items: [], total: 0, limit: 10, offset: -1 },
        { items: [], total: 0, limit: 10, offset: 1 },
        { items: [], total: 0, limit: 20, offset: 0 },
        { items: [makeRecord(), makeRecord({ id: 2 })], total: 1, limit: 1, offset: 0 }
    ])("rejects inconsistent pagination metadata", async response => {
        mockFetch.mockResolvedValue(jsonResponse(response));

        await expect(getRecords(query)).rejects.toBeInstanceOf(InvalidResponseError);
    });

    it("reports malformed successful JSON as an invalid response", async () => {
        mockFetch.mockResolvedValue(new Response("{", { status: 200 }));

        await expect(getRecords(query)).rejects.toBeInstanceOf(InvalidResponseError);
    });

    it("keeps malformed HTTP failures as HTTP ApiError values", async () => {
        mockFetch.mockResolvedValue(new Response("not-json", { status: 503 }));

        const error = getRecords(query);
        await expect(error).rejects.toBeInstanceOf(ApiError);
        await expect(error).rejects.toHaveProperty("status", 503);
    });

    it("loads a valid individual record and forwards its signal", async () => {
        const record = makeRecord({ id: 4 });
        const controller = new AbortController();
        mockFetch.mockResolvedValue(jsonResponse(record));

        await expect(getRecord(record.id, controller.signal)).resolves.toEqual(record);
        expect(mockFetch).toHaveBeenCalledWith(
            expect.stringContaining("/records/4"),
            { signal: controller.signal }
        );
    });
});
