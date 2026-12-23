import { afterEach, describe, expect, it, vi } from "vitest";

import { mockFetch } from "./mockApi";

function readNumericId(value: unknown): number {
    if (
        typeof value === "object" &&
        value !== null &&
        "id" in value &&
        typeof value.id === "number" &&
        Number.isSafeInteger(value.id) &&
        value.id > 0
    ) {
        return value.id;
    }

    throw new Error("Mock API returned an invalid record ID.");
}

async function fetchAfterDelay(url: string, options?: RequestInit): Promise<Response> {
    const response = mockFetch(url, options);
    await vi.advanceTimersByTimeAsync(500);
    return response;
}

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

describe("mockFetch cancellation", () => {
    it("rejects immediately when the signal was already aborted", async () => {
        const controller = new AbortController();
        controller.abort();

        await expect(mockFetch("/api/records", { signal: controller.signal }))
            .rejects.toMatchObject({ name: "AbortError" });
    });

    it("cancels the delay timer when aborted during a request", async () => {
        vi.useFakeTimers();
        const controller = new AbortController();
        const pending = mockFetch("/api/records", { signal: controller.signal });
        controller.abort();

        await expect(pending).rejects.toMatchObject({ name: "AbortError" });
        expect(vi.getTimerCount()).toBe(0);
    });

    it("completes a normal request after its mock delay", async () => {
        vi.useFakeTimers();
        const pending = mockFetch("/api/records?limit=10&offset=0");
        await vi.advanceTimersByTimeAsync(500);

        await expect(pending).resolves.toMatchObject({ ok: true, status: 200 });
    });

    it("returns a contract-shaped 404 for unknown nested record paths", async () => {
        vi.useFakeTimers();
        const pending = mockFetch("/api/records/1/unknown");
        await vi.advanceTimersByTimeAsync(500);
        const response = await pending;

        expect(response.status).toBe(404);
        await expect(response.json()).resolves.toMatchObject({
            error: { code: "not_found" }
        });
    });

    it("supports POST, individual GET, partial PATCH, and legal transitions", async () => {
        vi.useFakeTimers();
        const existingResponse = await fetchAfterDelay("/api/records?limit=100&offset=0");
        const existingBody: unknown = await existingResponse.json();
        if (
            typeof existingBody !== "object" ||
            existingBody === null ||
            !("items" in existingBody) ||
            !Array.isArray(existingBody.items)
        ) {
            throw new Error("Mock list response did not contain items.");
        }
        const previousIds = existingBody.items.map(readNumericId);

        const createResponse = await fetchAfterDelay("/api/records", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                title: "  Test monitor  ",
                owner: "  Avery Kim  ",
                category: "hardware"
            })
        });
        expect(createResponse.status).toBe(201);
        const created: unknown = await createResponse.json();
        const id = readNumericId(created);
        expect(previousIds).not.toContain(id);
        expect(created).toMatchObject({
            title: "Test monitor",
            description: "",
            owner: "Avery Kim",
            status: "new"
        });

        const createdAt = typeof created === "object" && created !== null && "created_at" in created
            ? created.created_at
            : undefined;
        expect(typeof createdAt).toBe("string");
        expect(String(createdAt)).toMatch(/^\d{4}-\d\d-\d\dT.*Z$/);

        const getResponse = await fetchAfterDelay(`/api/records/${id}`);
        expect(getResponse.status).toBe(200);
        await expect(getResponse.json()).resolves.toMatchObject({ id, title: "Test monitor" });

        const patchResponse = await fetchAfterDelay(`/api/records/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: "Replacement monitor" })
        });
        expect(patchResponse.status).toBe(200);
        await expect(patchResponse.json()).resolves.toMatchObject({
            id,
            title: "Replacement monitor",
            owner: "Avery Kim"
        });

        const transitionResponse = await fetchAfterDelay(`/api/records/${id}/transition`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "in_review" })
        });
        expect(transitionResponse.status).toBe(200);
        await expect(transitionResponse.json()).resolves.toMatchObject({
            id,
            status: "in_review"
        });
    });

    it("returns contract errors for malformed JSON, invalid IDs, missing records, and invalid transitions", async () => {
        vi.useFakeTimers();
        const cases: Array<{ url: string; options?: RequestInit; status: number; code: string }> = [
            {
                url: "/api/records",
                options: { method: "POST", body: "{" },
                status: 400,
                code: "invalid_json"
            },
            { url: "/api/records/0", status: 422, code: "validation_error" },
            { url: "/api/records/999999", status: 404, code: "not_found" }
        ];

        for (const scenario of cases) {
            const response = await fetchAfterDelay(scenario.url, scenario.options);
            expect(response.status).toBe(scenario.status);
            await expect(response.json()).resolves.toMatchObject({
                error: { code: scenario.code, message: expect.any(String), details: expect.any(Array) }
            });
        }

        const listResponse = await fetchAfterDelay("/api/records?limit=100&offset=0");
        const list: unknown = await listResponse.json();
        if (
            typeof list !== "object" ||
            list === null ||
            !("items" in list) ||
            !Array.isArray(list.items)
        ) {
            throw new Error("Mock list response did not contain items.");
        }
        const listItems: unknown[] = list.items;
        const newRecord = listItems.find(item =>
            typeof item === "object" &&
            item !== null &&
            "status" in item &&
            item.status === "new"
        );
        if (newRecord === undefined) {
            throw new Error("Expected a record for transition validation.");
        }
        const newRecordId = readNumericId(newRecord);
        const invalidTransition = await fetchAfterDelay(`/api/records/${newRecordId}/transition`, {
            method: "POST",
            body: JSON.stringify({ status: "fulfilled" })
        });
        expect(invalidTransition.status).toBe(409);
        await expect(invalidTransition.json()).resolves.toMatchObject({
            error: { code: "illegal_transition" }
        });
    });

    it("supports the intentional HTTP 422 and 500 save simulations", async () => {
        vi.useFakeTimers();
        const body = JSON.stringify({
            title: "Valid title",
            owner: "Avery Kim",
            category: "software"
        });

        vi.stubEnv("VITE_MOCK_SAVE_ERROR", "422");
        const validationResponse = await fetchAfterDelay("/api/records", {
            method: "POST",
            body
        });
        expect(validationResponse.status).toBe(422);
        await expect(validationResponse.json()).resolves.toMatchObject({
            error: { code: "validation_error", details: [{ field: "title" }] }
        });

        vi.stubEnv("VITE_MOCK_SAVE_ERROR", "500");
        const serverResponse = await fetchAfterDelay("/api/records", {
            method: "POST",
            body
        });
        expect(serverResponse.status).toBe(500);
        await expect(serverResponse.json()).resolves.toMatchObject({
            error: { code: "internal_error" }
        });
    });

    it("persists the external legal status and returns 409 when conflict simulation is enabled", async () => {
        vi.useFakeTimers();
        const createResponse = await fetchAfterDelay("/api/records", {
            method: "POST",
            body: JSON.stringify({
                title: "Conflict test request",
                owner: "Avery Kim",
                category: "access"
            })
        });
        const created: unknown = await createResponse.json();
        const id = readNumericId(created);

        vi.stubEnv("VITE_MOCK_MOVE_CONFLICT", "true");
        const transition = await fetchAfterDelay(`/api/records/${id}/transition`, {
            method: "POST",
            body: JSON.stringify({ status: "in_review" })
        });
        expect(transition.status).toBe(409);

        vi.stubEnv("VITE_MOCK_MOVE_CONFLICT", "false");
        const latest = await fetchAfterDelay(`/api/records/${id}`);
        await expect(latest.json()).resolves.toMatchObject({
            id,
            status: "in_review"
        });
    });
});
