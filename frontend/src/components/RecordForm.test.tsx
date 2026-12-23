import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import RecordForm from "./RecordForm";
import { ApiError } from "../services/apiError";
import type { RecordInput } from "../types/record";
import { makeRecord } from "../test/fixtures";

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByRole("textbox", { name: "Title" }), "Replacement laptop");
    await user.type(screen.getByRole("textbox", { name: "Description" }), "For the design team");
    await user.type(screen.getByRole("textbox", { name: "Owner" }), "Taylor Morgan");
    await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "hardware");
}

describe("RecordForm", () => {
    it("shows existing edit values", () => {
        render(<RecordForm record={makeRecord()} onSubmit={vi.fn()} onCancel={vi.fn()} />);

        expect(screen.getByRole("heading", { name: "Edit record" })).toBeInTheDocument();
        expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Laptop request");
        expect(screen.getByRole("textbox", { name: "Owner" })).toHaveValue("Riley Chen");
    });

    it("shows required validation and focuses the first invalid field", async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn<(data: RecordInput) => Promise<void>>();
        render(<RecordForm onSubmit={onSubmit} onCancel={vi.fn()} />);

        await user.click(screen.getByRole("button", { name: "Create record" }));

        expect(await screen.findByText("Title is required.")).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole("textbox", { name: "Title" })).toHaveFocus());
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("submits trimmed values for a valid form", async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn<(data: RecordInput) => Promise<void>>().mockResolvedValue(undefined);
        render(<RecordForm onSubmit={onSubmit} onCancel={vi.fn()} />);
        await fillValidForm(user);
        await user.click(screen.getByRole("button", { name: "Create record" }));

        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
            title: "Replacement laptop",
            description: "For the design team",
            owner: "Taylor Morgan",
            category: "hardware"
        }));
    });

    it("preserves values, announces server field errors and focuses the invalid field", async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn<(data: RecordInput) => Promise<void>>()
            .mockRejectedValue(new ApiError("Invalid", 422, { title: "Title is already used." }));
        render(<RecordForm onSubmit={onSubmit} onCancel={vi.fn()} />);
        await fillValidForm(user);
        await user.click(screen.getByRole("button", { name: "Create record" }));

        expect(await screen.findByText("Title is already used.")).toBeInTheDocument();
        expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Replacement laptop");
        await waitFor(() => expect(screen.getByRole("textbox", { name: "Title" })).toHaveFocus());
    });

    it("shows a generic 500 error, preserves form data, and enables another save", async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn<(data: RecordInput) => Promise<void>>()
            .mockRejectedValueOnce(new ApiError("server failure", 500));
        render(<RecordForm onSubmit={onSubmit} onCancel={vi.fn()} />);
        await fillValidForm(user);
        await user.click(screen.getByRole("button", { name: "Create record" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("Could not save the record.");
        expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Replacement laptop");
        expect(screen.getByRole("button", { name: "Create record" })).toBeEnabled();
    });

    it("prevents duplicate submissions while a save is pending", async () => {
        const user = userEvent.setup();
        let resolveSave: () => void = () => undefined;
        const pendingSave = new Promise<void>(resolve => {
            resolveSave = resolve;
        });
        const onSubmit = vi.fn<(data: RecordInput) => Promise<void>>(() => pendingSave);
        render(<RecordForm onSubmit={onSubmit} onCancel={vi.fn()} />);
        await fillValidForm(user);

        const form = screen.getByRole("button", { name: "Create record" }).closest("form");
        expect(form).toBeInstanceOf(HTMLFormElement);
        if (!(form instanceof HTMLFormElement)) {
            return;
        }
        await act(async () => {
            fireEvent.submit(form);
            fireEvent.submit(form);
        });

        expect(onSubmit).toHaveBeenCalledTimes(1);
        await act(async () => resolveSave());
    });
});
