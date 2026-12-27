import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { getRecords } from "../services/recordsApi";
import RecordsPage from "./RecordsPage";
import { makeRecord } from "../test/fixtures";
import { withRequesterAuth } from "../test/auth";

type GetRecords = typeof getRecords;

const mocks = vi.hoisted(() => ({
    getRecords: vi.fn<GetRecords>()
}));

vi.mock("../services/recordsApi", () => ({
    getRecords: mocks.getRecords
}));

function renderRecordsPage(entry = "/records") {
    return render(
        withRequesterAuth(
            <MemoryRouter initialEntries={[entry]}>
                <Routes>
                    <Route path="/records" element={<RecordsPage />} />
                </Routes>
            </MemoryRouter>
        )
    );
}

function pendingUntilAbort(signal: AbortSignal | undefined): Promise<never> {
    return new Promise<never>((_resolve, reject) => {
        const abort = () => reject(new DOMException("Request cancelled", "AbortError"));
        if (signal?.aborted) {
            abort();
        } else {
            signal?.addEventListener("abort", abort, { once: true });
        }
    });
}

function deferred<T>() {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(done => {
        resolve = done;
    });
    return { promise, resolve };
}

describe("RecordsPage", () => {
    beforeEach(() => {
        vi.useRealTimers();
        mocks.getRecords.mockReset();
        mocks.getRecords.mockResolvedValue({
            records: [makeRecord()],
            total: 1
        });
    });

    it("fetches records and displays the heading and record row", async () => {
        renderRecordsPage();

        expect(await screen.findByRole("heading", { name: "Records" })).toBeInTheDocument();
        expect(screen.getByText("Team Asset & Request Tracker")).toBeInTheDocument();
        expect(await screen.findByRole("button", { name: "Laptop request" })).toBeInTheDocument();
        expect(mocks.getRecords).toHaveBeenCalledWith(
            expect.objectContaining({ limit: 10, offset: 0 }),
            expect.any(AbortSignal)
        );
    });

    it("restores search, filters, sort and page from the URL", async () => {
        renderRecordsPage("/records?q=laptop&status=approved&category=software&sort=title&page=2");

        expect(await screen.findByRole("heading", { name: "Records" })).toBeInTheDocument();
        expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("laptop");
        expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("approved");
        expect(screen.getByRole("combobox", { name: "Category" })).toHaveValue("software");
        expect(screen.getByRole("combobox", { name: "Sort" })).toHaveValue("title");
        await waitFor(() => expect(mocks.getRecords).toHaveBeenCalledWith(
            expect.objectContaining({ q: "laptop", status: "approved", category: "software", sort: "title", offset: 10 }),
            expect.any(AbortSignal)
        ));
    });

    it("uses a safe zero offset when the URL page would overflow", async () => {
        renderRecordsPage("/records?page=999999999999999999999999999");

        await screen.findByRole("heading", { name: "Records" });
        expect(mocks.getRecords).toHaveBeenCalledWith(
            expect.objectContaining({ offset: 0 }),
            expect.any(AbortSignal)
        );
    });

    it("clamps a safe but out-of-range URL page to the last available page", async () => {
        mocks.getRecords
            .mockResolvedValueOnce({ records: [], total: 2 })
            .mockResolvedValueOnce({ records: [makeRecord()], total: 2 });
        renderRecordsPage("/records?page=99");

        expect(await screen.findByRole("button", { name: "Laptop request" })).toBeInTheDocument();
        await waitFor(() => expect(mocks.getRecords).toHaveBeenLastCalledWith(
            expect.objectContaining({ offset: 0 }),
            expect.any(AbortSignal)
        ));
    });

    it("shows the empty state for an empty page", async () => {
        mocks.getRecords.mockResolvedValueOnce({ records: [], total: 0 });
        renderRecordsPage();

        expect(await screen.findByText("No records match your filters.")).toBeInTheDocument();
    });

    it("resets pagination when filters change and loads the next page", async () => {
        mocks.getRecords.mockResolvedValue({
            records: Array.from({ length: 10 }, (_, index) => makeRecord({ id: index + 1 })),
            total: 21
        });
        const user = userEvent.setup();
        renderRecordsPage("/records?page=2");

        await screen.findAllByRole("button", { name: "Laptop request" });
        await user.click(screen.getByRole("button", { name: "Next page" }));
        await waitFor(() => expect(mocks.getRecords).toHaveBeenLastCalledWith(
            expect.objectContaining({ offset: 20 }),
            expect.any(AbortSignal)
        ));

        await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "hardware");
        await waitFor(() => expect(mocks.getRecords).toHaveBeenLastCalledWith(
            expect.objectContaining({ category: "hardware", offset: 0 }),
            expect.any(AbortSignal)
        ));
    });

    it("debounces search by 300ms and replaces the existing query", async () => {
        vi.useFakeTimers();
        renderRecordsPage("/records?q=old");
        await act(async () => vi.advanceTimersByTime(300));
        mocks.getRecords.mockClear();

        fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), {
            target: { value: "new term" }
        });
        await act(async () => vi.advanceTimersByTime(299));
        expect(mocks.getRecords).not.toHaveBeenCalled();

        await act(async () => vi.advanceTimersByTime(1));
        await act(async () => Promise.resolve());
        expect(mocks.getRecords).toHaveBeenCalledWith(
            expect.objectContaining({ q: "new term" }),
            expect.any(AbortSignal)
        );
    });

    it("cancels an obsolete request without showing an error", async () => {
        mocks.getRecords
            .mockImplementationOnce((_query, signal) => pendingUntilAbort(signal))
            .mockResolvedValueOnce({ records: [makeRecord({ status: "approved" })], total: 1 });
        const user = userEvent.setup();
        renderRecordsPage();

        await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "approved");
        expect(await screen.findByText("Laptop request")).toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("invalidates a pending request when search changes before the debounce", async () => {
        vi.useFakeTimers();
        let firstSignal: AbortSignal | undefined;
        mocks.getRecords.mockImplementationOnce((_query, signal) => {
            firstSignal = signal;
            return pendingUntilAbort(signal);
        });
        renderRecordsPage("/records?q=initial");

        fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), {
            target: { value: "replacement" }
        });
        expect(firstSignal?.aborted).toBe(true);
        expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("replacement");
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("ignores a stale response even when the request implementation does not abort", async () => {
        const oldRequest = deferred<{ records: ReturnType<typeof makeRecord>[]; total: number }>();
        mocks.getRecords
            .mockImplementationOnce(() => oldRequest.promise)
            .mockResolvedValueOnce({ records: [makeRecord({ id: 2, title: "Current request" })], total: 1 });
        const user = userEvent.setup();
        renderRecordsPage();

        await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "approved");
        expect(await screen.findByRole("button", { name: "Current request" })).toBeInTheDocument();
        await act(async () => oldRequest.resolve({
            records: [makeRecord({ id: 3, title: "Stale request" })],
            total: 1
        }));
        expect(screen.queryByRole("button", { name: "Stale request" })).not.toBeInTheDocument();
    });

    it("shows a timeout error and retries successfully", async () => {
        vi.useFakeTimers();
        mocks.getRecords
            .mockImplementationOnce((_query, signal) => pendingUntilAbort(signal))
            .mockResolvedValueOnce({ records: [makeRecord()], total: 1 });
        renderRecordsPage();

        await act(async () => vi.advanceTimersByTime(5000));
        expect(screen.getByRole("alert")).toHaveTextContent("Request timed out");

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Retry" }));
            await Promise.resolve();
        });
        expect(screen.getByRole("button", { name: "Laptop request" })).toBeInTheDocument();
    });
});
