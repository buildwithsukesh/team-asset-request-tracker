import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { getRecord, moveRecord, updateRecord } from "../services/recordsApi";
import { ApiError } from "../services/apiError";
import { makeRecord } from "../test/fixtures";
import { withAuthRole, withRequesterAuth } from "../test/auth";
import EditRecordPage from "./EditRecordPage";
import RecordDetailPage from "./RecordDetailPage";

type GetRecord = typeof getRecord;
type MoveRecord = typeof moveRecord;
type UpdateRecord = typeof updateRecord;

const mocks = vi.hoisted(() => ({
    getRecord: vi.fn<GetRecord>(),
    moveRecord: vi.fn<MoveRecord>(),
    updateRecord: vi.fn<UpdateRecord>()
}));

vi.mock("../services/recordsApi", () => mocks);

function renderDetail(entry = "/records/1", role: "requester" | "reviewer" | "admin" = "requester") {
    return render(
        withAuthRole(
            <MemoryRouter initialEntries={[entry]}>
                <Routes>
                    <Route path="/records/:id" element={<RecordDetailPage />} />
                    <Route path="/records/:id/edit" element={<EditRecordPage />} />
                </Routes>
            </MemoryRouter>,
            role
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

describe("record detail and edit routes", () => {
    beforeEach(() => {
        vi.useRealTimers();
        mocks.getRecord.mockReset();
        mocks.moveRecord.mockReset();
        mocks.updateRecord.mockReset();
        mocks.getRecord.mockResolvedValue(makeRecord());
        mocks.moveRecord.mockResolvedValue(makeRecord({ status: "in_review" }));
        mocks.updateRecord.mockResolvedValue(makeRecord());
    });

    it("shows the record and performs a permitted workflow transition", async () => {
        const user = userEvent.setup();
        renderDetail("/records/1", "admin");

        expect(await screen.findByRole("heading", { name: "Laptop request" })).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Move to In review" }));

        expect(await screen.findByRole("status")).toHaveTextContent("Status updated");
        expect(mocks.moveRecord).toHaveBeenCalledWith(1, "in_review");
        expect(screen.getByRole("button", { name: "Move to Approved" })).toBeInTheDocument();
    });

    it("rejects invalid IDs without requesting a record", async () => {
        renderDetail("/records/not-a-number");

        expect(await screen.findByRole("alert")).toHaveTextContent("Invalid record ID");
        expect(mocks.getRecord).not.toHaveBeenCalled();
    });

    it("shows a missing-record error without a Retry button", async () => {
        mocks.getRecord.mockRejectedValueOnce(new ApiError("missing", 404));
        renderDetail();

        expect(await screen.findByRole("alert")).toHaveTextContent("Record not found.");
        expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    });

    it("refreshes the record after a workflow conflict", async () => {
        mocks.getRecord
            .mockResolvedValueOnce(makeRecord())
            .mockResolvedValueOnce(makeRecord({ status: "in_review" }));
        mocks.moveRecord.mockRejectedValueOnce(new ApiError("conflict", 409));
        const user = userEvent.setup();
        renderDetail();

        await user.click(await screen.findByRole("button", { name: "Move to In review" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("That change is no longer allowed.");
        expect(await screen.findByText("Status: In review")).toBeInTheDocument();
        expect(mocks.getRecord).toHaveBeenCalledTimes(2);
    });

    it("aborts an in-flight detail GET when the route changes", async () => {
        const signals: AbortSignal[] = [];
        mocks.getRecord.mockImplementation((id, signal) => {
            if (signal) signals.push(signal);
            return id === 1
                ? pendingUntilAbort(signal)
                : Promise.resolve(makeRecord({ id: 2, title: "Second record" }));
        });

        function RouteSwitch() {
            const navigate = useNavigate();
            return <button onClick={() => navigate("/records/2")}>Open second record</button>;
        }

        render(
            withRequesterAuth(
                <MemoryRouter initialEntries={["/records/1"]}>
                    <RouteSwitch />
                    <Routes>
                        <Route path="/records/:id" element={<RecordDetailPage />} />
                    </Routes>
                </MemoryRouter>
            )
        );

        fireEvent.click(screen.getByRole("button", { name: "Open second record" }));
        expect(await screen.findByRole("heading", { name: "Second record" })).toBeInTheDocument();
        expect(signals[0]?.aborted).toBe(true);
    });

    it("allows an edit load error to retry and then renders the populated form", async () => {
        mocks.getRecord
            .mockRejectedValueOnce(new Error("offline"))
            .mockResolvedValueOnce(makeRecord());
        const user = userEvent.setup();
        renderDetail("/records/1/edit");

        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the record.");
        await user.click(screen.getByRole("button", { name: "Retry" }));
        expect(await screen.findByRole("heading", { name: "Edit record" })).toBeInTheDocument();
        expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Laptop request");
        await waitFor(() => expect(mocks.getRecord).toHaveBeenCalledTimes(2));
    });

    it("sends only changed fields from the edit page", async () => {
        const user = userEvent.setup();
        renderDetail("/records/1/edit");
        const title = await screen.findByRole("textbox", { name: "Title" });
        await user.clear(title);
        await user.type(title, "Updated laptop");
        await user.click(screen.getByRole("button", { name: "Save changes" }));

        await waitFor(() => expect(mocks.updateRecord).toHaveBeenCalledWith(1, {
            title: "Updated laptop"
        }));
    });
});
