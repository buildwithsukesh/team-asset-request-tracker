import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useNavigate } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { createRecord, getRecord, getRecords, moveRecord, updateRecord } from "./services/recordsApi";
import App from "./App";
import { makeRecord } from "./test/fixtures";
import { withRequesterAuth } from "./test/auth";

type GetRecords = typeof getRecords;
type GetRecord = typeof getRecord;
type CreateRecord = typeof createRecord;
type UpdateRecord = typeof updateRecord;
type MoveRecord = typeof moveRecord;

const mocks = vi.hoisted(() => ({
    getRecords: vi.fn<GetRecords>(),
    getRecord: vi.fn<GetRecord>(),
    createRecord: vi.fn<CreateRecord>(),
    updateRecord: vi.fn<UpdateRecord>(),
    moveRecord: vi.fn<MoveRecord>()
}));

vi.mock("./services/recordsApi", () => mocks);

function HistoryControls() {
    const navigate = useNavigate();
    return (
        <div>
            <button onClick={() => navigate(-1)}>History back</button>
            <button onClick={() => navigate(1)}>History forward</button>
        </div>
    );
}

describe("application routes and accessibility", () => {
    beforeEach(() => {
        mocks.getRecords.mockReset().mockResolvedValue({ records: [makeRecord()], total: 1 });
        mocks.getRecord.mockReset().mockResolvedValue(makeRecord());
        mocks.createRecord.mockReset().mockResolvedValue(makeRecord({ id: 2 }));
        mocks.updateRecord.mockReset().mockResolvedValue(makeRecord());
        mocks.moveRecord.mockReset().mockResolvedValue(makeRecord({ status: "in_review" }));
    });

    it("renders an unknown route and keeps its query when returning to records", async () => {
        const user = userEvent.setup();
        render(withRequesterAuth(<MemoryRouter initialEntries={["/unmapped?status=approved"]}><App /></MemoryRouter>));

        expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
        await user.click(screen.getByRole("link", { name: "Back to records" }));
        expect(await screen.findByRole("combobox", { name: "Status" })).toHaveValue("approved");
    });

    it("creates a record and navigates to its detail page once", async () => {
        const user = userEvent.setup();
        mocks.createRecord.mockResolvedValue(makeRecord({ id: 2, title: "New monitor" }));
        mocks.getRecord.mockResolvedValue(makeRecord({ id: 2, title: "New monitor" }));
        render(withRequesterAuth(<MemoryRouter initialEntries={["/records?status=new"]}><App /></MemoryRouter>));

        await user.click(await screen.findByRole("button", { name: "New record" }));
        await user.type(screen.getByRole("textbox", { name: "Title" }), "New monitor");
        await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "hardware");
        await user.click(screen.getByRole("button", { name: "Create record" }));

        expect(await screen.findByRole("heading", { name: "New monitor" })).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent("Record created");
        expect(mocks.createRecord).toHaveBeenCalledTimes(1);
    });

    it("focuses main content on path changes but leaves search focused on query changes", async () => {
        const user = userEvent.setup();
        render(withRequesterAuth(<MemoryRouter initialEntries={["/records"]}><App /></MemoryRouter>));

        await screen.findByRole("button", { name: "Laptop request" });
        const search = screen.getByRole("searchbox", { name: "Search" });
        await user.click(search);
        await user.type(search, "laptop");
        expect(search).toHaveFocus();

        const newRecord = screen.getByRole("button", { name: "New record" });
        await waitFor(() => expect(newRecord).toBeEnabled());
        await user.click(newRecord);
        expect(await screen.findByRole("heading", { name: "New record" })).toBeInTheDocument();
        expect(screen.getByRole("main")).toHaveFocus();
    });

    it("restores filter values using browser Back and Forward history", async () => {
        render(
            withRequesterAuth(
                <MemoryRouter initialEntries={["/records?status=new", "/records?status=approved"]}>
                    <HistoryControls />
                    <App />
                </MemoryRouter>
            )
        );

        await screen.findByRole("button", { name: "Laptop request" });
        expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("approved");
        fireEvent.click(screen.getByRole("button", { name: "History back" }));
        await waitFor(() => expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("new"));
        fireEvent.click(screen.getByRole("button", { name: "History forward" }));
        await waitFor(() => expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("approved"));
    });

    it("replaces search history entries while typing", async () => {
        const user = userEvent.setup();
        render(
            withRequesterAuth(
                <MemoryRouter initialEntries={["/records?status=new", "/records"]}>
                    <HistoryControls />
                    <App />
                </MemoryRouter>
            )
        );

        await screen.findByRole("button", { name: "Laptop request" });
        await user.type(screen.getByRole("searchbox", { name: "Search" }), "laptop");
        fireEvent.click(screen.getByRole("button", { name: "History back" }));
        await waitFor(() => expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("new"));
    });

    it("keeps the primary controls reachable in keyboard tab order", async () => {
        const user = userEvent.setup();
        render(withRequesterAuth(<MemoryRouter initialEntries={["/records"]}><App /></MemoryRouter>));
        await screen.findByRole("button", { name: "Laptop request" });

        await user.tab();
        expect(screen.getByRole("button", { name: "Sign out" })).toHaveFocus();
        await user.tab();
        expect(screen.getByRole("button", { name: "New record" })).toHaveFocus();
        await user.tab();
        expect(screen.getByRole("searchbox", { name: "Search" })).toHaveFocus();
    });
});
